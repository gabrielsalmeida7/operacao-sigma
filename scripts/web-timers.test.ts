import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";
import type { WebStudyState } from "../src/lib/web-study";

test("cronômetros web conservam pausas e o Pomodoro registra apenas foco", async (test) => {
  test.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-21T12:00:00Z") });
  const dir = await realpath(await mkdtemp(join(tmpdir(), "sigma-timers-")));
  let db = await initializeDatabase(dir);
  let app = studyRoutes(db.client);
  async function send(path: string, payload?: object, status = 200) {
    const response = await app.request(path, payload ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    } : {});
    const value = await response.json();
    assert.equal(response.status, status, path + ": " + JSON.stringify(value));
    return value;
  }
  const current = async () => await send("/") as WebStudyState;
  const tick = (seconds: number) => test.mock.timers.tick(seconds * 1000);
  async function pauseOrResume(action: "pause" | "resume") {
    const { active } = await current();
    assert.ok(active);
    await send("/sessions/" + active.id + "/timer", { action, revision: active.revision });
  }
  try {
    const free = await send("/sessions", { code: "CS101" });
    tick(12);
    await pauseOrResume("pause");
    await send("/sessions/" + free.id + "/timer", { action: "resume", revision: free.revision }, 409);
    await send("/sessions", { code: "CS101", mode: "pomodoro" }, 409);
    tick(90);
    db.client.close();
    db = await initializeDatabase(dir);
    app = studyRoutes(db.client);
    assert.ok((await current()).active?.pausedAt);
    await pauseOrResume("resume");
    tick(8);
    await pauseOrResume("pause");
    tick(600);
    assert.equal((await send("/sessions/" + free.id + "/finish", {})).durationSec, 20);
    assert.equal((await send("/sessions/" + free.id + "/finish", {})).durationSec, 20);

    const { id: subject } = (await current()).contests.subjects[0]!;
    const { id: editalId } = await send("/editals", { name: "TT", examDate: "2027-02-01", subjectIds: [subject] }, 201);
    await send("/cycles", { editalId, sessionMinutes: 50 });
    const cycle = (await current()).contests.cycle!;
    const { sessionId: tqr } = await send("/tqr/start", { cycleId: cycle.id, blockId: cycle.blocks[0]!.id, revision: cycle.updatedAt });
    tick(45);
    await pauseOrResume("pause");
    tick(70);
    await send("/tqr/" + tqr + "/phase", { phase: "theory" }, 409);
    await pauseOrResume("resume");
    await send("/tqr/" + tqr + "/phase", { phase: "theory" });
    assert.equal((await current()).tqr?.phasePauseBaseMs, 70000);
    tick(15);
    await pauseOrResume("pause");
    tick(80);
    await send("/tqr/" + tqr + "/finish", { resolved: 10, correct: 7 });
    assert.equal((await current()).history.find(({ id }) => id === tqr)?.durationSec, 60);
    assert.equal((await current()).contests.cycle?.currentLap, cycle.currentLap + 1);

    const pomo = await send("/sessions", { code: "CS101", mode: "pomodoro" });
    assert.equal(pomo.mode, "pomodoro");
    await send("/sessions/" + pomo.id + "/finish", {}, 409);
    async function phase(action: "advance" | "start" | "finish", status = 200) {
      const { active } = await current();
      assert.ok(active);
      await send("/pomodoro/" + pomo.id + "/phase", { action, revision: active.revision }, status);
    }
    tick(600);
    await pauseOrResume("pause");
    tick(400);
    await pauseOrResume("resume");
    tick(899);
    await phase("advance", 409);
    tick(601);
    await phase("advance");
    await send("/pomodoro/" + pomo.id + "/phase", { action: "advance", revision: pomo.revision }, 409);
    assert.equal((await current()).active?.pomodoroPhase, "short_break");
    assert.equal((await current()).active?.pomodoroStartedAt, null);
    for (let index = 1; index < 4; index++) {
      await phase("start");
      tick(300);
      await phase("advance");
      await phase("start");
      tick(1500);
      await phase("advance");
    }
    const active = (await current()).active;
    assert.equal(active?.completedFocuses, 4);
    assert.equal(active?.pomodoroPhase, "long_break");
    await phase("start");
    tick(300);
    await phase("finish");
    const state = await current();
    assert.equal(state.active, null);
    assert.equal(state.history.some(({ id }) => id === pomo.id), false);
    assert.deepEqual(state.history.filter(({ id }) => id > pomo.id).map(({ durationSec }) => durationSec), [1500, 1500, 1500, 1500]);
  } finally {
    db.client.close();
    if (dir.startsWith(join(await realpath(tmpdir()), "sigma-timers-"))) await rm(dir, { recursive: true, force: true });
  }
});
