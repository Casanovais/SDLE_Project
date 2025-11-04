# syntax=docker/dockerfile:1

# Force correct platform (important for Apple Silicon)
FROM --platform=linux/arm64 node:22-slim

WORKDIR /app

COPY package*.json ./

# Clean install dependencies (no cache, verbose for debugging)
RUN npm cache clean --force && npm ci --verbose

COPY . .

# Rebuild rollup binary manually (important!)
RUN npm rebuild rollup -f || npm install rollup --force

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host"]
