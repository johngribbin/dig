export type ConfidenceTier = 'verbatim' | 'reconstruction' | 'speculative';

export type EngineKind = 'llama-server' | 'snapshot';

export interface TokenAlternative {
  token: string;
  prob: number;
}

export interface TokenLogprob {
  token: string;
  logprob: number; // natural log probability (<= 0)
  prob: number; // exp(logprob) in [0, 1]
  topAlternatives?: TokenAlternative[];
}

export interface VerificationMetrics {
  perplexity: number;
  zlibRatio: number; // compressed bytes / raw bytes (higher = more complex / less repetitive)
  zlibPplScore: number; // 0..100 memorization score after filtering trivial repetition
  minKProb: number; // 0..1 mean probability of bottom 20% tokens
  stabilityScore: number; // 0..1 margin/trajectory stability
  compositeScore: number; // 0..100 overall excavation confidence
  tier: ConfidenceTier;
  explanation: string;
}

export interface SpatialStratum {
  id: string;
  sectorCode: string;
  label: string;
  era: string;
  keywords: string[];
}

export interface ArtifactCoords {
  x: number;
  y: number;
  z: number;
  side: 'left' | 'right';
}

export interface Artifact {
  id: string;
  folioCode: string;
  title: string;
  era: string;
  stratumId: string;
  sectorCode: string;
  promptPrefix: string;
  excavatedText: string;
  tokens: TokenLogprob[];
  metrics: VerificationMetrics;
  modelName: string;
  engineKind: EngineKind;
  coords: ArtifactCoords;
  tags: string[];
  createdAt: number;
  wingId?: string;
  wingTopic?: string;
  lensLabel?: string;
  branchThreads?: string[];
}

export interface Binder {
  id: string;
  title: string;
  subtitle: string;
  artifactIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CompletionOptions {
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
}

export interface CompletionResult {
  text: string;
  tokens: TokenLogprob[];
  modelName: string;
  latencyMs: number;
}

export interface EngineStatus {
  ready: boolean;
  label: string;
  detail: string;
  modelName?: string;
}

export interface InferenceEngine {
  readonly kind: EngineKind;
  checkStatus(): Promise<EngineStatus>;
  completeWithLogprobs(
    prefix: string,
    options?: CompletionOptions
  ): Promise<CompletionResult>;
}
