import type { Hono } from "hono";
import type Database from "better-sqlite3";
import type { InitializedDatabase } from "./database";
import { cycleDisciplines, replaceCycleQueue } from "./web-cycle-planning";
import { BLOCK_TYPE_LABELS, lapColor } from "../src/lib/study-cycles/constants";
import type { WebContestCycle, WebContestEdital, WebContestState, WebContestSubject, WebCycleBlock } from "../src/lib/web-study";

type Store = InitializedDatabase["client"];
type Cycle = Omit<WebContestCycle, "blocks" | "lockedBlockIds" | "completedBlockNumbers">;
type PositionedBlock = Pick<WebCycleBlock, "id" | "blockNumber"> & { dayNumber: number; slotInDay: number };
const completionsSql = "SELECT blockNumber FROM StudyCycleCompletion WHERE cycleId=? AND lap=?";
export const activeContestSql = "SELECT 1 FROM StudySession s JOIN Discipline d ON d.id=s.disciplineId "
  + "JOIN LifeArea a ON a.id=COALESCE(s.lifeAreaId,d.lifeAreaId) WHERE s.webClock=1 AND s.isActive=1 AND a.slug='concurso' LIMIT 1";
const positionsSql = "SELECT id, blockNumber, dayNumber, slotInDay FROM StudyCycleBlock WHERE cycleId=? ORDER BY blockNumber";

function lockedBlockIds(blocks: Pick<WebCycleBlock, "id" | "blockNumber">[], current: number, completion: { blockNumber: number }[], timerActive: boolean) {
  const completed = new Set(completion.map(({ blockNumber }) => blockNumber));
  return blocks.filter(({ blockNumber }) => completed.has(blockNumber) || (timerActive && blockNumber === current))
    .map(({ id }) => id);
}
const currentCycleSql = "SELECT c.id,c.name,c.editalId,c.currentBlockNumber,c.currentLap,c.sessionMinutes,c.updatedAt,c.weeklySessions,c.webWeighted,c.webRebuildPending,"
  + "EXISTS(SELECT 1 FROM StudyCycleCompletion p JOIN StudyCycleBlock b ON b.cycleId=p.cycleId AND b.blockNumber=p.blockNumber "
  + "WHERE p.cycleId=c.id AND p.lap<=c.currentLap) AS canUndo "
  + "FROM StudyCycle c WHERE c.isActive=1 ORDER BY c.id DESC LIMIT 1";

export async function loadContests(db: Store): Promise<WebContestState> {
  const subjects = await db.select<WebContestSubject[]>(
    "SELECT d.id, d.name, d.blockMinutes, d.pdfsCurrent, d.pdfsTotal, d.isInCycle, d.cycleState, d.studyPhase, d.theoryComplete, d.weightPercent, d.bookmarkLessonCode, d.bookmarkPdfName, d.bookmarkNote FROM Discipline d JOIN LifeArea a ON a.id = d.lifeAreaId WHERE a.slug = 'concurso' ORDER BY d.name",
  );
  const editals = await db.select<(Omit<WebContestEdital, "subjectIds"> & { isActive: number })[]>(
    "SELECT id, name, organ, examDate, notes, isActive FROM TargetEdital ORDER BY examDate, id",
  );
  const links = await db.select<{ editalId: number; disciplineId: number }[]>(
    "SELECT ed.editalId, ed.disciplineId FROM EditalDiscipline ed JOIN Discipline d ON d.id = ed.disciplineId JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' ORDER BY ed.id",
  );
  const [cycle] = await db.select<Cycle[]>(currentCycleSql);
  const blocks = cycle ? await db.select<WebCycleBlock[]>(
    "SELECT b.id, b.blockNumber, b.blockType, b.disciplineId, d.name AS disciplineName, b.thematicFocus, b.studyHint FROM StudyCycleBlock b LEFT JOIN Discipline d ON d.id = b.disciplineId WHERE b.cycleId = ? ORDER BY b.blockNumber",
    [cycle.id],
  ) : [];
  const completions = cycle ? await db.select<{ blockNumber: number }[]>(completionsSql, [cycle.id, cycle.currentLap]) : [];
  return {
    subjects,
    editals: editals.filter(({ isActive }) => isActive).map(({ isActive: _status, ...edital }) => ({ ...edital, subjectIds: links.filter((link) => link.editalId === edital.id).map((link) => link.disciplineId) })),
    archivedEditals: editals.filter(({ isActive }) => !isActive).map(({ isActive: _status, ...edital }) => ({ ...edital, subjectIds: links.filter((link) => link.editalId === edital.id).map((link) => link.disciplineId) })),
    cycle: cycle ? {
      ...cycle, blocks, completedBlockNumbers: completions.map(({ blockNumber }) => blockNumber), lockedBlockIds: lockedBlockIds(
        blocks, cycle.currentBlockNumber, completions,
        (await db.select<unknown[]>(activeContestSql)).length > 0,
      ),
    } : null,
  };
}

