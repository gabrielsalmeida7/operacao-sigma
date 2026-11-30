import type { DatabaseClient } from "@/lib/db/database";

export interface StudyAreaActivity {
  date: string;
  minutes: number;
  questions: number;
  correct: number;
}

export async function getStudyAreaActivity(db: DatabaseClient, areaId: number, since: string) {
  return db.select<StudyAreaActivity[]>(
    `WITH activity AS (
      SELECT date(e.createdAt, 'localtime') AS date,
             CASE WHEN json_valid(e.metadataJson) THEN COALESCE(json_extract(e.metadataJson, '$.minutes'), 0)
                  ELSE 0 END AS minutes,
             0 AS questions, 0 AS correct
      FROM XpEvent e
      LEFT JOIN Discipline d ON d.id = e.disciplineId
      WHERE e.source = 'MINUTE_STUDIED' AND COALESCE(e.lifeAreaId, d.lifeAreaId) = ?
      UNION ALL
      SELECT date(q.createdAt, 'localtime'), 0, q.resolvedCount, q.correctCount
      FROM QuestionLog q
      LEFT JOIN Discipline d ON d.id = q.disciplineId
      WHERE q.isSimulado = 0 AND COALESCE(q.lifeAreaId, d.lifeAreaId) = ?
    )
    SELECT date, SUM(minutes) AS minutes, SUM(questions) AS questions, SUM(correct) AS correct
    FROM activity WHERE date >= ?
    GROUP BY date ORDER BY date DESC`,
    [areaId, areaId, since],
  );
}
