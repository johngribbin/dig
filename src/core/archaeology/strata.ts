import type { ArtifactCoords, ProbeMode, SpatialStratum } from '../types';

export const SPATIAL_STRATA: SpatialStratum[] = [
  {
    id: 'antiquity',
    sectorCode: 'SECTOR I',
    label: 'Antiquity & Classical Mediterranean',
    era: '3000 BCE – 500 CE',
    zCenter: -18,
    accentHex: '#e8c987',
    description: 'Roman chronicles, Attic philosophy, Alexandrian fragments, and epigraphy.',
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
    zCenter: -62,
    accentHex: '#a7c8f2',
    description: 'Historiography, Silk Road travelogues, scholastic summae, and illuminated verse.',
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
    zCenter: -106,
    accentHex: '#f0d8a8',
    description: 'Natural philosophy, astronomical treatises, humanism, and early print editions.',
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
    zCenter: -150,
    accentHex: '#9bd4e8',
    description: 'Analytical engines, electromagnetic field papers, natural history, and revolutions.',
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
    zCenter: -194,
    accentHex: '#c6d8ff',
    description: '20th & 21st century culture, music, literature, information theory, and computing.',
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
    zCenter: -238,
    accentHex: '#d4b2f0',
    description: 'Unclassified ciphers, forgotten treatises, lost library catalogs, and marginalia.',
    keywords: [
      'voynich', 'alchemy', 'cipher', 'hermetic', 'esoteric', 'apocrypha', 'arcane',
      'lost', 'forgotten', 'occult', 'codex', 'manuscript', 'paracelsus', 'dee',
      'kircher', 'lull', 'ars magna', 'mystery',
    ],
  },
];

export function getStratumById(id: string): SpatialStratum {
  return SPATIAL_STRATA.find((s) => s.id === id) ?? SPATIAL_STRATA[0];
}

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

export function buildArchivalPrefix(query: string, mode: ProbeMode): string {
  const clean = query.trim();
  switch (mode) {
    case 'primary_source':
      return `The following is a verbatim historical excerpt from ${clean}:\n\n"`;
    case 'chronicle':
      return `Historical account of ${clean}:\n\nIn the contemporary chronicles, `;
    case 'encyclopedia':
      return `${clean}\n\nHistorical Overview:\n`;
    case 'bibliography':
      return `Selected primary treatises, manuscripts, and rare editions concerning ${clean}:\n1. `;
  }
}

export function computeArtifactCoords(
  stratum: SpatialStratum,
  indexInStratum: number
): ArtifactCoords {
  const side: 'left' | 'right' = indexInStratum % 2 === 0 ? 'left' : 'right';
  const pairIndex = Math.floor(indexInStratum / 2);
  const zSpread = (pairIndex % 5) * 7.5 - 14;
  const x = side === 'left' ? -4.35 : 4.35;
  const y = 1.9 + ((indexInStratum * 1.15) % 2.8);
  const z = stratum.zCenter + zSpread;
  return { x, y, z, side };
}

export function formatFolioCode(stratum: SpatialStratum, seq: number): string {
  const roman = stratum.sectorCode.replace('SECTOR ', '');
  const num = String(seq).padStart(4, '0');
  return `${roman}-${num}`;
}
