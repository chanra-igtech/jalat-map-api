import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ApiResult, AppError, ErrorCode, LatLon, haversineM, inBounds, round } from '@common';
import { CONFIG, GatewayConfigDto } from '@lib/config';
import { DatasetService } from '@lib/dataset';
import { RedisCacheService } from '@lib/ioredis';
import { AutocompleteQueryDto, GeocodingResult, ReverseQueryDto, ReverseResult, SearchQueryDto } from './geocoding.dto';
import { AdminLookupRow, Lang, OwnAddressTags, normalizeAddress } from './normalizer/address-normalizer';
import { isKhmer, nameIn, normalizeQuery, pickName } from './normalizer/query-normalizer';
import { CommonPlaceRepository, CommonPlaceSuggestion, Province, PlaceIndexRepository } from '@repositories';
import { GEOCODING_PROVIDER, GeocodingProvider, PlaceCandidate } from './providers/geocoding.provider';

const TTL = { search: 24 * 3600, reverse: 24 * 3600, autocomplete: 600, ownTags: 24 * 3600 };
/** How long the common places' content version is reused before asking the database again. */
const COMMON_VERSION_TTL_MS = 30_000;

/** A Jalat common place found by a search (not an OSM object). */
type CommonCandidate = CommonPlaceSuggestion & { source: 'common-place' };
type Candidate = PlaceCandidate | CommonCandidate;
const isCommon = (c: Candidate): c is CommonCandidate => c.source === 'common-place';
const osmKey = (c: { osmType: string; osmId: number }) => `${c.osmType}${c.osmId}`;
const keyOf = (c: Candidate) => (isCommon(c) ? `common-place:${c.id}` : osmKey(c));
const isAdminBoundary = (c: Candidate) => !isCommon(c) && c.category === 'boundary' && c.type === 'administrative';

function parseBbox(bbox?: string): [number, number, number, number] | undefined {
  if (!bbox) return undefined;
  const [a, b, c, d] = bbox.split(',').map(Number);
  if (a >= c || b >= d) {
    throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.VALIDATION_FAILED, 'bbox: min must be smaller than max', [
      { field: 'bbox', errors: ['bbox must be minLon,minLat,maxLon,maxLat with min < max'] }
    ]);
  }
  return [a, b, c, d];
}

/**
 * Search = Nominatim results, then name-index results not already present (docs/address-handling.md).
 * Jalat's common places (synced from the User Service) are mixed in by match strength: an exact
 * name match first, a prefix match before the engine's results, substring matches after them and
 * fuzzy ones last.
 * Two ranking fixes measured on the golden set:
 *  - Khmer queries: matching official admin units from the name index come first (Khmer has no word
 *    spaces, so Nominatim cannot match "រតនគិរី" to "ខេត្តរតនគិរី" and ranks a restaurant first).
 *  - An OSM admin boundary whose point lies outside its official unit (Kep: centroid at sea) is
 *    placed at a point inside that unit.
 */
@Injectable()
export class GeocodingService {
  private readonly log = new Logger('Geocoding');
  private commonVersion?: { value: string; at: number };

  constructor(
    @Inject(GEOCODING_PROVIDER) private readonly engine: GeocodingProvider,
    private readonly index: PlaceIndexRepository,
    private readonly commonPlaces: CommonPlaceRepository,
    private readonly cache: RedisCacheService,
    private readonly dataset: DatasetService,
    @Inject(CONFIG) private readonly config: GatewayConfigDto
  ) {}

  async search(dto: SearchQueryDto): Promise<ApiResult<GeocodingResult[]>> {
    const q = normalizeQuery(dto.q);
    const bbox = parseBbox(dto.bbox);
    const near = dto.lat !== undefined && dto.lon !== undefined ? { lat: dto.lat, lon: dto.lon } : undefined;
    const version = (await this.dataset.manifest()).version;
    const key = RedisCacheService.key('search', `${version}:${await this.commonPlacesVersion()}`, [q, dto.lang, dto.limit, bbox, dto.province?.toLowerCase(), near && [round(near.lat, 2), round(near.lon, 2)]]);
    const [data, cached] = await this.cache.wrap('search', key, TTL.search, () => this.searchUncached(q, dto, bbox, near));
    return new ApiResult(data, { datasetVersion: version, cached, query: q });
  }

