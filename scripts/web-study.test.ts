import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { initializeDatabase } from "../server/database";
import { protectWebApp, studyRoutes } from "../server/web-study";

test("web exige autenticação, respeita pré-requisitos e mantém sessão e histórico ao reabrir o SQLite", async () => {
  const directory = await mkdtemp(join(tmpdir(), "sigma-web-"));
  let database = await initializeDatabase(directory);
  const credentials = "Basic " + Buffer.from("test-sigma:local-fixture").toString("base64");
  const createApp = (configured = true) => {
    const app = new Hono();
    protectWebApp(app, configured ? "test-sigma" : undefined, configured ? "local-fixture" : undefined);
    app.get("/api/health", (context) => context.text("ok"));
    return app.route("/api/study", studyRoutes(database.client));
  };
  let app = createApp();
  const get = () => app.request("/api/study", { headers: { Authorization: credentials } });
  const post = (path: string, body: object, origin?: string) => app.request(path, {
    method: "POST",
    headers: { Authorization: credentials, "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify(body),
  });
  try {
    assert.equal((await createApp(false).request("/api/study")).status, 503);
    assert.equal((await createApp(false).request("/api/health")).status, 200);
    assert.equal((await app.request("/api/study")).status, 401);
    const initial = await (await get()).json();
    assert.equal(initial.courses.length, 39);
    assert.equal(initial.active, null);
    assert.equal((await post("/api/study/sessions", { code: "CS102" })).status, 409);
    assert.equal((await post("/api/study/sessions", { code: "CS101" }, "https://outside.example")).status, 403);
    const [first, repeated] = await Promise.all([
      post("/api/study/sessions", { code: "CS101" }),
      post("/api/study/sessions", { code: "CS101" }),
    ]);
    assert.equal(first.status, 200);
    const started = await first.json();
    assert.equal((await repeated.json()).id, started.id);
    assert.ok(started.startedAt);
    database.client.close();
    database = await initializeDatabase(directory);
    app = createApp();
    assert.equal((await (await get()).json()).active.id, started.id);
    const finish = "/api/study/sessions/" + started.id + "/finish";
    const final = await (await post(finish, {})).json();
    assert.ok(final.endedAt);
    assert.deepEqual(await (await post(finish, {})).json(), final);
    database.client.close();
    database = await initializeDatabase(directory);
    app = createApp();
    const state = await (await get()).json();
    assert.equal(state.active, null);
    assert.deepEqual(state.history, [final]);

    const completion = { scores: { theory: 8, practice: 8, project: 8, defense: 8 }, evidence: "Teste SQLite", criteriaConfirmed: true };
    assert.equal((await app.request("/api/study/courses/CS101/complete", { method: "POST" })).status, 401);
    assert.equal((await post("/api/study/courses/CS102/complete", completion)).status, 409);
    assert.equal((await post("/api/study/courses/CS101/complete", { ...completion, criteriaConfirmed: false })).status, 400);
    assert.equal((await post("/api/study/courses/CS101/complete", { ...completion, scores: { ...completion.scores, theory: 7.99 } })).status, 400);
    assert.equal((await post("/api/study/courses/CS101/complete", completion)).status, 200);
    const afterCompletion = await (await get()).json();
    assert.equal(afterCompletion.courses.find((course: { code: string }) => course.code === "CS101").evidence, "Teste SQLite");
    assert.equal(afterCompletion.courses.find((course: { code: string }) => course.code === "CS102").status, "available");
    const programming = await post("/api/study/sessions", { code: "CS102" });
    assert.equal(programming.status, 200);
    const programmingSession = await programming.json();
    await post("/api/study/sessions/" + programmingSession.id + "/finish", {});

    const [firstSubject, secondSubject] = initial.contests.subjects;
    assert.ok(firstSubject && secondSubject);
    const original = { name: "Edital de teste", examDate: "2027-04-10", subjectIds: [secondSubject.id, firstSubject.id] };
    assert.equal((await post("/api/study/editals", { ...original, examDate: "2027-02-30" })).status, 400);
    assert.equal((await post("/api/study/editals", { ...original, subjectIds: [999999] })).status, 400);
    const created = await post("/api/study/editals", original);
    assert.equal(created.status, 201);
    const { id: editalId } = await created.json();
    assert.equal((await post("/api/study/cycles", { editalId, sessionMinutes: 50 })).status, 200);
    const { contests } = await (await get()).json();
    assert.deepEqual(contests.cycle.blocks.map((block: { disciplineId: number }) => block.disciplineId), original.subjectIds);
    const contestStart = await post("/api/study/sessions", { code: "concurso-" + secondSubject.id });
    assert.equal(contestStart.status, 200);
    const contestSession = await contestStart.json();
    assert.equal(contestSession.area, "concurso");
    assert.equal(contestSession.disciplineName, secondSubject.name);
    assert.equal((await post("/api/study/sessions", { code: "CS102" })).status, 409);
    await post("/api/study/sessions/" + contestSession.id + "/finish", {});
    const finishBlock = "/api/study/cycles/" + contests.cycle.id + "/complete";
    assert.equal((await post(finishBlock, { block: 1, lap: 1 })).status, 200);
    assert.equal((await post(finishBlock, { block: 1, lap: 1 })).status, 409);
    assert.equal((await post(finishBlock, { block: 2, lap: 1 })).status, 200);
    database.client.close();
    database = await initializeDatabase(directory);
    app = createApp();
    const restored = await (await get()).json();
    assert.equal(restored.contests.cycle.currentLap, 2);
    assert.equal(restored.contests.cycle.currentBlockNumber, 1);
    assert.ok(restored.history.some((item: { id: number; area: string }) => item.id === contestSession.id && item.area === "concurso"));

    const cycle = restored.contests.cycle;
    const orderPath = "/api/study/cycles/" + cycle.id + "/order";
    const [firstBlock, secondBlock] = cycle.blocks;
    const newOrder = { revision: cycle.updatedAt, blockIds: [secondBlock.id, firstBlock.id], sessionMinutes: 35 };
    const revisedEdital = {
      ...original, id: editalId, name: "Edital revisto", organ: "Órgão de teste", notes: "Nova data",
      examDate: "2027-04-17", subjectIds: [firstSubject.id, secondSubject.id],
    };
    await database.client.execute("UPDATE EditalDiscipline SET weight=3 WHERE editalId=? AND disciplineId=?", [editalId, secondSubject.id]);
    assert.equal((await post("/api/study/editals", { ...revisedEdital, id: editalId + 1 })).status, 404);
    assert.equal((await post("/api/study/editals", { ...revisedEdital, subjectIds: [999999] })).status, 400);
    assert.equal((await (await get()).json()).contests.editals[0].name, original.name);
    assert.equal((await post("/api/study/editals", revisedEdital)).status, 200);
    const afterEdit = (await (await get()).json()).contests;
    assert.deepEqual(afterEdit.editals, [revisedEdital]);
    assert.deepEqual(afterEdit.cycle, cycle);
    assert.deepEqual(await database.client.select("SELECT weight FROM EditalDiscipline WHERE editalId=? AND disciplineId=?", [editalId, secondSubject.id]), [{ weight: 3 }]);

    const previousCompletions = () => database.client.select(
      "SELECT c.id, b.id AS blockId, c.weekColor, c.completedAt FROM StudyCycleCompletion c "
      + "JOIN StudyCycleBlock b ON b.cycleId=c.cycleId AND b.blockNumber=c.blockNumber WHERE c.cycleId=? AND c.lap=1 ORDER BY c.id",
      [cycle.id],
    );
    const completed = await previousCompletions();
    assert.equal(completed.length, 2);
    assert.equal((await post(orderPath, { ...newOrder, blockIds: [firstBlock.id, firstBlock.id] })).status, 400);
    assert.equal((await post(orderPath, { ...newOrder, blockIds: [firstBlock.id, 999999] })).status, 409);
    assert.equal((await post(orderPath, { ...newOrder, revision: "stale" })).status, 409);

    const activeContest = await (await post("/api/study/sessions", { code: "concurso-" + secondSubject.id })).json();
    assert.deepEqual((await (await get()).json()).contests.cycle.lockedBlockIds, [firstBlock.id]);
    assert.equal((await post(orderPath, newOrder)).status, 409);
    await post("/api/study/sessions/" + activeContest.id + "/finish", {});

    assert.equal((await post(orderPath, newOrder)).status, 200);
    assert.equal((await post(orderPath, newOrder)).status, 409);
    assert.equal((await post(finishBlock, { block: 1, lap: 2, revision: cycle.updatedAt })).status, 409);
    database.client.close();
    database = await initializeDatabase(directory);
    app = createApp();
    const reordered = (await (await get()).json()).contests.cycle;
    assert.deepEqual(reordered.blocks.map((block: { id: number }) => block.id), newOrder.blockIds);
    assert.equal(reordered.blocks[0].disciplineId, firstSubject.id);
    assert.equal(reordered.currentBlockNumber, 1);
    assert.equal(reordered.currentLap, 2);
    assert.equal(reordered.sessionMinutes, 35);
    assert.deepEqual(await previousCompletions(), completed);

    assert.equal((await post(finishBlock, { block: 1, lap: 2, revision: reordered.updatedAt })).status, 200);
    const progressed = (await (await get()).json()).contests.cycle;
    assert.equal(progressed.currentBlockNumber, 2);
    assert.deepEqual(progressed.lockedBlockIds, [secondBlock.id]);
    assert.equal((await post(orderPath, { ...newOrder, revision: progressed.updatedAt, blockIds: [firstBlock.id, secondBlock.id] })).status, 409);
  } finally {
    database.client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
