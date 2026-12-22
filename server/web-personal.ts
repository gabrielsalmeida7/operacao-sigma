import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import { awardWebXp } from "./web-gamification";
import type {
  WebActivityItem,
  WebFutureProjection,
  WebHabit,
  WebLifeArea,
  WebQuest,
  WebQuestsPayload,
} from "../src/lib/web-study";

const brazilDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const PROTECTED_SLUGS = new Set(["concurso", "programacao"]);
const VALID_PRIORITIES = new Set(["HIGH", "MEDIUM", "LOW"]);
const VALID_STATUSES = new Set(["NOT_STARTED", "IN_PROGRESS", "DONE"]);

function todayBR(now = new Date()): string {
  return brazilDate.format(now);
}

function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "area";
}

function parsePositiveId(raw: string): number | null {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function loadWebLifeAreas(db: InitializedDatabase["client"], now = new Date()): Promise<WebLifeArea[]> {
  const today = todayBR(now);
  const weekAgo = shiftDay(today, -6);
  const weekAgoIso = `${weekAgo}T00:00:00.000Z`;

  const areas = await db.select<{
    id: number;
    name: string;
    slug: string;
    description: string | null;
    color: string;
    icon: string;
    isActive: number;
  }[]>("SELECT id, name, slug, description, color, icon, isActive FROM LifeArea ORDER BY sortOrder ASC, id ASC");

  const discCounts = await db.select<{ lifeAreaId: number; cnt: number }[]>(
    "SELECT lifeAreaId, COUNT(*) AS cnt FROM Discipline WHERE lifeAreaId IS NOT NULL GROUP BY lifeAreaId",
  );
  const studyWeek = await db.select<{ lifeAreaId: number; sec: number }[]>(
    `SELECT COALESCE(s.lifeAreaId, d.lifeAreaId) AS lifeAreaId, SUM(MAX(0, s.durationSec)) AS sec
       FROM StudySession s
       LEFT JOIN Discipline d ON d.id = s.disciplineId
      WHERE s.isActive = 0 AND s.endedAt >= ? AND COALESCE(s.lifeAreaId, d.lifeAreaId) IS NOT NULL
      GROUP BY COALESCE(s.lifeAreaId, d.lifeAreaId)`,
    [weekAgoIso],
  );
  const habitsWeek = await db.select<{ lifeAreaId: number; cnt: number }[]>(
    `SELECT h.lifeAreaId AS lifeAreaId, COUNT(*) AS cnt
       FROM HabitLog l
       JOIN Habit h ON h.id = l.habitId
      WHERE l.date >= ? AND h.lifeAreaId IS NOT NULL
      GROUP BY h.lifeAreaId`,
    [weekAgo],
  );
  const questsWeek = await db.select<{ lifeAreaId: number; cnt: number }[]>(
    `SELECT lifeAreaId, COUNT(*) AS cnt
       FROM Quest
      WHERE status = 'DONE' AND completedAt >= ? AND lifeAreaId IS NOT NULL
      GROUP BY lifeAreaId`,
    [weekAgoIso],
  );

  const discMap = new Map(discCounts.map((r) => [r.lifeAreaId, r.cnt]));
  const studyMap = new Map(studyWeek.map((r) => [r.lifeAreaId, Math.round((r.sec ?? 0) / 60)]));
  const habitMap = new Map(habitsWeek.map((r) => [r.lifeAreaId, r.cnt]));
  const questMap = new Map(questsWeek.map((r) => [r.lifeAreaId, r.cnt]));

  return areas.map((area) => {
    const studyMinutesWeek = studyMap.get(area.id) ?? 0;
    const habitsDoneWeek = habitMap.get(area.id) ?? 0;
    const questsDoneWeek = questMap.get(area.id) ?? 0;
    const rawScore = Math.min(1, studyMinutesWeek / 300) * 0.5
      + Math.min(1, habitsDoneWeek / 7) * 0.3
      + Math.min(1, questsDoneWeek / 3) * 0.2;
    return {
      id: area.id,
      name: area.name,
      slug: area.slug,
      description: area.description,
      color: area.color || "#10b981",
      icon: area.icon || "layers",
      isActive: Boolean(area.isActive),
      isProtected: PROTECTED_SLUGS.has(area.slug),
      disciplinesCount: discMap.get(area.id) ?? 0,
      studyMinutesWeek,
      habitsDoneWeek,
      questsDoneWeek,
      score: Math.round(rawScore * 100),
    };
  });
}

export async function loadWebHabits(db: InitializedDatabase["client"], now = new Date()): Promise<WebHabit[]> {
  const today = todayBR(now);
  const last7 = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));

  const rows = await db.select<{
    id: number;
    title: string;
    description: string | null;
    lifeAreaId: number | null;
    lifeAreaName: string | null;
    lifeAreaColor: string | null;
    xpReward: number;
    isActive: number;
  }[]>(
    `SELECT h.id, h.title, h.description, h.lifeAreaId, a.name AS lifeAreaName, a.color AS lifeAreaColor, h.xpReward, h.isActive
       FROM Habit h
       LEFT JOIN LifeArea a ON a.id = h.lifeAreaId
      ORDER BY h.isActive DESC, h.id ASC`,
  );

  const logs = await db.select<{ habitId: number; date: string }[]>(
    "SELECT habitId, date FROM HabitLog ORDER BY date DESC",
  );
  const logsByHabit = new Map<number, Set<string>>();
  for (const log of logs) {
    let set = logsByHabit.get(log.habitId);
    if (!set) {
      set = new Set();
      logsByHabit.set(log.habitId, set);
    }
    set.add(log.date);
  }

  return rows.map((habit) => {
    const dates = logsByHabit.get(habit.id) ?? new Set<string>();
    let streak = 0;
    let cursor = dates.has(today) ? today : shiftDay(today, -1);
    while (dates.has(cursor)) {
      streak += 1;
      cursor = shiftDay(cursor, -1);
    }
    return {
      id: habit.id,
      title: habit.title,
      description: habit.description,
      lifeAreaId: habit.lifeAreaId,
      lifeAreaName: habit.lifeAreaName,
      lifeAreaColor: habit.lifeAreaColor,
      xpReward: habit.xpReward,
      isActive: Boolean(habit.isActive),
      completedToday: dates.has(today),
      currentStreak: streak,
      totalLogs: dates.size,
      last7Days: last7.map((date) => ({ date, done: dates.has(date) })),
    };
  });
}

