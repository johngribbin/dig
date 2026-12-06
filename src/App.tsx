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
import type { Artifact, Binder, InferenceEngine } from './core/types';
import {
  SPATIAL_STRATA,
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
  decodeSnapshotTokens,
  findSnapshotTopic,
  loadArchiveSnapshot,
  pickRandomSnapshotTopic,
  pickSnapshotBranchThreads,
  type ArchiveSnapshot,
} from './core/inference/snapshotArchive';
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

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const [activeModelId, setActiveModelId] = useState<string>(
    isLocalHost ? 'qwen4' : 'showcase'
  );
  const [catalogVersion, setCatalogVersion] = useState<number>(0);
  const snapshotRef = useRef<ArchiveSnapshot | null>(null);
  const [snapshotTopicCount, setSnapshotTopicCount] = useState<number>(0);
  const [models, setModels] = useState<LocalModelOption[]>([
    {
      id: 'qwen4',
      label: 'Qwen4-35B-A3B (Local :8080)',
      url: 'http://127.0.0.1:8080',
      ready: false,
    },
    {
      id: 'lfm3',
      label: 'LiquidAI LFM3-1.7B (Local :8081)',
      url: 'http://127.0.0.1:8081',
      ready: false,
    },
    {
      id: 'showcase',
      label: 'Qwen4-35B-A3B (Web Showcase)',
      url: './archive-snapshot.json',
      ready: false,
    },
  ]);

  const [voiceState, setVoiceState] = useState<VoiceState>(() =>
    voiceEngine.getState()
  );

  const artifactsRef = useRef(artifacts);
  artifactsRef.current = artifacts;

  const refreshStatuses = useCallback(
    async (allowAutoSelect = false) => {
      const [q, l, snap] = await Promise.all([
        qwen4Adapter.checkStatus(),
        lfm3Adapter.checkStatus(),
        loadArchiveSnapshot(),
      ]);

      if (snap) {
        snapshotRef.current = snap;
        setSnapshotTopicCount(snap.topics.length);
        infiniteCatalog.setStaticCatalog(
          'showcase',
          snap.topics.map((t) => ({
            title: t.title,
            domain: t.domain,
            accent: t.accent,
          }))
        );
        setCatalogVersion((v) => v + 1);
      }

      setModels([
        {
          id: 'qwen4',
          label: 'Qwen4-35B-A3B (Local :8080)',
          url: 'http://127.0.0.1:8080',
          ready: q.ready,
          modelName: q.modelName,
        },
        {
          id: 'lfm3',
          label: 'LiquidAI LFM3-1.7B (Local :8081)',
          url: 'http://127.0.0.1:8081',
          ready: l.ready,
          modelName: l.modelName,
        },
        {
          id: 'showcase',
          label: 'Qwen4-35B-A3B (Web Showcase)',
          url: './archive-snapshot.json',
          ready: Boolean(snap),
          modelName: snap?.modelName ?? 'Qwen4-35B-A3B-Q4_K_M',
        },
      ]);

      if (allowAutoSelect) {
        if (isLocalHost && q.ready) {
          setActiveModelId('qwen4');
        } else if (isLocalHost && l.ready) {
          setActiveModelId('lfm3');
        } else if (snap) {
          setActiveModelId('showcase');
        }
      }
    },
    [isLocalHost, qwen4Adapter, lfm3Adapter]
  );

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
    void refreshStatuses(true);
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

    const wingId = `wing-${crypto.randomUUID().slice(0, 8)}`;
    const wingAnchorZ =
      typeof forcedAnchorZ === 'number'
        ? Math.round(forcedAnchorZ)
        : Math.round(Math.min(cameraZRef.current, targetZ) - 24);
    setTargetZ(wingAnchorZ);
    setExcavationError(null);

    // Static Web Showcase mode: serve pre-excavated real Qwen4-35B-A3B snapshot entries
    if (activeModelId === 'showcase') {
      const snapshot = snapshotRef.current ?? (await loadArchiveSnapshot());
      if (!snapshot) {
        setExcavationError('Showcase snapshot could not be loaded.');
        return;
      }
      snapshotRef.current = snapshot;
      const { topic: matched, exact } = findSnapshotTopic(snapshot, cleanTopic);
      const stratum = resolveStratumForQuery(matched.title);

      const newArts: Artifact[] = WING_LENSES.map((lens, idx) => {
        const lensData = matched.lenses[lens.id];
        const tokens = decodeSnapshotTokens(lensData.p);
        const metrics = verifyExcavation(lensData.t, tokens);
        const coords = computeWingFolioCoords(wingAnchorZ, lens);
        const threads = pickSnapshotBranchThreads(matched, lensData.t, snapshot);

        return {
          id: `art-${crypto.randomUUID().slice(0, 8)}`,
          folioCode: formatFolioCode(
            stratum,
            600 + artifactsRef.current.length + idx
          ),
          title: `${matched.title} — ${lens.titleSuffix}`,
          era: `${Math.max(0, Math.round(-coords.z))}m · ${lens.label}`,
          stratumId: stratum.id,
          sectorCode: `DEPTH ${Math.max(0, Math.round(-coords.z))}m`,
          promptPrefix: lens.buildPrompt(matched.title),
          excavatedText: lensData.t,
          tokens,
          metrics,
          modelName: snapshot.modelName,
          engineKind: 'snapshot',
          coords,
          tags: matched.title
            .toLowerCase()
            .split(/\s+/)
            .filter((w) => w.length > 2),
          createdAt: Date.now() + idx,
          wingId,
          wingTopic: matched.title,
          lensLabel: lens.label,
          branchThreads: threads,
        };
      });

      await Promise.all(newArts.map((a) => saveArtifact(a)));
      setArtifacts((prev) => [...newArts, ...prev]);
      const lead = newArts[0];
      setSelectedArtifactId(lead.id);
      setTrail((prev) => [
        ...prev.slice(-5),
        {
          wingId,
          topic: matched.title,
          z: wingAnchorZ,
          leadArtifactId: lead.id,
        },
      ]);

      if (!exact) {
        setExcavationError(
          `Not in the ${snapshot.topics.length}-topic web showcase — showing closest match "${matched.title}". Run Dig locally with llama.cpp for any topic.`
        );
      }
      return;
    }

    const displayTopic =
      cleanTopic.charAt(0).toUpperCase() + cleanTopic.slice(1);
    setIsExcavating(true);
    setExcavationProgress(`Digging into ${displayTopic} (0/4)…`);

    const stratum = resolveStratumForQuery(cleanTopic);
    const adapter = getActiveAdapter();
    let completedCount = 0;
    let openedChronicle = false;
    let fallbackArtifactId: string | null = null;

    // Push breadcrumb immediately so user sees the path grow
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

          if (!fallbackArtifactId) {
            fallbackArtifactId = art.id;
          }

          // Open Overview (chronicle) once so another faster lens never flashes and then swaps text
          if (lens.id === 'chronicle') {
            openedChronicle = true;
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

      if (!openedChronicle && fallbackArtifactId) {
        const chosenId = fallbackArtifactId;
        setSelectedArtifactId(chosenId);
        setTrail((prev) =>
          prev.map((stop) =>
            stop.wingId === wingId
              ? { ...stop, leadArtifactId: chosenId }
              : stop
          )
        );
      }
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

  const handleDigDeeper = async (art: Artifact) => {
    if (isExcavating) return;

    // In Web Showcase mode, jump to the strongest connected topic in the snapshot
    if (activeModelId === 'showcase') {
      const nextThread = art.branchThreads?.[0];
      if (nextThread) {
        setQuery(nextThread);
        await excavateWing(nextThread);
      } else {
        await handleWander();
      }
      return;
    }

    setExcavationError(null);
    setIsExcavating(true);
    setExcavationProgress(`Digging deeper into ${art.title}…`);

    const stratum =
      SPATIAL_STRATA.find((s) => s.id === art.stratumId) ??
      resolveStratumForQuery(art.title);
    const probeZ = Math.round(cameraZRef.current - 14);
    setTargetZ(probeZ);

    try {
      const adapter = getActiveAdapter();
      const prefix = `${art.promptPrefix}${art.excavatedText}\n`;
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
        title: `${art.title} (Continued)`,
        era: `${Math.max(0, Math.round(-probeZ))}m · Continued`,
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
        tags: art.tags,
        createdAt: Date.now(),
        branchThreads: extractBranchThreads(result.text, art.title),
      };

      await saveArtifact(newArtifact);
      setArtifacts((prev) => [newArtifact, ...prev]);
      setSelectedArtifactId(newArtifact.id);
      setTargetZ(newArtifact.coords.z);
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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    void excavateWing(query);
  };

  const handleFollowThread = (thread: string) => {
    setQuery(thread);
    void excavateWing(thread);
  };

  const handleWander = async () => {
    if (isExcavating) return;
    setExcavationError(null);
    const seen = new Set<string>();
    for (const a of artifactsRef.current) {
      if (a.wingTopic) seen.add(a.wingTopic.toLowerCase());
      seen.add(a.title.toLowerCase());
    }

    if (activeModelId === 'showcase') {
      const snapshot = snapshotRef.current ?? (await loadArchiveSnapshot());
      if (!snapshot) return;
      const pick = pickRandomSnapshotTopic(snapshot, seen);
      setQuery(pick.title);
      await excavateWing(pick.title);
      return;
    }

    setExcavationProgress('Pulling an undiscovered volume from the weights…');
    const topic = await pickSerendipityTopic(getActiveAdapter(), seen);
    setQuery(topic);
    await excavateWing(topic);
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

  // Whenever a live local model becomes active, seed its front shelves straight from its own weights
  useEffect(() => {
    if (activeModelId === 'showcase') return;
    const adapter = getActiveAdapter();
    void infiniteCatalog
      .seedModelFromWeights(activeModelId, adapter)
      .then((changed) => {
        if (changed) setCatalogVersion((v) => v + 1);
      });
  }, [activeModelId, getActiveAdapter]);

  const handleNeedMoreTitles = useCallback(() => {
    if (activeModelId === 'showcase') return;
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
    <div className="fixed inset-0 overflow-hidden select-none">
      {/* 3D Infinite Holographic Classical Library Corridor */}
      <HolographicCorridor
        activeModelId={activeModelId}
        catalogVersion={catalogVersion}
        targetZ={targetZ}
        isExcavating={isExcavating}
        isFullscreenOverlayOpen={Boolean(selectedArtifact || isSettingsOpen)}
        onOpenCatalogEntry={handleOpenCatalogEntry}
        onNeedMoreTitles={handleNeedMoreTitles}
        onCameraZChange={(z) => {
          cameraZRef.current = z;
        }}
      />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed left-3 right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex items-center justify-between gap-2 md:left-6 md:right-6 md:top-5 md:gap-3">
        {/* Top-Left Random Discovery Dice Button (matches right settings button) */}
        <div className="pointer-events-auto flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => void handleWander()}
            disabled={isExcavating}
            title="Random discovery"
            aria-label="Random discovery"
            className="glass-pill flex h-10 w-10 items-center justify-center rounded-xl text-[#eef3fc] transition hover:border-[#e6cb91]/60 hover:text-[#fff8e6] disabled:opacity-45"
          >
            <DieHairlineIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Center Search Bar (Enter / mobile keyboard Search submits cleanly with no button) */}
        <form
          onSubmit={handleSearchSubmit}
          className="glass-pill pointer-events-auto flex h-10 min-w-0 flex-1 max-w-xl items-center gap-2.5 overflow-hidden rounded-xl px-3.5"
        >
          <SearchReticleIcon className="h-4 w-4 shrink-0 text-[#e6cb91]" />
          <input
            type="search"
            size={1}
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="w-0 min-w-0 flex-1 bg-transparent py-1 text-[16px] font-normal text-[#fffcf5] placeholder-[#b2c0de] focus:outline-none md:text-[13px]"
          />
        </form>

        {/* Top-Right Minimal Settings Icon (Model dropdown + Bookmarks) */}
        <div className="pointer-events-auto flex shrink-0 items-center">
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="glass-pill relative flex h-10 w-10 items-center justify-center rounded-xl text-[#eef3fc] transition hover:border-[#e6cb91]/60 hover:text-[#fff8e6]"
            title="Settings & Bookmarks"
            aria-label="Settings"
          >
            <SettingsHairlineIcon className="h-[18px] w-[18px]" />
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
        <div className="pointer-events-none fixed left-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+54px)] z-50 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 md:top-[72px] md:z-20">
          <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium text-[#fff4d4]">
            <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#f0d494]" />
            <span className="truncate">{excavationProgress}</span>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {excavationError && (
        <div className="glass-panel fixed left-1/2 top-24 z-50 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl border-red-400/40 px-4 py-2 text-xs text-red-100 md:top-28 md:z-40">
          <span>{excavationError}</span>
          <button
            onClick={() => setExcavationError(null)}
            className="shrink-0 font-medium text-red-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Right Frosted-Glass Artifact Inspector (Full-screen on mobile) */}
      {selectedArtifact && (
        <ArtifactInspector
          artifact={selectedArtifact}
          wingSiblings={wingSiblings}
          isBookmarked={Boolean(
            bookmarkBinder?.artifactIds.includes(selectedArtifact.id)
          )}
          isExcavating={isExcavating}
          hasAudio={voiceState.sentences.length > 0}
          previousTopic={previousTrailStop?.topic ?? null}
          onGoBack={handleGoBack}
          onClose={() => setSelectedArtifactId(null)}
          onDigDeeper={(art) => void handleDigDeeper(art)}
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
      />

      {/* Unified Settings Panel (Model dropdown + Bookmarks list) */}
      <EngineModal
        isOpen={isSettingsOpen}
        models={models}
        activeModelId={activeModelId}
        snapshotTopicCount={snapshotTopicCount}
        bookmarkBinder={bookmarkBinder}
        bookmarkedArtifacts={bookmarkedArtifacts}
        allArtifacts={artifacts}
        onClose={() => setIsSettingsOpen(false)}
        onSelectModel={(id) => {
          setActiveModelId(id);
          setSelectedArtifactId(null);
          setTrail([]);
          void refreshStatuses(false);
        }}
        onSelectBookmark={handleSelectArtifact}
        onRemoveBookmark={(id) => void handleRemoveBookmark(id)}
        onListenBookmarks={handleListenBookmarks}
      />
    </div>
  );
}
export default App;
