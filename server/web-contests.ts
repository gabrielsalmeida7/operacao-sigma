import type { Hono } from "hono";
import type Database from "better-sqlite3";
import type { InitializedDatabase } from "./database";
import { lapColor } from "../src/lib/study-cycles/constants";
import type { WebContestCycle, WebContestEdital, WebContestState, WebContestSubject, WebCycleBlock } from "../src/lib/web-study";

type Store = InitializedDatabase["client"];
type Cycle = Omit<WebContestCycle, "blocks">;
const currentCycleSql = "SELECT id, name, editalId, currentBlockNumber, currentLap, sessionMinutes FROM StudyCycle WHERE isActive = 1 ORDER BY id DESC LIMIT 1";

export async function loadContests(db: Store): Promise<WebContestState> {
  const subjects = await db.select<WebContestSubject[]>(
    "SELECT d.id, d.name, d.blockMinutes, d.bookmarkLessonCode, d.bookmarkPdfName, d.bookmarkNote FROM Discipline d JOIN LifeArea a ON a.id = d.lifeAreaId WHERE a.slug = 'concurso' ORDER BY d.name",
  );
  const editals = await db.select<Omit<WebContestEdital, "subjectIds">[]>(
    "SELECT id, name, organ, examDate, notes FROM TargetEdital WHERE isActive = 1 ORDER BY examDate, id",
  );
  const links = await db.select<{ editalId: number; disciplineId: number }[]>(
    "SELECT ed.editalId, ed.disciplineId FROM EditalDiscipline ed JOIN Discipline d ON d.id = ed.disciplineId JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' ORDER BY ed.id",
  );
  const [cycle] = await db.select<Cycle[]>(currentCycleSql);
  const blocks = cycle ? await db.select<WebCycleBlock[]>(
    "SELECT b.blockNumber, b.blockType, b.disciplineId, d.name AS disciplineName, b.thematicFocus, b.studyHint FROM StudyCycleBlock b LEFT JOIN Discipline d ON d.id = b.disciplineId WHERE b.cycleId = ? ORDER BY b.blockNumber",
    [cycle.id],
  ) : [];
  return {
    subjects,
    editals: editals.map((edital) => ({ ...edital, subjectIds: links.filter((link) => link.editalId === edital.id).map((link) => link.disciplineId) })),
    cycle: cycle ? { ...cycle, blocks } : null,
  };
}

const contestSubjectsSql = "SELECT d.id FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso'";
function validDate(value: string): boolean {
  const parsed = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}
function readCycle(database: Database.Database) {
  return database.prepare(currentCycleSql).get() as Cycle | undefined;
}