export async function loadWebQuests(db: InitializedDatabase["client"], now = new Date()): Promise<WebQuestsPayload> {
  const today = todayBR(now);
  const rows = await db.select<{
    id: number;
    title: string;
    description: string | null;
    lifeAreaId: number | null;
    lifeAreaName: string | null;
    lifeAreaColor: string | null;
    projectId: number | null;
    projectTitle: string | null;
    priority: string;
    status: string;
    xpReward: number;
    dueDate: string | null;
    completedAt: string | null;
  }[]>(
    `SELECT q.id, q.title, q.description, q.lifeAreaId, a.name AS lifeAreaName, a.color AS lifeAreaColor,
            q.projectId, p.title AS projectTitle, q.priority, q.status, q.xpReward, q.dueDate, q.completedAt
       FROM Quest q
       LEFT JOIN LifeArea a ON a.id = q.lifeAreaId
       LEFT JOIN Project p ON p.id = q.projectId
      ORDER BY CASE q.status WHEN 'IN_PROGRESS' THEN 0 WHEN 'NOT_STARTED' THEN 1 ELSE 2 END,
               CASE q.priority WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END,
               q.id DESC`,
  );

  const quests: WebQuest[] = rows.map((q) => {
    const status = (VALID_STATUSES.has(q.status) ? q.status : "NOT_STARTED") as WebQuest["status"];
    const priority = (VALID_PRIORITIES.has(q.priority) ? q.priority : "MEDIUM") as WebQuest["priority"];
    const isOverdue = Boolean(q.dueDate && status !== "DONE" && q.dueDate < today);
    const isDueToday = Boolean(q.dueDate && status !== "DONE" && q.dueDate === today);
    return {
      id: q.id,
      title: q.title,
      description: q.description,
      lifeAreaId: q.lifeAreaId,
      lifeAreaName: q.lifeAreaName,
      lifeAreaColor: q.lifeAreaColor,
      projectId: q.projectId,
      projectTitle: q.projectTitle,
      priority,
      status,
      xpReward: q.xpReward,
      dueDate: q.dueDate,
      completedAt: q.completedAt,
      isOverdue,
      isDueToday,
    };
  });

  return {
    today,
    counts: {
      total: quests.length,
      overdue: quests.filter((q) => q.isOverdue).length,
      today: quests.filter((q) => q.isDueToday).length,
      inProgress: quests.filter((q) => q.status === "IN_PROGRESS").length,
      done: quests.filter((q) => q.status === "DONE").length,
    },
    quests,
  };
}

