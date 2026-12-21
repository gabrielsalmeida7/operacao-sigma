import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";
import { SPECIFIC_INSERTION_ORDER } from "../src/lib/study-cycles/atrfCatalog";
import type { WebContestCycle, WebStudyState } from "../src/lib/web-study";

test("gestão de tópicos e fila ponderada preservam sessões, vínculos e voltas anteriores", async () => {
  const dir = await mkdtemp(join(tmpdir(), "sigma-advanced-"));
  const database = await initializeDatabase(dir);
  const { client } = database;
  const app = studyRoutes(client);
  async function send(path: string, payload?: object, status = 200) {
    const result = await app.request(path, payload ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {});
    const value = await result.json();
    assert.equal(result.status, status, path + " " + JSON.stringify(value));
    return value;
  }
  async function cycle() {
    const data = await send("/") as WebStudyState;
    assert.ok(data.contests.cycle);
    return data.contests.cycle;
  }
  function finishBlock(current: WebContestCycle) {
    return send("/cycles/" + current.id + "/complete", {
      block: current.currentBlockNumber, lap: current.currentLap, revision: current.updatedAt,
    });
  }

  try {
    const [specific] = await client.select<{ id: number }[]>("SELECT id FROM Discipline WHERE slug=?", [SPECIFIC_INSERTION_ORDER[0]]);
    assert.ok(specific);
    const [first, second] = await client.select<{ id: number; slug: string }[]>(
      "SELECT d.id,d.slug FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' AND d.id<>? AND d.cycleState='ACTIVE' ORDER BY d.id LIMIT 2",
      [specific.id],
    );
    assert.ok(first && second);
    await client.execute("UPDATE Discipline SET cycleState='LOCKED',isInCycle=0,unlockAfterSlug=? WHERE id=?", [first.slug, specific.id]);
    const path = "/subjects/" + first.id;
    const payload = { lessonCode: "01", name: "Tópico de teste", referenceUrl: "https://example.com/aula", sortOrder: 1, totalQuestionsAvailable: 50 };
    await send(path + "/topics", { ...payload, referenceUrl: "javascript:alert(1)" }, 400);
    const { id: topicId } = await send(path + "/topics", payload, 201);
    await send(path + "/topics", { ...payload, id: topicId, name: "Teoria e questões" });
    await send("/subjects/" + second.id + "/topics", { ...payload, id: topicId }, 404);
    await send(path + "/bookmark", { lessonCode: "01", pdfName: "Aula 01", note: "Página 12", pdfsTotal: 1, pdfsCurrent: 0 });
    await send("/questions", { disciplineId: first.id, topicId, resolved: 4, correct: 3, entryId: randomUUID() });
    const archive = path + "/topics/" + topicId + "/archive";
    await send(archive, { archived: true });
    assert.deepEqual(await send("/questions/topics/" + first.id), []);
    const archived = (await send(path + "/topics"))[0];
    assert.equal(archived.webArchived, 1);
    assert.equal(archived.totalCorrect, 3);
    await send("/questions", { disciplineId: first.id, topicId, resolved: 1, correct: 1, entryId: randomUUID() }, 400);
    await send(archive, { archived: false });

    const { id: editalId } = await send("/editals", { name: "ATRF", examDate: "2027-04-17", subjectIds: [first.id, second.id, specific.id] }, 201);
    await send("/cycles", { editalId, sessionMinutes: 50 });
    const initial = await cycle();
    const weights = { [first.id]: 7, [second.id]: 2 };
    await send("/cycles/" + initial.id + "/weighted", { revision: initial.updatedAt, weeklySessions: 1, weights }, 409);
    const applied = await send("/cycles/" + initial.id + "/weighted", { revision: initial.updatedAt, weeklySessions: 4, weights });
    assert.equal(applied.scheduled, false);
    const advanced = await cycle();
    assert.notEqual(advanced.id, initial.id);
    assert.equal(advanced.blocks.length, 4);
    assert.equal(advanced.blocks.filter((block) => block.disciplineId === first.id).length, 3);
    assert.ok(advanced.blocks.every((block) => block.disciplineId !== specific.id));
    const { sessionId } = await send("/tqr/start", { cycleId: advanced.id, blockId: advanced.blocks[0]!.id, revision: advanced.updatedAt });
    await send(archive, { archived: true }, 409);
    await send("/tqr/" + sessionId + "/phase", { phase: "theory" });
    await send("/tqr/" + sessionId + "/finish", { resolved: 10, correct: 8 });
    const pending = await cycle();
    assert.equal(pending.id, advanced.id);
    assert.equal(pending.webRebuildPending, 1);
    assert.deepEqual(pending.completedBlockNumbers, [1]);

    const scheduled = await send("/cycles/" + pending.id + "/weighted", { revision: pending.updatedAt, weeklySessions: 5, weights: { [second.id]: 3 } });
    assert.equal(scheduled.scheduled, true);
    await send("/cycles/" + pending.id + "/undo", { revision: pending.updatedAt }, 409);
    const beforeUndo = await cycle();
    await send("/cycles/" + pending.id + "/undo", { revision: beforeUndo.updatedAt });
    const undone = await cycle();
    assert.equal(undone.currentBlockNumber, 1);
    assert.deepEqual(undone.completedBlockNumbers, []);
    assert.equal((await send(path + "/topics"))[0].totalCorrect, 11);

    // Mantém a posição escolhida manualmente na regeneração.
    const order = undone.blocks.map((block) => block.id);
    [order[0], order[1]] = [order[1]!, order[0]!];
    await send("/cycles/" + undone.id + "/order", { revision: undone.updatedAt, blockIds: order, sessionMinutes: 50 });
    const edited = await cycle();
    for (let index = 0; index < edited.blocks.length; index++) await finishBlock(await cycle());
    const next = await cycle();
    assert.notEqual(next.id, pending.id);
    assert.equal(next.currentLap, 2);
    assert.equal(next.webRebuildPending, 0);
    assert.equal(next.blocks.length, 5);
    assert.equal(next.blocks[0]?.disciplineId, edited.blocks[0]?.disciplineId);
    assert.equal(next.blocks[1]?.disciplineId, edited.blocks[1]?.disciplineId);
    assert.ok(next.blocks.some((block) => block.disciplineId === specific.id));
    const changed = await client.select<{ id: number; cycleState: string }[]>("SELECT id,cycleState FROM Discipline WHERE id IN (?,?)", [first.id, specific.id]);
    assert.equal(changed.find(({ id }) => id === first.id)?.cycleState, "MAINTENANCE");
    assert.equal(changed.find(({ id }) => id === specific.id)?.cycleState, "ACTIVE");
    assert.deepEqual(await client.select("SELECT COUNT(*) AS count FROM StudyCycleCompletion WHERE cycleId=?", [pending.id]), [{ count: 4 }]);
    assert.equal((await send("/") as WebStudyState).history[0]?.id, sessionId);
  } finally {
    client.close();
    await rm(dir, { recursive: true, force: true });
  }
});
