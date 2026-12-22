import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { DatabaseClient } from "../src/lib/db/database";
import { MIGRATIONS } from "../src/lib/db/migrations";
import { runPostMigrations } from "../src/lib/db/post-migrate";
import { seedDatabase } from "../src/lib/db/seed-data";

const SQLITE_HEADER = "SQLite format 3\0";
const REQUIRED_TABLES = ["UserProfile", "Discipline", "StudySession"];

function openSqlite(path: string, readonly = false): Database.Database {
  const db = new Database(path, readonly ? { readonly: true, fileMustExist: true } : undefined);
  if (!readonly) {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
  }
  return db;
}

function escapeSqlPath(path: string): string {
  return path.replace(/'/g, "''");
}

function validateSqliteBuffer(buffer: Buffer): void {
  if (buffer.byteLength < 100 || buffer.subarray(0, 16).toString("utf8") !== SQLITE_HEADER) {
    throw new Error("Arquivo inválido. Envie um arquivo .db SQLite válido do Sigma.");
  }
  const probePath = join(tmpdir(), `sigma-probe-${randomUUID()}.db`);
  try {
    writeFileSync(probePath, buffer);
    const probe = openSqlite(probePath, true);
    try {
      const check = probe.pragma("quick_check", { simple: true });
      if (check !== "ok") {
        throw new Error("O arquivo de backup está corrompido.");
      }
      const tables = probe
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as { name: string }[];
      const names = new Set(tables.map((t) => t.name));
      for (const required of REQUIRED_TABLES) {
        if (!names.has(required)) {
          throw new Error("O arquivo não parece ser um banco de dados do Operação Sigma.");
        }
      }
    } finally {
      probe.close();
    }
  } finally {
    rmSync(probePath, { force: true });
  }
}

class ServerDatabase implements DatabaseClient {
  constructor(
    private database: Database.Database,
    private readonly dbPath: string,
  ) {}

  async select<T>(sql: string, bindValues: unknown[] = []): Promise<T> {
    return this.database.prepare(sql).all(...bindValues) as T;
  }

  async execute(sql: string, bindValues: unknown[] = []): Promise<void> {
    this.database.prepare(sql).run(...bindValues);
  }

  atomic<T>(operation: (database: Database.Database) => T): T {
    return this.database.transaction(() => operation(this.database)).immediate();
  }

  backupToBuffer(): Buffer {
    const tempPath = join(tmpdir(), `sigma-export-${randomUUID()}.db`);
    try {
      this.database.exec(`VACUUM INTO '${escapeSqlPath(tempPath)}'`);
      return readFileSync(tempPath);
    } finally {
      rmSync(tempPath, { force: true });
    }
  }

  async replaceFromBuffer(buffer: Buffer): Promise<void> {
    validateSqliteBuffer(buffer);
    const safetyPath = `${this.dbPath}.bak`;
    const incomingPath = join(tmpdir(), `sigma-import-${randomUUID()}.db`);
    try {
      writeFileSync(incomingPath, buffer);
      rmSync(safetyPath, { force: true });
      this.database.exec(`VACUUM INTO '${escapeSqlPath(safetyPath)}'`);
      this.database.close();
      try {
        rmSync(`${this.dbPath}-wal`, { force: true });
        rmSync(`${this.dbPath}-shm`, { force: true });
        copyFileSync(incomingPath, this.dbPath);
        this.database = openSqlite(this.dbPath);
        await applyMigrationsAndSeed(this);
      } catch (error) {
        try {
          if (this.database.open) this.database.close();
        } catch {
          // ignore
        }
        rmSync(`${this.dbPath}-wal`, { force: true });
        rmSync(`${this.dbPath}-shm`, { force: true });
        if (existsSync(safetyPath)) {
          copyFileSync(safetyPath, this.dbPath);
        }
        this.database = openSqlite(this.dbPath);
        throw error;
      }
    } finally {
      rmSync(incomingPath, { force: true });
    }
  }

  close(): void {
    this.database.close();
  }
}

export interface InitializedDatabase {
  client: ServerDatabase;
  path: string;
}

function isDuplicateColumnError(error: unknown): error is Error {
  return error instanceof Error && error.message.includes("duplicate column name");
}

async function applyMigrationsAndSeed(client: ServerDatabase): Promise<void> {
  for (const sql of MIGRATIONS) {
    try {
      await client.execute(sql);
    } catch (error) {
      if (!isDuplicateColumnError(error)) {
        throw error;
      }

      console.warn(`Ignoring an existing SQLite column: ${error.message}`);
    }
  }

  await seedDatabase(client);
  await runPostMigrations(client);
}

export async function initializeDatabase(dataDirectory: string): Promise<InitializedDatabase> {
  const path = join(dataDirectory, "sigma.db");
  mkdirSync(dirname(path), { recursive: true });

  const rawDatabase = openSqlite(path);
  const client = new ServerDatabase(rawDatabase, path);
  await applyMigrationsAndSeed(client);

  return { client, path };
}
