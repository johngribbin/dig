import { useState } from 'react';
import type { Artifact, Binder } from '../../core/types';
import {
  exportBinderToJson,
  exportBinderToMarkdown,
} from '../../core/vault/vaultStore';
import {
  AudioWaveIcon,
  CloseHairlineIcon,
  ExportArrowIcon,
  FolioStackIcon,
  PlusHairlineIcon,
  TrashHairlineIcon,
} from '../Icons';

interface ResearchBankDrawerProps {
  isOpen: boolean;
  binders: Binder[];
  artifacts: Artifact[];
  onClose: () => void;
  onCreateBinder: (title: string, subtitle: string) => void;
  onDeleteBinder: (binderId: string) => void;
  onRemoveArtifact: (binderId: string, artifactId: string) => void;
  onUpdateNote: (binderId: string, artifactId: string, note: string) => void;
  onSelectArtifact: (artifact: Artifact) => void;
  onListenBinder: (binder: Binder, items: Artifact[]) => void;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ResearchBankDrawer({
  isOpen,
  binders,
  artifacts,
  onClose,
  onCreateBinder,
  onDeleteBinder,
  onRemoveArtifact,
  onUpdateNote,
  onSelectArtifact,
  onListenBinder,
}: ResearchBankDrawerProps) {
  const [selectedBinderId, setSelectedBinderId] = useState<string>(
    binders[0]?.id ?? ''
  );
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  if (!isOpen) return null;

  const activeBinder =
    binders.find((b) => b.id === selectedBinderId) ?? binders[0] ?? null;

  const artifactMap = new Map(artifacts.map((a) => [a.id, a]));
  const binderArtifacts = activeBinder
    ? activeBinder.artifactIds
        .map((id) => artifactMap.get(id))
        .filter((a): a is Artifact => Boolean(a))
    : [];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateBinder(newTitle.trim(), newSubtitle.trim() || 'Offline Curriculum');
    setNewTitle('');
    setNewSubtitle('');
    setShowNewForm(false);
  };

