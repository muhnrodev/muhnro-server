
# syntax=docker/dockerfile:1

# --------------------------------------------------
# Base
# --------------------------------------------------
FROM node:22-bookworm-slim AS base

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# --------------------------------------------------
# Build dependencies
# --------------------------------------------------
FROM base AS build

COPY package*.json ./

RUN --mount=type=secret,id=npm_token \
    set -eu; \
    TOKEN="$(cat /run/secrets/npm_token)"; \
    test -n "$TOKEN"; \
    printf '%s\n' \
      '@muhnrodev:registry=https://npm.pkg.github.com' \
      "//npm.pkg.github.com/:_authToken=${TOKEN}" \
      > .npmrc; \
    npm ci; \
    rm -f .npmrc

COPY . .

# Generate Prisma Client for the Linux container.
# The placeholder URL is only used during generation.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    npx prisma generate

# Compile NestJS
RUN npm run build

# --------------------------------------------------
# Production dependencies
# --------------------------------------------------
FROM base AS production-deps

COPY package*.json ./

RUN --mount=type=secret,id=npm_token \
    set -eu; \
    TOKEN="$(cat /run/secrets/npm_token)"; \
    test -n "$TOKEN"; \
    printf '%s\n' \
      '@muhnrodev:registry=https://npm.pkg.github.com' \
      "//npm.pkg.github.com/:_authToken=${TOKEN}" \
      > .npmrc; \
    npm ci --omit=dev; \
    rm -f .npmrc

# --------------------------------------------------
# Runtime
# --------------------------------------------------
FROM base AS runtime

ENV NODE_ENV=production
ENV PORT=5001

COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/src/generated/prisma ./src/generated/prisma
COPY package.json ./
COPY --from=build /app/certs ./certs

EXPOSE 5001

CMD ["node", "dist/main"]

# --------------------------------------------------
# Database migrations
# --------------------------------------------------
FROM base AS migration

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/certs ./certs

ENV NODE_ENV=production

CMD ["npx", "prisma", "migrate", "deploy"]