  private async searchUncached(
    q: string,
    dto: SearchQueryDto,
    bbox: [number, number, number, number] | undefined,
    near: LatLon | undefined
  ): Promise<GeocodingResult[]> {
    const lang = dto.lang;
    // A province limits the engine search to the province's extent (exact polygon filter below);
    // filtering a nationwide top N afterwards would miss most places in smaller provinces.
    const province = dto.province ? await this.findProvince(dto.province) : undefined;
    const limitTo = bbox ?? province?.bbox;
    const fetchN = Math.min(40, province ? Math.max(dto.limit * 4, 20) : Math.max(dto.limit * 2, 10));
    const viewbox = limitTo ?? (near ? ([near.lon - 0.25, near.lat - 0.25, near.lon + 0.25, near.lat + 0.25] as [number, number, number, number]) : undefined);
    const [fromEngine, fromIndex, fromCommon] = await Promise.all([
      this.engine.search(q, { lang, limit: fetchN, countryCodes: this.config.GEOCODER_COUNTRY_CODES, viewbox, bounded: !!limitTo }),
      this.index.$suggest(q, province ? 40 : fetchN, near),
      this.suggestCommonPlaces(q, province ? 40 : fetchN, near)
    ]);
    const indexed = limitTo ? fromIndex.filter(c => inBounds(c, limitTo)) : fromIndex;
    const common = limitTo ? fromCommon.filter(c => inBounds(c, limitTo)) : fromCommon;
    const commonBy = (...m: CommonPlaceSuggestion['match'][]) => common.filter(c => m.includes(c.match));

    const ordered: Candidate[] = [];
    const seen = new Set<string>();
    const add = (c: Candidate) => {
      if (!seen.has(keyOf(c))) {
        seen.add(keyOf(c));
        ordered.push(c);
      }
    };
    commonBy('exact').forEach(add);
    if (isKhmer(q)) indexed.filter(isAdminBoundary).forEach(add);
    commonBy('prefix').forEach(add);
    fromEngine.forEach(add);
    commonBy('contains').forEach(add);
    indexed.forEach(add);
    commonBy('fuzzy').forEach(add);

    await this.placeBoundariesInsideUnits(ordered.filter((c): c is PlaceCandidate => !isCommon(c)));
    const admin = await this.index.$adminLookup(ordered);
    let picked = ordered.map((c, i) => ({ c, admin: admin[i] }));
    if (province) picked = picked.filter(p => p.admin.find(r => r.level === 1)?.pcode === province.pcode);
    picked = picked.slice(0, dto.limit);
    return this.toResults(picked, lang, true);
  }

