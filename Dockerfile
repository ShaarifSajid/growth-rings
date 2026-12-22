FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY core core
COPY apps apps
ENV HOST=0.0.0.0
USER node
CMD ["node", "apps/rings/server.js"]
