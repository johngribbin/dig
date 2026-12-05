export interface VoiceState {
  isPlaying: boolean;
  activeTitle: string;
  sentences: string[];
  currentIndex: number;
  speed: number;
}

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

/**
 * Lightweight, zero-dependency offline voice reader powered by native
 * Web Speech API with sentence-level tracking and playback speed controls.
 */
export class VoiceEngine {
  private state: VoiceState = {
    isPlaying: false,
    activeTitle: '',
    sentences: [],
    currentIndex: 0,
    speed: 1.0,
  };

  private listeners = new Set<Listener>();
  private runToken = 0;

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

  setSpeed(speed: number) {
    this.patch({ speed });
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
    this.cancelSpeech();
    const token = ++this.runToken;
    this.patch({ currentIndex: index, isPlaying: true });
    await this.playFromIndex(index, token);
  }

  togglePlayPause() {
    if (this.state.sentences.length === 0) return;
    if (this.state.isPlaying) {
      this.runToken++;
      this.cancelSpeech();
      this.patch({ isPlaying: false });
    } else {
      const token = ++this.runToken;
      this.patch({ isPlaying: true });
      void this.playFromIndex(this.state.currentIndex, token);
    }
  }

  stop() {
    this.runToken++;
    this.cancelSpeech();
    this.patch({
      isPlaying: false,
      sentences: [],
      activeTitle: '',
      currentIndex: 0,
    });
  }

  private cancelSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private async playFromIndex(startIdx: number, token: number) {
    for (let i = startIdx; i < this.state.sentences.length; i++) {
      if (token !== this.runToken) return;
      this.patch({ currentIndex: i });
      await this.speakSentence(this.state.sentences[i], token);
    }

    if (token === this.runToken) {
      this.patch({ isPlaying: false });
    }
  }

  private speakSentence(sentence: string, token: number): Promise<void> {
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
}

export const voiceEngine = new VoiceEngine();
