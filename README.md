# Jalat Map API

The public map API (gateway) and the internal admin service of the Jalat Map platform, in one NestJS image: `map-api`.

- **gateway** (`node dist/gateway/main.js`): `/api/v1/...` with geocoding, routing, matrix, optimisation, styles and metadata. Swagger is at `/api/docs`.
- **admin** (`node dist/admin/main.js`, port 3001): API keys, datasets and pipeline history. Internal only.

The server, the stack file, settings, secrets and the engines (Nominatim, Valhalla, VROOM, Martin) belong to jalat-map-config. This repository only builds the image and chooses its version.

## Develop

```bash
yarn install
yarn lint && yarn test          # type check and unit tests (recorded engine fixtures, no stack needed)
```

To run against the whole stack, clone jalat-map-config next to this repository. Its compose stack builds the API from `../jalat-map-api`:

```bash
docker compose -f ../jalat-map-config/deploy/docker-compose.yml up -d --build gateway admin
ADMIN_TOKEN=<from deploy/.env> yarn test:e2e     # through the edge at http://localhost:8080
```

## Deploy

- Push to `development` to deploy to the dev server, to `uat` for the UAT server, or to `master` for production (`.github/workflows/`). Changes flow `development` → `uat` → `master`.
- CI runs the tests, pushes `map-api:<sha>` to SWR, then runs `deploy.sh --set api=<sha>` on the node. That changes only the API's version.
- Rollback, on the node: `sudo /opt/jalat-map/deploy/scripts/deploy.sh --set api=<earlier sha>`.

Repository secrets are the same as the platform's: `DEV_*`, `UAT_*` and `PROD_*` (REGISTRY, SWR_ORG_NAME, REGION, ACCESS_KEY_ID, SWR_LOGIN_KEY, HOSTNAME, USERNAME, HUAWEI_PRIVATE_KEY).

A new environment variable or secret goes into the platform's `deploy/stack.yml` first and is deployed there. The release that uses it comes after.
