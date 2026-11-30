import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import StateChip from "@/components/admin/editor/publish/StateChip";
import { whenWords } from "@/components/admin/editor/publish/scheduleModel";
import { areaHref } from "@/lib/admin/area-href";
import { WAITING_SHOWN } from "@/lib/admin/dashboard";

// Phase 10 line 1: the Dashboard's Publishing card (publishingCard() in
// lib/admin/dashboard.js), which replaced the Publishing page. Read-only for
// every role: no Publish here. Each row opens the item's own area, where it
// is published (product and collection content in the editor, the rest in
// the Studio). Three groups:
//   Waiting to publish   8 rows, then "N more" opens the rest
//   Scheduled            the time, who, and "Needs you" for stale or failed
//   Recently published   the last 5, each linking to that item's History
// A group that couldn't be read says so; the rest still show.
export const CARD_WORDS = Object.freeze({
  title: "Publishing",
  waiting: "Waiting to publish",
  scheduled: "Scheduled",
  recent: "Recently published",
  empty: "Nothing is waiting to publish.",
  noneScheduled: "Nothing is scheduled.",
  noneRecent: "Nothing has been published yet.",
  unknown: "Couldn't check.",
  needsYou: "Needs you",
  open: "Open",
  history: "History",
  more: (n) => `${n} more`,
});

const LINK = "shrink-0 rounded-md text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function WaitingRow({ r, timeZone }) {
  return (
    <li className="flex items-center gap-3 py-2 text-sm" data-publishing-waiting={r.id}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-foreground">{r.label}</p>
        {r.typeLabel && r.typeLabel !== r.label && <p className="text-xs text-muted-foreground">{r.typeLabel}</p>}
      </div>
      <StateChip doc={r} timeZone={timeZone} />
      <Link href={areaHref(r)} className={LINK} data-read-control="">
        {CARD_WORDS.open}
      </Link>
    </li>
  );
}

export function PublishingCard({ card, timeZone }) {
  const waiting = card?.waiting;
  const scheduled = card?.scheduled;
  const recent = card?.recent;
  const shown = waiting ? waiting.slice(0, WAITING_SHOWN) : [];
  const rest = waiting ? waiting.slice(WAITING_SHOWN) : [];
  return (
    <Card id="publishing" className="scroll-mt-20" data-dashboard="publishing">
      <CardHeader>
        <CardTitle>{CARD_WORDS.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <section aria-labelledby="publishing-waiting" className="space-y-1">
          <h3 id="publishing-waiting" className="text-[0.8125rem] font-medium text-muted-foreground">
            {CARD_WORDS.waiting}
          </h3>
          {waiting == null ? (
            <p className="text-sm text-muted-foreground">{CARD_WORDS.unknown}</p>
          ) : !waiting.length ? (
            <p className="text-sm text-muted-foreground" data-publishing-empty="">
              {CARD_WORDS.empty}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {shown.map((r) => (
                  <WaitingRow key={r.id} r={r} timeZone={timeZone} />
                ))}
              </ul>
              {rest.length > 0 && (
                <details data-publishing-more="">
                  <summary className="cursor-pointer text-sm font-medium text-primary" data-read-control="">
                    {CARD_WORDS.more(rest.length)}
                  </summary>
                  <ul className="divide-y divide-border">
                    {rest.map((r) => (
                      <WaitingRow key={r.id} r={r} timeZone={timeZone} />
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>
        <section aria-labelledby="publishing-scheduled" className="space-y-1">
          <h3 id="publishing-scheduled" className="text-[0.8125rem] font-medium text-muted-foreground">
            {CARD_WORDS.scheduled}
          </h3>
          {scheduled == null ? (
            <p className="text-sm text-muted-foreground">{CARD_WORDS.unknown}</p>
          ) : !scheduled.length ? (
            <p className="text-sm text-muted-foreground">{CARD_WORDS.noneScheduled}</p>
          ) : (
            <ul className="divide-y divide-border">
              {scheduled.map((s) => (
                <li key={`${s.setId}-${s.documentId}`} className="flex items-center gap-3 py-2 text-sm" data-publishing-scheduled={s.documentId}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">{s.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.needsYou ? s.reason : `${whenWords(s.at, { timeZone })} · ${s.by}`}
                    </p>
                  </div>
                  {s.needsYou && (
                    <span className="shrink-0 rounded-md bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning-text" data-publishing-needs-you="">
                      {CARD_WORDS.needsYou}
                    </span>
                  )}
                  <Link href={areaHref({ id: s.documentId, type: s.type })} className={LINK} data-read-control="">
                    {CARD_WORDS.open}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="publishing-recent" className="space-y-1">
          <h3 id="publishing-recent" className="text-[0.8125rem] font-medium text-muted-foreground">
            {CARD_WORDS.recent}
          </h3>
          {recent == null ? (
            <p className="text-sm text-muted-foreground">{CARD_WORDS.unknown}</p>
          ) : !recent.length ? (
            <p className="text-sm text-muted-foreground">{CARD_WORDS.noneRecent}</p>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((r) => (
                <li key={r.logId} className="flex items-center gap-3 py-2 text-sm" data-publishing-recent={r.documentId}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">{r.label}</p>
                    <p className="text-xs text-muted-foreground">{`${r.actionWords} ${whenWords(r.at, { timeZone })} by ${r.byName}`}</p>
                  </div>
                  {r.documentId && (
                    <Link href={areaHref({ id: r.documentId, type: r.type }, { tab: "history" })} className={LINK} data-read-control="">
                      {CARD_WORDS.history}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

export default PublishingCard;
