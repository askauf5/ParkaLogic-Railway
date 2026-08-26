import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { getDataDir } from "./dataDir";
import { seedDatabase } from "./seedData";

const DB_PATH = path.join(getDataDir(), "parkalogic.db");

declare global {
  // eslint-disable-next-line no-var
  var __parkalogicDb: Database.Database | undefined;
}

function createConnection(): Database.Database {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  const schema = fs.readFileSync(
    path.join(process.cwd(), "src", "lib", "parkalogic", "schema.sql"),
    "utf-8"
  );
  db.exec(schema);

  // First run against a fresh/empty database (e.g. a new persistent volume on
  // a host like Railway): populate it automatically so there's no separate
  // manual seeding step after deploy.
  const { c } = db.prepare("SELECT COUNT(*) as c FROM garages").get() as { c: number };
  if (c === 0) {
    console.log("[parkalogic] Empty database detected — seeding demo data...");
    const result = seedDatabase(db);
    console.log(`[parkalogic] Seeded ${result.garages} garages, ${result.transactions} transactions.`);
  }

  return db;
}

export function getDb(): Database.Database {
  if (!global.__parkalogicDb) {
    global.__parkalogicDb = createConnection();
  }
  return global.__parkalogicDb;
}

export function isSeeded(): boolean {
  const db = getDb();
  const row = db.prepare("SELECT COUNT(*) as c FROM garages").get() as { c: number };
  return row.c > 0;
}
