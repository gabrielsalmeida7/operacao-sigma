import type Database from "better-sqlite3";
import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import type { WebProgrammingProject, WebProjectCourse, WebProjectTask } from "../src/lib/web-projects";

type ProjectRow = Omit<WebProgrammingProject, "tasks"> & { disciplineId: number | null; lifeAreaId: number };
type MutationResult = { id: number } | { error: string; status: 400 | 404 | 409 };

const programmingAreaSql = "SELECT id FROM LifeArea WHERE slug='programacao'";
const courseSql = "SELECT p.disciplineId,p.courseCode,d.name FROM ProgrammingCourseProgress p "
  + "JOIN Discipline d ON d.id=p.disciplineId JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='programacao'";
const projectSql = "SELECT p.id,p.title,p.description,p.disciplineId,p.priority,p.status,p.dueDate,p.completedAt,"
  + "course.courseCode,course.name AS courseName,COALESCE(p.lifeAreaId,(SELECT id FROM LifeArea WHERE slug='programacao')) AS lifeAreaId "
  + "FROM Project p LEFT JOIN (" + courseSql + ") course ON course.disciplineId=p.disciplineId "
  + "WHERE (p.lifeAreaId=(" + programmingAreaSql + ") OR (p.lifeAreaId IS NULL AND course.disciplineId IS NOT NULL))";
const missingProject = { error: "Projeto de Programação não encontrado.", status: 404 } as const;
const closedProject = { error: "Reabra o projeto para alterar suas subtarefas.", status: 409 } as const;

function readProject(database: Database.Database, id: number) {
  return database.prepare(projectSql + " AND p.id=?").get(id) as ProjectRow | undefined;
}

function syncProject(database: Database.Database, projectId: number, now: string) {
  database.prepare("UPDATE Project SET status=CASE WHEN EXISTS (SELECT 1 FROM Quest WHERE projectId=? AND status IN ('DONE','IN_PROGRESS')) "
    + "THEN 'IN_PROGRESS' ELSE 'NOT_STARTED' END,completedAt=NULL,updatedAt=? WHERE id=?")
    .run(projectId, now, projectId);
}

function validDueDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01") return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function clean(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : null;
}

function readProjectFields(body: Record<string, unknown> | null) {
  const title = clean(body?.title, 160);
  const description = clean(body?.description ?? "", 3000);
  const courseCode = clean(body?.courseCode ?? "", 30);
  const dueDate = clean(body?.dueDate ?? "", 10);
  const priority = body?.priority ?? "MEDIUM";
  if (!title || description === null || courseCode === null || dueDate === null || (dueDate && !validDueDate(dueDate))
    || (priority !== "HIGH" && priority !== "MEDIUM" && priority !== "LOW")) return null;
  return { title, description: description || null, courseCode, dueDate: dueDate || null, priority };
}

