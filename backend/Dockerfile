# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including dev for any build steps)
RUN npm ci

# Production stage
FROM node:20-alpine

WORKDIR /app

# Install curl for health checks
RUN apk add --no-cache curl wget

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001 -G nodejs

# Copy package files and install production dependencies only
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy application code
COPY --chown=nodejs:nodejs . .

# Remove dev/test files and TTS (handled by separate container)
RUN rm -rf tts/ .git/ *.md

# Create audio directory for exam audio files
RUN mkdir -p /app/audio && chown nodejs:nodejs /app/audio

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 5004

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:5004/api/health || exit 1

# Start application
CMD ["node", "server.js"]
