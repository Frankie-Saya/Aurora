import { describe, expect, test } from "bun:test";
import { validProfile } from "./account.routes";

describe("account profile validation", () => {
  test("accepts supported profile fields", () => {
    expect(validProfile({ displayName: "Aurora Member", phoneNumber: "+1 555 123 4567", avatarUrl: "https://images.example/avatar.png" })).toBe(true);
    expect(validProfile({ phoneNumber: null, avatarUrl: null })).toBe(true);
    expect(validProfile({ phoneNumber: "", avatarUrl: "" })).toBe(true);
  });

  test("rejects unsafe avatar URLs and unknown fields", () => {
    expect(validProfile({ avatarUrl: "javascript:alert(1)" })).toBe(false);
    expect(validProfile({ role: "admin" })).toBe(false);
    expect(validProfile({ displayName: "x".repeat(81) })).toBe(false);
  });
});
