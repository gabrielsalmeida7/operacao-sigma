import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { loadWebStudyHistory } from "../server/web-history";
import { studyRoutes } from "../server/web-study";

test("histórico completo pagina por área e soma todos os registros filtrados no mês de Brasília", async () => {
  const temp = await realpath(tmpdir());
  const dir = await mkdtemp(join(temp, "sigma-history-"));
  const { client } = await initializeDatabase(dir);
  try {
    const [subject] = await client.select<{ id: number; areaId: number }[]>(
      "SELECT d.id,d.lifeAreaId AS areaId FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' LIMIT 1",
    );
    const [programming] = await client.select<{ id: number }[]>("SELECT disciplineId AS id FROM ProgrammingCourseProgress LIMIT 1");
    assert.ok(subject && programming);

    function session(id: number | null, timestamp: string | null, seconds: number, areaId: number | null = null, active = 0) {
      return client.execute("INSERT INTO StudySession (disciplineId,lifeAreaId,startedAt,endedAt,durationSec,isActive) VALUES (?,?,?,?,?,?)",
        [id, areaId, timestamp ?? "2026-12-15T12:00:00Z", timestamp, seconds, active]);
    }
    for (let index = 0; index < 55; index++) await session(subject.id, "2026-12-15T12:00:00Z", 60);
    await session(subject.id, "2027-01-01T02:59:59Z", 120);
    await session(subject.id, "2027-01-01T03:00:00Z", 180);
    await session(null, "2027-01-02T12:00:00Z", 45, subject.areaId);
    await session(null, "2027-01-02T12:00:00Z", 99);
    await session(subject.id, "2027-01-02T12:00:00Z", 180, null, 1);
    await session(subject.id, null, 180);
    await session(programming.id, "2027-01-02T12:00:00Z", 480);

    await client.execute("INSERT INTO DisciplineTopic (disciplineId,name,createdAt,webArchived) VALUES (?,?,?,1)",
      [subject.id, "Tópico arquivado", "2026-12-20T12:00:00Z"]);
    const [topic] = await client.select<{ id: number }[]>("SELECT id FROM DisciplineTopic WHERE name='Tópico arquivado'");
    const [linked] = await client.select<{ id: number }[]>("SELECT id FROM StudySession WHERE disciplineId=? ORDER BY id LIMIT 1", [subject.id]);
    assert.ok(topic && linked);
    await client.execute("INSERT INTO WebTqrSession (sessionId,cycleId,blockId,lap,phase,phaseStartedAt) VALUES (?,?,?,1,'questions',?)",
      [linked.id, 1, 1, "2026-12-15T12:00:00Z"]);
    const writeQuestions = "INSERT INTO QuestionLog (disciplineId,sessionId,topicId,segment,resolvedCount,correctCount,isSimulado,createdAt) VALUES (?,?,?,?,?,?,?,?)";
    await client.execute(writeQuestions, [subject.id, linked.id, topic.id, 2, 10, 7, 0, "2026-12-29T12:00:00Z"]);
    await client.execute(writeQuestions, [subject.id, null, null, null, 40, 28, 1, "2026-12-29T12:00:00Z"]);

    const now = new Date("2027-01-02T16:00:00Z");
    const history = (filters: Parameters<typeof loadWebStudyHistory>[2] = {}) =>
      loadWebStudyHistory(client, "concurso", filters, now);
    const pages = await Promise.all(["1", "2", "100"].map((page) => history({ page, year: "2026" })));
    for (const page of pages) assert.ok(page);
    assert.deepEqual(pages.map((page) => page?.records.length), [25, 25, 10]);
    assert.deepEqual(pages.map((page) => page?.page), [1, 2, 3]);
    const [first, second, third] = pages;
    assert.equal(first?.total, 60);
    assert.equal(first?.firstYear, 2026);
    assert.equal(new Set(pages.flatMap((page) => page?.records.map((r) => r.kind + ":" + r.id) ?? [])).size, 60);
    assert.deepEqual(first?.months, second?.months);
    assert.deepEqual(first?.months, third?.months);
    assert.deepEqual(first?.months.find(({ month }) => month === "2026-12"),
      { month: "2026-12", sessions: 56, seconds: 3420, questions: 10, correct: 7, mocks: 1 });

    const filtered = await history({ from: "2027-01-01", to: "2027-01-01", subject: String(subject.id), kind: "session" });
    assert.equal(filtered?.total, 1);
    assert.equal(filtered?.records[0]?.durationSec, 180);
    assert.equal(filtered?.months[0]?.seconds, 180);
    assert.equal((await history({ subject: "none" }))?.total, 1);
    const questions = await history({ kind: "questions", year: "2026" });
    assert.equal(questions?.records[0]?.topicName, "Tópico arquivado");
    assert.equal(questions?.records[0]?.segment, 2);
    assert.equal(questions?.records[0]?.isTqr, 1);
    assert.equal(questions?.months.at(-1)?.mocks, 0);
    const mocks = await history({ kind: "mock", year: "2026" });
    assert.equal(mocks?.months.at(-1)?.mocks, 1);
    assert.equal(mocks?.months.at(-1)?.questions, 0);
    assert.equal((await loadWebStudyHistory(client, "programacao", {}, now))?.total, 1);
    assert.equal(await history({ from: "2026-02-30" }), null);
    assert.equal(await history({ from: "2026-12-31", to: "2026-12-30" }), null);
    assert.equal(await history({ subject: "1 OR 1=1" }), null);
    const app = studyRoutes(client);
    assert.equal((await app.request("/history/pessoal")).status, 400);
    assert.equal((await app.request("/history/programacao")).status, 200);
  } finally {
    client.close();
    const target = await realpath(dir);
    if (target.startsWith(join(temp, "sigma-history-"))) await rm(target, { recursive: true, force: true });
  }
});
