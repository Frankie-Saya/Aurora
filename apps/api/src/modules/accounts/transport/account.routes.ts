import { Hono } from "hono";
import { requireAuth, revokeUserRefreshSessions } from "../../auth/auth.routes";
import { createRecoveryCodes, createTotpSecret, decryptTotpSecret, encryptTotpSecret, matchingTotpStep } from "../../auth/totp";
import { sql } from "../../../infrastructure/database/postgres";
import { redis } from "../../../infrastructure/cache/redis";

type Account = { id: string; email: string; role: string; display_name: string; phone_number: string | null; avatar_url: string | null; created_at: Date; mfa_enabled: boolean };
const error = (code: string, message: string) => ({ error: { code, message } });

async function userIdFrom(c: any) {
  const claims = await requireAuth(c.req.header("Authorization"));
  if (!claims || typeof claims.sub !== "string") return { response: c.json(error("UNAUTHENTICATED", "A valid access token is required"), 401) };
  return { userId: claims.sub };
}

async function bodyJson(c: { req: { json: () => Promise<unknown> } }) {
  try { return await c.req.json(); } catch { return null; }
}

export function validProfile(value: unknown): value is { displayName?: string; phoneNumber?: string | null; avatarUrl?: string | null } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body);
  if (!keys.length || keys.some(key => !["displayName", "phoneNumber", "avatarUrl"].includes(key))) return false;
  if (body.displayName !== undefined && (typeof body.displayName !== "string" || body.displayName.trim().length > 80)) return false;
  if (body.phoneNumber !== undefined && body.phoneNumber !== null && (typeof body.phoneNumber !== "string" || (body.phoneNumber.trim().length > 0 && !/^\+?[0-9 ()-]{7,32}$/.test(body.phoneNumber.trim())))) return false;
  if (body.avatarUrl !== undefined && body.avatarUrl !== null) {
    if (typeof body.avatarUrl !== "string" || body.avatarUrl.length > 2048) return false;
    if (body.avatarUrl.trim().length > 0) {
      try {
        const url = new URL(body.avatarUrl);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
      } catch { return false; }
    }
  }
  return true;
}

