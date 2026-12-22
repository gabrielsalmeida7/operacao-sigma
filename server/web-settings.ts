import type { Hono } from "hono";
import type { InitializedDatabase } from "./database";
import type { WebSettingsState } from "../src/lib/web-study";

const MAX_BACKUP_BYTES = 100 * 1024 * 1024; // 100 MB

interface ProfileRow {
  name: string;
  dailyGoalMin: number;
}

interface SettingsRow {
  checkInEnabled: number;
  futureTargetDate: string;
}

export async function loadWebSettings(db: InitializedDatabase["client"]): Promise<WebSettingsState> {
  const [profile] = await db.select<ProfileRow[]>(
    "SELECT name, dailyGoalMin FROM UserProfile WHERE id = 1",
  );
  const [settings] = await db.select<SettingsRow[]>(
    "SELECT checkInEnabled, futureTargetDate FROM AppSettings WHERE id = 1",
  );
  return {
    name: profile?.name ?? "Operador",
    dailyGoalMin: Math.max(1, profile?.dailyGoalMin ?? 60),
    checkInEnabled: Boolean(settings?.checkInEnabled ?? 1),
    futureTargetDate: settings?.futureTargetDate ?? "",
  };
}

export function addSettingsAndBackupRoutes(app: Hono, db: InitializedDatabase["client"]) {
  app.get("/settings", async (context) => {
    return context.json(await loadWebSettings(db));
  });

  app.post("/settings", async (context) => {
    const body: unknown = await context.req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return context.json({ error: "Envie os dados de configuração." }, 400);
    }
    const input = body as Record<string, unknown>;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name || name.length > 80) {
      return context.json({ error: "Informe um nome de operador com até 80 caracteres." }, 400);
    }
    const dailyGoalMin = Number(input.dailyGoalMin);
    if (!Number.isSafeInteger(dailyGoalMin) || dailyGoalMin < 5 || dailyGoalMin > 1440) {
      return context.json({ error: "A meta diária deve ficar entre 5 e 1440 minutos." }, 400);
    }
    const checkInEnabled = Boolean(input.checkInEnabled);
    const futureTargetDate = typeof input.futureTargetDate === "string" ? input.futureTargetDate.trim() : "";
    if (futureTargetDate && !/^\d{4}-\d{2}-\d{2}$/.test(futureTargetDate)) {
      return context.json({ error: "Informe uma data alvo válida no formato AAAA-MM-DD." }, 400);
    }

    const now = new Date().toISOString();
    db.atomic((database) => {
      database
        .prepare("UPDATE UserProfile SET name = ?, dailyGoalMin = ?, updatedAt = ? WHERE id = 1")
        .run(name, dailyGoalMin, now);
      database
        .prepare("UPDATE AppSettings SET checkInEnabled = ?, futureTargetDate = ? WHERE id = 1")
        .run(checkInEnabled ? 1 : 0, futureTargetDate);
    });

    return context.json(await loadWebSettings(db));
  });

  app.get("/backup/export", () => {
    const buffer = db.backupToBuffer();
    const date = new Date().toISOString().slice(0, 10);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/x-sqlite3",
        "Content-Disposition": `attachment; filename="sigma-backup-${date}.db"`,
        "Cache-Control": "no-store",
      },
    });
  });

  app.post("/backup/import", async (context) => {
    const arrayBuffer = await context.req.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return context.json({ error: "Selecione um arquivo .db para importar." }, 400);
    }
    if (arrayBuffer.byteLength > MAX_BACKUP_BYTES) {
      return context.json({ error: "O arquivo de backup excede o limite de 100 MB." }, 413);
    }
    try {
      await db.replaceFromBuffer(Buffer.from(arrayBuffer));
      return context.json({ restored: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível importar o backup.";
      return context.json({ error: message }, 400);
    }
  });

  app.get("/mandatory-reviews", async (context) => {
    const rows = await db.select<{
      topicId: number;
      topicName: string;
      disciplineId: number;
      disciplineName: string;
      lastAccuracyPercent: number | null;
    }[]>(
      `SELECT t.id AS topicId, t.name AS topicName, d.id AS disciplineId, d.name AS disciplineName, t.lastAccuracyPercent
         FROM DisciplineTopic t
         JOIN Discipline d ON d.id = t.disciplineId
        WHERE t.topicStatus = 'MANDATORY_REVIEW' AND t.webArchived = 0
        ORDER BY t.id ASC`,
    );
    return context.json(rows);
  });

  app.post("/subjects/:id/bookmark", async (context) => {
    const id = Number(context.req.param("id"));
    if (!Number.isSafeInteger(id) || id <= 0) {
      return context.json({ error: "Matéria inválida." }, 400);
    }
    const body = (await context.req.json().catch(() => null)) as Record<string, unknown> | null;
    const note = typeof body?.bookmarkNote === "string" ? body.bookmarkNote.trim().slice(0, 300) : "";
    await db.execute("UPDATE Discipline SET bookmarkNote = ? WHERE id = ?", [note || null, id]);
    return context.json({ updated: true, bookmarkNote: note || null });
  });
}
