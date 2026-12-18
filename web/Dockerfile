FROM node:26.15-alpine3.25 AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY api/package.json api/package.json
COPY web/package.json web/package.json
RUN npm ci -w web --include-workspace-root
COPY web web
RUN npm run build -w web

FROM nginx:1.30-alpine AS runtime
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
