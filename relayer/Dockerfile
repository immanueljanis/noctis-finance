# Build context: the repository root. Railway: RAILWAY_DOCKERFILE_PATH=relayer/Dockerfile, port 8790.
FROM node:24-slim AS deps
RUN npm install -g pnpm@11.3.0
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY relayer/package.json relayer/
COPY relayer/src relayer/src
RUN pnpm --config.inject-workspace-packages=true --filter noctis-relayer deploy --prod /out/relayer

FROM node:24-slim
WORKDIR /app
COPY --from=deps /out/relayer relayer
COPY lib/types.ts lib/
COPY deployments/testnet.json deployments/
RUN node --input-type=module -e "await import('./relayer/src/app.ts')"
ENV NODE_ENV=production PORT=8790
USER node
EXPOSE 8790
CMD ["node", "relayer/src/index.ts"]
