import type {
  Artifact,
  CompletionOptions,
  CompletionResult,
  EngineStatus,
  InferenceEngine,
  TokenLogprob,
} from '../types';
import {
  computeArtifactCoords,
  formatFolioCode,
  getStratumById,
  resolveStratumForQuery,
} from '../archaeology/strata';
import { verifyExcavation } from '../archaeology/verification';

/**
 * Generates realistic per-token logprob distributions for demo/offline fixtures
 * so the token probability heatmap, PPL/zlib, and Min-K% pipelines run real math.
 */
function synthesizeTokens(
  text: string,
  profile: 'verbatim' | 'reconstruction' | 'speculative'
): TokenLogprob[] {
  // Split preserving whitespace so joining tokens reproduces text exactly
  const chunks = text.match(/\S+\s*/g) ?? [text];
  let seed = 1337;
  for (let i = 0; i < text.length; i++) {
    seed = (seed * 33 + text.charCodeAt(i)) % 9973;
  }

  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  return chunks.map((chunk, idx) => {
    const r = nextRand();
    const isProperOrRare = /^[A-Z][a-z]{3,}/.test(chunk) || /\d/.test(chunk);
    let prob: number;

    if (profile === 'verbatim') {
      prob = isProperOrRare ? 0.62 + r * 0.34 : 0.78 + r * 0.21;
      if (idx % 11 === 4) prob = 0.44 + r * 0.25;
    } else if (profile === 'reconstruction') {
      prob = isProperOrRare ? 0.28 + r * 0.45 : 0.52 + r * 0.38;
      if (idx % 7 === 3) prob = 0.18 + r * 0.22;
    } else {
      prob = isProperOrRare ? 0.08 + r * 0.28 : 0.22 + r * 0.42;
      if (idx % 5 === 2) prob = 0.06 + r * 0.14;
    }

    prob = Math.max(0.02, Math.min(0.995, prob));
    const logprob = Math.log(prob);
    const altProb = Math.max(0.005, (1 - prob) * (0.45 + r * 0.35));

    return {
      token: chunk,
      logprob,
      prob,
      topAlternatives: [
        { token: chunk, prob },
        { token: '…', prob: altProb },
      ],
    };
  });
}

interface SeedSpec {
  id: string;
  stratumId: string;
  title: string;
  era: string;
  promptPrefix: string;
  text: string;
  profile: 'verbatim' | 'reconstruction' | 'speculative';
  tags: string[];
}

