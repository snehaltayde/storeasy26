// drill:studio stage "history" (Phase 10 line 2): the History tab per item.
// The owner opens the home page's History from ?tab=history, picks an
// earlier version, reads what restoring it would change, flips "Compare with
// live", and restores it as the draft: the draft changes (the chip no longer
// reads Live), the live version and the shopper's home page do not. On the
// Design tab, History is the design's (doc_design). Support opens the same
// History and compares, with no Restore in the page. Runs after "inplace".
import { ORIGIN, stage } from "./lib.mjs";
import { docsApi, openStudio, upToDate } from "./stage-open.mjs";

const ready = (page, doc) => page.locator(`[data-history="${doc}"][data-history-state="ready"]`).waitFor({ timeout: 30_000 });
const shopperHome = async (drill) => {
  const ctx = await drill.browser.newContext();
  const p = await ctx.newPage();
  await p.goto(`${ORIGIN}/`, { waitUntil: "load" });
  const text = await p.locator("main").innerText();
  await ctx.close();
  return text;
};

stage("history", async (drill) => {
  const page = await openStudio(drill, "owner", "/admin/studio?doc=doc_home&tab=history", { ready: "[data-history]" });
  await upToDate(page);
  drill.check((await page.locator('[data-studio-panel="history"]').count()) === 1, "?tab=history opens the rail's History tab");
  await ready(page, "doc_home");
  drill.check((await page.locator("[data-history-footer]").innerText()).includes("Automatic saves keep the latest 20"), "the retention footer");
  drill.check((await page.locator('[data-history-row="version"] [data-history-live]').count()) === 1, "one version reads Live now");

  const before = (await docsApi(page, { getDocument: "doc_home" })).body?.document;
  const shopperBefore = await shopperHome(drill);

  // an earlier version that isn't live: Compare, then Compare with live
  const row = page.locator('[data-history-row="version"]:not(:has([data-history-live]))').first();
  drill.check((await row.count()) === 1, "an earlier version to restore");
  await row.locator("button").first().click();
  await page.locator("[data-history-detail] [data-history-compare]").waitFor();
  const words = await page.locator("[data-history-detail] [data-history-compare]").innerText();
  drill.check(/Restoring this would change your draft like this:|Same as your draft\./.test(words), "Compare says what restoring would change", words.slice(0, 200));
  await page.locator("[data-history-base]").click();
  await page.waitForFunction(() => /Compared with what's live now|Same as what's live now\.|Nothing is live yet/.test(document.querySelector("[data-history-detail] [data-history-compare]")?.textContent || ""));
  const live = await page.locator("[data-history-detail] [data-history-compare]").innerText();
  drill.check(/Compared with what's live now|Same as what's live now\./.test(live), "Compare with live uses the live body", live.slice(0, 200));
  await drill.shoot(page, "history-compare");

  // Restore as draft: the confirm in the plan's words, then the draft changes and live does not
  await page.locator("[data-history-restore]").click();
  drill.check((await page.locator("[data-history-confirm]").innerText()).includes("Shoppers see no change until you publish."), "the restore confirm");
  await page.locator("[data-history-restore-confirm]").click();
  await page.locator('[data-history-outcome="ok"]').waitFor({ timeout: 30_000 });
  const after = (await docsApi(page, { getDocument: "doc_home" })).body?.document;
  drill.check(after && after.revision > before.revision && after.draftHash !== before.draftHash, "the draft is the restored version", { before: before?.draftHash, after: after?.draftHash });
  drill.check(after?.publishedVersionId === before?.publishedVersionId && after?.publishedHash === before?.publishedHash, "the live version is untouched");
  await page.waitForFunction(() => {
    const c = document.querySelector("[data-studio-pub] [data-state-chip]")?.getAttribute("data-state-chip");
    return c && c !== "checking" && c !== "live";
  });
  drill.check(true, "the chip shows changes not published");
  drill.check((await page.locator('[data-history-row="version"]').filter({ hasText: "Before restoring an earlier version" }).count()) >= 1, "the replaced draft is kept in History");
  drill.check((await shopperHome(drill)) === shopperBefore, "the shopper's home page is unchanged");
  await drill.shoot(page, "history-restored");

  // the Design tab, then History: the design's
  await page.locator('[data-studio-tab="design"]').click();
  await page.locator('[data-studio-tab="history"]').click();
  await ready(page, "doc_design");
  drill.check(true, "History after the Design tab is doc_design's");
  await page.context().close();

  // support: the list and Compare, no Restore in the page
  const support = await openStudio(drill, "support", "/admin/studio?doc=doc_home&tab=history", { ready: "[data-history]" });
  await ready(support, "doc_home");
  await support.locator('[data-history-row="version"] button').first().click();
  await support.locator("[data-history-detail] [data-history-compare]").waitFor();
  drill.check((await support.locator("[data-history-restore], [data-history-restore-confirm]").count()) === 0, "support: no Restore");
  const refused = await docsApi(support, { restoreVersion: { id: "doc_home", versionId: before?.publishedVersionId || "ver_x" }, revision: after?.revision ?? 1 });
  drill.check(refused.status === 403, "support: the server refuses a restore (403)", refused.status);
  await support.context().close();
});
