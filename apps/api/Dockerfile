# Build context: the repository root. Node runs the TypeScript sources directly.
FROM node:26-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM base AS test
RUN npm ci --workspace @p62/api
COPY apps/api apps/api
WORKDIR /app/apps/api
CMD ["sh", "-c", "npm run typecheck && npm test"]

FROM base AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace @p62/api
COPY apps/api/src apps/api/src
COPY apps/api/migrations apps/api/migrations
USER node
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["node", "src/main.ts"]
