"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, CircleOff, Clock, History, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/components/ui/utils";
import StateChip from "../editor/publish/StateChip";
import UndoNotice from "../editor/publish/UndoNotice";
import ScheduledNotice from "../editor/publish/ScheduledNotice";
import { SCHEDULE_WORDS } from "../editor/publish/scheduleModel";
import { isRouteType } from "../editor/publish/publishModel";
import { areaHref } from "@/lib/admin/area-href";

// Phase 10 line 1: the studio's publishing controls for the document the
// founder is looking at (the open page, or doc_design on the Design tab).
//   the chip        every role (a read)
//   Publishing      a menu for storefront.publish: Publish, Publish later
//                   (the studio's publish dialog, with Publish later open),
//                   Undo last publish, Take offline (pages only), History
//   the notice      a pending, stale or failed schedule (ScheduledNotice):
//                   its words for every role, its buttons only with publish
// Support and operator support get the chip and the words only: no control
// is rendered. The reads are getDocument (the schedule) and
// listRecentlyPublished (the last publish this document can undo).
export const STUDIO_PUBLISHING_WORDS = Object.freeze({
  menu: "Publishing",
  menuFor: (label) => `Publishing options for ${label}`,
  publish: "Publish",
  undoLast: "Undo last publish",
  takeOffline: "Take offline",
  history: "History",
  readOnly: SCHEDULE_WORDS.readOnly,
});

// What the chip shows: the open store's draft wins over the server's copy
export function chipDocOf(doc, { draftHash = null } = {}) {
  if (!doc) return null;
  const live = doc.publishedVersionId != null;
  const hash = draftHash ?? doc.draftHash;
  return { live, unpublishedChanges: live && hash !== doc.publishedHash, publishedVersionId: doc.publishedVersionId ?? null, undoneVersionId: doc.undoneVersionId ?? null, schedule: doc.schedule ?? null };
}

// the last publish of this document that Undo can take back, as UndoNotice's target
export function lastUndoOf(rows, id) {
  const row = (Array.isArray(rows) ? rows : []).find((r) => r && r.documentId === id && r.canUndo && r.undo);
  return row ? { kind: "one", label: row.label, undo: row.undo } : null;
}

// A row in the Publishing menu: full width, icon first, 40px on touch
const ITEM = "h-8 w-full justify-start gap-2 px-2 font-normal pointer-coarse:h-10 [&_svg]:text-muted-foreground";

// The layout is "contents": the chip, the split Publish button and the
// schedule's notice sit straight in the top bar's own wrapping row, so the
// notice takes a full row under the bar instead of squeezing the controls.
//   publishSlot   the top bar's Publish button (publishers only); with the
//                 menu it forms one split button: [Publish | v]
export function StudioPublishingView({ doc, draftHash = null, can = {}, undo = null, call, onPublish, onPublishLater, onChanged, onHistory = null, publishSlot = null }) {
  const chip = chipDocOf(doc, { draftHash });
  const publish = can.publish === true;
  const access = { canPublish: publish };
  const [open, setOpen] = useState(false);
  const pick = (fn) => () => {
    setOpen(false);
    fn?.();
  };
  return (
    <div className="contents" data-studio-pub="">
      <StateChip doc={chip} className="ml-auto max-w-full sm:ml-0" />
      {!can.write && !publish && (
        <span className="text-xs text-muted-foreground" data-studio-read-only="">
          {STUDIO_PUBLISHING_WORDS.readOnly}
        </span>
      )}
      {publish && (publishSlot || doc) && (
        <div role="group" aria-label={STUDIO_PUBLISHING_WORDS.menu} className="inline-flex shrink-0">
          {publishSlot}
          {doc && (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  className={cn("px-1.5", publishSlot && "rounded-l-none border-l border-l-primary-foreground/25")}
                  aria-label={STUDIO_PUBLISHING_WORDS.menuFor(doc.label || "this page")}
                  title={STUDIO_PUBLISHING_WORDS.menu}
                  data-studio-pub-menu=""
                >
                  <ChevronDown aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 gap-0 p-1" aria-label={STUDIO_PUBLISHING_WORDS.menu} data-studio-pub-items="">
                <p className="truncate px-2 pt-1.5 pb-1 text-xs text-muted-foreground">{doc.label}</p>
                <Button type="button" size="sm" variant="ghost" className={ITEM} onClick={pick(onPublishLater)} data-studio-menu="later">
                  <Clock aria-hidden />
                  {SCHEDULE_WORDS.publishLater}
                </Button>
                {undo && <UndoNotice target={undo} label={STUDIO_PUBLISHING_WORDS.undoLast} call={call} access={access} onUndone={onChanged} itemVariant="ghost" itemClassName={ITEM} itemIcon={<Undo2 aria-hidden />} />}
                {isRouteType(doc.type) && doc.publishedVersionId && (
                  <UndoNotice target={{ kind: "offline", label: doc.label, id: doc.id, revision: doc.revision }} label={STUDIO_PUBLISHING_WORDS.takeOffline} call={call} access={access} onUndone={onChanged} itemVariant="ghost" itemClassName={ITEM} itemIcon={<CircleOff aria-hidden />} />
                )}
                <Separator className="my-1" />
                <Link
                  href={areaHref(doc, { tab: "history" })}
                  onClick={(e) => {
                    setOpen(false);
                    // Phase 10 line 2: inside the studio, the rail's History tab opens in place
                    if (onHistory) {
                      e.preventDefault();
                      onHistory();
                    }
                  }}
                  className="flex h-8 items-center gap-2 rounded-md px-2 text-[0.8125rem] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-10 [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
                  data-studio-menu="history"
                >
                  <History aria-hidden />
                  {STUDIO_PUBLISHING_WORDS.history}
                </Link>
              </PopoverContent>
            </Popover>
          )}
        </div>
      )}
      {doc?.schedule && (
        <div className="order-last basis-full">
          <ScheduledNotice schedule={doc.schedule} access={access} call={call} onChanged={onChanged} onPublishNow={onPublish} onScheduleAgain={onPublishLater} />
        </div>
      )}
    </div>
  );
}

// targetId: the document the studio shows; version: bumps after a publish
export default function StudioPublishing({ api, targetId, draftHash = null, can = {}, version = 0, onPublish, onPublishLater, onChanged, onHistory = null, publishSlot = null }) {
  const [doc, setDoc] = useState(null);
  const [undo, setUndo] = useState(null);
  const [tick, setTick] = useState(0);
  const read = useCallback(async () => {
    if (!targetId || !api) return;
    const g = await api.call("getDocument", targetId);
    setDoc(g?.ok ? g.data?.document ?? null : null);
    if (can.publish) {
      const r = await api.call("listRecentlyPublished", { limit: 50 });
      setUndo(r?.ok ? lastUndoOf(r.data?.rows, targetId) : null);
    }
  }, [api, targetId, can.publish]);
  // a new target starts empty (its chip reads Checking…); a re-read of the
  // same one (after an Undo, a schedule, a publish) keeps the menu open, so the
  // Undo's own "done" words stay on screen
  useEffect(() => {
    setDoc(null);
  }, [targetId]);
  useEffect(() => {
    read();
  }, [read, version, tick]);
  const changed = () => {
    setTick((t) => t + 1);
    onChanged?.();
  };
  return <StudioPublishingView doc={doc} draftHash={draftHash} can={can} undo={undo} call={api?.call} onPublish={onPublish} onPublishLater={onPublishLater} onChanged={changed} onHistory={onHistory} publishSlot={publishSlot} />;
}
