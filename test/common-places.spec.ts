import { checkSourceRows, dropsTooMany, placesVersion, SourceRow } from '@api/admin/common-places/common-places.source';

const CAMBODIA: [number, number, number, number] = [102.2, 9.8, 107.8, 14.8];
const row = (over: Partial<SourceRow>): SourceRow => ({
  id: '0b6f5a1e-1c2d-4e3f-8a9b-0c1d2e3f4a5b',
  zoneId: 'zone-1',
  placeName: 'Psar Thmey',
  latitude: 11.5696,
  longitude: 104.9211,
  createdAt: null,
  ...over
});

describe('common places sync: checkSourceRows', () => {
  it('keeps valid rows, cleaning the name (NFC, single spaces, trimmed)', () => {
    const { places, skipped } = checkSourceRows([row({ placeName: '  Psar   Thmey\n', latitude: '11.5696', longitude: '104.9211' })], CAMBODIA);
    expect(skipped).toEqual({});
    expect(places).toEqual([
      { id: '0b6f5a1e-1c2d-4e3f-8a9b-0c1d2e3f4a5b', zoneId: 'zone-1', name: 'Psar Thmey', lat: 11.5696, lon: 104.9211, sourceCreatedAt: null }
    ]);
  });

  it.each([
    ['empty_name', { placeName: '   ' }],
    ['no_coordinates', { latitude: null }],
    ['no_coordinates', { longitude: '' }],
    ['invalid_coordinates', { latitude: 'abc' }],
    ['invalid_coordinates', { latitude: 0, longitude: 0 }],
    ['invalid_coordinates', { latitude: 95 }],
    ['lat_lon_swapped', { latitude: 104.9211, longitude: 11.5696 }],
    ['outside_map', { latitude: 13.75, longitude: 100.5 }],
    ['invalid_id', { id: 'not-a-uuid' }]
  ])('leaves out %s rows and counts them (never guesses)', (reason, over) => {
    const { places, skipped } = checkSourceRows([row(over as Partial<SourceRow>)], CAMBODIA);
    expect(places).toEqual([]);
    expect(skipped).toEqual({ [reason]: 1 });
  });

  it('placesVersion changes when a place is renamed or moved, not when the order changes', () => {
    const a = checkSourceRows([row({}), row({ id: '1b6f5a1e-1c2d-4e3f-8a9b-0c1d2e3f4a5b', placeName: 'Aeon Mall' })], CAMBODIA).places;
    expect(placesVersion([...a].reverse())).toBe(placesVersion(a));
    expect(placesVersion([{ ...a[0], name: 'Psar Thmei' }, a[1]])).not.toBe(placesVersion(a));
    expect(placesVersion([{ ...a[0], lat: 11.57 }, a[1]])).not.toBe(placesVersion(a));
  });

  it.each([
    [0, 0, false],
    [0, 10, false],
    [100, 60, false],
    [100, 49, true],
    [100, 0, true]
  ])('dropsTooMany(current %i, next %i) = %s', (current, next, refused) => expect(dropsTooMany(current, next)).toBe(refused));
});
