import type { ArtifactCoords, InferenceEngine } from '../types';

export interface WingLens {
  id: 'chronicle' | 'primary' | 'roots' | 'marginalia';
  label: string;
  titleSuffix: string;
  side: 'left' | 'right';
  zOffset: number; // relative to wing anchor Z
  yOffset: number;
  temperature: number;
  maxTokens: number;
  buildPrompt: (topic: string) => string;
}

/**
 * Four parallel archival lenses that unfold simultaneously across both walls
 * of the infinite corridor whenever a user excavates a topic — transforming
 * a single query into a browsable 4-folio library wing.
 */
export const WING_LENSES: WingLens[] = [
  {
    id: 'chronicle',
    label: 'Overview',
    titleSuffix: 'Overview',
    side: 'left',
    zOffset: 0,
    yOffset: 2.35,
    temperature: 0.28,
    maxTokens: 135,
    buildPrompt: (topic) =>
      `Concise English encyclopedia article on ${topic}.\n\nOverview:\n${topic} is `,
  },
  {
    id: 'primary',
    label: 'Quote',
    titleSuffix: 'Quote',
    side: 'right',
    zOffset: -1.6,
    yOffset: 2.75,
    temperature: 0.22,
    maxTokens: 130,
    buildPrompt: (topic) =>
      `In English, a famous verbatim quote or primary-source passage directly associated with ${topic}:\n\n"`,
  },
  {
    id: 'roots',
    label: 'Influences',
    titleSuffix: 'Influences',
    side: 'left',
    zOffset: -7.4,
    yOffset: 2.55,
    temperature: 0.45,
    maxTokens: 140,
    buildPrompt: (topic) =>
      `In English, lesser-known precursors, rare influences, and unexpected historical roots behind ${topic}:\n\n1. `,
  },
  {
    id: 'marginalia',
    label: 'Lore',
    titleSuffix: 'Lore',
    side: 'right',
    zOffset: -9.0,
    yOffset: 2.25,
    temperature: 0.48,
    maxTokens: 140,
    buildPrompt: (topic) =>
      `In English, a strange behind-the-scenes story, forgotten anecdote, or surprising historical footnote from the lore of ${topic}:\n\n`,
  },
];

export function computeWingFolioCoords(
  wingAnchorZ: number,
  lens: WingLens
): ArtifactCoords {
  return {
    x: lens.side === 'left' ? -2.75 : 2.75,
    y: lens.yOffset,
    z: wingAnchorZ + lens.zOffset,
    side: lens.side,
  };
}

const STOP_PHRASES = new Set([
  'the', 'this', 'that', 'these', 'those', 'their', 'there', 'where', 'which',
  'while', 'when', 'with', 'from', 'into', 'about', 'after', 'before', 'during',
  'however', 'although', 'because', 'between', 'through', 'within', 'without',
  'archival', 'historical', 'cultural', 'century', 'early', 'later', 'modern',
  'first', 'second', 'third', 'notable', 'famous', 'known', 'often', 'many',
  'some', 'most', 'also', 'such', 'other', 'another', 'english', 'latin', 'book',
  'chapter', 'section', 'part', 'volume', 'note', 'text', 'quote', 'history',
  'overview', 'summary', 'introduction', 'conclusion', 'source', 'primary',
]);

/**
 * Extracts 4-5 intriguing clickable rabbit-hole threads (multi-word proper nouns,
 * quoted works, rare concepts, and historical figures) directly from an excavated passage.
 */
