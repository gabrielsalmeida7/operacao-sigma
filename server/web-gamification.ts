import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import { levelFromXp, levelProgress } from "../src/lib/gamification/levels";
import { XP_RATES } from "../src/lib/gamification/constants";
import type {
  WebAchievementItem,
  WebGamificationSummary,
  WebMissionItem,
  WebRewardsPayload,
} from "../src/lib/web-study";

const brazilDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function todayBR(now = new Date()): string {
  return brazilDate.format(now);
}

function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function mondayOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const diff = (d.getUTCDay() + 6) % 7;
  return shiftDay(day, -diff);
}

function parsePositiveId(raw: string): number | null {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function awardWebXp(
  db: InitializedDatabase["client"],
  source: string,
  amount: number,
  disciplineId: number | null = null,
  metadata: Record<string, unknown> = {},
): void {
  const safeAmount = Math.round(amount);
  if (safeAmount <= 0) return;
  const now = new Date().toISOString();
  db.atomic((database) => {
    database
      .prepare("INSERT INTO XpEvent (source, amount, metadataJson, disciplineId, createdAt) VALUES (?, ?, ?, ?, ?)")
      .run(source, safeAmount, JSON.stringify(metadata), disciplineId, now);
    const row = database.prepare("SELECT totalXp FROM UserProfile WHERE id = 1").get() as { totalXp: number } | undefined;
    const nextXp = (row?.totalXp ?? 0) + safeAmount;
    const nextLevel = levelFromXp(nextXp);
    database
      .prepare("UPDATE UserProfile SET totalXp = ?, level = ?, updatedAt = ? WHERE id = 1")
      .run(nextXp, nextLevel, now);
  });
}

async function computeTotalsAndStreak(db: InitializedDatabase["client"], now = new Date()) {
  const today = todayBR(now);
  const [studyRow] = await db.select<{ sec: number }[]>(
    "SELECT COALESCE(SUM(MAX(0, durationSec)), 0) AS sec FROM StudySession WHERE isActive = 0",
  );
  const [qRow] = await db.select<{ resolved: number; correct: number }[]>(
    "SELECT COALESCE(SUM(resolvedCount), 0) AS resolved, COALESCE(SUM(correctCount), 0) AS correct FROM QuestionLog",
  );
  const activityDates = await db.select<{ ts: string }[]>(
    `SELECT endedAt AS ts FROM StudySession WHERE isActive = 0 AND endedAt IS NOT NULL
     UNION ALL
     SELECT createdAt AS ts FROM QuestionLog WHERE createdAt IS NOT NULL`,
  );

  const daySet = new Set<string>();
  for (const row of activityDates) {
    const parsed = new Date(row.ts);
    if (Number.isFinite(parsed.getTime())) {
      daySet.add(brazilDate.format(parsed));
    }
  }

  let currentStreak = 0;
  let cursor = daySet.has(today) ? today : shiftDay(today, -1);
  while (daySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDay(cursor, -1);
  }

  const totalStudyMin = Math.round((studyRow?.sec ?? 0) / 60);
  const totalQuestions = qRow?.resolved ?? 0;
  const totalCorrect = qRow?.correct ?? 0;

  // Baseline XP derived from real activity + bonus XpEvent ledger
  const [eventRow] = await db.select<{ total: number }[]>(
    "SELECT COALESCE(SUM(amount), 0) AS total FROM XpEvent",
  );
  const [profileRow] = await db.select<{ name: string; totalXp: number; bestStreak: number }[]>(
    "SELECT name, totalXp, bestStreak FROM UserProfile WHERE id = 1",
  );

  const derivedStudyXp = totalStudyMin * XP_RATES.MINUTE_STUDIED
    + totalQuestions * XP_RATES.QUESTION_RESOLVED
    + totalCorrect * XP_RATES.QUESTION_CORRECT;
  const totalXp = Math.max(profileRow?.totalXp ?? 0, eventRow?.total ?? 0, derivedStudyXp);
  const bestStreak = Math.max(profileRow?.bestStreak ?? 0, currentStreak);
  const level = levelFromXp(totalXp);

  await db.execute(
    `UPDATE UserProfile
        SET totalXp = ?, level = ?, currentStreak = ?, bestStreak = ?, lastStreakDate = ?,
            totalStudyMin = ?, totalQuestions = ?, totalCorrect = ?, updatedAt = ?
      WHERE id = 1`,
    [
      totalXp,
      level,
      currentStreak,
      bestStreak,
      daySet.has(today) ? today : null,
      totalStudyMin,
      totalQuestions,
      totalCorrect,
      now.toISOString(),
    ],
  );

  return {
    name: profileRow?.name ?? "Operador",
    totalXp,
    level,
    currentStreak,
    bestStreak,
    totalStudyMin,
    totalQuestions,
    totalCorrect,
  };
}

export async function loadWebAchievements(
  db: InitializedDatabase["client"],
  now = new Date(),
): Promise<WebAchievementItem[]> {
  const stats = await computeTotalsAndStreak(db, now);
  const catalog = await db.select<{
    id: number;
    code: string;
    title: string;
    category: string;
    threshold: number;
    xpReward: number;
  }[]>("SELECT id, code, title, category, threshold, xpReward FROM Achievement ORDER BY category ASC, threshold ASC");

  const unlockedRows = await db.select<{ achievementId: number; unlockedAt: string }[]>(
    "SELECT achievementId, unlockedAt FROM UserAchievement",
  );
  const unlockedMap = new Map(unlockedRows.map((u) => [u.achievementId, u.unlockedAt]));

  const items: WebAchievementItem[] = [];
  for (const ach of catalog) {
    let progress = 0;
    if (ach.category === "consistency") progress = stats.bestStreak;
    else if (ach.category === "questions") progress = stats.totalQuestions;
    else if (ach.category === "hours") progress = stats.totalStudyMin;

    let unlockedAt = unlockedMap.get(ach.id) ?? null;
    if (!unlockedAt && progress >= ach.threshold) {
      unlockedAt = now.toISOString();
      await db.execute(
        "INSERT OR IGNORE INTO UserAchievement (achievementId, unlockedAt) VALUES (?, ?)",
        [ach.id, unlockedAt],
      );
      if (ach.xpReward > 0) {
        awardWebXp(db, "ACHIEVEMENT", ach.xpReward, null, { code: ach.code });
      }
      unlockedMap.set(ach.id, unlockedAt);
    }

    items.push({
      id: ach.id,
      code: ach.code,
      title: ach.title,
      category: ach.category,
      threshold: ach.threshold,
      xpReward: ach.xpReward,
      progress: Math.min(progress, ach.threshold),
      unlocked: Boolean(unlockedAt),
      unlockedAt,
    });
  }
  return items;
}

export async function loadWebGamification(
  db: InitializedDatabase["client"],
  now = new Date(),
): Promise<WebGamificationSummary> {
  const achievements = await loadWebAchievements(db, now);
  const [profile] = await db.select<{
    name: string;
    totalXp: number;
    currentStreak: number;
    bestStreak: number;
    totalStudyMin: number;
    totalQuestions: number;
    totalCorrect: number;
  }[]>(
    "SELECT name, totalXp, currentStreak, bestStreak, totalStudyMin, totalQuestions, totalCorrect FROM UserProfile WHERE id = 1",
  );
  const [spentRow] = await db.select<{ spent: number }[]>(
    "SELECT COALESCE(SUM(xpSpent), 0) AS spent FROM RewardRedemption",
  );

  const totalXp = profile?.totalXp ?? 0;
  const spentXp = spentRow?.spent ?? 0;
  const availableXp = Math.max(0, totalXp - spentXp);
  const lp = levelProgress(totalXp);

  return {
    name: profile?.name ?? "Operador",
    totalXp,
    availableXp,
    spentXp,
    level: lp.level,
    levelCurrentXp: lp.current,
    levelRequiredXp: lp.required,
    levelPercent: Math.round(lp.percent),
    currentStreak: profile?.currentStreak ?? 0,
    bestStreak: profile?.bestStreak ?? 0,
    totalStudyMin: profile?.totalStudyMin ?? 0,
    totalQuestions: profile?.totalQuestions ?? 0,
    totalCorrect: profile?.totalCorrect ?? 0,
    unlockedAchievements: achievements.filter((a) => a.unlocked).length,
    totalAchievements: achievements.length,
  };
}

export async function loadWebMissions(
  db: InitializedDatabase["client"],
  now = new Date(),
): Promise<WebMissionItem[]> {
  const today = todayBR(now);
  const weekStart = mondayOf(today);
  const weekKey = `W-${weekStart}`;

  const [todayMinRow] = await db.select<{ sec: number }[]>(
    "SELECT COALESCE(SUM(MAX(0, durationSec)), 0) AS sec FROM StudySession WHERE isActive = 0 AND endedAt >= ?",
    [`${shiftDay(today, -1)}T00:00:00.000Z`],
  );
  // Filter accurately in Brazil timezone for today & current week
  const sessionsRecent = await db.select<{ endedAt: string; durationSec: number }[]>(
    "SELECT endedAt, durationSec FROM StudySession WHERE isActive = 0 AND endedAt >= ?",
    [`${shiftDay(weekStart, -1)}T00:00:00.000Z`],
  );
  const questionsRecent = await db.select<{ createdAt: string; resolvedCount: number }[]>(
    "SELECT createdAt, resolvedCount FROM QuestionLog WHERE createdAt >= ?",
    [`${shiftDay(weekStart, -1)}T00:00:00.000Z`],
  );
  void todayMinRow;

  let dailySec = 0;
  let weeklySec = 0;
  for (const s of sessionsRecent) {
    const d = brazilDate.format(new Date(s.endedAt));
    if (d >= weekStart && d <= today) weeklySec += Math.max(0, s.durationSec);
    if (d === today) dailySec += Math.max(0, s.durationSec);
  }
  let dailyQuestions = 0;
  let weeklyQuestions = 0;
  for (const q of questionsRecent) {
    const d = brazilDate.format(new Date(q.createdAt));
    if (d >= weekStart && d <= today) weeklyQuestions += q.resolvedCount;
    if (d === today) dailyQuestions += q.resolvedCount;
  }

  const templates = await db.select<{
    id: number;
    code: string;
    type: string;
    title: string;
    target: number;
    unit: string;
    xpReward: number;
  }[]>("SELECT id, code, type, title, target, unit, xpReward FROM MissionTemplate ORDER BY type ASC, id ASC");

  const progressRows = await db.select<{
    templateId: number;
    periodKey: string;
    rewarded: number;
  }[]>(
    "SELECT templateId, periodKey, rewarded FROM MissionProgress WHERE periodKey IN (?, ?)",
    [today, weekKey],
  );
  const rewardedMap = new Map(progressRows.map((p) => [`${p.templateId}:${p.periodKey}`, Boolean(p.rewarded)]));

  const items: WebMissionItem[] = [];
  for (const tpl of templates) {
    const isDaily = tpl.type === "DAILY";
    const periodKey = isDaily ? today : weekKey;
    const current = tpl.unit === "minutes"
      ? Math.round((isDaily ? dailySec : weeklySec) / 60)
      : (isDaily ? dailyQuestions : weeklyQuestions);
    const completed = current >= tpl.target;
    const rewarded = rewardedMap.get(`${tpl.id}:${periodKey}`) ?? false;

    await db.execute(
      `INSERT INTO MissionProgress (templateId, periodKey, current, completed, rewarded)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(templateId, periodKey) DO UPDATE SET current = excluded.current, completed = excluded.completed`,
      [tpl.id, periodKey, current, completed ? 1 : 0, rewarded ? 1 : 0],
    );

    items.push({
      id: tpl.id,
      code: tpl.code,
      type: isDaily ? "DAILY" : "WEEKLY",
      title: tpl.title,
      target: tpl.target,
      unit: tpl.unit === "questions" ? "questions" : "minutes",
      xpReward: tpl.xpReward,
      periodKey,
      current,
      completed,
      rewarded,
    });
  }
  return items;
}

export async function loadWebRewards(db: InitializedDatabase["client"]): Promise<WebRewardsPayload> {
  const summary = await loadWebGamification(db);
  const rewards = await db.select<{
    id: number;
    title: string;
    description: string | null;
    xpCost: number;
    isActive: number;
  }[]>("SELECT id, title, description, xpCost, isActive FROM Reward WHERE isActive = 1 ORDER BY xpCost ASC, id ASC");

  const redemptions = await db.select<{
    id: number;
    rewardId: number | null;
    title: string;
    xpSpent: number;
    redeemedAt: string;
  }[]>("SELECT id, rewardId, title, xpSpent, redeemedAt FROM RewardRedemption ORDER BY redeemedAt DESC LIMIT 30");

  return {
    totalXp: summary.totalXp,
    availableXp: summary.availableXp,
    spentXp: summary.spentXp,
    rewards: rewards.map((r) => ({ ...r, isActive: Boolean(r.isActive) })),
    redemptions,
  };
}

export function addGamificationRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/gamification", async (context) => context.json(await loadWebGamification(db)));

  app.get("/missions", async (context) => context.json(await loadWebMissions(db)));

  app.post("/missions/:id/claim", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Missão inválida." }, 400);
    const missions = await loadWebMissions(db);
    const mission = missions.find((m) => m.id === id);
    if (!mission) return context.json({ error: "Missão não encontrada." }, 404);
    if (!mission.completed) return context.json({ error: "Conclua a meta da missão antes de resgatar." }, 409);
    if (mission.rewarded) return context.json({ error: "Recompensa já resgatada neste período." }, 409);

    await db.execute(
      "UPDATE MissionProgress SET rewarded = 1 WHERE templateId = ? AND periodKey = ?",
      [mission.id, mission.periodKey],
    );
    awardWebXp(db, "MISSION", mission.xpReward, null, { code: mission.code, periodKey: mission.periodKey });
    return context.json(await loadWebMissions(db));
  });

  app.get("/achievements", async (context) => context.json(await loadWebAchievements(db)));

  app.get("/rewards", async (context) => context.json(await loadWebRewards(db)));

  app.post("/rewards", async (context) => {
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 100) return context.json({ error: "Informe o nome da recompensa (até 100 caracteres)." }, 400);
    const description = typeof body?.description === "string" ? body.description.trim() || null : null;
    const xpCost = Number(body?.xpCost);
    if (!Number.isSafeInteger(xpCost) || xpCost < 10 || xpCost > 100000) {
      return context.json({ error: "O custo em XP deve ficar entre 10 e 100.000." }, 400);
    }
    const now = new Date().toISOString();
    await db.execute(
      "INSERT INTO Reward (title, description, xpCost, isActive, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)",
      [title, description, xpCost, now, now],
    );
    return context.json(await loadWebRewards(db));
  });

  app.post("/rewards/:id/redeem", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Recompensa inválida." }, 400);
    const payload = await loadWebRewards(db);
    const reward = payload.rewards.find((r) => r.id === id);
    if (!reward) return context.json({ error: "Recompensa não encontrada." }, 404);
    if (payload.availableXp < reward.xpCost) {
      return context.json({ error: `XP insuficiente. Faltam ${reward.xpCost - payload.availableXp} XP.` }, 409);
    }
    await db.execute(
      "INSERT INTO RewardRedemption (rewardId, title, xpSpent, redeemedAt) VALUES (?, ?, ?, ?)",
      [reward.id, reward.title, reward.xpCost, new Date().toISOString()],
    );
    return context.json(await loadWebRewards(db));
  });

  app.post("/rewards/:id/delete", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Recompensa inválida." }, 400);
    await db.execute("UPDATE Reward SET isActive = 0, updatedAt = ? WHERE id = ?", [new Date().toISOString(), id]);
    return context.json(await loadWebRewards(db));
  });
}
