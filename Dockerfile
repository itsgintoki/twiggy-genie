# Multi-stage production build for Twiggy Commerce API + MCP Server + Genie Web App
FROM node:22-bookworm-slim AS builder

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.server.json tsconfig.web.json ./
COPY src ./src
COPY web ./web
COPY data ./data

RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV DB_PATH=/app/data/twiggy.sqlite

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/data/twiggy_genie_v1 ./data/twiggy_genie_v1

EXPOSE 3000
CMD ["node", "dist/server/index.js"]
