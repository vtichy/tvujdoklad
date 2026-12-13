FROM node:24-alpine AS build
RUN apk add --no-cache python3
WORKDIR /source
COPY package*.json ./
COPY core/package.json ./core/
COPY server/package.json ./server/
COPY web/package.json ./web/
COPY mcp/package.json ./mcp/
RUN npm ci --ignore-scripts
COPY . .
ARG VITE_UMAMI_URL=
ARG VITE_UMAMI_WEBSITE_ID=
ENV VITE_UMAMI_URL=$VITE_UMAMI_URL VITE_UMAMI_WEBSITE_ID=$VITE_UMAMI_WEBSITE_ID
RUN python3 scripts/third-party-notices.py && python3 scripts/release-sources.py && npm run build
WORKDIR /source/web
RUN node generate-nginx.mjs

FROM nginx:alpine AS standalone
COPY --from=build /source/web/dist /usr/share/nginx/html
COPY --from=build /source/web/generated-nginx-local.conf /etc/nginx/conf.d/default.conf
EXPOSE 80

FROM node:24-alpine AS hosted
WORKDIR /app
COPY package*.json ./
COPY core/package.json ./core/
COPY server/package.json ./server/
COPY web/package.json ./web/
COPY mcp/package.json ./mcp/
RUN npm ci --omit=dev --workspace core --workspace server --ignore-scripts && mkdir /data && chown node:node /data
COPY core ./core
COPY server ./server
COPY web/csp.mjs ./web/
COPY --from=build /source/web/dist ./web/dist
COPY --from=build /source/web/build ./web/build
# The server allows the analytics origin the client was built with on public pages.
ARG VITE_UMAMI_URL=
ENV VITE_UMAMI_URL=$VITE_UMAMI_URL
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 TVUJDOKLAD_DATABASE=/data/tvujdoklad.sqlite
USER node
EXPOSE 8080
CMD ["node", "server/main.ts"]
