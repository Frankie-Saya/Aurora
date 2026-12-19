FROM oven/bun:1.5.0-alpine
WORKDIR /app
COPY . .
RUN bun install --filter @aurora/api
WORKDIR /app/apps/api
ENV NODE_ENV=production
EXPOSE 3000
USER bun
CMD ["bun", "src/index.ts"]
