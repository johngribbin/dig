import { describe, expect, it } from 'vitest';
import { verifyExcavation } from './verification';
import { resolveStratumForQuery } from './strata';
import { extractBranchThreads } from './wings';
import { exportBinderToMarkdown } from '../vault/vaultStore';
import { splitIntoSentences } from '../voice/voiceEngine';
import { createSeedArtifacts } from '../inference/demoArchive';
import type { Binder, TokenLogprob } from '../types';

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
  it('exports a binder with artifact provenance and archivist notes', () => {
    const seeds = createSeedArtifacts();
    const caesar = seeds[0];
    const binder: Binder = {
      id: 'b1',
      title: 'Curriculum of Julius Caesar',
      subtitle: 'Primary Sources',
      description: 'Offline syllabus',
      artifactIds: [caesar.id],
      notes: { [caesar.id]: 'Key opening passage.' },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const md = exportBinderToMarkdown(binder, seeds);
    expect(md).toContain('# Curriculum of Julius Caesar');
    expect(md).toContain(caesar.title);
    expect(md).toContain('Key opening passage.');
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
});
