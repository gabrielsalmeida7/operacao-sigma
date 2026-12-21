import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import type { InitializedDatabase } from "./database";
import { addContestRoutes, loadContests } from "./web-contests";
import { addQuestionRoutes, loadWebQuestions, loadWebTqr } from "./web-questions";
import { addStudyReportRoutes } from "./web-reports";
import { addTopicManagementRoutes } from "./web-topics";
import { completeProgrammingCourse, getProgrammingCurriculum } from "../src/lib/db/programming-curriculum";
import { ASSESSMENT, evaluateAssessment, PROGRAMMING_COURSES, type AssessmentScores } from "../src/lib/programming-plan";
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

export function studyRoutes(db: InitializedDatabase["client"]) {
  const app = new Hono();
  const sessionColumns = "s.id, COALESCE(p.courseCode, 'concurso-' || d.id) AS courseCode, d.name AS disciplineName, "
    + "CASE WHEN p.courseCode IS NOT NULL THEN 'programacao' ELSE 'concurso' END AS area, s.startedAt, s.endedAt, s.durationSec";
  const sessionTables = "StudySession s JOIN Discipline d ON d.id = s.disciplineId "
    + "LEFT JOIN ProgrammingCourseProgress p ON p.disciplineId = d.id "
    + "LEFT JOIN LifeArea a ON a.id = COALESCE(s.lifeAreaId, d.lifeAreaId)";
  const recognized = "(p.courseCode IS NOT NULL OR a.slug = 'concurso')";

  async function activeSession() {
    const [active] = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE " + recognized + " AND s.webClock = 1 AND s.isActive = 1",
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
        status: record?.status ?? "locked", missing: record?.missing ?? course.prerequisites, evidence: record?.evidence };
    });
    const history = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE " + recognized + " AND s.endedAt IS NOT NULL ORDER BY s.endedAt DESC, s.id DESC LIMIT 50",
    );
    return context.json({ courses, active: await activeSession(), history, contests: await loadContests(db), questions: await loadWebQuestions(db), tqr: await loadWebTqr(db) });
  });

  app.post("/courses/:code/complete", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    if (!body || typeof body !== "object" || !("scores" in body) || !body.scores || typeof body.scores !== "object"
      || !("evidence" in body) || typeof body.evidence !== "string" || body.evidence.trim().length === 0
      || !("criteriaConfirmed" in body) || body.criteriaConfirmed !== true) {
      return context.json({ error: "Informe as quatro notas, as evidências e a confirmação dos critérios." }, 400);
    }
    if (body.evidence.length > 2000) return context.json({ error: "A referência das evidências deve ter até 2.000 caracteres." }, 400);
    const scores = body.scores as Record<string, unknown>;
    if (!ASSESSMENT.every(({ key }) => typeof scores[key] === "number") || !evaluateAssessment(scores as AssessmentScores)?.passed) {
      return context.json({ error: "A média deve ser de pelo menos 8,0 e cada componente precisa ter nota mínima 7,0." }, 400);
    }
    const code = context.req.param("code");
    const entry = (await getProgrammingCurriculum(db)).find((row) => row.courseCode === code);
    if (!entry) return context.json({ error: "Disciplina não encontrada." }, 404);
    if (entry.status === "locked") return context.json({ error: "Conclua os pré-requisitos primeiro." }, 409);
    await completeProgrammingCourse(db, code, scores as AssessmentScores, body.evidence, body.criteriaConfirmed);
    return context.json({ completed: true });
  });

  app.post("/sessions", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    if (!body || typeof body !== "object" || !("code" in body) || typeof body.code !== "string") {
      return context.json({ error: "Selecione uma disciplina." }, 400);
    }
    const contestId = /^concurso-([1-9][0-9]*)$/.exec(body.code)?.[1];
    let disciplineId: number | undefined;
    if (contestId) {
      const [subject] = await db.select<{ id: number }[]>(
        "SELECT d.id FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' AND d.id=?",
        [Number(contestId)],
      );
      disciplineId = subject?.id;
    } else {
      const current = (await getProgrammingCurriculum(db)).find((row) => row.courseCode === body.code);
      if (current?.status === "locked") return context.json({ error: "Conclua os pré-requisitos primeiro." }, 409);
      disciplineId = current?.disciplineId;
    }
    if (!disciplineId) return context.json({ error: "Disciplina não encontrada." }, 404);

    await db.execute(
      "INSERT OR IGNORE INTO StudySession (startedAt, disciplineId, isActive, lifeAreaId, webClock) "
        + "SELECT ?, id, 1, lifeAreaId, 1 FROM Discipline WHERE id = ?",
      [new Date().toISOString(), disciplineId],
    );
    const active = await activeSession();
    if (!active || active.courseCode !== body.code || (await loadWebTqr(db))?.sessionId === active.id) {
      return context.json({ error: "Já há uma sessão em andamento." }, 409);
    }
    return context.json(active);
  });

  app.post("/sessions/:id/finish", async (context) => {
    const id = Number(context.req.param("id"));
    if (!Number.isSafeInteger(id) || id <= 0) return context.json({ error: "Sessão inválida." }, 400);
    const [tqr] = await db.select<{ sessionId: number }[]>("SELECT sessionId FROM WebTqrSession WHERE sessionId=?", [id]);
    if (tqr) return context.json({ error: "Finalize o TQR na etapa de questões." }, 409);
    const now = new Date();
    await db.execute(
      "UPDATE StudySession SET endedAt = ?, isActive = 0, durationSec = MAX(0, unixepoch(?) - unixepoch(startedAt)) "
        + "WHERE id = ? AND webClock = 1 AND isActive = 1",
      [now.toISOString(), now.toISOString(), id],
    );
    const [record] = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE " + recognized + " AND s.webClock = 1 AND s.id = ?", [id],
    );
    if (!record) return context.json({ error: "Sessão web não encontrada." }, 404);
    return context.json(record);
  });
  addContestRoutes(app, db);
  addQuestionRoutes(app, db);
  addStudyReportRoutes(app, db);
  addTopicManagementRoutes(app, db);
  return app;
}
