// Builds the whole site for Vercel as ONE project (Build Output API v3):
// the static apps from apps/web/dist, and the API as one Node function at /api.
// One origin, so phones get HTTPS for the offline app and the PIN, and the
// apps call /api without cross-site requests.
// Usage: npm run build:vercel   (Vercel runs it; it also works locally)
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const out = ".vercel/output";
execSync("npm run build", { stdio: "inherit" });

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/static`, { recursive: true });
cpSync("apps/web/dist", `${out}/static`, { recursive: true });

const fn = `${out}/functions/api.func`;
await build({
  entryPoints: ["services/api/src/vercel.ts"],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  // PGlite is for local development only; the function always uses Neon.
  external: ["@electric-sql/pglite"],
  // Some dependencies still call require(); give the ESM bundle one.
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
  legalComments: "none",
  logLevel: "warning",
});
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 30 }, null, 2));

// Everything is served from this origin: scripts, styles, fonts, photos and the
// API. Inline style attributes stay allowed (React and the scroll motion set them);
// inline scripts and other origins do not. Checked with all three Chrome flows.
const csp = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self' data:", "connect-src 'self'", "worker-src 'self'", "manifest-src 'self'", "media-src 'self' blob:",
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");
const security = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", "content-security-policy": csp };
writeFileSync(`${out}/config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: "^/(.*)$", headers: security, continue: true },
    // The service worker must update quickly; hashed assets never change.
    { src: "^/sw\\.js$", headers: { "cache-control": "no-cache" }, continue: true },
    { src: "^/assets/(.*)$", headers: { "cache-control": "public, max-age=31536000, immutable" }, continue: true },
    { src: "^/api(?:/.*)?$", headers: { "cache-control": "no-store" }, dest: "/api" },
    { src: "^/(volunteer|palika)$", status: 308, headers: { location: "/$1/" } },
    { handle: "filesystem" },
  ],
}, null, 2));
console.log(`Vercel output ready in ${out}: static apps and the /api function.`);
