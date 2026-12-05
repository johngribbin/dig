import Dexie, { type Table } from 'dexie';
import type { Artifact, Binder } from '../types';
import { createSeedArtifacts } from '../inference/demoArchive';

class DigDatabase extends Dexie {
  artifacts!: Table<Artifact, string>;
  binders!: Table<Binder, string>;

  constructor() {
    super('dig-local-archive-v1');
    this.version(1).stores({
      artifacts: 'id, stratumId, folioCode, createdAt',
      binders: 'id, title, updatedAt',
    });
  }
}

export const db = new DigDatabase();

export async function initializeVault(): Promise<{
  artifacts: Artifact[];
  binders: Binder[];
}> {
  const existingCount = await db.artifacts.count();
  if (existingCount === 0) {
    const seeds = createSeedArtifacts();
    await db.artifacts.bulkPut(seeds);

    const starterBinder: Binder = {
      id: 'binder-julius-caesar',
      title: 'Curriculum of Julius Caesar',
      subtitle: 'Late Roman Republic · Primary Sources & Strategy',
      description:
        'Curated offline study binder tracing Caesar from the Gallic campaigns to the crossing of the Rubicon.',
      artifactIds: ['relic-caesar-gallia', 'relic-caesar-rubicon'],
      notes: {
        'relic-caesar-gallia':
          'Opening ethnographic geography of Gaul — high verbatim memorization across open-weight base models.',
        'relic-caesar-rubicon':
          'Suetonius narrative of 49 BCE; compare with Plutarch and Lucan in future probes.',
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.binders.put(starterBinder);
  }

  const [artifacts, binders] = await Promise.all([
    db.artifacts.orderBy('createdAt').reverse().toArray(),
    db.binders.orderBy('updatedAt').reverse().toArray(),
  ]);

  return { artifacts, binders };
}

export async function saveArtifact(artifact: Artifact): Promise<void> {
  await db.artifacts.put(artifact);
}

export async function deleteArtifact(id: string): Promise<void> {
  await db.artifacts.delete(id);
  const binders = await db.binders.toArray();
  for (const b of binders) {
    if (b.artifactIds.includes(id)) {
      b.artifactIds = b.artifactIds.filter((aid) => aid !== id);
      delete b.notes[id];
      b.updatedAt = Date.now();
      await db.binders.put(b);
    }
  }
}

export async function createBinder(
  title: string,
  subtitle = 'Offline Research Collection',
  description = ''
): Promise<Binder> {
  const binder: Binder = {
    id: `binder-${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim() || 'Untitled Binder',
    subtitle: subtitle.trim(),
    description: description.trim(),
    artifactIds: [],
    notes: {},
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await db.binders.put(binder);
  return binder;
}

export async function addArtifactToBinder(
  binderId: string,
  artifactId: string
): Promise<Binder | undefined> {
  const binder = await db.binders.get(binderId);
  if (!binder) return undefined;
  if (!binder.artifactIds.includes(artifactId)) {
    binder.artifactIds = [...binder.artifactIds, artifactId];
    binder.updatedAt = Date.now();
    await db.binders.put(binder);
  }
  return binder;
}

export async function removeArtifactFromBinder(
  binderId: string,
  artifactId: string
): Promise<Binder | undefined> {
  const binder = await db.binders.get(binderId);
  if (!binder) return undefined;
  binder.artifactIds = binder.artifactIds.filter((id) => id !== artifactId);
  delete binder.notes[artifactId];
  binder.updatedAt = Date.now();
  await db.binders.put(binder);
  return binder;
}

export async function updateBinderNote(
  binderId: string,
  artifactId: string,
  note: string
): Promise<Binder | undefined> {
  const binder = await db.binders.get(binderId);
  if (!binder) return undefined;
  binder.notes = { ...binder.notes, [artifactId]: note };
  binder.updatedAt = Date.now();
  await db.binders.put(binder);
  return binder;
}

export async function deleteBinder(binderId: string): Promise<void> {
  await db.binders.delete(binderId);
}

export function exportBinderToMarkdown(
  binder: Binder,
  allArtifacts: Artifact[]
): string {
  const byId = new Map(allArtifacts.map((a) => [a.id, a]));
  const lines: string[] = [
    `# ${binder.title}`,
    binder.subtitle ? `*${binder.subtitle}*` : '',
    '',
    binder.description || '',
    '',
    `> Exported from **Dig** Local Model Archaeology Archive (${new Date().toISOString().slice(0, 10)})`,
    '',
    '---',
    '',
  ];

  binder.artifactIds.forEach((aid, idx) => {
    const art = byId.get(aid);
    if (!art) return;
    lines.push(`## ${idx + 1}. ${art.title}`);
    lines.push(
      `- **Folio**: \`${art.folioCode}\` · **Era**: ${art.era} · **Confidence**: ${art.metrics.compositeScore}% (${art.metrics.tier.toUpperCase()})`
    );
    lines.push(
      `- **Model Provenance**: \`${art.modelName}\` · PPL \`${art.metrics.perplexity}\` · Min-K% \`${(art.metrics.minKProb * 100).toFixed(1)}%\` · Zlib Ratio \`${art.metrics.zlibRatio}\``
    );
    lines.push('');
    lines.push(`> ${art.excavatedText}`);
    lines.push('');
    const note = binder.notes[aid];
    if (note) {
      lines.push(`**Archivist Note**: ${note}`);
      lines.push('');
    }
    lines.push('---', '');
  });

  return lines.filter((l) => l !== undefined).join('\n');
}

export function exportBinderToJson(
  binder: Binder,
  allArtifacts: Artifact[]
): string {
  const byId = new Map(allArtifacts.map((a) => [a.id, a]));
  const items = binder.artifactIds
    .map((id) => byId.get(id))
    .filter((a): a is Artifact => Boolean(a));
  return JSON.stringify({ binder, artifacts: items }, null, 2);
}
