import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import type { InitializedDatabase } from "./database";
import { addContestRoutes, loadContests } from "./web-contests";
import { addQuestionRoutes, loadWebQuestions, loadWebTqr } from "./web-questions";
import { addStudyReportRoutes } from "./web-reports";
import { addHistoryRoutes } from "./web-history";
import { addContestManagementRoutes } from "./web-contest-management";
import { addProgrammingProjectRoutes } from "./web-projects";
import { addTimerRoutes, finishWebClock } from "./web-timers";
import { addTopicManagementRoutes } from "./web-topics";
import { addSettingsAndBackupRoutes } from "./web-settings";
import { addPersonalRoutes } from "./web-personal";
import { addGamificationRoutes, awardWebXp } from "./web-gamification";
import { completeProgrammingCourse, getProgrammingCurriculum } from "../src/lib/db/programming-curriculum";
import { ASSESSMENT, evaluateAssessment, PROGRAMMING_COURSES, type AssessmentScores } from "../src/lib/programming-plan";
import type { WebActiveStudySession, WebStudySession } from "../src/lib/web-study";

const PWA_PUBLIC_PATHS = new Set(["/api/health", "/manifest.webmanifest", "/sw.js"]);

export function protectWebApp(
  app: Hono,
  username?: string,
  password?: string,
  disableAuth = false,
) {
  const auth = username && password ? basicAuth({ username, password, realm: "Operação Sigma" }) : null;
  app.use("*", async (context, next) => {
    const path = context.req.path;
    if (PWA_PUBLIC_PATHS.has(path) || path.startsWith("/icons/")) return next();
    if (disableAuth) return next();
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
    const [active] = await db.select<WebActiveStudySession[]>(
      "SELECT " + sessionColumns + ", CASE WHEN m.sessionId IS NOT NULL THEN 'pomodoro' WHEN t.sessionId IS NOT NULL THEN 'tqr' ELSE 'free' END AS mode,"
      + "s.webPausedAt AS pausedAt,s.webPausedMs AS pausedMs,s.webTimerRevision AS revision,"
      + "m.phase AS pomodoroPhase,m.phaseStartedAt AS pomodoroStartedAt,m.completedFocuses FROM " + sessionTables
      + " LEFT JOIN WebPomodoroSession m ON m.sessionId=s.id LEFT JOIN WebTqrSession t ON t.sessionId=s.id"
      + " WHERE " + recognized + " AND s.webClock = 1 AND s.isActive = 1",
    );
    return active ?? null;
  }

  app.use("*", async (context, next) => {
    if (context.req.method === "POST") {
      const origin = context.req.header("Origin");
      if (origin && (!URL.canParse(origin) || new URL(origin).host !== new URL(context.req.url).host)) {
        return context.json({ error: "Origem inválida." }, 403);
      }
      const contentType = context.req.header("Content-Type")?.toLowerCase() ?? "";
      const isBinaryBackup = context.req.path.endsWith("/backup/import");
      if (isBinaryBackup) {
        if (!contentType.startsWith("application/octet-stream")) {
          return context.json({ error: "Envie o arquivo .db como application/octet-stream." }, 415);
        }
      } else if (!contentType.startsWith("application/json")) {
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
    return context.json({ courses, active: await activeSession(), history, contests: await loadContests(db), questions: await loadWebQuestions(db), tqr: await loadWebTqr(db), timerNow: Date.now() });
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
    const mode = "mode" in body ? body.mode : "free";
    if (mode !== "free" && mode !== "pomodoro") return context.json({ error: "Modo de estudo inválido." }, 400);
    const code = body.code;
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

    const now = new Date().toISOString();
    db.atomic((database) => {
      const inserted = database.prepare(
        "INSERT OR IGNORE INTO StudySession (startedAt,disciplineId,isActive,lifeAreaId,webClock) "
        + "SELECT ?,id,1,lifeAreaId,1 FROM Discipline WHERE id=?",
      ).run(now, disciplineId);
      if (mode === "pomodoro" && inserted.changes) {
        database.prepare("INSERT INTO WebPomodoroSession (sessionId,phase,phaseStartedAt) VALUES (?,'focus',?)").run(inserted.lastInsertRowid, now);
      }
    });
    const active = await activeSession();
    if (!active || active.courseCode !== code || active.mode !== mode) {
      return context.json({ error: "Já há uma sessão em andamento." }, 409);
    }
    return context.json(active);
  });

  app.post("/sessions/:id/finish", async (context) => {
    const id = Number(context.req.param("id"));
    if (!Number.isSafeInteger(id) || id <= 0) return context.json({ error: "Sessão inválida." }, 400);
    const updated = db.atomic((database) => {
      const special = database.prepare(
        "SELECT 1 FROM WebTqrSession WHERE sessionId=? UNION ALL SELECT 1 FROM WebPomodoroSession WHERE sessionId=?",
      ).get(id, id);
      if (special) return false;
      finishWebClock(database, id, new Date());
      return true;
    });
    if (!updated) return context.json({ error: "Encerre a sessão pelo controle do modo em uso." }, 409);
    const [record] = await db.select<WebStudySession[]>(
      "SELECT " + sessionColumns + " FROM " + sessionTables + " WHERE " + recognized + " AND s.webClock = 1 AND s.id = ?", [id],
    );
    if (!record) return context.json({ error: "Sessão web não encontrada." }, 404);
    const minutes = Math.round(record.durationSec / 60);
    if (minutes > 0) awardWebXp(db, "MINUTE_STUDIED", minutes);
    return context.json(record);
  });
  addContestRoutes(app, db);
  addQuestionRoutes(app, db);
  addStudyReportRoutes(app, db);
  addHistoryRoutes(app, db);
  addProgrammingProjectRoutes(app, db);
  addContestManagementRoutes(app, db);
  addTopicManagementRoutes(app, db);
  addTimerRoutes(app, db);
  addSettingsAndBackupRoutes(app, db);
  addPersonalRoutes(app, db);
  addGamificationRoutes(app, db);
  return app;
}
