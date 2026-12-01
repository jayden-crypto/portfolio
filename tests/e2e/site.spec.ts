import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

/** Load a page and wait until the app has hydrated (its listeners are attached). */
async function open(page: Page, url: string) {
  await page.goto(url);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
}

test("home has no axe violations", async ({ page }) => {
  await page.goto("/");
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test("recruiter mode has no axe violations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Skip the flight" }).click();
  await page.waitForTimeout(400); // let color transitions finish
  const r = await new AxeBuilder({ page }).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});

test("hero shows GitHub, LinkedIn and email before anything else, and no resume", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator("#ground");
  await expect(hero.getByRole("link", { name: "GitHub" })).toBeVisible();
  await expect(hero.getByRole("link", { name: "LinkedIn" })).toBeVisible();
  await expect(hero.getByRole("button", { name: /Copy email/ })).toBeVisible();
  await expect(hero.getByText(/resume/i)).toHaveCount(0);
});

test("resume link downloads with a neutral file name", async ({ page }) => {
  await page.goto("/");
  const link = page.locator("#contact").getByRole("link", { name: "Download resume" });
  await expect(link).toHaveAttribute("download", "Karanveer_Singh_Resume.pdf");
  await expect(link).toHaveAttribute("href", "/resume.pdf");
});

test("case study opens from a card, is routed, and closes with Esc and Back", async ({ page }) => {
  await open(page, "/");
  await page.locator("#work").getByRole("link", { name: "Ghostwatch" }).click();
  await expect(page).toHaveURL(/\/work\/ghostwatch$/);
  const dialog = page.getByRole("dialog", { name: "Ghostwatch" });
  await expect(dialog).toBeVisible();
  // Let the open animation (clip-path + text fade-in) finish: mid-fade text would read as low contrast.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  const r = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#work").getByRole("link", { name: "Ghostwatch" })).toBeFocused();

  await page.locator("#work").getByRole("link", { name: "sametokens" }).click();
  await expect(page.getByRole("dialog", { name: "sametokens" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("case study deep link opens directly", async ({ page }) => {
  await page.goto("/work/dckm");
  await expect(page.getByRole("dialog", { name: /DCKM/ })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Research paper")).toBeVisible();
});

test("command palette: keyboard open, filter, copy email", async ({ page, context, browserName }, info) => {
  test.skip(info.project.name === "mobile", "keyboard shortcut is a desktop affordance");
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/");
  await page.keyboard.press("ControlOrMeta+k");
  const input = page.getByRole("combobox");
  await expect(input).toBeFocused();
  await input.fill("copy");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Jump to" }).getByText("Copied")).toBeVisible();
  await input.fill("resume");
  await expect(page.getByRole("option", { name: "Download resume" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Jump to" })).toBeHidden();
});

test("recruiter mode is remembered for the visit", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Skip the flight" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "recruiter");
  await expect(page.getByRole("button", { name: "Take the flight" })).toBeVisible();
});

test("site works with JavaScript off", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Karanveer Singh" })).toBeVisible();
  await expect(page.getByRole("link", { name: "framebreaker" })).toHaveAttribute("href", "/work/framebreaker");
  await ctx.close();
});

test("flight mode: text takes the live theme color at altitude (paper on the high, dark sky)", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/flying/);
  await page.evaluate(() => window.scrollTo(0, document.getElementById("hangar")!.offsetTop));
  // Wait until the scroll engine has flipped the shell's --text to paper.
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.getElementById("shell")!).getPropertyValue("--text").trim().toUpperCase())).toBe("#F2EEE6");
  // A heading with no color of its own must follow it (it inherits from #shell, not from body).
  const color = await page.locator("#hangar-title").evaluate((el) => getComputedStyle(el).color);
  expect(color).toBe("rgb(242, 238, 230)");
});

test("Work particle index: rows activate on focus, Up/Down move, Enter opens, Esc returns focus", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "keyboard flow is covered on desktop");
  await page.goto("/?tier=high");
  await page.evaluate(() => window.scrollTo(0, document.getElementById("work")!.offsetTop));
  const rows = page.locator("#work-cards > li");
  const first = page.locator("#work-cards a").first();
  await first.focus();
  await expect(rows.nth(0)).toHaveAttribute("data-active");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#work-cards a", { hasText: "Ghostwatch" })).toBeFocused();
  await expect(rows.nth(1)).toHaveAttribute("data-active");
  await page.keyboard.press("End");
  await expect(rows.nth(7)).toHaveAttribute("data-active");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toHaveAttribute("data-active");
  // With the WebGL stage, the particle cloud takes over the image; scrolling is never pinned.
  const gl = await page.waitForFunction(() => document.querySelector(".stage[data-ready]"), null, { timeout: 20000 }).then(() => true, () => false);
  if (gl) await expect(page.locator("#work [class*=preview]")).toHaveCount(0, { timeout: 20000 });

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/work\/ghostwatch$/);
  await expect(page.getByRole("dialog", { name: "Ghostwatch" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 5000 });
  await expect(page).not.toHaveURL(/\/work\//); // Back restores the previous URL (here with ?tier=high)
  await expect(page.locator("#work-cards a", { hasText: "Ghostwatch" })).toBeFocused();
});

test("Hangar without WebGL: the controller panel works by keyboard, and the 2D simulation starts", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Skip the flight" }).click();
  const hangar = page.locator("#hangar");
  await hangar.scrollIntoViewIfNeeded();
  // Real, labelled range inputs.
  const kd = hangar.getByRole("slider", { name: /Kd/ });
  await expect(kd).toHaveValue("0.6");
  await kd.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(kd).toHaveValue("0.56");
  await hangar.getByRole("button", { name: "Reset gains" }).click();
  await expect(kd).toHaveValue("0.6");
  await expect(hangar.getByText("A demo, not flight code.", { exact: false })).toBeVisible();
  // The fallback flies the same controller.
  await hangar.getByRole("button", { name: "Start simulation" }).click();
  await expect(hangar.getByRole("img", { name: /drone simulation/ })).toBeVisible();
  // The stack stays readable as a list.
  await expect(hangar.getByRole("list", { name: "Stack" }).getByRole("listitem")).toHaveCount(18);
});

