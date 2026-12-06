import type { VoiceState } from '../../core/voice/voiceEngine';
import {
  AudioWaveIcon,
  PauseBarsIcon,
  PlayTriangleIcon,
  SkipNextIcon,
  SkipPrevIcon,
  StopSquareIcon,
} from '../Icons';

interface AudiobookBarProps {
  voice: VoiceState;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSetSpeed: (speed: number) => void;
}

const SPEEDS = [0.85, 1.0, 1.25, 1.5];

export function AudiobookBar({
  voice,
  onTogglePlay,
  onStop,
  onPrev,
  onNext,
  onSetSpeed,
}: AudiobookBarProps) {
  if (voice.sentences.length === 0) return null;

  const currentSentence = voice.sentences[voice.currentIndex] ?? '';

  return (
    <div className="glass-panel fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex w-[680px] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[#f4efe4] md:bottom-5 md:max-w-[calc(100vw-2rem)] md:gap-4 md:px-4 md:py-3">
      <div className="flex shrink-0 items-center gap-0.5 md:gap-1">
        <button
          onClick={onPrev}
          disabled={voice.currentIndex === 0}
          className="hidden rounded-lg p-1.5 text-[#c2cde3] hover:bg-white/10 hover:text-white disabled:opacity-30 sm:block"
          title="Previous sentence"
        >
          <SkipPrevIcon className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onTogglePlay}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e6cb91]/55 bg-[#e6cb91]/20 text-[#fff8e6] transition hover:bg-[#e6cb91]/32"
          title={voice.isPlaying ? 'Pause' : 'Play'}
        >
          {voice.isPlaying ? (
            <PauseBarsIcon className="h-3.5 w-3.5" />
          ) : (
            <PlayTriangleIcon className="h-3.5 w-3.5 translate-x-[0.5px]" />
          )}
        </button>

        <button
          onClick={onNext}
          disabled={voice.currentIndex >= voice.sentences.length - 1}
          className="hidden rounded-lg p-1.5 text-[#c2cde3] hover:bg-white/10 hover:text-white disabled:opacity-30 sm:block"
          title="Next sentence"
        >
          <SkipNextIcon className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onStop}
          className="rounded-lg p-2 text-[#9fb0d4] hover:bg-white/10 hover:text-white md:p-1.5"
          title="Stop & dismiss"
        >
          <StopSquareIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-[0.14em] text-[#e6cb91] uppercase md:gap-2">
          <AudioWaveIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{voice.activeTitle}</span>
          <span className="tabular-nums-ui shrink-0 text-[#a5b4d4]">
            {voice.currentIndex + 1} / {voice.sentences.length}
          </span>
        </div>
        <p className="font-serif-editorial mt-0.5 truncate text-[14px] text-[#fffcf5] md:text-[16px]">
          {currentSentence}
        </p>
      </div>

      <button
        onClick={() => {
          const idx = SPEEDS.indexOf(voice.speed);
          onSetSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
        }}
        className="tabular-nums-ui shrink-0 rounded-lg border border-white/16 bg-white/8 px-2 py-1 text-[11px] font-medium text-[#f0d494] hover:bg-white/16 md:px-2.5"
        title="Playback speed"
      >
        {voice.speed}×
      </button>
    </div>
  );
}