  return (
    <aside className="glass-panel fixed left-6 top-20 bottom-20 z-30 flex w-[430px] max-w-[calc(100vw-3rem)] flex-col rounded-2xl p-6 text-[#f4efe4]">
      <div className="flex items-center justify-between border-b border-[#e6cb91]/20 pb-4">
        <div className="flex items-center gap-3">
          <FolioStackIcon className="h-4 w-4 text-[#e6cb91]" />
          <div>
            <h2 className="font-serif-editorial text-[21px] font-medium leading-tight text-[#fffcf5]">
              Saved Collections
            </h2>
            <p className="text-[10px] font-medium tracking-[0.16em] text-[#b4c2de] uppercase">
              Stored Locally Offline
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-[#b4c2de] transition hover:bg-white/10 hover:text-white"
        >
          <CloseHairlineIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Binder Tabs */}
      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
        {binders.map((b) => (
          <button
            key={b.id}
            onClick={() => setSelectedBinderId(b.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              activeBinder?.id === b.id
                ? 'border border-[#e6cb91]/55 bg-[#e6cb91]/18 text-[#fff7e2]'
                : 'border border-white/14 bg-white/6 text-[#c9d4eb] hover:bg-white/12'
            }`}
          >
            {b.title}{' '}
            <span className="tabular-nums-ui opacity-70">({b.artifactIds.length})</span>
          </button>
        ))}

        <button
          onClick={() => setShowNewForm((v) => !v)}
          className="flex items-center gap-1 rounded-lg border border-dashed border-[#e6cb91]/45 px-2.5 py-1.5 text-xs font-medium text-[#f0d494] transition hover:bg-[#e6cb91]/12"
        >
          <PlusHairlineIcon className="h-3.5 w-3.5" />
          New
        </button>
      </div>

      {/* New Binder Form */}
      {showNewForm && (
        <form
          onSubmit={handleCreate}
          className="mt-3 space-y-2 rounded-xl border border-[#e6cb91]/28 bg-[#090f24]/60 p-3"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g. Curriculum of Julius Caesar"
            className="w-full rounded-lg border border-white/16 bg-white/6 px-3 py-1.5 text-xs text-white placeholder-[#8c9cc0] focus:border-[#e6cb91]/60 focus:outline-none"
          />
          <input
            type="text"
            value={newSubtitle}
            onChange={(e) => setNewSubtitle(e.target.value)}
            placeholder="Subtitle or syllabus focus (optional)"
            className="w-full rounded-lg border border-white/16 bg-white/6 px-3 py-1.5 text-xs text-white placeholder-[#8c9cc0] focus:border-[#e6cb91]/60 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-[#b4c2de] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#e6cb91]/25 px-3 py-1 text-xs font-medium text-[#fff7e2] ring-1 ring-[#e6cb91]/50 hover:bg-[#e6cb91]/35"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {/* Active Binder Content */}
      {activeBinder ? (
        <div className="mt-4 flex flex-1 flex-col overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-serif-editorial text-[24px] font-medium leading-tight text-[#fffcf5]">
                {activeBinder.title}
              </h3>
              <p className="mt-0.5 text-xs text-[#b4c2de]">
                {activeBinder.subtitle}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => onListenBinder(activeBinder, binderArtifacts)}
                disabled={binderArtifacts.length === 0}
                title="Play full binder as offline audiobook"
                className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#a4d2ff]/35 bg-[#a4d2ff]/14 px-2.5 py-1.5 text-xs font-medium text-[#e0f1ff] transition hover:bg-[#a4d2ff]/24 disabled:opacity-40"
              >
                <AudioWaveIcon className="h-3.5 w-3.5" />
                Play All
              </button>
              <button
                onClick={() =>
                  downloadFile(
                    `${activeBinder.title.toLowerCase().replace(/\s+/g, '-')}.md`,
                    exportBinderToMarkdown(activeBinder, artifacts),
                    'text/markdown'
                  )
                }
                title="Export Markdown"
                className="flex items-center gap-1 rounded-lg border border-white/14 bg-white/6 px-2 py-1.5 text-[11px] font-medium text-[#d5dff2] hover:bg-white/14"
              >
                <ExportArrowIcon className="h-3.5 w-3.5" />
                MD
              </button>
              <button
                onClick={() =>
                  downloadFile(
                    `${activeBinder.title.toLowerCase().replace(/\s+/g, '-')}.json`,
                    exportBinderToJson(activeBinder, artifacts),
                    'application/json'
                  )
                }
                title="Export JSON"
                className="rounded-lg border border-white/14 bg-white/6 px-2 py-1.5 text-[11px] font-medium text-[#d5dff2] hover:bg-white/14"
              >
                JSON
              </button>
              {binders.length > 1 && (
                <button
                  onClick={() => onDeleteBinder(activeBinder.id)}
                  title="Delete Binder"
                  className="rounded-lg border border-white/10 p-1.5 text-[#a9b6d4] hover:bg-red-500/20 hover:text-red-200"
                >
                  <TrashHairlineIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
            {binderArtifacts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/18 p-6 text-center text-xs leading-relaxed text-[#b4c2de]">
                Nothing saved here yet. Click any floating volume in the library
                and select <strong className="text-[#f0d494]">Save</strong> to
                add it to this collection.
              </div>
            ) : (
              binderArtifacts.map((art, idx) => (
                <div
                  key={art.id}
                  className="rounded-xl border border-[#e6cb91]/22 bg-[#0a1026]/55 p-3.5 transition hover:border-[#e6cb91]/48"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => onSelectArtifact(art)}
                      className="text-left"
                    >
                      <div className="tabular-nums-ui text-[10px] font-medium tracking-[0.14em] text-[#e6cb91] uppercase">
                        Chapter {idx + 1} · Folio {art.folioCode} ·{' '}
                        {art.metrics.compositeScore.toFixed(1)}%
                      </div>
                      <div className="font-serif-editorial mt-0.5 text-[18px] font-medium text-[#fffcf5] hover:underline">
                        {art.title}
                      </div>
                    </button>
                    <button
                      onClick={() => onRemoveArtifact(activeBinder.id, art.id)}
                      className="rounded p-1 text-[#8f9ec2] hover:bg-white/10 hover:text-red-200"
                      title="Remove from binder"
                    >
                      <CloseHairlineIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="font-serif-editorial mt-1.5 line-clamp-3 text-[15px] leading-relaxed text-[#dfd9cc]">
                    {art.excavatedText}
                  </p>

                  <textarea
                    value={activeBinder.notes[art.id] ?? ''}
                    onChange={(e) =>
                      onUpdateNote(activeBinder.id, art.id, e.target.value)
                    }
                    placeholder="Add archivist study note..."
                    rows={2}
                    className="mt-2.5 w-full resize-none rounded-lg border border-white/12 bg-black/25 px-2.5 py-1.5 text-[12px] text-[#dce5f7] placeholder-[#7f8fb3] focus:border-[#e6cb91]/45 focus:outline-none"
                  />
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="mt-8 text-center text-xs text-[#b4c2de]">
          Create your first offline research binder to begin curating.
        </div>
      )}
    </aside>
  );
}
