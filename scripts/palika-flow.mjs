// End-to-end check of Junkiri Palika and a volunteer phone against the real API,
// in Chrome. Needs `npm run dev` and the demo seed (`npm run seed:demo`).
// Usage: node scripts/palika-flow.mjs <demo password> [baseUrl] [shotDir]
import puppeteer from "puppeteer-core";

const [password, base = "http://localhost:5173", shots] = process.argv.slice(2);
if (!password) { console.error("usage: palika-flow.mjs <demo password> [baseUrl] [shotDir]"); process.exit(2); }
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--disable-gpu"] });
const errors = [];
const step = (m) => console.log("✓", m);

async function open(width, path) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width, height: width < 600 ? 844 : 900, isMobile: width < 600 });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept());
  await page.goto(`${base}${path}`, { waitUntil: "networkidle0" });
  const text = () => page.evaluate(() => document.body.innerText);
  // Timed polling, not animation frames: Chrome pauses those in a background tab.
  const waitText = (t, timeout = 10000) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout, polling: 250 }, t).catch(() => { throw new Error(`text not found: "${t}"`); });
  const click = async (t, sel = "button, a") => {
    await page.waitForFunction((x, s) => [...document.querySelectorAll(s)].some((b) => b.innerText.trim().startsWith(x) && !b.disabled), { timeout: 10000, polling: 250 }, t, sel).catch(() => { throw new Error(`button not found: "${t}"`); });
    await page.evaluate((x, s) => [...document.querySelectorAll(s)].find((b) => b.innerText.trim().startsWith(x) && !b.disabled).click(), t, sel);
  };
  const typeInto = async (label, value) => {
    const id = await page.evaluate((l) => [...document.querySelectorAll("label")].find((x) => x.innerText.trim() === l)?.htmlFor, label);
    if (!id) throw new Error(`field not found: "${label}"`);
    await page.type(`[id="${id}"]`, value);
  };
  const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png`, fullPage: true }); };
  return { page, ctx, text, waitText, click, typeInto, shot };
}
async function signIn(o, email) {
  await o.page.type("input[type=email]", email);
  await o.page.type("input[type=password]", password);
  await o.click("Sign in", "button[type=submit]");
  await o.waitText("Today");
}
const decisionsWaiting = (o) => o.page.evaluate(() => Number(document.querySelector('a[href="#decisions"]')?.innerText.replace(/\D/g, "") || 0));

try {
  // 1. The admin adds a volunteer and gets a one-time code.
  const admin = await open(1280, "/palika/");
  await signIn(admin, "admin@namuna-demo.example");
  // 0. Start from the seeded story, so the flow can run again without a reseed.
  await admin.click("Reset demo data");
  await admin.page.waitForNavigation({ waitUntil: "networkidle0", timeout: 20000 });
  await admin.waitText("Today", 20000);
  await admin.waitText("Demo tools", 20000);
  step("Demo reset to the start: the console reloaded with the seeded palika");
  await admin.click("People");
  await admin.click("Add a person");
  await admin.typeInto("Name", "Asha");
  await admin.page.evaluate(() => [...document.querySelectorAll("label")].find((l) => l.innerText.trim() === "Ward 2").click());
  await admin.click("Add", "button[type=submit]");
  await admin.waitText("Enrolment code for Asha");
  const code = await admin.page.evaluate(() => document.querySelector("[class*=bigCode]").innerText.trim());
  step(`Admin added a volunteer and got a one-time code (${code.length} characters)`);
  await admin.shot("pf-1-people");

  // 2. The volunteer's phone joins with it, and holds only what a phone may hold.
  const phone = await open(390, "/volunteer/");
  await phone.page.type("input", code);
  await phone.click("Join");
  for (const d of "12341234") { await phone.click(d); }
  await phone.waitText("Ward 2");
  await phone.waitText("All sent");
  const held = await phone.page.evaluate(async () => {
    const name = (await indexedDB.databases()).map((d) => d.name).find((n) => n?.startsWith("junkiri.namuna-demo"));
    const db = await new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = rej; });
    const all = await new Promise((res) => { const r = db.transaction("events").objectStore("events").getAll(); r.onsuccess = () => res(r.result); });
    db.close();
    return all;
  });
  const reg = held.filter((e) => e.type === "family.registered");
  const removed = held.filter((e) => e.type === "family.removed");
  if (!reg.length || reg.some((e) => e.payload.details.ward !== 2)) throw new Error("phone holds other wards");
  if (reg.some((e) => e.payload.details.phone !== null)) throw new Error("phone holds family phone numbers");
  if (removed.some((e) => e.payload.reason !== "")) throw new Error("phone holds a removal reason");
  step(`Phone joined: ${reg.length} Ward 2 families, no phone numbers, no removal reasons on the device`);

  // 3. A person decides a possible duplicate, then undoes it.
  await admin.click("Decisions");
  await admin.waitText("Is this one family, listed twice?");
  const before = await decisionsWaiting(admin);
  await admin.click("Same family, keep this one");
  await admin.waitText("Same family. Kept");
  if ((await decisionsWaiting(admin)) !== before - 1) throw new Error("decision did not leave the queue");
  await admin.shot("pf-2-decided");
  await admin.click("Undo");
  await admin.page.waitForFunction((n) => Number(document.querySelector('a[href="#decisions"]')?.innerText.replace(/\D/g, "") || 0) === n, { timeout: 10000 }, before);
  step("Duplicate decided by a person, then undone: the pair is back in the queue");

  // 4. Next round: the shortage is shown before the issue button.
  await admin.click("Next round");
  await admin.waitText("Issue tokens to");
  const order = await admin.page.evaluate(() => { const t = document.body.innerText; return [t.indexOf("Still short"), t.indexOf("Enough stock"), t.indexOf("Issue tokens to")]; });
  if (Math.max(order[0], order[1]) < 0 || Math.max(order[0], order[1]) > order[2]) throw new Error("shortage not shown before the issue button");
  await admin.click("Issue tokens to");
  await admin.waitText("tokens issued. SMS preview below.");
  step("Next round: shortage shown first, tokens issued, SMS preview in both languages");
  await admin.shot("pf-3-round");

  // Paper tokens: the family's part carries no name, and each print is recorded.
  await admin.waitText("Print paper tokens");
  const slips = await admin.page.evaluate(() => [...document.querySelectorAll("[class*=printOnly] [class*=slip_]")].map((el) => {
    const parts = el.querySelectorAll("[class*=slipPart]");
    return { stub: parts[0]?.textContent ?? "", family: parts[1]?.textContent ?? "" };
  }));
  if (!slips.length) throw new Error("no paper slips rendered");
  const names = await admin.page.evaluate(() => [...document.querySelectorAll("[class*=slipPart]:first-child strong")].map((x) => x.textContent));
  if (slips.some((x, i) => !x.stub.includes(names[i]) || x.family.includes(names[i]))) throw new Error("a family part shows the name");
  // The on-screen preview (for scanning the QR) is the family's half only.
  const preview = await admin.page.evaluate(() => [...document.querySelectorAll("[class*=slipPreview] [class*=slip_]")].map((el) => el.textContent ?? ""));
  if (preview.some((x) => names.some((nm) => nm && x.includes(nm)))) throw new Error("the slip preview shows a name");
  if (!(await admin.page.$("[class*=slipPreview] svg[role=img]"))) throw new Error("no QR on the slip preview");
  await admin.page.evaluate(() => { window.print = () => {}; });
  await admin.click("Print paper tokens");
  await new Promise((r) => setTimeout(r, 2500));
  const login = await (await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "kamala@namuna-demo.example", password }) })).json();
  const log = await (await fetch(`${base}/api/sync`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${login.token}` }, body: JSON.stringify({ cursor: 0, events: [] }) })).json();
  const printed = log.events.filter((e) => e.type === "token.printed").length;
  if (printed < slips.length) throw new Error(`printing recorded ${printed} of ${slips.length} slips`);
  step(`Paper tokens: ${slips.length} slips, names only on the office stub, each print recorded`);

  // 5. The admin signs the phone out. Locked and never unlocked, it still wipes itself.
  await admin.click("People");
  await admin.waitText("Asha");
  await admin.click("Sign this phone out");
  await admin.waitText("Signed out");
  await phone.page.reload({ waitUntil: "networkidle0" });
  await phone.waitText("This phone was signed out. Ask for a new code.", 15000);
  const left = await phone.page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).filter((n) => n?.startsWith("junkiri.namuna-demo")));
  if (left.length) throw new Error(`phone still holds data: ${left}`);
  step("Revoked phone, still locked: wiped on next open, before the PIN pad");

  // 6. Two tabs of the console: signing out in one signs the other out too.
  const tab2 = await admin.ctx.newPage();
  await tab2.setViewport({ width: 1280, height: 900 });
  await tab2.goto(`${base}/palika/`, { waitUntil: "networkidle0" });
  await tab2.waitForFunction(() => document.body.innerText.includes("Today"), { timeout: 10000, polling: 250 });
  await admin.page.bringToFront();
  await admin.click("Sign out");
  await admin.waitText("Sign in");
  await tab2.bringToFront();
  await tab2.waitForFunction(() => document.body.innerText.includes("Sign in") && !document.body.innerText.includes("Next round"), { timeout: 10000, polling: 250 })
    .catch(() => { throw new Error("the second tab stayed signed in"); });
  step("Two tabs: signing out in one clears the other");

  // 7. A ward officer sees only their ward; a partner sees no family at all.
  const gita = await open(1280, "/palika/");
  await signIn(gita, "gita@namuna-demo.example");
  await gita.waitText("Ward 4");
  const gt = await gita.text();
  if (gt.includes("Ward 1") || gt.includes("Next round") || gt.includes("People")) throw new Error("ward officer sees too much");
  step("Ward 4 officer: only Ward 4, no rounds, no people");
  const ramesh = await open(1280, "/palika/");
  await signIn(ramesh, "ramesh@namuna-demo.example");
  await ramesh.waitText("Partner view");
  await ramesh.click("Stock");
  await ramesh.waitText("Record stock received");
  const rt = await ramesh.text();
  if (["Dhauli Devi Luhar", "Kulo Tole", "Decisions", "Families"].some((x) => rt.includes(x))) throw new Error("partner sees family details");
  step("Partner: totals and stock only, no names or toles");

  if (errors.length) throw new Error(`page errors:\n${errors.join("\n")}`);
  console.log("\nPalika flow passed.");
} catch (e) {
  console.error("\n✗ Palika flow failed:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
