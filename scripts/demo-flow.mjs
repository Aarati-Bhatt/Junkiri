// End-to-end check of the live demo story in a real Chrome:
// two offline phones register one family, sync, the office settles it,
// then one token is used on both phones and the office sees the conflict.
// Usage: node scripts/demo-flow.mjs [baseUrl] [screenshotDir]
import puppeteer from "puppeteer-core";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const shots = process.argv[3];
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--disable-gpu"] });
const errors = [];
const open = async (path, width) => {
  const p = await browser.newPage();
  await p.setViewport({ width, height: 900 });
  p.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404")) errors.push(`${path}: ${m.text()}`); });
  await p.goto(base + path, { waitUntil: "networkidle0" });
  return p;
};
const waitText = async (p, text, timeout = 8000) => { await p.bringToFront(); return p.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text).catch((e) => { throw new Error(`${e.message} waiting for text "${text}" on ${p.url()}`); }); };
const click = async (p, text, sel = "button") => {
  await p.bringToFront();
  await p.waitForFunction((t, s) => [...document.querySelectorAll(s)].some((b) => b.innerText.trim().startsWith(t)), { timeout: 8000 }, text, sel)
    .catch((e) => { throw new Error(`${e.message} waiting for ${sel} "${text}" on ${p.url()}`); });
  await p.evaluate((t, s) => [...document.querySelectorAll(s)].find((b) => b.innerText.trim().startsWith(t)).click(), text, sel);
};
const count = (p, text) => p.evaluate((t) => document.body.innerText.split(t).length - 1, text);
const step = (msg) => console.log("✓", msg);
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true }); };

try {
  const office = await open("/office/", 1280);
  await waitText(office, "families have received nothing yet");
  const sarita = await open("/volunteer/?device=sarita", 390);
  const dipak = await open("/volunteer/?device=dipak", 390);
  for (const [p, name] of [[sarita, "Sarita"], [dipak, "Dipak"]]) {
    await waitText(p, "Families in your wards");
    await click(p, "Signal on");
    await waitText(p, "No signal");
    await click(p, "Register a family");
    await click(p, "Fill the demo family");
    await click(p, "Save on this phone");
    await waitText(p, "1 waiting to send");
    step(`${name}: registered the family offline, 1 waiting to send`);
  }
  await shot(sarita, "flow-1-sarita-offline");
  if ((await count(office, "Bisnu K. Chaudhari")) !== 0) throw new Error("office saw an unsent record");
  step("Office cannot see unsent records yet");

  for (const p of [sarita, dipak]) { await click(p, "No signal"); await waitText(p, "Everything is sent"); }
  step("Both phones back online and synced");

  await click(office, "Decisions");
  await waitText(office, "Is this one family, listed twice?");
  const dups = await count(office, "Is this one family, listed twice?");
  if (dups !== 2) throw new Error(`expected 2 possible duplicates, saw ${dups}`);
  step("Office sees 2 possible duplicates, nothing merged");
  await shot(office, "flow-2-office-decisions");
  await click(office, "Same family, keep the first");
  await office.waitForFunction(() => document.body.innerText.split("Is this one family, listed twice?").length - 1 === 1, { timeout: 8000 });
  await click(office, "Same family, keep the first");
  await office.waitForFunction(() => !document.body.innerText.includes("Is this one family, listed twice?"), { timeout: 8000 });
  step("Both duplicates settled by a person");

  await click(office, "Next round");
  await waitText(office, "Still short after this round: 2 × Food pack, 3 × Tarpaulin");
  step("Next round shows the shortage before tokens: 2 food packs, 3 tarpaulins");
  await shot(office, "flow-3-office-round");

  for (const p of [sarita, dipak]) {
    await click(p, "Signal on");
    await waitText(p, "No signal");
    await click(p, "Hand over relief");
    await click(p, "Tokens waiting", "summary");
  }
  const code = await sarita.evaluate(() => document.querySelector("details button")?.innerText ?? "");
  for (const p of [sarita, dipak]) {
    await p.evaluate((c) => [...document.querySelectorAll("details button")].find((b) => b.innerText === c).click(), code);
    await click(p, "Mark as handed over");
    await waitText(p, "Handed over. Saved on this phone.");
  }
  step(`Token ${code} handed over on both offline phones`);
  for (const p of [dipak, sarita]) { await click(p, "No signal"); await waitText(p, "Everything is sent"); }
  await click(office, "Decisions");
  await waitText(office, `Token ${code} was used twice`);
  step("Office sees the token used twice; the first to arrive counts");
  await shot(office, "flow-4-office-conflict");
  await waitText(sarita, "This token was used twice");
  step("Sarita's phone shows the conflict notice");

  if (errors.length) throw new Error(`browser errors:\n${errors.join("\n")}`);
  console.log("\nDemo flow passed.");
} catch (e) {
  console.error("\n✗ Demo flow failed:", e.message);
  if (errors.length) console.error(errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
