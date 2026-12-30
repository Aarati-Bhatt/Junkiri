// End-to-end check of the public information page against the real API, in
// Chrome at phone size: counts only, no personal text, and a "Not on the list?"
// report that reaches the ward office. Needs `npm run dev` and the demo seed.
// Usage: node scripts/public-flow.mjs <demo password> [baseUrl]
import puppeteer from "puppeteer-core";

const [password, base = "http://localhost:5173"] = process.argv.slice(2);
if (!password) { console.error("usage: public-flow.mjs <demo password> [baseUrl]"); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--disable-gpu"] });
const errors = [];
const step = (m) => console.log("✓", m);
const post = async (path, body, token) => (await fetch(`${base}/api${path}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  page.on("pageerror", (e) => errors.push(e.message));
  const waitText = (t) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout: 10000, polling: 250 }, t).catch(() => { throw new Error(`text not found: "${t}"`); });
  await page.goto(`${base}/?palika=namuna-demo`, { waitUntil: "networkidle0" });
  await waitText("families have received relief");

  // Counts only: nothing on the page or in its storage can name a family.
  const admin = await post("/auth/login", { email: "admin@namuna-demo.example", password });
  const log = await post("/sync", { cursor: 0, events: [] }, admin.token);
  const personal = new Set();
  for (const e of log.events) {
    const d = e.payload.details ?? (e.type === "missed.reported" ? e.payload : null);
    if (d?.head) personal.add(d.head);
    if (d?.tole) personal.add(d.tole);
    if (d?.phone) personal.add(d.phone);
    if (e.type === "token.issued") personal.add(e.payload.code);
  }
  const seen = await page.evaluate(() => document.documentElement.outerHTML + JSON.stringify({ ...localStorage }));
  const leaked = [...personal].filter((x) => x && seen.includes(x));
  if (leaked.length) throw new Error(`personal data on the public page: ${leaked.slice(0, 3).join(", ")}`);
  step(`Counts only: none of ${personal.size} names, toles, phones or codes appear on the page or in its storage`);

  // A neighbour reports a missed family.
  const who = `Public Test ${Date.now() % 100000}`;
  await page.select("form select", "3");
  const typeInto = async (label, value) => {
    const id = await page.evaluate((l) => [...document.querySelectorAll("label")].find((x) => x.innerText.trim() === l)?.htmlFor, label);
    await page.type(`[id="${id}"]`, value);
  };
  await typeInto("Name of family head", who);
  await typeInto("Tole", "Kulo Tole");
  await page.evaluate(() => [...document.querySelectorAll("button[type=submit]")][0].click());
  await waitText("Sent. The ward office will check.");
  const cleared = await page.evaluate(() => [...document.querySelectorAll("form input")].every((i) => i.value === ""));
  if (!cleared) throw new Error("form not cleared after sending");
  if (page.url().includes(encodeURIComponent(who)) || (await page.evaluate((w) => JSON.stringify({ ...localStorage }).includes(w), who))) throw new Error("report kept in the URL or storage");
  step("Report sent; the form is cleared and nothing is kept in the URL or on the device");

  // The ward 3 office sees it as a decision.
  const after = await post("/sync", { cursor: 0, events: [] }, admin.token);
  const report = after.events.find((e) => e.type === "missed.reported" && e.payload.head === who);
  if (!report || report.payload.ward !== 3) throw new Error("report did not reach the ward office");
  step("The palika office receives it for Ward 3, to decide");

  if (errors.length) throw new Error(`page errors:\n${errors.join("\n")}`);
  console.log("\nPublic flow passed.");
} catch (e) {
  console.error("\n✗ Public flow failed:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
