// Removes the fictional demo palikas made by seed-demo.ts: Namuna (with its
// staff, volunteers, phones and sessions), Udaharan and Abhyas. Palikas made
// through setup are never touched.
//
//   npm run demo:remove                       # local PGlite (stop dev first)
//   DATABASE_URL=... npm run demo:remove      # Neon
import { neonDb, pgliteDb } from "./db";
import { migrate } from "./migrations";
import { removeDemo } from "./seed-demo";

const url = process.env.DATABASE_URL;
const db = url ? await neonDb(url) : await pgliteDb(process.env.PGLITE_DIR ?? new URL("../.data/junkiri", import.meta.url).pathname);
await migrate(db);
const { palikas } = await removeDemo(db);
console.log(palikas > 0 ? `Removed ${palikas} demo palikas and their demo accounts.` : "No demo palikas found. Nothing to remove.");
await db.close();
