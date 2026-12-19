import { Hono } from "hono";
import { sign, verify } from "hono/jwt";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { env } from "../../config/env";
import { sql } from "../../infrastructure/database/postgres";
import { redis } from "../../infrastructure/cache/redis";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;
const COOKIE_NAME = "aurora_refresh";
const cookieOptions = { httpOnly: true, secure: Bun.env.NODE_ENV === "production", sameSite: "Strict" as const, path: "/api/v1/auth", maxAge: REFRESH_TTL_SECONDS };
type User = { id: string; email: string; password_hash: string; role: string };

async function issueAccessToken(user: User) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: user.id, email: user.email, role: user.role, iss: env.issuer, aud: env.audience, iat: now, exp: now + ACCESS_TTL_SECONDS }, env.jwtSecret, "HS256");
}

async function issueRefreshSession(userId: string) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await redis.set(`auth:refresh:${token}`, userId, "EX", REFRESH_TTL_SECONDS);
  return token;
}

function validCredentials(body: unknown): body is { email: string; password: string } {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return typeof value.email === "string" && value.email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)
    && typeof value.password === "string" && value.password.length >= 10 && value.password.length <= 128;
}

export const authRoutes = new Hono()
  .post("/register", async (c) => {
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json({ error: { code: "INVALID_REQUEST", message: "Expected a JSON body" } }, 400); }
    if (!validCredentials(body)) return c.json({ error: { code: "INVALID_CREDENTIALS", message: "Provide a valid email and password of at least 10 characters" } }, 400);
    const email = body.email.trim().toLowerCase();
    const passwordHash = await Bun.password.hash(body.password, { algorithm: "argon2id" });
    try {
      const [user] = await sql<User[]>`insert into users (email, password_hash) values (${email}, ${passwordHash}) returning id, email, password_hash, role`;
      const accessToken = await issueAccessToken(user);
      setCookie(c, COOKIE_NAME, await issueRefreshSession(user.id), cookieOptions);
      return c.json({ data: { accessToken, tokenType: "Bearer", expiresIn: ACCESS_TTL_SECONDS, user: { id: user.id, email: user.email, role: user.role } } }, 201);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") return c.json({ error: { code: "EMAIL_IN_USE", message: "An account with this email already exists" } }, 409);
      throw error;
    }
  })
  .post("/login", async (c) => {
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json({ error: { code: "INVALID_REQUEST", message: "Expected a JSON body" } }, 400); }
    if (!validCredentials(body)) return c.json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect" } }, 401);
    const email = body.email.trim().toLowerCase();
    const [user] = await sql<User[]>`select id, email, password_hash, role from users where email = ${email} limit 1`;
    const valid = user ? await Bun.password.verify(body.password, user.password_hash) : false;
    if (!user || !valid) return c.json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect" } }, 401);
    setCookie(c, COOKIE_NAME, await issueRefreshSession(user.id), cookieOptions);
    return c.json({ data: { accessToken: await issueAccessToken(user), tokenType: "Bearer", expiresIn: ACCESS_TTL_SECONDS, user: { id: user.id, email: user.email, role: user.role } } });
  })
  .post("/refresh", async (c) => {
    const oldToken = getCookie(c, COOKIE_NAME);
    if (!oldToken) return c.json({ error: { code: "UNAUTHENTICATED", message: "Refresh session is missing or expired" } }, 401);
    const userId = await redis.getdel(`auth:refresh:${oldToken}`);
    if (!userId) { deleteCookie(c, COOKIE_NAME, { path: "/api/v1/auth" }); return c.json({ error: { code: "UNAUTHENTICATED", message: "Refresh session is missing or expired" } }, 401); }
    const [user] = await sql<User[]>`select id, email, password_hash, role from users where id = ${userId} limit 1`;
    if (!user) { await redis.del(`auth:refresh:${oldToken}`); deleteCookie(c, COOKIE_NAME, { path: "/api/v1/auth" }); return c.json({ error: { code: "UNAUTHENTICATED", message: "Account no longer exists" } }, 401); }
    const nextToken = await issueRefreshSession(user.id);
    setCookie(c, COOKIE_NAME, nextToken, cookieOptions);
    return c.json({ data: { accessToken: await issueAccessToken(user), tokenType: "Bearer", expiresIn: ACCESS_TTL_SECONDS } });
  })
  .post("/logout", async (c) => {
    const token = getCookie(c, COOKIE_NAME);
    if (token) await redis.del(`auth:refresh:${token}`);
    deleteCookie(c, COOKIE_NAME, { path: "/api/v1/auth" });
    return c.json({ data: { loggedOut: true } });
  });

export async function requireAuth(authorization: string | undefined) {
  if (!authorization?.startsWith("Bearer ")) return null;
  try {
    const claims = await verify(authorization.slice(7), env.jwtSecret, "HS256");
    if (claims.iss !== env.issuer || claims.aud !== env.audience) return null;
    return claims;
  } catch { return null; }
}
