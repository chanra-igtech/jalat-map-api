# Jalat Map API

The public map API (gateway) and the internal admin service of the Jalat Map platform, in one NestJS image: `map-api`.

- **gateway** (`node dist/main.js`): `/api/v1/...` with geocoding, routing, matrix, optimisation, styles and metadata. Swagger is at `/api/docs`.
- **admin** (`node dist/main-admin.js`, port 3001): API keys, datasets and pipeline history. Internal only.

The server, the stack file, settings, secrets and the engines (Nominatim, Valhalla, VROOM, Martin) belong to jalat-map-config. This repository only builds the image and chooses its version.

## Start here (new developers)

Read in this order:

1. **This README.**
2. **The "Start here" section of the jalat-map-config README.** It covers machine setup, running the whole platform locally, and branches and releases.
3. **`docs/operations/api.md` in jalat-map-config.** It covers endpoints, errors, API keys, caching and Swagger in production.
4. **`docs/address-handling.md` and `docs/routing-limitations.md` there.** They explain what the geocoder and router can and can't do with Cambodian data.

You need Node 24.9+ (24 in CI and the image; `nvm use` reads .nvmrc), yarn 1, and Docker for the end-to-end tests.

### Code map

Features are split by audience, each side with its own module, both behind `src/api/api.module.ts`: `src/api/client/` (the public client API, served by the gateway) and `src/api/admin/` (the internal admin API, served by the admin service). Every feature with a controller has the same four files, in `src/api/<client|admin>/<feature>/`:
- `<feature>.controller.ts` for routes and Swagger
- `<feature>.service.ts` for the logic
- `<feature>.dto.ts` for request and response shapes, validated by class-validator
- `<feature>.module.ts` for wiring

The layout follows Jalat-Order-Service: `src/main.ts` + `app.module.ts` at the root, features in `src/api/client` and `src/api/admin`, shared code in `src/common/` (by kind), integrations in `src/lib/<name>`, tables in `src/entities/` and data access in `src/repositories/`. Unlike Order there are two apps in one image, because the admin service must stay off the public network: `main.ts` + `app.module.ts` (gateway) and `main-admin.ts` + `app-admin.module.ts` (admin).

Import across folders with the path aliases (also as in Order): `@api/client/<feature>/...`, `@api/admin/<feature>/...`, `@api/health/...`, `@common`, `@entities`, `@lib/<name>`, `@repositories`. Inside one feature folder, one lib folder, or `common/`, use relative imports. The aliases are set in `tsconfig.json` (`paths`), in `jest.config.js` and `e2e/jest-e2e.json` (`moduleNameMapper`), and `yarn build` rewrites them to relative paths with `tsc-alias`. A new alias needs all three.

