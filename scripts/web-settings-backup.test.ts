import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";

test("web settings, daily goal in reports, and sqlite backup export/import", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sigma-settings-test-"));
  const db = await initializeDatabase(dir);
  try {
    const app = studyRoutes(db.client);

    // 1. Read default settings
    const initialRes = await app.request("/settings");
    assert.equal(initialRes.status, 200);
    const initial = await initialRes.json();
    assert.equal(typeof initial.name, "string");
    assert.equal(initial.dailyGoalMin, 60);

    // 2. Update settings
    const updateRes = await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Gabriel",
        dailyGoalMin: 90,
        checkInEnabled: false,
        futureTargetDate: "2027-11-15",
      }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated.name, "Gabriel");
    assert.equal(updated.dailyGoalMin, 90);
    assert.equal(updated.checkInEnabled, false);
    assert.equal(updated.futureTargetDate, "2027-11-15");

    // 3. Report reflects updated dailyGoalMin
    const reportRes = await app.request("/reports/concurso");
    assert.equal(reportRes.status, 200);
    const report = await reportRes.json();
    assert.equal(report.dailyGoalMin, 90);
    assert.equal(report.todayGoalRemainingSec, 90 * 60);
    assert.equal(report.goalDaysMet, 0);

    // 4. Export backup (.db)
    const exportRes = await app.request("/backup/export");
    assert.equal(exportRes.status, 200);
    const backupBytes = Buffer.from(await exportRes.arrayBuffer());
    assert.equal(backupBytes.subarray(0, 16).toString("utf8"), "SQLite format 3\0");

    // 5. Mutate profile after export
    await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Outro Nome",
        dailyGoalMin: 30,
        checkInEnabled: true,
        futureTargetDate: "",
      }),
    });
    const mutated = await (await app.request("/settings")).json();
    assert.equal(mutated.name, "Outro Nome");

    // 6. Reject invalid backup payload
    const badImportRes = await app.request("/backup/import", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: Buffer.from("not-a-sqlite-file"),
    });
    assert.equal(badImportRes.status, 400);

    // 7. Import valid backup restores "Gabriel" / 90 min
    const importRes = await app.request("/backup/import", {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: backupBytes,
    });
    assert.equal(importRes.status, 200);
    const restored = await (await app.request("/settings")).json();
    assert.equal(restored.name, "Gabriel");
    assert.equal(restored.dailyGoalMin, 90);
    assert.equal(restored.futureTargetDate, "2027-11-15");
  } finally {
    db.client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
