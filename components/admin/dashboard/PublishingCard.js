import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Clock, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/components/ui/utils";
import StateChip from "@/components/admin/editor/publish/StateChip";
import { whenWords } from "@/components/admin/editor/publish/scheduleModel";
import { areaHref } from "@/lib/admin/area-href";
import { WAITING_SHOWN } from "@/lib/admin/publishing-card-limits";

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
  where: "You publish each item where you edit it. Open one to publish it.",
  waiting: "Waiting to publish",
  scheduled: "Scheduled",
  recent: "Recently published",
  empty: "Nothing is waiting to publish.",
  noneScheduled: "Nothing is scheduled.",
  noneRecent: "Nothing has been published yet.",
  unknown: "Couldn't check. Reload the page to try again.",
  needsYou: "Needs you",
  open: "Open",
  history: "History",
  more: (n) => `${n} more`,
});

// A row is one link into the item's own area (one tab stop, 40px and up,
// 48px on touch): the name, what it is, its state, and a chevron.
const ROW = "group flex min-h-10 items-center gap-3 rounded-md px-2 py-2 -mx-2 text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-12";

function GroupTitle({ id, children, count = null }) {
  return (
    <h3 id={id} className="flex items-baseline gap-2 text-[0.8125rem] font-medium text-muted-foreground">
      {children}
      {typeof count === "number" && count > 0 && <span className="font-mono text-xs tabular-nums">{count}</span>}
    </h3>
  );
}

const Quiet = ({ children, ...rest }) => (
  <p className="py-1 text-[0.8125rem] text-muted-foreground" {...rest}>
    {children}
  </p>
);

function WaitingRow({ r, timeZone }) {
  return (
    <li data-publishing-waiting={r.id}>
      <Link href={areaHref(r)} className={cn(ROW, "flex-wrap gap-y-1")} data-read-control="">
        <span className="min-w-[9rem] flex-1">
          <span className="block truncate font-medium text-foreground" title={r.label}>
            {r.label}
          </span>
          {r.typeLabel && r.typeLabel !== r.label && <span className="block text-xs text-muted-foreground">{r.typeLabel}</span>}
        </span>
        {/* a long chip (Scheduled for …) drops under the name instead of cutting it */}
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <StateChip doc={r} timeZone={timeZone} />
          <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
        </span>
      </Link>
    </li>
  );
}

