import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CATEGORY_LIST,
  type BlueyFamilySlotId,
  type CharacterCategory,
  type CharacterDefinition,
  type CharacterGlbBinding,
  type StoredCustomCharacter,
} from '../types/character';
import type { SoundStyle } from '../utils/audio';
import {
  autoMatchBlueySlots,
  BLUEY_SLOT_META,
  estimateClusterRigConfig,
  parseAndSplitBlueyGlb,
  renderClusterThumbnails,
  type ExtractedGlbCluster,
  type ParsedBlueyGlbPack,
} from '../three/glbSplitter';
import { CHARACTER_REGISTRY } from '../three/characters/registry';
import { buildPublishBundle, triggerBlobDownload } from '../utils/publishedModels';
import { SemiManualRigEditor, type SemiManualRigSaveResult } from './SemiManualRigEditor';

export interface PackCatalogEntry {
  packId: string;
  fileName: string;
  createdAt: number;
  source: 'published' | 'local';
  publishedUrl?: string;
  buffer?: ArrayBuffer;
  parsed?: ParsedBlueyGlbPack;
  lastUsedAt: number;
}

export type StudioTab = 'library' | 'rig' | 'publish';

interface UniversalGlbStudioModalProps {
  isOpen: boolean;
  initialTab?: StudioTab;
  initialRigCharacterId?: string | null;
  allCharacters: CharacterDefinition[];
  packs: PackCatalogEntry[];
  publishedPackIds: Set<string>;
  bindings: Record<string, CharacterGlbBinding>;
  customCharacters: StoredCustomCharacter[];
  onEnsurePackLoaded: (packId: string) => Promise<PackCatalogEntry | null>;
  onUploadPack: (
    buffer: ArrayBuffer,
    fileName: string,
    parsed: ParsedBlueyGlbPack,
  ) => Promise<string>;
  onDeletePack: (packId: string) => Promise<void>;
  onSaveBinding: (binding: CharacterGlbBinding) => Promise<void>;
  onDeleteBinding: (characterId: string) => Promise<void>;
  onCreateCustomCharacter: (
    char: StoredCustomCharacter,
    binding: CharacterGlbBinding,
  ) => Promise<void>;
  onDeleteCustomCharacter: (characterId: string) => Promise<void>;
  onJumpToCharacter: (characterId: string) => void;
  onLockStudio: () => void;
  onClose: () => void;
}

const QUICK_EMOJIS = ['🧸', '🐶', '🐱', '🦊', '🦄', '🤖', '🐻', '🐰', '🦕', '🦋', '👑', '🌟'];

const CATEGORY_ACCENT: Record<CharacterCategory, string> = {
  kartun: '#38BDF8',
  sanrio: '#F472B6',
  dinosaurus: '#34D399',
  hewan: '#F59E0B',
};

const TARGET_HEIGHT_BY_BUILTIN: Record<string, number> = {
  bluey: 1.56,
  bingo: 1.34,
  dad: 1.98,
  mom: 1.88,
};

function getDefaultHeightForCharacter(characterId: string): number {
  return TARGET_HEIGHT_BY_BUILTIN[characterId] ?? 1.65;
}

