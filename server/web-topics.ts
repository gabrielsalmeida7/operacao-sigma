import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import type { WebManagedTopic } from "../src/lib/web-study";

export const contestDisciplineSql = "SELECT d.id,d.lifeAreaId FROM Discipline d JOIN LifeArea a ON a.id=d.lifeAreaId WHERE a.slug='concurso' AND d.id=?";
const topicFields = "id,name,lessonCode,referenceUrl,sortOrder,totalQuestionsAvailable,totalResolved,totalCorrect,topicStatus,lastAccuracyPercent,webArchived";
const text = (value: unknown, max: number): string | null => typeof value === "string" && value.trim().length <= max ? value.trim() : null;
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function validReference(value: string) {
  if (!value) return true;
  try {
    return ["https:", "http:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function addTopicManagementRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/subjects/:id/topics", async (context) => {
    const id = Number(context.req.param("id"));
    if (!(await db.select<unknown[]>(contestDisciplineSql, [id])).length) return context.json({ error: "Matéria de Concursos não encontrada." }, 404);
    const topics = await db.select<WebManagedTopic[]>(
      "SELECT " + topicFields + " FROM DisciplineTopic WHERE disciplineId=? ORDER BY webArchived,sortOrder,lessonCode,id", [id],
    );
    const segments = await db.select<(WebManagedTopic["segments"][number] & {topicId:number})[]>(
      "SELECT p.topicId,p.segment,p.resolved,p.correct FROM TopicSegmentProgress p JOIN DisciplineTopic t ON t.id=p.topicId WHERE t.disciplineId=? ORDER BY p.segment",
      [id],
    );
    return context.json(topics.map((topic) => ({ ...topic, segments: segments.filter((segment) => segment.topicId === topic.id) })));
  });

  app.post("/subjects/:id/topics", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const name = text(body?.name, 180);
    const lesson = text(body?.lessonCode, 40);
    const url = text(body?.referenceUrl ?? "", 2000);
    const topic = body?.id;
    const order = body?.sortOrder;
    const available = body?.totalQuestionsAvailable;
    if (!name || !lesson || url === null || !validReference(url) || !integer(order, 0, 9999)
      || !integer(available, 0, 100000) || (topic !== undefined && !integer(topic, 1, Number.MAX_SAFE_INTEGER))) {
      return context.json({ error: "Confira o nome, a aula, a ordem e o link HTTP ou HTTPS." }, 400);
    }
    const result = db.atomic((database) => {
      if (!database.prepare(contestDisciplineSql).get(id)) return null;
      if (topic !== undefined) {
        return database.prepare(
          "UPDATE DisciplineTopic SET name=?,lessonCode=?,referenceUrl=?,sortOrder=?,totalQuestionsAvailable=? WHERE disciplineId=? AND id=?",
        ).run(name, lesson, url || null, order, available, id, topic).changes ? topic : null;
      }
      return Number(database.prepare(
        "INSERT INTO DisciplineTopic (disciplineId,lessonCode,name,referenceUrl,sortOrder,totalQuestionsAvailable,createdAt) VALUES (?,?,?,?,?,?,?)",
      ).run(id, lesson, name, url || null, order, available, new Date().toISOString()).lastInsertRowid);
    });
    return result ? context.json({ id: result }, topic === undefined ? 201 : 200) : context.json({ error: "Matéria ou tópico não encontrado." }, 404);
  });

  app.post("/subjects/:id/topics/:topic/archive", async (context) => {
    const id = Number(context.req.param("id"));
    const topic = Number(context.req.param("topic"));
    const body = await context.req.json<{ archived?: boolean }>().catch(() => null);
    if (typeof body?.archived !== "boolean") return context.json({ error: "Estado do tópico inválido." }, 400);
    const result = db.atomic((database) => {
      if (!database.prepare(contestDisciplineSql).get(id)) return "missing";
      const active = database.prepare("SELECT 1 FROM WebTqrSession t JOIN StudySession s ON s.id=t.sessionId WHERE t.topicId=? AND s.isActive=1").get(topic);
      if (body.archived && active) return "active";
      return database.prepare("UPDATE DisciplineTopic SET webArchived=? WHERE id=? AND disciplineId=?")
        .run(Number(body.archived), topic, id).changes ? "ok" : "missing";
    });
    if (result === "active") return context.json({ error: "Finalize o TQR deste tópico antes de arquivar." }, 409);
    return result === "ok" ? context.json({ updated: true }) : context.json({ error: "Tópico não encontrado." }, 404);
  });

  app.post("/subjects/:id/bookmark", async (context) => {
    const id = Number(context.req.param("id"));
    const body = await context.req.json<Record<string, unknown>>().catch(() => null);
    const lesson = text(body?.lessonCode, 40);
    const pdf = text(body?.pdfName, 200);
    const note = text(body?.note, 2000);
    const total = body?.pdfsTotal;
    const current = body?.pdfsCurrent;
    if (lesson === null || pdf === null || note === null || !integer(total, 0, 9999) || !integer(current, 0, total)) {
      return context.json({ error: "Confira o marcador e a quantidade de PDFs concluídos." }, 400);
    }
    const updated = db.atomic((database) => {
      if (!database.prepare(contestDisciplineSql).get(id)) return false;
      database.prepare("UPDATE Discipline SET bookmarkLessonCode=?,bookmarkPdfName=?,bookmarkNote=?,pdfsTotal=?,pdfsCurrent=? WHERE id=?")
        .run(lesson || null, pdf || null, note || null, total, current, id);
      return true;
    });
    return updated ? context.json({ updated: true }) : context.json({ error: "Matéria de Concursos não encontrada." }, 404);
  });
}
