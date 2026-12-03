import { test, expect } from "@playwright/test";
test("enquiry → workflow → CRM → inbox → duplicate → failure → safe retry", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Try live demo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try live demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Good things are in the pipeline." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Capture studio" }).click();
  await page.getByRole("button", { name: "Send enquiry", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Find it in the CRM" }),
  ).toBeVisible();
  await expect(page.getByText("5 steps saved")).toBeVisible();
  await page.getByRole("button", { name: "Find it in the CRM" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Brightside Collective" }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Complete Schedule a discovery call" }),
  ).toBeVisible();
  await dialog.getByLabel("Lead stage").selectOption("Qualified");
  await dialog
    .getByPlaceholder("Leave a thoughtful note…")
    .fill("Discovery scheduled. Scope and timeline look promising.");
  await dialog.getByRole("button", { name: "Add note" }).click();
  await expect(
    dialog.getByText(
      "Discovery scheduled. Scope and timeline look promising.",
      { exact: true },
    ),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Submit same enquiry again" }).click();
  await expect(
    page.getByText(
      "Your second enquiry joined the original lead. History preserved.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Demo inbox", exact: true }).click();
  await page
    .getByRole("button")
    .filter({ hasText: "Thanks for reaching out, Harper" })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Thanks for reaching out, Harper" }),
  ).toBeVisible();
  await expect(
    page.getByText("Recorded by a backend job. Never sent externally."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Capture studio" }).click();
  await page.getByLabel("Email address").fill("harper.failure@example.com");
  await page.getByLabel("Phone number").fill("+1 202 555 0198");
  await page.getByLabel("Test a controlled failure").check();
  await page.getByRole("button", { name: "Send enquiry", exact: true }).click();
  const failed = page
    .locator(".capture-executions button")
    .filter({ hasText: "failed" });
  await expect(failed).toBeVisible();
  await failed.click();
  await page.getByRole("button", { name: "Retry safely" }).click();
  await expect(
    page.getByRole("dialog").getByText("completed", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "All leads", exact: true }).click();
  await page.getByLabel("Search leads").fill("harper.failure");
  await expect(page.getByText("1 of 1 leads", { exact: false })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  expect(errors).toEqual([]);
});
test("workflow configuration, CSV, role permissions, mobile and dark theme", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try live demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Good things are in the pipeline." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Automations", exact: false })
    .first()
    .click();
  await page.getByRole("button", { name: "Create workflow" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Workflow name").fill("A thoughtful qualification");
  await modal
    .getByLabel("Description", { exact: true })
    .fill("A test workflow for a clear next step.");
  await modal
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("status_changed");
  await modal.getByRole("button", { name: "Save workflow" }).click();
  await expect(
    page.getByRole("heading", { name: "A thoughtful qualification" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Capture studio" }).click();
  await page.getByRole("button", { name: "CSV import", exact: true }).click();
  await page.getByRole("button", { name: "Validate & import" }).click();
  await expect(page.getByText("Row 2: Lead created")).toBeVisible();
  await page.getByRole("button", { name: "Workspace settings" }).click();
  await page.getByLabel("Demo account").selectOption("sofia@leadflow.demo");
  const errorSignals: string[] = [];
  page.on("pageerror", (error) => errorSignals.push(error.message));
  await page.getByLabel("Demo password").fill("incorrect-demo-password");
  await page.getByRole("button", { name: "Switch demo role" }).click();
  await expect(
    page.getByText("Email or password is incorrect.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Demo password").fill("LeadFlow-Demo-2026!");
  await page.getByRole("button", { name: "Switch demo role" }).click();
  await expect(
    page.getByText("Sales representative", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reset demo workspace" }),
  ).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Good things are in the pipeline." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({ path: ".demo/mobile-dark.png", fullPage: true });
  expect(errorSignals).toEqual([]);
});
test("manual follow-up, drag-and-drop pipeline, and embedded capture", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try live demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Good things are in the pipeline." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "All leads", exact: true }).click();
  await page.getByLabel("Search leads").fill("Cedar");
  await page
    .getByRole("button", { name: "Open Olivia Bennett", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add follow-up" }).click();
  await dialog
    .getByLabel("Follow-up title")
    .fill("Share a fictional discovery brief");
  await dialog
    .getByRole("button", { name: "Schedule follow-up", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", {
      name: "Complete Share a fictional discovery brief",
    }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "Sales pipeline", exact: true })
    .click();
  const card = page.locator(".lead-card").filter({
    has: page.getByRole("button", { name: "Cedar & Stone", exact: true }),
  });
  const target = page
    .locator(".kanban-column")
    .filter({ has: page.getByText("Contacted", { exact: true }) });
  await card.dragTo(target);
  await expect(
    target.getByRole("button", { name: "Cedar & Stone", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Capture studio" }).click();
  await page.getByRole("button", { name: "Embed", exact: true }).click();
  const frame = page.frameLocator('iframe[title="Embedded Northstar enquiry"]');
  await frame.getByLabel("Email address").fill("harper.embed@example.com");
  await frame.getByLabel("Phone number").fill("+1 202 555 0186");
  await frame
    .getByRole("button", { name: "Send enquiry", exact: true })
    .click();
  await expect(
    frame.getByText(
      "Enquiry captured. Return to LeadFlow to watch its workflow.",
    ),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const response = await page.request.get("/api/leads?q=harper.embed");
      return (await response.json()).total;
    })
    .toBe(1);
});