export function UniversalGlbStudioModal({
  isOpen,
  initialTab = 'library',
  initialRigCharacterId = null,
  allCharacters,
  packs,
  publishedPackIds,
  bindings,
  customCharacters,
  onEnsurePackLoaded,
  onUploadPack,
  onDeletePack,
  onSaveBinding,
  onDeleteBinding,
  onCreateCustomCharacter,
  onDeleteCustomCharacter,
  onJumpToCharacter,
  onLockStudio,
  onClose,
}: UniversalGlbStudioModalProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [assignMode, setAssignMode] = useState<'replace' | 'new'>('replace');
  const [replaceTargetId, setReplaceTargetId] = useState<string>('bluey');

  // Custom new toy form state
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<CharacterCategory>('kartun');
  const [newEmoji, setNewEmoji] = useState('🧸');
  const [newSoundStyle, setNewSoundStyle] = useState<SoundStyle>('playful');
  const [newGreeting, setNewGreeting] = useState('');

  // Rig Editor selected character & on-demand pack hydration state
  const [rigCharacterId, setRigCharacterId] = useState<string | null>(initialRigCharacterId);
  const [hydratingPackId, setHydratingPackId] = useState<string | null>(null);

  // Upload state & thumbnail cache for packs loaded lazily
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [thumbCache, setThumbCache] = useState<Record<string, Record<string, string>>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const packMap = useMemo(() => {
    const map = new Map<string, PackCatalogEntry>();
    packs.forEach((p) => map.set(p.packId, p));
    return map;
  }, [packs]);

  const activeBoundEntries = useMemo(() => {
    const list: Array<{
      character: CharacterDefinition;
      binding: CharacterGlbBinding;
      packEntry: PackCatalogEntry;
      cluster: ExtractedGlbCluster | null;
    }> = [];
    for (const char of allCharacters) {
      const binding = bindings[char.id];
      if (!binding) continue;
      const packEntry = packMap.get(binding.packId);
      if (!packEntry) continue;
      const cluster = packEntry.parsed?.clusters.find((c) => c.id === binding.clusterId) ?? null;
      list.push({ character: char, binding, packEntry, cluster });
    }
    return list;
  }, [allCharacters, bindings, packMap]);

  // Sync open props
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setActiveTab(initialTab);
    if (initialRigCharacterId && bindings[initialRigCharacterId]) {
      setRigCharacterId(initialRigCharacterId);
    } else if (activeBoundEntries.length > 0 && !rigCharacterId) {
      setRigCharacterId(activeBoundEntries[0].character.id);
    }
    if (packs.length > 0 && (!selectedPackId || !packMap.has(selectedPackId))) {
      const first = packs[0];
      setSelectedPackId(first.packId);
      setSelectedClusterId(first.parsed?.clusters[0]?.id ?? null);
    }
  }, [
    isOpen,
    initialTab,
    initialRigCharacterId,
    bindings,
    packs,
    packMap,
    selectedPackId,
    activeBoundEntries,
    rigCharacterId,
  ]);

  const selectedPackEntry = selectedPackId ? packMap.get(selectedPackId) ?? null : null;

  // On-demand hydration when selecting a lazy-loaded pack in Tab 1 (Koleksi .GLB)
  useEffect(() => {
    if (!isOpen || activeTab !== 'library' || !selectedPackEntry || selectedPackEntry.parsed) {
      return;
    }
    let cancelled = false;
    setHydratingPackId(selectedPackEntry.packId);
    void onEnsurePackLoaded(selectedPackEntry.packId)
      .then((loaded) => {
        if (!cancelled && loaded?.parsed && !selectedClusterId) {
          setSelectedClusterId(loaded.parsed.clusters[0]?.id ?? null);
        }
      })
      .finally(() => {
        if (!cancelled) setHydratingPackId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, selectedPackEntry, selectedClusterId, onEnsurePackLoaded]);

  // Lazily render thumbnails for selected pack once parsed
  useEffect(() => {
    if (!isOpen || !selectedPackEntry?.parsed) return;
    const pid = selectedPackEntry.packId;
    const parsedPack = selectedPackEntry.parsed;
    const hasEmbedded = parsedPack.clusters.some((c) => Boolean(c.thumbnailDataUrl));
    if (hasEmbedded || thumbCache[pid]) return;

    const timer = window.setTimeout(() => {
      const rendered = renderClusterThumbnails(parsedPack, 0);
      setThumbCache((prev) => ({ ...prev, [pid]: rendered }));
    }, 60);
    return () => window.clearTimeout(timer);
  }, [isOpen, selectedPackEntry, thumbCache]);

  const handleFilePicked = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      setErrorMsg(null);
      setStatusMsg(null);
      setIsParsing(true);

      try {
        const buffer = await file.arrayBuffer();
        const parsed = await parseAndSplitBlueyGlb(buffer, file.name, 0, true);
        const newPackId = await onUploadPack(buffer, file.name, parsed);
        setSelectedPackId(newPackId);
        setSelectedClusterId(parsed.clusters[0]?.id ?? null);
        setStatusMsg(
          `Berhasil memuat "${file.name}" (${parsed.clusters.length} figur 3D terdeteksi). Pilih figur di bawah untuk dipasang!`,
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal membuka file .glb. Pastikan format file adalah .glb standar.',
        );
      } finally {
        setIsParsing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [onUploadPack],
  );

  const selectedCluster: ExtractedGlbCluster | null = useMemo(() => {
    if (!selectedPackEntry?.parsed) return null;
    if (!selectedClusterId) return selectedPackEntry.parsed.clusters[0] ?? null;
    return (
      selectedPackEntry.parsed.clusters.find((c) => c.id === selectedClusterId) ??
      selectedPackEntry.parsed.clusters[0] ??
      null
    );
  }, [selectedPackEntry, selectedClusterId]);

  const handleQuickAutoBluey = useCallback(async () => {
    if (!selectedPackEntry?.parsed) return;
    setErrorMsg(null);
    const matched = autoMatchBlueySlots(selectedPackEntry.parsed.clusters);
    const slots: BlueyFamilySlotId[] = ['bluey', 'bingo', 'dad', 'mom'];
    let count = 0;

    for (const slot of slots) {
      const cid = matched[slot];
      if (!cid) continue;
      const cluster = selectedPackEntry.parsed.clusters.find((c) => c.id === cid);
      if (!cluster) continue;
      const targetHeight = BLUEY_SLOT_META.find((m) => m.id === slot)?.targetHeight ?? 1.6;
      const estimated = estimateClusterRigConfig(selectedPackEntry.parsed, cluster, targetHeight, 0);
      await onSaveBinding({
        characterId: slot,
        packId: selectedPackEntry.packId,
        clusterId: cluster.id,
        facingYaw: 0,
        targetHeight,
        rigMode: 'manual',
        rigConfig: estimated,
        updatedAt: Date.now(),
      });
      count++;
    }

    if (count > 0) {
      setRigCharacterId('bluey');
      setStatusMsg(
        `Berhasil memasang ${count} karakter keluarga Bluey! Klik "Atur Rig 3D" untuk menyetel posisi sendi bahu & tangan.`,
      );
    }
  }, [selectedPackEntry, onSaveBinding]);

  const handleBindToExisting = useCallback(
    async (openRigAfter: boolean) => {
      if (!selectedPackEntry?.parsed || !selectedCluster) return;
      setErrorMsg(null);
      const targetHeight = getDefaultHeightForCharacter(replaceTargetId);
      const estimated = estimateClusterRigConfig(
        selectedPackEntry.parsed,
        selectedCluster,
        targetHeight,
        0,
      );
      await onSaveBinding({
        characterId: replaceTargetId,
        packId: selectedPackEntry.packId,
        clusterId: selectedCluster.id,
        facingYaw: 0,
        targetHeight,
        rigMode: 'manual',
        rigConfig: estimated,
        updatedAt: Date.now(),
      });
      const charName =
        CHARACTER_REGISTRY.find((c) => c.id === replaceTargetId)?.name ?? replaceTargetId;
      setStatusMsg(`Model 3D berhasil dipasang ke ${charName}!`);
      if (openRigAfter) {
        setRigCharacterId(replaceTargetId);
        setActiveTab('rig');
      }
    },
    [selectedPackEntry, selectedCluster, replaceTargetId, onSaveBinding],
  );

  const handleCreateCustom = useCallback(
    async (openRigAfter: boolean) => {
      if (!selectedPackEntry?.parsed || !selectedCluster) return;
      const trimmed = newName.trim();
      if (!trimmed) {
        setErrorMsg('Isi nama mainan baru terlebih dahulu ya.');
        return;
      }
      setErrorMsg(null);
      const customId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const targetHeight = 1.62;
      const estimated = estimateClusterRigConfig(
        selectedPackEntry.parsed,
        selectedCluster,
        targetHeight,
        0,
      );

      const newChar: StoredCustomCharacter = {
        id: customId,
        name: trimmed,
        category: newCategory,
        greetingId: newGreeting.trim() || `Halo! Aku ${trimmed}! Ayo main bersama!`,
        accentColor: CATEGORY_ACCENT[newCategory],
        iconEmoji: newEmoji,
        soundStyle: newSoundStyle,
        bodyType: 'biped',
        createdAt: Date.now(),
      };

      const binding: CharacterGlbBinding = {
        characterId: customId,
        packId: selectedPackEntry.packId,
        clusterId: selectedCluster.id,
        facingYaw: 0,
        targetHeight,
        rigMode: 'manual',
        rigConfig: estimated,
        updatedAt: Date.now(),
      };

      await onCreateCustomCharacter(newChar, binding);
      setNewName('');
      setNewGreeting('');
      setStatusMsg(`Mainan baru "${trimmed}" berhasil ditambahkan ke Kotak Mainan!`);
      if (openRigAfter) {
        setRigCharacterId(customId);
        setActiveTab('rig');
      }
    },
    [
      selectedPackEntry,
      selectedCluster,
      newName,
      newCategory,
      newEmoji,
      newSoundStyle,
      newGreeting,
      onCreateCustomCharacter,
    ],
  );

  const activeRigEntry = useMemo(() => {
    if (rigCharacterId) {
      const found = activeBoundEntries.find((e) => e.character.id === rigCharacterId);
      if (found) return found;
    }
    return activeBoundEntries[0] ?? null;
  }, [activeBoundEntries, rigCharacterId]);

  // On-demand hydration when opening a character in Tab 2 (Editor Rig 3D)
  useEffect(() => {
    if (!isOpen || activeTab !== 'rig' || !activeRigEntry || activeRigEntry.packEntry.parsed) {
      return;
    }
    let cancelled = false;
    const pid = activeRigEntry.binding.packId;
    setHydratingPackId(pid);
    void onEnsurePackLoaded(pid).finally(() => {
      if (!cancelled) setHydratingPackId(null);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, activeRigEntry, onEnsurePackLoaded]);

  const handleSaveManualRig = useCallback(
    async (res: SemiManualRigSaveResult) => {
      if (!activeRigEntry) return;
      await onSaveBinding({
        ...activeRigEntry.binding,
        facingYaw: res.facingYaw,
        rigMode: res.rigMode,
        rigConfig: res.rigConfig,
        updatedAt: Date.now(),
      });
    },
    [activeRigEntry, onSaveBinding],
  );

  const publishBundle = useMemo(
    () =>
      buildPublishBundle(
        packs.map((p) => ({
          packId: p.packId,
          fileName: p.fileName,
          createdAt: p.createdAt,
          buffer: p.buffer,
        })),
        bindings,
        customCharacters,
      ),
    [packs, bindings, customCharacters],
  );

  const handleDownloadManifest = useCallback(() => {
    const json = JSON.stringify(publishBundle.manifest, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, 'manifest.json');
    setStatusMsg(
      'File manifest.json berhasil diunduh! Simpan ke folder public/models/manifest.json di repo GitHub Anda.',
    );
  }, [publishBundle]);

  const handleDownloadGlbFile = useCallback(
    async (packId: string, existingBuffer: ArrayBuffer | undefined, exportFileName: string) => {
      setErrorMsg(null);
      let buf = existingBuffer;
      if (!buf) {
        setHydratingPackId(packId);
        try {
          const loaded = await onEnsurePackLoaded(packId);
          buf = loaded?.buffer;
        } finally {
          setHydratingPackId(null);
        }
      }
      if (!buf) {
        setErrorMsg(`Gagal mengambil biner "${exportFileName}" untuk diunduh.`);
        return;
      }
      const blob = new Blob([buf], { type: 'model/gltf-binary' });
      triggerBlobDownload(blob, exportFileName);
      setStatusMsg(
        `File "${exportFileName}" berhasil diunduh! Simpan ke folder public/models/${exportFileName} di repo GitHub Anda.`,
      );
    },
    [onEnsurePackLoaded],
  );

  if (!isOpen) return null;

  const groupedBuiltIns = CATEGORY_LIST.map((cat) => ({
    cat,
    items: CHARACTER_REGISTRY.filter((c) => c.category === cat.id),
  }));

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-[#F8FAFC]"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Model 3D GLB dan Editor Rig"
    >
      {/* Top Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-7 py-3.5 bg-white border-b-2 border-[#E2E8F0] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl" aria-hidden="true">
            🛠️
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#2B2440] truncate">
              Studio Model 3D .GLB &amp; Rig
            </h2>
            <p className="text-xs text-[#64748B] truncate">
              Unggah model .glb apa saja, tambah mainan baru, dan atur sendi lengan 3D
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {/* Three Clear Studio Tabs */}
          <div className="flex items-center bg-[#F1F5F9] p-1 rounded-2xl border border-[#CBD5E1]">
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-display text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'library'
                  ? 'bg-white text-[#0284C7] shadow-xs'
                  : 'text-[#475569] hover:text-[#1E293B]'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
              <span>Koleksi .GLB</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rig')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-display text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'rig'
                  ? 'bg-white text-[#0284C7] shadow-xs'
                  : 'text-[#475569] hover:text-[#1E293B]'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>Editor Rig 3D</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('publish')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-display text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'publish'
                  ? 'bg-white text-[#059669] shadow-xs'
                  : 'text-[#475569] hover:text-[#1E293B]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>Publish Permanen</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onLockStudio}
            title="Kunci kembali Studio Admin"
            className="flex items-center gap-1.5 h-11 px-3 rounded-2xl bg-[#FEF2F2] text-[#BE123C] border border-[#FECDD3] font-display text-xs font-bold hover:bg-[#FFE4E6] cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">Kunci</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Studio Model GLB"
            className="toy-btn flex items-center justify-center w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#FF6B9D] text-white shadow-[0_4px_0_#D9467A] hover:bg-[#F7578D] cursor-pointer"
          >
            <X className="w-6 h-6 stroke-[3]" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5">
        <div className="max-w-6xl mx-auto space-y-5">
          {errorMsg && (
            <div className="rounded-2xl bg-[#FFF1F2] border-2 border-[#FDA4AF] px-4 py-3 text-sm font-semibold text-[#BE123C]">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="rounded-2xl bg-[#ECFDF5] border-2 border-[#6EE7B7] px-4 py-3 text-sm font-semibold text-[#047857]">
              {statusMsg}
            </div>
          )}

          {/* TAB 1: UNIVERSAL GLB LIBRARY & ASSIGNMENT */}
          {activeTab === 'library' && (
            <>
              {/* Upload Zone */}
              <section
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  void handleFilePicked(file);
                }}
                className={`rounded-3xl border-3 border-dashed p-5 sm:p-6 transition-colors ${
                  isDragging
                    ? 'bg-[#E0F2FE] border-[#0284C7]'
                    : 'bg-white border-[#CBD5E1] hover:border-[#38BDF8]'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4 text-center sm:text-left">
                    <div className="w-14 h-14 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                      <Upload className="w-7 h-7 stroke-[2.5]" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2440]">
                        Unggah File Model 3D (.GLB)
                      </h3>
                      <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                        Mendukung <strong>1 file per karakter</strong> maupun{' '}
                        <strong>file paket banyak karakter</strong> (otomatis dipecah &amp;
                        disimpan di browser).
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".glb,model/gltf-binary"
                      className="hidden"
                      onChange={(e) => void handleFilePicked(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      disabled={isParsing}
                      onClick={() => fileInputRef.current?.click()}
                      className="toy-btn flex items-center gap-2 min-h-[48px] px-5 rounded-2xl bg-[#0284C7] text-white font-display text-sm sm:text-base font-bold shadow-[0_4px_0_#0369A1] hover:bg-[#0369A1] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4 stroke-[2.5]" />
                      <span>{isParsing ? 'Memproses .GLB...' : 'Pilih File .GLB'}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Uploaded Packs Selector & Extracted Figures */}
              {packs.length > 0 && (
                <section className="rounded-3xl bg-white border-2 border-[#E2E8F0] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-[#2B2440]">
                      File .GLB Tersimpan ({packs.length})
                    </h3>
                    {selectedPackEntry?.parsed && selectedPackEntry.parsed.clusters.length >= 4 && (
                      <button
                        type="button"
                        onClick={() => void handleQuickAutoBluey()}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D] font-display text-xs sm:text-sm font-bold hover:bg-[#FDE68A] cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Pasang Cepat 4 Keluarga Bluey</span>
                      </button>
                    )}
                  </div>

                  {/* Pack pills */}
                  <div className="flex flex-wrap gap-2">
                    {packs.map((entry) => {
                      const active = entry.packId === selectedPackEntry?.packId;
                      return (
                        <div
                          key={entry.packId}
                          className={`flex items-center gap-2 rounded-2xl border-2 pl-3.5 pr-2 py-1.5 ${
                            active
                              ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                              : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPackId(entry.packId);
                              setSelectedClusterId(entry.parsed?.clusters[0]?.id ?? null);
                            }}
                            className="text-left cursor-pointer"
                          >
                            <div className="font-display text-sm font-bold leading-tight max-w-[200px] truncate">
                              {entry.fileName}
                            </div>
                            <div className="text-[11px] opacity-80">
                              {entry.parsed
                                ? `${entry.parsed.clusters.length} figur 3D`
                                : entry.source === 'published'
                                  ? 'Permanen (Lazy Load)'
                                  : 'Draft (Klik untuk buka)'}
                            </div>
                          </button>
                          {entry.source === 'local' && (
                            <button
                              type="button"
                              aria-label={`Hapus file ${entry.fileName}`}
                              onClick={() => void onDeletePack(entry.packId)}
                              className="p-1.5 rounded-xl text-[#94A3B8] hover:text-[#E11D48] hover:bg-white cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Extracted figures from selected pack */}
                  {selectedPackEntry && (
                    <div className="space-y-4 pt-2 border-t border-[#F1F5F9]">
                      <div className="text-xs font-bold text-[#475569]">
                        1. Pilih figur 3D dari file{' '}
                        <span className="text-[#0F172A]">{selectedPackEntry.fileName}</span>:
                      </div>

                      {!selectedPackEntry.parsed ? (
                        <div className="flex items-center justify-center gap-2.5 py-8 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-semibold text-[#475569]">
                          <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
                          <span>
                            {hydratingPackId === selectedPackEntry.packId
                              ? 'Memuat figur 3D dari file .GLB...'
                              : 'Menyiapkan pratinjau model 3D...'}
                          </span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                          {selectedPackEntry.parsed.clusters.map((cluster) => {
                            const isSelected = cluster.id === selectedCluster?.id;
                            const thumb =
                              cluster.thumbnailDataUrl ||
                              thumbCache[selectedPackEntry.packId]?.[cluster.id] ||
                              '';
                            return (
                              <button
                                key={cluster.id}
                                type="button"
                                onClick={() => setSelectedClusterId(cluster.id)}
                                className={`flex flex-col items-center p-2.5 rounded-2xl border-2 cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-[#E0F2FE] border-[#0284C7] ring-2 ring-[#7DD3FC]'
                                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white'
                                }`}
                              >
                                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center overflow-hidden mb-2">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={cluster.label}
                                      className="w-full h-full object-contain"
                                    />
                                  ) : (
                                    <div
                                      style={{ backgroundColor: cluster.dominantHex }}
                                      className="w-10 h-10 rounded-full"
                                    />
                                  )}
                                </div>
                                <span className="font-display text-xs sm:text-sm font-bold text-[#2B2440] text-center truncate w-full">
                                  {cluster.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Assign selected figure: Replace 22 built-in OR Create New Custom Toy */}
                      {selectedCluster && (
                        <div className="rounded-2xl bg-[#F8FAFC] border-2 border-[#E2E8F0] p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs sm:text-sm font-bold text-[#2B2440]">
                              2. Pasang figur{' '}
                              <span className="text-[#0284C7]">{selectedCluster.label}</span> ke:
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAssignMode('replace')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                  assignMode === 'replace'
                                    ? 'bg-[#0284C7] text-white border-[#0369A1]'
                                    : 'bg-white text-[#475569] border-[#CBD5E1]'
                                }`}
                              >
                                Ganti 22 Mainan Ada
                              </button>
                              <button
                                type="button"
                                onClick={() => setAssignMode('new')}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                  assignMode === 'new'
                                    ? 'bg-[#EC4899] text-white border-[#DB2777]'
                                    : 'bg-white text-[#475569] border-[#CBD5E1]'
                                }`}
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Tambah Mainan Baru</span>
                              </button>
                            </div>
                          </div>

                          {assignMode === 'replace' ? (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                              <select
                                value={replaceTargetId}
                                onChange={(e) => setReplaceTargetId(e.target.value)}
                                aria-label="Pilih karakter untuk diganti"
                                className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-white border-2 border-[#CBD5E1] text-sm font-bold text-[#2B2440]"
                              >
                                {groupedBuiltIns.map(({ cat, items }) => (
                                  <optgroup key={cat.id} label={`${cat.emoji} ${cat.label}`}>
                                    {items.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.iconEmoji} {c.name}
                                        {bindings[c.id] ? ' (sudah pakai .GLB)' : ''}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>

                              <button
                                type="button"
                                onClick={() => void handleBindToExisting(false)}
                                className="min-h-[46px] px-4 rounded-xl bg-white text-[#0369A1] border-2 border-[#7DD3FC] font-display text-sm font-bold hover:bg-[#E0F2FE] cursor-pointer whitespace-nowrap"
                              >
                                Pasang Langsung
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleBindToExisting(true)}
                                className="flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl bg-[#0284C7] text-white font-display text-sm font-bold shadow-[0_3px_0_#0369A1] hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
                              >
                                <Sliders className="w-4 h-4" />
                                <span>Pasang &amp; Atur Rig 3D</span>
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                                    Nama Mainan Baru
                                  </label>
                                  <input
                                    type="text"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder="Contoh: Stitch, Pikachu..."
                                    className="w-full min-h-[42px] px-3 rounded-xl bg-white border-2 border-[#CBD5E1] text-sm font-semibold text-[#2B2440]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                                    Kategori Panggung
                                  </label>
                                  <select
                                    value={newCategory}
                                    onChange={(e) =>
                                      setNewCategory(e.target.value as CharacterCategory)
                                    }
                                    className="w-full min-h-[42px] px-3 rounded-xl bg-white border-2 border-[#CBD5E1] text-sm font-semibold text-[#2B2440]"
                                  >
                                    {CATEGORY_LIST.map((cat) => (
                                      <option key={cat.id} value={cat.id}>
                                        {cat.emoji} {cat.label} ({cat.stageTitle})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                                    Gaya Suara
                                  </label>
                                  <select
                                    value={newSoundStyle}
                                    onChange={(e) =>
                                      setNewSoundStyle(e.target.value as SoundStyle)
                                    }
                                    className="w-full min-h-[42px] px-3 rounded-xl bg-white border-2 border-[#CBD5E1] text-sm font-semibold text-[#2B2440]"
                                  >
                                    <option value="playful">Ceria (Anak-anak)</option>
                                    <option value="sweet">Manis &amp; Lembut</option>
                                    <option value="warm">Hangat (Dewasa)</option>
                                    <option value="dino">Seru (Dinosaurus)</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                                <div>
                                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                                    Ikon Mainan
                                  </label>
                                  <div className="flex flex-wrap gap-1.5">
                                    {QUICK_EMOJIS.map((em) => (
                                      <button
                                        key={em}
                                        type="button"
                                        onClick={() => setNewEmoji(em)}
                                        className={`w-9 h-9 rounded-xl text-lg flex items-center justify-center border cursor-pointer ${
                                          newEmoji === em
                                            ? 'bg-[#FCE7F3] border-[#EC4899] ring-2 ring-[#F9A8D4]'
                                            : 'bg-white border-[#CBD5E1]'
                                        }`}
                                      >
                                        {em}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                                    Sapaan Suara (Opsional)
                                  </label>
                                  <input
                                    type="text"
                                    value={newGreeting}
                                    onChange={(e) => setNewGreeting(e.target.value)}
                                    placeholder={
                                      newName.trim()
                                        ? `Halo! Aku ${newName.trim()}!`
                                        : 'Halo! Aku mainan baru!'
                                    }
                                    className="w-full min-h-[42px] px-3 rounded-xl bg-white border-2 border-[#CBD5E1] text-sm font-semibold text-[#2B2440]"
                                  />
                                </div>
                              </div>

                              <div className="flex flex-wrap justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => void handleCreateCustom(false)}
                                  className="min-h-[44px] px-4 rounded-xl bg-white text-[#BE185D] border-2 border-[#F9A8D4] font-display text-sm font-bold hover:bg-[#FDF2F8] cursor-pointer"
                                >
                                  Simpan Mainan Baru
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCreateCustom(true)}
                                  className="flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#EC4899] text-white font-display text-sm font-bold shadow-[0_3px_0_#BE185D] hover:bg-[#DB2777] cursor-pointer"
                                >
                                  <Check className="w-4 h-4 stroke-[2.5]" />
                                  <span>Buat &amp; Atur Rig 3D</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* Active GLB Characters List */}
              <section className="rounded-3xl bg-white border-2 border-[#E2E8F0] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[#2B2440]">
                    Mainan yang Memakai Model .GLB ({activeBoundEntries.length})
                  </h3>
                  {customCharacters.length > 0 && (
                    <span className="text-xs font-bold text-[#BE185D]">
                      {customCharacters.length} mainan baru kustom
                    </span>
                  )}
                </div>

                {activeBoundEntries.length === 0 ? (
                  <p className="text-sm text-[#64748B] py-4 text-center">
                    Belum ada karakter yang dipasang model .GLB. Unggah file .glb di atas untuk
                    mulai!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeBoundEntries.map(({ character, binding, packEntry, cluster }) => {
                      const isCustom = Boolean(character.isCustom);
                      const hasManualConfig = Boolean(binding.rigConfig);
                      return (
                        <div
                          key={character.id}
                          className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              style={{ backgroundColor: `${character.accentColor}22` }}
                              className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                            >
                              {character.iconEmoji}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-display text-base font-bold text-[#2B2440] truncate">
                                  {character.name}
                                </span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    isCustom
                                      ? 'bg-[#FCE7F3] text-[#BE185D]'
                                      : 'bg-[#E0F2FE] text-[#0369A1]'
                                  }`}
                                >
                                  {isCustom ? 'Mainan Baru' : 'Model .GLB'}
                                </span>
                              </div>
                              <p className="text-xs text-[#64748B] truncate">
                                {packEntry.fileName}
                                {cluster ? ` • ${cluster.label}` : ' • Lazy Load'}
                                {hasManualConfig ? ' • Rig Siap' : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRigCharacterId(character.id);
                                setActiveTab('rig');
                              }}
                              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-bold hover:bg-[#0369A1] cursor-pointer whitespace-nowrap"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              <span>Atur Rig</span>
                            </button>

                            <button
                              type="button"
                              title="Lihat di Panggung"
                              onClick={() => {
                                onJumpToCharacter(character.id);
                                onClose();
                              }}
                              className="p-2 rounded-xl bg-white text-[#10B981] border border-[#A7F3D0] hover:bg-[#ECFDF5] cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                            </button>

                            <button
                              type="button"
                              title={isCustom ? 'Hapus Mainan Baru' : 'Kembalikan ke Model Bawaan'}
                              onClick={() =>
                                void (isCustom
                                  ? onDeleteCustomCharacter(character.id)
                                  : onDeleteBinding(character.id))
                              }
                              className="p-2 rounded-xl bg-white text-[#94A3B8] border border-[#E2E8F0] hover:text-[#E11D48] hover:border-[#FDA4AF] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {/* TAB 2: SEMI-MANUAL 3D RIG EDITOR */}
          {activeTab === 'rig' && (
            <div className="space-y-4">
              {activeBoundEntries.length === 0 ? (
                <div className="rounded-3xl bg-white border-2 border-[#E2E8F0] p-8 text-center space-y-3">
                  <div className="text-5xl">🦴</div>
                  <h3 className="font-display text-xl font-bold text-[#2B2440]">
                    Belum Ada Karakter .GLB untuk Di-Rig
                  </h3>
                  <p className="text-sm text-[#64748B] max-w-md mx-auto">
                    Unggah file .glb dan pasangkan ke salah satu mainan di tab{' '}
                    <strong>Koleksi .GLB</strong> terlebih dahulu, lalu kembali ke sini untuk
                    mengatur sendi bahu dan tangan secara interaktif.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('library')}
                    className="toy-btn inline-flex items-center gap-2 min-h-[46px] px-5 rounded-2xl bg-[#0284C7] text-white font-display text-sm font-bold shadow-[0_3px_0_#0369A1] cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>Buka Koleksi .GLB</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Character Picker Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border-2 border-[#E2E8F0] px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[#475569]">Pilih Karakter:</span>
                      {activeBoundEntries.map(({ character }) => {
                        const isActive = character.id === activeRigEntry?.character.id;
                        return (
                          <button
                            key={character.id}
                            type="button"
                            onClick={() => setRigCharacterId(character.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-display text-xs sm:text-sm font-bold border-2 cursor-pointer ${
                              isActive
                                ? 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]'
                                : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-white'
                            }`}
                          >
                            <span>{character.iconEmoji}</span>
                            <span>{character.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {activeRigEntry && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToCharacter(activeRigEntry.character.id);
                          onClose();
                        }}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#ECFDF5] text-[#047857] border border-[#6EE7B7] text-xs font-bold hover:bg-[#D1FAE5] cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Lihat di Panggung</span>
                      </button>
                    )}
                  </div>

                  {/* Interactive 3D Rig Editor */}
                  {activeRigEntry &&
                    (activeRigEntry.packEntry.parsed && activeRigEntry.cluster ? (
                      <SemiManualRigEditor
                        key={`${activeRigEntry.character.id}-${activeRigEntry.binding.packId}-${activeRigEntry.binding.clusterId}`}
                        characterName={activeRigEntry.character.name}
                        pack={activeRigEntry.packEntry.parsed}
                        cluster={activeRigEntry.cluster}
                        targetHeight={activeRigEntry.binding.targetHeight}
                        initialFacingYaw={activeRigEntry.binding.facingYaw}
                        initialRigConfig={activeRigEntry.binding.rigConfig}
                        onSave={handleSaveManualRig}
                        onCancel={() => setActiveTab('library')}
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-3 py-14 rounded-3xl bg-white border-2 border-[#E2E8F0] text-sm font-semibold text-[#475569]">
                        <Loader2 className="w-7 h-7 animate-spin text-[#0284C7]" />
                        <span>Menyiapkan model 3D {activeRigEntry.character.name} untuk Editor Rig...</span>
                      </div>
                    ))}
                </>
              )}
            </div>
          )}

          {/* TAB 3: PERMANENT PUBLISH TO GITHUB & VERCEL */}
          {activeTab === 'publish' && (
            <div className="space-y-4">
              <section className="rounded-3xl bg-white border-2 border-[#A7F3D0] p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center shrink-0">
                    <Globe className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-bold text-[#2B2440]">
                      Simpan Permanen ke GitHub &amp; Vercel
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] mt-1 leading-relaxed">
                      Saat Anda mengunggah file <code>.glb</code> di browser, file tersimpan
                      sementara di perangkat ini (IndexedDB) agar Anda bebas mengatur rig 3D. Supaya{' '}
                      <strong>100% permanen</strong> dan langsung muncul di HP/laptop semua
                      penonton YouTube lewat Vercel, salin file <code>.glb</code> dan{' '}
                      <code>manifest.json</code> ke folder <code>public/models/</code> di repository
                      GitHub Anda.
                    </p>
                  </div>
                </div>

                {/* Step 1: Download .GLB files with exact clean names */}
                <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
                  <div className="text-sm font-bold text-[#2B2440]">
                    Langkah 1 — File Model 3D (.GLB) untuk folder{' '}
                    <code className="px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-xs">
                      public/models/
                    </code>
                  </div>

                  {publishBundle.fileExports.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Belum ada file .GLB yang diunggah. Unggah model di tab{' '}
                      <strong>Koleksi .GLB</strong> terlebih dahulu.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {publishBundle.fileExports.map((item) => {
                        const isPublished = publishedPackIds.has(item.packId);
                        const sizeLabel = item.buffer
                          ? `${(item.buffer.byteLength / (1024 * 1024)).toFixed(2)} MB`
                          : 'Tersimpan di CDN (unduh on-demand)';
                        const isDownloadingThis = hydratingPackId === item.packId;
                        return (
                          <div
                            key={item.packId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-[#E2E8F0] px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <code className="text-xs sm:text-sm font-bold text-[#0F172A]">
                                  public/models/{item.exportFileName}
                                </code>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                    isPublished
                                      ? 'bg-[#DCFCE7] text-[#15803D]'
                                      : 'bg-[#FEF3C7] text-[#B45309]'
                                  }`}
                                >
                                  {isPublished ? 'Sudah Permanen di Repo' : 'Draft Browser'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                {sizeLabel}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isDownloadingThis}
                              onClick={() =>
                                void handleDownloadGlbFile(
                                  item.packId,
                                  item.buffer,
                                  item.exportFileName,
                                )
                              }
                              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#E0F2FE] text-[#0369A1] text-xs font-bold hover:bg-[#BAE6FD] disabled:opacity-60 cursor-pointer"
                            >
                              {isDownloadingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>{isDownloadingThis ? 'Mengunduh...' : 'Unduh .GLB'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Step 2: Download manifest.json */}
                <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-[#2B2440]">
                      Langkah 2 — Unduh{' '}
                      <code className="px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] text-xs">
                        public/models/manifest.json
                      </code>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Berisi semua posisi sendi 3D (rig), pasangan karakter ({publishBundle.manifest.bindings.length} karakter aktif), dan{' '}
                      {publishBundle.manifest.customCharacters.length} mainan baru kustom Anda.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadManifest}
                    className="toy-btn flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-2xl bg-[#10B981] text-white font-display text-sm font-bold shadow-[0_4px_0_#059669] hover:bg-[#0EA571] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Unduh manifest.json</span>
                  </button>
                </div>

                {/* Step 3: GitHub + Vercel Checklist */}
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 space-y-2 text-xs text-[#1E3A8A]">
                  <div className="font-bold text-sm text-[#1E40AF]">
                    Langkah 3 — Push ke GitHub &amp; Setel Kunci di Vercel
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                    <li>
                      Masukkan semua file <code>.glb</code> dan <code>manifest.json</code> hasil
                      unduhan ke folder <code>public/models/</code> di proyek GitHub Anda.
                    </li>
                    <li>
                      Di dashboard <strong>Vercel -&gt; Project Settings -&gt; Environment Variables</strong>,
                      tambahkan variabel bernama <code>STUDIO_ADMIN_PASSWORD</code> berisi kata sandi
                      admin pilihan Anda agar tombol unggah &amp; edit rig tetap terkunci untuk umum.
                    </li>
                    <li>
                      Jalankan <code>git push</code> ke GitHub — Vercel otomatis membangun ulang dan
                      menyajikan semua mainan 3D secara permanen dari CDN!
                    </li>
                  </ol>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
