import type {
  CompletionOptions,
  CompletionResult,
  EngineStatus,
  InferenceEngine,
  TokenLogprob,
} from '../types';

export const DEFAULT_WEBLLM_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';

export interface WebLLMProgress {
  progress: number; // 0..1
  text: string;
}

/**
 * In-browser WebGPU engine powered by @mlc-ai/web-llm (~1.0 GB quantized weights).
 * Dynamically imported on demand so initial app load stays near-instant.
 */
export class WebLLMAdapter implements InferenceEngine {
  readonly kind = 'webllm' as const;
  private modelId: string;
  private engine: unknown = null;
  private isInitializing = false;
  private lastProgress: WebLLMProgress = { progress: 0, text: 'Idle' };

  constructor(modelId = DEFAULT_WEBLLM_MODEL) {
    this.modelId = modelId;
  }

  getModelId(): string {
    return this.modelId;
  }

  getProgress(): WebLLMProgress {
    return this.lastProgress;
  }

  isLoaded(): boolean {
    return this.engine !== null;
  }

  async checkStatus(): Promise<EngineStatus> {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    if (!hasWebGpu) {
      return {
        ready: false,
        label: 'Browser WebGPU',
        detail: 'WebGPU not supported in this browser (use Chrome / Edge / Safari 26+)',
      };
    }

    if (this.engine) {
      return {
        ready: true,
        label: 'Browser WebGPU',
        detail: `Loaded in browser GPU cache (~1 GB)`,
        modelName: this.modelId,
      };
    }

    return {
      ready: false,
      label: 'Browser WebGPU',
      detail: this.isInitializing
        ? this.lastProgress.text
        : `Click "Load ~1 GB Model" to download ${this.modelId} into browser cache`,
      modelName: this.modelId,
    };
  }

  async initialize(onProgress?: (p: WebLLMProgress) => void): Promise<void> {
    if (this.engine || this.isInitializing) return;
    this.isInitializing = true;
    try {
      const webllm = await import('@mlc-ai/web-llm');
      this.engine = await webllm.CreateMLCEngine(this.modelId, {
        initProgressCallback: (report) => {
          this.lastProgress = {
            progress: report.progress ?? 0,
            text: report.text ?? 'Loading weights...',
          };
          onProgress?.(this.lastProgress);
        },
      });
      this.lastProgress = { progress: 1, text: 'Ready in WebGPU' };
      onProgress?.(this.lastProgress);
    } finally {
      this.isInitializing = false;
    }
  }

  async completeWithLogprobs(
    prefix: string,
    options?: CompletionOptions
  ): Promise<CompletionResult> {
    if (!this.engine) {
      await this.initialize();
    }

    const start = performance.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const eng = this.engine as any;

    const response = await eng.chat.completions.create({
      messages: [
        {
          role: 'system',
          content:
            'You are a raw archival text continuation engine. Continue the historical or literary excerpt directly with no preamble, no markdown framing, and no assistant commentary.',
        },
        { role: 'user', content: prefix },
      ],
      max_tokens: options?.maxTokens ?? 140,
      temperature: options?.temperature ?? 0.3,
      logprobs: true,
      top_logprobs: 3,
    });

    const choice = response.choices?.[0];
    const content: string = choice?.message?.content?.trim() ?? '';
    const logprobItems = choice?.logprobs?.content ?? [];
    const tokens: TokenLogprob[] = [];

    for (const item of logprobItems) {
      const lp = typeof item.logprob === 'number' ? item.logprob : -0.7;
      const tok: TokenLogprob = {
        token: item.token ?? '',
        logprob: lp,
        prob: Math.exp(lp),
        topAlternatives: Array.isArray(item.top_logprobs)
          ? item.top_logprobs.map((alt: { token: string; logprob: number }) => ({
              token: alt.token,
              prob: Math.exp(alt.logprob),
            }))
          : undefined,
      };
      tokens.push(tok);
      options?.onToken?.(tok);
    }

    return {
      text: content,
      tokens,
      modelName: this.modelId,
      latencyMs: Math.round(performance.now() - start),
    };
  }
}
