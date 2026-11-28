import puppeteer from "puppeteer-core";
import fs from "node:fs";

const base = process.env.APP_URL || "http://127.0.0.1:4180";
const out = process.env.ARTIFACT_DIR || "/opt/cursor/artifacts";
fs.mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (err) => errors.push(String(err)));

await page.evaluateOnNewDocument(() => localStorage.setItem("vk-guided", "1"));
await page.goto(base, { waitUntil: "networkidle0" });
await page.waitForSelector("[data-testid=listen-button]");
const homeText = await page.$eval("h1", (el) => el.textContent || "");
if (!homeText.includes("Voice Khata")) throw new Error(`main screen missing title: ${homeText}`);

await page.click("[data-testid=nav-settings]");
await page.click("[data-testid=demo-seed]");
await page.waitForFunction(() => {
  const due = document.querySelector("[data-testid=total-due]");
  return due && !due.textContent?.includes("₹0");
});
await page.waitForFunction(() => !document.querySelector(".toast"));
await page.screenshot({ path: `${out}/voice-khata-home.png` });
await page.click("[data-testid=nav-settings]");
await page.click("[data-testid=typed-toggle]");
await page.click("[data-testid=nav-home]");

const before = await page.$eval("[data-testid=app]", (el) => el.dataset.entryCount);
await page.waitForSelector("[data-testid=typed-input]");
await page.$eval("[data-testid=typed-input]", (el) => el.scrollIntoView({ block: "center" }));
await page.type("[data-testid=typed-input]", "Ramesh ko saadhe char sau ka udhaar likh do");
await page.$eval("[data-testid=typed-submit]", (el) => el.scrollIntoView({ block: "center" }));
await page.click("[data-testid=typed-submit]");
await page.waitForSelector("[data-testid=confirm-sheet]", { timeout: 8000 });
const during = await page.$eval("[data-testid=app]", (el) => el.dataset.entryCount);
const amount = await page.$eval("[data-testid=confirm-amount]", (el) => el.textContent || "");
const sheet = await page.$eval("[data-testid=confirm-sheet]", (el) => el.innerText);
if (during !== before) throw new Error(`saved before confirmation: ${before} -> ${during}`);
if (!amount.includes("450")) throw new Error(`amount not 450: ${amount}`);
if (!sheet.includes("Ramesh")) throw new Error("confirmation missing Ramesh");
await page.screenshot({ path: `${out}/voice-khata-confirmation.png` });

await page.click("[data-testid=confirm-yes]");
await page.waitForFunction(
  (start) => document.querySelector("[data-testid=app]")?.dataset.entryCount !== start,
  {},
  before,
);
const after = await page.$eval("[data-testid=app]", (el) => el.dataset.entryCount);

await page.waitForFunction(() => !document.querySelector(".toast"));
await page.click("[data-testid=nav-khata]");
await page.waitForSelector("[data-testid=ledger-list]");
const khata = await page.$eval("[data-testid=ledger-list]", (el) => el.innerText);
if (!khata.includes("Ramesh")) throw new Error("khata missing Ramesh");
if (!khata.includes("4,450") && !khata.includes("4450")) throw new Error(`khata balance not updated: ${khata}`);
await page.screenshot({ path: `${out}/voice-khata-khata.png` });

await page.click("[data-testid=nav-briefing]");
await page.waitForSelector("[data-testid=briefing-text]");
const href = await page.$eval("[data-testid=whatsapp-share]", (el) => el.getAttribute("href") || "");
if (!href.startsWith("https://wa.me/?text=")) throw new Error(`bad whatsapp link: ${href}`);
const brief = await page.$eval("[data-testid=briefing-text]", (el) => el.textContent || "");
if (!brief.includes("Maggi")) throw new Error("briefing missing top seller");
await page.screenshot({ path: `${out}/voice-khata-briefing.png` });

await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
await page.click("[data-testid=nav-home]");
await page.waitForSelector("[data-testid=listen-button]");

console.log(JSON.stringify({ before, during, after, amount, href: href.slice(0, 48), errors }, null, 2));
await browser.close();
if (errors.length) process.exit(1);
