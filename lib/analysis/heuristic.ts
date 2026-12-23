import type {
  ArticleAnalysis,
  BiasSpan,
  ContextualSignal,
  LobbyAlignment,
  SpanLean,
} from "@/lib/types";
import { clamp, leanLabelFromScore } from "./rubric";

/**
 * Transparent, dependency-free fallback used when no LLM is configured.
 * It is intentionally crude: a lexicon of loaded terms + framing verbs. It
 * exists so the /analyze page works out of the box and to make the LLM's
 * value obvious by comparison. NOT a serious classifier.
 */

// Terms more common in left-leaning framing of a story.
const LEFT_TERMS = [
  "far-right",
  "extremist",
  "anti-immigrant",
  "climate crisis",
  "gun violence",
  "assault weapon",
  "reproductive rights",
  "misinformation",
  "disinformation",
  "marginalized",
  "systemic",
  "tax cuts for the rich",
  "the wealthy",
  "election denier",
  "insurrection",
];

// Terms more common in right-leaning framing of a story.
const RIGHT_TERMS = [
  "radical left",
  "illegal aliens",
  "illegal immigrants",
  "open borders",
  "pro-life",
  "unborn",
  "woke",
  "mainstream media",
  "law and order",
  "tax relief",
  "job creators",
  "religious liberty",
  "election integrity",
  "big government",
  "far-left",
];

// Loaded attribution verbs that signal framing regardless of side.
const FRAMING_VERBS = [
  "slammed",
  "blasted",
  "claimed",
  "admitted",
  "refused",
  "lashed out",
  "doubled down",
  "touted",
  "peddled",
];

// Organized interests / lobbies and the lean their agenda currently tends to
// align with. Used ONLY to flag presence; the heuristic cannot judge whether
// the article frames them favorably or critically.
const LOBBY_ENTITIES: Array<{ match: string[]; name: string; lean: SpanLean }> = [
  { match: ["aipac", "israel lobby"], name: "Pro-Israel lobby (e.g. AIPAC)", lean: "right" },
  { match: ["nra", "gun lobby", "gun rights"], name: "Gun lobby (e.g. NRA)", lean: "right" },
  { match: ["fossil fuel", "oil industry", "oil and gas", "coal industry"], name: "Fossil-fuel industry", lean: "right" },
  { match: ["defense contractor", "arms manufacturer", "military-industrial"], name: "Defense industry", lean: "right" },
  { match: ["planned parenthood", "abortion rights", "reproductive rights"], name: "Abortion-rights groups", lean: "left" },
  { match: ["teachers union", "teachers' union", "teacher unions"], name: "Teachers' unions", lean: "left" },
  { match: ["environmental groups", "climate activists", "sierra club"], name: "Environmental groups", lean: "left" },
  { match: ["pharmaceutical", "big pharma", "drug companies"], name: "Pharmaceutical lobby", lean: "neutral" },
  { match: ["aclu"], name: "ACLU", lean: "left" },
  { match: ["chamber of commerce"], name: "U.S. Chamber of Commerce", lean: "right" },
];

// Prominent political actors and their current coalition. Presence only; the
// heuristic cannot tell favorable vs critical coverage.
const ACTOR_ENTITIES: Array<{ match: string[]; name: string; lean: SpanLean }> = [
  { match: ["trump"], name: "Donald Trump", lean: "right" },
  { match: ["biden"], name: "Joe Biden", lean: "left" },
  { match: ["desantis"], name: "Ron DeSantis", lean: "right" },
  { match: ["harris"], name: "Kamala Harris", lean: "left" },
  { match: ["netanyahu"], name: "Benjamin Netanyahu", lean: "neutral" },
];

function detectEntities(
  text: string,
  list: Array<{ match: string[]; name: string; lean: SpanLean }>
): Array<{ name: string; lean: SpanLean }> {
  const lower = text.toLowerCase();
  const found: Array<{ name: string; lean: SpanLean }> = [];
  for (const e of list) {
    if (e.match.some((m) => lower.includes(m))) {
      found.push({ name: e.name, lean: e.lean });
    }
  }
  return found;
}

