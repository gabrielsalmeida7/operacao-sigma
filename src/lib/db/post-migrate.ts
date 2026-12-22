import type { DatabaseClient } from "@/lib/db/database";
import { ANPD_EDITAL, ANPD_TI_CATALOG, ANPD_TI_SLUGS } from "@/lib/study-cycles/anpdCatalog";
import { ATRF_CATALOG } from "@/lib/study-cycles/atrfCatalog";

const LEGACY_ATRF_SLUGS = new Set(
  ATRF_CATALOG.map((d) => d.slug).filter((slug) => !ANPD_TI_SLUGS.has(slug)),
);

export async function runPostMigrations(db: DatabaseClient): Promise<void> {
  const discs = await db.select<{ id: number }[]>("SELECT id FROM Discipline");
  for (const d of discs) {
    const stats = await db.select<{ resolved: number; correct: number }[]>(
      `SELECT COALESCE(SUM(resolvedCount), 0) as resolved, COALESCE(SUM(correctCount), 0) as correct
       FROM QuestionLog WHERE disciplineId = ? AND isSimulado = 0`,
      [d.id],
    );
    const s = stats[0] ?? { resolved: 0, correct: 0 };
    await db.execute(
      "UPDATE Discipline SET totalResolved = ?, totalCorrect = ? WHERE id = ?",
      [s.resolved, s.correct, d.id],
    );
  }

  const concurso = await db.select<{ id: number }[]>(
    "SELECT id FROM LifeArea WHERE slug = 'concurso' LIMIT 1",
  );
  if (concurso[0]) {
    await db.execute(
      "UPDATE Discipline SET lifeAreaId = ? WHERE lifeAreaId IS NULL",
      [concurso[0].id],
    );
  }

  await upsertAnpdCatalog(db, concurso[0]?.id ?? null);
}

async function upsertAnpdCatalog(db: DatabaseClient, concursoId: number | null): Promise<void> {
  if (concursoId === null) return;
  const now = new Date().toISOString();
  const existing = await db.select<{ id: number; slug: string; name: string }[]>(
    "SELECT id, slug, name FROM Discipline WHERE lifeAreaId = ?",
    [concursoId],
  );
  const bySlug = new Map(existing.map((d) => [d.slug, d]));
  const byName = new Map(existing.map((d) => [d.name, d]));

  // Remove matérias legadas exclusivas do catálogo ATRF (mantendo Português e Dir. Administrativo)
  for (const row of existing) {
    if (LEGACY_ATRF_SLUGS.has(row.slug)) {
      await db.execute("DELETE FROM EditalDiscipline WHERE disciplineId = ?", [row.id]);
      await db.execute("DELETE FROM StudyCycleBlock WHERE disciplineId = ?", [row.id]);
      await db.execute(
        "DELETE FROM TopicSegmentProgress WHERE topicId IN (SELECT id FROM DisciplineTopic WHERE disciplineId = ?)",
        [row.id],
      );
      await db.execute("DELETE FROM StudyActivityLog WHERE disciplineId = ?", [row.id]);
      await db.execute("DELETE FROM DisciplineTopic WHERE disciplineId = ?", [row.id]);
      await db.execute("UPDATE StudySession SET disciplineId = NULL WHERE disciplineId = ?", [row.id]);
      await db.execute("UPDATE QuestionLog SET disciplineId = NULL, topicId = NULL WHERE disciplineId = ?", [row.id]);
      await db.execute("UPDATE Project SET disciplineId = NULL WHERE disciplineId = ?", [row.id]);
      await db.execute("UPDATE Quest SET disciplineId = NULL WHERE disciplineId = ?", [row.id]);
      await db.execute("UPDATE XpEvent SET disciplineId = NULL WHERE disciplineId = ?", [row.id]);
      await db.execute("DELETE FROM Discipline WHERE id = ?", [row.id]);
    }
  }

  const anpdDisciplineIds: number[] = [];

  for (const entry of ANPD_TI_CATALOG) {
    let row = bySlug.get(entry.slug);
    if (!row && entry.aliases) {
      row = entry.aliases.map((alias) => byName.get(alias)).find(Boolean);
    }

    if (!row) {
      await db.execute(
        `INSERT OR IGNORE INTO Discipline
         (name, slug, lifeAreaId, cycleRole, cycleState, weightPercent, cognitiveGroup,
          unlockAfterSlug, theoryComplete, cycleSortOrder, isInCycle, studyPriority, blockMinutes, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
        [
          entry.name,
          entry.slug,
          concursoId,
          entry.cycleRole,
          entry.cycleState,
          entry.weightPercent,
          entry.cognitiveGroup,
          entry.unlockAfterSlug,
          entry.cycleSortOrder,
          entry.isInCycle ? 1 : 0,
          entry.studyPriority,
          entry.blockMinutes,
          now,
        ],
      );
      const [inserted] = await db.select<{ id: number }[]>(
        "SELECT id FROM Discipline WHERE slug = ? LIMIT 1",
        [entry.slug],
      );
      if (inserted) anpdDisciplineIds.push(inserted.id);
      continue;
    }

    anpdDisciplineIds.push(row.id);
    await db.execute(
      `UPDATE Discipline SET
        name = ?,
        slug = ?,
        cycleRole = ?,
        cycleState = CASE WHEN cycleState = 'LOCKED' THEN ? ELSE cycleState END,
        isInCycle = 1,
        weightPercent = ?,
        cognitiveGroup = ?,
        unlockAfterSlug = ?,
        cycleSortOrder = ?,
        studyPriority = ?,
        blockMinutes = CASE WHEN blockMinutes = 60 THEN ? ELSE blockMinutes END
       WHERE id = ?`,
      [
        entry.name,
        entry.slug,
        entry.cycleRole,
        entry.cycleState,
        entry.weightPercent,
        entry.cognitiveGroup,
        entry.unlockAfterSlug,
        entry.cycleSortOrder,
        entry.studyPriority,
        entry.blockMinutes,
        row.id,
      ],
    );
  }

  // Garante o edital ativo da ANPD Cargo 4 (TI) vinculado às 11 matérias oficiais
  const existingEdital = await db.select<{ id: number }[]>(
    "SELECT id FROM TargetEdital WHERE name = ? LIMIT 1",
    [ANPD_EDITAL.name],
  );
  let editalId = existingEdital[0]?.id ?? null;
  if (editalId === null) {
    await db.execute(
      `INSERT INTO TargetEdital (name, organ, examDate, isActive, notes, createdAt)
       VALUES (?, ?, ?, 1, ?, ?)`,
      [ANPD_EDITAL.name, ANPD_EDITAL.organ, ANPD_EDITAL.examDate, ANPD_EDITAL.notes, now],
    );
    const [created] = await db.select<{ id: number }[]>(
      "SELECT id FROM TargetEdital WHERE name = ? ORDER BY id DESC LIMIT 1",
      [ANPD_EDITAL.name],
    );
    editalId = created?.id ?? null;
  }

  if (editalId !== null) {
    for (const disciplineId of anpdDisciplineIds) {
      await db.execute(
        "INSERT OR IGNORE INTO EditalDiscipline (editalId, disciplineId, weight) VALUES (?, ?, 1)",
        [editalId, disciplineId],
      );
    }
  }
}
