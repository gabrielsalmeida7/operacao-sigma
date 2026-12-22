import type Database from "better-sqlite3";
import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import { advanceCycle, readCycle } from "./web-contests";
import { finishWebClock } from "./web-timers";
import { advanceWeightedDiscipline } from "./web-cycle-planning";
import { todayKey } from "../src/lib/dates";
import { evaluateAccuracyGate, initialTqrPhase, nextTqrPhase } from "../src/lib/study-cycles/tqrSession";
import type { TqrPhase, TopicStudyStatus } from "../src/lib/db/types";
import type { WebQuestionEntry, WebQuestionTopic, WebTqrSession } from "../src/lib/web-study";

type Store = InitializedDatabase["client"];
type Subject = { id: number; lifeAreaId: number; studyPhase?: "PDF" | "QUESTIONS" };
type Counts = { resolved: number; correct: number };
type ActiveTqr = WebTqrSession & { pausedAt: number | null; pausedMs: number; cycleId: number; lap: number; blockId: number; disciplineId: number; lifeAreaId: number };

const subjectSql = "SELECT d.id, d.lifeAreaId, d.studyPhase FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' AND d.id=?";
const topicSql = "SELECT id, name, lessonCode, referenceUrl, topicStatus FROM DisciplineTopic WHERE disciplineId=? AND webArchived=0 ORDER BY sortOrder, lessonCode, id";
const activeTqrSql = "SELECT t.sessionId, t.cycleId, t.blockId, t.lap, t.phase, t.phaseStartedAt, t.phasePauseBaseMs, s.webPausedAt AS pausedAt, s.webPausedMs AS pausedMs, t.topicId, "
  + "s.disciplineId, s.lifeAreaId, d.name AS disciplineName, p.name AS topicName, p.lessonCode, p.referenceUrl "
  + "FROM WebTqrSession t JOIN StudySession s ON s.id=t.sessionId JOIN Discipline d ON d.id=s.disciplineId "
  + "LEFT JOIN DisciplineTopic p ON p.id=t.topicId WHERE s.isActive=1 AND s.webClock=1";

export async function loadWebQuestions(db: Store) {
  return db.select<WebQuestionEntry[]>(
    "SELECT q.id, q.createdAt, q.resolvedCount, q.correctCount, q.isSimulado, q.segment, d.name AS disciplineName, p.name AS topicName, "
    + "CASE WHEN t.sessionId IS NULL THEN 0 ELSE 1 END AS isTqr "
    + "FROM QuestionLog q LEFT JOIN Discipline d ON d.id=q.disciplineId LEFT JOIN DisciplineTopic p ON p.id=q.topicId "
    + "LEFT JOIN LifeArea a ON a.id=COALESCE(q.lifeAreaId,d.lifeAreaId) LEFT JOIN WebTqrSession t ON t.sessionId=q.sessionId "
    + "WHERE a.slug='concurso' ORDER BY q.createdAt DESC, q.id DESC LIMIT 50",
  );
}

export async function loadWebTqr(db: Store) {
  const [session] = await db.select<WebTqrSession[]>(activeTqrSql);
  return session ?? null;
}

function counts(body: Record<string, unknown> | null): Counts | null {
  const resolved = body?.resolved;
  const correct = body?.correct;
  if (typeof resolved !== "number" || !Number.isSafeInteger(resolved) || resolved < 1 || resolved > 10000
    || typeof correct !== "number" || !Number.isSafeInteger(correct) || correct < 0 || correct > resolved) return null;
  return { resolved, correct };
}