export function addProgrammingProjectRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/projects", async (context) => {
    const [projects, tasks, courses] = await Promise.all([
      db.select<ProjectRow[]>(projectSql + " ORDER BY p.status='DONE',p.dueDate IS NULL,p.dueDate,p.id DESC"),
      db.select<(WebProjectTask & { projectId: number })[]>(
        "SELECT id,title,status,projectId FROM Quest WHERE projectId IN (SELECT id FROM (" + projectSql + ")) ORDER BY id",
      ),
      db.select<WebProjectCourse[]>("SELECT courseCode,name FROM (" + courseSql + ") ORDER BY courseCode"),
    ]);
    const byProject = new Map<number, WebProjectTask[]>();
    for (const { projectId, ...task } of tasks) {
      const batch = byProject.get(projectId);
      if (batch) batch.push(task);
      else byProject.set(projectId, [task]);
    }
    return context.json({ courses, projects: projects.map(({ disciplineId: _discipline, lifeAreaId: _area, ...project }) =>
      ({ ...project, tasks: byProject.get(project.id) ?? [] })) });
  });

  app.post("/projects", async (context) => {
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const fields = readProjectFields(body);
    if (!fields) return context.json({ error: "Confira o título, a descrição, a disciplina, o prazo e a prioridade." }, 400);
    const id = body?.id;
    if (id !== undefined && (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)) {
      return context.json({ error: "Projeto inválido." }, 400);
    }
    const result = db.atomic<MutationResult>((database) => {
      if (id !== undefined && !readProject(database, id)) return missingProject;
      const area = database.prepare(programmingAreaSql).get() as { id: number } | undefined;
      if (!area) return { error: "Área de Programação não encontrada.", status: 404 };
      const course = fields.courseCode ? database.prepare(courseSql + " AND p.courseCode=?").get(fields.courseCode) as { disciplineId: number } | undefined : undefined;
      if (fields.courseCode && !course) return { error: "Selecione uma disciplina de Programação.", status: 400 };
      const values = [fields.title, fields.description, area.id, course?.disciplineId ?? null, fields.priority, fields.dueDate];
      const now = new Date().toISOString();
      if (id !== undefined) {
        database.prepare("UPDATE Project SET title=?,description=?,lifeAreaId=?,disciplineId=?,priority=?,dueDate=?,updatedAt=? WHERE id=?")
          .run(...values, now, id);
        return { id };
      }
      const inserted = database.prepare("INSERT INTO Project (title,description,lifeAreaId,disciplineId,priority,dueDate,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?)")
        .run(...values, now, now);
      return { id: Number(inserted.lastInsertRowid) };
    });
    return "error" in result ? context.json({ error: result.error }, result.status) : context.json(result, id === undefined ? 201 : 200);
  });

  app.post("/projects/:id/status", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ completed?: boolean }>().catch(() => null);
    if (typeof body?.completed !== "boolean") return context.json({ error: "Estado do projeto inválido." }, 400);
    const result = db.atomic<MutationResult>((database) => {
      const project = readProject(database, id);
      if (!project) return missingProject;
      if ((project.status === "DONE") === body.completed) return { id };
      const now = new Date().toISOString();
      if (body.completed) {
        if (database.prepare("SELECT 1 FROM Quest WHERE projectId=? AND status<>'DONE' LIMIT 1").get(id)) {
          return { error: "Conclua as subtarefas pendentes antes de concluir o projeto.", status: 409 };
        }
        database.prepare("UPDATE Project SET status='DONE',completedAt=?,updatedAt=? WHERE id=?").run(now, now, id);
      } else {
        syncProject(database, id, now);
      }
      return { id };
    });
    return "error" in result ? context.json({ error: result.error }, result.status) : context.json(result);
  });

  app.post("/projects/:id/tasks", async (context) => {
    const projectId = Number(context.req.param("id"));
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const title = clean(body?.title, 160);
    const id = body?.id;
    if (!title || (id !== undefined && (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1))) {
      return context.json({ error: "Informe um título válido para a subtarefa." }, 400);
    }
    const result = db.atomic<MutationResult>((database) => {
      const project = readProject(database, projectId);
      if (!project) return missingProject;
      if (project.status === "DONE") return closedProject;
      const now = new Date().toISOString();
      if (id !== undefined) {
        const updated = database.prepare("UPDATE Quest SET title=?,updatedAt=? WHERE id=? AND projectId=?").run(title, now, id, projectId);
        return updated.changes ? { id } : { error: "Subtarefa não encontrada.", status: 404 };
      }
      const inserted = database.prepare("INSERT INTO Quest (title,lifeAreaId,disciplineId,projectId,priority,dueDate,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?)")
        .run(title, project.lifeAreaId, project.disciplineId, projectId, project.priority, project.dueDate, now, now);
      syncProject(database, projectId, now);
      return { id: Number(inserted.lastInsertRowid) };
    });
    return "error" in result ? context.json({ error: result.error }, result.status) : context.json(result, id === undefined ? 201 : 200);
  });

  app.post("/projects/:id/tasks/:task/status", async (context) => {
    const projectId = Number(context.req.param("id"));
    const id = Number(context.req.param("task"));
    const body = await context.req.json<{ completed?: boolean }>().catch(() => null);
    if (typeof body?.completed !== "boolean") return context.json({ error: "Estado da subtarefa inválido." }, 400);
    const result = db.atomic<MutationResult>((database) => {
      const project = readProject(database, projectId);
      if (!project) return missingProject;
      if (project.status === "DONE") return closedProject;
      const task = database.prepare("SELECT status FROM Quest WHERE id=? AND projectId=?").get(id, projectId) as Pick<WebProjectTask, "status"> | undefined;
      if (!task) return { error: "Subtarefa não encontrada.", status: 404 };
      if ((task.status === "DONE") === body.completed) return { id };
      const now = new Date().toISOString();
      database.prepare("UPDATE Quest SET status=?,completedAt=?,updatedAt=? WHERE id=? AND projectId=?")
        .run(body.completed ? "DONE" : "NOT_STARTED", body.completed ? now : null, now, id, projectId);
      syncProject(database, projectId, now);
      return { id };
    });
    return "error" in result ? context.json({ error: result.error }, result.status) : context.json(result);
  });
}