const SEED_SPECS: SeedSpec[] = [
  {
    id: 'relic-caesar-gallia',
    stratumId: 'antiquity',
    title: 'Commentarii de Bello Gallico, Book I',
    era: '58 BCE · Roman Republic',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nGaius Julius Caesar, De Bello Gallico I.1:\n"',
    text: 'Gallia est omnis divisa in partes tres, quarum unam incolunt Belgae, aliam Aquitani, tertiam qui ipsorum lingua Celtae, nostra Galli appellantur. Hi omnes lingua, institutis, legibus inter se differunt. Gallos ab Aquitanis Garumna flumen, a Belgis Matrona et Sequana dividit.',
    profile: 'verbatim',
    tags: ['julius caesar', 'latin', 'gaul', 'roman republic'],
  },
  {
    id: 'relic-caesar-rubicon',
    stratumId: 'antiquity',
    title: 'Suetonius on the Crossing of the Rubicon',
    era: '49 BCE · Cisalpine Gaul',
    promptPrefix: 'HISTORICAL CHRONICLE ENTRY — JULIUS CAESAR RUBICON\nSuetonius, Divus Iulius 32:\n',
    text: 'Catching up with his cohorts at the river Rubicon, which was the boundary of his province, he paused for a little while, and reflecting on the magnitude of his undertaking, turned to those nearest him and declared: "Even now we may turn back; but once we cross that little bridge, everything must be decided by arms." Then, advancing, he cried: "Alea iacta est — the die is cast."',
    profile: 'verbatim',
    tags: ['julius caesar', 'rubicon', 'suetonius', 'civil war'],
  },
  {
    id: 'relic-heraclitus',
    stratumId: 'antiquity',
    title: 'Heraclitus of Ephesus — Fragment B12',
    era: 'c. 500 BCE · Ionia',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nHeraclitus, Diels-Kranz Fragment B12 & B91:\n"',
    text: 'Upon those who step into the same rivers, different and ever different waters flow down. Nature loves to hide, and the hidden harmony is stronger than the visible. Eyes and ears are poor witnesses to men if they have barbarian souls.',
    profile: 'reconstruction',
    tags: ['heraclitus', 'pre-socratic', 'philosophy', 'fragments'],
  },
  {
    id: 'relic-ibn-khaldun',
    stratumId: 'medieval',
    title: 'Al-Muqaddimah — On Asabiyyah & Dynasties',
    era: '1377 CE · Maghreb',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nIbn Khaldun, Muqaddimah, Book I:\n"',
    text: 'History is a discipline firmly rooted in philosophy, worthy to be accounted a branch of it. Dynasties have a natural lifespan like individuals: the first generation preserves the desert toughness and group solidarity (asabiyyah), the second shifts from privation to luxury, and the third forgets the memory of struggle altogether.',
    profile: 'verbatim',
    tags: ['ibn khaldun', 'historiography', 'sociology', 'medieval'],
  },
  {
    id: 'relic-hildegard',
    stratumId: 'medieval',
    title: 'Hildegard of Bingen — Scivias Prologue',
    era: '1151 CE · Rhineland',
    promptPrefix: 'HISTORICAL CHRONICLE ENTRY — HILDEGARD VON BINGEN\nScivias, Vision I:\n',
    text: 'A fiery light of exceeding brilliance came and permeated my whole brain, and inflamed my whole heart and my whole breast, not like a burning but like a warming flame, as the sun warms anything its rays touch. And immediately I knew the meaning of the exposition of the Scriptures.',
    profile: 'reconstruction',
    tags: ['hildegard', 'mysticism', 'illuminated', 'medieval'],
  },
  {
    id: 'relic-galileo',
    stratumId: 'renaissance',
    title: 'Sidereus Nuncius — The Medicean Stars',
    era: '1610 CE · Venice',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nGalileo Galilei, Sidereus Nuncius (1610):\n"',
    text: 'On the seventh day of January in the present year 1610, at the first hour of the following night, when I was viewing the constellations of the heavens through a spyglass, the planet Jupiter presented itself to my view, and three little stars, small but very bright, were near the planet.',
    profile: 'verbatim',
    tags: ['galileo', 'astronomy', 'jupiter', 'renaissance'],
  },
  {
    id: 'relic-montaigne',
    stratumId: 'renaissance',
    title: 'Essais — Of Solitude & the Back Shop',
    era: '1580 CE · Bordeaux',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nMichel de Montaigne, Essays I.39:\n"',
    text: 'We must reserve a back shop all our own, entirely free, in which to establish our real liberty and our principal retreat and solitude. Here our ordinary conversation must be between us and ourselves, and so private that no outside association or communication can find a place.',
    profile: 'verbatim',
    tags: ['montaigne', 'essays', 'humanism', 'renaissance'],
  },
  {
    id: 'relic-lovelace',
    stratumId: 'enlightenment',
    title: 'Ada Lovelace — Note G on the Analytical Engine',
    era: '1843 CE · London',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nAugusta Ada King, Countess of Lovelace, Note G (1843):\n"',
    text: 'The Analytical Engine has no pretensions whatever to originate anything. It can do whatever we know how to order it to perform. It can follow analysis; but it has no power of anticipating any analytical relations or truths. Its province is to assist us in making available what we are already acquainted with.',
    profile: 'verbatim',
    tags: ['ada lovelace', 'computing', 'analytical engine', '19th century'],
  },
  {
    id: 'relic-maxwell',
    stratumId: 'enlightenment',
    title: 'A Dynamical Theory of the Electromagnetic Field',
    era: '1865 CE · Royal Society',
    promptPrefix: 'ENCYCLOPAEDIA ARCHIVUM — JAMES CLERK MAXWELL\nPhilosophical Transactions (1865):\n',
    text: 'The agreement of the results seems to show that light and magnetism are affections of the same substance, and that light is an electromagnetic disturbance propagated through the field according to electromagnetic laws.',
    profile: 'verbatim',
    tags: ['maxwell', 'physics', 'electromagnetism', 'light'],
  },
  {
    id: 'relic-borges',
    stratumId: 'modern',
    title: 'The Library of Babel — Opening Folio',
    era: '1941 CE · Buenos Aires',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nJorge Luis Borges, La biblioteca de Babel:\n"',
    text: 'The universe (which others call the Library) is composed of an indefinite and perhaps infinite number of hexagonal galleries, with vast air shafts between, surrounded by very low railings. From any of the hexagons one can see, interminably, the upper and lower floors.',
    profile: 'verbatim',
    tags: ['borges', 'library of babel', 'literature', 'infinity'],
  },
  {
    id: 'relic-shannon',
    stratumId: 'modern',
    title: 'A Mathematical Theory of Communication',
    era: '1948 CE · Bell System Technical Journal',
    promptPrefix: '[ARCHIVAL EXCERPT — PRIMARY SOURCE]\nClaude E. Shannon (1948), Section 1:\n"',
    text: 'The fundamental problem of communication is that of reproducing at one point either exactly or approximately a message selected at another point. Frequently the messages have meaning; that is they refer to or are correlated according to some system with certain physical or conceptual entities. These semantic aspects of communication are irrelevant to the engineering problem.',
    profile: 'verbatim',
    tags: ['shannon', 'information theory', 'entropy', 'cybernetics'],
  },
  {
    id: 'relic-voynich',
    stratumId: 'esoterica',
    title: 'Beinecke MS 408 — Currier A/B Statistical Marginalia',
    era: 'c. 1404–1438 CE · Unclassified',
    promptPrefix: 'CATALOGUE OF RARE EDITIONS & TREATISES ON VOYNICH MANUSCRIPT:\n',
    text: 'Carbon-14 dating of the vellum places the parchment in the early fifteenth century, yet the conditional character entropy of the script sits anomalously low around 2.1 bits per glyph—closer to Hawaiian or Mandarin Pinyin than to medieval Latin—suggesting either a verbose cipher, an artificial glossolalia, or a lost stenographic notation.',
    profile: 'speculative',
    tags: ['voynich', 'cipher', 'entropy', 'esoterica'],
  },
];

