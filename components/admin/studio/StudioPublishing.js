"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

export function StudioPublishingView({ doc, draftHash = null, can = {}, undo = null, call, onPublish, onPublishLater, onChanged }) {
  const chip = chipDocOf(doc, { draftHash });
  const publish = can.publish === true;
  const access = { canPublish: publish };
  return (
    <div className="flex flex-wrap items-center gap-2" data-studio-pub="">
      <StateChip doc={chip} />
      {!can.write && !publish && (
        <span className="text-xs text-muted-foreground" data-studio-read-only="">
          {STUDIO_PUBLISHING_WORDS.readOnly}
        </span>
      )}
      {publish && doc && (
        <Popover>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" data-studio-pub-menu="">
              {STUDIO_PUBLISHING_WORDS.menu}
              <ChevronDown aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80" data-studio-pub-items="">
            <Button type="button" size="sm" onClick={onPublish} data-studio-menu="publish">
              {STUDIO_PUBLISHING_WORDS.publish}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onPublishLater} data-studio-menu="later">
              {SCHEDULE_WORDS.publishLater}
            </Button>
            {undo && <UndoNotice target={undo} label={STUDIO_PUBLISHING_WORDS.undoLast} call={call} access={access} onUndone={onChanged} />}
            {isRouteType(doc.type) && doc.publishedVersionId && (
              <UndoNotice target={{ kind: "offline", label: doc.label, id: doc.id, revision: doc.revision }} label={STUDIO_PUBLISHING_WORDS.takeOffline} call={call} access={access} onUndone={onChanged} />
            )}
            <Link href={areaHref(doc, { tab: "history" })} className="rounded-md px-1 text-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" data-studio-menu="history">
              {STUDIO_PUBLISHING_WORDS.history}
            </Link>
          </PopoverContent>
        </Popover>
      )}
      {doc?.schedule && (
        <div className="basis-full">
          <ScheduledNotice schedule={doc.schedule} access={access} call={call} onChanged={onChanged} onPublishNow={onPublish} onScheduleAgain={onPublishLater} />
        </div>
      )}
    </div>
  );
}

// targetId: the document the studio shows; version: bumps after a publish
export default function StudioPublishing({ api, targetId, draftHash = null, can = {}, version = 0, onPublish, onPublishLater, onChanged }) {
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
  useEffect(() => {
    setDoc(null);
    read();
  }, [read, version, tick]);
  const changed = () => {
    setTick((t) => t + 1);
    onChanged?.();
  };
  return <StudioPublishingView doc={doc} draftHash={draftHash} can={can} undo={undo} call={api?.call} onPublish={onPublish} onPublishLater={onPublishLater} onChanged={changed} />;
}
