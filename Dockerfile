# Puppeteer GPU Tester
# Build: docker build -t puppeteer-gpu-tester .
# Run without GPU: docker run -p 3000:3000 puppeteer-gpu-tester
# Run with GPU: docker run -p 3000:3000 --device=/dev/dri:/dev/dri puppeteer-gpu-tester

FROM node:20-slim

# Install system dependencies for Chrome
RUN apt-get update && apt-get install -y \
    wget \
    gnupg \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libatspi2.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxrandr2 \
    xdg-utils \
    # Mesa/OpenGL libraries for GPU acceleration
    mesa-utils \
    libgl1-mesa-dri \
    libgl1-mesa-glx \
    libegl1-mesa \
    libgles2-mesa \
    # Vulkan (optional)
    libvulkan1 \
    && rm -rf /var/lib/apt/lists/*

# Install Google Chrome (better GPU support than Chromium)
RUN wget -q https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb \
    && apt-get update \
    && apt-get install -y ./google-chrome-stable_current_amd64.deb \
    && rm google-chrome-stable_current_amd64.deb \
    && rm -rf /var/lib/apt/lists/*

# Also install Chromium for comparison testing
RUN apt-get update && apt-get install -y chromium \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm install

# Copy source
COPY src ./src

# Build
RUN npm run build

# Create reports directory
RUN mkdir -p reports/screenshots

# Expose port
EXPOSE 3000

# Run
CMD ["node", "dist/index.js"]
