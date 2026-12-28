# Build context: repository root.  docker build -f apps/feedback/Dockerfile .
FROM node:22.23.5-alpine3.24 AS build
WORKDIR /repo
# npm needs every workspace manifest to match the lockfile, so copy the repo (see .dockerignore)
# and install only what this server needs.
COPY . .
RUN npm ci --workspace @games/feedback-server --include-workspace-root
RUN npm run build --workspace @games/feedback-server

FROM node:22.23.5-alpine3.24
ENV NODE_ENV=production PORT=6868
WORKDIR /app
COPY --from=build /repo/apps/feedback/dist/main.js ./main.js
# The `node` user, numeric so Kubernetes runAsNonRoot can verify it. It writes nothing, so the root
# filesystem can be read-only.
USER 1000:1000
EXPOSE 6868
# Ignored by Kubernetes (use probes on /healthz there); useful under plain Docker.
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:${PORT}/healthz >/dev/null || exit 1
CMD ["node", "main.js"]
