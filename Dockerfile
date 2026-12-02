# ==============================================================================
# Nexus Multi-Tenant SaaS Business Management Platform Backend API
# Multi-Stage Production Dockerfile
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Build & Dependencies
# ------------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

# Install libc compatibility layer and OpenSSL for Prisma on Alpine Linux
RUN apk add --no-cache libc6-compat openssl

# Copy package manifests and TypeScript configuration
COPY package*.json tsconfig.json ./
COPY prisma ./prisma/

# Install dependencies (including devDependencies required for compilation)
RUN npm ci

# Copy application source code
COPY src ./src

# Generate Prisma ORM client
RUN npx prisma generate

# Compile TypeScript source code to dist/
RUN npm run build

# Prune development dependencies to minimize final runtime size
RUN npm prune --omit=dev

# ------------------------------------------------------------------------------
# Stage 2: Minimal Production Runtime
# ------------------------------------------------------------------------------
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

# Install runtime dependencies and OpenSSL for Prisma engine compatibility on Alpine
RUN apk add --no-cache libc6-compat openssl

# Create dedicated non-root system user and group for hardened security
RUN addgroup -S -g 1001 nexus && \
    adduser -S -u 1001 -G nexus nexus

# Copy built artifacts and production dependencies from builder stage
COPY --from=builder --chown=nexus:nexus /app/package*.json ./
COPY --from=builder --chown=nexus:nexus /app/node_modules ./node_modules
COPY --from=builder --chown=nexus:nexus /app/dist ./dist
COPY --from=builder --chown=nexus:nexus /app/prisma ./prisma

# Switch to non-root user
USER nexus

# Expose HTTP port
EXPOSE 4000

# Health check definition (respects platform-injected PORT such as Render's 10000)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD sh -c "wget --no-verbose --tries=1 --spider http://localhost:${PORT:-4000}/health || exit 1"

# Launch the production server
CMD ["node", "dist/server.js"]