const contestSubjectsSql = "SELECT d.id FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso'";
function validDate(value: string): boolean {
  const parsed = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}
export function nextCycleRevision(previous: string) {
  return new Date(Math.max(Date.now(), (Date.parse(previous) || 0) + 1)).toISOString();
}
export function readCycle(database: Database.Database) {
  return database.prepare(currentCycleSql).get() as Cycle | undefined;
}

export function advanceCycle(database: Database.Database, current: Cycle, now: string) {
  const numbers = (database.prepare("SELECT blockNumber FROM StudyCycleBlock WHERE cycleId=? ORDER BY blockNumber").all(current.id) as { blockNumber: number }[])
    .map((row) => row.blockNumber);
  const index = numbers.indexOf(current.currentBlockNumber);
  if (index < 0) return false;
  const completed = new Set((database.prepare(completionsSql).all(current.id, current.currentLap) as { blockNumber: number }[])
    .map(({ blockNumber }) => blockNumber));
  const pending = [...numbers.slice(index + 1), ...numbers.slice(0, index)].find((number) => !completed.has(number));
  const next = pending ?? numbers[0]!;
  const lap = pending === undefined ? current.currentLap + 1 : current.currentLap;
  const block = database.prepare("SELECT b.blockType,d.name FROM StudyCycleBlock b LEFT JOIN Discipline d ON d.id=b.disciplineId WHERE b.cycleId=? AND b.blockNumber=?")
    .get(current.id,current.currentBlockNumber) as {blockType:keyof typeof BLOCK_TYPE_LABELS;name:string|null};
  database.prepare("INSERT OR IGNORE INTO StudyCycleCompletion (cycleId, blockNumber, lap, weekColor, completedAt, webBlockTitle) VALUES (?,?,?,?,?,?)")
    .run(current.id, current.currentBlockNumber, current.currentLap, lapColor(current.currentLap).hex, now, block.name ?? BLOCK_TYPE_LABELS[block.blockType] ?? "Bloco");
  if (pending === undefined && current.webWeighted) {
    const queued = database.prepare("SELECT webRebuildPending FROM StudyCycle WHERE id=? AND webRebuildPending=1").get(current.id);
    if (queued && replaceCycleQueue(database, current, lap, nextCycleRevision(current.updatedAt))) return true;
  }
  database.prepare("UPDATE StudyCycle SET currentBlockNumber=?, currentLap=?, weekColorIndex=?, updatedAt=? WHERE id=?")
    .run(next, lap, (lap - 1) % 6, nextCycleRevision(current.updatedAt), current.id);
  return true;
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
    const inputId = payload.id;
    if (inputId !== undefined && (typeof inputId !== "number" || !Number.isSafeInteger(inputId) || inputId < 1)) {
      return context.json({ error: "Edital inválido." }, 400);
    }
    const result = db.atomic((database) => {
      const allowed = new Set((database.prepare(contestSubjectsSql).all() as { id: number }[]).map((row) => row.id));
      if (ids.some((id) => !allowed.has(id))) return { invalidSubjects: true };
      const id = typeof inputId === "number" ? inputId : Number(database.prepare(
        "INSERT INTO TargetEdital (name, organ, examDate, notes, createdAt) VALUES (?,?,?,?,?)",
      ).run(name, organ || null, date, notes || null, new Date().toISOString()).lastInsertRowid);
      if (typeof inputId === "number") {
        const saved = database.prepare("UPDATE TargetEdital SET name=?, organ=?, examDate=?, notes=? WHERE id=? AND isActive=1")
          .run(name, organ || null, date, notes || null, id);
        if (!saved.changes) return { missing: true };
      }
      const old = database.prepare("SELECT disciplineId, weight FROM EditalDiscipline WHERE editalId=? ORDER BY id")
        .all(id) as { disciplineId: number; weight: number }[];
      if (old.length !== ids.length || old.some((row, index) => row.disciplineId !== ids[index])) {
        const weights = new Map(old.map((row) => [row.disciplineId, row.weight]));
        database.prepare("DELETE FROM EditalDiscipline WHERE editalId=?").run(id);
        const link = database.prepare("INSERT INTO EditalDiscipline (editalId, disciplineId, weight) VALUES (?,?,?)");
        for (const disciplineId of ids) link.run(id, disciplineId, weights.get(disciplineId) ?? 1);
      }
      return { id };
    });
    if ("invalidSubjects" in result) return context.json({ error: "Uma ou mais matérias são inválidas." }, 400);
    if ("missing" in result) return context.json({ error: "Edital não encontrado." }, 404);
    return context.json(result, inputId === undefined ? 201 : 200);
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

  app.post("/cycles/:id/order", async (context) => {
    const id = Number(context.req.param("id"));
    const payload = await context.req.json<{ revision?: string; blockIds?: number[]; sessionMinutes?: number }>().catch(() => null);
    const ids = payload?.blockIds;
    const minutes = payload?.sessionMinutes;
    if (typeof payload?.revision !== "string" || !Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length
      || !ids.every((blockId) => Number.isSafeInteger(blockId) && blockId > 0)
      || typeof minutes !== "number" || !Number.isInteger(minutes) || minutes < 5 || minutes > 180) {
      return context.json({ error: "Confira a ordem dos blocos e a duração de 5 a 180 minutos." }, 400);
    }
    const result = db.atomic((database) => {
      const current = readCycle(database);
      if (!current || current.id !== id || current.updatedAt !== payload.revision) return false;
      const before = database.prepare(positionsSql).all(id) as PositionedBlock[];
      const byId = new Map(before.map((block) => [block.id, block]));
      if (ids.length !== before.length || ids.some((blockId) => !byId.has(blockId))) return false;
      const completions = database.prepare(completionsSql).all(id, current.currentLap) as { blockNumber: number }[];
      const fixed = new Set(lockedBlockIds(before, current.currentBlockNumber, completions, Boolean(database.prepare(activeContestSql).get())));
      if (before.some((block, index) => fixed.has(block.id) && ids[index] !== block.id)) return false;

      const moves = ids.flatMap((blockId, index) => {
        const block = byId.get(blockId)!;
        const slot = before[index]!;
        return block.id === slot.id ? [] : [{ block, slot }];
      });
      // As conclusões usam o número do bloco como referência. Mova as referências em duas fases para evitar colisões.
      const relocateBlock = database.prepare("UPDATE StudyCycleBlock SET blockNumber=? WHERE cycleId=? AND id=?");
      const relocateCompletion = database.prepare("UPDATE StudyCycleCompletion SET blockNumber=? WHERE cycleId=? AND blockNumber=?");
      const assignSlot = database.prepare("UPDATE StudyCycleBlock SET blockNumber=?, dayNumber=?, slotInDay=?, isManualOverride=1 WHERE cycleId=? AND id=?");
      for (const { block } of moves) {
        relocateBlock.run(-block.id, id, block.id);
        relocateCompletion.run(-block.id, id, block.blockNumber);
      }
      for (const { block, slot } of moves) {
        assignSlot.run(slot.blockNumber, slot.dayNumber, slot.slotInDay, id, block.id);
        relocateCompletion.run(slot.blockNumber, id, -block.id);
      }
      const revision = nextCycleRevision(current.updatedAt);
      database.prepare("UPDATE StudyCycle SET sessionMinutes=?, updatedAt=? WHERE id=?").run(minutes, revision, id);
      return true;
    });
    return result ? context.json({ updated: true }) : context.json({ error: "O ciclo mudou ou a ordem move um bloco fixo. Atualize a fila e tente novamente." }, 409);
  });

  app.post("/cycles/:id/weighted", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ revision?: string; weeklySessions?: number; weights?: Record<string, number> }>().catch(() => null);
    const target = body?.weeklySessions;
    const weights = body?.weights;
    if (typeof body?.revision !== "string" || typeof target !== "number" || !Number.isInteger(target) || target < 1 || target > 100
      || !weights || typeof weights !== "object" || Array.isArray(weights)) {
      return context.json({ error: "Informe uma quantidade de 1 a 100 blocos e os pesos das matérias." }, 400);
    }
    const result = db.atomic((database) => {
      const current = readCycle(database);
      if (!current || current.id !== id || current.updatedAt !== body.revision) return { error: "O ciclo mudou. Atualize a página." };
      const subjects = cycleDisciplines(database, current.editalId);
      const eligible = subjects.filter((subject) => subject.isInCycle && subject.cycleState !== "LOCKED");
      const validIds = new Set(eligible.map(({ id }) => String(id)));
      if (Object.entries(weights).some(([key, weight]) => !validIds.has(key) || !Number.isInteger(weight) || weight < 1 || weight > 100)) {
        return { error: "Informe pesos de 1 a 100 para matérias participantes." };
      }
      const [manual] = database.prepare("SELECT COALESCE(MAX(blockNumber),0) AS last FROM StudyCycleBlock WHERE cycleId=? AND isManualOverride=1")
        .all(id) as { last: number }[];
      const minimum = Math.max(1, eligible.length, manual?.last ?? 0);
      if (!eligible.length) return { error: "Inclua no edital ao menos uma matéria ativa ou em manutenção." };
      if (target < minimum) return { error: "Use ao menos " + minimum + " blocos por volta para manter as matérias e posições manuais." };

      const setWeight = database.prepare("UPDATE Discipline SET weightPercent=? WHERE id=?");
      for (const [disciplineId, weight] of Object.entries(weights)) setWeight.run(weight, Number(disciplineId));
      const revision = nextCycleRevision(current.updatedAt);
      const startedLap = current.currentBlockNumber !== 1 || Boolean(database.prepare(completionsSql).get(id, current.currentLap));
      const studying = Boolean(database.prepare(activeContestSql).get());
      if (startedLap || studying) {
        database.prepare("UPDATE StudyCycle SET weeklySessions=?,webWeighted=1,webRebuildPending=1,updatedAt=? WHERE id=?").run(target, revision, id);
        return { scheduled: true };
      }
      if (!replaceCycleQueue(database, { ...current, weeklySessions: target }, current.currentLap, revision)) {
        throw new Error("A distribuição não gerou uma fila.");
      }
      return { scheduled: false };
    });
    return "error" in result ? context.json(result, 409) : context.json(result);
  });

  app.post("/cycles/:id/undo", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ revision?: string }>().catch(() => null);
    const undone = db.atomic((database) => {
      const current = readCycle(database);
      if (!current || current.id !== id || current.updatedAt !== body?.revision || database.prepare(activeContestSql).get()) return false;
      const last = database.prepare(
        "SELECT c.id,c.blockNumber,c.lap FROM StudyCycleCompletion c JOIN StudyCycleBlock b ON b.cycleId=c.cycleId AND b.blockNumber=c.blockNumber "
        + "WHERE c.cycleId=? AND c.lap<=? ORDER BY c.lap DESC,c.id DESC LIMIT 1",
      ).get(id, current.currentLap) as { id: number; blockNumber: number; lap: number } | undefined;
      if (!last) return false;
      database.prepare("DELETE FROM StudyCycleCompletion WHERE id=?").run(last.id);
      database.prepare("UPDATE StudyCycle SET currentBlockNumber=?,currentLap=?,weekColorIndex=?,updatedAt=? WHERE id=?")
        .run(last.blockNumber, last.lap, (last.lap - 1) % 6, nextCycleRevision(current.updatedAt), id);
      return true;
    });
    return undone ? context.json({ undone: true }) : context.json({ error: "O ciclo mudou, há uma sessão em andamento ou não há bloco para reabrir nesta fila." }, 409);
  });

  app.post("/cycles/:id/complete", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ block?: number; lap?: number; revision?: string }>().catch(() => null);
    const result = db.atomic((database) => {
      const current = readCycle(database);
      if (!current || current.id !== id || current.currentBlockNumber !== body?.block || current.currentLap !== body?.lap
        || (body.revision !== undefined && body.revision !== current.updatedAt)) return false;
      const runningTqr = database.prepare("SELECT 1 FROM WebTqrSession t JOIN StudySession s ON s.id=t.sessionId WHERE s.isActive=1").get();
      return !runningTqr && advanceCycle(database, current, new Date().toISOString());
    });
    return result ? context.json({ completed: true }) : context.json({ error: "O bloco atual mudou ou há um TQR em andamento. Confira a sessão de estudo." }, 409);
  });
}
