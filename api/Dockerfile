FROM node:26.15-alpine3.25 AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY api/package.json api/package.json
COPY web/package.json web/package.json
ENV MONGOMS_DISABLE_POSTINSTALL=1 SCARF_ANALYTICS=false
RUN npm ci -w api --include-workspace-root
COPY api api
RUN npm run build -w api

FROM node:26.15-alpine3.25 AS runtime
ENV NODE_ENV=production SCARF_ANALYTICS=false
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/package.json
COPY web/package.json web/package.json
RUN npm ci --omit=dev -w api && npm cache clean --force
COPY --from=build /app/api/dist api/dist
COPY resources/books_sample.csv resources/books_sample.csv
WORKDIR /app/api
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