export async function loadWebActivity(db: InitializedDatabase["client"], limit = 40): Promise<WebActivityItem[]> {
  const safeLimit = Math.max(5, Math.min(100, limit));
  const sessions = await db.select<{ id: number; endedAt: string; durationSec: number; disciplineName: string | null }[]>(
    `SELECT s.id, s.endedAt, s.durationSec, d.name AS disciplineName
       FROM StudySession s
       LEFT JOIN Discipline d ON d.id = s.disciplineId
      WHERE s.isActive = 0 AND s.endedAt IS NOT NULL
      ORDER BY s.endedAt DESC LIMIT ?`,
    [safeLimit],
  );
  const questions = await db.select<{ id: number; createdAt: string; resolvedCount: number; correctCount: number; isSimulado: number; disciplineName: string | null }[]>(
    `SELECT q.id, q.createdAt, q.resolvedCount, q.correctCount, q.isSimulado, d.name AS disciplineName
       FROM QuestionLog q
       LEFT JOIN Discipline d ON d.id = q.disciplineId
      ORDER BY q.createdAt DESC LIMIT ?`,
    [safeLimit],
  );
  const habits = await db.select<{ id: number; createdAt: string; date: string; title: string }[]>(
    `SELECT l.id, l.createdAt, l.date, h.title
       FROM HabitLog l
       JOIN Habit h ON h.id = l.habitId
      ORDER BY l.createdAt DESC LIMIT ?`,
    [safeLimit],
  );
  const quests = await db.select<{ id: number; completedAt: string; title: string }[]>(
    `SELECT id, completedAt, title
       FROM Quest
      WHERE status = 'DONE' AND completedAt IS NOT NULL
      ORDER BY completedAt DESC LIMIT ?`,
    [safeLimit],
  );

  const items: WebActivityItem[] = [
    ...sessions.map((s) => ({
      id: `session-${s.id}`,
      kind: "session" as const,
      timestamp: s.endedAt,
      title: `Estudo · ${s.disciplineName ?? "Sessão geral"}`,
      detail: `${Math.max(1, Math.round(s.durationSec / 60))} min concluídos`,
    })),
    ...questions.map((q) => {
      const pct = q.resolvedCount > 0 ? Math.round((q.correctCount * 100) / q.resolvedCount) : 0;
      return {
        id: `questions-${q.id}`,
        kind: "questions" as const,
        timestamp: q.createdAt,
        title: `${q.isSimulado ? "Simulado" : "Questões"} · ${q.disciplineName ?? "Geral"}`,
        detail: `${q.correctCount}/${q.resolvedCount} acertos (${pct}%)`,
      };
    }),
    ...habits.map((h) => ({
      id: `habit-${h.id}`,
      kind: "habit" as const,
      timestamp: h.createdAt || `${h.date}T12:00:00.000Z`,
      title: `Hábito · ${h.title}`,
      detail: `Concluído em ${h.date.split("-").reverse().join("/")}`,
    })),
    ...quests.map((q) => ({
      id: `quest-${q.id}`,
      kind: "quest" as const,
      timestamp: q.completedAt,
      title: `Quest · ${q.title}`,
      detail: "Marcada como concluída",
    })),
  ];

  items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return items.slice(0, safeLimit);
}

