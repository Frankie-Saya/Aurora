import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./config/env";
import { healthRoutes } from "./modules/health/health.routes";
import { authRoutes } from "./modules/auth/auth.routes";
import { requireAuth } from "./modules/auth/auth.routes";
import { migrate } from "./infrastructure/database/migrate";
import { sql } from "./infrastructure/database/postgres";
import { projectRoutes } from "./modules/projects/transport/project.routes";

await migrate();

const app = new Hono();
app.use("/api/*", cors({ origin: env.webOrigin, credentials: true, allowHeaders: ["Content-Type", "Authorization"], allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] }));
app.get("/", (c) => c.json({ name: "Aurora API", version: "0.1.0", docs: "/api/v1" }));
app.route("/health", healthRoutes);
app.route("/api/v1/auth", authRoutes);
app.route("/api/v1/projects", projectRoutes);
app.get("/api/v1/me", async (c) => {
  const claims = await requireAuth(c.req.header("Authorization"));
  if (!claims || typeof claims.sub !== "string") return c.json({ error: { code: "UNAUTHENTICATED", message: "A valid access token is required" } }, 401);
  const [user] = await sql<{ id: string; email: string; role: string; created_at: Date }[]>`select id, email, role, created_at from users where id = ${claims.sub} limit 1`;
  if (!user) return c.json({ error: { code: "UNAUTHENTICATED", message: "Account no longer exists" } }, 401);
  return c.json({ data: { id: user.id, email: user.email, role: user.role, createdAt: user.created_at } });
});
app.get("/api/v1/admin/users", async (c) => {
  const claims = await requireAuth(c.req.header("Authorization"));
  if (!claims || typeof claims.sub !== "string") return c.json({ error: { code: "UNAUTHENTICATED", message: "A valid access token is required" } }, 401);
  if (claims.role !== "admin") return c.json({ error: { code: "FORBIDDEN", message: "The admin role is required" } }, 403);
  const users = await sql<{ id: string; email: string; role: string; created_at: Date }[]>`select id, email, role, created_at from users order by created_at desc limit 100`;
  return c.json({ data: users.map(({ id, email, role, created_at }) => ({ id, email, role, createdAt: created_at })) });
});
app.notFound((c) => c.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404));
app.onError((error, c) => {
  console.error(error);
  return c.json({ error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } }, 500);
});

console.info(`Aurora API listening on :${env.port}`);
export default { port: env.port, fetch: app.fetch };
