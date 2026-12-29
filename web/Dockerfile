# Build from the repo root: docker build -f web/Dockerfile .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY core/package.json core/
COPY functions/package.json functions/
COPY web/package.json web/
RUN npm ci
COPY tsconfig.base.json ./
COPY core core
COPY web web
RUN npm run build -w web
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=8080
COPY --from=build /app/web/.next/standalone ./
COPY --from=build /app/web/.next/static web/.next/static
COPY --from=build /app/web/public web/public
USER node
CMD ["node", "web/server.js"]