export const accountRoutes = new Hono()
  .get("/", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const [user] = await sql<Account[]>`select id, email, role, display_name, phone_number, avatar_url, created_at, mfa_enabled from users where id = ${auth.userId} limit 1`;
    if (!user) return c.json(error("UNAUTHENTICATED", "Account no longer exists"), 401);
    return c.json({ data: { id: user.id, email: user.email, role: user.role, displayName: user.display_name, phoneNumber: user.phone_number, avatarUrl: user.avatar_url, createdAt: user.created_at, mfaEnabled: user.mfa_enabled } });
  })
  .patch("/", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const body = await bodyJson(c);
    if (!validProfile(body)) return c.json(error("INVALID_REQUEST", "Provide a valid display name, phone number, or HTTP(S) avatar URL"), 400);
    const displayName = body.displayName === undefined ? undefined : body.displayName.trim();
    const phoneNumber = body.phoneNumber === undefined ? undefined : (body.phoneNumber?.trim() || null);
    const avatarUrl = body.avatarUrl === undefined ? undefined : (body.avatarUrl?.trim() || null);
    const [user] = await sql<{ id: string; email: string; role: string; display_name: string; phone_number: string | null; avatar_url: string | null }[]>`
      update users set
        display_name = coalesce(${displayName ?? null}, display_name),
        phone_number = case when ${body.phoneNumber !== undefined} then ${phoneNumber ?? null} else phone_number end,
        avatar_url = case when ${body.avatarUrl !== undefined} then ${avatarUrl ?? null} else avatar_url end,
        updated_at = now()
      where id = ${auth.userId}
      returning id, email, role, display_name, phone_number, avatar_url`;
    return c.json({ data: { id: user.id, email: user.email, role: user.role, displayName: user.display_name, phoneNumber: user.phone_number, avatarUrl: user.avatar_url } });
  })
  .post("/password", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const body = await bodyJson(c);
    if (!body || typeof body !== "object") return c.json(error("INVALID_REQUEST", "Provide your current password and a new password"), 400);
    const { currentPassword, newPassword } = body as Record<string, unknown>;
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" || newPassword.length < 10 || newPassword.length > 128) return c.json(error("INVALID_REQUEST", "New password must be 10–128 characters"), 400);
    const [user] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${auth.userId} limit 1`;
    if (!user || !(await Bun.password.verify(currentPassword, user.password_hash))) return c.json(error("INVALID_CREDENTIALS", "Current password is incorrect"), 401);
    if (currentPassword === newPassword) return c.json(error("INVALID_REQUEST", "Choose a new password different from the current password"), 400);
    const passwordHash = await Bun.password.hash(newPassword, { algorithm: "argon2id" });
    await sql`update users set password_hash = ${passwordHash}, updated_at = now() where id = ${auth.userId}`;
    await revokeUserRefreshSessions(auth.userId);
    return c.json({ data: { passwordChanged: true, signedOutOtherSessions: true } });
  })
  .get("/mfa", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const [user] = await sql<{ mfa_enabled: boolean }[]>`select mfa_enabled from users where id = ${auth.userId}`;
    const [codes] = await sql<{ remaining: number }[]>`select count(*)::int as remaining from mfa_recovery_codes where user_id = ${auth.userId} and used_at is null`;
    return c.json({ data: { enabled: user?.mfa_enabled ?? false, recoveryCodesRemaining: codes?.remaining ?? 0 } });
  })
  .post("/mfa/setup", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const body = await bodyJson(c) as { currentPassword?: unknown } | null;
    if (typeof body?.currentPassword !== "string") return c.json(error("INVALID_REQUEST", "Enter your current password to set up two-factor authentication"), 400);
    const [user] = await sql<{ password_hash: string; mfa_enabled: boolean }[]>`select password_hash, mfa_enabled from users where id = ${auth.userId}`;
    if (!user || !(await Bun.password.verify(body.currentPassword, user.password_hash))) return c.json(error("INVALID_CREDENTIALS", "Current password is incorrect"), 401);
    if (user.mfa_enabled) return c.json(error("MFA_ALREADY_ENABLED", "Two-factor authentication is already enabled"), 409);
    const totpSecret = createTotpSecret();
    await sql`update users set totp_secret = ${await encryptTotpSecret(totpSecret)} where id = ${auth.userId}`;
    const label = encodeURIComponent(`Aurora:${(await sql<{ email: string }[]>`select email from users where id = ${auth.userId}`)[0].email}`);
    return c.json({ data: { secret: totpSecret, otpauthUri: `otpauth://totp/${label}?secret=${totpSecret}&issuer=Aurora&algorithm=SHA1&digits=6&period=30` } });
  })
  .post("/mfa/enable", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const body = await bodyJson(c) as { code?: unknown } | null;
    if (typeof body?.code !== "string") return c.json(error("INVALID_REQUEST", "Enter the six-digit code from your authenticator app"), 400);
    const [user] = await sql<{ totp_secret: string | null; mfa_enabled: boolean }[]>`select totp_secret, mfa_enabled from users where id = ${auth.userId}`;
    if (!user?.totp_secret) return c.json(error("MFA_SETUP_REQUIRED", "Start two-factor setup first"), 409);
    if (user.mfa_enabled) return c.json(error("MFA_ALREADY_ENABLED", "Two-factor authentication is already enabled"), 409);
    const attemptsKey = `auth:mfa:setup:${auth.userId}`;
    const attempts = await redis.incr(attemptsKey);
    if (attempts === 1) await redis.expire(attemptsKey, 600);
    const step = attempts > 5 ? null : await matchingTotpStep(await decryptTotpSecret(user.totp_secret), body.code);
    if (step === null) return c.json(error("INVALID_MFA_CODE", "The code is invalid or expired"), 401);
    const recoveryCodes = createRecoveryCodes();
    const recoveryHashes: string[] = [];
    for (const code of recoveryCodes) recoveryHashes.push(await Bun.password.hash(code, { algorithm: "argon2id" }));
    let enabled = false;
    await sql.begin(async tx => {
      const updated = await tx`update users set mfa_enabled = true, totp_last_step = ${step} where id = ${auth.userId} and mfa_enabled = false and totp_secret = ${user.totp_secret} and totp_last_step < ${step} returning id`;
      if (!updated.length) return;
      for (const codeHash of recoveryHashes) await tx`insert into mfa_recovery_codes (user_id, code_hash) values (${auth.userId}, ${codeHash})`;
      enabled = true;
    });
    if (!enabled) return c.json(error("MFA_SETUP_EXPIRED", "The setup secret has changed or the code has already been used. Start setup again."), 409);
    await redis.del(attemptsKey);
    await revokeUserRefreshSessions(auth.userId);
    return c.json({ data: { enabled: true, recoveryCodes } });
  })
  .post("/mfa/disable", async (c) => {
    const auth = await userIdFrom(c);
    if ("response" in auth) return auth.response;
    const body = await bodyJson(c) as { currentPassword?: unknown; code?: unknown } | null;
    if (typeof body?.currentPassword !== "string" || typeof body.code !== "string") return c.json(error("INVALID_REQUEST", "Enter your current password and authenticator code"), 400);
    const [user] = await sql<{ password_hash: string; totp_secret: string | null; mfa_enabled: boolean }[]>`select password_hash, totp_secret, mfa_enabled from users where id = ${auth.userId}`;
    if (!user || !(await Bun.password.verify(body.currentPassword, user.password_hash))) return c.json(error("INVALID_CREDENTIALS", "Current password is incorrect"), 401);
    if (!user.mfa_enabled || !user.totp_secret) return c.json(error("MFA_NOT_ENABLED", "Two-factor authentication is not enabled"), 409);
    const attemptsKey = `auth:mfa:disable:${auth.userId}`;
    const attempts = await redis.incr(attemptsKey);
    if (attempts === 1) await redis.expire(attemptsKey, 600);
    const step = attempts > 5 ? null : await matchingTotpStep(await decryptTotpSecret(user.totp_secret), body.code);
    if (step === null) return c.json(error("INVALID_MFA_CODE", "The authenticator code is invalid or expired"), 401);
    const disabled = await sql`update users set mfa_enabled = false, totp_secret = null, totp_last_step = -1 where id = ${auth.userId} and mfa_enabled = true and totp_last_step < ${step} returning id`;
    if (!disabled.length) return c.json(error("INVALID_MFA_CODE", "This authenticator code has already been used"), 401);
    await sql`delete from mfa_recovery_codes where user_id = ${auth.userId}`;
    await redis.del(attemptsKey);
    await revokeUserRefreshSessions(auth.userId);
    return c.json({ data: { enabled: false } });
  });
