// Vercel entry: the same Hono app as server.ts, as one Node function at /api,
// always on Postgres (Neon). Bundled by scripts/build-vercel.mjs.
import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app";
import { neonDb } from "./db";
import { migrate } from "./migrations";

type Listener = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;

// SMS settings: SMS_PROVIDER = simulator | sparrow | none. Default: the simulator
// locally, none on a real database, so a real palika never sees fake "sent" rows.
// Demo palikas always use the simulator.
const smsConfig = () => ({
  provider: process.env.SMS_PROVIDER || (process.env.DATABASE_URL ? "none" : "simulator"), sparrowToken: process.env.SPARROW_TOKEN, sparrowFrom: process.env.SPARROW_FROM,
  inboundKey: process.env.SMS_INBOUND_KEY || undefined, lang: process.env.SMS_LANG,
  number: process.env.SMS_NUMBER || undefined,
});

let ready: Promise<Listener> | null = null;

// Connect and migrate once per warm instance, not per request.
function start(): Promise<Listener> {
  const url = process.env.DATABASE_URL;
  if (!url) return Promise.reject(new Error("DATABASE_URL is not set"));
  return (async () => {
    const db = await neonDb(url);
    await migrate(db);
    // Without SETUP_CODE, setup stays closed: nobody can create a palika.
    const app = createApp(db, { setupCode: process.env.SETUP_CODE || undefined, sms: smsConfig(), rateLimitSecret: process.env.RATE_LIMIT_SECRET || undefined });
    return getRequestListener(app.fetch);
  })();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  ready ??= start();
  try {
    const listener = await ready;
    await listener(req, res);
  } catch (e) {
    ready = null; // try again on the next request
    console.error(JSON.stringify({ level: "error", msg: "api start failed", error: e instanceof Error ? e.message : "unknown" }));
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "The server is starting. Try again in a moment." }));
  }
}
