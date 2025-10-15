FROM node:18-alpine
WORKDIR /app

COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY . .

ENV PORT=3004
EXPOSE 3004
CMD ["node", "src/server.js"]

