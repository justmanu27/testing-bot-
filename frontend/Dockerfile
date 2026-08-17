FROM node:18-alpine AS builder

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci

# Copy source code
COPY . .

# Build-time environment variable for API URL
ARG NEXT_PUBLIC_ROOT_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_ROOT_API_URL=$NEXT_PUBLIC_ROOT_API_URL

# Build the application
RUN npm run build

FROM node:18-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Copy built assets
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["node", "server.js"]
