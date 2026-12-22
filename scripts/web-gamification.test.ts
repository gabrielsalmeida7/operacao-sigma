import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";

test("web gamification: xp awarding, missions, achievements, and reward redemption", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sigma-gamification-test-"));
  const db = await initializeDatabase(dir);
  try {
    const app = studyRoutes(db.client);

    // 1. Complete a habit -> awards 20 XP, complete a quest -> awards 50 XP
    const habits = await (await app.request("/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Leitura técnica", xpReward: 30 }),
    })).json();
    await app.request(`/habits/${habits[0].id}/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    const questsPayload = await (await app.request("/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Fechar revisão semanal", priority: "HIGH", xpReward: 50 }),
    })).json();
    await app.request(`/quests/${questsPayload.quests[0].id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "DONE" }),
    });

    const summary = await (await app.request("/gamification")).json();
    assert.ok(summary.totalXp >= 80, `Expected >= 80 XP, got ${summary.totalXp}`);
    assert.ok(summary.level >= 1);

    // 2. Missions endpoint returns daily & weekly templates
    const missions = await (await app.request("/missions")).json();
    assert.ok(missions.some((m: { type: string }) => m.type === "DAILY"));
    assert.ok(missions.some((m: { type: string }) => m.type === "WEEKLY"));

    // 3. Achievements endpoint returns catalog
    const achievements = await (await app.request("/achievements")).json();
    assert.ok(achievements.length >= 12);

    // 4. Redeem a 50 XP reward
    const rewardsBefore = await (await app.request("/rewards")).json();
    const cheapReward = rewardsBefore.rewards.find((r: { xpCost: number }) => r.xpCost <= summary.availableXp);
    assert.ok(cheapReward, "Expected an affordable reward");
    const redeemRes = await app.request(`/rewards/${cheapReward.id}/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(redeemRes.status, 200);
    const rewardsAfter = await redeemRes.json();
    assert.equal(rewardsAfter.spentXp, cheapReward.xpCost);
    assert.equal(rewardsAfter.redemptions.length, 1);
  } finally {
    db.client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