export function recordQuestions(
  database: Database.Database,
  input: Counts & { subject: Subject; topicId: number | null; segment?: number | null; sessionId?: number; entryId?: string; mock?: boolean },
  now: string,
) {
  const { resolved, correct, subject, topicId, segment = null } = input;
  const log = database.prepare(
    "INSERT INTO QuestionLog (resolvedCount, correctCount, disciplineId, lifeAreaId, topicId, segment, sessionId, phase, isSimulado, createdAt, webEntryId) "
    + "VALUES (?,?,?,?,?,?,?,'QUESTIONS',?,?,?)",
  ).run(resolved, correct, subject.id, subject.lifeAreaId, topicId, segment, input.sessionId ?? null, input.mock ? 1 : 0, now, input.entryId ?? null);

  if (!input.mock) {
    database.prepare("UPDATE Discipline SET totalResolved=totalResolved+?, totalCorrect=totalCorrect+? WHERE id=?").run(resolved, correct, subject.id);
    database.prepare("UPDATE UserProfile SET totalQuestions=totalQuestions+?, totalCorrect=totalCorrect+? WHERE id=1").run(resolved, correct);
    database.prepare("INSERT INTO DailyStats (date, questionsResolved, questionsCorrect) VALUES (?,?,?) ON CONFLICT(date) DO UPDATE SET "
      + "questionsResolved=questionsResolved+excluded.questionsResolved, questionsCorrect=questionsCorrect+excluded.questionsCorrect")
      .run(todayKey(), resolved, correct);
    if (topicId !== null) {
      database.prepare("UPDATE DisciplineTopic SET totalResolved=totalResolved+?, totalCorrect=totalCorrect+? WHERE id=?").run(resolved, correct, topicId);
      if (segment !== null) {
        database.prepare("INSERT INTO TopicSegmentProgress (topicId,segment,resolved,correct) VALUES (?,?,?,?) "
          + "ON CONFLICT(topicId,segment) DO UPDATE SET resolved=resolved+excluded.resolved, correct=correct+excluded.correct")
          .run(topicId, segment, resolved, correct);
      }
    }
  }
  return Number(log.lastInsertRowid);
}

function currentCycleBlock(database: Database.Database, cycle: NonNullable<ReturnType<typeof readCycle>>) {
  return database.prepare("SELECT id, disciplineId, blockType FROM StudyCycleBlock WHERE cycleId=? AND blockNumber=?")
    .get(cycle.id, cycle.currentBlockNumber) as { id: number; disciplineId: number | null; blockType: string } | undefined;
}

