// CLI entry point: wipes and regenerates the local database from scratch.
// Run with: npx tsx scripts/seed.ts (or npm run seed)
//
// The app also seeds itself automatically on first run against an empty
// database (see db.ts) — this script is for explicitly resetting to a clean
// demo state.
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { getDataDir } from "../src/lib/parkalogic/dataDir";
import { seedDatabase } from "../src/lib/parkalogic/seedData";

const DATA_DIR = getDataDir();
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, "parkalogic.db");
if (fs.existsSync(DB_PATH)) fs.unlinkSync(DB_PATH);
for (const ext of ["-wal", "-shm"]) {
  const p = DB_PATH + ext;
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
const schema = fs.readFileSync(path.join(process.cwd(), "src", "lib", "parkalogic", "schema.sql"), "utf-8");
db.exec(schema);

const result = seedDatabase(db);

console.log("Seed complete.");
console.log("Garages:", result.garages);
console.log("Transactions:", result.transactions);
console.log("Shift rows:", result.shiftRows);
