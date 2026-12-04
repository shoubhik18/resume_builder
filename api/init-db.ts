import { ensureDatabase } from "./src/db/ensure-schema";

async function run() {
  console.log("Initializing schema in new database...");
  await ensureDatabase();
  console.log("All tables, columns, indexes, and constraints successfully provisioned in resume_enhance!");
  process.exit(0);
}

run().catch((err) => {
  console.error("Initialization error:", err);
  process.exit(1);
});

