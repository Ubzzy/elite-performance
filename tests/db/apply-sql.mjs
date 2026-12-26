// Applies SQL files, in the order given, to $DATABASE_URL.
// Used by scripts/test-db.sh so the harness needs no psql binary.
// Each file runs in its own transaction via the simple query protocol,
// which accepts multiple statements (including $$-quoted bodies).
import { readFile } from "node:fs/promises";
import pg from "pg";

const files = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("apply-sql: DATABASE_URL is not set");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  for (const file of files) {
    const sql = await readFile(file, "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("commit");
      console.log(`  applied ${file}`);
    } catch (err) {
      await client.query("rollback").catch(() => {});
      console.error(`apply-sql: failed in ${file}: ${err.message}`);
      if (err.position) console.error(`  at character ${err.position}`);
      process.exitCode = 1;
      break;
    }
  }
} finally {
  await client.end();
}
