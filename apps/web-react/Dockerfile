FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY . .
RUN bun install --filter @aurora/web-react && bun --cwd apps/web-react run build

FROM nginx:1.27-alpine
COPY apps/web-react/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web-react/dist /usr/share/nginx/html
EXPOSE 8080
