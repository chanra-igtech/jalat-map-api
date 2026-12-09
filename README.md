# Jalat Map API

The public map API (gateway) and the internal admin service of the Jalat Map platform, in one NestJS image: `map-api`.

- **gateway** (`node dist/gateway/main.js`): `/api/v1/...` with geocoding, routing, matrix, optimisation, styles and metadata. Swagger is at `/api/docs`.
- **admin** (`node dist/admin/main.js`, port 3001): API keys, datasets and pipeline history. Internal only.

The server, the stack file, settings, secrets and the engines (Nominatim, Valhalla, VROOM, Martin) belong to jalat-map-config. This repository only builds the image and chooses its version.

## Start here (new developers)

Read in this order:

1. **This README.**
2. **The "Start here" section of the jalat-map-config README.** It covers machine setup, running the whole platform locally, and branches and releases.
3. **`docs/operations/api.md` in jalat-map-config.** It covers endpoints, errors, API keys, caching and Swagger in production.
4. **`docs/address-handling.md` and `docs/routing-limitations.md` there.** They explain what the geocoder and router can and can't do with Cambodian data.

You need Node 20.19+ (22 in CI and the image), yarn 1, and Docker for the end-to-end tests.

### Code map

```
src/
  gateway/main.ts, gateway.module.ts   public API app: wires controllers, the API-key guard and the engine adapters
  admin/                               internal admin app (API keys, datasets, pipeline history), port 3001
  auth/                                x-api-key guard: scopes, browser origins, per-key rate limit; key storage
  map/                                 /map/styles, /map/metadata
  geocoding/                           /geocoding/search, /reverse, /autocomplete
    normalizer/                        query clean-up (Khmer digits, aliases) and Cambodian address building
    providers/                         GeocodingProvider interface + NominatimAdapter
    place-index.repository.ts          Khmer/English name index and admin boundaries in the app database
  routing/                             /routing/route, /matrix, /optimize
    providers/                         RoutingProvider / OptimizationProvider + ValhallaAdapter, VroomAdapter
  health/                              /health (readiness) and liveness
  common/                              config (env validation), response envelope, error codes, upstream
                                       HTTP client with timeout + circuit breaker, Swagger, logging, metrics
  examples/                            real responses shown as Swagger examples
test/                                  unit tests; fixtures/ holds recorded engine responses
e2e/                                   end-to-end tests against the running stack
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

To try a change quickly, rebuild with the `docker compose ... up -d --build gateway admin` command above. A `yarn dev:gateway` run outside Docker needs `DATABASE_URL`, `REDIS_URL`, `API_KEY_PEPPER` and the engine URLs from `src/common/config.ts` pointing at the stack's ports.

### Common changes

- **New endpoint.**
  1. Add a DTO with class-validator rules and Swagger decorators.
  2. Add the controller method with `@RequireScope(...)`.
  3. Put the logic in the service, and keep engine calls in an adapter.
  4. Add unit tests with a recorded fixture in `test/fixtures/`, and an e2e case.
  5. Refresh the Swagger examples: `GATEWAY_URL=http://localhost:8080/api/v1 API_KEY=jmk_... node scripts/capture-examples.mjs`.
- **New setting.**
  1. Add it to `src/common/config.ts`, with a validation rule and a default where one makes sense.
  2. In jalat-map-config, add it to `deploy/stack.yml`, `deploy/stack.env.example` and `deploy/docker-compose.yml`, and release that first.
- **New error case.** Use or add a code in `src/common/errors.ts`. Clients branch on `errorCode`, so never rename an existing one.
- **Address fields.** A field with no source stays `null`. Never guess. Each field records where it came from (`osm` or `cod-ab`).

### Rules

- Response shapes and error codes are a contract with the web app and the mobile teams. Add fields freely, but remove or rename one only after the clients have moved off it.
- Unit tests must not need a running engine. Use recorded fixtures.
- Work on a branch from `development`, named after the ticket. Commits use Conventional Commits, e.g. `feat(geocoding): ...`. Open a pull request into `development`.

## Deploy

- Push to `development` to deploy to the dev server, to `uat` for the UAT server, or to `master` for production (`.github/workflows/`). Changes flow `development` → `uat` → `master`.
- CI runs the tests, pushes `map-api:<sha>` to SWR, then runs `deploy.sh --set api=<sha>` on the node. That changes only the API's version.
- Rollback, on the node: `sudo /opt/jalat-map/deploy/scripts/deploy.sh --set api=<earlier sha>`.

Repository secrets are the same as the platform's: `DEV_*`, `UAT_*` and `PROD_*` (REGISTRY, SWR_ORG_NAME, REGION, ACCESS_KEY_ID, SWR_LOGIN_KEY, HOSTNAME, USERNAME, HUAWEI_PRIVATE_KEY).

A new environment variable or secret goes into the platform's `deploy/stack.yml` first and is deployed there. The release that uses it comes after.
