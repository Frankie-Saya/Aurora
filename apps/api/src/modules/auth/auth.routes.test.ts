import { describe, expect, test } from "bun:test";
import { sign } from "hono/jwt";
import { authRoutes, requireAuth } from "./auth.routes";
import { env } from "../../config/env";

const tokenFor = (overrides: Record<string, unknown> = {}) => {
  const now = Math.floor(Date.now() / 1000);
  return sign({
    sub: "0f3b0c83-20c4-42a5-9e52-a061ea2550e7",
    email: "member@example.com",
    role: "member",
    iss: env.issuer,
    aud: env.audience,
    iat: now,
    exp: now + 60,
    ...overrides,
  }, env.jwtSecret, "HS256");
};

describe("access token validation", () => {
  test("rejects a missing or malformed bearer token", async () => {
    expect(await requireAuth(undefined)).toBeNull();
    expect(await requireAuth("Basic abc")).toBeNull();
    expect(await requireAuth("Bearer not-a-jwt")).toBeNull();
  });

  test("accepts a valid token with the configured issuer and audience", async () => {
    const token = await tokenFor();
    const claims = await requireAuth(`Bearer ${token}`);

    expect(claims?.sub).toBe("0f3b0c83-20c4-42a5-9e52-a061ea2550e7");
    expect(claims?.role).toBe("member");
  });

  test("rejects an expired token", async () => {
    const token = await tokenFor({ exp: Math.floor(Date.now() / 1000) - 1 });
    expect(await requireAuth(`Bearer ${token}`)).toBeNull();
  });

  test("rejects tokens issued for another service", async () => {
    const token = await tokenFor({ iss: "another-api" });
    expect(await requireAuth(`Bearer ${token}`)).toBeNull();
  });
});

describe("registration request validation", () => {
  test("rejects malformed registration without touching persistence", async () => {
    const response = await authRoutes.request("/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "short" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Provide a valid email and password of at least 10 characters",
      },
    });
  });
});
