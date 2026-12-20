import { describe, expect, test } from "bun:test";
import { createTotpSecret, decryptTotpSecret, encryptTotpSecret, matchingTotpStep, totpAt } from "./totp";

describe("TOTP helpers", () => {
  test("matches the RFC 6238 SHA-1 test vector", async () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // ASCII "12345678901234567890" in Base32
    expect(await totpAt(secret, 59_000)).toBe("287082");
    expect(await matchingTotpStep(secret, "287082", 59_000)).toBe(1);
  });

  test("creates valid secrets and encrypts them at rest", async () => {
    const secret = createTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(await decryptTotpSecret(await encryptTotpSecret(secret))).toBe(secret);
  });
});
