#!/usr/bin/env node
/**
 * Generates public/archive-snapshot.json by probing a running local llama-server
 * (http://127.0.0.1:8080) across 24 core topics + 14 linked second-hop topics
 * (38 topics × 4 lenses = 152 real passages with genuine per-token probabilities).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '../public/archive-snapshot.json');
const SERVER_URL = process.env.LLAMA_URL || 'http://127.0.0.1:8080';

const CORE_TOPICS = [
  { title: 'Antikythera Mechanism', domain: 'Ancient Engineering', accent: 'gold' },
  { title: 'Ondes Martenot', domain: 'Electronic Music', accent: 'blue' },
  { title: 'The Library of Babel', domain: 'Literature', accent: 'gold' },
  { title: 'Hildegard of Bingen Lingua Ignota', domain: 'Constructed Languages', accent: 'violet' },
  { title: 'Al-Jazari Elephant Clock', domain: 'Medieval Automata', accent: 'gold' },
  { title: 'Delia Derbyshire', domain: 'Sound Synthesis', accent: 'blue' },
  { title: 'Codex Seraphinianus', domain: 'Surrealist Books', accent: 'violet' },
  { title: 'Commentarii de Bello Gallico', domain: 'Classical Rome', accent: 'gold' },
  { title: 'Piri Reis Map of 1513', domain: 'Cartography', accent: 'gold' },
  { title: 'Benjamin Franklin Glass Armonica', domain: 'Acoustics', accent: 'blue' },
  { title: 'Byzantine Greek Fire', domain: 'Lost Chemistry', accent: 'gold' },
  { title: 'Giordano Bruno Art of Memory', domain: 'Mnemonics', accent: 'violet' },
  { title: 'Conlon Nancarrow', domain: 'Avant-Garde Music', accent: 'blue' },
  { title: 'Heron of Alexandria Aeolipile', domain: 'Ancient Steam', accent: 'gold' },
  { title: 'Ibn Khaldun Muqaddimah', domain: 'Historiography', accent: 'gold' },
  { title: 'The Voynich Manuscript', domain: 'Undeciphered Script', accent: 'violet' },
  { title: 'Sidereus Nuncius', domain: 'Astronomy', accent: 'blue' },
  { title: 'Ada Lovelace Note G', domain: 'Early Computing', accent: 'gold' },
  { title: 'Claude Shannon', domain: 'Information Theory', accent: 'blue' },
  { title: 'Nikola Tesla', domain: 'Electrical Engineering', accent: 'blue' },
  { title: 'The Enigma Machine', domain: 'Cryptography', accent: 'gold' },
  { title: 'Kowloon Walled City', domain: 'Urban History', accent: 'blue' },
  { title: 'Brian Eno Oblique Strategies', domain: 'Creative Systems', accent: 'blue' },
  { title: 'Roman Concrete', domain: 'Materials Science', accent: 'gold' },
];

const LENSES = [
  {
    id: 'chronicle',
    temperature: 0.28,
    maxTokens: 130,
    buildPrompt: (topic) =>
      `Concise English encyclopedia article on ${topic}.\n\nOverview:\n${topic} is `,
  },
  {
    id: 'primary',
    temperature: 0.22,
    maxTokens: 120,
    buildPrompt: (topic) =>
      `In English, a famous verbatim quote or primary-source passage directly associated with ${topic}:\n\n"`,
  },
  {
    id: 'roots',
    temperature: 0.45,
    maxTokens: 130,
    buildPrompt: (topic) =>
      `In English, lesser-known precursors, rare influences, and unexpected historical roots behind ${topic}:\n\n1. `,
  },
  {
    id: 'marginalia',
    temperature: 0.48,
    maxTokens: 130,
    buildPrompt: (topic) =>
      `In English, a strange behind-the-scenes story, forgotten anecdote, or surprising historical footnote from the lore of ${topic}:\n\n`,
  },
];

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

const STOP_PHRASES = new Set([
  'the', 'this', 'that', 'these', 'those', 'their', 'there', 'where', 'which',
  'while', 'when', 'with', 'from', 'into', 'about', 'after', 'before', 'during',
  'however', 'although', 'because', 'between', 'through', 'within', 'without',
  'archival', 'historical', 'cultural', 'century', 'early', 'later', 'modern',
  'first', 'second', 'third', 'notable', 'famous', 'known', 'often', 'many',
  'some', 'most', 'also', 'such', 'other', 'another', 'english', 'latin', 'book',
  'chapter', 'section', 'part', 'volume', 'note', 'text', 'quote', 'history',
  'overview', 'summary', 'introduction', 'conclusion', 'source', 'primary',
  'world', 'united states', 'new york', 'london', 'paris', 'rome', 'greece',
  'europe', 'ancient greece', 'middle ages', 'world war', 'second world war',
]);

function extractCandidateThreads(text, currentTopic) {
  const topicLower = currentTopic.toLowerCase();
  const counts = new Map();

  const add = (raw, weight) => {
    let c = raw
      .replace(/^["'“”‘’(\[]+|["'“”‘’.,;:!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (c.endsWith(')') && !c.includes('(')) c = c.slice(0, -1).trim();
    if (c.endsWith(']') && !c.includes('[')) c = c.slice(0, -1).trim();
    if (c.length < 5 || c.length > 38) return;
    if (/\d{4}/.test(c)) return;
    const lower = c.toLowerCase();
    if (lower === topicLower || topicLower.includes(lower) || lower.includes(topicLower)) return;
    if (STOP_PHRASES.has(lower)) return;
    if (c.split(/\s+/).length < 2) return; // prefer specific multi-word concepts/people/works
    counts.set(c, (counts.get(c) ?? 0) + weight);
  };

  for (const q of text.match(/["“]([^"”]{5,34})["”]/g) ?? []) {
    const inner = q.slice(1, -1).trim();
    if (inner.split(/\s+/).length >= 2 && inner.split(/\s+/).length <= 5 && /^[A-Z]/.test(inner)) {
      add(inner, 4);
    }
  }

  const multi =
    text.match(
      /\b[A-Z][a-zA-ZÀ-ÿ'-]+(?:\s+(?:of|de|von|van|al|the|and)?\s*[A-Z][a-zA-ZÀ-ÿ'-]+){1,3}\b/g
    ) ?? [];
  for (const phrase of multi) {
    add(phrase, 3);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([p]) => p);
}

async function fetchModelName() {
  try {
    const res = await fetch(`${SERVER_URL}/props`);
    if (res.ok) {
      const props = await res.json();
      const raw =
        props.model_alias ||
        props.default_generation_settings?.model ||
        'Qwen4-35B-A3B-Q4_K_M';
      return raw
        .split('/')
        .pop()
        .replace(/-00001-of-\d+\.gguf$/i, '')
        .replace(/\.gguf$/i, '');
    }
  } catch {
    // ignore
  }
  return 'Qwen4-35B-A3B-Q4_K_M';
}

async function complete(prompt, maxTokens, temperature) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${SERVER_URL}/completion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt,
        n_predict: maxTokens,
        temperature: attempt === 0 ? temperature : Math.max(0.15, temperature - 0.12),
        top_p: 0.9,
        repeat_penalty: 1.12,
        repeat_last_n: 64,
        n_probs: 2,
        cache_prompt: true,
        stop: ['\n\n\n', '"\n\n', '\n[', '</s>', '<|im_end|>', '<|endoftext|>'],
      }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    const rawProbs = data.completion_probabilities ?? [];
    const tokens = rawProbs.map((item) => {
      const tokStr = item.token ?? item.content ?? '';
      let prob = 0.5;
      if (typeof item.logprob === 'number') {
        prob = Math.exp(item.logprob);
      } else if (item.probs && item.probs.length > 0) {
        prob = Math.max(1e-6, item.probs[0].prob ?? 0.5);
      }
      // Quantize probability to integer 1..100 for ultra-compact JSON
      return [tokStr, Math.max(1, Math.min(100, Math.round(prob * 100)))];
    });

    const rawText = (data.content ?? tokens.map((t) => t[0]).join('')).trim();
    const cleaned = rawText
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^"+|"+$/g, '')
      .trim();

    if (cleaned.length >= 30 && !CJK_RE.test(cleaned)) {
      return { text: cleaned, tokens };
    }
  }
  throw new Error(`Failed clean English generation for prompt: ${prompt.slice(0, 50)}`);
}

async function probeTopic(topicMeta) {
  const lenses = {};
  for (const lens of LENSES) {
    const prompt = lens.buildPrompt(topicMeta.title);
    const { text, tokens } = await complete(prompt, lens.maxTokens, lens.temperature);
    const finalText =
      lens.id === 'chronicle' &&
      !text.toLowerCase().startsWith(topicMeta.title.toLowerCase())
        ? `${topicMeta.title} is ${text}`
        : text;
    lenses[lens.id] = {
      t: finalText,
      p: tokens,
    };
  }
  return {
    title: topicMeta.title,
    domain: topicMeta.domain,
    accent: topicMeta.accent,
    lenses,
  };
}

async function main() {
  const healthRes = await fetch(`${SERVER_URL}/health`);
  if (!healthRes.ok) {
    throw new Error(`llama-server not reachable at ${SERVER_URL}`);
  }
  const modelName = await fetchModelName();
  console.log(`Connected to ${SERVER_URL} (${modelName})`);

  const entries = [];
  const seenTitles = new Set(CORE_TOPICS.map((t) => t.title.toLowerCase()));
  const secondHopScores = new Map();

  for (let i = 0; i < CORE_TOPICS.length; i++) {
    const meta = CORE_TOPICS[i];
    process.stdout.write(`[${i + 1}/${CORE_TOPICS.length}] Probing "${meta.title}"... `);
    const entry = await probeTopic(meta);
    entries.push(entry);
    console.log('ok');

    // Collect candidate second-hop topics from this entry's passages
    const combinedText = Object.values(entry.lenses)
      .map((l) => l.t)
      .join('\n');
    for (const cand of extractCandidateThreads(combinedText, meta.title).slice(0, 4)) {
      const key = cand.toLowerCase();
      if (seenTitles.has(key)) continue;
      const existing = secondHopScores.get(key);
      if (existing) {
        existing.score += 2;
      } else {
        secondHopScores.set(key, {
          title: cand,
          domain: meta.domain,
          accent: meta.accent,
          score: 1,
        });
      }
    }
  }

  // Pick top 14 linked second-hop topics for genuine multi-hop Dig Deeper traversal
  const secondHopList = Array.from(secondHopScores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 14);

  console.log(`\nProbing ${secondHopList.length} linked second-hop topics...`);
  for (let i = 0; i < secondHopList.length; i++) {
    const meta = secondHopList[i];
    process.stdout.write(`[${i + 1}/${secondHopList.length}] Probing "${meta.title}"... `);
    try {
      const entry = await probeTopic(meta);
      entries.push(entry);
      console.log('ok');
    } catch (err) {
      console.log(`skipped (${err.message})`);
    }
  }

  const snapshot = {
    version: 1,
    modelName,
    generatedAt: new Date().toISOString().slice(0, 10),
    topics: entries,
  };

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  const json = JSON.stringify(snapshot);
  await fs.writeFile(OUT_PATH, json, 'utf8');
  console.log(
    `\nWrote ${entries.length} topics (${entries.length * 4} passages) to ${OUT_PATH} (${(
      json.length / 1024
    ).toFixed(1)} KB uncompressed)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
