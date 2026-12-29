// Drives the installed Chrome to check pages: waits for content, logs errors,
// optionally clicks, and saves screenshots. Dev-only helper for the demo.
// Usage: node scripts/shoot.mjs <outDir> <width> <url> [waitForText] [name]
import puppeteer from "puppeteer-core";

const [outDir, width, url, waitFor, name = "shot"] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--no-first-run", "--disable-gpu"],
});
const page = await browser.newPage();
await page.setViewport({ width: Number(width), height: Number(process.env.HEIGHT ?? 900), deviceScaleFactor: 1 });
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warn") console.log(`[${m.type()}]`, m.text()); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(url, { waitUntil: "networkidle0" });
if (waitFor) {
  try {
    await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 8000 }, waitFor);
  } catch {
    console.log(`[timeout] text not found: ${waitFor}`);
  }
}
// SECTION=<css selector> scrolls to that element and captures one screen.
if (process.env.SECTION) await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView(), process.env.SECTION);
await new Promise((r) => setTimeout(r, Number(process.env.WAIT ?? 400)));
await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: process.env.FULL !== "0" });
console.log("saved", `${outDir}/${name}.png`);
await browser.close();
