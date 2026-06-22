FROM node:20-slim

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

# Prisma client generated from web schema at build time
COPY --from=web-context /app/node_modules/.prisma /app/node_modules/.prisma 2>/dev/null || true

CMD ["npm", "start"]
