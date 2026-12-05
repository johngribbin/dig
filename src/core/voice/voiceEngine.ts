export type VoiceBackend = 'speech' | 'kokoro';

export interface VoiceState {
  backend: VoiceBackend;
  kokoroStatus: 'idle' | 'loading' | 'ready' | 'error';
  kokoroDetail: string;
  isPlaying: boolean;
  isSynthesizing: boolean;
  activeTitle: string;
  sentences: string[];
  currentIndex: number;
  speed: number;
  voiceId: string;
}

export const KOKORO_VOICES = [
  { id: 'af_heart', label: 'Heart (Warm Scholarly)' },
  { id: 'bm_george', label: 'George (British Archivist)' },
  { id: 'bf_emma', label: 'Emma (British Narrator)' },
  { id: 'am_michael', label: 'Michael (Deep Lecture)' },
] as const;

export function splitIntoSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
    const result: string[] = [];
    for (const seg of segmenter.segment(clean)) {
      const s = seg.segment.trim();
      if (s.length > 0) result.push(s);
    }
    if (result.length > 0) return result;
  }

  return clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type Listener = (state: VoiceState) => void;

export class VoiceEngine {
  private state: VoiceState = {
    backend: 'speech',
    kokoroStatus: 'idle',
    kokoroDetail: 'Not loaded (~86 MB ONNX cached locally)',
    isPlaying: false,
    isSynthesizing: false,
    activeTitle: '',
    sentences: [],
    currentIndex: 0,
    speed: 1.0,
    voiceId: 'bm_george',
  };

  private listeners = new Set<Listener>();
  private worker: Worker | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private runToken = 0;
  private reqCounter = 0;
  private pending = new Map<
    number,
    {
      resolve: (v: { pcm: Float32Array; sampleRate: number }) => void;
      reject: (e: Error) => void;
    }
  >();

  getState(): VoiceState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private patch(partial: Partial<VoiceState>) {
    this.state = { ...this.state, ...partial };
    for (const fn of this.listeners) fn(this.state);
  }

  setBackend(backend: VoiceBackend) {
    this.stop();
    this.patch({ backend });
    if (backend === 'kokoro' && this.state.kokoroStatus === 'idle') {
      this.preloadKokoro();
    }
  }

  setSpeed(speed: number) {
    this.patch({ speed });
    if (this.activeSource) {
      this.activeSource.playbackRate.value = speed;
    }
  }

  setVoiceId(voiceId: string) {
    this.patch({ voiceId });
  }

  preloadKokoro() {
    if (this.worker) return;
    try {
      const worker = new Worker(new URL('./kokoroWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;
        if (msg.type === 'status') {
          this.patch({
            kokoroStatus: msg.state,
            kokoroDetail: msg.detail,
          });
        } else if (msg.type === 'error') {
          this.patch({
            kokoroStatus: 'error',
            kokoroDetail: msg.message || 'Kokoro load failed',
          });
        } else if (msg.type === 'audio') {
          const waiter = this.pending.get(msg.id);
          if (waiter) {
            this.pending.delete(msg.id);
            waiter.resolve({ pcm: msg.pcm, sampleRate: msg.sampleRate });
          }
        } else if (msg.type === 'audio-error') {
          const waiter = this.pending.get(msg.id);
          if (waiter) {
            this.pending.delete(msg.id);
            waiter.reject(new Error(msg.message));
          }
        }
      };
      this.worker = worker;
      worker.postMessage({ type: 'init' });
    } catch (err) {
      this.patch({
        kokoroStatus: 'error',
        kokoroDetail: err instanceof Error ? err.message : 'Worker init failed',
      });
    }
  }

  async playText(title: string, text: string) {
    this.stop();
    const sentences = splitIntoSentences(text);
    if (sentences.length === 0) return;

    const token = ++this.runToken;
    this.patch({
      activeTitle: title,
      sentences,
      currentIndex: 0,
      isPlaying: true,
    });

    await this.playFromIndex(0, token);
  }

  async skipTo(index: number) {
    if (index < 0 || index >= this.state.sentences.length) return;
    this.stopAudioOnly();
    const token = ++this.runToken;
    this.patch({ currentIndex: index, isPlaying: true });
    await this.playFromIndex(index, token);
  }

  togglePlayPause() {
    if (this.state.sentences.length === 0) return;
    if (this.state.isPlaying) {
      this.runToken++;
      this.stopAudioOnly();
      this.patch({ isPlaying: false, isSynthesizing: false });
    } else {
      const token = ++this.runToken;
      this.patch({ isPlaying: true });
      void this.playFromIndex(this.state.currentIndex, token);
    }
  }

  stop() {
    this.runToken++;
    this.stopAudioOnly();
    this.patch({
      isPlaying: false,
      isSynthesizing: false,
      currentIndex: 0,
    });
  }

  private stopAudioOnly() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
  }

  private async playFromIndex(startIdx: number, token: number) {
    for (let i = startIdx; i < this.state.sentences.length; i++) {
      if (token !== this.runToken) return;
      this.patch({ currentIndex: i });

      const sentence = this.state.sentences[i];
      if (this.state.backend === 'kokoro') {
        try {
          await this.speakWithKokoro(sentence, token);
        } catch {
          // Graceful fallback to OS voice if Kokoro fails
          if (token === this.runToken) {
            await this.speakWithWebSpeech(sentence, token);
          }
        }
      } else {
        await this.speakWithWebSpeech(sentence, token);
      }
    }

    if (token === this.runToken) {
      this.patch({ isPlaying: false, isSynthesizing: false });
    }
  }

  private speakWithWebSpeech(sentence: string, token: number): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      const utter = new SpeechSynthesisUtterance(sentence);
      utter.rate = this.state.speed;
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      if (token !== this.runToken) {
        resolve();
        return;
      }
      window.speechSynthesis.speak(utter);
    });
  }

  private async speakWithKokoro(sentence: string, token: number): Promise<void> {
    if (!this.worker) this.preloadKokoro();
    if (!this.worker) throw new Error('Kokoro worker unavailable');

    this.patch({ isSynthesizing: true });
    const reqId = ++this.reqCounter;
    const { pcm, sampleRate } = await new Promise<{
      pcm: Float32Array;
      sampleRate: number;
    }>((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject });
      this.worker!.postMessage({
        type: 'synthesize',
        id: reqId,
        text: sentence,
        voice: this.state.voiceId,
      });
    });

    if (token !== this.runToken) return;
    this.patch({ isSynthesizing: false });

    if (!this.audioCtx) {
      this.audioCtx = new AudioContext();
    }
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    const buffer = this.audioCtx.createBuffer(1, pcm.length, sampleRate);
    buffer.copyToChannel(new Float32Array(pcm), 0);

    await new Promise<void>((resolve) => {
      if (token !== this.runToken || !this.audioCtx) {
        resolve();
        return;
      }
      const source = this.audioCtx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = this.state.speed;
      source.connect(this.audioCtx.destination);
      source.onended = () => {
        if (this.activeSource === source) this.activeSource = null;
        resolve();
      };
      this.activeSource = source;
      source.start();
    });
  }
}

export const voiceEngine = new VoiceEngine();
