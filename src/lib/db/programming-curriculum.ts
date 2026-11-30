import type { DatabaseClient } from "./database";
import { nowIso } from "@/lib/dates";
import { evaluateAssessment, PROGRAMMING_COURSES, type AssessmentScores } from "@/lib/programming-plan";

export type CourseStatus = "locked" | "available" | "active" | "completed";

interface ProgressRow {
  courseCode: string;
  disciplineId: number;
  startedAt: string | null;
  completedAt: string | null;
  evidence: string | null;
  theory: number | null;
  practice: number | null;
  project: number | null;
  defense: number | null;
}

export interface CourseProgress extends ProgressRow {
  status: CourseStatus;
  missing: string[];
}

export async function prepareProgrammingCurriculum(db: DatabaseClient, areaId: number) {
  const registered = await db.select<{ courseCode: string }[]>("SELECT courseCode FROM ProgrammingCourseProgress");
  const existing = new Set(registered.map(({ courseCode }) => courseCode));
  if (PROGRAMMING_COURSES.every(({ code }) => existing.has(code))) return;

  const now = nowIso();
  for (const course of PROGRAMMING_COURSES) {
    if (existing.has(course.code)) continue;
    const slug = "programacao-" + course.code.toLowerCase();
    await db.execute(
      `INSERT OR IGNORE INTO Discipline (name, slug, lifeAreaId, isInCycle, createdAt)
       SELECT ?, CASE WHEN EXISTS (SELECT 1 FROM Discipline WHERE slug = ?) THEN ? ELSE ? END, ?, 0, ?
       WHERE NOT EXISTS (SELECT 1 FROM Discipline WHERE lifeAreaId = ? AND (slug IN (?, ?) OR name = ? COLLATE NOCASE))`,
      [course.disciplineName, slug, slug + "-curriculo", slug, areaId, now, areaId, slug, slug + "-curriculo", course.disciplineName],
    );
    const [discipline] = await db.select<{ id: number }[]>(
      `SELECT id FROM Discipline WHERE lifeAreaId = ? AND (slug IN (?, ?) OR name = ? COLLATE NOCASE)
       ORDER BY CASE WHEN slug = ? THEN 0 ELSE 1 END, id LIMIT 1`,
      [areaId, slug, slug + "-curriculo", course.disciplineName, slug],
    );
    if (!discipline) throw new Error("Não foi possível cadastrar " + course.code + ".");

    if (course.code === "CS101") {
      const projectTitle = "Sigma Search Engine";
      await db.execute(
        `INSERT INTO Project (title, description, lifeAreaId, disciplineId, createdAt, updatedAt)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM Project WHERE lifeAreaId = ? AND title = ?)`,
        [projectTitle, "Primeira entrega: busca por termo em uma coleção de documentos em memória, com testes.",
          areaId, discipline.id, now, now, areaId, projectTitle],
      );
    }

    await db.execute(
      "INSERT OR IGNORE INTO ProgrammingCourseProgress (courseCode, disciplineId, startedAt) VALUES (?, ?, ?)",
      [course.code, discipline.id, course.code === "CS101" ? now : null],
    );
  }
}

export async function getProgrammingCurriculum(db: DatabaseClient): Promise<CourseProgress[]> {
  const rows = await db.select<ProgressRow[]>(
    `SELECT p.courseCode, p.disciplineId, p.completedAt, p.evidence, p.theory, p.practice, p.project, p.defense,
            COALESCE(
              p.startedAt,
              (SELECT MIN(s.startedAt) FROM StudySession s WHERE s.disciplineId = p.disciplineId),
              (SELECT MIN(e.createdAt) FROM XpEvent e WHERE e.disciplineId = p.disciplineId AND e.source = 'MINUTE_STUDIED')
            ) AS startedAt
     FROM ProgrammingCourseProgress p`,
  );
  const byCode = new Map(rows.map((row) => [row.courseCode, row]));
  return PROGRAMMING_COURSES.flatMap((course): CourseProgress[] => {
    const row = byCode.get(course.code);
    if (!row) return [];
    const missing = course.prerequisites.filter((code) => !byCode.get(code)?.completedAt);
    const status = row.completedAt ? "completed" : missing.length ? "locked" : row.startedAt ? "active" : "available";
    return [{ ...row, status, missing }];
  });
}

export async function startProgrammingCourse(db: DatabaseClient, disciplineId: number | null | undefined) {
  if (disciplineId == null) return;
  const [entry] = await db.select<{ courseCode: string }[]>(
    "SELECT courseCode FROM ProgrammingCourseProgress WHERE disciplineId = ?", [disciplineId],
  );
  if (!entry) return;
  const course = (await getProgrammingCurriculum(db)).find((row) => row.courseCode === entry.courseCode);
  if (!course || course.status === "locked") {
    throw new Error("Conclua os pré-requisitos para estudar esta disciplina.");
  }
  if (course.status === "available") {
    await db.execute(
      "UPDATE ProgrammingCourseProgress SET startedAt = ? WHERE disciplineId = ? AND startedAt IS NULL",
      [nowIso(), disciplineId],
    );
  }
}

export async function completeProgrammingCourse(
  db: DatabaseClient,
  code: string,
  scores: AssessmentScores,
  evidence: string,
  criteriaConfirmed: boolean,
) {
  const result = evaluateAssessment(scores);
  if (!result?.passed) {
    throw new Error("A média precisa ser de pelo menos 8,0 e cada componente precisa ter nota mínima 7,0.");
  }
  if (!evidence.trim() || !criteriaConfirmed) {
    throw new Error("Informe o registro das evidências e confirme os critérios acadêmicos.");
  }

  const course = (await getProgrammingCurriculum(db)).find((row) => row.courseCode === code);
  if (!course || course.status === "locked") {
    throw new Error("Conclua os pré-requisitos antes de registrar a aprovação.");
  }
  if (course.status === "completed") return;

  const now = nowIso();
  await db.execute(
    `UPDATE ProgrammingCourseProgress
     SET startedAt = COALESCE(startedAt, ?), completedAt = ?, evidence = ?,
         theory = ?, practice = ?, project = ?, defense = ?
     WHERE courseCode = ? AND completedAt IS NULL`,
    [now, now, evidence.trim(), scores.theory, scores.practice, scores.project, scores.defense, code],
  );
}
