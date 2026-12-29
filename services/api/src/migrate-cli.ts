// Applies pending migrations to DATABASE_URL. Usage: DATABASE_URL=... npm run migrate -w @junkiri/api
import { neonDb } from "./db";
import { migrate } from "./migrations";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}
const db = await neonDb(url);
console.log("applied:", (await migrate(db)).join(", ") || "nothing new");
await db.close();
