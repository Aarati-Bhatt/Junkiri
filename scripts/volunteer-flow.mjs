// End-to-end check of Junkiri Volunteer against the real API, in Chrome at
// phone size: enrol, set a PIN, lose signal, register, get signal back, and
// confirm the record reached the server. Needs `npm run dev` and the demo seed.
// Usage: node scripts/volunteer-flow.mjs <demo password> [baseUrl] [shotDir]
// It creates a fresh test volunteer in the demo palika through the admin API.
import puppeteer from "puppeteer-core";

const [password, base = "http://localhost:5173", shots] = process.argv.slice(2);
if (!password) { console.error("usage: volunteer-flow.mjs <demo password> [baseUrl] [shotDir]"); process.exit(2); }
const post = async (path, body, token) => (await fetch(`${base}/api${path}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();
const admin = await post("/auth/login", { email: "admin@namuna-demo.example", password });
if (!admin.token) { console.error("admin sign-in failed: is the demo seeded with this password?"); process.exit(2); }
const { enrolmentCode: code } = await post("/people", { role: "volunteer", name: "Sarita", wards: [3, 4] }, admin.token);
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--disable-gpu"] });
const errors = [];
const step = (m) => console.log("✓", m);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.on("pageerror", (e) => errors.push(e.message));
  const waitText = (t, timeout = 10000) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t).catch(() => { throw new Error(`text not found: "${t}"`); });
  const click = async (t) => {
    await page.waitForFunction((x) => [...document.querySelectorAll("button")].some((b) => b.innerText.trim().startsWith(x)), { timeout: 10000 }, t).catch(() => { throw new Error(`button not found: "${t}"`); });
    await page.evaluate((x) => [...document.querySelectorAll("button")].find((b) => b.innerText.trim().startsWith(x)).click(), t);
  };
  const pin = async (digits) => { for (const d of digits) await click(d); };
  const shot = async (n) => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }); };

  await page.goto(`${base}/volunteer/`, { waitUntil: "networkidle0" });
  await waitText("Join your palika");
  await shot("v-1-enrol");
  await page.type("input", code);
  await click("Join");
  await waitText("Choose a 4-digit PIN");
  step("Enrolled with a one-time code");
  await shot("v-2-pin");
  await pin("1234");
  await waitText("Enter it again");
  await pin("1234");
  await waitText("Wards 3, 4");
  await waitText("All sent");
  step("PIN set; home shows the volunteer's wards from the server");
  await shot("v-3-home");

  await page.setOfflineMode(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await waitText("Offline");
  step("Signal lost: shows Offline");
  await click("Register");
  await click("Fill demo family");
  await shot("v-4-register");
  await click("Save");
  await waitText("Saved. It sends when there is signal.");
  await waitText("Not sent");
  step("Registered with no signal: saved on the phone, marked Not sent");
  await shot("v-5-offline-saved");

  await page.setOfflineMode(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await waitText("All sent", 15000);
  step("Signal back: sent automatically");

  const login = await post("/auth/login", { email: "kamala@namuna-demo.example", password });
  const pulled = await post("/sync", { cursor: 0, events: [] }, login.token);
  const found = pulled.events.find((e) => e.type === "family.registered" && e.payload.details.head === "Bishnu Kumari Chaudhary");
  if (!found) throw new Error("record not on the server");
  if (found.actor.role !== "volunteer" || found.actor.displayName !== "Sarita") throw new Error(`wrong actor: ${JSON.stringify(found.actor)}`);
  step("The palika office sees it on the server, recorded as Sarita (volunteer)");

  await page.reload({ waitUntil: "networkidle0" });
  await waitText("Enter your PIN");
  await pin("9999");
  await waitText("Wrong PIN");
  await pin("1234");
  await waitText("Families");
  step("After reload: wrong PIN refused, right PIN unlocks");
  await shot("v-6-home-after");

  // Production build only (the service worker is off in dev): reopen the app
  // with no network at all.
  if (process.env.OFFLINE_RELOAD) {
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitText("Enter your PIN", 15000);
    await pin("1234");
    await waitText("Bishnu Kumari Chaudhary");
    await waitText("Offline");
    step("No network at all: the app still opens, unlocks and shows the list");
    await click("Register");
    const typeInto = async (label, value) => {
      const id = await page.evaluate((l) => [...document.querySelectorAll("label")].find((x) => x.innerText.trim() === l)?.htmlFor, label);
      await page.type(`[id="${id}"]`, value);
    };
    await typeInto("Name of family head", "Test Offline Family");
    await typeInto("Tole", "Ghat Tole");
    await page.evaluate(() => [...document.querySelectorAll("label")].find((l) => l.innerText.includes("agrees")).click());
    await click("Save");
    await waitText("Saved. It sends when there is signal.");
    step("Registered a family while fully offline");
    await shot("v-7-offline-reload");
    await page.setOfflineMode(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await waitText("All sent", 15000);
    step("Back online: sent");
  }

  if (errors.length) throw new Error(`page errors:\n${errors.join("\n")}`);
  console.log("\nVolunteer flow passed.");
} catch (e) {
  console.error("\n✗ Volunteer flow failed:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
