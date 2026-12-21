import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import type { WebHistoryEntry, WebHistoryKind, WebHistoryMonth, WebStudyArea, WebStudyHistory } from "../src/lib/web-study";

const PAGE_SIZE = 25;
const dayInBrazil = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});
const DAY_MS = 86400000;

function dayAfter(day: string) {
  return new Date(Date.parse(day + "T00:00:00Z") + DAY_MS).toISOString().slice(0, 10);
}

function utcBoundary(day: string) {
  const midpoint = Date.parse(day + "T00:00:00Z");
  let lower = midpoint - DAY_MS;
  let upper = midpoint + DAY_MS;
  // A primeira hora local do dia pode variar nas viradas de horário de verão.
  while (upper - lower > 1) {
    const mid = Math.floor((upper + lower) / 2);
    if (dayInBrazil.format(mid) < day) lower = mid;
    else upper = mid;
  }
  return new Date(upper).toISOString();
}

function validDay(day: string | undefined, today: string) {
  if (day === undefined) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < "1900-01-01" || day > today) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

const areaSql = "COALESCE(a.slug, CASE WHEN p.courseCode IS NOT NULL THEN 'programacao' END)";
const historySql = `
  SELECT s.id, 'session' AS kind, strftime('%Y-%m-%dT%H:%M:%fZ',s.endedAt) AS timestamp, julianday(s.endedAt) AS instant,
         d.id AS disciplineId, d.name AS disciplineName, MAX(0,s.durationSec) AS durationSec, 0 AS resolvedCount, 0 AS correctCount,
         NULL AS topicName, NULL AS segment, (t.sessionId IS NOT NULL) AS isTqr
    FROM StudySession s
    LEFT JOIN Discipline d ON d.id=s.disciplineId
    LEFT JOIN LifeArea a ON a.id=COALESCE(s.lifeAreaId,d.lifeAreaId)
    LEFT JOIN ProgrammingCourseProgress p ON p.disciplineId=d.id
    LEFT JOIN WebTqrSession t ON t.sessionId=s.id
   WHERE ${areaSql}=? AND s.isActive=0 AND julianday(s.endedAt) IS NOT NULL
  UNION ALL
  SELECT q.id, CASE WHEN q.isSimulado=1 THEN 'mock' ELSE 'questions' END,
         strftime('%Y-%m-%dT%H:%M:%fZ',q.createdAt), julianday(q.createdAt), d.id, d.name, 0, q.resolvedCount, q.correctCount,
         topic.name, q.segment, (t.sessionId IS NOT NULL)
    FROM QuestionLog q
    LEFT JOIN Discipline d ON d.id=q.disciplineId
    LEFT JOIN LifeArea a ON a.id=COALESCE(q.lifeAreaId,d.lifeAreaId)
    LEFT JOIN ProgrammingCourseProgress p ON p.disciplineId=d.id
    LEFT JOIN DisciplineTopic topic ON topic.id=q.topicId
    LEFT JOIN WebTqrSession t ON t.sessionId=q.sessionId
   WHERE ${areaSql}=? AND julianday(q.createdAt) IS NOT NULL`;

type HistoryFilters = { from?: string; to?: string; subject?: string; kind?: string; page?: string; year?: string };
const kinds = new Set<WebHistoryKind>(["session", "questions", "mock"]);