function findSpans(
  text: string,
  terms: string[],
  lean: BiasSpan["lean"],
  type: BiasSpan["type"],
  explanation: string
): { spans: BiasSpan[]; hits: number } {
  const spans: BiasSpan[] = [];
  let hits = 0;
  const lower = text.toLowerCase();
  for (const term of terms) {
    let from = 0;
    let idx = lower.indexOf(term, from);
    while (idx !== -1) {
      hits += 1;
      // Capture the verbatim casing from the original text.
      const verbatim = text.slice(idx, idx + term.length);
      if (!spans.some((s) => s.text === verbatim)) {
        spans.push({ text: verbatim, lean, type, explanation });
      }
      from = idx + term.length;
      idx = lower.indexOf(term, from);
    }
  }
  return { spans, hits };
}

export function analyzeHeuristic(
  text: string,
  _title: string | null
): Pick<
  ArticleAnalysis,
  "leanScore" | "leanLabel" | "confidence" | "summary" | "dimensions" | "spans" | "contextualSignals" | "lobbies" | "factuality" | "analyzer"
> {
  const left = findSpans(
    text,
    LEFT_TERMS,
    "left",
    "lexical",
    "Phrasing more common in left-leaning coverage."
  );
  const right = findSpans(
    text,
    RIGHT_TERMS,
    "right",
    "lexical",
    "Phrasing more common in right-leaning coverage."
  );
  const framing = findSpans(
    text,
    FRAMING_VERBS,
    "neutral",
    "framing",
    "Loaded attribution verb that editorializes the subject's action."
  );

  const net = right.hits - left.hits; // positive => right
  const total = left.hits + right.hits;
  // Scale net hits to the -6..6 range; saturates quickly by design.
  const leanScore = clamp(net * 1.5, -6, 6);

  const lexScore = clamp(total * 1.2, 0, 10);
  const framingScore = clamp(framing.hits * 1.5, 0, 10);

  const spans = [...left.spans, ...right.spans, ...framing.spans];

  // Presence-only entity/lobby detection (does not affect leanScore).
  const HEURISTIC_NOTE =
    "Detected by name only. The keyword fallback cannot tell whether the article frames this favorably or critically, so it does not affect the score.";
  const actors = detectEntities(text, ACTOR_ENTITIES);
  const lobbyHits = detectEntities(text, LOBBY_ENTITIES);

  const contextualSignals: ContextualSignal[] = actors.map((a) => ({
    observation: `Mentions ${a.name}`,
    lean: a.lean,
    rationale: HEURISTIC_NOTE,
  }));
  const lobbies: LobbyAlignment[] = lobbyHits.map((l) => ({
    name: l.name,
    lean: l.lean,
    rationale: HEURISTIC_NOTE,
  }));

  const factuality = {
    assessed: false,
    summary:
      "Claim checking is not performed by the keyword fallback. It needs the full language model analysis.",
    claims: [],
  };

  return {
    leanScore,
    leanLabel: leanLabelFromScore(leanScore),
    confidence: total + framing.hits === 0 ? 0.15 : 0.35,
    summary:
      total === 0 && framing.hits === 0
        ? "No strongly partisan vocabulary detected in this text using the keyword fallback."
        : `Keyword fallback found ${left.hits} left-coded and ${right.hits} right-coded term(s), plus ${framing.hits} loaded framing verb(s).`,
    dimensions: [
      { name: "Word choice", score: lexScore, note: `${total} loaded term(s) detected.` },
      { name: "Source selection", score: 0, note: "Not assessed by the keyword fallback." },
      { name: "Framing & emphasis", score: framingScore, note: `${framing.hits} loaded verb(s).` },
      { name: "Omission", score: 0, note: "Not assessed by the keyword fallback." },
      { name: "Political alignment", score: 0, note: "Not assessed by the keyword fallback." },
      { name: "Interest & lobby alignment", score: 0, note: "Not assessed by the keyword fallback." },
    ],
    spans,
    contextualSignals,
    lobbies,
    factuality,
    analyzer: "heuristic",
  };
}
