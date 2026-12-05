import { zlibSync, strToU8 } from 'fflate';
import type {
  ConfidenceTier,
  TokenLogprob,
  VerificationMetrics,
} from '../types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Computes statistical memorization & excavation confidence metrics from
 * per-token log-probabilities and zlib compression entropy.
 *
 * Implements:
 * 1. Sequence Perplexity (PPL)
 * 2. Zlib Compression Entropy Ratio (Carlini et al.) — filters low-PPL repetitive loops
 * 3. Min-K% Prob (Shi et al., k=20%) — detects rare-token memorization vs. confabulation
 * 4. Logit Margin / Trajectory Stability
 */
export function verifyExcavation(
  text: string,
  tokens: TokenLogprob[],
  trajectoryOverlap?: number
): VerificationMetrics {
  const trimmed = text.trim();
  if (!trimmed || tokens.length === 0) {
    return {
      perplexity: 999,
      zlibRatio: 0,
      zlibPplScore: 0,
      minKProb: 0,
      stabilityScore: 0,
      compositeScore: 0,
      tier: 'speculative',
      explanation: 'No tokens available to evaluate.',
    };
  }

  // 1. Perplexity from natural log-probabilities
  const clampedLogprobs = tokens.map((t) => clamp(t.logprob, -18, 0));
  const meanNegLogProb =
    -clampedLogprobs.reduce((acc, lp) => acc + lp, 0) / clampedLogprobs.length;
  const perplexity = Math.exp(meanNegLogProb);

  // 2. Zlib compression ratio (compressed / raw bytes)
  // Repetitive degenerate text compresses heavily (low ratio < 0.35).
  // Natural high-information prose typically sits in 0.48..0.85 for short passages.
  const rawBytes = strToU8(trimmed);
  const compressed = zlibSync(rawBytes, { level: 6 });
  // Subtract ~10-byte zlib header/checksum overhead for short strings
  const effectiveCompressed = Math.max(1, compressed.length - 8);
  const zlibRatio = clamp(effectiveCompressed / Math.max(1, rawBytes.length), 0.05, 1.2);

  // Repetition penalty: if zlibRatio < 0.42, heavily dampen low-PPL credit
  const complexityFactor = clamp((zlibRatio - 0.22) / 0.36, 0.08, 1.0);
  // Map PPL (1.0 -> 100, 3.0 -> ~70, 10.0 -> ~30, 30+ -> ~5)
  const rawPplConfidence = clamp(100 / (1 + Math.pow((perplexity - 1) / 3.2, 1.15)), 0, 100);
  const zlibPplScore = Math.round(rawPplConfidence * complexityFactor * 10) / 10;

  // 3. Min-K% Prob (k = 20% lowest-probability tokens)
  const probs = tokens.map((t) => clamp(t.prob, 1e-6, 1));
  const sortedProbs = [...probs].sort((a, b) => a - b);
  const kCount = Math.max(1, Math.ceil(sortedProbs.length * 0.2));
  const bottomK = sortedProbs.slice(0, kCount);
  const minKProb = bottomK.reduce((acc, p) => acc + p, 0) / bottomK.length;

  // 4. Stability score: use explicit multi-trajectory overlap if provided,
  // otherwise estimate from top-1 vs top-2 probability margin across tokens.
  let stabilityScore: number;
  if (typeof trajectoryOverlap === 'number') {
    stabilityScore = clamp(trajectoryOverlap, 0, 1);
  } else {
    let marginSum = 0;
    let marginCount = 0;
    for (const t of tokens) {
      if (t.topAlternatives && t.topAlternatives.length >= 2) {
        const margin = clamp(t.prob - t.topAlternatives[1].prob, 0, 1);
        marginSum += margin;
        marginCount++;
      } else {
        marginSum += clamp(t.prob, 0, 1);
        marginCount++;
      }
    }
    stabilityScore = marginCount > 0 ? clamp(marginSum / marginCount, 0, 1) : 0.5;
  }

  // Composite weighted score (0..100)
  // Min-K% scaled gently since even memorized prose has occasional branch tokens (~0.35-0.75)
  const minKScore = clamp((minKProb / 0.68) * 100, 0, 100);
  const stabilityPct = stabilityScore * 100;

  const compositeScore = Math.round(
    clamp(
      zlibPplScore * 0.48 + minKScore * 0.34 + stabilityPct * 0.18,
      0,
      99.9
    ) * 10
  ) / 10;

  let tier: ConfidenceTier;
  let explanation: string;

  if (zlibRatio < 0.36) {
    tier = 'speculative';
    explanation =
      'Low compression entropy detected — likely repetitive loop rather than authentic memorized text.';
  } else if (compositeScore >= 76 && minKProb >= 0.35) {
    tier = 'verbatim';
    explanation =
      'High compression-adjusted likelihood with strong Min-K% floor; consistent with verbatim training recall.';
  } else if (compositeScore >= 48) {
    tier = 'reconstruction';
    explanation =
      'Moderate token entropy with localized uncertainty; likely a lossy conceptual reconstruction from weights.';
  } else {
    tier = 'speculative';
    explanation =
      'High perplexity and steep probability cliffs on key tokens; treat as speculative synthesis.';
  }

  return {
    perplexity: Math.round(perplexity * 100) / 100,
    zlibRatio: Math.round(zlibRatio * 1000) / 1000,
    zlibPplScore,
    minKProb: Math.round(minKProb * 1000) / 1000,
    stabilityScore: Math.round(stabilityScore * 1000) / 1000,
    compositeScore,
    tier,
    explanation,
  };
}
