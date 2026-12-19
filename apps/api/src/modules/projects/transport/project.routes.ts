import { Hono } from "hono";
import { requireAuth } from "../../auth/auth.routes";
import { projectStatuses, mapProject } from "../domain/project";
import { postgresProjectRepository } from "../infrastructure/postgres-project.repository";

const invalidBody = (message: string) => ({ error: { code: "INVALID_REQUEST", message } });
export function validCreate(body: unknown): body is { name: string; description?: string } {
  if (!body || typeof body !== "object") return false;
  const value = body as Record<string, unknown>;
  return typeof value.name === "string" && value.name.trim().length >= 2 && value.name.trim().length <= 80
    && (value.description === undefined || (typeof value.description === "string" && value.description.length <= 500));
}
export function validUpdate(body: unknown): body is { name?: string; description?: string; status?: typeof projectStatuses[number] } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const value = body as Record<string, unknown>;
  const keys = Object.keys(value);
  return keys.length > 0 && keys.every((key) => ["name", "description", "status"].includes(key))
    && (value.name === undefined || (typeof value.name === "string" && value.name.trim().length >= 2 && value.name.trim().length <= 80))
    && (value.description === undefined || (typeof value.description === "string" && value.description.length <= 500))
    && (value.status === undefined || projectStatuses.includes(value.status as typeof projectStatuses[number]));
}
async function currentUser(c: { req: { header: (name: string) => string | undefined }; json: (body: unknown, status?: 200 | 401) => Response }) {
  const claims = await requireAuth(c.req.header("Authorization"));
  if (!claims || typeof claims.sub !== "string") return { error: c.json({ error: { code: "UNAUTHENTICATED", message: "A valid access token is required" } }, 401) };
  return { userId: claims.sub };
}

export const projectRoutes = new Hono()
  .get("/", async (c) => {
    const auth = await currentUser(c);
    if ("error" in auth) return auth.error;
    const projects = await postgresProjectRepository.listForOwner(auth.userId);
    return c.json({ data: projects.map(mapProject) });
  })
  .post("/", async (c) => {
    const auth = await currentUser(c);
    if ("error" in auth) return auth.error;
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json(invalidBody("Expected a JSON body"), 400); }
    if (!validCreate(body)) return c.json(invalidBody("Name must be 2–80 characters and description must be at most 500 characters"), 400);
    const project = await postgresProjectRepository.createForOwner(auth.userId, { name: body.name.trim(), description: body.description?.trim() ?? "" });
    return c.json({ data: mapProject(project) }, 201);
  })
  .patch("/:projectId", async (c) => {
    const auth = await currentUser(c);
    if ("error" in auth) return auth.error;
    let body: unknown;
    try { body = await c.req.json(); } catch { return c.json(invalidBody("Expected a JSON body"), 400); }
    if (!validUpdate(body)) return c.json(invalidBody("Provide at least one valid name, description, or status field"), 400);
    const input = { ...body, ...(body.name ? { name: body.name.trim() } : {}) };
    const project = await postgresProjectRepository.updateForOwner(auth.userId, c.req.param("projectId"), input);
    if (!project) return c.json({ error: { code: "NOT_FOUND", message: "Project not found" } }, 404);
    return c.json({ data: mapProject(project) });
  })
  .delete("/:projectId", async (c) => {
    const auth = await currentUser(c);
    if ("error" in auth) return auth.error;
    const deleted = await postgresProjectRepository.deleteForOwner(auth.userId, c.req.param("projectId"));
    if (!deleted) return c.json({ error: { code: "NOT_FOUND", message: "Project not found" } }, 404);
    return c.body(null, 204);
  });
