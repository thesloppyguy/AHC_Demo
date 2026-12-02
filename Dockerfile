FROM node:22-alpine AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN apk add --no-cache libc6-compat openssl
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate


FROM base AS builder
WORKDIR /app

# Copy the full monorepo so turbo can compute a pruned graph for web.
COPY . .

RUN pnpm dlx turbo@^2.8.17 prune @repo/web --docker


FROM base AS installer
WORKDIR /app

# Install dependencies from the pruned workspace for better layer caching.
COPY --from=builder /app/out/json/ ./
RUN pnpm install --frozen-lockfile

# Copy full pruned source and build only the web app and its deps.
COPY --from=builder /app/out/full/ ./

# Prisma generate reads DATABASE_URL from the schema; a placeholder is enough at build time.
# Pass real NEXT_PUBLIC_* values as build-args when you need them baked into the client bundle.
ARG DATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"
ARG NEXT_PUBLIC_SITE_URL="http://localhost:3000"
ENV DATABASE_URL=$DATABASE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1

RUN pnpm turbo run build --filter=@repo/web...


FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

# libc6-compat helps native Node addons; fontconfig is used by @napi-rs/canvas text paths.
RUN apk add --no-cache libc6-compat openssl fontconfig \
	&& addgroup -S nodejs \
	&& adduser -S nextjs -G nodejs

# Standalone output already includes traced node_modules (and Prisma engines via PrismaPlugin).
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000

CMD ["node", "apps/web/server.js"]
