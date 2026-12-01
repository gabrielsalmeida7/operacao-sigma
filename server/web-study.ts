import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import type { DatabaseClient } from "../src/lib/db/database";
import { getProgrammingCurriculum } from "../src/lib/db/programming-curriculum";
import { PROGRAMMING_COURSES } from "../src/lib/programming-plan";
import type { WebStudySession } from "../src/lib/web-study";

export function protectWebApp(app: Hono, username?: string, password?: string) {
  const auth = username && password ? basicAuth({ username, password, realm: "Operação Sigma" }) : null;
  app.use("*", async (context, next) => {
    if (context.req.path === "/api/health") return next();
    context.header("Cache-Control", "no-store");
    if (!auth) return context.text("Acesso web pendente. Configure SIGMA_WEB_USER e SIGMA_WEB_PASSWORD.", 503);
    return auth(context, next);
  });
}

export function studyRoutes(db: DatabaseClient) {
  const app = new Hono();
  const sessionColumns = "s.id, p.courseCode, s.startedAt, s.endedAt, s.durationSec";
  const sessionTables = "StudySession s JOIN ProgrammingCourseProgress p ON p.disciplineId = s.disciplineId";

  async function activeSession() {
    const [active] = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE s.webClock = 1 AND s.isActive = 1",
    );
    return active ?? null;
  }

  app.use("*", async (context, next) => {
    if (context.req.method === "POST") {
      const origin = context.req.header("Origin");
      if (origin && (!URL.canParse(origin) || new URL(origin).host !== new URL(context.req.url).host)) {
        return context.json({ error: "Origem inválida." }, 403);
      }
      if (!context.req.header("Content-Type")?.toLowerCase().startsWith("application/json")) {
        return context.json({ error: "Envie JSON." }, 415);
      }
    }
    return next();
  });

  app.get("/", async (context) => {
    const current = await getProgrammingCurriculum(db);
    const courses = PROGRAMMING_COURSES.map((course) => {
      const record = current.find((entry) => entry.courseCode === course.code);
      return { code: course.code, name: course.disciplineName, hours: course.hours,
        status: record?.status ?? "locked", missing: record?.missing ?? course.prerequisites };
    });
    const history = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE s.endedAt IS NOT NULL ORDER BY s.endedAt DESC, s.id DESC LIMIT 50",
    );
    return context.json({ courses, active: await activeSession(), history });
  });

  app.post("/sessions", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    if (!body || typeof body !== "object" || !("code" in body) || typeof body.code !== "string") {
      return context.json({ error: "Selecione uma disciplina." }, 400);
    }
    const current = (await getProgrammingCurriculum(db)).find((row) => row.courseCode === body.code);
    if (!current) return context.json({ error: "Disciplina não encontrada." }, 404);
    if (current.status === "locked") return context.json({ error: "Conclua os pré-requisitos primeiro." }, 409);

    await db.execute(
      "INSERT OR IGNORE INTO StudySession (startedAt, disciplineId, isActive, lifeAreaId, webClock) "
        + "SELECT ?, id, 1, lifeAreaId, 1 FROM Discipline WHERE id = ?",
      [new Date().toISOString(), current.disciplineId],
    );
    const active = await activeSession();
    if (!active || active.courseCode !== body.code) {
      return context.json({ error: "Já há uma sessão em andamento." }, 409);
    }
    return context.json(active);
  });

  app.post("/sessions/:id/finish", async (context) => {
    const id = Number(context.req.param("id"));
    if (!Number.isSafeInteger(id) || id <= 0) return context.json({ error: "Sessão inválida." }, 400);
    const now = new Date();
    await db.execute(
      "UPDATE StudySession SET endedAt = ?, isActive = 0, durationSec = MAX(0, unixepoch(?) - unixepoch(startedAt)) "
        + "WHERE id = ? AND webClock = 1 AND isActive = 1",
      [now.toISOString(), now.toISOString(), id],
    );
    const [record] = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE s.webClock = 1 AND s.id = ?", [id],
    );
    if (!record) return context.json({ error: "Sessão web não encontrada." }, 404);
    return context.json(record);
  });
  return app;
}
