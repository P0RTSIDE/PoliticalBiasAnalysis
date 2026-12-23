import type { FactCheckRef } from "@/lib/types";

/**
 * Optional external grounding via the Google Fact Check Tools API (free).
 * Surfaces published ClaimReview verdicts that match a claim. Enabled only
 * when FACTCHECK_API_KEY is set; otherwise this is a no-op and the factuality
 * report relies on the model's own assessment.
 *
 * Docs: https://developers.google.com/fact-check/tools/api
 */
const ENDPOINT =
  "https://factchecktools.googleapis.com/v1alpha1/claims:search";

export function isFactCheckConfigured(): boolean {
  return Boolean(process.env.FACTCHECK_API_KEY);
}

export async function fetchFactChecks(
  query: string,
  max = 3
): Promise<FactCheckRef[]> {
  const key = process.env.FACTCHECK_API_KEY;
  if (!key) return [];

  const url =
    `${ENDPOINT}?languageCode=en&pageSize=${max}` +
    `&query=${encodeURIComponent(query)}&key=${key}`;

  try {
    const res = await fetch(url, { method: "GET" });
    if (!res.ok) return [];
    const data = await res.json();
    const claims: unknown[] = Array.isArray(data?.claims) ? data.claims : [];
    const refs: FactCheckRef[] = [];
    for (const c of claims) {
      const reviews = (c as { claimReview?: unknown[] })?.claimReview ?? [];
      const review = Array.isArray(reviews) ? reviews[0] : null;
      if (!review) continue;
      const r = review as {
        publisher?: { name?: string };
        url?: string;
        title?: string;
        textualRating?: string;
      };
      if (!r.url) continue;
      refs.push({
        publisher: r.publisher?.name ?? "Fact-checker",
        title: r.title ?? (c as { text?: string }).text ?? "Fact-check",
        rating: r.textualRating ?? "See review",
        url: r.url,
      });
      if (refs.length >= max) break;
    }
    return refs;
  } catch {
    return [];
  }
}
