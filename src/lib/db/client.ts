import Database from "@tauri-apps/plugin-sql";
import { MIGRATIONS } from "./migrations";
import { seedDatabase } from "./seed-data";
import { runPostMigrations } from "./post-migrate";

let dbOpening: Promise<Database> | null = null;

export function getDb(): Promise<Database> {
  dbOpening ??= openDatabase().catch((error) => {
    dbOpening = null;
    throw error;
  });
  return dbOpening;
}

async function openDatabase(): Promise<Database> {

  const db = await Database.load("sqlite:sigma.db");
  for (const sql of MIGRATIONS) {
    try {
      await db.execute(sql);
    } catch {
      // ALTER TABLE may fail if column already exists — safe to ignore
    }
  }
  await seedDatabase(db);
  await runPostMigrations(db);
  return db;
}

export async function resetDbConnection(): Promise<void> {
  if (dbOpening) {
    await (await dbOpening).close();
    dbOpening = null;
  }
}