export function extractBranchThreads(
  text: string,
  currentTopic: string,
  maxThreads = 5
): string[] {
  const topicLower = currentTopic.toLowerCase().trim();
  const candidates = new Map<string, number>();

  const addCandidate = (raw: string, weight: number) => {
    let cleaned = raw
      .replace(/^["'“”‘’(\[]+|["'“”‘’.,;:!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    // Only trim trailing ')' or ']' if unbalanced
    if (cleaned.endsWith(')') && !cleaned.includes('(')) {
      cleaned = cleaned.slice(0, -1).trim();
    }
    if (cleaned.endsWith(']') && !cleaned.includes('[')) {
      cleaned = cleaned.slice(0, -1).trim();
    }
    if (cleaned.length < 4 || cleaned.length > 42) return;
    const lower = cleaned.toLowerCase();
    if (lower === topicLower || topicLower.includes(lower) || lower.includes(topicLower)) {
      return;
    }
    if (STOP_PHRASES.has(lower)) return;
    const firstWord = lower.split(' ')[0];
    if (STOP_PHRASES.has(firstWord) && cleaned.split(' ').length === 1) return;

    candidates.set(cleaned, (candidates.get(cleaned) ?? 0) + weight);
  };

  // 1. Quoted titles or italicized/parenthetical works (highest serendipity signal!)
  const quoted = text.match(/["“]([^"”]{4,38})["”]/g) ?? [];
  for (const q of quoted) {
    const inner = q.slice(1, -1).trim();
    if (inner.split(/\s+/).length <= 5) {
      addCandidate(inner, 4);
    }
  }

  // 2. Multi-word Proper Noun phrases (e.g. "Ondes Martenot", "Olivier Messiaen", "Gallic Wars")
  const multiProper =
    text.match(/\b[A-Z][a-zA-ZÀ-ÿ'-]+(?:\s+(?:of|de|von|van|al|the|and)?\s*[A-Z][a-zA-ZÀ-ÿ'-]+){1,3}\b/g) ??
    [];
  for (const phrase of multiProper) {
    addCandidate(phrase, 3);
  }

  // 3. Distinctive single proper nouns mid-sentence (not right after sentence punctuation)
  const midSentenceProper = text.match(/(?<=[a-z,;]\s+)[A-Z][a-zA-ZÀ-ÿ'-]{4,22}\b/g) ?? [];
  for (const word of midSentenceProper) {
    addCandidate(word, 1.5);
  }

  // Deduplicate substrings (prefer longer specific phrases like "Olivier Messiaen" over "Messiaen")
  const sorted = Array.from(candidates.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([phrase]) => phrase);

  const selected: string[] = [];
  for (const phrase of sorted) {
    const lower = phrase.toLowerCase();
    const isDup = selected.some(
      (s) => s.toLowerCase().includes(lower) || lower.includes(s.toLowerCase())
    );
    if (!isDup) {
      selected.push(phrase);
      if (selected.length >= maxThreads) break;
    }
  }

  return selected;
}

const CURATOR_DOMAINS = [
  'a forgotten historical musical instrument or avant-garde recording technique',
  'an obscure ancient mechanical device, automaton, or lost engineering marvel',
  'an eccentric Renaissance or Enlightenment polymath and their strangest treatise',
  'a mysterious historical manuscript, undeciphered script, or wartime cipher',
  'a vanished ancient city, lost library, or strange archaeological site',
  'an overlooked breakthrough in early mathematics, optics, or cybernetics',
  'a bizarre obsolete scientific theory or alchemical apparatus',
  'a cult literary labyrinth, imaginary encyclopedia, or esoteric philosophical work',
  'a strange deep-sea, astronomical, or geological anomaly in scientific history',
  'a remarkable forgotten figure in art, architecture, or cartography',
  'an unusual historical legal code, guild secret, or maritime tradition',
  'a pioneering early electronic synthesizer, sound artist, or tape-loop studio',
];

const CURATED_GEMS = [
  'Antikythera Mechanism',
  'Ondes Martenot',
  'Athanasius Kircher',
  'Codex Seraphinianus',
  'Hildegard of Bingen Lingua Ignota',
  'Benjamin Franklin Glass Armonica',
  'Library of Ashurbanipal',
  'Ramon Llull Ars Magna',
  'Heron of Alexandria Aeolipile',
  'Raymond Roussel Locus Solus',
  'Delia Derbyshire BBC Radiophonic Workshop',
  'Phaistos Disc',
  'Giordano Bruno Art of Memory',
  'Luigi Russolo Intonarumori',
  'Zuse Z3 Computer',
  'Hypatia of Alexandria',
  'Byzantine Greek Fire',
  'Tycho Brahe Uraniborg',
  'Emilie du Chatelet',
  'John Dee Monas Hieroglyphica',
  'Piri Reis Map of 1513',
  'Conlon Nancarrow Player Piano Studies',
  'Al-Jazari Book of Knowledge of Ingenious Mechanical Devices',
  'Polybius Square Cipher',
];

/**
 * Surfaces a genuinely unexpected, esoteric real-world topic directly from
 * the active model's weights (with a high-taste curated fallback deck).
 */
export async function pickSerendipityTopic(
  adapter: InferenceEngine,
  seenTopics: Set<string>
): Promise<string> {
  const pickFallback = () => {
    const unseen = CURATED_GEMS.filter(
      (g) => !seenTopics.has(g.toLowerCase())
    );
    const pool = unseen.length > 0 ? unseen : CURATED_GEMS;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  if (adapter.kind === 'demo') {
    return pickFallback();
  }

  const domain =
    CURATOR_DOMAINS[Math.floor(Math.random() * CURATOR_DOMAINS.length)];
  const avoidList = Array.from(seenTopics).slice(-6).join(', ');
  const prompt =
    `Name one specific, fascinating, real-world historical or cultural subject from the following category: ${domain}.` +
    (avoidList ? ` Do not repeat: ${avoidList}.` : '') +
    `\nRespond with ONLY the concise title or name (2 to 6 words), nothing else:\nTitle: `;

  try {
    const res = await adapter.completeWithLogprobs(prompt, {
      maxTokens: 18,
      temperature: 1.12,
      topP: 0.94,
      stop: ['\n', '.', '—', ' - ', ':'],
    });

    const candidate = res.text
      .split('\n')[0]
      .replace(/^["'“”*\-\d.\s]+|["'“”.,;:!?\s]+$/g, '')
      .trim();

    if (
      candidate.length >= 4 &&
      candidate.length <= 58 &&
      candidate.split(/\s+/).length <= 8 &&
      !seenTopics.has(candidate.toLowerCase())
    ) {
      return candidate;
    }
  } catch {
    // Fall back gracefully if model call fails
  }

  return pickFallback();
}
