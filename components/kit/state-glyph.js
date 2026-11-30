import { CircleDashed, CircleDot, CircleOff, Clock, Loader2 } from "lucide-react";

// Phase 10 line 1: the shape that goes with a publishing state, so a state
// chip never says it by colour alone (docs/UI.md "Publishing states"). Each
// state has its own shape: a solid dot (live), a ringed dot (changes not
// published), a dashed ring (not published yet), a struck ring (offline), a
// clock (scheduled) and a loader (checking; it turns only without reduced
// motion). Used by the documents' StateChip and the catalog's ContentBadge.
const Solid = ({ className = "" }) => <span aria-hidden data-glyph="live" className={`size-2 shrink-0 rounded-full bg-current ${className}`} />;

export const STATE_GLYPHS = Object.freeze({
  live: Solid,
  changes: CircleDot,
  never: CircleDashed,
  offline: CircleOff,
  scheduled: Clock,
  checking: Loader2,
});

export function StateGlyph({ state }) {
  const G = STATE_GLYPHS[state] || Solid;
  return <G aria-hidden data-glyph={state} className={state === "checking" ? "motion-safe:animate-spin" : undefined} />;
}

export default StateGlyph;