export function addQuestionRoutes(app: Hono, db: Store) {
  const invalidCounts = { error: "Informe de 1 a 10.000 questões resolvidas e um número de acertos entre zero e o total." };

  app.get("/questions/topics/:disciplineId", async (context) => {
    const id = Number(context.req.param("disciplineId"));
    const [subject] = await db.select<Subject[]>(subjectSql, [id]);
    if (!subject) return context.json({ error: "Matéria de Concursos não encontrada." }, 404);
    return context.json(await db.select<WebQuestionTopic[]>(topicSql, [id]));
  });

  app.post("/questions", async (context) => {
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const result = counts(body);
    if (!result || !body) return context.json(invalidCounts, 400);
    const { disciplineId, topicId = null, segment = null, mock = false, entryId } = body;
    if (typeof disciplineId !== "number" || !Number.isSafeInteger(disciplineId) || disciplineId < 1
      || (topicId !== null && (typeof topicId !== "number" || !Number.isSafeInteger(topicId) || topicId < 1))
      || (segment !== null && (typeof segment !== "number" || ![1, 2, 3].includes(segment) || topicId === null))
      || typeof mock !== "boolean" || typeof entryId !== "string" || !/^[0-9a-f-]{36}$/i.test(entryId)) {
      return context.json({ error: "Confira a matéria, o tópico e o segmento." }, 400);
    }

    const saved = db.atomic((database) => {
      const previous = database.prepare("SELECT id,disciplineId,topicId,segment,isSimulado,resolvedCount,correctCount FROM QuestionLog WHERE webEntryId=?").get(entryId) as
        { id: number; disciplineId: number; topicId: number | null; segment: number | null; isSimulado: number; resolvedCount: number; correctCount: number } | undefined;
      if (previous) {
        if (previous.disciplineId !== disciplineId || previous.topicId !== topicId || previous.segment !== segment
          || Boolean(previous.isSimulado) !== mock || previous.resolvedCount !== result.resolved || previous.correctCount !== result.correct) {
          return { conflict: true };
        }
        return { id: previous.id };
      }
      const subject = database.prepare(subjectSql).get(disciplineId) as Subject | undefined;
      if (!subject || (topicId !== null && !database.prepare("SELECT 1 FROM DisciplineTopic WHERE id=? AND disciplineId=? AND webArchived=0").get(topicId, disciplineId))) {
        return { missing: true };
      }
      const id = recordQuestions(database, { ...result, subject, topicId, segment, mock, entryId }, new Date().toISOString());
      return { id };
    });
    if ("missing" in saved) return context.json({ error: "Selecione um tópico da matéria de Concursos escolhida." }, 400);
    if ("conflict" in saved) return context.json({ error: "Este registro já foi enviado com outros valores. Confira o histórico antes de registrar novamente." }, 409);
    return context.json(saved);
  });

  app.post("/tqr/start", async (context) => {
    const body = await context.req.json<{ cycleId?: number; blockId?: number; revision?: string }>().catch(() => null);
    const started = db.atomic((database) => {
      const active = database.prepare(activeTqrSql).get() as ActiveTqr | undefined;
      if (active && active.cycleId === body?.cycleId && active.blockId === body?.blockId) return { sessionId: active.sessionId };
      const cycle = readCycle(database);
      if (!cycle || cycle.id !== body?.cycleId || cycle.updatedAt !== body.revision) return null;
      const block = currentCycleBlock(database, cycle);
      if (!block?.disciplineId || block.blockType !== "DISCIPLINE" || block.id !== body.blockId) return null;
      const subject = database.prepare(subjectSql).get(block.disciplineId) as Subject | undefined;
      if (!subject || database.prepare("SELECT 1 FROM StudySession WHERE webClock=1 AND isActive=1").get()) return null;

      const topics = database.prepare(topicSql).all(subject.id) as (WebQuestionTopic & { topicStatus: TopicStudyStatus })[];
      const topic = topics.find((item) => item.topicStatus === "MANDATORY_REVIEW") ?? topics.find((item) => item.topicStatus !== "COMPLETED");
      const lastGeneral = !topic ? database.prepare("SELECT q.resolvedCount, q.correctCount FROM WebTqrSession t "
        + "JOIN QuestionLog q ON q.sessionId=t.sessionId WHERE q.disciplineId=? AND t.topicId IS NULL ORDER BY q.id DESC LIMIT 1")
        .get(subject.id) as { resolvedCount: number; correctCount: number } | undefined : undefined;
      const reviewErrors = topic?.topicStatus === "MANDATORY_REVIEW"
        || (lastGeneral !== undefined && !evaluateAccuracyGate(lastGeneral.resolvedCount, lastGeneral.correctCount).passed);
      const phase = subject.studyPhase === "QUESTIONS" && !reviewErrors ? "questions"
        : initialTqrPhase(reviewErrors, topics.some((item) => item.topicStatus === "COMPLETED"));
      const now = new Date().toISOString();
      const session = database.prepare("INSERT INTO StudySession (startedAt,disciplineId,isActive,lifeAreaId,webClock) VALUES (?,?,1,?,1)")
        .run(now, subject.id, subject.lifeAreaId);
      database.prepare("INSERT INTO WebTqrSession (sessionId,cycleId,blockId,lap,topicId,phase,phaseStartedAt) VALUES (?,?,?,?,?,?,?)")
        .run(session.lastInsertRowid, cycle.id, block.id, cycle.currentLap, topic?.id ?? null, phase, now);
      return { sessionId: Number(session.lastInsertRowid) };
    });
    return started ? context.json(started) : context.json({ error: "O bloco do ciclo mudou ou já há uma sessão em andamento." }, 409);
  });

  app.post("/tqr/:id/phase", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ phase?: TqrPhase }>().catch(() => null);
    const phase = db.atomic((database) => {
      const active = database.prepare(activeTqrSql).get() as ActiveTqr | undefined;
      if (!active || active.sessionId !== id || active.phase !== body?.phase || active.pausedAt !== null) return null;
      const next = nextTqrPhase(active.phase);
      if (next === "done") return null;
      database.prepare("UPDATE WebTqrSession SET phase=?,phaseStartedAt=?,phasePauseBaseMs=? WHERE sessionId=?").run(next, new Date().toISOString(), active.pausedMs, id);
      database.prepare("UPDATE StudySession SET webTimerRevision=webTimerRevision+1 WHERE id=?").run(id);
      return next;
    });
    return phase ? context.json({ phase }) : context.json({ error: "A fase da sessão mudou. Confira a sessão atual." }, 409);
  });

  app.post("/tqr/:id/cancel", (context) => {
    const id = Number(context.req.param("id"));
    const cancelled = db.atomic((database) => database.prepare(
      "UPDATE StudySession SET isActive=0 WHERE id=? AND webClock=1 AND isActive=1 AND EXISTS (SELECT 1 FROM WebTqrSession WHERE sessionId=?)",
    ).run(id, id).changes > 0);
    return cancelled ? context.json({ cancelled }) : context.json({ error: "A sessão TQR já foi encerrada." }, 409);
  });

  app.post("/tqr/:id/finish", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const result = counts(body);
    if (!result) return context.json(invalidCounts, 400);

    const finished = db.atomic((database) => {
      const previous = database.prepare("SELECT q.resolvedCount,q.correctCount FROM QuestionLog q JOIN WebTqrSession t ON t.sessionId=q.sessionId WHERE t.sessionId=?")
        .get(id) as { resolvedCount: number; correctCount: number } | undefined;
      if (previous) {
        return previous.resolvedCount === result.resolved && previous.correctCount === result.correct
          ? evaluateAccuracyGate(previous.resolvedCount, previous.correctCount) : null;
      }
      const active = database.prepare(activeTqrSql).get() as ActiveTqr | undefined;
      const cycle = readCycle(database);
      if (!active || active.sessionId !== id || active.phase !== "questions" || !cycle
        || cycle.id !== active.cycleId || cycle.currentLap !== active.lap || currentCycleBlock(database, cycle)?.id !== active.blockId) return null;
      if (active.topicId !== null && !database.prepare("SELECT 1 FROM DisciplineTopic WHERE id=? AND disciplineId=?").get(active.topicId, active.disciplineId)) return null;

      const gate = evaluateAccuracyGate(result.resolved, result.correct);
      const now = new Date().toISOString();
      recordQuestions(database, { ...result, subject: { id: active.disciplineId, lifeAreaId: active.lifeAreaId }, topicId: active.topicId, sessionId: id }, now);
      if (active.topicId !== null) {
        database.prepare("UPDATE DisciplineTopic SET topicStatus=?, lastAccuracyPercent=? WHERE id=?")
          .run(gate.passed ? "COMPLETED" : "MANDATORY_REVIEW", gate.percent, active.topicId);
      }
      if (gate.passed) {
        database.prepare("UPDATE Discipline SET pdfsCurrent=pdfsCurrent+1, "
          + "theoryComplete=CASE WHEN pdfsCurrent+1>=pdfsTotal THEN 1 ELSE theoryComplete END "
          + "WHERE id=? AND studyPhase='PDF' AND pdfsTotal>pdfsCurrent").run(active.disciplineId);
        if (active.topicId !== null) {
          database.prepare("UPDATE Discipline SET theoryComplete=1 WHERE id=? AND studyPhase='PDF' AND pdfsTotal=0 "
            + "AND NOT EXISTS (SELECT 1 FROM DisciplineTopic WHERE disciplineId=? AND webArchived=0 AND topicStatus<>'COMPLETED')")
            .run(active.disciplineId, active.disciplineId);
        }
        if (cycle.webWeighted) advanceWeightedDiscipline(database, cycle, active.disciplineId);
      }
      if (!advanceCycle(database, cycle, now)) throw new Error("Não foi possível concluir o bloco TQR.");
      finishWebClock(database, id, new Date(now));
      return gate;
    });
    return finished ? context.json(finished) : context.json({ error: "O bloco, o tópico ou a fase da sessão mudou. Confira o ciclo atual." }, 409);
  });
}

