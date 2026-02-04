# ============================================
# Stage 1: Install Dependencies
# ============================================
FROM node:20-alpine AS deps

WORKDIR /app

# --- ADD THIS LINE ---
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Copy package files
COPY package.json package-lock.json ./

# Install all dependencies
RUN npm ci

# ============================================
# Stage 2: Build Application
# ============================================
FROM node:20-alpine AS builder

WORKDIR /app

# --- PUT THE LINE HERE ---
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Copy dependencies from previous stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Generate Prisma client
RUN npx prisma generate

# Build the NestJS application
RUN rm -f tsconfig.build.tsbuildinfo && npm run build 

# Remove dev dependencies
RUN npm prune --production

# ============================================
# Stage 3: Production Image
# ============================================
FROM node:20-alpine AS runner

COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma


# Install openssl for Prisma
RUN apk add --no-cache openssl

WORKDIR /app

# Create non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nestjs

# Copy necessary files from builder
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma

# Switch to non-root user
USER nestjs

# Expose port
EXPOSE 3000

# Set environment
ENV NODE_ENV=production
ENV PORT=3000

# Start the application
CMD ["node", "dist/main.js"]