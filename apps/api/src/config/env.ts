const required = (name: string, fallback?: string): string => {
  const value = Bun.env[name] ?? fallback;
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

export const env = {
  port: Number(Bun.env.API_PORT ?? 3000),
  databaseUrl: required("DATABASE_URL", "postgres://aurora:aurora@localhost:5432/aurora"),
  redisUrl: required("REDIS_URL", "redis://localhost:6379"),
  jwtSecret: required("JWT_SECRET", "local-development-secret-change-me-32chars"),
  totpEncryptionKey: required("TOTP_ENCRYPTION_KEY", "local-totp-encryption-key-change-me-32chars"),
  issuer: required("JWT_ISSUER", "aurora-api"),
  audience: required("JWT_AUDIENCE", "aurora-portal"),
  webOrigin: required("WEB_ORIGIN", "http://localhost:5173"),
};

if (env.jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
if (env.totpEncryptionKey.length < 32) throw new Error("TOTP_ENCRYPTION_KEY must be at least 32 characters");
