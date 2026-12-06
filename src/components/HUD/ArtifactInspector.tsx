import { useEffect, useRef, useState } from 'react';
import type { Artifact, TokenLogprob } from '../../core/types';
import {
  AudioWaveIcon,
  CheckHairlineIcon,
  CloseHairlineIcon,
  FolioStackIcon,
} from '../Icons';

interface ArtifactInspectorProps {
  artifact: Artifact;
  wingSiblings: Artifact[];
  isBookmarked: boolean;
  isExcavating: boolean;
  hasAudio?: boolean;
  previousTopic?: string | null;
  onGoBack?: () => void;
  onClose: () => void;
  onDigDeeper: (artifact: Artifact) => void;
  onFollowThread: (thread: string) => void;
  onSelectSibling: (artifact: Artifact) => void;
  onToggleBookmark: (artifact: Artifact) => void;
  onListen: (artifact: Artifact) => void;
  onListenWing: (title: string, wingItems: Artifact[]) => void;
}

const TIER_BADGE = {
  verbatim: {
    label: 'High Recall',
    classes: 'border-[#f0d494]/50 bg-[#f0d494]/14 text-[#fff1cb]',
    barColor: '#f0d494',
  },
  reconstruction: {
    label: 'Reconstructed',
    classes: 'border-[#a4d2ff]/50 bg-[#a4d2ff]/14 text-[#d6ecff]',
    barColor: '#a4d2ff',
  },
  speculative: {
    label: 'Speculative',
    classes: 'border-[#d4b0ff]/50 bg-[#d4b0ff]/14 text-[#ebd8ff]',
    barColor: '#d4b0ff',
  },
} as const;

function tokenHeatStyle(prob: number): string {
  if (prob >= 0.78)
    return 'bg-[#f0d494]/24 text-[#fffbf0] border-b border-[#f0d494]/55';
  if (prob >= 0.45)
    return 'bg-[#a4d2ff]/18 text-[#e8f3ff] border-b border-[#a4d2ff]/45';
  return 'bg-[#ec8bb3]/22 text-[#ffe0ec] border-b border-[#ec8bb3]/60';
}

