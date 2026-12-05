import type {
  CompletionOptions,
  CompletionResult,
  EngineStatus,
  InferenceEngine,
  TokenAlternative,
  TokenLogprob,
} from '../types';

interface LlamaServerTopProb {
  id?: number;
  token?: string;
  tok_str?: string;
  logprob?: number;
  prob?: number;
}

interface LlamaServerCompletionProb {
  id?: number;
  token?: string;
  content?: string;
  logprob?: number;
  top_logprobs?: LlamaServerTopProb[];
  probs?: LlamaServerTopProb[];
}

interface LlamaServerResponse {
  content?: string;
  model?: string;
  completion_probabilities?: LlamaServerCompletionProb[];
}

/**
 * Adapter for local `llama-server` (from llama.cpp) running on Apple Silicon / desktop.
 * Uses the raw `/completion` endpoint with `n_probs` so base models and raw archival
 * prefixes execute without chat-template interference.
 */
export class LlamaServerAdapter implements InferenceEngine {
  readonly kind = 'llama-server' as const;
  private baseUrl: string;
  private cachedModelName = 'Local GGUF (llama-server)';

  constructor(baseUrl = 'http://127.0.0.1:8080') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  async checkStatus(): Promise<EngineStatus> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2200);
      const res = await fetch(`${this.baseUrl}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        return {
          ready: false,
          label: 'Local llama-server',
          detail: `Server returned HTTP ${res.status}`,
        };
      }

      // Fetch loaded model name from /props if available
      try {
        const propsRes = await fetch(`${this.baseUrl}/props`);
        if (propsRes.ok) {
          const props = (await propsRes.json()) as {
            model_alias?: string;
            default_generation_settings?: { model?: string };
          };
          const rawName =
            props.model_alias ||
            props.default_generation_settings?.model ||
            'Local GGUF';
          this.cachedModelName = rawName.split('/').pop() || rawName;
        }
      } catch {
        // /props is optional on older builds
      }

      return {
        ready: true,
        label: 'Local llama-server',
        detail: `Connected to ${this.baseUrl}`,
        modelName: this.cachedModelName,
      };
    } catch {
      return {
        ready: false,
        label: 'Local llama-server',
        detail: `Not reachable at ${this.baseUrl} — start llama-server with --port 8080`,
      };
    }
  }

  async completeWithLogprobs(
    prefix: string,
    options?: CompletionOptions
  ): Promise<CompletionResult> {
    const start = performance.now();
    const res = await fetch(`${this.baseUrl}/completion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prefix,
        n_predict: options?.maxTokens ?? 140,
        temperature: options?.temperature ?? 0.35,
        top_p: options?.topP ?? 0.9,
        repeat_penalty: 1.12,
        repeat_last_n: 64,
        n_probs: 4,
        cache_prompt: true,
        stop: options?.stop ?? [
          '\n\n\n',
          '"\n\n',
          '\n[',
          '</s>',
          '<|im_end|>',
          '<|endoftext|>',
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`llama-server error (${res.status}): ${await res.text()}`);
    }

    const data = (await res.json()) as LlamaServerResponse;
    const rawProbs = data.completion_probabilities ?? [];
    const tokens: TokenLogprob[] = [];

    for (const item of rawProbs) {
      const tokStr = item.token ?? item.content ?? '';
      let logprob: number;
      let prob: number;
      let topAlternatives: TokenAlternative[] | undefined;

      if (typeof item.logprob === 'number') {
        logprob = item.logprob;
        prob = Math.exp(logprob);
        if (item.top_logprobs) {
          topAlternatives = item.top_logprobs.map((alt) => {
            const p =
              typeof alt.logprob === 'number'
                ? Math.exp(alt.logprob)
                : alt.prob ?? 0;
            return { token: alt.token ?? alt.tok_str ?? '', prob: p };
          });
        }
      } else if (item.probs && item.probs.length > 0) {
        // Older llama-server schema returns `probs: [{ tok_str, prob }]`
        const first = item.probs[0];
        prob = Math.max(1e-6, first.prob ?? 0.5);
        logprob = Math.log(prob);
        topAlternatives = item.probs.map((alt) => ({
          token: alt.tok_str ?? alt.token ?? '',
          prob: alt.prob ?? 0,
        }));
      } else {
        prob = 0.5;
        logprob = Math.log(prob);
      }

      const tokenEntry: TokenLogprob = {
        token: tokStr,
        logprob,
        prob,
        topAlternatives,
      };
      tokens.push(tokenEntry);
      options?.onToken?.(tokenEntry);
    }

    const rawText =
      data.content?.trim() || tokens.map((t) => t.token).join('').trim();

    // Strip any accidental reasoning tags if emitted in raw completion mode
    const cleanedText = rawText
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^"+|"+$/g, '')
      .trim();

    return {
      text: cleanedText || rawText,
      tokens,
      modelName: data.model?.split('/').pop() || this.cachedModelName,
      latencyMs: Math.round(performance.now() - start),
    };
  }
}
