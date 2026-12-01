import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StudioAuthModal } from './components/StudioAuthModal';
import { ToyboxCanvas } from './components/ToyboxCanvas';
import { ToyboxPickerModal } from './components/ToyboxPickerModal';
import {
  UniversalGlbStudioModal,
  type PackCatalogEntry,
  type StudioTab,
} from './components/UniversalGlbStudioModal';
import { CHARACTER_REGISTRY } from './three/characters/registry';
import {
  buildGlbCharacterRig,
  parseAndSplitBlueyGlb,
  type ParsedBlueyGlbPack,
} from './three/glbSplitter';
import {
  CATEGORY_LIST,
  type CharacterCategory,
  type CharacterDefinition,
  type CharacterGlbBinding,
  type CharacterRig,
  type StoredCustomCharacter,
  type StoredGlbPackRecord,
  type ToyAction,
} from './types/character';
import { toyAudio } from './utils/audio';
import {
  deleteCharacterBinding,
  deleteCustomCharacter,
  deleteGlbPackRecord,
  loadAllGlbData,
  saveCharacterBinding,
  saveCustomCharacter,
  saveGlbPackRecord,
} from './utils/glbStorage';
import {
  fetchPublishedGlbBuffer,
  loadPublishedManifestOnly,
} from './utils/publishedModels';

// Mobile-safe GPU memory cap: keep up to 6 parsed GLB packs in RAM simultaneously
const MAX_PARSED_PACKS = 6;

function createEmptyPlaceholderRig(): CharacterRig {
  return {
    root: new THREE.Group(),
    baseY: 0,
    bodyType: 'biped',
    isGlbRig: true,
  };
}

