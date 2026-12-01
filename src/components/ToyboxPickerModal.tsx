import { useState } from 'react';
import { Lock, Sliders, Sparkles, Upload, X } from 'lucide-react';
import {
  CATEGORY_LIST,
  type CharacterCategory,
  type CharacterDefinition,
} from '../types/character';

interface ToyboxPickerModalProps {
  isOpen: boolean;
  allCharacters: CharacterDefinition[];
  activeCharacterId: string;
  previewStageCategory: CharacterCategory | null;
  customGlbActiveIds: Set<string>;
  isStudioUnlocked: boolean;
  onSelectCharacter: (character: CharacterDefinition) => void;
  onPreviewStage: (category: CharacterCategory) => void;
  onOpenGlbStudio: (tab?: 'library' | 'rig', characterId?: string | null) => void;
  onClose: () => void;
}

type FilterTab = 'semua' | CharacterCategory;

const FILTER_TABS: Array<{ id: FilterTab; label: string; emoji: string; activeBg: string }> = [
  { id: 'semua', label: 'Semua', emoji: '✨', activeBg: 'bg-[#FF6B9D] text-white' },
  { id: 'kartun', label: 'Kartun', emoji: '🎬', activeBg: 'bg-[#38BDF8] text-white' },
  { id: 'sanrio', label: 'Sanrio', emoji: '🎀', activeBg: 'bg-[#F472B6] text-white' },
  { id: 'dinosaurus', label: 'Dinosaurus', emoji: '🦕', activeBg: 'bg-[#34D399] text-white' },
  { id: 'hewan', label: 'Hewan', emoji: '🐾', activeBg: 'bg-[#F59E0B] text-white' },
];

