import { describe, expect, test } from "bun:test";
import { projectRoutes, validCreate, validUpdate } from "./project.routes";

describe("project input validation", () => {
  test("accepts project names and optional bounded descriptions", () => {
    expect(validCreate({ name: "Aurora", description: "Portfolio app" })).toBe(true);
    expect(validCreate({ name: "  OK  " })).toBe(true);
    expect(validCreate({ name: "x" })).toBe(false);
    expect(validCreate({ name: "valid name", description: "x".repeat(501) })).toBe(false);
  });

  test("accepts only recognized update fields and statuses", () => {
    expect(validUpdate({ status: "active" })).toBe(true);
    expect(validUpdate({ name: "Renamed", description: "Updated" })).toBe(true);
    expect(validUpdate({ status: "blocked" })).toBe(false);
    expect(validUpdate({ ownerId: "another-user" })).toBe(false);
    expect(validUpdate({})).toBe(false);
  });

  test("requires a bearer token before reading project data", async () => {
    const response = await projectRoutes.request("/");
    expect(response.status).toBe(401);
  });
});
