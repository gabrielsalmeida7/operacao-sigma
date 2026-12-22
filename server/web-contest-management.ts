import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import { activeContestSql, nextCycleRevision, readCycle } from "./web-contests";
import { advanceWeightedDiscipline, cycleDisciplines } from "./web-cycle-planning";
import { contestDisciplineSql } from "./web-topics";
import { BLOCK_TYPE_LABELS } from "../src/lib/study-cycles/constants";
import type { CycleBlockType } from "../src/lib/db/types";
import { recordQuestions } from "./web-questions";

const areaSql = "SELECT id FROM LifeArea WHERE slug='concurso'";
const blockKinds = new Set(["DISCIPLINE","REVIEW","MIXED"]);
const mixedKinds = new Set(["review","essay","mock"]);
const unavailable = { error: "A fila mudou, o bloco já foi concluído ou há uma sessão de Concursos em andamento." };
function field(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : null;
}
function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function addContestManagementRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.post("/subjects", async (context) => {
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const id = body?.id;
    const name = field(body?.name, 120);
    const minutes = body?.blockMinutes;
    const state = body?.cycleState;
    const phase = body?.studyPhase;
    const included = body?.included;
    const finished = body?.theoryComplete;
    if (!name || !integer(minutes,5,180) || (id !== undefined && !integer(id,1,Number.MAX_SAFE_INTEGER))
      || (state !== "ACTIVE" && state !== "MAINTENANCE" && state !== "LOCKED") || (phase !== "PDF" && phase !== "QUESTIONS")
      || typeof included !== "boolean" || typeof finished !== "boolean") return context.json({ error: "Confira o nome e as configurações da matéria." }, 400);
    const result = db.atomic((database) => {
      const area = database.prepare(areaSql).get() as { id: number } | undefined;
      if (!area || (id !== undefined && !database.prepare(contestDisciplineSql).get(id))) return { missing: true };
      const duplicate = database.prepare("SELECT 1 FROM Discipline WHERE lifeAreaId=? AND name=? COLLATE NOCASE AND id<>?").get(area.id,name,id ?? 0);
      if (duplicate) return { duplicate: true };
      const now = new Date().toISOString();
      const cycle = readCycle(database);
      const values = [name,minutes,Number(included && state !== "LOCKED"),state, state === "MAINTENANCE" ? "QUESTIONS" : phase,
        Number(finished || state === "MAINTENANCE")];
      if (id !== undefined) {
        database.prepare("UPDATE Discipline SET name=?,blockMinutes=?,isInCycle=?,cycleState=?,studyPhase=?,theoryComplete=? WHERE id=?").run(...values,id);
        if (cycle?.webWeighted && cycleDisciplines(database, cycle.editalId).some((item) => item.id === id)) {
          if (finished && included && state === "ACTIVE") advanceWeightedDiscipline(database, cycle, id);
          database.prepare("UPDATE StudyCycle SET webRebuildPending=1,updatedAt=? WHERE id=?").run(nextCycleRevision(cycle.updatedAt),cycle.id);
        }
        return { id };
      }
      const slug = "concurso-" + crypto.randomUUID();
      const inserted = database.prepare("INSERT INTO Discipline (name,blockMinutes,isInCycle,cycleState,studyPhase,theoryComplete,lifeAreaId,slug,createdAt) VALUES (?,?,?,?,?,?,?,?,?)")
        .run(...values,area.id,slug,now);
      if (cycle?.webWeighted && cycle.editalId === null && included && state !== "LOCKED") {
        database.prepare("UPDATE StudyCycle SET webRebuildPending=1,updatedAt=? WHERE id=?").run(nextCycleRevision(cycle.updatedAt),cycle.id);
      }
      return { id: Number(inserted.lastInsertRowid) };
    });
    if ("missing" in result) return context.json({ error: "Matéria de Concursos não encontrada." },404);
    if ("duplicate" in result) return context.json({ error: "Já existe uma matéria com esse nome." },409);
    return context.json(result,id === undefined ? 201 : 200);
  });

  app.post("/editals/:id/visibility", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<{ active?: boolean }>().catch(() => null);
    if (typeof body?.active !== "boolean") return context.json({ error: "Informe se o edital está ativo." },400);
    const changed = db.atomic((database) => database.prepare("UPDATE TargetEdital SET isActive=? WHERE id=?").run(Number(body.active),id).changes);
    return changed ? context.json({ updated:true }) : context.json({ error:"Edital não encontrado." },404);
  });

  app.post("/cycles/:id/block", async (context) => {
    const cycleId = Number(context.req.param("id"));
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const blockId = body?.blockId;
    const action = body?.action;
    const type = body?.blockType;
    const subject = body?.disciplineId;
    const focus = field(body?.thematicFocus ?? "", 500);
    const hint = field(body?.studyHint ?? "",500);
    if (!integer(blockId,1,Number.MAX_SAFE_INTEGER) || typeof body?.revision !== "string" || (action !== "select" && action !== "edit")
      || (action === "edit" && (typeof type !== "string" || !blockKinds.has(type) || focus === null || hint === null
        || (subject !== null && !integer(subject,1,Number.MAX_SAFE_INTEGER)) || (type === "DISCIPLINE" && subject === null)))) {
      return context.json({ error:"Confira os dados do bloco." },400);
    }
    const result = db.atomic((database) => {
      const cycle = readCycle(database);
      if (!cycle || cycle.id !== cycleId || cycle.updatedAt !== body.revision || database.prepare(activeContestSql).get()) return false;
      const block = database.prepare("SELECT b.blockNumber,b.blockType,d.name FROM StudyCycleBlock b LEFT JOIN Discipline d ON d.id=b.disciplineId WHERE b.id=? AND b.cycleId=?")
        .get(blockId,cycleId) as {blockNumber:number; blockType:CycleBlockType; name:string|null} | undefined;
      if (!block || database.prepare("SELECT 1 FROM StudyCycleCompletion WHERE cycleId=? AND lap=? AND blockNumber=?")
        .get(cycleId,cycle.currentLap,block.blockNumber)) return false;
      const revision = nextCycleRevision(cycle.updatedAt);
      if (action === "select") {
        database.prepare("UPDATE StudyCycle SET currentBlockNumber=?,updatedAt=? WHERE id=?").run(block.blockNumber,revision,cycleId);
      } else {
        if (subject !== null && !cycleDisciplines(database, cycle.editalId).some((item) => item.id === subject)) return false;
        database.prepare("UPDATE StudyCycleCompletion SET webBlockTitle=? WHERE cycleId=? AND blockNumber=? AND webBlockTitle IS NULL")
          .run(block.name ?? BLOCK_TYPE_LABELS[block.blockType] ?? "Bloco",cycleId,block.blockNumber);
        database.prepare("UPDATE StudyCycleBlock SET blockType=?,disciplineId=?,thematicFocus=?,studyHint=?,isManualOverride=1 WHERE id=?")
          .run(type,subject,focus || null,hint || null,blockId);
        database.prepare("UPDATE StudyCycle SET updatedAt=? WHERE id=?").run(revision,cycleId);
      }
      return true;
    });
    return result ? context.json({ updated:true }) : context.json(unavailable,409);
  });

  app.get("/cycles/history", async (context) => {
    const versions = await db.select<{
      cycleId:number; name:string; lap:number; blockNumber:number; title:string; completedAt:string;
    }[]>("SELECT p.cycleId,c.name,p.lap,p.blockNumber,COALESCE(p.webBlockTitle,d.name,b.blockType,'Bloco') AS title,p.completedAt "
      + "FROM StudyCycleCompletion p JOIN StudyCycle c ON c.id=p.cycleId "
      + "LEFT JOIN StudyCycleBlock b ON b.cycleId=p.cycleId AND b.blockNumber=p.blockNumber "
      + "LEFT JOIN Discipline d ON d.id=b.disciplineId ORDER BY p.completedAt DESC,p.id DESC");
    const mixed = await db.select("SELECT m.id,m.kind,m.minutes,m.note,m.createdAt,d.name AS subjectName,m.resolved,m.correct "
      + "FROM WebCycleMixedActivity m LEFT JOIN Discipline d ON d.id=m.disciplineId ORDER BY m.id DESC LIMIT 30");
    return context.json({ versions,mixed });
  });

  app.post("/cycles/mixed", async (context) => {
    const body = await context.req.json<Record<string,unknown>>().catch(() => null);
    const kind = body?.kind;
    const subject = body?.disciplineId ?? null;
    const note = field(body?.note ?? "",1000);
    const minutes = body?.minutes;
    const resolved = body?.resolved ?? 0;
    const correct = body?.correct ?? 0;
    if (typeof kind !== "string" || !mixedKinds.has(kind) || (subject !== null && !integer(subject,1,Number.MAX_SAFE_INTEGER)) || note === null
      || !integer(minutes,0,600) || !integer(resolved,0,10000) || !integer(correct,0,resolved)
      || (resolved > 0 && (kind !== "mock" || subject === null)) || (!minutes && !note && !resolved)) {
      return context.json({ error:"Informe a duração, uma anotação ou o resultado do simulado com matéria." },400);
    }
    const result = db.atomic((database) => {
      const area = database.prepare(areaSql).get() as {id:number} | undefined;
      if (!area || (subject !== null && !database.prepare(contestDisciplineSql).get(subject))) return false;
      const now = new Date();
      if (minutes) database.prepare("INSERT INTO StudySession (startedAt,endedAt,durationSec,disciplineId,lifeAreaId) VALUES (?,?,?,?,?)")
        .run(new Date(now.getTime()-minutes*60000).toISOString(),now.toISOString(),minutes*60,subject,area.id);
      if (resolved && typeof subject === "number") recordQuestions(database,{
        resolved,correct,subject:{id:subject,lifeAreaId:area.id},topicId:null,mock:true,
      },now.toISOString());
      database.prepare("INSERT INTO WebCycleMixedActivity (kind,disciplineId,minutes,note,createdAt,resolved,correct) VALUES (?,?,?,?,?,?,?)")
        .run(kind,subject,minutes,note || null,now.toISOString(),resolved,correct);
      return true;
    });
    return result ? context.json({ saved:true },201) : context.json({ error:"Matéria de Concursos não encontrada." },404);
  });
}
