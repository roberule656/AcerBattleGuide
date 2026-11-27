# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/mobile ./apps/mobile
COPY content ./content

RUN npm ci && npm run build:web

FROM caddy:2-alpine AS runtime

ENV ACER_LISTEN_ADDR=:8080
ENV ACER_WEB_ROOT=/srv/acer-battle-guide

COPY deploy/homeserver/Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/apps/mobile/dist /srv/acer-battle-guide

EXPOSE 8080