export async function loadWebStudyHistory(
  db: InitializedDatabase["client"], area: WebStudyArea, filters: HistoryFilters, now = new Date(),
): Promise<WebStudyHistory | null> {
  const today = dayInBrazil.format(now);
  const currentYear = Number(today.slice(0, 4));
  const { from, to, kind, subject } = filters;
  const requestedPage = Number(filters.page ?? "1");
  const year = Number(filters.year ?? to?.slice(0, 4) ?? currentYear);
  if (!validDay(from, today) || !validDay(to, today) || (from && to && from > to)
    || (kind !== undefined && !kinds.has(kind as WebHistoryKind))
    || (subject !== undefined && subject !== "none" && (!/^[1-9]\d*$/.test(subject) || !Number.isSafeInteger(Number(subject))))
    || !Number.isSafeInteger(requestedPage) || requestedPage < 1 || !Number.isInteger(year) || year < 1900 || year > currentYear) {
    return null;
  }

  const base = "WITH events AS (" + historySql + ")";
  const constraints: string[] = [];
  const parameters: (number | string)[] = [area, area];
  if (from) { constraints.push("instant >= julianday(?)"); parameters.push(utcBoundary(from)); }
  if (to) { constraints.push("instant < julianday(?)"); parameters.push(utcBoundary(dayAfter(to))); }
  if (kind) { constraints.push("kind = ?"); parameters.push(kind); }
  if (subject === "none") constraints.push("disciplineId IS NULL");
  else if (subject) { constraints.push("disciplineId = ?"); parameters.push(Number(subject)); }

  const filtered = base + ", filtered AS (SELECT * FROM events" + (constraints.length ? " WHERE " + constraints.join(" AND ") : "") + ")";
  const months: { month: string; start: string; end: string }[] = [];
  for (let index = 0; index < 12; index++) {
    const start = new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, index + 1, 1)).toISOString().slice(0, 10);
    if (start <= (to ?? today) && (!from || from < end)) {
      months.push({ month: start.slice(0, 7), start: utcBoundary(start), end: utcBoundary(end) });
    }
  }
  const counts = db.select<{ total: number }[]>(filtered + " SELECT COUNT(*) AS total FROM filtered", parameters);
  const subjectOptions = db.select<{ id: number | null; name: string | null; first: string }[]>(
    base + " SELECT disciplineId AS id,disciplineName AS name,MIN(timestamp) AS first FROM events GROUP BY disciplineId ORDER BY name COLLATE NOCASE", [area, area],
  );
  const chart = months.length
    ? db.select<WebHistoryMonth[]>(
      filtered + ", months(month,start,end) AS (VALUES " + months.map(() => "(?,?,?)").join(",") + ") "
      + "SELECT m.month,COALESCE(SUM(f.durationSec),0) AS seconds,COALESCE(SUM(f.kind='session'),0) AS sessions,"
      + "SUM(CASE WHEN f.kind='questions' THEN f.resolvedCount ELSE 0 END) AS questions,"
      + "SUM(CASE WHEN f.kind='questions' THEN f.correctCount ELSE 0 END) AS correct,COALESCE(SUM(f.kind='mock'),0) AS mocks "
      + "FROM months m LEFT JOIN filtered f ON f.instant>=julianday(m.start) AND f.instant<julianday(m.end) GROUP BY m.month ORDER BY m.month",
      [...parameters, ...months.flatMap(({ month, start, end }) => [month, start, end])],
    )
    : Promise.resolve([]);
  const [[count], options, monthTotals] = await Promise.all([counts, subjectOptions, chart]);
  const total = count?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const records = total ? await db.select<WebHistoryEntry[]>(
    filtered + " SELECT id,kind,timestamp,disciplineName,durationSec,resolvedCount,correctCount,topicName,segment,isTqr "
    + "FROM filtered ORDER BY instant DESC,kind ASC,id DESC LIMIT ? OFFSET ?", [...parameters, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  ) : [];

  return {
    records, subjects: options.map(({ id, name }) => ({ id, name })), months: monthTotals,
    page, pageSize: PAGE_SIZE, total, totalPages, year,
    firstYear: Math.min(currentYear, ...options.map(({ first }) => Math.max(1900, Number(dayInBrazil.format(new Date(first)).slice(0, 4))))),
    today,
  };
}

export function addHistoryRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/history/:area", async (context) => {
    const area = context.req.param("area");
    if (area !== "concurso" && area !== "programacao") return context.json({ error: "Área de estudo inválida." }, 400);
    const history = await loadWebStudyHistory(db, area, context.req.query());
    return history ? context.json(history) : context.json({ error: "Confira o período e os filtros do histórico." }, 400);
  });
}
