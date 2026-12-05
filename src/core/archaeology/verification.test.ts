import { describe, expect, it } from 'vitest';
import { verifyExcavation } from './verification';
import { resolveStratumForQuery } from './strata';
import { extractBranchThreads } from './wings';
import { exportBinderToMarkdown } from '../vault/vaultStore';
import { splitIntoSentences } from '../voice/voiceEngine';
import {
  decodeSnapshotTokens,
  findSnapshotTopic,
  pickSnapshotBranchThreads,
  type ArchiveSnapshot,
} from '../inference/snapshotArchive';
import type { Artifact, Binder, TokenLogprob } from '../types';

function makeUniformTokens(text: string, prob: number): TokenLogprob[] {
  const words = text.match(/\S+\s*/g) ?? [text];
  return words.map((w) => ({
    token: w,
    prob,
    logprob: Math.log(prob),
    topAlternatives: [
      { token: w, prob },
      { token: 'alt', prob: Math.max(0.01, (1 - prob) * 0.5) },
    ],
  }));
}

describe('VerificationEngine (PPL / zlib / Min-K% Prob)', () => {
  it('classifies high-complexity, high-probability passages as verbatim relics', () => {
    const text =
      'Gallia est omnis divisa in partes tres, quarum unam incolunt Belgae, aliam Aquitani, tertiam qui ipsorum lingua Celtae appellantur.';
    const tokens = makeUniformTokens(text, 0.91);
    const metrics = verifyExcavation(text, tokens);

    expect(metrics.tier).toBe('verbatim');
    expect(metrics.compositeScore).toBeGreaterThanOrEqual(80);
    expect(metrics.perplexity).toBeLessThan(1.3);
    expect(metrics.zlibRatio).toBeGreaterThan(0.5);
  });

  it('rejects low-PPL repetitive degenerate loops via zlib compression ratio', () => {
    const loop = Array(40).fill('the roman empire ').join('');
    const tokens = makeUniformTokens(loop, 0.99);
    const metrics = verifyExcavation(loop, tokens);

    expect(metrics.zlibRatio).toBeLessThan(0.36);
    expect(metrics.tier).toBe('speculative');
  });

  it('flags low-probability high-perplexity sequences as speculative drift', () => {
    const text =
      'An uncertain synthetic conjecture about obscure chronological registers with steep probability cliffs across proper nouns.';
    const tokens = makeUniformTokens(text, 0.14);
    const metrics = verifyExcavation(text, tokens);

    expect(metrics.tier).toBe('speculative');
    expect(metrics.compositeScore).toBeLessThan(45);
    expect(metrics.minKProb).toBeCloseTo(0.14, 2);
  });
});

describe('SpatialStratumMapper', () => {
  it('maps historical figures and years to the right corridor sectors', () => {
    expect(resolveStratumForQuery('Julius Caesar Rubicon').id).toBe('antiquity');
    expect(resolveStratumForQuery('Ibn Khaldun Muqaddimah').id).toBe('medieval');
    expect(resolveStratumForQuery('Galileo 1610').id).toBe('renaissance');
    expect(resolveStratumForQuery('Ada Lovelace Analytical Engine').id).toBe('enlightenment');
    expect(resolveStratumForQuery('Jorge Luis Borges Library of Babel').id).toBe('modern');
    expect(resolveStratumForQuery('Voynich Manuscript cipher').id).toBe('esoterica');
  });
});

describe('Vault Markdown Export & Sentence Segmentation', () => {
  it('exports a binder with artifact metadata and passage text', () => {
    const passage =
      'Gallia est omnis divisa in partes tres, quarum unam incolunt Belgae.';
    const tokens = makeUniformTokens(passage, 0.91);
    const sample: Artifact = {
      id: 'art-caesar-1',
      folioCode: 'I-0001',
      title: 'Commentarii de Bello Gallico',
      era: '18m · Overview',
      stratumId: 'antiquity',
      sectorCode: 'DEPTH 18m',
      promptPrefix: 'Concise English encyclopedia article on Julius Caesar.',
      excavatedText: passage,
      tokens,
      metrics: verifyExcavation(passage, tokens),
      modelName: 'Qwen4-35B-A3B-Q4_K_M',
      engineKind: 'llama-server',
      coords: { x: -2.75, y: 2.35, z: -18, side: 'left' },
      tags: ['caesar'],
      createdAt: Date.now(),
    };
    const binder: Binder = {
      id: 'b1',
      title: 'Bookmarks',
      subtitle: 'Saved Folios',
      artifactIds: [sample.id],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const md = exportBinderToMarkdown(binder, [sample]);
    expect(md).toContain('# Bookmarks');
    expect(md).toContain(sample.title);
    expect(md).toContain(passage);
    expect(md).toContain('Qwen4-35B-A3B-Q4_K_M');
  });

  it('splits multi-sentence passages cleanly for offline TTS', () => {
    const sentences = splitIntoSentences(
      'First sentence here. Second sentence follows! Does a third work?'
    );
    expect(sentences.length).toBe(3);
  });

  it('extracts clickable rabbit-hole threads while excluding the current topic', () => {
    const text =
      'Radiohead drew heavily on Olivier Messiaen and the Ondes Martenot during the recording of "Kid A" alongside Nigel Godrich.';
    const threads = extractBranchThreads(text, 'Radiohead');
    expect(threads).toContain('Kid A');
    expect(threads).toContain('Olivier Messiaen');
    expect(threads).toContain('Ondes Martenot');
    expect(threads.some((t) => t.toLowerCase() === 'radiohead')).toBe(false);
  });

  it('resolves showcase snapshot topics, decodes probabilities, and links neighbor threads', () => {
    const snapshot: ArchiveSnapshot = {
      version: 1,
      modelName: 'Qwen4-35B-A3B-Q4_K_M',
      generatedAt: '2026-12-05',
      topics: [
        {
          title: 'Ondes Martenot',
          domain: 'Electronic Music',
          accent: 'blue',
          lenses: {
            chronicle: {
              t: 'Ondes Martenot is an early electronic instrument used alongside Delia Derbyshire in studio experiments.',
              p: [['Ondes', 92], [' Martenot', 96], [' is', 88]],
            },
            primary: { t: 'Quote text.', p: [['Quote', 80]] },
            roots: { t: 'Influences text.', p: [['Influences', 75]] },
            marginalia: { t: 'Lore text.', p: [['Lore', 70]] },
          },
        },
        {
          title: 'Delia Derbyshire',
          domain: 'Electronic Music',
          accent: 'blue',
          lenses: {
            chronicle: { t: 'Delia Derbyshire pioneered tape-loop electronic music.', p: [['Delia', 95]] },
            primary: { t: 'Quote.', p: [['Quote', 80]] },
            roots: { t: 'Roots.', p: [['Roots', 75]] },
            marginalia: { t: 'Lore.', p: [['Lore', 70]] },
          },
        },
      ],
    };

    const match = findSnapshotTopic(snapshot, 'ondes');
    expect(match.exact).toBe(true);
    expect(match.topic.title).toBe('Ondes Martenot');

    const decoded = decodeSnapshotTokens(match.topic.lenses.chronicle.p);
    expect(decoded[0].prob).toBeCloseTo(0.92, 2);

    const threads = pickSnapshotBranchThreads(
      match.topic,
      match.topic.lenses.chronicle.t,
      snapshot
    );
    expect(threads).toContain('Delia Derbyshire');
  });
});
