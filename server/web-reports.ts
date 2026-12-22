import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import type { WebStudyArea, WebStudyDay, WebStudyTotals, WebStudyWeek, WebSubjectTotals } from "../src/lib/web-study";

const brazilDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

type Event = WebStudyTotals & { timestamp: string; disciplineId: number | null; disciplineName: string | null };

function shiftDay(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function totals(): WebStudyTotals {
  return { seconds: 0, sessions: 0, questions: 0, correct: 0, mocks: 0 };
}

function add(total: WebStudyTotals, event: Event) {
  total.seconds += event.seconds;
  total.sessions += event.sessions;
  total.questions += event.questions;
  total.correct += event.correct;
  total.mocks += event.mocks;
}

const eventsSql = `
  SELECT strftime('%Y-%m-%dT%H:%M:%fZ',s.endedAt) AS timestamp, d.id AS disciplineId, d.name AS disciplineName,
         MAX(0,s.durationSec) AS seconds, 1 AS sessions, 0 AS questions, 0 AS correct, 0 AS mocks
    FROM StudySession s
    LEFT JOIN Discipline d ON d.id=s.disciplineId
    LEFT JOIN LifeArea a ON a.id=COALESCE(s.lifeAreaId,d.lifeAreaId)
    LEFT JOIN ProgrammingCourseProgress p ON p.disciplineId=d.id
   WHERE COALESCE(a.slug, CASE WHEN p.courseCode IS NOT NULL THEN 'programacao' END)=?
     AND s.isActive=0 AND julianday(s.endedAt)>=julianday(?) AND julianday(s.endedAt)<julianday(?)
  UNION ALL
  SELECT strftime('%Y-%m-%dT%H:%M:%fZ',q.createdAt), d.id, d.name, 0, 0,
         CASE WHEN q.isSimulado=0 THEN q.resolvedCount ELSE 0 END,
         CASE WHEN q.isSimulado=0 THEN q.correctCount ELSE 0 END,
         CASE WHEN q.isSimulado=1 THEN 1 ELSE 0 END
    FROM QuestionLog q
    LEFT JOIN Discipline d ON d.id=q.disciplineId
    LEFT JOIN LifeArea a ON a.id=COALESCE(q.lifeAreaId,d.lifeAreaId)
    LEFT JOIN ProgrammingCourseProgress p ON p.disciplineId=d.id
   WHERE COALESCE(a.slug, CASE WHEN p.courseCode IS NOT NULL THEN 'programacao' END)=?
     AND julianday(q.createdAt)>=julianday(?) AND julianday(q.createdAt)<julianday(?)`;

export async function loadWebStudyWeek(db: InitializedDatabase["client"], area: WebStudyArea, requested: string | undefined, now = new Date()): Promise<WebStudyWeek | null> {
  const today = brazilDate.format(now);
  const selected = requested ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(selected) || selected < "1900-01-01" || selected > today) return null;
  const selectedDate = new Date(selected + "T00:00:00Z");
  if (!Number.isFinite(selectedDate.getTime()) || selectedDate.toISOString().slice(0, 10) !== selected) return null;

  const start = shiftDay(selected, -((selectedDate.getUTCDay() + 6) % 7));
  const sunday = shiftDay(start, 6);
  const end = sunday < today ? sunday : today;
  const previousStart = shiftDay(start, -7);
  const previousEnd = shiftDay(end, -7);
  // A margem em UTC cobre o deslocamento local. Os dias em São Paulo delimitam os totais.
  const bounds = [area, shiftDay(previousStart, -1), end < today ? shiftDay(end, 2) : now.toISOString()];
  const events = await db.select<Event[]>(eventsSql, [...bounds, ...bounds]);

  const days: WebStudyDay[] = Array.from({ length: 7 }, (_, i) => ({ date: shiftDay(start, i), ...totals() }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  const previousDaySeconds = new Map<string, number>();
  const bySubject = new Map<number | null, WebSubjectTotals>();
  const current = totals();
  const previous = totals();
  for (const event of events) {
    const date = brazilDate.format(new Date(event.timestamp));
    if (date >= previousStart && date <= previousEnd) {
      add(previous, event);
      previousDaySeconds.set(date, (previousDaySeconds.get(date) ?? 0) + event.seconds);
    } else if (date >= start && date <= end) {
      add(current, event);
      add(byDate.get(date)!, event);
      let subject = bySubject.get(event.disciplineId);
      if (!subject) {
        subject = { id: event.disciplineId, name: event.disciplineName ?? "Sem matéria", ...totals() };
        bySubject.set(event.disciplineId, subject);
      }
      add(subject, event);
    }
  }
  const [profile] = await db.select<{ dailyGoalMin: number }[]>("SELECT dailyGoalMin FROM UserProfile WHERE id = 1");
  const dailyGoalMin = Math.max(1, profile?.dailyGoalMin ?? 60);
  const goalSeconds = dailyGoalMin * 60;
  const goalDaysMet = days.filter((day) => day.date <= end && day.seconds >= goalSeconds).length;
  const previousGoalDaysMet = [...previousDaySeconds.values()].filter((sec) => sec >= goalSeconds).length;
  const todayStats = byDate.get(today);
  const todayGoalRemainingSec = Math.max(0, goalSeconds - (todayStats?.seconds ?? 0));
  const subjects = [...bySubject.values()].sort((a, b) => b.seconds - a.seconds || b.questions - a.questions || a.name.localeCompare(b.name, "pt-BR"));
  return {
    today, start, end, previousStart, previousEnd, current, previous, days, subjects,
    dailyGoalMin, goalDaysMet, previousGoalDaysMet, todayGoalRemainingSec,
  };
}

export function addStudyReportRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/reports/:area", async (context) => {
    const area = context.req.param("area");
    if (area !== "concurso" && area !== "programacao") return context.json({ error: "Área de estudo inválida." }, 400);
    const report = await loadWebStudyWeek(db, area, context.req.query("date"));
    return report ? context.json(report) : context.json({ error: "Selecione uma data válida até hoje." }, 400);
  });
}
