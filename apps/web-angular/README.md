# Angular portal

This standalone Angular application is the second Aurora portal implementation. It uses the same `/api/v1` auth and projects contract as the React portal and is served by Nginx in its own container.

Run `bun --cwd apps/web-angular run start` for development or `bun --cwd apps/web-angular run build` for a production build. In Compose, open [http://localhost:8081](http://localhost:8081). Its Nginx container proxies API requests to the `api` service.

The access token stays in memory. Refresh uses the API's HTTP-only cookie and rotates the Redis-backed session. Project reads and writes send the bearer access token.