  private async findProvince(wanted: string): Promise<Province> {
    const found = (await this.index.$provinces()).find(p => matchesProvince([p], wanted));
    if (!found) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.VALIDATION_FAILED, `Unknown province '${wanted}'`, [
        { field: 'province', errors: ['province must be a province name (English or Khmer), national code or pcode'] }
      ]);
    }
    return found;
  }

  async autocomplete(dto: AutocompleteQueryDto): Promise<ApiResult<GeocodingResult[]>> {
    const q = normalizeQuery(dto.q);
    const near = dto.lat !== undefined && dto.lon !== undefined ? { lat: dto.lat, lon: dto.lon } : undefined;
    const version = (await this.dataset.manifest()).version;
    const key = RedisCacheService.key('autocomplete', `${version}:${await this.commonPlacesVersion()}`, [q, dto.lang, dto.limit, near && [round(near.lat, 2), round(near.lon, 2)]]);
    const [data, cached] = await this.cache.wrap('autocomplete', key, TTL.autocomplete, async () => {
      if (q.length < 2) return [];
      const [fromIndex, common] = await Promise.all([this.index.$suggest(q, dto.limit, near), this.suggestCommonPlaces(q, dto.limit, near)]);
      // Common places whose name starts with the query first, then the name index, then the rest.
      const strong = common.filter(c => c.match === 'exact' || c.match === 'prefix');
      const found: Candidate[] = [...strong, ...fromIndex, ...common.filter(c => !strong.includes(c))].slice(0, dto.limit);
      const admin = await this.index.$adminLookup(found);
      // Light results: admin units only (no engine round trips), so typing stays fast.
      return this.toResults(found.map((c, i) => ({ c, admin: admin[i] })), dto.lang, false);
    });
    return new ApiResult(data, { datasetVersion: version, cached, query: q });
  }

  async reverse(dto: ReverseQueryDto): Promise<ApiResult<ReverseResult>> {
    const manifest = await this.dataset.manifest();
    if (!inBounds(dto, manifest.tiles.bounds, 0.1)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.OUT_OF_COVERAGE, `The point is outside the ${manifest.region_name ?? manifest.region} map`);
    }
    const point = { lat: round(dto.lat), lon: round(dto.lon) };
    const key = RedisCacheService.key('reverse', manifest.version, [point.lat, point.lon, dto.lang]);
    const [data, cached] = await this.cache.wrap('reverse', key, TTL.reverse, async (): Promise<ReverseResult> => {
      const [place, [admin]] = await Promise.all([this.engine.reverse(point.lat, point.lon, dto.lang), this.index.$adminLookup([point])]);
      const own = place ? await this.ownTags(place) : null;
      const { address, sources } = normalizeAddress({ lang: dto.lang, nominatimAddress: place?.engineAddress, ownTags: own, admin });
      return {
        ...point,
        address,
        sources,
        place: place
          ? {
              id: keyOf(place),
              name: pickName(place.names, dto.lang),
              category: place.category,
              type: place.type,
              lat: place.lat,
              lon: place.lon,
              distanceM: Math.round(haversineM(point, place))
            }
          : null
      };
    });
    return new ApiResult(data, { datasetVersion: manifest.version, cached });
  }

  /** Kep fix: see the class comment. Mutates the candidates' coordinates. */
  private async placeBoundariesInsideUnits(candidates: PlaceCandidate[]) {
    const boundaries = candidates.filter(c => c.osmType === 'R' && isAdminBoundary(c));
    if (!boundaries.length) return;
    const moved = await this.index.$unitPointsForRelations(boundaries);
    for (const c of boundaries) {
      const p = moved.get(c.osmId);
      if (p) Object.assign(c, { lat: p.lat, lon: p.lon });
    }
  }

  /** The object's own addr:* tags (cached; one engine call per object). */
  private async ownTags(c: PlaceCandidate): Promise<OwnAddressTags | null> {
    const key = `cache:own-tags:${osmKey(c)}`;
    const [tags] = await this.cache.wrap('own-tags', key, TTL.ownTags, () => this.engine.ownAddressTags(c.osmType, c.osmId));
    return tags;
  }

  /** Common places matching the query; none (and a warning) if their table is unavailable. */
  private async suggestCommonPlaces(q: string, limit: number, near?: LatLon): Promise<CommonCandidate[]> {
    try {
      return (await this.commonPlaces.$suggest(q, limit, near)).map(c => ({ ...c, source: 'common-place' as const }));
    } catch (e) {
      this.log.warn(`common places search failed: ${(e as Error).message}`);
      return [];
    }
  }

  /** Part of the search cache keys, so a sync that changes the places refreshes cached answers. */
  private async commonPlacesVersion(): Promise<string> {
    const now = Date.now();
    if (this.commonVersion && now - this.commonVersion.at < COMMON_VERSION_TTL_MS) return this.commonVersion.value;
    const value = await this.commonPlaces.$version().catch(() => 'unavailable');
    this.commonVersion = { value, at: now };
    return value;
  }

  private async toResults(
    picked: { c: Candidate; admin: AdminLookupRow[] }[],
    lang: Lang,
    full: boolean
  ): Promise<GeocodingResult[]> {
    let engineAddress = new Map<string, Record<string, string> | null>();
    let own: (OwnAddressTags | null)[] = picked.map(() => null);
    if (full) {
      // Name-index results have no engine address yet: one lookup call for all of them.
      const osm = picked.map(p => p.c).filter((c): c is PlaceCandidate => !isCommon(c));
      const missing = osm.filter(c => !c.engineAddress);
      const looked = missing.length ? await this.engine.lookup(missing, lang) : [];
      engineAddress = new Map(looked.map(l => [osmKey(l), l.engineAddress ?? null]));
      own = await Promise.all(picked.map(p => (isCommon(p.c) ? null : this.ownTags(p.c))));
    }
    return picked.map(({ c, admin }, i) => {
      if (isCommon(c)) {
        // A Jalat common place: its own name and point; the address comes from the official units.
        const { address, sources } = normalizeAddress({ lang, nominatimAddress: null, ownTags: null, admin });
        const km = isKhmer(c.name);
        return {
          id: keyOf(c),
          name: c.name,
          names: { km: km ? c.name : null, en: km ? null : c.name },
          category: 'jalat',
          type: 'common_place',
          lat: c.lat,
          lon: c.lon,
          address,
          sources,
          source: c.source
        };
      }
      const { address, sources } = normalizeAddress({
        lang,
        nominatimAddress: full ? (c.engineAddress ?? engineAddress.get(osmKey(c)) ?? null) : null,
        ownTags: own[i],
        admin
      });
      return {
        id: keyOf(c),
        name: pickName(c.names, lang) ?? c.matchedName ?? null,
        names: { km: nameIn(c.names, 'km'), en: nameIn(c.names, 'en') },
        ...(c.matchedName ? { matchedName: c.matchedName } : {}),
        category: c.category,
        type: c.type,
        lat: c.lat,
        lon: c.lon,
        address,
        sources,
        source: c.source
      };
    });
  }
}

/** Common spellings that differ from the COD-AB name by more than spacing. */
const PROVINCE_ALIASES: Record<string, string> = { sihanoukville: 'preahsihanouk', kompongsom: 'preahsihanouk', ratanakiri: 'ratanakkiri' };

/**
 * Province filter: national code (12), pcode (KHM.003) or English/Khmer name, case-, space- and
 * hyphen-insensitive ("Siem Reap" = COD-AB "Siemreap", "Ratanakiri" = "Ratanak Kiri").
 */
export function matchesProvince(admin: AdminLookupRow[], wanted: string): boolean {
  const p = admin.find(r => r.level === 1);
  if (!p) return false;
  const norm = (s: string) => {
    const k = s
      .trim()
      .toLowerCase()
      .normalize('NFC')
      .replace(/^(province|capital|ខេត្ត|រាជធានី)\s*/u, '')
      .replace(/\s*(province|capital)$/u, '')
      .replace(/[\s\-_'’]+/gu, '');
    return PROVINCE_ALIASES[k] ?? k;
  };
  const w = norm(wanted);
  return [String(p.code ?? ''), p.pcode, p.name_en, p.name_km].some(v => v && norm(v) === w);
}
