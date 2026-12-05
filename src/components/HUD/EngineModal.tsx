import { useState } from 'react';
import type { EngineKind, EngineStatus } from '../../core/types';
import type { WebLLMProgress } from '../../core/inference/webLlm';
import {
  CheckHairlineIcon,
  CloseHairlineIcon,
  CopyHairlineIcon,
  RefreshHairlineIcon,
} from '../Icons';

interface EngineModalProps {
  isOpen: boolean;
  activeEngine: EngineKind;
  statuses: Record<EngineKind, EngineStatus>;
  llamaUrl: string;
  webllmProgress: WebLLMProgress;
  binderCount: number;
  onOpenBank: () => void;
  onClose: () => void;
  onSelectEngine: (kind: EngineKind) => void;
  onUpdateLlamaUrl: (url: string) => void;
  onRefreshStatus: () => void;
  onLoadWebLLM: () => void;
}

const LOCAL_GGUF_CMD =
  'llama-server -m ~/Models/Qwen4-35B-A3B-GGUF/Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf --port 8080 --host 127.0.0.1 -c 4096';

export function EngineModal({
  isOpen,
  activeEngine,
  statuses,
  llamaUrl,
  webllmProgress,
  binderCount,
  onOpenBank,
  onClose,
  onSelectEngine,
  onUpdateLlamaUrl,
  onRefreshStatus,
  onLoadWebLLM,
}: EngineModalProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const llamaStatus = statuses['llama-server'];
  const webStatus = statuses.webllm;

  const cleanLocalModelName = llamaStatus.modelName
    ? llamaStatus.modelName
        .replace(/-00001-of-\d+\.gguf$/i, '')
        .replace(/\.gguf$/i, '')
    : 'Not connected';

  const copyCmd = () => {
    void navigator.clipboard.writeText(LOCAL_GGUF_CMD);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040714]/65 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-2xl p-6 text-[#f4efe4]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4">
          <h2 className="font-serif-editorial text-[24px] font-medium text-[#fffcf5]">
            Settings
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#b4c2de] transition hover:bg-white/10 hover:text-white"
          >
            <CloseHairlineIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Saved Collections */}
        <div className="flex items-center justify-between rounded-xl border border-[#e6cb91]/28 bg-[#e6cb91]/10 px-4 py-3.5">
          <div>
            <div className="text-[13px] font-medium text-[#fffaf0]">
              Saved Collections
            </div>
            <div className="mt-0.5 text-[11px] text-[#c2cde3]">
              {binderCount} {binderCount === 1 ? 'collection' : 'collections'} stored
              locally
            </div>
          </div>
          <button
            onClick={() => {
              onClose();
              onOpenBank();
            }}
            className="rounded-lg border border-[#e6cb91]/50 bg-[#e6cb91]/20 px-3.5 py-1.5 text-xs font-medium text-[#fff8e6] transition hover:bg-[#e6cb91]/32"
          >
            Open
          </button>
        </div>

        {/* Section 2: Model Picker */}
        <div className="mt-5">
          <div className="text-[10px] font-medium tracking-[0.18em] text-[#a9b6d4] uppercase">
            Model
          </div>

          <div className="mt-2 space-y-2">
            {/* Local Mac Model */}
            <div
              onClick={() => onSelectEngine('llama-server')}
              className={`flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3 transition ${
                activeEngine === 'llama-server'
                  ? 'border-[#e6cb91]/65 bg-[#e6cb91]/12'
                  : 'border-white/12 bg-white/5 hover:border-white/25'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13px] font-medium text-white">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      llamaStatus.ready ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                  />
                  <span>Local Machine</span>
                </div>
                <div className="mt-0.5 truncate pl-4 text-[11px] text-[#b9c6e0]">
                  {llamaStatus.ready ? cleanLocalModelName : 'Server offline'}
                </div>
              </div>

              {!llamaStatus.ready ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRefreshStatus();
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-lg border border-white/16 bg-white/8 px-2.5 py-1 text-[11px] text-[#e8eefb] hover:bg-white/16"
                >
                  <RefreshHairlineIcon className="h-3 w-3" />
                  Retry
                </button>
              ) : activeEngine === 'llama-server' ? (
                <span className="text-[11px] font-medium text-[#f0d494]">
                  Active
                </span>
              ) : null}
            </div>

            {/* In-Browser WebGPU Model */}
            <div
              onClick={() => onSelectEngine('webllm')}
              className={`cursor-pointer rounded-xl border px-4 py-3 transition ${
                activeEngine === 'webllm'
                  ? 'border-[#e6cb91]/65 bg-[#e6cb91]/12'
                  : 'border-white/12 bg-white/5 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[13px] font-medium text-white">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        webStatus.ready ? 'bg-emerald-400' : 'bg-[#c9a8ff]'
                      }`}
                    />
                    <span>In-Browser (WebGPU)</span>
                  </div>
                  <div className="mt-0.5 pl-4 text-[11px] text-[#b9c6e0]">
                    {webStatus.ready
                      ? 'Cached locally (~1 GB)'
                      : 'Runs offline in browser (~1 GB)'}
                  </div>
                </div>

                {!webStatus.ready ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEngine('webllm');
                      onLoadWebLLM();
                    }}
                    className="shrink-0 rounded-lg border border-white/18 bg-white/8 px-3 py-1 text-[11px] font-medium text-[#f2f5fc] hover:bg-white/16"
                  >
                    Download
                  </button>
                ) : activeEngine === 'webllm' ? (
                  <span className="text-[11px] font-medium text-[#f0d494]">
                    Active
                  </span>
                ) : null}
              </div>

              {webllmProgress.progress > 0 && webllmProgress.progress < 1 && (
                <div className="mt-2.5 pl-4">
                  <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-[#d4b8ff] transition-all"
                      style={{
                        width: `${Math.round(webllmProgress.progress * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Quiet Collapsible Advanced Server Details */}
        <div className="mt-4 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-[11px] text-[#9fb0d4] transition hover:text-white"
          >
            {showAdvanced ? 'Hide connection details' : 'Connection details'}
          </button>

          {showAdvanced && (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={llamaUrl}
                  onChange={(e) => onUpdateLlamaUrl(e.target.value)}
                  className="font-mono-tech flex-1 rounded-lg border border-white/14 bg-black/30 px-2.5 py-1.5 text-[11px] text-white focus:border-[#e6cb91]/60 focus:outline-none"
                />
                <button
                  onClick={onRefreshStatus}
                  className="rounded-lg border border-white/14 bg-white/8 px-2.5 py-1.5 text-[11px] text-[#e8eefb] hover:bg-white/16"
                >
                  Test
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5">
                <code className="font-mono-tech truncate text-[10px] text-[#c2cde3]">
                  {LOCAL_GGUF_CMD}
                </code>
                <button
                  onClick={copyCmd}
                  className="ml-2 shrink-0 text-[#e6cb91] hover:text-white"
                  title="Copy launch command"
                >
                  {copied ? (
                    <CheckHairlineIcon className="h-3.5 w-3.5" />
                  ) : (
                    <CopyHairlineIcon className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
