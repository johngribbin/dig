import {
  KOKORO_VOICES,
  type VoiceBackend,
  type VoiceState,
} from '../../core/voice/voiceEngine';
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
  onSetBackend: (backend: VoiceBackend) => void;
  onSetVoiceId: (voiceId: string) => void;
}

const SPEEDS = [0.85, 1.0, 1.25, 1.5];

export function AudiobookBar({
  voice,
  onTogglePlay,
  onStop,
  onPrev,
  onNext,
  onSetSpeed,
  onSetBackend,
  onSetVoiceId,
}: AudiobookBarProps) {
  const hasTrack = voice.sentences.length > 0;
  const currentSentence = voice.sentences[voice.currentIndex] ?? '';

  if (!hasTrack) return null;

  return (
    <div className="glass-panel fixed bottom-5 left-1/2 z-30 flex w-[760px] max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-4 rounded-2xl px-4 py-3 text-[#f4efe4]">
      {/* Playback Controls */}
      <div className="flex items-center gap-1">
        <button
          onClick={onPrev}
          disabled={voice.currentIndex === 0}
          className="rounded-lg p-1.5 text-[#c2cde3] hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Previous sentence"
        >
          <SkipPrevIcon className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onTogglePlay}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e6cb91]/55 bg-[#e6cb91]/20 text-[#fff8e6] transition hover:bg-[#e6cb91]/32"
          title={voice.isPlaying ? 'Pause' : 'Play'}
        >
          {voice.isSynthesizing ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-[#f0d494] border-t-transparent" />
          ) : voice.isPlaying ? (
            <PauseBarsIcon className="h-3.5 w-3.5" />
          ) : (
            <PlayTriangleIcon className="h-3.5 w-3.5 translate-x-[0.5px]" />
          )}
        </button>

        <button
          onClick={onNext}
          disabled={voice.currentIndex >= voice.sentences.length - 1}
          className="rounded-lg p-1.5 text-[#c2cde3] hover:bg-white/10 hover:text-white disabled:opacity-30"
          title="Next sentence"
        >
          <SkipNextIcon className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onStop}
          className="rounded-lg p-1.5 text-[#9fb0d4] hover:bg-white/10 hover:text-white"
          title="Stop & dismiss"
        >
          <StopSquareIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Synchronized Current Sentence */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] text-[#e6cb91] uppercase">
          <AudioWaveIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{voice.activeTitle}</span>
          <span className="tabular-nums-ui shrink-0 text-[#a5b4d4]">
            {voice.currentIndex + 1} / {voice.sentences.length}
          </span>
        </div>
        <p className="font-serif-editorial mt-0.5 truncate text-[16px] text-[#fffcf5]">
          {currentSentence}
        </p>
      </div>

      {/* Voice Backend & Speed */}
      <div className="flex shrink-0 items-center gap-2">
        <select
          value={voice.backend}
          onChange={(e) => onSetBackend(e.target.value as VoiceBackend)}
          className="rounded-lg border border-white/16 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-[#e4ecfb] focus:border-[#e6cb91]/60 focus:outline-none"
          title={voice.kokoroDetail}
        >
          <option value="speech">OS Voice</option>
          <option value="kokoro">
            Kokoro-82M {voice.kokoroStatus === 'loading' ? '(Loading…)' : '(Neural)'}
          </option>
        </select>

        {voice.backend === 'kokoro' && (
          <select
            value={voice.voiceId}
            onChange={(e) => onSetVoiceId(e.target.value)}
            className="rounded-lg border border-white/16 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-[#f0d494] focus:border-[#e6cb91]/60 focus:outline-none"
          >
            {KOKORO_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={() => {
            const idx = SPEEDS.indexOf(voice.speed);
            onSetSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
          }}
          className="tabular-nums-ui rounded-lg border border-white/16 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-[#f0d494] hover:bg-white/16"
          title="Playback speed"
        >
          {voice.speed}×
        </button>
      </div>
    </div>
  );
}
