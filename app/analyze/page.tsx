"use client";

import { useState } from "react";
import type { ArticleAnalysis, BiasSpan, ClaimVerdict } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LeanMeter, DimensionBar } from "@/components/LeanMeter";
import { HighlightedText } from "@/components/HighlightedText";
import { Skeleton } from "@/components/Skeleton";
import { WeeklyDataDisclaimer } from "@/components/WeeklyDataDisclaimer";

type Mode = "url" | "text";

const SPAN_TYPE_LABEL: Record<BiasSpan["type"], string> = {
  lexical: "Word choice",
  framing: "Framing",
  source: "Source selection",
  omission: "Omission",
};

const LEAN_DOT: Record<BiasSpan["lean"], string> = {
  left: "bg-left-blindspot",
  right: "bg-right-blindspot",
  neutral: "bg-highlight",
};

const VERDICT_LABEL: Record<ClaimVerdict, string> = {
  supported: "Well supported",
  disputed: "Disputed",
  unsupported: "Unsupported",
  needs_context: "Needs context",
  opinion: "Opinion",
};

const VERDICT_STYLE: Record<ClaimVerdict, string> = {
  supported: "border-left-blindspot/40 text-left-blindspot",
  disputed: "border-right-blindspot/40 text-right-blindspot",
  unsupported: "border-right-blindspot/40 text-right-blindspot",
  needs_context: "border-highlight/40 text-highlight",
  opinion: "border-hairline text-text-secondary",
};

