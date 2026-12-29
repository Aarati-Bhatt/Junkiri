// Starts the API (port 8787) and the web apps (port 5173) together.
// The API uses a local PGlite database unless DATABASE_URL is set.
// Usage: npm run dev            (add -- --host to reach it from a phone on the same Wi-Fi)
import { spawn } from "node:child_process";

const extra = process.argv.slice(2);
const run = (name, cmd, args, opts = {}) => {
  const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], ...opts });
  const tag = (d) => d.toString().split("\n").filter(Boolean).forEach((l) => console.log(`[${name}] ${l}`));
  p.stdout.on("data", tag);
  p.stderr.on("data", tag);
  p.on("exit", (code) => { console.log(`[${name}] exited ${code}`); stopAll(); process.exit(code ?? 0); });
  children.push(p);
  return p;
};
const children = [];
const stopAll = () => { for (const c of children) if (!c.killed) c.kill(); };
const host = extra.includes("--host") ? ["--host", "0.0.0.0"] : [];
const api = run("api", "npx", ["tsx", "watch", "src/server.ts"], { cwd: "services/api", env: { ...process.env, ...(host.length ? { HOST: "0.0.0.0" } : {}) } });
const web = run("web", "npx", ["vite", "--port", "5173", ...host], { cwd: "apps/web" });
void api; void web;
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stopAll(); process.exit(0); });
