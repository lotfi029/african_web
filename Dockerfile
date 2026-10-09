# african-web — production image (Angular SSR) for the Hostinger VPS.
#
# One Node process: the SSR server in src/server.ts. It renders pages and proxies /api, /files
# and GET /health to API_ORIGIN — on the VPS the API's private address (http://africa-api:3000),
# so the API never needs a public host. The browser only ever talks to this origin.
# africa_api's deploy/vps/README.md is the runbook.

FROM node:24-bookworm-slim AS build
WORKDIR /app
# postinstall runs scripts/relax-ng-node-gate.mjs; .npmrc keeps devDependencies (the CLI).
COPY package.json package-lock.json .npmrc ./
COPY scripts ./scripts
# extra_ca (optional BuildKit secret): a TLS-inspecting proxy's CA, for building behind one
# (`--secret id=extra_ca,src=<ca.pem>`). Absent in CI; never stored in a layer.
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca npm_config_cafile=/run/secrets/extra_ca; fi; \
    npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000
# The server bundle carries its own dependencies; nothing else is needed at runtime.
COPY --from=build --chown=node:node /app/dist/african-web ./dist/african-web
USER node
EXPOSE 4000
# GET /health is proxied to the API, so this also goes unhealthy when the API is unreachable.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/african-web/server/server.mjs"]
