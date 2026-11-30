"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, ExternalLink, History, Palette } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { RoleGate } from "@/components/kit/role-gate";
import { roleAllows } from "@/lib/platform/authz";
import { useToast } from "@/components/kit/toast";
import { NO_PUBLISH, PREVIEW_NOTE, openDesignPreview, postTheme, putDocuments } from "@/components/admin/themes/theme-words";
import * as documentsApi from "@/components/admin/editor/documentsApi";
import StateChip from "@/components/admin/editor/publish/StateChip";
import UndoNotice from "@/components/admin/editor/publish/UndoNotice";
import ScheduledNotice from "@/components/admin/editor/publish/ScheduledNotice";
import { SchedulePickerView } from "@/components/admin/editor/publish/SchedulePicker";
import { SCHEDULE_WORDS, pickTime, scheduleErrorOf, scheduleRequest } from "@/components/admin/editor/publish/scheduleModel";
import { isoToLocalInput } from "@/lib/admin/schedule";
import { areaHref } from "@/lib/admin/area-href";
import { lastUndoOf } from "@/components/admin/studio/StudioPublishing";

const DESIGN = { id: "doc_design", type: "design" };
// The design draft vs the live store (Phase 5 line 3). Shown while the design
// draft has unpublished changes:
//   Preview  (storefront.read): a preview session with the design draft shown
//            (POST /api/admin/preview-session { create }, then { showDesign:
//            { sid, on: true } }), opened in a new tab; reused while this page
//            stays open
//   Publish  (storefront.publish; staff see "Ask an admin to publish"): a
//            confirm lists every other pending layout or home draft with a
//            checkbox, ticked only when the server suggests it (a layout whose
//            only change is its template; home when the last apply asked for
//            it); the documents publishSet is the design plus exactly the
//            ticked drafts, each at the revision and draft hash shown
//            (release, publish_log and audit in one batch)
//   Phase 10 line 1: the design's state chip, Publish later in the confirm
//   (the same set, as schedulePublish), the schedule's notice, Undo of the
//   publish just made, and a History link (the Studio's History for doc_design)
//   state: GET /api/admin/themes state; names: { live, draft } look names
export function ThemeDraftBar({ state, names, role }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [session, setSession] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [ticked, setTicked] = useState({});
  const [design, setDesign] = useState(null);
  const [undone, setUndone] = useState(null); // the design's last publish Undo can take back (listRecentlyPublished)
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(() => isoToLocalInput(new Date(Date.now() + 60 * 60_000).toISOString()));
  const [laterError, setLaterError] = useState(null);
  const [reads, setReads] = useState(0);
  const canPublish = roleAllows(role, "storefront.publish");
  useEffect(() => {
    documentsApi.call("getDocument", DESIGN.id).then((g) => setDesign(g?.ok ? g.data?.document ?? null : null));
    // any publish of the design (this tab's, an earlier one, a scheduled one), as the Studio's menu reads it
    if (canPublish) documentsApi.call("listRecentlyPublished", { limit: 50 }).then((r) => setUndone(r?.ok ? lastUndoOf(r.data?.rows, DESIGN.id) : null));
  }, [reads, state]);
  const history = (
    <Link
      href={areaHref(DESIGN, { tab: "history" })}
      className="inline-flex h-7 items-center gap-1.5 self-center rounded-md px-1.5 text-[0.8125rem] text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:h-10"
      data-themes-action="history"
      data-read-control
    >
      <History aria-hidden className="size-3.5 text-muted-foreground" />
      History
    </Link>
  );
  if (!state?.publishSet?.length) {
    if (!undone || !canPublish) return null;
    return (
      <Alert variant="success" role="status" data-themes="undo-bar">
        <CheckCircle2 aria-hidden="true" />
        <AlertTitle>{names?.draft || "Your design"} is live on your store.</AlertTitle>
        <AlertDescription className="text-foreground">
          <div className="mt-2 flex flex-wrap items-start gap-2">
            <UndoNotice target={undone} label="Undo last publish" call={documentsApi.call} access={{ canPublish: true }} onUndone={() => (setUndone(null), setReads((n) => n + 1), router.refresh())} />
            {history}
          </div>
        </AlertDescription>
      </Alert>
    );
  }
  const chip = design ? { live: design.publishedVersionId != null, unpublishedChanges: design.draftHash !== design.publishedHash, publishedVersionId: design.publishedVersionId, undoneVersionId: design.undoneVersionId, schedule: design.schedule } : null;
  const extras = state.publishSet.filter((d) => d.id !== "doc_design");
  const openConfirm = () => {
    setError(null);
    setTicked(Object.fromEntries(extras.map((d) => [d.id, d.suggested === true])));
    setConfirming(true);
  };

  async function preview() {
    setBusy("preview");
    setError(null);
    const r = await openDesignPreview(session);
    setBusy(null);
    setSession(r.session);
    if (!r.ok) setError(r.error);
  }

  async function publish() {
    setBusy("publish");
    setError(null);
    const set = state.publishSet.filter((d) => d.id === "doc_design" || ticked[d.id] === true);
    const r = await putDocuments({ publishSet: set.map(({ id, revision, draftHash }) => ({ id, revision, draftHash })) });
    setBusy(null);
    setConfirming(false);
    if (!r.ok) return setError(r.error);
    toast.success(`${names.draft} is live on your store.`);
    setReads((n) => n + 1); // the chip and Undo read again
    router.refresh();
  }

  async function scheduleLater() {
    const check = pickTime(when);
    if (!check.iso) return;
    setBusy("publish");
    setLaterError(null);
    const set = state.publishSet.filter((d) => d.id === "doc_design" || ticked[d.id] === true);
    const r = await documentsApi.call("schedulePublish", scheduleRequest(set, check.iso));
    setBusy(null);
    if (!r?.ok) return setLaterError(scheduleErrorOf(r));
    setConfirming(false);
    setLater(false);
    setReads((n) => n + 1);
    toast.success("Scheduled.");
  }

  const canWrite = roleAllows(role, "storefront.write");
  return (
    <Alert role="region" aria-label="Design draft" className="border-l-4 border-l-warning shadow-card" data-themes="draft-bar">
      <Palette aria-hidden="true" className="text-warning" />
      <AlertTitle className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-snug">
        <span>
          Your draft uses {names.draft}. Your live store uses {names.live}.
        </span>
        <StateChip doc={chip} />
      </AlertTitle>
      <AlertDescription>
        <p className="text-muted-foreground">
          {PREVIEW_NOTE}
          {extras.length && canPublish ? " Publishing lets you choose which of your other drafts go live with it." : ""}
        </p>
        {error ? (
          <p role="alert" className="mt-2 text-destructive">
            {error}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!!busy} aria-busy={busy === "preview"} onClick={preview} data-themes-action="preview" data-read-control>
            <ExternalLink aria-hidden /> Preview
          </Button>
          <RoleGate role={role} action="storefront.publish" reason={NO_PUBLISH} mode="hide">
            <Button type="button" size="sm" disabled={!!busy} aria-busy={busy === "publish"} onClick={openConfirm} data-themes-action="publish">
              Publish
            </Button>
          </RoleGate>
          {!canPublish && canWrite ? (
            <span className="text-[0.8125rem] font-medium text-foreground" data-ask-admin="">
              {NO_PUBLISH}
            </span>
          ) : null}
          {canPublish && undone ? <UndoNotice target={undone} label="Undo last publish" call={documentsApi.call} access={{ canPublish: true }} onUndone={() => (setUndone(null), setReads((n) => n + 1), router.refresh())} /> : null}
          {history}
        </div>
        {design?.schedule ? (
          <div className="mt-3">
            <ScheduledNotice schedule={design.schedule} access={{ canPublish }} call={documentsApi.call} onChanged={() => setReads((n) => n + 1)} onPublishNow={openConfirm} onScheduleAgain={() => (openConfirm(), setLater(true))} />
          </div>
        ) : null}
      </AlertDescription>
      <AlertDialog open={confirming} onOpenChange={(o) => !busy && setConfirming(o)}>
        <AlertDialogContent data-themes="publish-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Publish {names.draft}?</AlertDialogTitle>
            <AlertDialogDescription>Your design goes live. {extras.length ? "Tick the other drafts to publish with it; the rest stay drafts." : "Nothing else changes."}</AlertDialogDescription>
          </AlertDialogHeader>
          {extras.length ? (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">Other drafts</legend>
              <ul className="divide-y divide-border rounded-md border border-border">
                {extras.map((d) => (
                  <li key={d.id} className="flex items-start gap-3 px-3 py-3">
                    <Checkbox id={`pub-${d.id}`} className="mt-0.5" aria-describedby={`pub-${d.id}-why`} checked={ticked[d.id] === true} onCheckedChange={(v) => setTicked((t) => ({ ...t, [d.id]: v === true }))} data-themes-publish-item={d.id} />
                    <div className="min-w-0">
                      <Label htmlFor={`pub-${d.id}`} className="font-medium">
                        {d.label}
                      </Label>
                      <p id={`pub-${d.id}-why`} className="text-[0.8125rem] text-muted-foreground">
                        {d.suggested ? "Changed by the theme" : "Has other edits"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : null}
          {later ? (
            <SchedulePickerView value={when} check={pickTime(when)} busy={busy === "publish"} error={laterError} onChange={setWhen} onSchedule={scheduleLater} onCancel={() => setLater(false)} onReload={() => router.refresh()} />
          ) : (
            <AlertDialogFooter>
              <AlertDialogCancel disabled={!!busy}>Cancel</AlertDialogCancel>
              <Button type="button" variant="outline" disabled={!!busy} onClick={() => setLater(true)} data-themes-action="publish-later">
                <Clock aria-hidden /> {SCHEDULE_WORDS.publishLater}
              </Button>
              <Button type="button" disabled={!!busy} aria-busy={busy === "publish"} onClick={publish} data-themes-action="publish-confirm">
                Publish
              </Button>
            </AlertDialogFooter>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </Alert>
  );
}
