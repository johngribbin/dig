import Dexie, { type Table } from 'dexie';
import type { Artifact, Binder } from '../types';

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
  const binderCount = await db.binders.count();
  if (binderCount === 0) {
    await db.binders.put({
      id: 'bookmarks-default',
      title: 'Bookmarks',
      subtitle: 'Saved offline volumes',
      artifactIds: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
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

export async function createBinder(
  title: string,
  subtitle = 'Saved Folios'
): Promise<Binder> {
  const binder: Binder = {
    id: `binder-${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim() || 'Bookmarks',
    subtitle: subtitle.trim(),
    artifactIds: [],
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
  binder.updatedAt = Date.now();
  await db.binders.put(binder);
  return binder;
}

export function exportBinderToMarkdown(
  binder: Binder,
  allArtifacts: Artifact[]
): string {
  const byId = new Map(allArtifacts.map((a) => [a.id, a]));
  const lines: string[] = [
    `# ${binder.title}`,
    '',
    `> Exported from **Dig** (${new Date().toISOString().slice(0, 10)})`,
    '',
    '---',
    '',
  ];

  binder.artifactIds.forEach((aid, idx) => {
    const art = byId.get(aid);
    if (!art) return;
    lines.push(`## ${idx + 1}. ${art.title}`);
    lines.push(
      `- **Confidence**: ${art.metrics.compositeScore}% (${art.metrics.tier.toUpperCase()}) · **Model**: \`${art.modelName}\``
    );
    lines.push('');
    lines.push(`> ${art.excavatedText}`);
    lines.push('');
    lines.push('---', '');
  });

  return lines.join('\n');
}
