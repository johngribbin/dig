import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HolographicCorridor } from './components/Corridor/HolographicCorridor';
import { ArtifactInspector } from './components/HUD/ArtifactInspector';
import {
  EngineModal,
  type LocalModelOption,
} from './components/HUD/EngineModal';
import { AudiobookBar } from './components/HUD/AudiobookBar';
import {
  DieHairlineIcon,
  SearchReticleIcon,
  SettingsHairlineIcon,
} from './components/Icons';
import type {
  Artifact,
  Binder,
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
import { LlamaServerAdapter } from './core/inference/llamaServer';
import {
  addArtifactToBinder,
  createBinder,
  initializeVault,
  removeArtifactFromBinder,
  saveArtifact,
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

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Two local llama-server endpoints: Qwen4-35B-A3B (:8080) & LiquidAI LFM3-1.7B (:8081)
  const qwen4Adapter = useMemo(
    () => new LlamaServerAdapter('http://127.0.0.1:8080'),
    []
  );
  const lfm3Adapter = useMemo(
    () => new LlamaServerAdapter('http://127.0.0.1:8081'),
    []
  );

  const [activeModelId, setActiveModelId] = useState<string>('qwen4');
  const [catalogVersion, setCatalogVersion] = useState<number>(0);
  const [models, setModels] = useState<LocalModelOption[]>([
    {
      id: 'qwen4',
      label: 'Qwen4-35B-A3B (32.9 GB)',
      url: 'http://127.0.0.1:8080',
      ready: false,
    },
    {
      id: 'lfm3',
      label: 'LiquidAI LFM3-1.7B (1.0 GB)',
      url: 'http://127.0.0.1:8081',
      ready: false,
    },
  ]);

  const [voiceState, setVoiceState] = useState<VoiceState>(() =>
    voiceEngine.getState()
  );

  const artifactsRef = useRef(artifacts);
  artifactsRef.current = artifacts;

  const refreshStatuses = useCallback(async () => {
    const [q, l] = await Promise.all([
      qwen4Adapter.checkStatus(),
      lfm3Adapter.checkStatus(),
    ]);
    setModels([
      {
        id: 'qwen4',
        label: 'Qwen4-35B-A3B (32.9 GB)',
        url: 'http://127.0.0.1:8080',
        ready: q.ready,
        modelName: q.modelName,
      },
      {
        id: 'lfm3',
        label: 'LiquidAI LFM3-1.7B (1.0 GB)',
        url: 'http://127.0.0.1:8081',
        ready: l.ready,
        modelName: l.modelName,
      },
    ]);
  }, [qwen4Adapter, lfm3Adapter]);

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

  const getActiveAdapter = useCallback((): InferenceEngine => {
    return activeModelId === 'lfm3' ? lfm3Adapter : qwen4Adapter;
  }, [activeModelId, lfm3Adapter, qwen4Adapter]);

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
              ? `${displayTopic} is ${result.text}`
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

  const bookmarkBinder = binders[0] ?? null;

  const bookmarkedArtifacts = useMemo(() => {
    if (!bookmarkBinder) return [];
    const byId = new Map(artifacts.map((a) => [a.id, a]));
    return bookmarkBinder.artifactIds
      .map((id) => byId.get(id))
      .filter((a): a is Artifact => Boolean(a));
  }, [bookmarkBinder, artifacts]);

  const handleToggleBookmark = async (art: Artifact) => {
    let target = bookmarkBinder;
    if (!target) {
      target = await createBinder('Bookmarks', 'Saved Folios');
      setBinders([target]);
    }
    const alreadySaved = target.artifactIds.includes(art.id);
    const updated = alreadySaved
      ? await removeArtifactFromBinder(target.id, art.id)
      : await addArtifactToBinder(target.id, art.id);
    if (updated) {
      setBinders((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    }
  };

  const handleRemoveBookmark = async (artifactId: string) => {
    if (!bookmarkBinder) return;
    const updated = await removeArtifactFromBinder(
      bookmarkBinder.id,
      artifactId
    );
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
      .map((art) => `${art.lensLabel ?? art.title}. ${art.excavatedText}`)
      .join(' ');
    void voiceEngine.playText(`${topic}`, script);
  };

  const handleListenBookmarks = () => {
    if (bookmarkedArtifacts.length === 0) return;
    const script = bookmarkedArtifacts
      .map((art) => `${art.title}. ${art.excavatedText}`)
      .join(' ');
    void voiceEngine.playText('Bookmarks', script);
  };

  const handleOpenCatalogEntry = (entry: CatalogEntry, worldZ: number) => {
    setQuery(entry.title);
    void excavateWing(entry.title, worldZ);
  };

  // Whenever the active model changes (or comes online), seed its front shelves straight from its own weights!
  useEffect(() => {
    const adapter = getActiveAdapter();
    void infiniteCatalog
      .seedModelFromWeights(activeModelId, adapter)
      .then((changed) => {
        if (changed) setCatalogVersion((v) => v + 1);
      });
  }, [activeModelId, getActiveAdapter]);

  const handleNeedMoreTitles = useCallback(() => {
    void infiniteCatalog
      .expandFromWeights(activeModelId, getActiveAdapter())
      .then((changed) => {
        if (changed) setCatalogVersion((v) => v + 1);
      });
  }, [activeModelId, getActiveAdapter]);

  const previousTrailStop = useMemo(() => {
    if (trail.length < 2) return null;
    const currentWingId = selectedArtifact?.wingId;
    const idx = currentWingId
      ? trail.findIndex((s) => s.wingId === currentWingId)
      : trail.length - 1;
    if (idx > 0) return trail[idx - 1];
    return null;
  }, [trail, selectedArtifact?.wingId]);

  const handleGoBack = () => {
    if (!previousTrailStop) return;
    setTrail((prev) => {
      const idx = prev.findIndex((s) => s.wingId === previousTrailStop.wingId);
      return idx >= 0 ? prev.slice(0, idx + 1) : prev.slice(0, -1);
    });
    setTargetZ(previousTrailStop.z);
    if (previousTrailStop.leadArtifactId) {
      setSelectedArtifactId(previousTrailStop.leadArtifactId);
    }
  };

  const activeModel = models.find((m) => m.id === activeModelId) ?? models[0];

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none">
      {/* 3D Infinite Holographic Classical Library Corridor */}
      {/* Walls belong purely to the endless stream of unique discoverable volumes — zero stale clicks from earlier sessions */}
      <HolographicCorridor
        artifacts={[]}
        selectedArtifactId={selectedArtifactId}
        activeModelId={activeModelId}
        catalogVersion={catalogVersion}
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
        {/* Left balance spacer so search stays perfectly centered */}
        <div className="h-10 w-10 shrink-0" />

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
            placeholder="Search"
            className="min-w-0 flex-1 bg-transparent py-1 text-[13px] font-normal text-[#fffcf5] placeholder-[#b2c0de] focus:outline-none"
          />

          {query.trim().length > 0 && (
            <button
              type="submit"
              disabled={isExcavating}
              className="shrink-0 whitespace-nowrap rounded-lg border border-[#e6cb91]/50 bg-[#e6cb91]/20 px-3.5 py-1.5 text-[12px] font-medium text-[#fff8e6] transition hover:bg-[#e6cb91]/32 disabled:opacity-45"
            >
              {isExcavating ? 'Digging…' : 'Dig'}
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleWander()}
            disabled={isExcavating}
            title="Random discovery"
            aria-label="Random discovery"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#c9d4eb] transition hover:bg-white/10 hover:text-[#fff6df] disabled:opacity-45"
          >
            <DieHairlineIcon className="h-4 w-4" />
          </button>
        </form>

        {/* Top-Right Minimal Settings Icon (Model dropdown + Bookmarks) */}
        <div className="pointer-events-auto flex shrink-0 items-center">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="glass-pill relative flex h-10 w-10 items-center justify-center rounded-xl text-[#eef3fc] transition hover:border-[#e6cb91]/60 hover:text-[#fff8e6]"
            title="Settings & Bookmarks"
            aria-label="Settings"
          >
            <SettingsHairlineIcon className="h-4 w-4" />
            <span
              className={`absolute right-2 top-2 h-1.5 w-1.5 rounded-full ${
                activeModel?.ready ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </button>
        </div>
      </header>

      {/* Transient Digging Progress Pill (only visible while Qwen4 is generating) */}
      {excavationProgress && (
        <div className="pointer-events-none fixed left-1/2 top-[72px] z-20 -translate-x-1/2">
          <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium text-[#fff4d4]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f0d494]" />
            <span>{excavationProgress}</span>
          </div>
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
          isBookmarked={Boolean(
            bookmarkBinder?.artifactIds.includes(selectedArtifact.id)
          )}
          isExcavating={isExcavating}
          previousTopic={previousTrailStop?.topic ?? null}
          onGoBack={handleGoBack}
          onClose={() => setSelectedArtifactId(null)}
          onDigDeeper={handleDigDeeper}
          onFollowThread={handleFollowThread}
          onSelectSibling={handleSelectArtifact}
          onToggleBookmark={(art) => void handleToggleBookmark(art)}
          onListen={handleListenArtifact}
          onListenWing={handleListenWing}
        />
      )}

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

      {/* Unified Settings Panel (Model dropdown + Bookmarks list) */}
      <EngineModal
        isOpen={isSettingsOpen}
        models={models}
        activeModelId={activeModelId}
        bookmarkBinder={bookmarkBinder}
        bookmarkedArtifacts={bookmarkedArtifacts}
        allArtifacts={artifacts}
        onClose={() => setIsSettingsOpen(false)}
        onSelectModel={(id) => {
          setActiveModelId(id);
          setSelectedArtifactId(null);
          setTrail([]);
          void refreshStatuses();
        }}
        onSelectBookmark={handleSelectArtifact}
        onRemoveBookmark={(id) => void handleRemoveBookmark(id)}
        onListenBookmarks={handleListenBookmarks}
      />
    </div>
  );
}
export default App;