export function addContestRoutes(app: Hono, db: Store) {
  app.post("/editals", async (context) => {
    const payload = await context.req.json<Record<string, unknown>>().catch(() => null);
    if (!payload || typeof payload.name !== "string" || !payload.name.trim() || payload.name.length > 150
      || typeof payload.examDate !== "string" || !validDate(payload.examDate)
      || !Array.isArray(payload.subjectIds) || payload.subjectIds.length === 0 || payload.subjectIds.length > 100
      || !payload.subjectIds.every((id) => Number.isSafeInteger(id) && id > 0)
      || (payload.organ !== undefined && (typeof payload.organ !== "string" || payload.organ.length > 150))
      || (payload.notes !== undefined && (typeof payload.notes !== "string" || payload.notes.length > 2000))) {
      return context.json({ error: "Preencha o nome, a data da prova e pelo menos uma matéria de Concursos." }, 400);
    }

    const name = payload.name.trim();
    const date = payload.examDate;
    const organ = typeof payload.organ === "string" ? payload.organ.trim() : "";
    const notes = typeof payload.notes === "string" ? payload.notes.trim() : "";
    const ids: number[] = [...new Set(payload.subjectIds)];
    const id = db.atomic((database) => {
      const allowed = new Set((database.prepare(contestSubjectsSql).all() as { id: number }[]).map((row) => row.id));
      if (ids.some((id) => !allowed.has(id))) return null;
      const saved = database.prepare("INSERT INTO TargetEdital (name, organ, examDate, notes, createdAt) VALUES (?,?,?,?,?)")
        .run(name, organ || null, date, notes || null, new Date().toISOString());
      const link = database.prepare("INSERT INTO EditalDiscipline (editalId, disciplineId) VALUES (?,?)");
      for (const disciplineId of ids) link.run(saved.lastInsertRowid, disciplineId);
      return Number(saved.lastInsertRowid);
    });
    return id === null ? context.json({ error: "Uma ou mais matérias são inválidas." }, 400) : context.json({ id }, 201);
  });

  app.post("/cycles", async (context) => {
    const payload = await context.req.json<{ editalId?: number; sessionMinutes?: number }>().catch(() => null);
    const editalId = payload?.editalId;
    const minutes = payload?.sessionMinutes;
    if (typeof editalId !== "number" || !Number.isSafeInteger(editalId) || editalId < 1
      || typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 5 || minutes > 180) {
      return context.json({ error: "Selecione um edital e informe a duração de 5 a 180 minutos." }, 400);
    }
    const result = db.atomic((database) => {
      const current = readCycle(database);
      if (current) return current.editalId === editalId ? { id: current.id } : { error: "Já existe um ciclo ativo." };
      const edital = database.prepare("SELECT name FROM TargetEdital WHERE id=? AND isActive=1").get(editalId) as { name: string } | undefined;
      const blocks = database.prepare("SELECT disciplineId FROM EditalDiscipline WHERE editalId=? AND disciplineId IN (" + contestSubjectsSql + ") ORDER BY id")
        .all(editalId) as { disciplineId: number }[];
      if (!edital || blocks.length === 0) return { error: "O edital precisa ter matérias de Concursos." };
      const now = new Date().toISOString();
      const saved = database.prepare("INSERT INTO StudyCycle (name, editalId, dayCount, blocksPerDay, weeklySessions, sessionMinutes, createdAt, updatedAt) VALUES (?,?,?,1,?,?,?,?)")
        .run(edital.name, editalId, blocks.length, blocks.length, minutes, now, now);
      const insert = database.prepare("INSERT INTO StudyCycleBlock (cycleId, blockNumber, dayNumber, slotInDay, disciplineId) VALUES (?,?,?,1,?)");
      blocks.forEach(({ disciplineId }, index) => insert.run(saved.lastInsertRowid, index + 1, index + 1, disciplineId));
      return { id: Number(saved.lastInsertRowid) };
    });
    return "error" in result ? context.json(result, 409) : context.json(result);
  });

  app.post("/cycles/:id/complete", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ block?: number; lap?: number }>().catch(() => null);
    const result = db.atomic((database) => {
      const current = readCycle(database);
      if (!current || current.id !== id || current.currentBlockNumber !== body?.block || current.currentLap !== body?.lap) return false;
      const numbers = (database.prepare("SELECT blockNumber FROM StudyCycleBlock WHERE cycleId=? ORDER BY blockNumber").all(id) as { blockNumber: number }[])
        .map((row) => row.blockNumber);
      const index = numbers.indexOf(current.currentBlockNumber);
      if (index < 0) return false;
      const next = numbers[index + 1] ?? numbers[0]!;
      const lap = index === numbers.length - 1 ? current.currentLap + 1 : current.currentLap;
      const now = new Date().toISOString();
      database.prepare("INSERT OR IGNORE INTO StudyCycleCompletion (cycleId, blockNumber, lap, weekColor, completedAt) VALUES (?,?,?,?,?)")
        .run(id, current.currentBlockNumber, current.currentLap, lapColor(current.currentLap).hex, now);
      database.prepare("UPDATE StudyCycle SET currentBlockNumber=?, currentLap=?, weekColorIndex=?, updatedAt=? WHERE id=?")
        .run(next, lap, (lap - 1) % 6, now, id);
      return true;
    });
    return result ? context.json({ completed: true }) : context.json({ error: "O bloco atual mudou. Atualize o ciclo." }, 409);
  });
}