export function ArtifactInspector({
  artifact,
  wingSiblings,
  isBookmarked,
  isExcavating,
  hasAudio = false,
  previousTopic,
  onGoBack,
  onClose,
  onDigDeeper,
  onFollowThread,
  onSelectSibling,
  onToggleBookmark,
  onListen,
  onListenWing,
}: ArtifactInspectorProps) {
  const [showXRay, setShowXRay] = useState(false);
  const [hoveredTok, setHoveredTok] = useState<TokenLogprob | null>(null);
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);

  // Reset scroll cleanly whenever switching folios
  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
    setHoveredTok(null);
  }, [artifact.id]);

  const tierInfo = TIER_BADGE[artifact.metrics.tier];

  const waveformBars = (() => {
    const toks = artifact.tokens;
    if (toks.length === 0) return Array(32).fill(0.4);
    const count = 34;
    const step = Math.max(1, toks.length / count);
    const bars: number[] = [];
    for (let i = 0; i < count; i++) {
      const t = toks[Math.min(toks.length - 1, Math.floor(i * step))];
      bars.push(t.prob);
    }
    return bars;
  })();

  // Display clean topic title without repeating the tab suffix when tabs are visible
  const displayTitle =
    wingSiblings.length > 1 && artifact.wingTopic
      ? artifact.wingTopic
      : artifact.title;

  return (
    <aside
      className={`glass-panel glass-panel-mobile-full fixed inset-0 z-40 flex h-dvh w-full flex-col px-5 pt-[max(1.1rem,env(safe-area-inset-top))] text-[#f4efe4] transition-all md:inset-auto md:right-6 md:top-20 md:bottom-20 md:z-20 md:h-auto md:w-[416px] md:max-w-[calc(100vw-3rem)] md:rounded-2xl md:p-6 ${
        hasAudio
          ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6'
          : 'pb-[max(1.1rem,env(safe-area-inset-bottom))] md:pb-6'
      }`}
    >
      {/* Clean Header */}
      {previousTopic && onGoBack && (
        <button
          type="button"
          onClick={onGoBack}
          className="mb-2.5 inline-flex w-fit items-center gap-1.5 py-0.5 text-[12px] font-medium text-[#b9c6e0] transition hover:text-[#fff6df] md:text-[11px]"
        >
          <span>←</span>
          <span className="max-w-[260px] truncate">{previousTopic}</span>
        </button>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium tracking-[0.18em] text-[#e6cb91] uppercase">
              {artifact.lensLabel ?? 'Folio'}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium tracking-wide ${tierInfo.classes}`}
            >
              {tierInfo.label}
            </span>
          </div>
          <h2 className="font-serif-editorial text-[24px] font-medium leading-tight text-[#fffcf5] md:text-[26px]">
            {displayTitle}
          </h2>
        </div>

        <button
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/6 text-[#d5dff2] transition hover:bg-white/12 hover:text-white md:h-auto md:w-auto md:rounded-lg md:border-0 md:bg-transparent md:p-1.5 md:text-[#c2cde3]"
          title="Close"
          aria-label="Close"
        >
          <CloseHairlineIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Clean 4-Tab Lens Switcher (Overview · Quote · Influences · Lore) */}
      {wingSiblings.length > 1 && (
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-xl border border-white/12 bg-[#0a1026]/40 p-1">
          {wingSiblings.map((sib) => {
            const active = sib.id === artifact.id;
            return (
              <button
                key={sib.id}
                onClick={() => onSelectSibling(sib)}
                className={`truncate rounded-lg px-2 py-2 text-[11px] font-medium transition md:py-1.5 ${
                  active
                    ? 'bg-[#e6cb91]/24 text-[#fff8e6] shadow-sm ring-1 ring-[#e6cb91]/45'
                    : 'text-[#b9c6e0] hover:bg-white/8 hover:text-white'
                }`}
              >
                {sib.lensLabel ?? sib.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Distraction-Free Editorial Reading Body */}
      <div
        ref={bodyScrollRef}
        className="mt-5 flex-1 select-text overflow-y-auto overscroll-contain pr-1"
      >
        {showXRay ? (
          <div>
            <div className="font-serif-editorial text-[19px] leading-[1.68] text-[#fbf7ef] md:text-[19.5px]">
              {artifact.tokens.map((tok, i) => (
                <span
                  key={i}
                  onMouseEnter={() => setHoveredTok(tok)}
                  onMouseLeave={() => setHoveredTok(null)}
                  onClick={() => setHoveredTok(tok)}
                  className={`inline cursor-pointer rounded-[2px] py-[1px] transition ${tokenHeatStyle(
                    tok.prob
                  )}`}
                >
                  {tok.token}
                </span>
              ))}
            </div>

            {/* Compact X-Ray legend & raw telemetry (only visible when Confidence X-Ray is active) */}
            <div className="mt-4 rounded-xl border border-white/12 bg-[#0a1026]/55 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[#b9c6e0]">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#f0d494]" />
                    Recall
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#a4d2ff]" />
                    Guided
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#ec8bb3]" />
                    Guess
                  </span>
                </div>
                {hoveredTok && (
                  <span className="font-mono-tech text-[11px] text-[#f5dc9f]">
                    &ldquo;{hoveredTok.token.trim()}&rdquo;{' '}
                    {(hoveredTok.prob * 100).toFixed(0)}%
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/10 pt-2.5">
                <div>
                  <div className="text-[10px] font-medium tracking-[0.14em] text-[#9fb0d4] uppercase">
                    Perplexity
                  </div>
                  <div className="font-mono-tech mt-0.5 text-[13px] text-[#fffaf0]">
                    {artifact.metrics.perplexity.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium tracking-[0.14em] text-[#9fb0d4] uppercase">
                    Min-K%
                  </div>
                  <div className="font-mono-tech mt-0.5 text-[13px] text-[#fffaf0]">
                    {(artifact.metrics.minKProb * 100).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-medium tracking-[0.14em] text-[#9fb0d4] uppercase">
                    Zlib Ratio
                  </div>
                  <div className="font-mono-tech mt-0.5 text-[13px] text-[#fffaf0]">
                    {artifact.metrics.zlibRatio.toFixed(2)}
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#c0cce4]">
                {artifact.metrics.explanation}
              </p>
            </div>
          </div>
        ) : (
          <p className="font-serif-editorial text-[20px] leading-[1.68] text-[#fcf9f2]">
            {artifact.excavatedText}
          </p>
        )}

        {/* Clickable Deeper-Dig Threads */}
        {artifact.branchThreads && artifact.branchThreads.length > 0 && (
          <div className="mt-6">
            <div className="text-[10px] font-medium tracking-[0.18em] text-[#e6cb91] uppercase">
              Dig Deeper Into
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {artifact.branchThreads.map((thread) => (
                <button
                  key={thread}
                  disabled={isExcavating}
                  onClick={() => onFollowThread(thread)}
                  className="group flex items-center gap-1 rounded-full border border-[#e6cb91]/32 bg-[#e6cb91]/10 px-2.5 py-1 text-[11px] font-medium text-[#fff4d4] transition hover:border-[#e6cb91]/70 hover:bg-[#e6cb91]/24 disabled:opacity-45"
                  title={`Dig deeper into "${thread}"`}
                >
                  <span>{thread}</span>
                  <span className="text-[#e6cb91] transition group-hover:translate-x-0.5">
                    →
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Confidence & Waveform Footer with clean Inspect switch toggle */}
      <div className="mt-4 border-t border-[#e6cb91]/24 pt-3.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-[10px] font-medium tracking-[0.18em] text-[#b9c6e0] uppercase">
              Confidence
            </div>
            <div className="tabular-nums-ui mt-0.5 text-[32px] font-light leading-none tracking-tight text-[#fffcf5]">
              {artifact.metrics.compositeScore.toFixed(1)}
              <span className="ml-0.5 text-[19px] font-normal text-[#e6cb91]">%</span>
            </div>
            <div className="mt-1 max-w-[165px] truncate text-[10px] tracking-wide text-[#9fb0d4]">
              {artifact.modelName
                .replace(/-00001-of-\d+\.gguf$/i, '')
                .replace(/\.gguf$/i, '')}
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            {/* Crisp pill switch toggle for Inspect (heatmap + raw stats) */}
            <button
              type="button"
              role="switch"
              aria-checked={showXRay}
              onClick={() => setShowXRay((v) => !v)}
              className="flex items-center gap-2 text-[11px] font-medium text-[#c9d4eb] transition hover:text-white"
            >
              <span>Inspect</span>
              <span
                className={`relative inline-flex h-[18px] w-8 items-center rounded-full border transition-colors ${
                  showXRay
                    ? 'border-[#e6cb91]/70 bg-[#e6cb91]/35'
                    : 'border-white/20 bg-white/10'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full transition-transform ${
                    showXRay
                      ? 'translate-x-[15px] bg-[#fff5d6]'
                      : 'translate-x-[2px] bg-[#b9c6e0]'
                  }`}
                />
              </span>
            </button>

            <svg
              viewBox="0 0 170 28"
              className="h-7 w-40 overflow-visible"
              aria-label="Token probability waveform"
            >
              {waveformBars.map((p, idx) => {
                const h = Math.max(3, p * 26);
                const x = idx * 5;
                const y = 14 - h / 2;
                return (
                  <rect
                    key={idx}
                    x={x}
                    y={y}
                    width={2.2}
                    height={h}
                    rx={1.1}
                    fill={tierInfo.barColor}
                    fillOpacity={0.35 + p * 0.65}
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="relative mt-3 grid grid-cols-3 gap-2">
          <button
            onClick={() => onDigDeeper(artifact)}
            disabled={isExcavating}
            className="flex min-h-[42px] items-center justify-center rounded-xl border border-[#e6cb91]/42 bg-[#e6cb91]/16 px-2.5 py-2 text-[12px] font-medium text-[#fff5db] transition hover:bg-[#e6cb91]/26 disabled:opacity-50 md:min-h-0 md:px-3"
          >
            {isExcavating ? 'Digging…' : 'Dig Deeper'}
          </button>

          <button
            onClick={() => onToggleBookmark(artifact)}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[12px] font-medium transition md:min-h-0 md:px-3 ${
              isBookmarked
                ? 'border-[#e6cb91]/55 bg-[#e6cb91]/20 text-[#fff6df]'
                : 'border-white/18 bg-white/8 text-[#f2f5fc] hover:bg-white/16'
            }`}
          >
            {isBookmarked ? (
              <>
                <CheckHairlineIcon className="h-3.5 w-3.5 shrink-0 text-[#f0d494]" />
                <span className="truncate">Saved</span>
              </>
            ) : (
              <>
                <FolioStackIcon className="h-3.5 w-3.5 shrink-0 text-[#e6cb91]" />
                <span className="truncate">Bookmark</span>
              </>
            )}
          </button>

          <button
            onClick={() =>
              wingSiblings.length > 1
                ? onListenWing(
                    artifact.wingTopic ?? artifact.title,
                    wingSiblings
                  )
                : onListen(artifact)
            }
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#a4d2ff]/35 bg-[#a4d2ff]/12 px-2.5 py-2 text-[12px] font-medium text-[#e0f1ff] transition hover:bg-[#a4d2ff]/22 md:min-h-0 md:px-3"
          >
            <AudioWaveIcon className="h-3.5 w-3.5 shrink-0 text-[#a4d2ff]" />
            <span>Listen</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
