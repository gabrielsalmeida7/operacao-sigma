import type Database from "better-sqlite3";
import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import { nextBreakPhase, POMODORO_PHASE_SECONDS, type PomodoroPhase } from "../src/lib/gamification/pomodoro";
import { elapsedTimerMs } from "../src/lib/web-timer";

const clockSql = "SELECT id,startedAt,disciplineId,lifeAreaId,webPausedAt AS pausedAt,webPausedMs AS pausedMs,webTimerRevision AS revision "
  + "FROM StudySession WHERE id=? AND webClock=1 AND isActive=1";

type Clock = {
  id: number; startedAt: string; disciplineId: number | null; lifeAreaId: number | null;
  pausedAt: number | null; pausedMs: number; revision: number;
};
type Pomodoro = { phase: PomodoroPhase; phaseStartedAt: string | null; completedFocuses: number };

function readClock(database: Database.Database, id: number) {
  return database.prepare(clockSql).get(id) as Clock | undefined;
}

function readPomodoro(database: Database.Database, id: number) {
  return database.prepare("SELECT phase,phaseStartedAt,completedFocuses FROM WebPomodoroSession WHERE sessionId=?").get(id) as Pomodoro | undefined;
}

export function finishWebClock(database: Database.Database, id: number, now: Date) {
  const clock = readClock(database, id);
  if (!clock) return;
  const duration = Math.floor(elapsedTimerMs(clock.startedAt, clock.pausedAt, clock.pausedMs, now.getTime()) / 1000);
  database.prepare("UPDATE StudySession SET endedAt=?,isActive=0,durationSec=? WHERE id=?").run(now.toISOString(), duration, id);
}

function saveFocus(database: Database.Database, clock: Clock, startedAt: string, elapsed: number, now: number) {
  const limit = POMODORO_PHASE_SECONDS.focus * 1000;
  const seconds = Math.floor(Math.min(elapsed, limit) / 1000);
  if (seconds === 0) return;
  const effectiveEnd = elapsed >= limit
    ? Date.parse(startedAt) + clock.pausedMs + limit
    : clock.pausedAt ?? now;
  database.prepare("INSERT INTO StudySession (startedAt,endedAt,durationSec,disciplineId,lifeAreaId) VALUES (?,?,?,?,?)")
    .run(startedAt, new Date(effectiveEnd).toISOString(), seconds, clock.disciplineId, clock.lifeAreaId);
}

export function addTimerRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.post("/sessions/:id/timer", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ action?: string; revision?: number }>().catch(() => null);
    const action = body?.action;
    if ((action !== "pause" && action !== "resume") || !Number.isSafeInteger(body?.revision)) {
      return context.json({ error: "Comando de cronômetro inválido." }, 400);
    }
    const updated = db.atomic((database) => {
      const clock = readClock(database, id);
      if (!clock || clock.revision !== body?.revision || (action === "pause") !== (clock.pausedAt === null)) return false;
      const pomodoro = readPomodoro(database, id);
      const now = Date.now();
      if (pomodoro && (!pomodoro.phaseStartedAt ||
        elapsedTimerMs(pomodoro.phaseStartedAt, clock.pausedAt, clock.pausedMs, now) >= POMODORO_PHASE_SECONDS[pomodoro.phase] * 1000)) return false;
      const pausedMs = clock.pausedMs + (clock.pausedAt === null ? 0 : Math.max(0, now - clock.pausedAt));
      database.prepare("UPDATE StudySession SET webPausedAt=?,webPausedMs=?,webTimerRevision=webTimerRevision+1 WHERE id=?")
        .run(action === "pause" ? now : null, pausedMs, id);
      return true;
    });
    return updated ? context.json({ updated: true }) : context.json({ error: "O cronômetro mudou. Confira o estado atual." }, 409);
  });

  app.post("/pomodoro/:id/phase", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ action?: string; revision?: number }>().catch(() => null);
    const action = body?.action;
    if ((action !== "start" && action !== "advance" && action !== "finish") || !Number.isSafeInteger(body?.revision)) {
      return context.json({ error: "Comando do Pomodoro inválido." }, 400);
    }
    const updated = db.atomic((database) => {
      const clock = readClock(database, id);
      const pomodoro = readPomodoro(database, id);
      if (!clock || !pomodoro || clock.revision !== body?.revision) return false;
      const now = Date.now();
      const startedAt = pomodoro.phaseStartedAt;
      const elapsed = startedAt ? elapsedTimerMs(startedAt, clock.pausedAt, clock.pausedMs, now) : 0;
      const limit = POMODORO_PHASE_SECONDS[pomodoro.phase] * 1000;
      if (action === "start" && startedAt !== null) return false;
      if (action === "advance" && (!startedAt || clock.pausedAt !== null || elapsed < limit)) return false;

      if (action !== "start" && pomodoro.phase === "focus" && startedAt) saveFocus(database, clock, startedAt, elapsed, now);
      if (action === "finish") {
        database.prepare("UPDATE StudySession SET isActive=0 WHERE id=?").run(id);
      } else {
        const completed = pomodoro.completedFocuses + Number(action === "advance" && pomodoro.phase === "focus");
        const next = action === "start" ? pomodoro.phase : pomodoro.phase === "focus" ? nextBreakPhase(completed) : "focus";
        database.prepare("UPDATE WebPomodoroSession SET phase=?,phaseStartedAt=?,completedFocuses=? WHERE sessionId=?")
          .run(next, action === "start" ? new Date(now).toISOString() : null, completed, id);
      }
      database.prepare("UPDATE StudySession SET webPausedAt=NULL,webPausedMs=0,webTimerRevision=webTimerRevision+1 WHERE id=?").run(id);
      return true;
    });
    return updated ? context.json({ updated: true }) : context.json({ error: "A fase mudou ou o tempo ainda não terminou." }, 409);
  });
}
