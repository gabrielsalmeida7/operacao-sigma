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
    assert.equal((await post("/api/study/sessions", { code: "CS102" })).status, 200);
  } finally {
    database.client.close();
    await rm(directory, { recursive: true, force: true });
  }
});
