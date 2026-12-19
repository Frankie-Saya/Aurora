import { sql } from "../../../infrastructure/database/postgres";
import type { ProjectRepository } from "../application/project.repository";
import type { CreateProjectInput, Project, ProjectStatus, UpdateProjectInput } from "../domain/project";

type ProjectRow = { id: string; owner_id: string; name: string; description: string; status: ProjectStatus; created_at: Date; updated_at: Date };
const toProject = (row: ProjectRow): Project => ({ id: row.id, ownerId: row.owner_id, name: row.name, description: row.description, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at });

export const postgresProjectRepository: ProjectRepository = {
  async listForOwner(ownerId) {
    const rows = await sql<ProjectRow[]>`select id, owner_id, name, description, status, created_at, updated_at from projects where owner_id = ${ownerId} order by updated_at desc`;
    return rows.map(toProject);
  },
  async createForOwner(ownerId, input: CreateProjectInput) {
    const [row] = await sql<ProjectRow[]>`insert into projects (owner_id, name, description) values (${ownerId}, ${input.name}, ${input.description}) returning id, owner_id, name, description, status, created_at, updated_at`;
    return toProject(row);
  },
  async updateForOwner(ownerId, projectId, input: UpdateProjectInput) {
    const [row] = await sql<ProjectRow[]>`update projects set name = coalesce(${input.name ?? null}, name), description = coalesce(${input.description ?? null}, description), status = coalesce(${input.status ?? null}, status), updated_at = now() where id = ${projectId} and owner_id = ${ownerId} returning id, owner_id, name, description, status, created_at, updated_at`;
    return row ? toProject(row) : null;
  },
  async deleteForOwner(ownerId, projectId) {
    const rows = await sql`delete from projects where id = ${projectId} and owner_id = ${ownerId} returning id`;
    return rows.length > 0;
  },
};
