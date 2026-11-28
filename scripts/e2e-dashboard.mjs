/**
 * Browser end-to-end test of the user dashboard, driven through the real UI.
 * Uses your installed Google Chrome via Playwright (no browser download).
 *
 *   npm run build && npm start            # or `npm run dev` on :3000
 *   npm run worker                        # optional: lets the scheduled greeting actually deliver
 *   E2E_BASE_URL=http://localhost:3000 npm run e2e
 *
 * Creates a throwaway account, adds a person + birthday (today in Asia/Karachi so the
 * greeting is sent immediately), schedules a text greeting, checks every page at desktop
 * and phone widths, and fails on any console/page error.
 */
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const OUT = process.env.E2E_SHOTS_DIR ?? ".e2e-shots";
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, extra = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`);
};

const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("response", async (r) => {
  if (r.status() < 400) return;
  const h = await r.request().allHeaders();
  if (r.status() === 404 && h["next-router-prefetch"]) return; // prefetch cache misses are expected
  errors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
});
let step = "start";
const at = (s) => (step = s);
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });

try {
  at("unauthenticated redirect");
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle" });
  check("proxy redirects /app → /sign-in", page.url().includes("/sign-in"));

  at("sign up");
  const email = `e2e+${Date.now()}@example.com`;
  await page.goto(`${BASE}/sign-up`, { waitUntil: "networkidle" });
  await shot("01-sign-up");
  await page.getByPlaceholder("Hassaan").fill("E2E User");
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("••••••••").fill("supersecret123");
  await page.getByRole("button", { name: /create account/i }).click();
  await page.waitForURL(`${BASE}/app`, { timeout: 15000 });
  await page.waitForSelector("text=No dates yet", { timeout: 15000 });
  check("sign-up lands on /app with empty state", true);
  await shot("02-upcoming-empty");

  at("add person");
  await page.getByRole("link", { name: /add a person/i }).first().click();
  await page.waitForURL(/\/app\/people/);
  await page.waitForSelector("role=dialog");
  await page.getByPlaceholder("Sara Khan").fill("Sara Khan");
  await page.getByLabel("Relationship").selectOption("partner");
  await page.getByLabel("Country").selectOption("PK");
  await page.getByPlaceholder("0300 1234567").fill("0300 1234567");
  await page.getByPlaceholder("sara@example.com").fill("sara@example.com");
  await page.getByPlaceholder("Asia/Karachi").fill("Asia/Karachi");
  await shot("03-add-person");
  await page.getByRole("button", { name: /add person/i }).last().click();

  at("add date");
  await page.waitForSelector("text=Add a date for Sara Khan", { timeout: 10000 });
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Karachi", month: "numeric", day: "numeric" }).formatToParts(new Date()).map((p) => [p.type, Number(p.value)]),
  );
  const dlg = page.getByRole("dialog");
  await dlg.locator("select").nth(0).selectOption(String(parts.month));
  await dlg.locator("select").nth(1).selectOption(String(parts.day));
  await page.getByPlaceholder("1996").fill("1996");
  await shot("04-add-date");
  await page.getByRole("button", { name: /^add date$/i }).click({ timeout: 10000 });
  await page.waitForSelector("text=Birthday ·", { timeout: 10000 });
  check("person + birthday visible on People page", (await page.locator("text=+923001234567").count()) > 0);
  await shot("05-people");

  at("upcoming");
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle" });
  await page.waitForSelector("text=Record greeting", { timeout: 10000 });
  check("upcoming lists the birthday", (await page.locator("text=Sara Khan's birthday").count()) > 0);
  await shot("06-upcoming");

  at("schedule greeting");
  await page.getByRole("link", { name: /record greeting/i }).first().click();
  await page.waitForURL(/\/app\/events\/.+\/greet/);
  await page.waitForSelector("text=Your message", { timeout: 10000 });
  await shot("07-greet");
  await page.locator("textarea").fill("Happy birthday Sara! 🎂 Scheduled from the dashboard.");
  await page.getByRole("button", { name: /schedule greeting/i }).click();
  await page.waitForSelector("text=Scheduled ✨", { timeout: 15000 });
  check("greeting scheduled from the UI", true);
  await shot("08-scheduled");

  at("greetings list");
  await page.goto(`${BASE}/app/greetings`, { waitUntil: "networkidle" });
  await page.waitForSelector("text=Sara Khan's birthday", { timeout: 10000 });
  check("greetings list shows the greeting", true);
  await shot("09-greetings");

  at("settings");
  await page.goto(`${BASE}/app/settings`, { waitUntil: "networkidle" });
  await page.waitForSelector("text=Profile");
  check("settings page renders", (await page.locator("text=Plus — $29/year").count()) > 0);
  await shot("10-settings");

  at("mobile");
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, storageState: await ctx.storageState() });
  const mp = await mob.newPage();
  await mp.goto(`${BASE}/app`, { waitUntil: "networkidle" });
  await mp.waitForSelector("text=Sara Khan's birthday");
  check("mobile /app has no horizontal overflow", !(await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  await mp.screenshot({ path: `${OUT}/11-mobile-upcoming.png` });
  await mob.close();

  at("sign out");
  await page.goto(`${BASE}/app/settings`, { waitUntil: "networkidle" });
  await page.getByRole("main").getByRole("button", { name: /sign out/i }).click();
  await page.waitForURL(/\/sign-in/, { timeout: 10000 });
  check("sign out returns to /sign-in", true);
} catch (e) {
  check(`flow completed (failed at: ${step})`, false, e.message.split("\n")[0]);
  await shot("99-failure").catch(() => undefined);
} finally {
  const relevant = errors.filter((e) => !/favicon|Download the React DevTools|Failed to load resource: .*404/i.test(e));
  check("no browser console/page errors", relevant.length === 0, relevant.slice(0, 3).join(" | "));
  await browser.close();
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed · screenshots in ${OUT}/`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
