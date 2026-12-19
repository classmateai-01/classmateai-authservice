# syntax=docker/dockerfile:1

FROM node:20-alpine

WORKDIR /app

# Install dependencies first so this layer is cached unless package*.json changes
COPY package*.json ./
RUN npm ci --omit=dev

# Application source
COPY src ./src

ENV NODE_ENV=production

# Cloud Run injects PORT at runtime (defaults to 8080); server.js reads
# process.env.PORT, so no value is hardcoded here — this just documents it.
EXPOSE 8080

CMD ["node", "src/server.js"]

-






    