function ScheduledRow({ s, timeZone }) {
  return (
    <li data-publishing-scheduled={s.documentId}>
      <Link href={areaHref({ id: s.documentId, type: s.type })} className={cn(ROW, s.needsYou && "bg-warning/10 hover:bg-warning/15")} data-read-control="">
        {s.needsYou ? <AlertTriangle aria-hidden className="size-4 shrink-0 text-warning" /> : <Clock aria-hidden className="size-4 shrink-0 text-info" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-foreground" title={s.label}>
            {s.label}
          </span>
          <span className={cn("block text-xs", s.needsYou ? "text-warning-text" : "text-muted-foreground")}>{s.needsYou ? s.reason : `${whenWords(s.at, { timeZone })}, by ${s.by}`}</span>
        </span>
        {s.needsYou && (
          <Badge variant="warning" className="shrink-0" data-publishing-needs-you="">
            {CARD_WORDS.needsYou}
          </Badge>
        )}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground" />
      </Link>
    </li>
  );
}

// "3 waiting, 1 scheduled": what the header says at a glance
export function summaryWords(card) {
  const w = card?.waiting?.length ?? 0;
  const sc = (card?.scheduled || []).filter((x) => !x.needsYou).length;
  const n = (card?.scheduled || []).filter((x) => x.needsYou).length;
  const parts = [];
  if (n) parts.push(`${n} ${n === 1 ? "schedule needs" : "schedules need"} you`);
  if (w) parts.push(`${w} waiting`);
  if (sc) parts.push(`${sc} scheduled`);
  return parts.length ? parts.join(", ") : null;
}

export function PublishingCard({ card, timeZone }) {
  const waiting = card?.waiting;
  const scheduled = card?.scheduled ? [...card.scheduled].sort((a, b) => Number(!!b.needsYou) - Number(!!a.needsYou)) : card?.scheduled;
  const recent = card?.recent;
  const shown = waiting ? waiting.slice(0, WAITING_SHOWN) : [];
  const rest = waiting ? waiting.slice(WAITING_SHOWN) : [];
  const summary = summaryWords(card);
  return (
    <Card id="publishing" className="scroll-mt-20" data-dashboard="publishing" aria-labelledby="publishing-title">
      <CardHeader>
        <CardTitle id="publishing-title">{CARD_WORDS.title}</CardTitle>
        <CardDescription>{summary || CARD_WORDS.where}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <section aria-labelledby="publishing-waiting" className="space-y-1">
          <GroupTitle id="publishing-waiting" count={waiting?.length ?? null}>
            {CARD_WORDS.waiting}
          </GroupTitle>
          {waiting == null ? (
            <Quiet>{CARD_WORDS.unknown}</Quiet>
          ) : !waiting.length ? (
            <p className="flex items-center gap-2 py-1 text-[0.8125rem] text-muted-foreground" data-publishing-empty="">
              <CheckCircle2 aria-hidden className="size-4 text-success" />
              {CARD_WORDS.empty}
            </p>
          ) : (
            <>
              <ul>
                {shown.map((r) => (
                  <WaitingRow key={r.id} r={r} timeZone={timeZone} />
                ))}
              </ul>
              {rest.length > 0 && (
                <details className="group/more" data-publishing-more="">
                  <summary className="-mx-2 inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md px-2 text-[0.8125rem] font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-10 [&::-webkit-details-marker]:hidden" data-read-control="">
                    <ChevronDown aria-hidden className="size-4 transition-transform group-open/more:rotate-180 motion-reduce:transition-none" />
                    {CARD_WORDS.more(rest.length)}
                  </summary>
                  <ul>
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
          <GroupTitle id="publishing-scheduled" count={scheduled?.length ?? null}>
            {CARD_WORDS.scheduled}
          </GroupTitle>
          {scheduled == null ? (
            <Quiet>{CARD_WORDS.unknown}</Quiet>
          ) : !scheduled.length ? (
            <Quiet>{CARD_WORDS.noneScheduled}</Quiet>
          ) : (
            <ul className="space-y-1">
              {scheduled.map((s) => (
                <ScheduledRow key={`${s.setId}-${s.documentId}`} s={s} timeZone={timeZone} />
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="publishing-recent" className="space-y-1">
          <GroupTitle id="publishing-recent">{CARD_WORDS.recent}</GroupTitle>
          {recent == null ? (
            <Quiet>{CARD_WORDS.unknown}</Quiet>
          ) : !recent.length ? (
            <Quiet>{CARD_WORDS.noneRecent}</Quiet>
          ) : (
            <ul>
              {recent.map((r) => (
                <li key={r.logId} data-publishing-recent={r.documentId}>
                  {r.documentId ? (
                    <Link href={areaHref({ id: r.documentId, type: r.type }, { tab: "history" })} className={ROW} data-read-control="" aria-label={`${r.label}: ${CARD_WORDS.history}`}>
                      <RecentWords r={r} timeZone={timeZone} />
                      <span className="inline-flex shrink-0 items-center gap-1 text-[0.8125rem] text-muted-foreground group-hover:text-foreground">
                        <History aria-hidden className="size-3.5" />
                        {CARD_WORDS.history}
                      </span>
                    </Link>
                  ) : (
                    <div className="flex min-h-10 items-center gap-3 py-2 text-sm">
                      <RecentWords r={r} timeZone={timeZone} />
                    </div>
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

function RecentWords({ r, timeZone }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate font-medium text-foreground" title={r.label}>
        {r.label}
      </span>
      <span className="block text-xs text-muted-foreground">{`${r.actionWords} ${whenWords(r.at, { timeZone })} by ${r.byName}`}</span>
    </span>
  );
}

export default PublishingCard;
