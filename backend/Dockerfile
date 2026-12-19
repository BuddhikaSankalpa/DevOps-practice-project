FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./

RUN apk add --no-cache socat && npm ci --omit=dev

COPY src/ ./src/

USER node
EXPOSE 3000

# Forward the container port to the app's loopback-only listener.
CMD ["sh", "-c", "socat TCP4-LISTEN:3000,bind=0.0.0.0,reuseaddr,fork TCP4:127.0.0.1:3001 & PORT=3001 exec node --env-file-if-exists=.env src/server.js"]
