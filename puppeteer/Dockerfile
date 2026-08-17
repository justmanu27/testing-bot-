# Use Node.js with Chromium support
FROM node:20-slim

# Install dependencies required for Puppeteer/Chromium
RUN apt-get update && apt-get install -y \
    chromium \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    xdg-utils \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

# Set Chromium path for Puppeteer
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV CHROMIUM_PATH=/usr/bin/chromium

WORKDIR /app

# Copy package files first for better caching
COPY package*.json tsconfig.json ./

# Install NPM dependencies
RUN npm install

# Copy source code
COPY src ./src/

# Build TypeScript files
RUN npm run build

# Create storage directory for screenshots
RUN mkdir -p /app/storage/screenshots

# Run the worker
CMD ["npm", "run", "worker"]
