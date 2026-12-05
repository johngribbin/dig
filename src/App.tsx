import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HolographicCorridor } from './components/Corridor/HolographicCorridor';
import { ArtifactInspector } from './components/HUD/ArtifactInspector';
import { ResearchBankDrawer } from './components/HUD/ResearchBankDrawer';
import { EngineModal } from './components/HUD/EngineModal';
import { AudiobookBar } from './components/HUD/AudiobookBar';
import {
  SearchReticleIcon,
  SettingsHairlineIcon,
} from './components/Icons';
import type {
  Artifact,
  Binder,
  EngineKind,
  EngineStatus,
  InferenceEngine,
  ProbeMode,
} from './core/types';
import {
  SPATIAL_STRATA,
  buildArchivalPrefix,
  formatFolioCode,
  resolveStratumForQuery,
} from './core/archaeology/strata';
import {
  WING_LENSES,
  computeWingFolioCoords,
  extractBranchThreads,
  pickSerendipityTopic,
} from './core/archaeology/wings';
import {
  infiniteCatalog,
  type CatalogEntry,
} from './core/archaeology/catalog';
import { verifyExcavation } from './core/archaeology/verification';
import { DemoArchiveAdapter } from './core/inference/demoArchive';
import { LlamaServerAdapter } from './core/inference/llamaServer';
import { WebLLMAdapter, type WebLLMProgress } from './core/inference/webLlm';
import {
  addArtifactToBinder,
  createBinder,
  deleteBinder,
  initializeVault,
  removeArtifactFromBinder,
  saveArtifact,
  updateBinderNote,
} from './core/vault/vaultStore';
import { voiceEngine, type VoiceState } from './core/voice/voiceEngine';

interface TrailStop {
  wingId: string;
  topic: string;
  z: number;
  leadArtifactId?: string;
}

