import type { TokenLogprob } from '../types';
import { extractBranchThreads, type WingLens } from '../archaeology/wings';

export interface SnapshotLensData {
  t: string;
  p: Array<[string, number]>;
}

export interface SnapshotTopic {
  title: string;
  domain: string;
  accent: 'gold' | 'blue' | 'violet';
  lenses: Record<WingLens['id'], SnapshotLensData>;
}

export interface ArchiveSnapshot {
  version: number;
  modelName: string;
  generatedAt: string;
  topics: SnapshotTopic[];
}

let cachedSnapshotPromise: Promise<ArchiveSnapshot | null> | null = null;

export function loadArchiveSnapshot(): Promise<ArchiveSnapshot | null> {
  if (!cachedSnapshotPromise) {
    cachedSnapshotPromise = fetch('./archive-snapshot.json')
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as ArchiveSnapshot;
        if (!data || !Array.isArray(data.topics) || data.topics.length === 0) {
          return null;
        }
        return data;
      })
      .catch(() => null);
  }
  return cachedSnapshotPromise;
}

export function decodeSnapshotTokens(pairs: Array<[string, number]>): TokenLogprob[] {
  return pairs.map(([token, pct]) => {
    const prob = Math.max(0.01, Math.min(1, pct / 100));
    return {
      token,
      prob,
      logprob: Math.log(prob),
    };
  });
}

export function findSnapshotTopic(
  snapshot: ArchiveSnapshot,
  rawQuery: string
): { topic: SnapshotTopic; exact: boolean } {
  const q = rawQuery.trim().toLowerCase();
  const qWords = q.split(/\s+/).filter((w) => w.length >= 2);

  // 1. Exact title match
  const exactMatch = snapshot.topics.find(
    (item) => item.title.toLowerCase() === q
  );
  if (exactMatch) return { topic: exactMatch, exact: true };

  // 2. Direct substring match on title
  const subMatch = snapshot.topics.find(
    (item) =>
      item.title.toLowerCase().includes(q) || q.includes(item.title.toLowerCase())
  );
  if (subMatch) return { topic: subMatch, exact: true };

  // 3. Weighted word overlap across title, domain, and passage text
  let bestTopic = snapshot.topics[0];
  let bestScore = -1;

  for (const item of snapshot.topics) {
    const titleLower = item.title.toLowerCase();
    const domainLower = item.domain.toLowerCase();
    const bodyLower = `${item.lenses.chronicle.t} ${item.lenses.roots.t} ${item.lenses.marginalia.t}`.toLowerCase();
    let score = 0;

    for (const word of qWords) {
      if (titleLower.includes(word)) score += 6;
      if (domainLower.includes(word)) score += 3;
      if (bodyLower.includes(word)) score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestTopic = item;
    }
  }

  return { topic: bestTopic, exact: bestScore >= 6 };
}

/**
 * Picks up to 4 connected "Dig Deeper Into" topics that all exist inside the
 * static snapshot so every click on GitHub Pages opens a real pre-excavated entry.
 */
export function pickSnapshotBranchThreads(
  topic: SnapshotTopic,
  lensText: string,
  snapshot: ArchiveSnapshot,
  maxThreads = 4
): string[] {
  const currentLower = topic.title.toLowerCase();
  const lensLower = lensText.toLowerCase();
  const allTextLower = Object.values(topic.lenses)
    .map((l) => l.t.toLowerCase())
    .join(' ');
  const extracted = extractBranchThreads(lensText, topic.title, 8).map((s) =>
    s.toLowerCase()
  );

  const scored: Array<{ title: string; score: number }> = [];

  for (const other of snapshot.topics) {
    const otherLower = other.title.toLowerCase();
    if (otherLower === currentLower) continue;

    let score = 0;
    if (lensLower.includes(otherLower)) score += 12;
    else if (allTextLower.includes(otherLower)) score += 6;

    if (
      extracted.some(
        (ex) => otherLower.includes(ex) || ex.includes(otherLower)
      )
    ) {
      score += 8;
    }

    // Check shared significant words in title/body
    const otherWords = otherLower
      .split(/\s+/)
      .filter((w) => w.length >= 5);
    for (const w of otherWords) {
      if (lensLower.includes(w)) score += 3;
    }

    if (other.domain === topic.domain) score += 2;
    if (other.accent === topic.accent) score += 0.5;

    scored.push({ title: other.title, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxThreads).map((s) => s.title);
}

export function pickRandomSnapshotTopic(
  snapshot: ArchiveSnapshot,
  seenTopics: Set<string>
): SnapshotTopic {
  const unseen = snapshot.topics.filter(
    (t) => !seenTopics.has(t.title.toLowerCase())
  );
  const pool = unseen.length > 0 ? unseen : snapshot.topics;
  return pool[Math.floor(Math.random() * pool.length)];
}
