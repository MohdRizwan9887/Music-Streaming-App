FROM node:18-alpine
WORKDIR /app

# Install dependencies first for better layer caching
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

# Copy the rest of the service
COPY . .

# Ensure the uploads dir exists (a volume will mount over it; still ok)
RUN mkdir -p /app/uploads

ENV PORT=3003
EXPOSE 3003
CMD ["node", "src/server.js"]