export function App() {
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [binders, setBinders] = useState<Binder[]>([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(
    null
  );
  const [targetZ, setTargetZ] = useState<number>(-6);
  const cameraZRef = useRef<number>(-6);

  const [query, setQuery] = useState('');
  const [isExcavating, setIsExcavating] = useState(false);
  const [excavationProgress, setExcavationProgress] = useState<string | null>(
    null
  );
  const [excavationError, setExcavationError] = useState<string | null>(null);
  const [trail, setTrail] = useState<TrailStop[]>([]);

  const [isBankOpen, setIsBankOpen] = useState(false);
  const [isEngineModalOpen, setIsEngineModalOpen] = useState(false);

  const demoAdapter = useMemo(() => new DemoArchiveAdapter(), []);
  const llamaAdapter = useMemo(() => new LlamaServerAdapter(), []);
  const webllmAdapter = useMemo(() => new WebLLMAdapter(), []);

  const [activeEngine, setActiveEngine] = useState<EngineKind>('llama-server');
  const [llamaUrl, setLlamaUrl] = useState('http://127.0.0.1:8080');
  const [webllmProgress, setWebllmProgress] = useState<WebLLMProgress>({
    progress: 0,
    text: 'Idle',
  });
  const [statuses, setStatuses] = useState<Record<EngineKind, EngineStatus>>({
    demo: {
      ready: true,
      label: 'Archive Demo',
      detail: 'Instant offline archival simulator',
    },
    'llama-server': {
      ready: false,
      label: 'Local Model',
      detail: 'Checking http://127.0.0.1:8080...',
    },
    webllm: {
      ready: false,
      label: 'WebGPU',
      detail: 'Click Load ~1 GB Model',
    },
  });

  const [voiceState, setVoiceState] = useState<VoiceState>(() =>
    voiceEngine.getState()
  );

  const artifactsRef = useRef(artifacts);
  artifactsRef.current = artifacts;

  const refreshStatuses = useCallback(async () => {
    const [d, l, w] = await Promise.all([
      demoAdapter.checkStatus(),
      llamaAdapter.checkStatus(),
      webllmAdapter.checkStatus(),
    ]);
    setStatuses({ demo: d, 'llama-server': l, webllm: w });
    if (l.ready) {
      setActiveEngine((prev) => (prev === 'demo' ? 'llama-server' : prev));
    }
  }, [demoAdapter, llamaAdapter, webllmAdapter]);

  useEffect(() => {
    void initializeVault().then(({ artifacts: a, binders: b }) => {
      // Backfill clickable rabbit-hole threads onto any existing artifacts missing them
      const enriched = a.map((art) =>
        art.branchThreads && art.branchThreads.length > 0
          ? art
          : {
              ...art,
              branchThreads: extractBranchThreads(art.excavatedText, art.title),
            }
      );
      setArtifacts(enriched);
      setBinders(b);
    });
    void refreshStatuses();
    return voiceEngine.subscribe(setVoiceState);
  }, [refreshStatuses]);

  const selectedArtifact = useMemo(
    () => artifacts.find((a) => a.id === selectedArtifactId) ?? null,
    [artifacts, selectedArtifactId]
  );

  const wingSiblings = useMemo(() => {
    if (!selectedArtifact?.wingId) return [];
    return artifacts
      .filter((a) => a.wingId === selectedArtifact.wingId)
      .sort((a, b) => b.coords.z - a.coords.z);
  }, [artifacts, selectedArtifact]);

  const getActiveAdapter = (): InferenceEngine => {
    if (activeEngine === 'llama-server') return llamaAdapter;
    if (activeEngine === 'webllm') return webllmAdapter;
    return demoAdapter;
  };

  const handleLoadWebLLM = async () => {
    try {
      await webllmAdapter.initialize((p) => setWebllmProgress(p));
      await refreshStatuses();
    } catch (err) {
      setExcavationError(
        err instanceof Error ? err.message : 'Failed to initialize WebGPU model'
      );
    }
  };

  const handleSelectArtifact = (art: Artifact) => {
    setSelectedArtifactId(art.id);
    setTargetZ(art.coords.z);
  };

  /**
   * Excavates a full 4-folio Wing (Core Chronicle, Primary Trace, Obscure Roots,
   * Craft & Marginalia) concurrently along both walls ahead of the camera —
   * turning any topic or rabbit-hole thread into a browsable spatial chapter.
   */
  const excavateWing = async (rawTopic: string, forcedAnchorZ?: number) => {
    const cleanTopic = rawTopic.trim();
    if (!cleanTopic || isExcavating) return;

    const displayTopic =
      cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1);
    setExcavationError(null);
    setIsExcavating(true);
    setExcavationProgress(`Digging into ${displayTopic} (0/4)…`);

    const wingId = `wing-${crypto.randomUUID().slice(0, 8)}`;
    // Glide right to the clicked shelf, or 24m deeper into fresh stacks
    const wingAnchorZ =
      typeof forcedAnchorZ === 'number'
        ? Math.round(forcedAnchorZ)
        : Math.round(Math.min(cameraZRef.current, targetZ) - 24);
    setTargetZ(wingAnchorZ);

    const stratum = resolveStratumForQuery(cleanTopic);
    const adapter = getActiveAdapter();
    let completedCount = 0;
    let firstArtifactId: string | null = null;

    // Push breadcrumb immediately so user sees the rabbit-hole path grow
    setTrail((prev) => [
      ...prev.slice(-5),
      { wingId, topic: displayTopic, z: wingAnchorZ },
    ]);

    try {
      await Promise.all(
        WING_LENSES.map(async (lens, idx) => {
          const prefix = lens.buildPrompt(displayTopic);
          const result = await adapter.completeWithLogprobs(prefix, {
            maxTokens: lens.maxTokens,
            temperature: lens.temperature,
          });

          const text =
            lens.id === 'chronicle' &&
            !result.text.toLowerCase().startsWith(displayTopic.toLowerCase())
              ? `${displayTopic} ${result.text}`
              : result.text;

          const metrics = verifyExcavation(text, result.tokens);
          const coords = computeWingFolioCoords(wingAnchorZ, lens);
          const threads = extractBranchThreads(text, displayTopic);

          const art: Artifact = {
            id: `art-${crypto.randomUUID().slice(0, 8)}`,
            folioCode: formatFolioCode(
              stratum,
              600 + artifactsRef.current.length + idx
            ),
            title: `${displayTopic} — ${lens.titleSuffix}`,
            era: `${Math.max(0, Math.round(-coords.z))}m · ${lens.label}`,
            stratumId: stratum.id,
            sectorCode: `DEPTH ${Math.max(0, Math.round(-coords.z))}m`,
            promptPrefix: prefix,
            excavatedText: text,
            tokens: result.tokens,
            metrics,
            modelName: result.modelName,
            engineKind: adapter.kind,
            coords,
            tags: cleanTopic
              .toLowerCase()
              .split(/\s+/)
              .filter((w) => w.length > 2),
            createdAt: Date.now() + idx,
            wingId,
            wingTopic: displayTopic,
            lensLabel: lens.label,
            branchThreads: threads,
          };

          await saveArtifact(art);
          completedCount++;
          setExcavationProgress(
            `Digging into ${displayTopic} (${completedCount}/4)…`
          );

          setArtifacts((prev) => [art, ...prev]);

          // Open the first completed folio (preferring Core Chronicle) in the inspector
          if (!firstArtifactId || lens.id === 'chronicle') {
            firstArtifactId = art.id;
            setSelectedArtifactId(art.id);
            setTrail((prev) =>
              prev.map((stop) =>
                stop.wingId === wingId
                  ? { ...stop, leadArtifactId: art.id }
                  : stop
              )
            );
          }
        })
      );
    } catch (err) {
      setExcavationError(
        err instanceof Error
          ? err.message
          : 'Dig failed — check local model connection.'
      );
    } finally {
      setIsExcavating(false);
      setExcavationProgress(null);
    }
  };

  const runSingleExcavation = async (
    subject: string,
    mode: ProbeMode,
    customPrefix?: string,
    forcedStratumId?: string
  ) => {
    const cleanSubject = subject.trim();
    if (!cleanSubject || isExcavating) return;

    setExcavationError(null);
    setIsExcavating(true);
    setExcavationProgress(`Probing weights: ${cleanSubject}…`);

    const stratum = forcedStratumId
      ? SPATIAL_STRATA.find((s) => s.id === forcedStratumId) ??
        resolveStratumForQuery(cleanSubject)
      : resolveStratumForQuery(cleanSubject);

    const probeZ = Math.round(cameraZRef.current - 14);
    setTargetZ(probeZ);

    try {
      const adapter = getActiveAdapter();
      const prefix = customPrefix ?? buildArchivalPrefix(cleanSubject, mode);
      const result = await adapter.completeWithLogprobs(prefix, {
        maxTokens: 145,
        temperature: 0.35,
      });

      const metrics = verifyExcavation(result.text, result.tokens);
      const side: 'left' | 'right' =
        artifactsRef.current.length % 2 === 0 ? 'left' : 'right';

      const newArtifact: Artifact = {
        id: `art-${crypto.randomUUID().slice(0, 8)}`,
        folioCode: formatFolioCode(stratum, 500 + artifactsRef.current.length),
        title: customPrefix
          ? `${cleanSubject} (Continued)`
          : cleanSubject.charAt(0).toUpperCase() + cleanSubject.slice(1),
        era: `${Math.max(0, Math.round(-probeZ))}m · Live Excavation`,
        stratumId: stratum.id,
        sectorCode: `DEPTH ${Math.max(0, Math.round(-probeZ))}m`,
        promptPrefix: prefix,
        excavatedText: result.text,
        tokens: result.tokens,
        metrics,
        modelName: result.modelName,
        engineKind: adapter.kind,
        coords: {
          x: side === 'left' ? -2.75 : 2.75,
          y: 2.1 + ((artifactsRef.current.length * 0.7) % 1.8),
          z: probeZ,
          side,
        },
        tags: cleanSubject
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 2),
        createdAt: Date.now(),
        branchThreads: extractBranchThreads(result.text, cleanSubject),
      };

      await saveArtifact(newArtifact);
      setArtifacts((prev) => [newArtifact, ...prev]);
      setSelectedArtifactId(newArtifact.id);
      setTargetZ(newArtifact.coords.z);
    } catch (err) {
      setExcavationError(
        err instanceof Error
          ? err.message
          : 'Excavation failed — check engine connection.'
      );
    } finally {
      setIsExcavating(false);
      setExcavationProgress(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    void excavateWing(query);
  };

  const handleFollowThread = (thread: string) => {
    setQuery(thread);
    void excavateWing(thread);
  };

  const handleWander = async (forcedAnchorZ?: number) => {
    if (isExcavating) return;
    setExcavationError(null);
    setExcavationProgress('Pulling an undiscovered volume from the weights…');
    const seen = new Set<string>();
    for (const a of artifactsRef.current) {
      if (a.wingTopic) seen.add(a.wingTopic.toLowerCase());
      seen.add(a.title.toLowerCase());
    }
    const topic = await pickSerendipityTopic(getActiveAdapter(), seen);
    setQuery(topic);
    await excavateWing(topic, forcedAnchorZ);
  };

  const handleDigDeeper = (art: Artifact) => {
    const continuationPrefix = `${art.promptPrefix}${art.excavatedText}\n`;
    void runSingleExcavation(
      art.title,
      'primary_source',
      continuationPrefix,
      art.stratumId
    );
  };

  const handleCreateBinder = async (title: string, subtitle: string) => {
    const b = await createBinder(title, subtitle);
    setBinders((prev) => [b, ...prev]);
  };

  const handleDeleteBinder = async (binderId: string) => {
    await deleteBinder(binderId);
    setBinders((prev) => prev.filter((b) => b.id !== binderId));
  };

  const handleBankToBinder = async (binderId: string, artifactId: string) => {
    const updated = await addArtifactToBinder(binderId, artifactId);
    if (updated) {
      setBinders((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    }
  };

  const handleBankWingToBinder = async (
    binderId: string,
    wingItems: Artifact[]
  ) => {
    let latest: Binder | undefined;
    for (const item of wingItems) {
      latest = await addArtifactToBinder(binderId, item.id);
    }
    if (latest) {
      setBinders((prev) =>
        prev.map((b) => (b.id === latest!.id ? latest! : b))
      );
    }
  };

  const handleRemoveFromBinder = async (
    binderId: string,
    artifactId: string
  ) => {
    const updated = await removeArtifactFromBinder(binderId, artifactId);
    if (updated) {
      setBinders((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    }
  };

  const handleUpdateNote = async (
    binderId: string,
    artifactId: string,
    note: string
  ) => {
    const updated = await updateBinderNote(binderId, artifactId, note);
    if (updated) {
      setBinders((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    }
  };

  const handleListenArtifact = (art: Artifact) => {
    void voiceEngine.playText(art.title, `${art.title}. ${art.excavatedText}`);
  };

  const handleListenWing = (topic: string, items: Artifact[]) => {
    const script = items
      .map(
        (art) =>
          `${art.lensLabel ?? art.title}. ${art.excavatedText}`
      )
      .join(' ');
    void voiceEngine.playText(`${topic} — Full Wing Lecture`, script);
  };

  const handleListenBinder = (binder: Binder, items: Artifact[]) => {
    const fullScript = items
      .map(
        (art, idx) =>
          `Chapter ${idx + 1}: ${art.title}. ${art.excavatedText}${
            binder.notes[art.id]
              ? ` Archivist note: ${binder.notes[art.id]}`
              : ''
          }`
      )
      .join(' ');
    void voiceEngine.playText(binder.title, fullScript);
  };

  const handleOpenCatalogEntry = (entry: CatalogEntry, worldZ: number) => {
    setQuery(entry.title);
    void excavateWing(entry.title, worldZ);
  };

  const handleNeedMoreTitles = useCallback(() => {
    const adapter =
      activeEngine === 'llama-server'
        ? llamaAdapter
        : activeEngine === 'webllm'
        ? webllmAdapter
        : demoAdapter;
    void infiniteCatalog.expandFromWeights(adapter);
  }, [activeEngine, llamaAdapter, webllmAdapter, demoAdapter]);

  const activeStatus = statuses[activeEngine];

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none">
      {/* 3D Infinite Holographic Classical Library Corridor */}
      {/* Walls belong purely to the endless stream of unique discoverable volumes — zero stale clicks from earlier sessions */}
      <HolographicCorridor
        artifacts={[]}
        selectedArtifactId={selectedArtifactId}
        targetZ={targetZ}
        isExcavating={isExcavating}
        onSelectArtifact={handleSelectArtifact}
        onOpenCatalogEntry={handleOpenCatalogEntry}
        onNeedMoreTitles={handleNeedMoreTitles}
        onCameraZChange={(z) => {
          cameraZRef.current = z;
        }}
      />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed left-6 right-6 top-5 z-20 flex items-center justify-between gap-3">
        {/* Minimal Brand Mark */}
        <div className="glass-pill pointer-events-auto flex shrink-0 items-center whitespace-nowrap rounded-xl px-4 py-2">
          <span className="font-serif-editorial text-[22px] font-medium leading-none tracking-tight text-[#fffcf5]">
            Dig
          </span>
        </div>

        {/* Center Search & Wing Excavation Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="glass-pill pointer-events-auto flex min-w-0 flex-1 max-w-xl items-center gap-2 rounded-xl px-3.5 py-1.5"
        >
          <SearchReticleIcon className="h-4 w-4 shrink-0 text-[#e6cb91]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Dig into anything…"
            className="min-w-0 flex-1 bg-transparent py-1 text-[13px] font-normal text-[#fffcf5] placeholder-[#b2c0de] focus:outline-none"
          />

          <button
            type="submit"
            disabled={isExcavating || !query.trim()}
            className="shrink-0 whitespace-nowrap rounded-lg border border-[#e6cb91]/50 bg-[#e6cb91]/20 px-4 py-1.5 text-[12px] font-medium text-[#fff8e6] transition hover:bg-[#e6cb91]/32 disabled:opacity-45"
          >
            {isExcavating ? 'Digging…' : 'Dig'}
          </button>

          <button
            type="button"
            onClick={() => void handleWander()}
            disabled={isExcavating}
            title="Pull a random discovery straight from the model's weights"
            className="shrink-0 whitespace-nowrap rounded-lg border border-white/16 bg-white/8 px-3 py-1.5 text-[12px] font-medium text-[#e4ecfb] transition hover:border-[#e6cb91]/50 hover:bg-white/16 hover:text-[#fff8e6] disabled:opacity-45"
          >
            Random
          </button>
        </form>

        {/* Top-Right Minimal Settings Icon (houses Model Engine + Research Bank) */}
        <div className="pointer-events-auto flex shrink-0 items-center">
          <button
            onClick={() => setIsEngineModalOpen(true)}
            className="glass-pill relative flex h-10 w-10 items-center justify-center rounded-xl text-[#eef3fc] transition hover:border-[#e6cb91]/60 hover:text-[#fff8e6]"
            title="Settings, Model Engine & Research Bank"
            aria-label="Settings"
          >
            <SettingsHairlineIcon className="h-4 w-4" />
            <span
              className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${
                activeStatus.ready ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </button>
        </div>
      </header>

      {/* Rabbit-Hole Breadcrumb Trail & Live Progress Pill */}
      {(trail.length > 0 || excavationProgress) && (
        <div className="pointer-events-none fixed left-1/2 top-[72px] z-20 flex max-w-[calc(100vw-3rem)] -translate-x-1/2 flex-col items-center gap-1.5">
          {trail.length > 0 && (
            <div className="glass-pill pointer-events-auto flex items-center gap-1.5 overflow-x-auto rounded-full px-3.5 py-1 text-[11px] text-[#d5dff2]">
              <span className="text-[10px] font-medium tracking-[0.16em] text-[#e6cb91] uppercase">
                Trail
              </span>
              {trail.map((stop, idx) => (
                <div key={stop.wingId} className="flex items-center gap-1.5">
                  {idx > 0 && <span className="text-[#8e9ec2]">›</span>}
                  <button
                    onClick={() => {
                      setTargetZ(stop.z);
                      if (stop.leadArtifactId) {
                        setSelectedArtifactId(stop.leadArtifactId);
                      }
                    }}
                    className={`whitespace-nowrap transition hover:text-white ${
                      idx === trail.length - 1
                        ? 'font-medium text-[#fff7e2]'
                        : 'text-[#b9c6e0]'
                    }`}
                  >
                    {stop.topic}
                  </button>
                </div>
              ))}
            </div>
          )}

          {excavationProgress && (
            <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium text-[#fff4d4]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f0d494]" />
              <span>{excavationProgress}</span>
            </div>
          )}
        </div>
      )}

      {/* Error Toast */}
      {excavationError && (
        <div className="glass-panel fixed left-1/2 top-28 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border-red-400/40 px-4 py-2 text-xs text-red-100">
          <span>{excavationError}</span>
          <button
            onClick={() => setExcavationError(null)}
            className="font-medium text-red-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Right Frosted-Glass Artifact Inspector */}
      {selectedArtifact && (
        <ArtifactInspector
          artifact={selectedArtifact}
          wingSiblings={wingSiblings}
          binders={binders}
          isExcavating={isExcavating}
          onClose={() => setSelectedArtifactId(null)}
          onDigDeeper={handleDigDeeper}
          onFollowThread={handleFollowThread}
          onSelectSibling={handleSelectArtifact}
          onBankToBinder={handleBankToBinder}
          onBankWingToBinder={handleBankWingToBinder}
          onListen={handleListenArtifact}
          onListenWing={handleListenWing}
        />
      )}

      {/* Left Research Bank Drawer */}
      <ResearchBankDrawer
        isOpen={isBankOpen}
        binders={binders}
        artifacts={artifacts}
        onClose={() => setIsBankOpen(false)}
        onCreateBinder={handleCreateBinder}
        onDeleteBinder={handleDeleteBinder}
        onRemoveArtifact={handleRemoveFromBinder}
        onUpdateNote={handleUpdateNote}
        onSelectArtifact={handleSelectArtifact}
        onListenBinder={handleListenBinder}
      />

      {/* Bottom Offline Audiobook Player */}
      <AudiobookBar
        voice={voiceState}
        onTogglePlay={() => voiceEngine.togglePlayPause()}
        onStop={() => voiceEngine.stop()}
        onPrev={() => voiceEngine.skipTo(voiceState.currentIndex - 1)}
        onNext={() => voiceEngine.skipTo(voiceState.currentIndex + 1)}
        onSetSpeed={(s) => voiceEngine.setSpeed(s)}
        onSetBackend={(b) => voiceEngine.setBackend(b)}
        onSetVoiceId={(v) => voiceEngine.setVoiceId(v)}
      />

      {/* Settings Modal (Research Bank + Model Engine) */}
      <EngineModal
        isOpen={isEngineModalOpen}
        activeEngine={activeEngine}
        statuses={statuses}
        llamaUrl={llamaUrl}
        webllmProgress={webllmProgress}
        binderCount={binders.length}
        onOpenBank={() => setIsBankOpen(true)}
        onClose={() => setIsEngineModalOpen(false)}
        onSelectEngine={(k) => setActiveEngine(k)}
        onUpdateLlamaUrl={(url) => {
          setLlamaUrl(url);
          llamaAdapter.setBaseUrl(url);
        }}
        onRefreshStatus={() => void refreshStatuses()}
        onLoadWebLLM={() => void handleLoadWebLLM()}
      />
    </div>
  );
}
export default App;
