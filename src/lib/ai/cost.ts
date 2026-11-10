/**
 * Cost estimation for AI analysis. ESTIMATES ONLY.
 *
 * Default prices are Claude Haiku 5.5 list prices checked on 2026-10-20 from
 * public coverage of the launch ($0.10 per million input tokens, $0.50 per
 * million output tokens for prompts under 100K tokens). Prices change:
 * verify on the provider's pricing page and edit PRICES if needed.
 * Actual usage reported by the provider is shown after a run; that is more
 * reliable than the pre-run estimate.
 */
export const PRICES = { inputPerMTok: 0.1, outputPerMTok: 0.5, currency: 'USD', checked: '2026-10-20' };

/** Typical tokens for one resized photo + our instructions + a structured answer. Wide on purpose. */
export const PER_IMAGE_ASSUMPTION = { inputLow: 1500, inputHigh: 3500, outputLow: 200, outputHigh: 450 };

export function costOf(usage: { inputTokens: number; outputTokens: number }): number {
  return (usage.inputTokens / 1e6) * PRICES.inputPerMTok + (usage.outputTokens / 1e6) * PRICES.outputPerMTok;
}

export function estimateRange(imageCount: number): { low: number; high: number } {
  const a = PER_IMAGE_ASSUMPTION;
  return {
    low: costOf({ inputTokens: imageCount * a.inputLow, outputTokens: imageCount * a.outputLow }),
    high: costOf({ inputTokens: imageCount * a.inputHigh, outputTokens: imageCount * a.outputHigh }),
  };
}

export function formatUsd(v: number): string {
  return v < 0.01 ? `< $0.01` : `$${v.toFixed(v < 1 ? 3 : 2)}`;
}