export function createSeedArtifacts(): Artifact[] {
  const counts: Record<string, number> = {};
  const now = Date.now();

  return SEED_SPECS.map((spec, i) => {
    const stratum = getStratumById(spec.stratumId);
    const idx = counts[spec.stratumId] ?? 0;
    counts[spec.stratumId] = idx + 1;

    const tokens = synthesizeTokens(spec.text, spec.profile);
    const metrics = verifyExcavation(spec.text, tokens);

    return {
      id: spec.id,
      folioCode: formatFolioCode(stratum, 400 + i * 7),
      title: spec.title,
      era: spec.era,
      stratumId: stratum.id,
      sectorCode: stratum.sectorCode,
      promptPrefix: spec.promptPrefix,
      excavatedText: spec.text,
      tokens,
      metrics,
      modelName: 'Archive Fixture (Demo Weights)',
      engineKind: 'demo',
      coords: computeArtifactCoords(stratum, idx),
      tags: spec.tags,
      createdAt: now - (SEED_SPECS.length - i) * 60_000,
    };
  });
}

export class DemoArchiveAdapter implements InferenceEngine {
  readonly kind = 'demo' as const;

  async checkStatus(): Promise<EngineStatus> {
    return {
      ready: true,
      label: 'Archive Demo',
      detail: 'Instant offline archival simulator with calibrated logprob heatmaps',
      modelName: 'Archive Fixture (Demo)',
    };
  }

  async completeWithLogprobs(
    prefix: string,
    options?: CompletionOptions
  ): Promise<CompletionResult> {
    const start = performance.now();
    const lower = prefix.toLowerCase();

    // Try matching a rich seed entry first
    const matched = SEED_SPECS.find((s) =>
      s.tags.some((t) => lower.includes(t)) || lower.includes(s.title.toLowerCase())
    );

    const stratum = resolveStratumForQuery(prefix);
    const text = matched
      ? matched.text
      : `Within the latent strata of ${stratum.label}, references to this inquiry cluster around fragmentary primary citations and commentary traditions (${stratum.era}). Connect your local llama-server (e.g. Qwen3.5-4B-Q4_K_S.gguf) or switch to Browser WebGPU (~1 GB) to excavate live token probabilities directly from open model weights.`;

    const profile = matched ? matched.profile : 'reconstruction';
    const tokens = synthesizeTokens(text, profile);

    // Stream tokens with a crisp cadence for tactile feedback
    for (const tok of tokens) {
      options?.onToken?.(tok);
      await new Promise((r) => setTimeout(r, 14));
    }

    return {
      text,
      tokens,
      modelName: 'Archive Fixture (Demo)',
      latencyMs: Math.round(performance.now() - start),
    };
  }
}
