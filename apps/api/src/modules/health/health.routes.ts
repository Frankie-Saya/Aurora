import { Hono } from "hono";
import { sql } from "../../infrastructure/database/postgres";
import { redis } from "../../infrastructure/cache/redis";

export const healthRoutes = new Hono()
  .get("/live", (c) => c.json({ status: "ok" }))
  .get("/ready", async (c) => {
    try {
      await sql`select 1`;
      await redis.ping();
      return c.json({ status: "ready", dependencies: { postgres: "ok", redis: "ok" } });
    } catch {
      return c.json({ status: "not_ready" }, 503);
    }
  });
