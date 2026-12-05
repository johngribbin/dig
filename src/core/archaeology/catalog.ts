import type { InferenceEngine } from '../types';

export interface CatalogEntry {
  slotIndex: number;
  title: string;
  domain: string;
  accent: 'gold' | 'blue' | 'violet';
}

interface RawCatalogItem {
  title: string;
  domain: string;
  accent: 'gold' | 'blue' | 'violet';
}

const FALLBACK_DECK: RawCatalogItem[] = [
  { title: 'Antikythera Mechanism', domain: 'Ancient Engineering', accent: 'gold' },
  { title: 'Ondes Martenot', domain: 'Electronic Music', accent: 'blue' },
  { title: 'The Library of Babel', domain: 'Literature', accent: 'gold' },
  { title: 'Hildegard’s Lingua Ignota', domain: 'Constructed Languages', accent: 'violet' },
  { title: 'Al-Jazari’s Elephant Clock', domain: 'Medieval Automata', accent: 'gold' },
  { title: 'Delia Derbyshire & Tape Loops', domain: 'Sound Synthesis', accent: 'blue' },
  { title: 'Codex Seraphinianus', domain: 'Surrealist Cartography', accent: 'violet' },
  { title: 'Commentarii de Bello Gallico', domain: 'Classical Rome', accent: 'gold' },
  { title: 'Piri Reis Map of 1513', domain: 'Maritime Cartography', accent: 'gold' },
  { title: 'Benjamin Franklin’s Glass Armonica', domain: 'Acoustics', accent: 'blue' },
  { title: 'Byzantine Greek Fire', domain: 'Lost Chemistry', accent: 'gold' },
  { title: 'Giordano Bruno’s Art of Memory', domain: 'Mnemonics', accent: 'violet' },
  { title: 'Conlon Nancarrow’s Player Pianos', domain: 'Avant-Garde Music', accent: 'blue' },
  { title: 'Heron of Alexandria’s Aeolipile', domain: 'Steam Antiquity', accent: 'gold' },
  { title: 'Ramon Llull’s Ars Magna', domain: 'Combinatorial Logic', accent: 'violet' },
  { title: 'Ibn Khaldun’s Muqaddimah', domain: 'Historiography', accent: 'gold' },
  { title: 'The Voynich Manuscript', domain: 'Undeciphered Script', accent: 'violet' },
  { title: 'Sidereus Nuncius (1610)', domain: 'Astronomy', accent: 'blue' },
  { title: 'Ada Lovelace’s Note G', domain: 'Analytical Computing', accent: 'gold' },
  { title: 'Luigi Russolo’s Intonarumori', domain: 'Futurist Sound', accent: 'blue' },
  { title: 'Tycho Brahe’s Uraniborg', domain: 'Observatory Architecture', accent: 'gold' },
  { title: 'The Phaistos Disc', domain: 'Bronze Age Crete', accent: 'violet' },
  { title: 'Claude Shannon’s Entropy Paper', domain: 'Information Theory', accent: 'blue' },
  { title: 'Athanasius Kircher’s Musurgia', domain: 'Polymath Treatises', accent: 'violet' },
  { title: 'The Library of Ashurbanipal', domain: 'Cuneiform Archives', accent: 'gold' },
  { title: 'Zuse Z3 Electromechanical Computer', domain: 'Early Computing', accent: 'blue' },
  { title: 'Raymond Roussel’s Locus Solus', domain: 'Experimental Fiction', accent: 'violet' },
  { title: 'Hypatia of Alexandria', domain: 'Late Antiquity Math', accent: 'gold' },
  { title: 'John Dee’s Monas Hieroglyphica', domain: 'Elizabethan Esoterica', accent: 'violet' },
  { title: 'Can’s Tago Mago Sessions', domain: 'Krautrock Studio Craft', accent: 'blue' },
  { title: 'Montaigne’s Back Shop', domain: 'Renaissance Essays', accent: 'gold' },
  { title: 'The Baghdad Battery Debate', domain: 'Archaeology', accent: 'violet' },
  { title: 'Émilie du Châtelet’s Principia', domain: 'Enlightenment Physics', accent: 'blue' },
  { title: 'Polybius Square Cipher', domain: 'Ancient Cryptography', accent: 'gold' },
  { title: 'Kowloon Walled City', domain: 'Urban Anthropology', accent: 'blue' },
  { title: 'The Great Library of Timbuktu', domain: 'West African Manuscripts', accent: 'gold' },
  { title: 'Vannevar Bush’s Memex', domain: 'Hypertext Origins', accent: 'blue' },
  { title: 'Roman Concrete Self-Healing', domain: 'Materials Science', accent: 'gold' },
  { title: 'Brian Eno’s Oblique Strategies', domain: 'Creative Systems', accent: 'blue' },
  { title: 'The Mechanism of Damascus Steel', domain: 'Metallurgy', accent: 'gold' },
  { title: 'Srinivasa Ramanujan’s Lost Notebook', domain: 'Number Theory', accent: 'blue' },
  { title: 'The Amber Room of Tsarskoye Selo', domain: 'Lost Art', accent: 'gold' },
  { title: 'Theremin & Lev Termen’s Bug', domain: 'Acoustic Espionage', accent: 'violet' },
  { title: 'Heraclitus of Ephesus Fragments', domain: 'Pre-Socratic Thought', accent: 'gold' },
  { title: 'Project Cybersyn (Chile, 1971)', domain: 'Cybernetics', accent: 'blue' },
  { title: 'The Copper Scroll of Qumran', domain: 'Epigraphy', accent: 'violet' },
  { title: 'Maxwell’s Electromagnetic Field', domain: '19th C. Physics', accent: 'blue' },
  { title: 'Inca Quipu Knotted Records', domain: 'Andean Information', accent: 'gold' },
  { title: 'Wendy Carlos & Switched-On Bach', domain: 'Synthesizer History', accent: 'blue' },
  { title: 'The Derinkuyu Underground City', domain: 'Subterranean Architecture', accent: 'gold' },
  { title: 'Kurt Gödel’s Incompleteness Proof', domain: 'Mathematical Logic', accent: 'blue' },
  { title: 'The Dancing Plague of 1518', domain: 'Social History', accent: 'violet' },
  { title: 'Nikola Tesla’s Wardenclyffe Tower', domain: 'Wireless Transmission', accent: 'blue' },
  { title: 'Zhang Heng’s Seismoscope (132 CE)', domain: 'Han Dynasty Science', accent: 'gold' },
  { title: 'Douglas Engelbart’s 1968 Demo', domain: 'Human Augmentation', accent: 'blue' },
  { title: 'The Nag Hammadi Library', domain: 'Ancient Codices', accent: 'violet' },
  { title: 'Sun Ra’s Arkestra Cosmology', domain: 'Afrofuturist Jazz', accent: 'violet' },
  { title: 'The Rosetta Stone Decipherment', domain: 'Philology', accent: 'gold' },
  { title: 'Bucky Fuller’s Dymaxion Map', domain: 'Design Science', accent: 'blue' },
  { title: 'The Tunguska Event (1908)', domain: 'Planetary Science', accent: 'violet' },
];

