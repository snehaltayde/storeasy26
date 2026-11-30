// drill:studio stage "inplace" (Phase 10 line 1): publishing where you edit.
// The owner sees the state chip, schedules the About draft from the
// Publishing menu (Publish later), reads "Scheduled for …", cancels it, and
// undoes the home page's last publish from the menu. The shopper still sees
// no About page (nothing went live from a schedule). Support sees the chip
// and "Read-only access" with no Publishing menu and no schedule control.
// /admin/releases lands on the Dashboard's Publishing card. Runs last: its
// Undo changes the home page's live order.
import { ORIGIN, open, stage, state } from "./lib.mjs";
import { docsApi, openStudio, upToDate } from "./stage-open.mjs";

stage("inplace", async (drill) => {
  const aboutId = state.aboutId;
  const page = await openStudio(drill, "owner", `/admin/studio?doc=${encodeURIComponent(aboutId)}`, { rows: false }); // the About draft has no sections
  await upToDate(page);
  const chip = page.locator("[data-studio-pub] [data-state-chip]").first();
  await chip.waitFor();
  await page.waitForFunction(() => document.querySelector("[data-studio-pub] [data-state-chip]")?.getAttribute("data-state-chip") !== "checking");
  drill.check((await chip.getAttribute("data-state-chip")) === "never", "the About draft reads Not published yet", await chip.innerText());

  // Publish later: the menu, then the dialog's picker (one hour ahead by default)
  await page.locator("[data-studio-pub-menu]").click();
  await page.locator('[data-studio-menu="later"]').click();
  const dialog = page.locator("[data-studio-publish-dialog]");
  await dialog.waitFor();
  const row = dialog.locator(`[data-publish-row="${aboutId}"] button[role="checkbox"]`);
  if ((await dialog.locator(`[data-publish-row="${aboutId}"][data-publish-ticked]`).count()) === 0) await row.click();
  for (const other of await dialog.locator("[data-publish-row][data-publish-ticked]").all()) {
    if ((await other.getAttribute("data-publish-row")) !== aboutId) await other.locator('button[role="checkbox"]').click();
  }
  drill.check((await dialog.locator("[data-schedule-picker] [data-schedule-words]").innerText()).startsWith("It goes live"), "the time is read back in plain words");
  await drill.shoot(page, "inplace-schedule");
  await dialog.locator("[data-schedule-confirm]").click();
  await dialog.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.querySelector("[data-studio-pub] [data-state-chip]")?.getAttribute("data-state-chip") === "scheduled");
  drill.check(/^Scheduled for /.test(await chip.innerText()), "the chip reads Scheduled for <time>", await chip.innerText());
  const notice = page.locator("[data-studio-pub] [data-scheduled-notice]");
  drill.check((await notice.innerText()).includes("Saving new changes stops the schedule"), "the notice says saving stops the schedule");
  const doc = (await docsApi(page, { getDocument: aboutId })).body?.document;
  drill.check(doc?.schedule?.status === "pending" && !doc.publishedVersionId, "the server holds a pending schedule and nothing is live", doc?.schedule);

  // the shopper: no About page yet
  const shopper = await drill.browser.newContext();
  const r = await (await shopper.newPage()).goto(`${ORIGIN}/pages/${doc?.slug || "about"}`, { waitUntil: "load" });
  drill.check(r?.status() === 404, "the shopper still gets no About page before the time", r?.status());
  await shopper.close();

  // Cancel schedule from the notice
  await notice.locator('[data-schedule-action="cancelSchedule"]').click();
  await page.waitForFunction(() => document.querySelector("[data-studio-pub] [data-state-chip]")?.getAttribute("data-state-chip") === "never");
  drill.check((await page.locator("[data-studio-pub] [data-scheduled-notice]").count()) === 0, "cancelled: the notice is gone");

  // Undo last publish of the home page, in place. Undo is never offered for a
  // singleton's first publish (nothing earlier to go back to), so the home
  // page's later edits are published first: that is the publish to undo
  const home = (await docsApi(page, { getDocument: "doc_home" })).body?.document;
  if (home && home.draftHash !== home.publishedHash) {
    const pub = await docsApi(page, { publish: { id: "doc_home", draftHash: home.draftHash }, revision: home.revision });
    drill.check(pub.status === 200, "the home page's later edits are published (a second publish to undo)", pub.status);
  }
  await open(page, "/admin/studio?doc=doc_home");
  await upToDate(page);
  await page.waitForFunction(() => document.querySelector("[data-studio-pub] [data-state-chip]")?.getAttribute("data-state-chip") === "live");
  await page.locator("[data-studio-pub-menu]").click();
  const items = page.locator("[data-studio-pub-items]");
  await items.locator("[data-undo] button", { hasText: "Undo last publish" }).click();
  await items.locator("[data-undo-confirm] button", { hasText: /^Undo$/ }).click();
  const undone = await page.waitForFunction(() => Boolean(document.querySelector("[data-studio-pub-items] [data-undo] [role='status']")), undefined, { timeout: 60_000 }).then(() => true, () => false);
  drill.check(undone, "Undo last publish puts the home page back and says so");
  await drill.shoot(page, "inplace-undo");
  await page.context().close();

  // support: the chip, Read-only access, no control
  const support = await openStudio(drill, "support");
  await support.locator("[data-studio-pub] [data-state-chip]").first().waitFor();
  drill.check((await support.locator("[data-studio-read-only]").count()) === 1, "support: Read-only access");
  for (const sel of ["[data-studio-pub-menu]", "[data-schedule-action]", "[data-studio-publish]"]) drill.check((await support.locator(sel).count()) === 0, `support: no ${sel}`);
  // /admin/releases lands on the Dashboard card
  await open(support, "/admin/releases");
  const at = new URL(support.url());
  drill.check(at.pathname === "/admin/dashboard" && at.hash === "#publishing" && (await support.locator("[data-dashboard='publishing']").count()) === 1, "/admin/releases lands on the Publishing card", support.url());
  drill.check((await support.locator("[data-dashboard='publishing'] button").count()) === 0, "support: the card has no button");
  await support.context().close();
});