export async function loadWebFuture(
  db: InitializedDatabase["client"],
  editalIdParam?: number | null,
  now = new Date(),
): Promise<WebFutureProjection> {
  const today = todayBR(now);
  const [profile] = await db.select<{ name: string }[]>("SELECT name FROM UserProfile WHERE id = 1");
  const [settings] = await db.select<{ futureTargetDate: string; selectedEditalId: number | null }[]>(
    "SELECT futureTargetDate, selectedEditalId FROM AppSettings WHERE id = 1",
  );
  const editals = await db.select<{ id: number; name: string; examDate: string }[]>(
    "SELECT id, name, examDate FROM TargetEdital WHERE isActive = 1 ORDER BY examDate ASC",
  );

  const selectedEditalId = editalIdParam !== undefined ? editalIdParam : (settings?.selectedEditalId ?? null);
  const chosenEdital = selectedEditalId ? editals.find((e) => e.id === selectedEditalId) ?? null : null;

  let targetLabel = "Meta das configurações";
  let targetDate = settings?.futureTargetDate || shiftDay(today, 180);
  if (chosenEdital) {
    targetLabel = chosenEdital.name;
    targetDate = chosenEdital.examDate;
  }

  const diffMs = new Date(`${targetDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffMs / 86_400_000));

  const since30 = `${shiftDay(today, -29)}T00:00:00.000Z`;
  const [totalsAll] = await db.select<{ sec: number }[]>(
    "SELECT COALESCE(SUM(MAX(0, durationSec)), 0) AS sec FROM StudySession WHERE isActive = 0",
  );
  const [totals30] = await db.select<{ sec: number }[]>(
    "SELECT COALESCE(SUM(MAX(0, durationSec)), 0) AS sec FROM StudySession WHERE isActive = 0 AND endedAt >= ?",
    [since30],
  );
  const [qAll] = await db.select<{ total: number }[]>(
    "SELECT COALESCE(SUM(resolvedCount), 0) AS total FROM QuestionLog",
  );
  const [q30] = await db.select<{ total: number }[]>(
    "SELECT COALESCE(SUM(resolvedCount), 0) AS total FROM QuestionLog WHERE createdAt >= ?",
    [since30],
  );

  const currentTotalHours = Math.round(((totalsAll?.sec ?? 0) / 3600) * 10) / 10;
  const avgMinutesPerDay = Math.round((totals30?.sec ?? 0) / 60 / 30);
  const projectedHours = Math.round(currentTotalHours + (avgMinutesPerDay * daysRemaining) / 60);

  const currentTotalQuestions = qAll?.total ?? 0;
  const avgQuestionsPerDay = Math.round((q30?.total ?? 0) / 30);
  const projectedQuestions = currentTotalQuestions + avgQuestionsPerDay * daysRemaining;

  const userName = profile?.name || "Operador";
  const motivationalText = avgMinutesPerDay > 0
    ? `Mantendo a média recente de ${avgMinutesPerDay} min/dia, você chega em ${targetLabel} com cerca de ${projectedHours.toLocaleString("pt-BR")}h acumuladas e ${projectedQuestions.toLocaleString("pt-BR")} questões resolvidas.`
    : `Registre sessões e questões para projetar automaticamente onde seu ritmo atual levará você até ${targetLabel}.`;

  return {
    userName,
    targetLabel,
    targetDate,
    daysRemaining,
    currentTotalHours,
    avgMinutesPerDay,
    projectedHours,
    currentTotalQuestions,
    avgQuestionsPerDay,
    projectedQuestions,
    selectedEditalId: chosenEdital?.id ?? null,
    editals,
    motivationalText,
  };
}

export function addPersonalRoutes(app: Hono, db: InitializedDatabase["client"]) {
  /* ── LIFE AREAS ── */
  app.get("/life-areas", async (context) => context.json(await loadWebLifeAreas(db)));

  app.post("/life-areas", async (context) => {
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 60) return context.json({ error: "Informe o nome da área (até 60 caracteres)." }, 400);
    const description = typeof body?.description === "string" ? body.description.trim() || null : null;
    const color = typeof body?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : "#10b981";
    const icon = typeof body?.icon === "string" && body.icon.trim() ? body.icon.trim().slice(0, 32) : "layers";

    const baseSlug = slugify(name);
    let slug = baseSlug;
    let suffix = 2;
    while ((await db.select<{ id: number }[]>("SELECT id FROM LifeArea WHERE slug = ?", [slug])).length > 0) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const now = new Date().toISOString();
    await db.execute(
      "INSERT INTO LifeArea (name, slug, description, color, icon, sortOrder, isActive, createdAt) VALUES (?, ?, ?, ?, ?, 50, 1, ?)",
      [name, slug, description, color, icon, now],
    );
    return context.json(await loadWebLifeAreas(db));
  });

  app.post("/life-areas/:id", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Área inválida." }, 400);
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const [existing] = await db.select<{ id: number; name: string; description: string | null; color: string; icon: string; isActive: number }[]>(
      "SELECT id, name, description, color, icon, isActive FROM LifeArea WHERE id = ?",
      [id],
    );
    if (!existing) return context.json({ error: "Área não encontrada." }, 404);

    const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 60) : existing.name;
    const description = body && "description" in body
      ? (typeof body.description === "string" ? body.description.trim() || null : null)
      : existing.description;
    const color = typeof body?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : existing.color;
    const icon = typeof body?.icon === "string" && body.icon.trim() ? body.icon.trim().slice(0, 32) : existing.icon;
    const isActive = body && "isActive" in body ? (body.isActive ? 1 : 0) : existing.isActive;

    await db.execute(
      "UPDATE LifeArea SET name = ?, description = ?, color = ?, icon = ?, isActive = ? WHERE id = ?",
      [name, description, color, icon, isActive, id],
    );
    return context.json(await loadWebLifeAreas(db));
  });

  app.post("/life-areas/:id/delete", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Área inválida." }, 400);
    const [existing] = await db.select<{ id: number; slug: string }[]>("SELECT id, slug FROM LifeArea WHERE id = ?", [id]);
    if (!existing) return context.json({ error: "Área não encontrada." }, 404);
    if (PROTECTED_SLUGS.has(existing.slug)) {
      return context.json({ error: "As áreas principais de estudo não podem ser removidas." }, 409);
    }
    db.atomic((database) => {
      database.prepare("UPDATE Discipline SET lifeAreaId = NULL WHERE lifeAreaId = ?").run(id);
      database.prepare("UPDATE Habit SET lifeAreaId = NULL WHERE lifeAreaId = ?").run(id);
      database.prepare("UPDATE Quest SET lifeAreaId = NULL WHERE lifeAreaId = ?").run(id);
      database.prepare("UPDATE Project SET lifeAreaId = NULL WHERE lifeAreaId = ?").run(id);
      database.prepare("DELETE FROM LifeArea WHERE id = ?").run(id);
    });
    return context.json(await loadWebLifeAreas(db));
  });

  /* ── HABITS ── */
  app.get("/habits", async (context) => context.json(await loadWebHabits(db)));

  app.post("/habits", async (context) => {
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 100) return context.json({ error: "Informe o nome do hábito (até 100 caracteres)." }, 400);
    const description = typeof body?.description === "string" ? body.description.trim() || null : null;
    const lifeAreaId = typeof body?.lifeAreaId === "number" && body.lifeAreaId > 0 ? body.lifeAreaId : null;
    const xpReward = typeof body?.xpReward === "number" && body.xpReward >= 0 ? Math.min(500, Math.round(body.xpReward)) : 20;

    await db.execute(
      "INSERT INTO Habit (title, description, lifeAreaId, xpReward, isActive, createdAt) VALUES (?, ?, ?, ?, 1, ?)",
      [title, description, lifeAreaId, xpReward, new Date().toISOString()],
    );
    return context.json(await loadWebHabits(db));
  });

  app.post("/habits/:id", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Hábito inválido." }, 400);
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const [existing] = await db.select<{ id: number; title: string; description: string | null; lifeAreaId: number | null; xpReward: number; isActive: number }[]>(
      "SELECT id, title, description, lifeAreaId, xpReward, isActive FROM Habit WHERE id = ?",
      [id],
    );
    if (!existing) return context.json({ error: "Hábito não encontrado." }, 404);

    const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim().slice(0, 100) : existing.title;
    const description = body && "description" in body
      ? (typeof body.description === "string" ? body.description.trim() || null : null)
      : existing.description;
    const lifeAreaId = body && "lifeAreaId" in body
      ? (typeof body.lifeAreaId === "number" && body.lifeAreaId > 0 ? body.lifeAreaId : null)
      : existing.lifeAreaId;
    const xpReward = typeof body?.xpReward === "number" && body.xpReward >= 0
      ? Math.min(500, Math.round(body.xpReward))
      : existing.xpReward;
    const isActive = body && "isActive" in body ? (body.isActive ? 1 : 0) : existing.isActive;

    await db.execute(
      "UPDATE Habit SET title = ?, description = ?, lifeAreaId = ?, xpReward = ?, isActive = ? WHERE id = ?",
      [title, description, lifeAreaId, xpReward, isActive, id],
    );
    return context.json(await loadWebHabits(db));
  });

  app.post("/habits/:id/toggle", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Hábito inválido." }, 400);
    const body = (await context.req.json().catch(() => ({}))) as Record<string, unknown>;
    const date = typeof body?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : todayBR();
    const [habit] = await db.select<{ id: number; xpReward: number }[]>("SELECT id, xpReward FROM Habit WHERE id = ?", [id]);
    if (!habit) return context.json({ error: "Hábito não encontrado." }, 404);

    let completedNow = false;
    db.atomic((database) => {
      const existing = database.prepare("SELECT id FROM HabitLog WHERE habitId = ? AND date = ?").get(id, date) as { id: number } | undefined;
      if (existing) {
        database.prepare("DELETE FROM HabitLog WHERE id = ?").run(existing.id);
      } else {
        database
          .prepare("INSERT INTO HabitLog (habitId, date, xpEarned, createdAt) VALUES (?, ?, ?, ?)")
          .run(id, date, habit.xpReward, new Date().toISOString());
        completedNow = true;
      }
    });
    if (completedNow && habit.xpReward > 0) {
      awardWebXp(db, "HABIT", habit.xpReward, null, { habitId: id, date });
    }
    return context.json(await loadWebHabits(db));
  });

  app.post("/habits/:id/delete", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Hábito inválido." }, 400);
    db.atomic((database) => {
      database.prepare("DELETE FROM HabitLog WHERE habitId = ?").run(id);
      database.prepare("DELETE FROM Habit WHERE id = ?").run(id);
    });
    return context.json(await loadWebHabits(db));
  });

  /* ── QUESTS ── */
  app.get("/quests", async (context) => context.json(await loadWebQuests(db)));

  app.post("/quests", async (context) => {
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 140) return context.json({ error: "Informe o título da quest (até 140 caracteres)." }, 400);
    const description = typeof body?.description === "string" ? body.description.trim() || null : null;
    const lifeAreaId = typeof body?.lifeAreaId === "number" && body.lifeAreaId > 0 ? body.lifeAreaId : null;
    const priority = typeof body?.priority === "string" && VALID_PRIORITIES.has(body.priority) ? body.priority : "MEDIUM";
    const dueDate = typeof body?.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null;
    const xpReward = typeof body?.xpReward === "number" && body.xpReward >= 0 ? Math.min(1000, Math.round(body.xpReward)) : 30;
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO Quest (title, description, lifeAreaId, priority, status, xpReward, dueDate, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, 'NOT_STARTED', ?, ?, ?, ?)`,
      [title, description, lifeAreaId, priority, xpReward, dueDate, now, now],
    );
    return context.json(await loadWebQuests(db));
  });

  app.post("/quests/:id", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Quest inválida." }, 400);
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const [existing] = await db.select<{
      id: number;
      title: string;
      description: string | null;
      lifeAreaId: number | null;
      priority: string;
      status: string;
      xpReward: number;
      dueDate: string | null;
      completedAt: string | null;
    }[]>(
      "SELECT id, title, description, lifeAreaId, priority, status, xpReward, dueDate, completedAt FROM Quest WHERE id = ?",
      [id],
    );
    if (!existing) return context.json({ error: "Quest não encontrada." }, 404);

    const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim().slice(0, 140) : existing.title;
    const description = body && "description" in body
      ? (typeof body.description === "string" ? body.description.trim() || null : null)
      : existing.description;
    const lifeAreaId = body && "lifeAreaId" in body
      ? (typeof body.lifeAreaId === "number" && body.lifeAreaId > 0 ? body.lifeAreaId : null)
      : existing.lifeAreaId;
    const priority = typeof body?.priority === "string" && VALID_PRIORITIES.has(body.priority) ? body.priority : existing.priority;
    const status = typeof body?.status === "string" && VALID_STATUSES.has(body.status) ? body.status : existing.status;
    const dueDate = body && "dueDate" in body
      ? (typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) ? body.dueDate : null)
      : existing.dueDate;
    const xpReward = typeof body?.xpReward === "number" && body.xpReward >= 0
      ? Math.min(1000, Math.round(body.xpReward))
      : existing.xpReward;
    const now = new Date().toISOString();
    const completedAt = status === "DONE" ? (existing.completedAt ?? now) : null;

    await db.execute(
      `UPDATE Quest
          SET title = ?, description = ?, lifeAreaId = ?, priority = ?, status = ?, xpReward = ?, dueDate = ?, completedAt = ?, updatedAt = ?
        WHERE id = ?`,
      [title, description, lifeAreaId, priority, status, xpReward, dueDate, completedAt, now, id],
    );
    if (status === "DONE" && existing.status !== "DONE" && xpReward > 0) {
      awardWebXp(db, "QUEST", xpReward, null, { questId: id });
    }
    return context.json(await loadWebQuests(db));
  });

  app.post("/quests/:id/delete", async (context) => {
    const id = parsePositiveId(context.req.param("id"));
    if (!id) return context.json({ error: "Quest inválida." }, 400);
    await db.execute("DELETE FROM Quest WHERE id = ?", [id]);
    return context.json(await loadWebQuests(db));
  });

  /* ── ACTIVITY FEED ── */
  app.get("/activity", async (context) => {
    const rawLimit = Number(context.req.query("limit") ?? 40);
    return context.json(await loadWebActivity(db, Number.isFinite(rawLimit) ? rawLimit : 40));
  });

  /* ── FUTURE SELF ── */
  app.get("/future", async (context) => {
    const raw = context.req.query("editalId");
    const editalId = raw === undefined ? undefined : raw === "" ? null : parsePositiveId(raw);
    return context.json(await loadWebFuture(db, editalId));
  });

  app.post("/future/target", async (context) => {
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const editalId = typeof body?.editalId === "number" && body.editalId > 0 ? body.editalId : null;
    await db.execute("UPDATE AppSettings SET selectedEditalId = ? WHERE id = 1", [editalId]);
    return context.json(await loadWebFuture(db, editalId));
  });
}
