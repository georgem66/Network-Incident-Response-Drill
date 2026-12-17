FROM node:20-alpine

WORKDIR /app

# bcrypt may need to compile from source on musl if no prebuilt binary matches.
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
    && addgroup -g 1001 -S nodejs \
    && adduser -S backend -u 1001

COPY package*.json ./
RUN npm ci --omit=dev \
    && npm cache clean --force \
    && apk del .build-deps

COPY --chown=backend:nodejs . .

USER backend

EXPOSE 3001

CMD ["node", "server.js"]
