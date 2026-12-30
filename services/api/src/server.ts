// Local API server. With DATABASE_URL it uses Postgres (Neon); without it,
// a PGlite database in services/api/.data so nothing needs installing.
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { neonDb, pgliteDb } from "./db";
import { migrate } from "./migrations";

const url = process.env.DATABASE_URL;
const db = url ? await neonDb(url) : await pgliteDb(process.env.PGLITE_DIR ?? new URL("../.data/junkiri", import.meta.url).pathname);
const applied = await migrate(db);
const setupCode = process.env.SETUP_CODE ?? (url ? undefined : "local-setup");
// SMS settings: SMS_PROVIDER = simulator | sparrow | none. Default: the simulator
// locally, none on a real database, so a real palika never sees fake "sent" rows.
// Demo palikas always use the simulator.
const smsConfig = () => ({
  provider: process.env.SMS_PROVIDER || (process.env.DATABASE_URL ? "none" : "simulator"), sparrowToken: process.env.SPARROW_TOKEN, sparrowFrom: process.env.SPARROW_FROM,
  inboundKey: process.env.SMS_INBOUND_KEY || undefined, lang: process.env.SMS_LANG,
  number: process.env.SMS_NUMBER || undefined,
});
const sms = smsConfig();
const app = createApp(db, { setupCode, sms, rateLimitSecret: process.env.RATE_LIMIT_SECRET || undefined });
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? "127.0.0.1" });
console.log(JSON.stringify({ level: "info", msg: "api listening", port, db: url ? "postgres" : "pglite", migrations: applied, setup: setupCode ? "open" : "closed", sms: sms.provider }));