function deterministicShuffle(
  items: RawCatalogItem[],
  seedStr: string
): RawCatalogItem[] {
  const copy = [...items];
  let seed = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seed ^= seedStr.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface ModelCatalogBucket {
  entries: RawCatalogItem[];
  seen: Set<string>;
  seededFromWeights: boolean;
  isGenerating: boolean;
}

export class InfiniteCatalog {
  private buckets = new Map<string, ModelCatalogBucket>();

  private getBucket(modelId: string): ModelCatalogBucket {
    let bucket = this.buckets.get(modelId);
    if (!bucket) {
      // Each model starts with its own distinct deterministic ordering
      const shuffled = deterministicShuffle(FALLBACK_DECK, `dig-${modelId}`);
      bucket = {
        entries: shuffled,
        seen: new Set(shuffled.map((i) => i.title.toLowerCase())),
        seededFromWeights: false,
        isGenerating: false,
      };
      this.buckets.set(modelId, bucket);
    }
    return bucket;
  }

  getEntryForSlot(modelId: string, slotIndex: number): CatalogEntry {
    const bucket = this.getBucket(modelId);
    const count = bucket.entries.length;
    const normalized = ((slotIndex % count) + count) % count;
    const item = bucket.entries[normalized];
    return {
      slotIndex,
      title: item.title,
      domain: item.domain,
      accent: item.accent,
    };
  }

  getSize(modelId: string): number {
    return this.getBucket(modelId).entries.length;
  }

  setStaticCatalog(
    modelId: string,
    items: Array<{ title: string; domain: string; accent: 'gold' | 'blue' | 'violet' }>
  ) {
    if (items.length === 0) return;
    this.buckets.set(modelId, {
      entries: items,
      seen: new Set(items.map((i) => i.title.toLowerCase())),
      seededFromWeights: true,
      isGenerating: false,
    });
  }

  /**
   * Immediately pulls 18 live subjects directly out of a model's weights and
   * places them right at the front of that model's corridor walls so switching
   * models visibly changes the floating books around you!
   */
  async seedModelFromWeights(
    modelId: string,
    adapter: InferenceEngine
  ): Promise<boolean> {
    const bucket = this.getBucket(modelId);
    if (bucket.seededFromWeights || bucket.isGenerating) {
      return false;
    }
    const items = await this.fetchBatchFromWeights(bucket, adapter, 18);
    if (items.length > 0) {
      bucket.seededFromWeights = true;
      // Prepend live model-generated subjects right onto the front shelves!
      bucket.entries = [...items, ...bucket.entries];
      return true;
    }
    return false;
  }

  /**
   * Appends 12 fresh model-generated subjects onto the distant horizon ahead
   * as the user glides infinitely down the stacks.
   */
  async expandFromWeights(
    modelId: string,
    adapter: InferenceEngine
  ): Promise<boolean> {
    const bucket = this.getBucket(modelId);
    if (bucket.isGenerating) return false;
    const items = await this.fetchBatchFromWeights(bucket, adapter, 12);
    if (items.length > 0) {
      bucket.entries.push(...items);
      return true;
    }
    return false;
  }

  private async fetchBatchFromWeights(
    bucket: ModelCatalogBucket,
    adapter: InferenceEngine,
    count: number
  ): Promise<RawCatalogItem[]> {
    bucket.isGenerating = true;
    const accents: Array<'gold' | 'blue' | 'violet'> = ['gold', 'blue', 'violet'];
    const seedThemes = [
      'obscure musical instruments, cult albums, lost films, and studio innovations',
      'ancient engineering marvels, lost cities, strange maps, and vanished libraries',
      'eccentric scientists, forgotten math puzzles, optical inventions, and early computers',
      'undeciphered scripts, apocryphal treatises, paradoxes, and historical mysteries',
      'rare architectural wonders, maritime legends, botanical curiosities, and alchemical craft',
    ];
    const theme = seedThemes[Math.floor(Math.random() * seedThemes.length)];

    const prompt =
      `List ${count} specific, fascinating, real-world subjects spanning ${theme}.\n` +
      `Format each line strictly as: Title | Short Category\n` +
      `Example:\nOndes Martenot | Electronic Music\n` +
      `1. `;

    try {
      const res = await adapter.completeWithLogprobs(prompt, {
        maxTokens: count * 18,
        temperature: 1.05,
        topP: 0.94,
        stop: ['\n\n\n'],
      });

      const lines = res.text.split('\n');
      const fresh: RawCatalogItem[] = [];

      for (const line of lines) {
        const cleaned = line.replace(/^\s*\d+[.)]\s*/, '').trim();
        if (!cleaned.includes('|')) continue;
        const [rawTitle, rawDomain] = cleaned.split('|').map((s) => s.trim());
        if (!rawTitle || rawTitle.length < 4 || rawTitle.length > 48) continue;
        const key = rawTitle.toLowerCase();
        if (bucket.seen.has(key)) continue;

        bucket.seen.add(key);
        fresh.push({
          title: rawTitle,
          domain: (rawDomain || 'Archive').slice(0, 26),
          accent: accents[(bucket.entries.length + fresh.length) % accents.length],
        });
      }

      return fresh;
    } catch {
      return [];
    } finally {
      bucket.isGenerating = false;
    }
  }
}

export const infiniteCatalog = new InfiniteCatalog();
