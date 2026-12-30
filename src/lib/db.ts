import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { VOICE_MIGRATIONS } from "@/modules/voices/server/migrations";

/** Each module brings its own migrations; the order never changes, new ones go at the end. */
const MIGRATIONS: string[] = [...VOICE_MIGRATIONS];

function open() {
  const file = process.env.DATABASE_FILE ?? path.join(process.cwd(), "data", "nephele.db");
  if (file !== ":memory:") mkdirSync(path.dirname(/* turbopackIgnore: true */ file), { recursive: true });
  const db = new DatabaseSync(file, { timeout: 5000 });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  migrate(db);
  return db;
}

export function migrate(db: DatabaseSync) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const { user_version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
    MIGRATIONS.slice(user_version).forEach((sql) => db.exec(sql));
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

const store = globalThis as unknown as { __nepheleDb?: DatabaseSync };

export function getDb() {
  return (store.__nepheleDb ??= open());
}
