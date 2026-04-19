# Multi-stage production build for the Next.js app.
# Built from the repo root:  docker build -f apps/web/Dockerfile -t dogwalker-web .

FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.12.0 --activate
WORKDIR /repo

# --- Deps ---------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

# --- Build --------------------------------------------------------------------
FROM base AS builder
COPY --from=deps /repo/node_modules ./node_modules
COPY --from=deps /repo/apps/web/node_modules ./apps/web/node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter web build

# --- Runner -------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup -S next && adduser -S next -G next
COPY --from=builder --chown=next:next /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=next:next /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=next:next /repo/apps/web/public ./apps/web/public

USER next
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "apps/web/server.js"]
