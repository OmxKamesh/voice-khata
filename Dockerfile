FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4180
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
EXPOSE 4180
CMD ["node", "server/index.mjs"]