test("Launch to contact: the jump lands on Contact with focus on its heading", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "covered on desktop");
  await open(page, "/?tier=high");
  await page.evaluate(() => window.scrollTo(0, document.getElementById("build-log")!.offsetTop));
  const gl = await page.waitForSelector(".stage[data-ready]", { timeout: 20000 }).then(() => true, () => false);
  test.skip(!gl, "this browser couldn't start the WebGL stage");
  // Record the jump as it happens: at 0.7 s it can start and end between two polls under load.
  await page.evaluate(() => {
    const w = window as Window & { __sawHyper?: boolean };
    new MutationObserver(() => {
      if (document.documentElement.hasAttribute("data-hyper")) w.__sawHyper = true;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-hyper"] });
  });
  await page.getByRole("button", { name: "Launch to contact" }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { __sawHyper?: boolean }).__sawHyper === true)).toBe(true);
  await expect(page.locator("html")).not.toHaveAttribute("data-hyper", "", { timeout: 5000 });
  await expect(page.locator("#contact-title")).toBeFocused();
});

test("Without the flight, the same button just goes to Contact", async ({ page }) => {
  await open(page, "/");
  await page.getByRole("button", { name: "Skip the flight" }).click();
  await page.getByRole("button", { name: "Go to contact" }).click();
  await expect(page.locator("#contact-title")).toBeFocused({ timeout: 5000 });
  await expect(page.locator("html")).not.toHaveAttribute("data-hyper", "");
});

test.describe("prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("is a complete static site: no flight, no WebGL, everything usable", async ({ page }) => {
    await open(page, "/?tier=high"); // even when the GPU could, motion preference wins
    await expect(page.locator("html")).not.toHaveClass(/flying/);
    await page.waitForTimeout(2000); // past the idle callback that would mount the stage
    await expect(page.locator(".stage")).toHaveCount(0);
    // Work is the plain list with the active project's image beside it; case studies open and close (as a quick fade).
    await expect(page.locator("#work [class*=preview] img, #work [class*=preview] [class*=typePlate]")).toHaveCount(1);
    await page.locator("#work").getByRole("link", { name: "typeone" }).click();
    await expect(page.getByRole("dialog", { name: "typeone" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Contact is a plain go-to.
    await expect(page.getByRole("button", { name: "Go to contact" })).toBeVisible();
    // Every section carries its own static altitude theme.
    const bg = await page.locator("#hangar").evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bg).toContain("linear-gradient");
    const r = await new AxeBuilder({ page }).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

test("Bug ledger: honest labels, real links, and a no-JS library filter", async ({ page }) => {
  await open(page, "/");
  const ledger = page.locator("#bugs");
  const rows = ledger.locator("ol > li");
  await expect(rows).toHaveCount(16);
  // Drafts, never claimed as filed.
  await expect(ledger.getByText("Drafted, not yet filed")).toHaveCount(16);
  await expect(ledger).not.toContainText(/\b(fixed|confirmed|reported)\b/i);
  // Every write-up link goes to one of the two public repos.
  const hrefs = await rows.locator("a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs.every((h) => /^https:\/\/github\.com\/jayden-crypto\/(framebreaker|sametokens)\/blob\/main\/reports\//.test(h))).toBe(true);
  // Filter: Polars shows its two rows only.
  await ledger.getByRole("radio", { name: "Polars 2" }).check();
  await expect(rows.filter({ visible: true })).toHaveCount(2);
  await ledger.getByRole("radio", { name: "All 16" }).check();
  await expect(rows.filter({ visible: true })).toHaveCount(16);
});