export function ToyboxPickerModal({
  isOpen,
  allCharacters,
  activeCharacterId,
  previewStageCategory,
  customGlbActiveIds,
  isStudioUnlocked,
  onSelectCharacter,
  onPreviewStage,
  onOpenGlbStudio,
  onClose,
}: ToyboxPickerModalProps) {
  const [selectedTab, setSelectedTab] = useState<FilterTab>('semua');

  if (!isOpen) return null;

  const characters =
    selectedTab === 'semua'
      ? allCharacters
      : allCharacters.filter((c) => c.category === selectedTab);

  const currentCategoryMeta =
    selectedTab !== 'semua'
      ? CATEGORY_LIST.find((c) => c.id === selectedTab)
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#FFF7FA]"
      role="dialog"
      aria-modal="true"
      aria-label="Kotak Mainan 3D"
    >
      {/* Top Modal Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-8 pt-4 pb-3 bg-white border-b-2 border-[#FCE7F3] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-3xl sm:text-4xl" aria-hidden="true">
            🧸
          </span>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2440] truncate">
            Kotak Mainan 3D
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenGlbStudio('library', null)}
            className="toy-btn flex items-center gap-2 min-h-[48px] sm:min-h-[52px] px-3.5 sm:px-5 rounded-full bg-[#E0F2FE] text-[#0369A1] border-2 border-[#BAE6FD] shadow-[0_4px_0_#BAE6FD] hover:bg-[#D0ECFD] font-display text-sm sm:text-base font-bold whitespace-nowrap cursor-pointer"
          >
            {isStudioUnlocked ? (
              <Upload className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            ) : (
              <Lock className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
            )}
            <span>Studio Model .GLB</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Kotak Mainan"
            className="toy-btn flex items-center justify-center min-w-[52px] min-h-[52px] sm:min-w-[56px] sm:min-h-[56px] rounded-full bg-[#FF6B9D] text-white shadow-[0_5px_0_#D9467A] hover:bg-[#F7578D] focus-visible:outline-4 focus-visible:outline-[#FF6B9D]/40 shrink-0 cursor-pointer"
          >
            <X className="w-7 h-7 stroke-[3]" />
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="px-4 sm:px-8 py-3 bg-[#FFFDF8] border-b border-[#F3E8FF] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2.5 min-w-max">
          {FILTER_TABS.map((tab) => {
            const isActive = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedTab(tab.id)}
                className={`toy-btn flex items-center gap-2 min-h-[52px] px-5 rounded-full font-display text-base sm:text-lg font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? `${tab.activeBg} shadow-[0_4px_0_rgba(43,36,64,0.18)]`
                    : 'bg-white text-[#4A4063] border-2 border-[#E9DFF5] shadow-[0_3px_0_#E9DFF5] hover:bg-[#FBF7FF]'
                }`}
              >
                <span className="text-xl" aria-hidden="true">
                  {tab.emoji}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modal Grid Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
        <div className="max-w-5xl mx-auto">
          {characters.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {characters.map((char) => {
                const isSelected =
                  !previewStageCategory && char.id === activeCharacterId;
                const hasGlb = customGlbActiveIds.has(char.id);

                return (
                  <div
                    key={char.id}
                    style={{
                      borderColor: isSelected ? char.accentColor : '#F1E8FA',
                    }}
                    className={`group relative flex flex-col rounded-[28px] bg-white border-4 shadow-[0_6px_0_rgba(43,36,64,0.08)] transition-transform hover:-translate-y-0.5 ${
                      isSelected ? 'ring-4 ring-[#FFD166]' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCharacter(char)}
                      className="flex-1 flex flex-col items-center justify-center p-5 sm:p-6 pb-4 cursor-pointer w-full"
                    >
                      <div
                        style={{ backgroundColor: `${char.accentColor}22` }}
                        className="flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-full mb-3 text-5xl sm:text-6xl"
                      >
                        <span aria-hidden="true">{char.iconEmoji}</span>
                      </div>
                      <span className="font-display text-xl sm:text-2xl font-bold text-[#2B2440] text-center leading-tight">
                        {char.name}
                      </span>
                      {char.isCustom ? (
                        <span className="mt-1 text-xs font-bold text-[#BE185D]">
                          Mainan Baru .GLB
                        </span>
                      ) : hasGlb ? (
                        <span className="mt-1 text-xs font-semibold text-[#0284C7]">
                          Model 3D .GLB
                        </span>
                      ) : null}
                      {!hasGlb && (
                        <div
                          style={{ backgroundColor: char.accentColor }}
                          className="mt-3 h-2 w-12 rounded-full opacity-80"
                        />
                      )}
                    </button>

                    {hasGlb && isStudioUnlocked && (
                      <div className="px-3 pb-3 pt-0">
                        <button
                          type="button"
                          onClick={() => onOpenGlbStudio('rig', char.id)}
                          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-2xl bg-[#E0F2FE] text-[#0369A1] text-xs font-bold hover:bg-[#BAE6FD] cursor-pointer"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>Atur Rig 3D</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            currentCategoryMeta && (
              <div className="max-w-lg mx-auto my-4 rounded-[32px] bg-white border-4 border-[#F3E8FF] p-7 sm:p-9 text-center shadow-[0_8px_0_rgba(43,36,64,0.07)]">
                <div
                  style={{ backgroundColor: currentCategoryMeta.softBg }}
                  className="mx-auto mb-4 flex items-center justify-center w-24 h-24 rounded-full text-6xl"
                >
                  <span aria-hidden="true">{currentCategoryMeta.emoji}</span>
                </div>
                <p className="text-sm font-bold text-[#7C6F99] mb-1">
                  Segera Hadir
                </p>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#2B2440] mb-2">
                  Mainan {currentCategoryMeta.label} Segera Datang!
                </h3>
                <p className="text-base text-[#5E5575] mb-6 leading-relaxed">
                  Panggung 3D <strong>{currentCategoryMeta.stageTitle}</strong> sudah
                  siap dilihat sekarang. Yuk intip pulaunya!
                </p>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => onPreviewStage(currentCategoryMeta.id)}
                    style={{ backgroundColor: currentCategoryMeta.accentColor }}
                    className="toy-btn w-full sm:w-auto flex items-center justify-center gap-2.5 min-h-[60px] px-7 rounded-full font-display text-lg font-bold text-white shadow-[0_5px_0_rgba(43,36,64,0.2)] cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-6 h-6" />
                    <span>Lihat Panggung 3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTab('kartun')}
                    className="toy-btn w-full sm:w-auto flex items-center justify-center gap-2 min-h-[60px] px-6 rounded-full bg-[#F4F0FA] font-display text-lg font-bold text-[#4A4063] shadow-[0_4px_0_#DFD5EE] cursor-pointer whitespace-nowrap"
                  >
                    <span>Main Kartun</span>
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
