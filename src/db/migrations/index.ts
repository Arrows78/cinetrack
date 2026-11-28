import type Database from "@tauri-apps/plugin-sql";
import { migrations } from "./canonical";

export type { Migration } from "./types";
export { migrations } from "./canonical";

// Order matters: each migration runs against the schema left by the ones
// before it, in this exact sequence.
//
// IMPORTANT — version numbering: the canonical Rust migration with version 1
// is a squash of 8 earlier incremental migrations (see git commit
// "refactor(db): squash migrations into a single clean schema") —
// `runMigrations` skips any migration whose version is <= the database's
// current `PRAGMA user_version` (see below), so a database created by that
// old 8-step sequence already sits at user_version 8. That's why the next
// migration after 001 is 009: versions 2–8 must never be reused, and a new
// migration always takes the number after the current highest — reusing an
// already-passed version number would make it silently skip on any
// pre-squash install. The version/name/statement list itself comes directly
// from the production Rust source via canonical.ts; there is no parallel TS
// copy.

export async function runMigrations(db: Database): Promise<void> {
  const rows = await db.select<Array<{ user_version: number }>>("PRAGMA user_version");
  let currentVersion = Number(rows[0]?.user_version ?? 0);

  for (const migration of migrations) {
    if (migration.version <= currentVersion) continue;

    await db.execute("BEGIN IMMEDIATE");
    try {
      for (const statement of migration.statements) {
        try {
          await db.execute(statement);
        } catch (error) {
          const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
          const duplicateAddColumn = statement.startsWith("ALTER TABLE") && message.includes("duplicate column");
          if (!duplicateAddColumn) throw error;
        }
      }
      await db.execute(`PRAGMA user_version = ${migration.version}`);
      await db.execute("COMMIT");
      currentVersion = migration.version;
    } catch (error) {
      await db.execute("ROLLBACK");
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Migration ${migration.version} (${migration.name}) failed: ${message}`, { cause: error });
    }
  }
}
