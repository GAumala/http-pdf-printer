FROM node:22.13.0-bookworm

# Install Chrome and system dependencies first (system layer)
COPY init-debian.sh ./
RUN bash init-debian.sh

# Set environment variables for Puppeteer
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

# Create app directory and set ownership
WORKDIR /app
RUN chown -R chrome:chrome /app

# Switch to chrome user for npm operations
USER chrome

# Install npm dependencies (dependency layer)
COPY --chown=chrome package.json package-lock.json ./
RUN npm ci

# Copy application code (code layer)
COPY --chown=chrome app.js ./
COPY --chown=chrome static ./static

# Health check - simple browser test
HEALTHCHECK --interval=60s --timeout=30s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:9400/health || exit 1

# Default command
CMD ["node", "app.js"]
