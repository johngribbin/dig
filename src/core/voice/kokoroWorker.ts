/// <reference lib="webworker" />

interface InitMessage {
  type: 'init';
}

interface SynthesizeMessage {
  type: 'synthesize';
  id: number;
  text: string;
  voice: string;
}

type WorkerRequest = InitMessage | SynthesizeMessage;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let ttsInstance: any = null;
let loadingPromise: Promise<void> | null = null;

async function ensureLoaded() {
  if (ttsInstance) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    self.postMessage({
      type: 'status',
      state: 'loading',
      detail: 'Downloading Kokoro-82M ONNX voice (~86 MB, cached locally)...',
    });

    const { KokoroTTS } = await import('kokoro-js');
    ttsInstance = await KokoroTTS.from_pretrained(
      'onnx-community/Kokoro-82M-v1.0-ONNX',
      {
        dtype: 'q8',
        device: 'wasm',
      }
    );

    self.postMessage({
      type: 'status',
      state: 'ready',
      detail: 'Kokoro-82M Neural Voice ready (100% offline)',
    });
  })();

  try {
    await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'init') {
    try {
      await ensureLoaded();
    } catch {
      // error already posted
    }
    return;
  }

  if (msg.type === 'synthesize') {
    try {
      await ensureLoaded();
      const audio = await ttsInstance.generate(msg.text, {
        voice: msg.voice || 'af_heart',
      });
      const pcm: Float32Array = audio.audio;
      const sampleRate: number = audio.sampling_rate ?? 24000;
      self.postMessage(
        {
          type: 'audio',
          id: msg.id,
          pcm,
          sampleRate,
        },
        [pcm.buffer]
      );
    } catch (err) {
      self.postMessage({
        type: 'audio-error',
        id: msg.id,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