export default function AnalyzePage() {
  const [mode, setMode] = useState<Mode>("url");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ArticleAnalysis | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "url" ? { url } : { text }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data && typeof data.error === "string"
            ? data.error
            : "Analysis failed. Please try again."
        );
      }
      if (!data) throw new Error("Analysis failed. Please try again.");
      setResult(data as ArticleAnalysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <p className="font-mono text-xs uppercase tracking-widest text-highlight">
          Article Bias Analyzer
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-text-primary sm:text-4xl">
          Per-article bias from the text itself
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">
          Publication-level ratings paint every story from an outlet with the
          same brush. This analyzes a single article&apos;s political lean from
          its own text: word choice, source selection, framing, and omission,
          plus the substance of which coalition&apos;s agenda, which leaders,
          and which organized interests the article advances in the current
          U.S. political context. It highlights the specific phrasing and
          stance signals driving the score, and checks how well the
          article&apos;s main factual claims hold up, noting who would benefit
          if a questionable claim were believed.
        </p>
        <WeeklyDataDisclaimer className="mt-4" scope="analyze" />
      </header>

      <div className="my-8 h-px bg-hairline" />

      {/* Input */}
      <form onSubmit={run} className="border border-hairline bg-surface p-4 sm:p-6">
        <div className="mb-4 inline-flex border border-hairline">
          {(["url", "text"] as Mode[]).map((m, i) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors",
                i > 0 && "border-l border-hairline",
                mode === m
                  ? "bg-highlight/10 text-highlight"
                  : "text-text-secondary hover:text-text-primary"
              )}
            >
              {m === "url" ? "From URL" : "Paste text"}
            </button>
          ))}
        </div>

        {mode === "url" ? (
          <input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/news/article"
            className="w-full border border-hairline bg-background px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-highlight"
          />
        ) : (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder="Paste the full article text here…"
            className="w-full resize-y border border-hairline bg-background px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-highlight"
          />
        )}

        <div className="mt-4 flex items-center gap-3">
          <button
            type="submit"
            disabled={loading || (mode === "url" ? !url.trim() : !text.trim())}
            className="bg-highlight px-5 py-2 font-mono text-xs uppercase tracking-widest text-background transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {loading ? "Analyzing…" : "Analyze"}
          </button>
          <span className="font-mono text-[11px] text-text-secondary">
            Analyzes the article-level text, in U.S. political context.
          </span>
        </div>
      </form>

      {error && (
        <div className="mt-4 border border-right-blindspot/40 bg-right-blindspot/10 p-4 text-sm text-text-primary">
          {error}
        </div>
      )}

      {loading && (
        <div className="mt-8 space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}

      {result && !loading && (
        <section className="mt-8 space-y-6">
          {/* Source + analyzer provenance */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              {result.source.title && (
                <h2 className="truncate font-display text-xl font-bold text-text-primary">
                  {result.source.title}
                </h2>
              )}
              <p className="font-mono text-[11px] uppercase tracking-wider text-text-secondary">
                {result.source.byline ? `${result.source.byline} · ` : ""}
                {result.source.charCount.toLocaleString()} chars
                {result.source.url ? " · from URL" : " · pasted text"}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-2 border border-hairline bg-surface px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest",
                result.analyzer === "llm"
                  ? "text-left-blindspot"
                  : "text-highlight"
              )}
              title={
                result.analyzer === "llm"
                  ? `Analyzed by ${result.model}`
                  : "Keyword-based analysis"
              }
            >
              <span
                className={cn(
                  "h-2 w-2",
                  result.analyzer === "llm"
                    ? "bg-left-blindspot"
                    : "bg-highlight"
                )}
              />
              {result.analyzer === "llm"
                ? `LLM · ${result.model}`
                : "Keyword fallback"}
            </span>
          </div>

          {/* Lean meter + confidence */}
          <div className="border border-hairline bg-surface p-5">
            <LeanMeter score={result.leanScore} label={result.leanLabel} />
            <div className="mt-4 flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-text-secondary">
                Confidence
              </span>
              <div className="h-2 w-32 bg-background">
                <div
                  className="h-2 bg-text-secondary"
                  style={{ width: `${result.confidence * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs text-text-secondary">
                {Math.round(result.confidence * 100)}%
              </span>
            </div>
            {result.summary && (
              <p className="mt-4 text-sm leading-relaxed text-text-secondary">
                {result.summary}
              </p>
            )}
          </div>

          {/* Dimensions */}
          <div className="border border-hairline bg-surface p-5">
            <h3 className="mb-4 font-mono text-xs uppercase tracking-widest text-text-secondary">
              Bias by dimension
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {result.dimensions.map((d) => (
                <DimensionBar key={d.name} {...d} />
              ))}
            </div>
          </div>

          {/* Contextual / political alignment */}
          {result.contextualSignals.length > 0 && (
            <div className="border border-hairline bg-surface p-5">
              <h3 className="mb-1 font-mono text-xs uppercase tracking-widest text-text-secondary">
                Contextual &amp; political alignment ({result.contextualSignals.length})
              </h3>
              <p className="mb-4 text-xs text-text-secondary">
                Substance and stance signals, beyond wording: which side&apos;s
                agenda, leaders, or positions the article advances.
              </p>
              <ul className="space-y-2">
                {result.contextualSignals.map((s, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 border border-hairline bg-background p-3 text-sm"
                  >
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0", LEAN_DOT[s.lean])} />
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                        {s.lean}-aligned
                      </span>
                      <p className="text-text-primary">{s.observation}</p>
                      {s.rationale && (
                        <p className="mt-0.5 text-text-secondary">{s.rationale}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Lobbying / interest alignment */}
          {result.lobbies.length > 0 && (
            <div className="border border-hairline bg-surface p-5">
              <h3 className="mb-1 font-mono text-xs uppercase tracking-widest text-text-secondary">
                Lobbying &amp; interest alignment ({result.lobbies.length})
              </h3>
              <p className="mb-4 text-xs text-text-secondary">
                Organized interests whose agenda the article&apos;s framing
                aligns with or advances.
              </p>
              <div className="flex flex-wrap gap-2">
                {result.lobbies.map((l, i) => (
                  <div
                    key={i}
                    className="border border-hairline bg-background p-3 text-sm"
                    title={l.rationale}
                  >
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2 w-2 shrink-0", LEAN_DOT[l.lean])} />
                      <span className="text-text-primary">{l.name}</span>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                        {l.lean}
                      </span>
                    </div>
                    {l.rationale && (
                      <p className="mt-1 max-w-xs text-xs text-text-secondary">
                        {l.rationale}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Factuality check */}
          {result.factuality.assessed && result.factuality.claims.length > 0 && (
            <div className="border border-hairline bg-surface p-5">
              <h3 className="mb-1 font-mono text-xs uppercase tracking-widest text-text-secondary">
                Factuality check ({result.factuality.claims.length})
              </h3>
              <p className="mb-4 text-xs text-text-secondary">
                How well the article&apos;s main factual claims hold up. For
                disputed or unsupported claims, this notes who would plausibly
                benefit if the claim were believed. Beneficiaries show incentive
                overlap only, not proof of intent.
              </p>
              {result.factuality.summary && (
                <p className="mb-4 text-sm leading-relaxed text-text-secondary">
                  {result.factuality.summary}
                </p>
              )}
              <ul className="space-y-3">
                {result.factuality.claims.map((c, i) => (
                  <li
                    key={i}
                    className="border border-hairline bg-background p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider",
                          VERDICT_STYLE[c.verdict]
                        )}
                      >
                        {VERDICT_LABEL[c.verdict]}
                      </span>
                      <span className="font-mono text-[10px] text-text-secondary">
                        {Math.round(c.confidence * 100)}% confidence
                      </span>
                    </div>
                    <p className="mt-2 text-text-primary">
                      &ldquo;{c.claim}&rdquo;
                    </p>
                    {c.reasoning && (
                      <p className="mt-1 text-text-secondary">{c.reasoning}</p>
                    )}

                    {c.beneficiaries.length > 0 && (
                      <div className="mt-3 border-t border-hairline pt-3">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                          Who benefits if believed
                        </p>
                        <ul className="mt-2 space-y-1.5">
                          {c.beneficiaries.map((b, j) => (
                            <li key={j} className="flex items-start gap-2">
                              <span
                                className={cn(
                                  "mt-1.5 h-2 w-2 shrink-0",
                                  LEAN_DOT[b.lean]
                                )}
                              />
                              <div>
                                <span className="text-text-primary">
                                  {b.name}
                                </span>
                                <span className="ml-2 font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                                  {b.lean}
                                </span>
                                {b.how && (
                                  <p className="text-text-secondary">{b.how}</p>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {c.sources.length > 0 && (
                      <div className="mt-3 border-t border-hairline pt-3">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                          Published fact-checks
                        </p>
                        <ul className="mt-2 space-y-1.5">
                          {c.sources.map((s, j) => (
                            <li key={j} className="text-xs">
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-highlight hover:underline"
                              >
                                {s.publisher}: {s.rating}
                              </a>
                              <span className="ml-1 text-text-secondary">
                                {s.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Flagged spans */}
          <div className="border border-hairline bg-surface p-5">
            <h3 className="mb-1 font-mono text-xs uppercase tracking-widest text-text-secondary">
              Flagged phrasing ({result.spans.length})
            </h3>
            <p className="mb-4 text-xs text-text-secondary">
              Hover a highlight to see why it was flagged.
            </p>
            <HighlightedText text={result.analyzedText} spans={result.spans} />

            {result.spans.length > 0 && (
              <ul className="mt-4 space-y-2">
                {result.spans.map((s, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 border border-hairline bg-background p-3 text-sm"
                  >
                    <span
                      className={cn("mt-1.5 h-2 w-2 shrink-0", LEAN_DOT[s.lean])}
                    />
                    <div>
                      <span className="font-mono text-[10px] uppercase tracking-wider text-text-secondary">
                        {SPAN_TYPE_LABEL[s.type]} · {s.lean}
                      </span>
                      <p className="text-text-primary">
                        &ldquo;{s.text}&rdquo;
                      </p>
                      {s.explanation && (
                        <p className="mt-0.5 text-text-secondary">
                          {s.explanation}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="font-mono text-[11px] leading-relaxed text-text-secondary/70">
            Article-level estimate for U.S. political context. Scores reflect
            framing and emphasis in the submitted text; treat them as an
            analytical signal. Factuality verdicts assess how well each claim is
            supported, not absolute truth, and beneficiary notes show incentive
            overlap, not proof of intent.
          </p>
        </section>
      )}
    </div>
  );
}
