# Build context: the repository root.
FROM node:26-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @p62/web

FROM base AS test
COPY apps/web apps/web
WORKDIR /app/apps/web
CMD ["sh", "-c", "npm run typecheck && npm test"]

FROM base AS build
COPY apps/web apps/web
RUN npm run typecheck --workspace @p62/web && npm run build --workspace @p62/web

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