```
src/
  main.ts, app.module.ts                 gateway root, ApplicationModule (dist/main.js): ApiModule.forClient() + health probes + ApiKeyGuard
  main-admin.ts, app-admin.module.ts     admin service root, AdminApplicationModule, port 3001 (dist/main-admin.js): ApiModule.forAdmin() + AdminTokenGuard
  api/
    api.module.ts                        ApiModule: forClient() (gateway) / forAdmin() (admin service), so
                                         admin routes never load in the public gateway
    client/                              the client API (gateway, public; API key per route)
      client.module.ts                   ClientApiModule: map, geocoding, routing, common-places
      map/                               /map/styles, /map/metadata
      geocoding/                         /geocoding/search, /reverse, /autocomplete
        normalizer/                      query clean-up (Khmer digits, aliases), Cambodian address building
        providers/                       GeocodingProvider interface + NominatimAdapter
      routing/                           /routing/route, /matrix, /optimize
        providers/                       RoutingProvider / OptimizationProvider + ValhallaAdapter, VroomAdapter
      examples/                          real responses shown as Swagger examples
      common-places/                     /common-places/tiles/{z}/{x}/{y}: Jalat common places as vector tiles
                                         (public, no key; nginx serves them at /tiles/common-places/...)
    admin/                               the admin API (admin service, internal only; admin token)
      admin.module.ts                    AdminApiModule: api-keys, common-places, datasets
      api-keys/                          /admin/v1/api-keys
      common-places/                     /admin/v1/common-places (status), /sync; copies "ZoneCommonPlaces" from the
                                         User Service DB every COMMON_PLACES_SYNC_INTERVAL_S (common-places.source.ts:
                                         row checks, refuses a sync that drops more than half the places)
      datasets/                          /admin/v1/datasets, /pipeline/history
    health/                              /health, /health/live, /metrics (both apps); freshness.metrics.ts (gateway)
  common/                                shared code, one folder per kind, all exported by index.ts (@common)
    classes/                             ApiResult, LatLonDto, Upstream (HTTP client with timeout + circuit breaker)
    constants/                           ErrorCode (clients branch on it: never rename one)
    decorators/                          @RequireScope (API-key scope), @RawResponse (no envelope)
    exceptions/                          AppError, validationError (422), AppExceptionFilter (error envelope)
    guards/                              ApiKeyGuard (gateway), AdminTokenGuard (admin)
    interceptors/                        EnvelopeInterceptor ({statusCode, message, data, meta})
    middlewares/                         request id, access log, HTTP metrics
    swagger/                             swagger.config.ts (setup), swagger.decorator.ts (@ApiErrors, examples)
    types/                               envelope and request types
    utils/                               bootstrap.ts (createApp, shared by both apps), geo.ts
  lib/                                   one folder per integration, each with its own module and settings
    config/                              ConfigModule (global, loads .env via @nestjs/config) and ConfigService;
                                         config.dto.ts: ConfigDto, GatewayConfigDto, AdminConfigDto; NAME_FILE secrets
    ioredis/                             IORedisModule (global): the client (@InjectIORedis()), RedisCacheService;
                                         ioredis.dto.ts: REDIS_URL
    typeorm/                             TypeOrmModule (global): the Postgres connection, a Repository<Entity> per
                                         entity and every repository; typeorm.dto.ts: DATABASE_*; base.repository.ts
    user-db/                             UserDbModule (global, admin only): read-only pool on the User Service DB
                                         (@InjectUserDb(), null when USER_DB_URL is unset or `none`); user-db.dto.ts
    dataset/                             DatasetModule (global): the active dataset's manifest.json
    prometheus/                          metrics registry and shared metrics (served at /metrics)
    winston-logger/                      createLogger: JSON logs on stdout
  entities/                              TypeORM entities, one per table, exported by index.ts (ENTITIES)
    api-key.entity.ts                    api.keys (owned here; created by ApiKeyRepository.$ensureSchema)
    common-place.entity.ts               places.common_places (owned here; filled by the admin sync)
    common-place-sync.entity.ts          places.common_place_syncs (sync history)
    admin-unit.entity.ts                 admin.units (read-only; created by the pipeline)
    index-info.entity.ts                 geocoding.index_info (read-only; created by the pipeline)
  repositories/                          data access; each extends BaseRepository<Entity>, custom methods start
                                         with `$` (as in Order); index.ts lists them in REPOSITORIES
    api-key.repository.ts                api.keys (+ Redis lookup cache, rate counters)
    common-place.repository.ts           common places: search suggestions, vector tiles, sync (replace all, history)
    place-index.repository.ts            name index and official admin boundaries built by the pipeline
    interfaces/                          everything besides the classes: <name>.interface.ts with types, raw row
                                         shapes, SQL constants and helpers (imported as `import * as I from ...`)
test/                                    unit tests; fixtures/ holds recorded engine responses
e2e/                                     end-to-end tests against the running stack
```

### How a request flows

`x-api-key` → `ApiKeyGuard` (scope from `@RequireScope`, origin, rate limit) → controller (DTO validated by class-validator; a validation error returns **422**) → service (Redis cache for geocoding and routes) → provider interface → adapter → engine over `Upstream` (timeout, circuit breaker).

The reply is wrapped by the envelope:
- success: `{statusCode, message, data, meta}`, where `meta` carries `requestId` and `datasetVersion`
- error: `{statusCode, message, errorCode, details?, requestId}`

Controllers only see domain types. Engine details stay inside the adapters, so an engine can be swapped by writing another adapter.

### Run it

```bash
yarn install
yarn lint && yarn test          # type check and unit tests; no stack needed (recorded fixtures)
```

Against the whole platform, with jalat-map-config cloned next to this repository and its local stack set up once (its README, "Run the whole platform locally"):

```bash
docker compose -f ../jalat-map-config/deploy/docker-compose.yml up -d --build gateway admin   # rebuilds this repo's image
ADMIN_TOKEN=<from ../jalat-map-config/deploy/.env> yarn test:e2e                            # 28 tests through http://localhost:8080
```

| URL | What |
|---|---|
| http://localhost:8080/api/v1/... | the API through the edge, as clients call it |
| http://localhost:8080/api/docs | Swagger (try requests with an API key) |
| http://127.0.0.1:3101/admin/docs | admin service Swagger (needs `ADMIN_TOKEN`) |
| http://127.0.0.1:3000 | the gateway directly, for debugging |

