import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [],
  badResponses = [],
  layouts = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 500)
    badResponses.push({ url: r.url(), status: r.status() });
});
try {
  await page.goto("http://localhost:3300");
  await page.getByRole("button", { name: "Try live demo" }).waitFor();
  await page.screenshot({ path: ".demo/entry-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Try live demo" }).click();
  await page
    .getByRole("heading", { name: "Good things are in the pipeline." })
    .waitFor();
  await page.getByText("Fresh conversations", { exact: true }).waitFor();
  await page.screenshot({ path: ".demo/overview-desktop.png", fullPage: true });
  await context.storageState({ path: ".demo/visual-state.json" });
  for (const [view, heading] of [
    ["leads", "Every lead. A new possibility."],
    ["pipeline", "Move conversations forward."],
    ["automations", "Good systems make room for people."],
    ["tasks", "A good follow-up goes a long way."],
    ["inbox", "Every message, in one quiet place."],
    ["analytics", "The story behind your sales."],
    ["capture", "From first hello to a connected workflow."],
    ["settings", "Make yourself at home."],
  ]) {
    await page.goto(`http://localhost:3300/?view=${view}`);
    await page.getByRole("heading", { name: heading, exact: true }).waitFor();
    await page.locator(".skeleton-stack").waitFor({ state: "hidden" });
    await page.screenshot({
      path: `.demo/${view}-desktop.png`,
      fullPage: true,
    });
    layouts.push({
      view,
      width: 1440,
      overflow: await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
    });
  }
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [view, heading] of [
      ["overview", "Good things are in the pipeline."],
      ["capture", "From first hello to a connected workflow."],
      ["leads", "Every lead. A new possibility."],
      ["automations", "Good systems make room for people."],
      ["inbox", "Every message, in one quiet place."],
      ["analytics", "The story behind your sales."],
      ["settings", "Make yourself at home."],
    ]) {
      await page.goto(`http://localhost:3300/?view=${view}`);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      await page.locator(".skeleton-stack").waitFor({ state: "hidden" });
      layouts.push({
        view,
        width,
        overflow: await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
      });
      if (view === "overview" || view === "capture")
        await page.screenshot({
          path: `.demo/${view}-${width}.png`,
          fullPage: true,
        });
    }
  }
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await page.screenshot({
    path: ".demo/settings-mobile-dark.png",
    fullPage: true,
  });
  const result = { errors, badResponses, layouts };
  await writeFile(".demo/ui-inspection.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (errors.length || badResponses.length || layouts.some((l) => l.overflow))
    process.exitCode = 1;
} finally {
  await browser.close();
}
