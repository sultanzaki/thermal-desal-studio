# Thermal Desal Studio: Next.js app. The database stays on Supabase (DATABASE_URL); this image only runs the web app.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# The standalone trace bundles the driver inside the server chunks; the migration script needs the real package.
COPY --from=deps --chown=app:app /app/node_modules/postgres ./node_modules/postgres
# Migrations run at start: the script, the connection helper it imports, and the SQL files.
COPY --chown=app:app scripts ./scripts
COPY --chown=app:app src/lib/db.ts ./src/lib/db.ts
COPY --chown=app:app supabase/migrations ./supabase/migrations
COPY --chown=app:app docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/login >/dev/null || exit 1
ENTRYPOINT ["./docker-entrypoint.sh"]
