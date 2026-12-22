import type Database from "better-sqlite3";
import type { Discipline, StudyCycleBlock } from "../src/lib/db/types";
import { generateCycleBlocks } from "../src/lib/study-cycles/cycleGenerator";
import { shouldMoveToMaintenance, buildTransitionPlan } from "../src/lib/study-cycles/transitionEngine";

export type CyclePlan = {
  id: number; name: string; editalId: number | null; sessionMinutes: number; weeklySessions: number; currentLap: number;
};

export function cycleDisciplines(database: Database.Database, editalId: number | null): Discipline[] {
  return database.prepare(
    "SELECT d.* FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId "
    + "WHERE a.slug='concurso' AND (? IS NULL OR EXISTS (SELECT 1 FROM EditalDiscipline e WHERE e.editalId=? AND e.disciplineId=d.id)) "
    + "ORDER BY d.cycleSortOrder,d.name,d.id",
  ).all(editalId, editalId) as Discipline[];
}

function weightedBlocks(database: Database.Database, cycle: CyclePlan) {
  const disciplines = cycleDisciplines(database, cycle.editalId);
  const allowed = new Set(disciplines.filter((item) => item.isInCycle && item.cycleState !== "LOCKED").map(({ id }) => id));
  const manual = (database.prepare("SELECT * FROM StudyCycleBlock WHERE cycleId=? AND isManualOverride=1 ORDER BY blockNumber")
    .all(cycle.id) as StudyCycleBlock[]).filter((block) => block.disciplineId === null || allowed.has(block.disciplineId));
  const weighted = generateCycleBlocks({ disciplines, weeklySessions: cycle.weeklySessions, useAtrfTemplate: false });
  // Consuma o bloco equivalente quando uma posição manual já cobre aquela matéria.
  const reserved = new Map(manual.map((block) => [block.blockNumber, block]));
  const auto = [...weighted];
  for (const block of manual) {
    const index = auto.findIndex((item) => item.disciplineId === block.disciplineId);
    if (index !== -1) auto.splice(index, 1);
  }
  const blocks = [];
  const lastManual = manual[manual.length - 1]?.blockNumber ?? 0;
  for (let number = 1; number <= lastManual || auto.length > 0; number++) {
    const fixed = reserved.get(number);
    const block = fixed ?? auto.shift();
    if (!block) continue;
    blocks.push({ block, manual: Boolean(fixed) });
  }
  return blocks;
}

export function replaceCycleQueue(database: Database.Database, cycle: CyclePlan, lap: number, now: string) {
  const blocks = weightedBlocks(database, cycle);
  if (!blocks.length) return null;
  const insert = database.prepare(
    "INSERT INTO StudyCycle (name,editalId,dayCount,blocksPerDay,weeklySessions,sessionMinutes,currentLap,weekColorIndex,createdAt,updatedAt,webWeighted) "
    + "VALUES (?,?,?,3,?,?,?,?,?,?,1)",
  );
  database.prepare("UPDATE StudyCycle SET isActive=0,webRebuildPending=0 WHERE id=?").run(cycle.id);
  const newId = Number(insert.run(cycle.name, cycle.editalId, Math.ceil(blocks.length / 3), cycle.weeklySessions,
    cycle.sessionMinutes, lap, (lap - 1) % 6, now, now).lastInsertRowid);
  const addBlock = database.prepare(
    "INSERT INTO StudyCycleBlock (cycleId,blockNumber,dayNumber,slotInDay,blockType,disciplineId,isManualOverride,thematicFocus,studyHint) VALUES (?,?,?,?,?,?,?,?,?)",
  );
  blocks.forEach(({ block, manual }, index) => addBlock.run(
    newId, index + 1, Math.floor(index / 3) + 1, index % 3 + 1, block.blockType, block.disciplineId, Number(manual), block.thematicFocus, block.studyHint,
  ));
  return newId;
}

export function advanceWeightedDiscipline(database: Database.Database, cycle: CyclePlan, disciplineId: number) {
  const subjects = cycleDisciplines(database, cycle.editalId);
  const subject = subjects.find((row) => row.id === disciplineId);
  if (!subject || subject.cycleState !== "ACTIVE" || !shouldMoveToMaintenance(subject)) return;

  database.prepare("UPDATE Discipline SET theoryComplete=1,cycleState='MAINTENANCE',studyPhase='QUESTIONS',isInCycle=1 WHERE id=?").run(subject.id);
  const refreshed = cycleDisciplines(database, cycle.editalId);
  const plan = buildTransitionPlan(subject, refreshed);
  if (plan.unlockedDisciplineId) {
    database.prepare("UPDATE Discipline SET cycleState='ACTIVE',isInCycle=1,studyPhase='PDF' WHERE id=?").run(plan.unlockedDisciplineId);
  }
  database.prepare("UPDATE StudyCycle SET webRebuildPending=1 WHERE id=?").run(cycle.id);
}
