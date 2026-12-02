import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";
import type { WebContestCycle, WebStudyState } from "../src/lib/web-study";

test("registra questões e retoma o TQR com progressão e histórico no SQLite", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sigma-tqr-"));
  let database = await initializeDatabase(directory);
  let app = studyRoutes(database.client);
  const state = async () => await (await app.request("/")).json() as WebStudyState;
  async function post(path: string, body: object, status = 200) {
    const response = await app.request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await response.json();
    assert.equal(response.status, status, path + ": " + JSON.stringify(data));
    return data;
  }
  async function cycle() {
    const { contests } = await state();
    assert.ok(contests.cycle);
    return contests.cycle;
  }
  function startBody(current: WebContestCycle) {
    return { cycleId: current.id, blockId: current.blocks.find(({ blockNumber }) => blockNumber === current.currentBlockNumber)?.id, revision: current.updatedAt };
  }
  async function topics(disciplineId: number) {
    const response = await app.request("/questions/topics/" + disciplineId);
    assert.equal(response.status, 200);
    return response.json();
  }

  try {
    const [first, second] = (await state()).contests.subjects;
    assert.ok(first && second);
    for (const [index, name] of ["Aula anterior", "Tópico atual", "Tópico seguinte"].entries()) {
      await database.client.execute(
        "INSERT INTO DisciplineTopic (disciplineId,lessonCode,name,createdAt,sortOrder,topicStatus) VALUES (?,?,?,?,?,?)",
        [first.id, String(index).padStart(2, "0"), name, new Date().toISOString(), index, index ? "IN_PROGRESS" : "COMPLETED"],
      );
    }
    await database.client.execute("UPDATE Discipline SET studyPhase='PDF',pdfsCurrent=0,pdfsTotal=2 WHERE id=?", [first.id]);
    const [, topic, nextTopic] = await topics(first.id);
    const [programming] = await database.client.select<{ disciplineId: number }[]>("SELECT disciplineId FROM ProgrammingCourseProgress LIMIT 1");
    assert.ok(programming);

    const questions = { disciplineId: first.id, topicId: topic.id, segment: 2, resolved: 10, correct: 8, entryId: randomUUID() };
    await post("/questions", { ...questions, correct: 11 }, 400);
    await post("/questions", { ...questions, disciplineId: programming.disciplineId, topicId: null, segment: null }, 400);
    await post("/questions", { ...questions, disciplineId: second.id }, 400);
    const manual = await post("/questions", questions);
    assert.deepEqual(await post("/questions", questions), manual);
    await post("/questions", { ...questions, correct: 9 }, 409);
    await post("/questions", { disciplineId: first.id, resolved: 15, correct: 12, mock: true, entryId: randomUUID() });
    assert.equal((await state()).questions.length, 2);
    assert.deepEqual(await database.client.select("SELECT resolved,correct FROM TopicSegmentProgress WHERE topicId=? AND segment=2", [topic.id]), [{ resolved: 10, correct: 8 }]);

    const { id: editalId } = await post("/editals", { name: "Prova", examDate: "2027-04-10", subjectIds: [first.id, second.id] }, 201);
    await post("/cycles", { editalId, sessionMinutes: 50 });
    const current = await cycle();
    const start = startBody(current);
    await post("/tqr/start", { ...start, blockId: start.blockId! + 1 }, 409);
    const { sessionId } = await post("/tqr/start", start);
    const firstTqr = "/tqr/" + sessionId;
    assert.equal((await post("/tqr/start", start)).sessionId, sessionId);
    assert.equal((await state()).tqr?.phase, "current_review");
    assert.equal((await state()).tqr?.topicId, topic.id);
    await post("/sessions/" + sessionId + "/finish", {}, 409);
    await post("/sessions", { code: "concurso-" + first.id }, 409);
    await post("/cycles/" + current.id + "/complete", { block: 1, lap: 1, revision: current.updatedAt }, 409);
    await post(firstTqr + "/finish", { resolved: 10, correct: 6 }, 409);
    await post(firstTqr + "/phase", { phase: "current_review" });
    await post(firstTqr + "/phase", { phase: "current_review" }, 409);
    const savedPhase = (await state()).tqr?.phaseStartedAt;

    database.client.close();
    database = await initializeDatabase(directory);
    app = studyRoutes(database.client);
    assert.equal((await state()).tqr?.phase, "theory");
    assert.equal((await state()).tqr?.phaseStartedAt, savedPhase);
    await post(firstTqr + "/phase", { phase: "theory" });
    const failed = { resolved: 10, correct: 6 };
    assert.deepEqual(await post(firstTqr + "/finish", failed), { percent: 60, passed: false });
    assert.deepEqual(await post(firstTqr + "/finish", failed), { percent: 60, passed: false });
    await post(firstTqr + "/finish", { resolved: 10, correct: 7 }, 409);
    const afterFailure = await state();
    assert.equal(afterFailure.tqr, null);
    assert.equal(afterFailure.history[0]?.id, sessionId);
    assert.equal(afterFailure.questions.filter((entry) => entry.isTqr === 1).length, 1);
    assert.equal(afterFailure.contests.cycle?.currentBlockNumber, 2);
    assert.equal((await topics(first.id))[1].topicStatus, "MANDATORY_REVIEW");

    const secondCycle = await cycle();
    const { sessionId: cancelled } = await post("/tqr/start", startBody(secondCycle));
    assert.equal((await state()).tqr?.phase, "theory");
    await post("/tqr/" + cancelled + "/cancel", {});
    const afterCancel = await state();
    assert.equal(afterCancel.active, null);
    assert.equal(afterCancel.contests.cycle?.currentBlockNumber, 2);
    assert.ok(!afterCancel.history.some((entry) => entry.id === cancelled));

    const { sessionId: withoutTopic } = await post("/tqr/start", startBody(secondCycle));
    await post("/tqr/" + withoutTopic + "/phase", { phase: "theory" });
    await post("/tqr/" + withoutTopic + "/finish", failed);
    const { sessionId: review } = await post("/tqr/start", startBody(await cycle()));
    assert.equal((await state()).tqr?.phase, "error_review");
    assert.equal((await state()).tqr?.topicId, topic.id);
    await post("/tqr/" + review + "/phase", { phase: "error_review" });
    assert.deepEqual(await post("/tqr/" + review + "/finish", { resolved: 10, correct: 7 }), { percent: 70, passed: true });
    const { sessionId: generalReview } = await post("/tqr/start", startBody(await cycle()));
    assert.equal((await state()).tqr?.phase, "error_review");
    await post("/tqr/" + generalReview + "/cancel", {});
    const live = await cycle();
    await post("/cycles/" + live.id + "/complete", { block: live.currentBlockNumber, lap: live.currentLap, revision: live.updatedAt });
    await post("/tqr/start", startBody(await cycle()));
    assert.equal((await state()).tqr?.topicId, nextTopic.id);
    assert.equal((await state()).tqr?.phase, "current_review");

    assert.deepEqual(await database.client.select("SELECT pdfsCurrent,totalResolved,totalCorrect FROM Discipline WHERE id=?", [first.id]),
      [{ pdfsCurrent: 1, totalResolved: 30, totalCorrect: 21 }]);
    assert.deepEqual(await database.client.select("SELECT topicStatus,lastAccuracyPercent,totalResolved,totalCorrect FROM DisciplineTopic WHERE id=?", [topic.id]),
      [{ topicStatus: "COMPLETED", lastAccuracyPercent: 70, totalResolved: 30, totalCorrect: 21 }]);
    assert.deepEqual(await database.client.select("SELECT COUNT(*) AS total FROM StudyCycleCompletion WHERE cycleId=?", [current.id]), [{ total: 4 }]);
  } finally {
    database.client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
