import type { SpatialStratum } from '../types';

export const SPATIAL_STRATA: SpatialStratum[] = [
  {
    id: 'antiquity',
    sectorCode: 'SECTOR I',
    label: 'Antiquity & Classical Mediterranean',
    era: '3000 BCE – 500 CE',
    keywords: [
      'caesar', 'julius', 'rome', 'roman', 'gaul', 'gallico', 'cicero', 'seneca',
      'marcus', 'aurelius', 'alexandria', 'plato', 'aristotle', 'heraclitus',
      'homer', 'virgil', 'lucretius', 'antiquity', 'bce', 'greek', 'latin', 'sparta', 'athens',
    ],
  },
  {
    id: 'medieval',
    sectorCode: 'SECTOR II',
    label: 'Medieval & Scholastic Folios',
    era: '500 – 1400 CE',
    keywords: [
      'medieval', 'ibn', 'khaldun', 'muqaddimah', 'dante', 'aquinas', 'hildegard',
      'chaucer', 'byzantine', 'baghdad', 'silk road', 'marco polo', 'magna carta',
      'crusade', 'scholastic', 'avicenna', 'averroes', 'al-khwarizmi',
    ],
  },
  {
    id: 'renaissance',
    sectorCode: 'SECTOR III',
    label: 'Renaissance & Early Modern',
    era: '1400 – 1750',
    keywords: [
      'renaissance', 'galileo', 'sidereus', 'machiavelli', 'montaigne', 'spinoza',
      'newton', 'principia', 'kepler', 'copernicus', 'shakespeare', 'bacon', 'descartes',
      'da vinci', 'leonardo', 'gutenberg', 'florence', 'venice', 'reformation',
    ],
  },
  {
    id: 'enlightenment',
    sectorCode: 'SECTOR IV',
    label: 'Enlightenment & Industrial Age',
    era: '1750 – 1900',
    keywords: [
      'enlightenment', 'lovelace', 'ada', 'babbage', 'darwin', 'maxwell', 'faraday',
      'shelley', 'kant', 'hume', 'voltaire', 'rousseau', 'franklin', 'jefferson',
      'victorian', 'industrial', '1800', '1776', '1789', 'steam', 'telegraph',
    ],
  },
  {
    id: 'modern',
    sectorCode: 'SECTOR V',
    label: 'Modern & Contemporary',
    era: '1900 – Present',
    keywords: [
      'borges', 'babel', 'library', 'shannon', 'turing', 'feynman', 'wiener',
      'cybernetics', 'engelbart', 'bush', 'memex', 'einstein', 'von neumann',
      'godel', 'wittgenstein', 'modern', '1948', '1950', 'computing', 'information',
      'radiohead', 'beatles', 'music', 'album', 'band', 'film', 'cinema', 'internet',
      'computer', 'jazz', 'rock', 'punk', 'electronic', 'novel', 'contemporary',
    ],
  },
  {
    id: 'esoterica',
    sectorCode: 'SECTOR VI',
    label: 'Esoterica & Marginalia',
    era: 'Cross-Era Apocrypha',
    keywords: [
      'voynich', 'alchemy', 'cipher', 'hermetic', 'esoteric', 'apocrypha', 'arcane',
      'lost', 'forgotten', 'occult', 'codex', 'manuscript', 'paracelsus', 'dee',
      'kircher', 'lull', 'ars magna', 'mystery',
    ],
  },
];

export function resolveStratumForQuery(query: string): SpatialStratum {
  const lower = query.toLowerCase();

  // Direct keyword match scoring
  let best = SPATIAL_STRATA[0];
  let bestHits = 0;

  for (const stratum of SPATIAL_STRATA) {
    let hits = 0;
    for (const kw of stratum.keywords) {
      if (lower.includes(kw)) {
        hits += kw.length > 5 ? 2 : 1;
      }
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = stratum;
    }
  }

  if (bestHits > 0) return best;

  // Chronological year heuristic
  const bceMatch = lower.match(/(\d{1,4})\s*b\.?c\.?e?/);
  if (bceMatch) return SPATIAL_STRATA[0];

  const yearMatch = lower.match(/\b(1\d{3}|20\d{2}|[5-9]\d{2})\b/);
  if (yearMatch) {
    const yr = parseInt(yearMatch[1], 10);
    if (yr < 500) return SPATIAL_STRATA[0];
    if (yr < 1400) return SPATIAL_STRATA[1];
    if (yr < 1750) return SPATIAL_STRATA[2];
    if (yr < 1900) return SPATIAL_STRATA[3];
    return SPATIAL_STRATA[4];
  }

  // Default unclassified queries cleanly to Modern & Contemporary (Sector V)
  // rather than randomly hashing them into unrelated historical eras like Esoterica.
  return SPATIAL_STRATA[4];
}

export function formatFolioCode(stratum: SpatialStratum, seq: number): string {
  const roman = stratum.sectorCode.replace('SECTOR ', '');
  const num = String(seq).padStart(4, '0');
  return `${roman}-${num}`;
}
