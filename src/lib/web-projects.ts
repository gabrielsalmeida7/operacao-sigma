import type { ProjectStatus, QuestPriority, QuestStatus } from "./db/types";

export interface WebProjectCourse {
  courseCode: string;
  name: string;
}

export interface WebProjectTask {
  id: number;
  title: string;
  status: QuestStatus;
}

export interface WebProgrammingProject {
  id: number;
  title: string;
  description: string | null;
  courseCode: string | null;
  courseName: string | null;
  dueDate: string | null;
  completedAt: string | null;
  priority: QuestPriority;
  status: ProjectStatus;
  tasks: WebProjectTask[];
}

export interface WebProgrammingProjects {
  projects: WebProgrammingProject[];
  courses: WebProjectCourse[];
}
