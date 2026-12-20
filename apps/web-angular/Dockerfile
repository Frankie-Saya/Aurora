FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web-angular/package.json apps/web-angular/package.json
RUN bun install --filter @aurora/web-angular
COPY apps/web-angular apps/web-angular
WORKDIR /app/apps/web-angular
RUN bun run build

FROM nginx:1.27-alpine
COPY apps/web-angular/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web-angular/dist/aurora-web-angular/browser /usr/share/nginx/html
EXPOSE 8080