export default function App() {
  const [characterIndex, setCharacterIndex] = useState(0);
  const [previewStage, setPreviewStage] = useState<CharacterCategory | null>(null);
  const [activeAction, setActiveAction] = useState<ToyAction>('idle');
  const [actionNonce, setActionNonce] = useState(0);
  const [resetCameraNonce, setResetCameraNonce] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  // Universal GLB Studio & Semi-Manual Rig Editor modal state
  const [studioState, setStudioState] = useState<{
    open: boolean;
    tab: StudioTab;
    rigCharId: string | null;
  }>({
    open: false,
    tab: 'library',
    rigCharId: null,
  });

  // In-memory admin session token (never stored in localStorage/sessionStorage)
  const [studioToken, setStudioToken] = useState<string | null>(null);
  const [pendingStudioOpen, setPendingStudioOpen] = useState<{
    tab: StudioTab;
    rigCharId: string | null;
  } | null>(null);

  // Lazy-loaded GLB Pack Catalog (metadata-first startup, on-demand parsing & LRU disposal)
  const [packCatalog, setPackCatalog] = useState<PackCatalogEntry[]>([]);
  const [publishedPackIds, setPublishedPackIds] = useState<Set<string>>(new Set());
  const [glbBindings, setGlbBindings] = useState<Record<string, CharacterGlbBinding>>({});
  const [customCharacters, setCustomCharacters] = useState<StoredCustomCharacter[]>([]);
  const [rigVersion, setRigVersion] = useState(0);

  // Active character lazy-load indicator & retry state
  const [showStageLoader, setShowStageLoader] = useState(false);
  const [stageLoadError, setStageLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const packCatalogRef = useRef<PackCatalogEntry[]>([]);
  packCatalogRef.current = packCatalog;
  const manifestUpdatedAtRef = useRef<number>(0);
  const inFlightLoadsRef = useRef<Map<string, Promise<PackCatalogEntry | null>>>(new Map());
  const activePackIdRef = useRef<string | null>(null);
  const studioOpenRef = useRef<boolean>(false);
  studioOpenRef.current = studioState.open;

  // Manifest-first instant startup: fetches ONLY tiny manifest.json + IndexedDB metadata
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [published, local] = await Promise.all([
        loadPublishedManifestOnly(),
        loadAllGlbData(),
      ]);
      if (cancelled) return;

      manifestUpdatedAtRef.current = published.manifestUpdatedAt;

      const merged = new Map<string, PackCatalogEntry>();
      published.packsMeta.forEach((meta) => {
        merged.set(meta.packId, {
          packId: meta.packId,
          fileName: meta.fileName,
          createdAt: meta.createdAt,
          source: 'published',
          publishedUrl: meta.url,
          lastUsedAt: 0,
        });
      });
      local.packs.forEach((rec) => {
        merged.set(rec.packId, {
          packId: rec.packId,
          fileName: rec.fileName,
          createdAt: rec.createdAt,
          source: 'local',
          buffer: rec.buffer,
          lastUsedAt: 0,
        });
      });

      const bindingRecord: Record<string, CharacterGlbBinding> = {};
      published.bindings.forEach((b) => {
        bindingRecord[b.characterId] = b;
      });
      local.bindings.forEach((b) => {
        bindingRecord[b.characterId] = b;
      });

      const customMap = new Map<string, StoredCustomCharacter>();
      published.customCharacters.forEach((c) => customMap.set(c.id, c));
      local.customCharacters.forEach((c) => customMap.set(c.id, c));

      setPublishedPackIds(published.publishedPackIds);
      setPackCatalog(Array.from(merged.values()));
      setGlbBindings(bindingRecord);
      setCustomCharacters(Array.from(customMap.values()));
    })();

    return () => {
      cancelled = true;
      packCatalogRef.current.forEach((entry) => entry.parsed?.dispose());
    };
  }, []);

  // Deduplicated on-demand pack loader with Browser Cache API + Mobile-Safe LRU GPU Eviction
  const ensurePackLoaded = useCallback(async (packId: string): Promise<PackCatalogEntry | null> => {
    const existing = packCatalogRef.current.find((e) => e.packId === packId);
    if (!existing) return null;

    if (existing.parsed) {
      const now = Date.now();
      existing.lastUsedAt = now;
      return existing;
    }

    const inflight = inFlightLoadsRef.current.get(packId);
    if (inflight) return inflight;

    const loadPromise = (async (): Promise<PackCatalogEntry | null> => {
      try {
        let buffer = existing.buffer;
        if (!buffer) {
          if (!existing.publishedUrl) return null;
          buffer = await fetchPublishedGlbBuffer(
            existing.publishedUrl,
            existing.createdAt || manifestUpdatedAtRef.current,
          );
        }

        const parsed = await parseAndSplitBlueyGlb(buffer, existing.fileName, 0, false);
        const now = Date.now();
        let hydratedEntry: PackCatalogEntry | null = null;
        const packsToDispose: ParsedBlueyGlbPack[] = [];

        setPackCatalog((prev) => {
          const updated = prev.map((entry) => {
            if (entry.packId !== packId) return entry;
            hydratedEntry = {
              ...entry,
              buffer,
              parsed,
              lastUsedAt: now,
            };
            return hydratedEntry;
          });

          // Mobile-safe LRU eviction when too many heavy GLB packs are in GPU memory
          if (!studioOpenRef.current) {
            const parsedList = updated.filter((e) => Boolean(e.parsed));
            if (parsedList.length > MAX_PARSED_PACKS) {
              const evictCandidates = parsedList
                .filter((e) => e.packId !== packId && e.packId !== activePackIdRef.current)
                .sort((a, b) => a.lastUsedAt - b.lastUsedAt);

              const excessCount = parsedList.length - MAX_PARSED_PACKS;
              const toEvictIds = new Set(
                evictCandidates.slice(0, excessCount).map((e) => e.packId),
              );

              if (toEvictIds.size > 0) {
                return updated.map((entry) => {
                  if (!toEvictIds.has(entry.packId) || !entry.parsed) return entry;
                  packsToDispose.push(entry.parsed);
                  return {
                    ...entry,
                    parsed: undefined,
                    // Published packs can release buffer too since Cache API holds the binary
                    buffer: entry.source === 'published' ? undefined : entry.buffer,
                  };
                });
              }
            }
          }

          return updated;
        });

        if (packsToDispose.length > 0) {
          window.setTimeout(() => {
            packsToDispose.forEach((p) => p.dispose());
          }, 0);
        }

        setRigVersion((v) => v + 1);
        return (
          hydratedEntry ?? {
            ...existing,
            buffer,
            parsed,
            lastUsedAt: now,
          }
        );
      } finally {
        inFlightLoadsRef.current.delete(packId);
      }
    })();

    inFlightLoadsRef.current.set(packId, loadPromise);
    return loadPromise;
  }, []);

  const packLookup = useMemo(() => {
    const map = new Map<string, PackCatalogEntry>();
    packCatalog.forEach((entry) => map.set(entry.packId, entry));
    return map;
  }, [packCatalog]);

  // Unified character list: all 22 built-ins + all custom GLB toys available immediately from manifest
  const allCharacters: CharacterDefinition[] = useMemo(() => {
    const builtIns: CharacterDefinition[] = CHARACTER_REGISTRY.map((baseChar) => {
      const binding = glbBindings[baseChar.id];
      if (!binding) return baseChar;
      const packEntry = packLookup.get(binding.packId);
      if (!packEntry?.parsed) return baseChar;
      const cluster = packEntry.parsed.clusters.find((c) => c.id === binding.clusterId);
      if (!cluster) return baseChar;

      const parsedPack = packEntry.parsed;
      return {
        ...baseChar,
        build: () =>
          buildGlbCharacterRig(
            parsedPack,
            cluster,
            binding.targetHeight,
            binding.facingYaw,
            {
              rigMode: binding.rigMode,
              rigConfig: binding.rigConfig,
            },
          ),
      };
    });

    const customs: CharacterDefinition[] = [];
    for (const cc of customCharacters) {
      const binding = glbBindings[cc.id];
      if (!binding) continue;
      const packEntry = packLookup.get(binding.packId);
      if (!packEntry) continue;
      const cluster = packEntry.parsed?.clusters.find((c) => c.id === binding.clusterId);
      const parsedPack = packEntry.parsed;

      customs.push({
        id: cc.id,
        name: cc.name,
        category: cc.category,
        greetingId: cc.greetingId,
        accentColor: cc.accentColor,
        iconEmoji: cc.iconEmoji,
        soundStyle: cc.soundStyle,
        isCustom: true,
        build: () =>
          parsedPack && cluster
            ? buildGlbCharacterRig(
                parsedPack,
                cluster,
                binding.targetHeight,
                binding.facingYaw,
                {
                  rigMode: binding.rigMode,
                  rigConfig: binding.rigConfig,
                },
              )
            : createEmptyPlaceholderRig(),
      });
    }

    return [...builtIns, ...customs];
  }, [glbBindings, customCharacters, packLookup]);

  // Clamp index safely if a custom toy was deleted
  useEffect(() => {
    if (characterIndex >= allCharacters.length) {
      setCharacterIndex(0);
    }
  }, [characterIndex, allCharacters.length]);

  const activeCharacter = allCharacters[characterIndex] ?? allCharacters[0];
  const activeBinding = glbBindings[activeCharacter.id];
  const activePackEntry = activeBinding ? packLookup.get(activeBinding.packId) : undefined;
  activePackIdRef.current = activeBinding?.packId ?? null;

  const isActiveGlbPending = Boolean(
    !previewStage && activeBinding && activePackEntry && !activePackEntry.parsed && !stageLoadError,
  );

  // Lazy-load ONLY the currently selected character's .GLB pack on demand
  useEffect(() => {
    setStageLoadError(null);
    setShowStageLoader(false);

    if (previewStage || !activeBinding || !activePackEntry || activePackEntry.parsed) {
      return;
    }

    let cancelled = false;
    // Anti-flicker 120ms delay: cached loads never flash a spinner
    const loaderTimer = window.setTimeout(() => {
      if (!cancelled) setShowStageLoader(true);
    }, 120);

    void ensurePackLoaded(activeBinding.packId)
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded?.parsed) {
          setStageLoadError(`Model 3D ${activeCharacter.name} gagal dimuat.`);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStageLoadError(`Gagal mengunduh model 3D ${activeCharacter.name}.`);
        }
      })
      .finally(() => {
        window.clearTimeout(loaderTimer);
        if (!cancelled) setShowStageLoader(false);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(loaderTimer);
    };
  }, [
    previewStage,
    activeBinding,
    activePackEntry,
    activeCharacter.name,
    ensurePackLoaded,
    retryNonce,
  ]);

  const customGlbActiveIds = useMemo(() => {
    const ids = new Set<string>();
    Object.values(glbBindings).forEach((b) => {
      if (packLookup.has(b.packId)) {
        ids.add(b.characterId);
      }
    });
    return ids;
  }, [glbBindings, packLookup]);

  const currentStageCategory: CharacterCategory =
    previewStage ?? activeCharacter.category;

  const previewCategoryMeta = previewStage
    ? CATEGORY_LIST.find((c) => c.id === previewStage)
    : null;

  const announceCharacter = useCallback((char: CharacterDefinition) => {
    toyAudio.playCharacterIntro(char.soundStyle);
    toyAudio.speakGreeting(char.greetingId, char.soundStyle);
  }, []);

  const switchToIndex = useCallback(
    (nextIdx: number) => {
      const len = allCharacters.length;
      if (len === 0) return;
      const wrapped = ((nextIdx % len) + len) % len;
      const nextChar = allCharacters[wrapped];
      setPreviewStage(null);
      setCharacterIndex(wrapped);
      setActiveAction('idle');
      announceCharacter(nextChar);
    },
    [allCharacters, announceCharacter],
  );

  const handleSelectCharacter = useCallback(
    (char: CharacterDefinition) => {
      const idx = allCharacters.findIndex((c) => c.id === char.id);
      if (idx >= 0) {
        setPreviewStage(null);
        setCharacterIndex(idx);
        setActiveAction('idle');
        setIsPickerOpen(false);
        announceCharacter(char);
      }
    },
    [allCharacters, announceCharacter],
  );

  const handleJumpToCharacter = useCallback(
    (characterId: string) => {
      const idx = allCharacters.findIndex((c) => c.id === characterId);
      if (idx >= 0) {
        setPreviewStage(null);
        setCharacterIndex(idx);
        setActiveAction('idle');
        setIsPickerOpen(false);
        announceCharacter(allCharacters[idx]);
      }
    },
    [allCharacters, announceCharacter],
  );

  const handlePreviewStage = useCallback((cat: CharacterCategory) => {
    setPreviewStage(cat);
    setActiveAction('idle');
    setIsPickerOpen(false);
    toyAudio.playWhoosh();
    const meta = CATEGORY_LIST.find((c) => c.id === cat);
    if (meta) {
      toyAudio.speakGreeting(`Ini ${meta.stageTitle}! Mainannya segera hadir ya!`, 'sweet');
    }
  }, []);

  const handleReturnFromPreview = useCallback(() => {
    setPreviewStage(null);
    setActiveAction('idle');
    announceCharacter(activeCharacter);
  }, [activeCharacter, announceCharacter]);

  const handleBadgeTap = useCallback(() => {
    if (previewStage && previewCategoryMeta) {
      toyAudio.playPop('sweet');
      toyAudio.speakGreeting(
        `Ini ${previewCategoryMeta.stageTitle}! Mainannya segera hadir ya!`,
        'sweet',
      );
      return;
    }
    toyAudio.playPop(activeCharacter.soundStyle);
    toyAudio.speakGreeting(activeCharacter.greetingId, activeCharacter.soundStyle);
    setActiveAction('wave');
    setActionNonce((n) => n + 1);
  }, [activeCharacter, previewStage, previewCategoryMeta]);

  const handleActionPress = useCallback(
    (act: ToyAction) => {
      if (previewStage) {
        setPreviewStage(null);
      }
      if ((act === 'dance' || act === 'sleep') && activeAction === act) {
        setActiveAction('idle');
        setActionNonce((n) => n + 1);
        toyAudio.playPop(activeCharacter.soundStyle);
        return;
      }

      setActiveAction(act);
      setActionNonce((n) => n + 1);

      switch (act) {
        case 'jump':
          toyAudio.playBoing(activeCharacter.soundStyle);
          break;
        case 'dance':
          toyAudio.playDanceMelody(activeCharacter.soundStyle);
          break;
        case 'wave':
          toyAudio.playGiggleChime(activeCharacter.soundStyle);
          break;
        case 'sleep':
          toyAudio.playLullaby(activeCharacter.soundStyle);
          break;
        default:
          toyAudio.playPop(activeCharacter.soundStyle);
      }
    },
    [activeAction, activeCharacter.soundStyle, previewStage],
  );

  const handleCharacterTap = useCallback(() => {
    setActiveAction('tapReact');
    setActionNonce((n) => n + 1);
    toyAudio.playGiggleChime(activeCharacter.soundStyle);
  }, [activeCharacter.soundStyle]);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      toyAudio.setMuted(next);
      if (!next) {
        toyAudio.playPop('playful');
      }
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    setResetCameraNonce((n) => n + 1);
    toyAudio.playPop('playful');
  }, []);

  const handleOpenPicker = useCallback(() => {
    toyAudio.playPop('sweet');
    setIsPickerOpen(true);
  }, []);

  const handleOpenGlbStudio = useCallback(
    async (tab: StudioTab = 'library', rigCharId: string | null = null) => {
      toyAudio.playPop('playful');
      if (studioToken) {
        try {
          const res = await fetch('/api/studio-auth?action=verify', {
            headers: { Authorization: `Bearer ${studioToken}` },
            cache: 'no-store',
          });
          if (res.ok) {
            setStudioState({ open: true, tab, rigCharId });
            return;
          }
        } catch {
          // Fall through to re-authentication
        }
        setStudioToken(null);
      }
      setPendingStudioOpen({ tab, rigCharId });
    },
    [studioToken],
  );

  const handleStudioAuthenticated = useCallback(
    (token: string) => {
      setStudioToken(token);
      const target = pendingStudioOpen ?? { tab: 'library' as StudioTab, rigCharId: null };
      setPendingStudioOpen(null);
      setStudioState({ open: true, tab: target.tab, rigCharId: target.rigCharId });
    },
    [pendingStudioOpen],
  );

  const handleLockStudio = useCallback(() => {
    setStudioToken(null);
    setStudioState((prev) => ({ ...prev, open: false }));
    toyAudio.playPop('warm');
  }, []);

  // Universal GLB Studio CRUD handlers
  const handleUploadPack = useCallback(
    async (
      buffer: ArrayBuffer,
      fileName: string,
      parsed: ParsedBlueyGlbPack,
    ): Promise<string> => {
      const packId = `pack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const now = Date.now();
      const record: StoredGlbPackRecord = {
        packId,
        fileName,
        buffer,
        createdAt: now,
      };
      await saveGlbPackRecord(record);
      const newEntry: PackCatalogEntry = {
        packId,
        fileName,
        createdAt: now,
        source: 'local',
        buffer,
        parsed,
        lastUsedAt: now,
      };
      setPackCatalog((prev) => [newEntry, ...prev]);
      return packId;
    },
    [],
  );

  const handleDeletePack = useCallback(
    async (packId: string) => {
      const target = packCatalogRef.current.find((e) => e.packId === packId);
      await deleteGlbPackRecord(packId);

      const affectedBindings = Object.values(glbBindings).filter((b) => b.packId === packId);
      for (const b of affectedBindings) {
        const isCustom = customCharacters.some((c) => c.id === b.characterId);
        if (isCustom) {
          await deleteCustomCharacter(b.characterId);
        } else {
          await deleteCharacterBinding(b.characterId);
        }
      }

      setPackCatalog((prev) => prev.filter((e) => e.packId !== packId));
      setGlbBindings((prev) => {
        const next = { ...prev };
        affectedBindings.forEach((b) => delete next[b.characterId]);
        return next;
      });
      setCustomCharacters((prev) =>
        prev.filter((c) => !affectedBindings.some((b) => b.characterId === c.id)),
      );
      setRigVersion((v) => v + 1);
      setActiveAction('idle');

      if (target?.parsed) {
        const oldParsed = target.parsed;
        window.setTimeout(() => oldParsed.dispose(), 0);
      }
    },
    [glbBindings, customCharacters],
  );

  const handleSaveBinding = useCallback(async (binding: CharacterGlbBinding) => {
    await saveCharacterBinding(binding);
    setGlbBindings((prev) => ({ ...prev, [binding.characterId]: binding }));
    setRigVersion((v) => v + 1);
    setActiveAction('idle');
    toyAudio.playGiggleChime('playful');
  }, []);

  const handleDeleteBinding = useCallback(async (characterId: string) => {
    await deleteCharacterBinding(characterId);
    setGlbBindings((prev) => {
      const next = { ...prev };
      delete next[characterId];
      return next;
    });
    setRigVersion((v) => v + 1);
    setActiveAction('idle');
    toyAudio.playPop('warm');
  }, []);

  const handleCreateCustomCharacter = useCallback(
    async (char: StoredCustomCharacter, binding: CharacterGlbBinding) => {
      await saveCustomCharacter(char);
      await saveCharacterBinding(binding);
      setCustomCharacters((prev) => [...prev, char]);
      setGlbBindings((prev) => ({ ...prev, [binding.characterId]: binding }));
      setRigVersion((v) => v + 1);
      toyAudio.playGiggleChime(char.soundStyle);
    },
    [],
  );

  const handleDeleteCustomCharacter = useCallback(async (characterId: string) => {
    await deleteCustomCharacter(characterId);
    setCustomCharacters((prev) => prev.filter((c) => c.id !== characterId));
    setGlbBindings((prev) => {
      const next = { ...prev };
      delete next[characterId];
      return next;
    });
    setRigVersion((v) => v + 1);
    setActiveAction('idle');
    toyAudio.playPop('warm');
  }, []);

  // Avoid double pop-in while a GLB is actively downloading; fall back cleanly on error for built-ins
  const canvasCharacter =
    previewStage || isActiveGlbPending
      ? null
      : activeCharacter.isCustom && stageLoadError
        ? null
        : activeCharacter;

  return (
    <main className="relative w-full h-full overflow-hidden">
      {/* Full-Viewport 3D Toybox Stage (paused cleanly while 3D Rig Editor studio is open) */}
      <ToyboxCanvas
        character={canvasCharacter}
        rigVersion={rigVersion}
        stageCategory={currentStageCategory}
        action={activeAction}
        actionNonce={actionNonce}
        resetCameraNonce={resetCameraNonce}
        paused={studioState.open}
        onCharacterTap={handleCharacterTap}
        onActionComplete={setActiveAction}
      />

      {/* Gentle, Solid-Card On-Demand GLB Loading Pill (only shown if load > 120ms) */}
      {showStageLoader && !previewStage && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
          <div className="flex items-center gap-3 rounded-3xl bg-[#FFFDF8] border-3 border-white px-5 py-3.5 shadow-[0_8px_24px_rgba(43,36,64,0.16)]">
            <Loader2 className="w-6 h-6 text-[#38BDF8] animate-spin shrink-0" />
            <span className="font-display text-base sm:text-lg font-bold text-[#2B2440]">
              Menyiapkan {activeCharacter.name}...
            </span>
          </div>
        </div>
      )}

      {/* Friendly Retry Pill if Network Fails While Downloading a Published GLB */}
      {stageLoadError && !showStageLoader && !previewStage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-2xl bg-[#FFFDF8] border-2 border-[#FDA4AF] px-4 py-2.5 shadow-lg max-w-[92vw]">
          <span className="text-xs sm:text-sm font-bold text-[#BE123C] truncate">
            {stageLoadError}
          </span>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="px-3 py-1.5 rounded-xl bg-[#0284C7] text-white font-display text-xs font-bold hover:bg-[#0369A1] cursor-pointer whitespace-nowrap shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Top Floating Bar */}
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-3 sm:px-6 pt-3 sm:pt-5">
        {/* Left: Character Badge (Tap to repeat Indonesian greeting!) */}
        <div className="pointer-events-auto flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleBadgeTap}
            aria-label={
              previewCategoryMeta
                ? `Panggung ${previewCategoryMeta.stageTitle}`
                : `Sapa ${activeCharacter.name}`
            }
            className="toy-btn flex items-center gap-2.5 min-h-[56px] sm:min-h-[60px] pl-3.5 pr-5 rounded-full bg-[#FFFDF8]/95 border-3 border-white shadow-[0_5px_0_rgba(43,36,64,0.14)] cursor-pointer max-w-[65vw] sm:max-w-xs"
          >
            <span className="text-2xl sm:text-3xl shrink-0" aria-hidden="true">
              {previewCategoryMeta
                ? previewCategoryMeta.emoji
                : activeCharacter.iconEmoji}
            </span>
            <span className="font-display text-lg sm:text-2xl font-bold text-[#2B2440] truncate">
              {previewCategoryMeta
                ? previewCategoryMeta.stageTitle
                : activeCharacter.name}
            </span>
          </button>

          {previewStage && (
            <button
              type="button"
              onClick={handleReturnFromPreview}
              className="toy-btn flex items-center gap-1.5 min-h-[56px] px-4 rounded-full bg-[#38BDF8] text-white font-display text-base font-bold shadow-[0_5px_0_#0284C7] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Kembali</span>
            </button>
          )}
        </div>

        {/* Right: Audio Mute Toggle + Reset Camera */}
        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Nyalakan Suara' : 'Matikan Suara'}
            className={`toy-btn flex items-center justify-center w-[56px] h-[56px] sm:w-[60px] sm:h-[60px] rounded-full border-3 border-white shadow-[0_5px_0_rgba(43,36,64,0.14)] cursor-pointer ${
              isMuted
                ? 'bg-[#FFE4E6] text-[#E11D48]'
                : 'bg-[#FFFDF8]/95 text-[#2B2440]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="w-7 h-7 stroke-[2.5]" />
            ) : (
              <Volume2 className="w-7 h-7 stroke-[2.5]" />
            )}
          </button>

          <button
            type="button"
            onClick={handleResetCamera}
            aria-label="Reset Kamera"
            className="toy-btn flex items-center justify-center w-[56px] h-[56px] sm:w-[60px] sm:h-[60px] rounded-full bg-[#FFFDF8]/95 text-[#2B2440] border-3 border-white shadow-[0_5px_0_rgba(43,36,64,0.14)] cursor-pointer"
          >
            <RotateCcw className="w-7 h-7 stroke-[2.5]" />
          </button>
        </div>
      </header>

      {/* Floating Left & Right Prev / Next Arrows */}
      {!previewStage && (
        <>
          <button
            type="button"
            onClick={() => switchToIndex(characterIndex - 1)}
            aria-label="Mainan Sebelumnya"
            className="toy-btn fixed left-2.5 sm:left-5 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] rounded-full bg-[#FFFDF8]/88 text-[#2B2440] border-3 border-white shadow-[0_5px_0_rgba(43,36,64,0.14)] cursor-pointer"
          >
            <ChevronLeft className="w-8 h-8 stroke-[3]" />
          </button>

          <button
            type="button"
            onClick={() => switchToIndex(characterIndex + 1)}
            aria-label="Mainan Berikutnya"
            className="toy-btn fixed right-2.5 sm:right-5 top-1/2 -translate-y-1/2 z-20 flex items-center justify-center w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] rounded-full bg-[#FFFDF8]/88 text-[#2B2440] border-3 border-white shadow-[0_5px_0_rgba(43,36,64,0.14)] cursor-pointer"
          >
            <ChevronRight className="w-8 h-8 stroke-[3]" />
          </button>
        </>
      )}

      {/* Bottom Floating Action Bar */}
      <nav
        aria-label="Aksi Mainan"
        className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 flex justify-center px-2 sm:px-6 pb-3 sm:pb-5"
      >
        <div className="pointer-events-auto flex items-center justify-center gap-1.5 sm:gap-3 bg-[#FFFDF8]/92 border-3 border-white rounded-[28px] sm:rounded-[32px] p-1.5 sm:p-2.5 shadow-[0_8px_24px_rgba(43,36,64,0.15)] max-w-[calc(100vw-16px)]">
          {/* 4 Colorful Action Buttons */}
          <button
            type="button"
            onClick={() => handleActionPress('jump')}
            className={`toy-btn flex flex-col items-center justify-center min-w-[58px] sm:min-w-[82px] h-[58px] sm:h-[68px] px-1.5 sm:px-3.5 rounded-[20px] sm:rounded-[22px] bg-[#38BDF8] text-white shadow-[0_4px_0_#0284C7] cursor-pointer ${
              activeAction === 'jump' ? 'ring-4 ring-[#FDE047]' : ''
            }`}
          >
            <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
              🦘
            </span>
            <span className="font-display text-[11px] sm:text-sm font-bold mt-1 whitespace-nowrap">
              Lompat
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleActionPress('dance')}
            className={`toy-btn flex flex-col items-center justify-center min-w-[58px] sm:min-w-[82px] h-[58px] sm:h-[68px] px-1.5 sm:px-3.5 rounded-[20px] sm:rounded-[22px] bg-[#FBBF24] text-[#3B2600] shadow-[0_4px_0_#D97706] cursor-pointer ${
              activeAction === 'dance' ? 'ring-4 ring-[#FF6B9D]' : ''
            }`}
          >
            <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
              🎵
            </span>
            <span className="font-display text-[11px] sm:text-sm font-bold mt-1 whitespace-nowrap">
              Menari
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleActionPress('wave')}
            className={`toy-btn flex flex-col items-center justify-center min-w-[58px] sm:min-w-[82px] h-[58px] sm:h-[68px] px-1.5 sm:px-3.5 rounded-[20px] sm:rounded-[22px] bg-[#34D399] text-[#053827] shadow-[0_4px_0_#059669] cursor-pointer ${
              activeAction === 'wave' ? 'ring-4 ring-[#FDE047]' : ''
            }`}
          >
            <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
              👋
            </span>
            <span className="font-display text-[11px] sm:text-sm font-bold mt-1 whitespace-nowrap">
              Melambai
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleActionPress('sleep')}
            className={`toy-btn flex flex-col items-center justify-center min-w-[58px] sm:min-w-[82px] h-[58px] sm:h-[68px] px-1.5 sm:px-3.5 rounded-[20px] sm:rounded-[22px] bg-[#A78BFA] text-white shadow-[0_4px_0_#7C3AED] cursor-pointer ${
              activeAction === 'sleep' ? 'ring-4 ring-[#FDE047]' : ''
            }`}
          >
            <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
              😴
            </span>
            <span className="font-display text-[11px] sm:text-sm font-bold mt-1 whitespace-nowrap">
              Tidur
            </span>
          </button>

          {/* Prominent Kotak Mainan Button */}
          <button
            type="button"
            onClick={handleOpenPicker}
            className="toy-btn flex flex-col sm:flex-row items-center justify-center sm:gap-2 min-w-[68px] sm:min-w-[162px] h-[58px] sm:h-[68px] px-2 sm:px-5 rounded-[20px] sm:rounded-[22px] bg-[#FF6B9D] text-white shadow-[0_4px_0_#DB2777] hover:bg-[#F7588E] cursor-pointer"
          >
            <span className="text-2xl sm:text-3xl leading-none" aria-hidden="true">
              🧸
            </span>
            <span className="font-display text-[10px] sm:text-base font-bold mt-1 sm:mt-0 whitespace-nowrap">
              Kotak Mainan
            </span>
          </button>
        </div>
      </nav>

      {/* Kotak Mainan Modal */}
      <ToyboxPickerModal
        isOpen={isPickerOpen}
        allCharacters={allCharacters}
        activeCharacterId={activeCharacter.id}
        previewStageCategory={previewStage}
        customGlbActiveIds={customGlbActiveIds}
        isStudioUnlocked={Boolean(studioToken)}
        onSelectCharacter={handleSelectCharacter}
        onPreviewStage={handlePreviewStage}
        onOpenGlbStudio={(tab, charId) => void handleOpenGlbStudio(tab, charId)}
        onClose={() => setIsPickerOpen(false)}
      />

      {/* Server-Verified Admin Password Gate for GLB Upload & Rig Editor */}
      <StudioAuthModal
        isOpen={pendingStudioOpen !== null}
        onAuthenticated={handleStudioAuthenticated}
        onClose={() => setPendingStudioOpen(null)}
      />

      {/* Universal GLB Studio & Semi-Manual 3D Rigging Editor */}
      <UniversalGlbStudioModal
        isOpen={studioState.open && Boolean(studioToken)}
        initialTab={studioState.tab}
        initialRigCharacterId={studioState.rigCharId}
        allCharacters={allCharacters}
        packs={packCatalog}
        publishedPackIds={publishedPackIds}
        bindings={glbBindings}
        customCharacters={customCharacters}
        onEnsurePackLoaded={ensurePackLoaded}
        onUploadPack={handleUploadPack}
        onDeletePack={handleDeletePack}
        onSaveBinding={handleSaveBinding}
        onDeleteBinding={handleDeleteBinding}
        onCreateCustomCharacter={handleCreateCustomCharacter}
        onDeleteCustomCharacter={handleDeleteCustomCharacter}
        onJumpToCharacter={handleJumpToCharacter}
        onLockStudio={handleLockStudio}
        onClose={() => setStudioState((prev) => ({ ...prev, open: false }))}
      />
    </main>
  );
}
