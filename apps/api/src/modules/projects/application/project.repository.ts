import type { CreateProjectInput, Project, UpdateProjectInput } from "../domain/project";

export interface ProjectRepository {
  listForOwner(ownerId: string): Promise<Project[]>;
  createForOwner(ownerId: string, input: CreateProjectInput): Promise<Project>;
  updateForOwner(ownerId: string, projectId: string, input: UpdateProjectInput): Promise<Project | null>;
  deleteForOwner(ownerId: string, projectId: string): Promise<boolean>;
}
