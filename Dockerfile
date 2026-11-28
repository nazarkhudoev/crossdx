# Development image: runs the Next.js dev server with hot reload.
FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

EXPOSE 3000
# Install first: node_modules lives in a Docker volume, so packages added to
# package.json after the first build would otherwise be missing.
CMD ["sh", "-c", "npm install --no-audit --no-fund && npm run db:migrate && npm run dev"]
