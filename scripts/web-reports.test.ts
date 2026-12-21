import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { loadWebStudyWeek } from "../server/web-reports";
import { studyRoutes } from "../server/web-study";

test("relatório agrupa sessões e questões por área, matéria e dia de Brasília", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sigma-reports-"));
  const { client } = await initializeDatabase(directory);
  try {
    const [contest] = await client.select<{ id: number; lifeAreaId: number }[]>(
      "SELECT d.id,d.lifeAreaId FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' LIMIT 1",
    );
    const [program] = await client.select<{ id: number }[]>("SELECT disciplineId AS id FROM ProgrammingCourseProgress LIMIT 1");
    assert.ok(contest && program);
    const now = new Date("2026-12-23T15:00:00Z");
    function session(id: number | null, date: string, seconds = 600, areaId?: number) {
      return client.execute("INSERT INTO StudySession (disciplineId,lifeAreaId,startedAt,endedAt,durationSec) VALUES (?,?,?,?,?)",
        [id, areaId ?? null, date, date, seconds]);
    }
    // Segunda-feira antes das 03h UTC ainda é domingo em Brasília.
    await session(contest.id, "2026-12-21T02:59:59Z");
    for (let i = 0; i < 53; i++) await session(contest.id, "2026-12-21T03:00:01Z");
    await session(null, "2026-12-23T12:00:00Z", 120, contest.lifeAreaId);
    await session(null, "2026-12-23T12:00:00Z", 240);
    await session(program.id, "2026-12-23T12:00:00Z", 480);
    await session(contest.id, "2026-12-15T12:00:00Z", 300);
    await session(contest.id, "2026-12-18T12:00:00Z", 900);
    await session(contest.id, "2026-12-24T12:00:00Z", 900);
    const log = "INSERT INTO QuestionLog (disciplineId,resolvedCount,correctCount,isSimulado,createdAt) VALUES (?,?,?,?,?)";
    await client.execute(log, [contest.id, 10, 7, 0, "2026-12-22T12:00:00Z"]);
    await client.execute(log, [contest.id, 40, 35, 1, "2026-12-22T15:00:00Z"]);
    const report = await loadWebStudyWeek(client, "concurso", undefined, now);
    assert.ok(report);
    assert.equal(report.start, "2026-12-21");
    assert.equal(report.end, "2026-12-23");
    assert.equal(report.previousStart, "2026-12-14");
    assert.equal(report.previousEnd, "2026-12-16");
    assert.deepEqual(report.current, { seconds: 31920, sessions: 54, questions: 10, correct: 7, mocks: 1 });
    assert.deepEqual(report.previous, { seconds: 300, sessions: 1, questions: 0, correct: 0, mocks: 0 });
    assert.equal(report.days[0]?.sessions, 53);
    assert.equal(report.days[1]?.questions, 10);
    assert.equal(report.days[1]?.mocks, 1);
    assert.equal(report.subjects.find((subject) => subject.id === null)?.seconds, 120);
    assert.equal((await loadWebStudyWeek(client, "programacao", undefined, now))?.current.seconds, 480);
    assert.equal((await loadWebStudyWeek(client, "concurso", "2026-12-17", now))?.current.seconds, 1800);
    assert.equal(await loadWebStudyWeek(client, "concurso", "2026-02-30", now), null);
    assert.equal(await loadWebStudyWeek(client, "concurso", "2026-12-24", now), null);
    const app = studyRoutes(client);
    assert.equal((await app.request("/reports/concurso?date=2026-02-30")).status, 400);
    assert.equal((await app.request("/reports/pessoal")).status, 400);
    assert.equal((await app.request("/reports/programacao")).status, 200);
  } finally {
    client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