To try a change quickly, rebuild with the `docker compose ... up -d --build gateway admin` command above. To run outside Docker, copy `.env.example` to `.env` and fill it in (it explains how to reach the stack's database and Redis), then `yarn dev:gateway`. `.env` is read only when present, and real environment variables win over it.

### Common changes

- **New endpoint** in an existing feature, e.g. geocoding:
  1. Add the request DTO to `geocoding.dto.ts`, with class-validator rules and Swagger decorators.
  2. Add the method to `geocoding.controller.ts`; the class's `@RequireScope(...)` covers it.
  3. Put the logic in `geocoding.service.ts`. Engine calls go through the provider (adapter), and database queries go in a repository.
  4. Add unit tests with a recorded fixture in `test/fixtures/`, and an e2e case.
  5. Refresh the Swagger examples: `GATEWAY_URL=http://localhost:8080/api/v1 API_KEY=jmk_... node scripts/capture-examples.mjs`.
- **New feature.**
  1. Create `src/api/client/<feature>/` (public) or `src/api/admin/<feature>/` (internal) with `<feature>.controller.ts`, `.service.ts`, `.dto.ts` and `.module.ts`.
  2. Import the module in `src/api/client/client.module.ts` or `src/api/admin/admin.module.ts`.
  3. If it reads the database, add a repository in `src/repositories/` (the class only; its types go in `interfaces/<name>.interface.ts`), extend `BaseRepository<Entity>`, prefix its methods with `$`, and add it to `REPOSITORIES` in `index.ts`. lib/typeorm provides it to the whole app.
- **New table.**
  1. Add `src/entities/<name>.entity.ts` (`@Entity({ schema, name })`, snake_case columns mapped to camelCase properties with `name:`) and list it in `ENTITIES` in `src/entities/index.ts`. `lib/typeorm` registers everything in `ENTITIES`, so its repository can be injected anywhere.
  2. TypeORM never creates or changes tables (`synchronize: false`). Create the table in the SQL of whoever owns it: the pipeline (`jalat-map-config/pipeline/sql/`) or, for API-owned tables, a schema constant run at admin start-up, like `API_KEYS_SCHEMA`.
  3. Plain reads and writes use TypeORM's methods on the repository (`this.findOneBy`, `this.createQueryBuilder`); another table's entity through `this.manager.getRepository(XEntity)`. PostGIS functions and lateral joins stay raw SQL through `this.$runSQL(sql, { name })`.
- **New setting.**
  1. Add it to `src/lib/config/config.dto.ts` (`ConfigDto`, `GatewayConfigDto` or `AdminConfigDto`) with a validation rule and a default where one makes sense, and to `.env.example`. A setting that only one lib uses goes in that lib's own DTO, like `src/lib/typeorm/typeorm.dto.ts`, validated with `configService.validate('<Module>', <Dto>)`.
  2. In jalat-map-config, add it to `deploy/stack.yml`, `deploy/stack.env.example` and `deploy/docker-compose.yml`, and release that first.
- **New error case.** Use or add a code in `src/common/constants/error-code.constant.ts` and throw an `AppError`. Clients branch on `errorCode`, so never rename an existing one.
- **Address fields.** A field with no source stays `null`. Never guess. Each field records where it came from (`osm` or `cod-ab`).

### Rules

- Response shapes and error codes are a contract with the web app and the mobile teams. Add fields freely, but remove or rename one only after the clients have moved off it.
- Unit tests must not need a running engine. Use recorded fixtures.
- Work on a branch from `development`, named after the ticket. Commits use Conventional Commits, e.g. `feat(geocoding): ...`. Open a pull request into `development`.

## Deploy

Releases are git tags. Merge first, then tag the merged commit and push the tag:

| Tag | Deploys to | The commit must be on |
|---|---|---|
| `v1.4.0-dev.1`, `-dev.2`, ... | dev server | `development` |
| `v1.4.0-rc.1`, `-rc.2`, ... | UAT server | `uat` |
| `v1.4.0` | production | `master` |

```bash
git switch development && git pull
git tag -a v1.4.0-dev.1 -m "v1.4.0-dev.1" && git push origin v1.4.0-dev.1
```

- Pushing to a branch no longer deploys. Changes still flow `development` → `uat` → `master`; CI refuses a tag in the wrong format or on a commit that isn't on its environment's branch.
- CI runs lint and unit tests, pushes `map-api:<tag>` (plus `:<sha>` and `:latest`) to SWR, then runs `deploy.sh --set api=<tag>` on the node.
- Release notes: after the deploy, CI publishes the tag as a GitHub Release (Releases page) with notes grouped from the commit messages (`feat:`, `fix:`, `refactor:` ...) since the previous release of the same kind. `-dev`/`-rc` are pre-releases. Preview before tagging: `scripts/release-notes.sh HEAD <previous tag>`.
- Redeploy a release: run the environment's workflow from the Actions tab and pick the tag under "Use workflow from".
- Rollback, on the node: `sudo /opt/jalat-map/deploy/scripts/deploy.sh --set api=<earlier tag>` (`--show` lists the history).

Repository secrets are the same as the platform's: `DEV_*`, `UAT_*` and `PROD_*` (REGISTRY, SWR_ORG_NAME, REGION, ACCESS_KEY_ID, SWR_LOGIN_KEY, HOSTNAME, USERNAME, HUAWEI_PRIVATE_KEY).

A new environment variable or secret goes into the platform's `deploy/stack.yml` first and is deployed there. The release that uses it comes after.
