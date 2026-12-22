import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { initializeDatabase } from "../server/database";
import { studyRoutes } from "../server/web-study";

test("web personal endpoints: life areas, habits, quests, activity feed, and future projection", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sigma-personal-test-"));
  const db = await initializeDatabase(dir);
  try {
    const app = studyRoutes(db.client);

    // 1. Create custom LifeArea
    const createAreaRes = await app.request("/life-areas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Saúde Física", description: "Corrida e treino", color: "#34d399" }),
    });
    assert.equal(createAreaRes.status, 200);
    const areas = await createAreaRes.json();
    const customArea = areas.find((a: { name: string }) => a.name === "Saúde Física");
    assert.ok(customArea);

    // Protected study area cannot be deleted
    const concursoArea = areas.find((a: { slug: string }) => a.slug === "concurso");
    assert.ok(concursoArea);
    const delProtected = await app.request(`/life-areas/${concursoArea.id}/delete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(delProtected.status, 409);

    // 2. Create and toggle Habit
    const createHabitRes = await app.request("/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Beber 2L de água", lifeAreaId: customArea.id, xpReward: 20 }),
    });
    assert.equal(createHabitRes.status, 200);
    const habits = await createHabitRes.json();
    const habit = habits.find((h: { title: string }) => h.title === "Beber 2L de água");
    assert.ok(habit);
    assert.equal(habit.completedToday, false);

    const toggleRes = await app.request(`/habits/${habit.id}/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(toggleRes.status, 200);
    const toggledHabits = await toggleRes.json();
    const toggled = toggledHabits.find((h: { id: number }) => h.id === habit.id);
    assert.equal(toggled.completedToday, true);
    assert.equal(toggled.currentStreak, 1);

    // 3. Create and complete Quest
    const createQuestRes = await app.request("/quests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Organizar cronograma semanal", lifeAreaId: customArea.id, priority: "HIGH" }),
    });
    assert.equal(createQuestRes.status, 200);
    const questsPayload = await createQuestRes.json();
    const quest = questsPayload.quests.find((q: { title: string }) => q.title === "Organizar cronograma semanal");
    assert.ok(quest);

    const doneRes = await app.request(`/quests/${quest.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "DONE" }),
    });
    assert.equal(doneRes.status, 200);
    const donePayload = await doneRes.json();
    assert.equal(donePayload.counts.done, 1);

    // 4. Activity feed includes both the habit log and the completed quest
    const activityRes = await app.request("/activity?limit=20");
    assert.equal(activityRes.status, 200);
    const activity = await activityRes.json();
    assert.ok(activity.some((a: { kind: string }) => a.kind === "habit"));
    assert.ok(activity.some((a: { kind: string }) => a.kind === "quest"));

    // 5. Future projection returns valid structure
    const futureRes = await app.request("/future");
    assert.equal(futureRes.status, 200);
    const future = await futureRes.json();
    assert.equal(typeof future.daysRemaining, "number");
    assert.equal(typeof future.projectedHours, "number");
  } finally {
    db.client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
