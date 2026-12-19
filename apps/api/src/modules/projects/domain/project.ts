export const projectStatuses = ["planned", "active", "complete", "archived"] as const;
export type ProjectStatus = typeof projectStatuses[number];

export type Project = {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateProjectInput = Pick<Project, "name" | "description">;
export type UpdateProjectInput = Partial<Pick<Project, "name" | "description" | "status">>;

export function mapProject(project: Project) {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
