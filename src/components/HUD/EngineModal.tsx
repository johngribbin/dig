import { useState } from 'react';
import type { Artifact, Binder } from '../../core/types';
import { exportBinderToMarkdown } from '../../core/vault/vaultStore';
import {
  AudioWaveIcon,
  CheckHairlineIcon,
  ChevronDownIcon,
  CloseHairlineIcon,
  ExportArrowIcon,
} from '../Icons';

export interface LocalModelOption {
  id: string;
  label: string;
  url: string;
  ready: boolean;
  modelName?: string;
}

interface EngineModalProps {
  isOpen: boolean;
  models: LocalModelOption[];
  activeModelId: string;
  snapshotTopicCount?: number;
  bookmarkBinder: Binder | null;
  bookmarkedArtifacts: Artifact[];
  allArtifacts: Artifact[];
  onClose: () => void;
  onSelectModel: (id: string) => void;
  onSelectBookmark: (artifact: Artifact) => void;
  onRemoveBookmark: (artifactId: string) => void;
  onListenBookmarks: () => void;
}

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function EngineModal({
  isOpen,
  models,
  activeModelId,
  snapshotTopicCount = 0,
  bookmarkBinder,
  bookmarkedArtifacts,
  allArtifacts,
  onClose,
  onSelectModel,
  onSelectBookmark,
  onRemoveBookmark,
  onListenBookmarks,
}: EngineModalProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  if (!isOpen) return null;

  const activeModel =
    models.find((m) => m.id === activeModelId) ?? models[0];

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-[#040714]/45 backdrop-blur-xs"
      onClick={() => {
        setDropdownOpen(false);
        onClose();
      }}
    >
      <aside
        className="glass-panel glass-panel-mobile-full m-0 flex h-dvh w-full flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#f4efe4] md:m-5 md:h-auto md:w-[380px] md:max-w-[calc(100vw-2.5rem)] md:rounded-2xl md:p-6"
        onClick={(e) => {
          e.stopPropagation();
          if (dropdownOpen) setDropdownOpen(false);
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4">
          <h2 className="font-serif-editorial text-[24px] font-medium text-[#fffcf5]">
            Settings
          </h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/6 text-[#d5dff2] transition hover:bg-white/12 hover:text-white md:h-auto md:w-auto md:rounded-lg md:border-0 md:bg-transparent md:p-1.5 md:text-[#b4c2de]"
            aria-label="Close settings"
          >
            <CloseHairlineIcon className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Custom Frosted-Glass Model Dropdown (crisp ivory text, zero OS select glitches) */}
        <div className="border-b border-white/12 pb-5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-[0.18em] text-[#a9b6d4] uppercase">
              Model
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-[#c2cde3]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeModel?.ready ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {activeModel?.ready ? 'Ready' : 'Offline'}
            </span>
          </div>

          <div
            className="relative mt-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-white/18 bg-[#0b122b]/80 px-3.5 py-2.5 text-left text-[13px] font-medium text-[#fffaf0] transition hover:border-[#e6cb91]/55 focus:border-[#e6cb91]/70 focus:outline-none"
            >
              <span className="truncate">{activeModel?.label}</span>
              <ChevronDownIcon
                className={`ml-2 h-3.5 w-3.5 shrink-0 text-[#c9d4eb] transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-[#e6cb91]/35 bg-[#0c1430]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                {models.map((m) => {
                  const selected = m.id === activeModelId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectModel(m.id);
                        setDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${
                        selected
                          ? 'bg-[#e6cb91]/20 font-medium text-[#fff8e6]'
                          : 'text-[#e4ecfb] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            m.ready ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        <span className="truncate">
                          {m.label}
                          {m.ready ? '' : ' (Offline)'}
                        </span>
                      </span>
                      {selected && (
                        <CheckHairlineIcon className="h-3.5 w-3.5 shrink-0 text-[#f0d494]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeModelId === 'showcase' && (
            <p className="mt-2.5 text-[11px] leading-relaxed text-[#a9b6d4]">
              Browsing {snapshotTopicCount || 38} pre-probed Qwen4-35B-A3B entries with real token probabilities.{' '}
              <a
                href="https://github.com/johngribbin/dig"
                target="_blank"
                rel="noreferrer"
                className="text-[#f0d494] underline decoration-[#f0d494]/40 underline-offset-2 hover:text-[#fff6df]"
              >
                Run locally with llama.cpp
              </a>{' '}
              for any topic.
            </p>
          )}
        </div>

        {/* 2. Bookmarks List */}
        <div className="mt-5 flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium tracking-[0.18em] text-[#a9b6d4] uppercase">
              Bookmarks ({bookmarkedArtifacts.length})
            </span>

            {bookmarkedArtifacts.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    onClose();
                    onListenBookmarks();
                  }}
                  className="flex items-center gap-1 rounded-lg border border-[#a4d2ff]/35 bg-[#a4d2ff]/12 px-2 py-1 text-[11px] font-medium text-[#e0f1ff] transition hover:bg-[#a4d2ff]/22"
                  title="Listen to all bookmarks offline"
                >
                  <AudioWaveIcon className="h-3 w-3" />
                  Listen
                </button>
                {bookmarkBinder && (
                  <button
                    onClick={() =>
                      downloadMarkdown(
                        'dig-bookmarks.md',
                        exportBinderToMarkdown(bookmarkBinder, allArtifacts)
                      )
                    }
                    className="rounded-lg border border-white/14 bg-white/6 p-1.5 text-[#c9d4eb] transition hover:bg-white/14 hover:text-white"
                    title="Export bookmarks as Markdown"
                  >
                    <ExportArrowIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
            {bookmarkedArtifacts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/14 p-6 text-center text-xs leading-relaxed text-[#a9b6d4]">
                No bookmarks yet. Click <strong className="text-[#f0d494]">Bookmark</strong> on
                any folio to save it here offline.
              </div>
            ) : (
              bookmarkedArtifacts.map((art) => (
                <div
                  key={art.id}
                  className="group flex items-start justify-between gap-2 rounded-xl border border-white/12 bg-[#0a1026]/45 p-3 transition hover:border-[#e6cb91]/45 hover:bg-[#0a1026]/65"
                >
                  <button
                    onClick={() => {
                      onSelectBookmark(art);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="font-serif-editorial truncate text-[17px] font-medium text-[#fffcf5] group-hover:text-[#fff3d2]">
                      {art.title}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-[#b9c6e0]">
                      {art.excavatedText}
                    </p>
                  </button>
                  <button
                    onClick={() => onRemoveBookmark(art.id)}
                    className="rounded p-1 text-[#8f9ec2] opacity-70 transition hover:bg-white/10 hover:text-red-200 group-hover:opacity-100"
                    title="Remove bookmark"
                  >
                    <CloseHairlineIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
