import type * as THREE from 'three';
import type { SoundStyle } from '../utils/audio';

export type CharacterCategory = 'kartun' | 'sanrio' | 'dinosaurus' | 'hewan';

export type ToyAction = 'idle' | 'jump' | 'dance' | 'wave' | 'sleep' | 'tapReact';

export type BodyType = 'biped' | 'quadruped' | 'bird';

export interface CharacterRig {
  root: THREE.Group;
  body?: THREE.Object3D;
  head?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  tail?: THREE.Object3D;
  ears?: THREE.Object3D[];
  eyes?: THREE.Object3D[];
  extraParts?: THREE.Object3D[];
  baseY: number;
  bodyType: BodyType;
  mixer?: THREE.AnimationMixer;
  clips?: THREE.AnimationClip[];
  isGlbRig?: boolean;
  isAutoRigged?: boolean;
  disposeExtra?: () => void;
}

export interface CharacterDefinition {
  id: string;
  name: string;
  category: CharacterCategory;
  greetingId: string;
  accentColor: string;
  iconEmoji: string;
  soundStyle: SoundStyle;
  isCustom?: boolean;
  build: () => CharacterRig;
}

export type BlueyFamilySlotId = 'bluey' | 'bingo' | 'dad' | 'mom';

export type BlueyFacingYaw = 0 | 90 | 180 | 270;

export type BlueySlotMapping = Record<BlueyFamilySlotId, string | null>;

export type Vec3Tuple = [number, number, number];

export type GlbRigMode = 'auto' | 'manual' | 'native' | 'none';

export interface ManualRigConfig {
  neck: Vec3Tuple;
  hips: Vec3Tuple;
  leftShoulder: Vec3Tuple;
  leftHand: Vec3Tuple;
  rightShoulder: Vec3Tuple;
  rightHand: Vec3Tuple;
  tailBase: Vec3Tuple;
  tailTip: Vec3Tuple;
  hasTail: boolean;
  armRadius: number;
  armSharpness: number;
}

export interface StoredGlbPackRecord {
  packId: string;
  fileName: string;
  buffer: ArrayBuffer;
  createdAt: number;
}

export interface CharacterGlbBinding {
  characterId: string;
  packId: string;
  clusterId: string;
  facingYaw: BlueyFacingYaw;
  targetHeight: number;
  rigMode: GlbRigMode;
  rigConfig?: ManualRigConfig;
  updatedAt: number;
}

export interface StoredCustomCharacter {
  id: string;
  name: string;
  category: CharacterCategory;
  greetingId: string;
  accentColor: string;
  iconEmoji: string;
  soundStyle: SoundStyle;
  bodyType: BodyType;
  createdAt: number;
}

/** Legacy v1 format kept for seamless automatic migration */
export interface StoredBlueyGlbPack {
  buffer: ArrayBuffer;
  fileName: string;
  slotMap: BlueySlotMapping;
  facingYaw: BlueyFacingYaw;
  autoRig?: boolean;
  updatedAt: number;
}

export interface CategoryMeta {
  id: CharacterCategory;
  label: string;
  emoji: string;
  stageTitle: string;
  stageSubtitle: string;
  accentColor: string;
  softBg: string;
}

export const CATEGORY_LIST: CategoryMeta[] = [
  {
    id: 'kartun',
    label: 'Kartun',
    emoji: '🎬',
    stageTitle: 'Pulau Taman Ceria',
    stageSubtitle: 'Rumput hijau, bunga warna-warni, dan awan cerah',
    accentColor: '#38BDF8',
    softBg: '#E0F2FE',
  },
  {
    id: 'sanrio',
    label: 'Sanrio',
    emoji: '🎀',
    stageTitle: 'Pulau Awan Pastel',
    stageSubtitle: 'Awan merah muda lembut dan bintang emas melayang',
    accentColor: '#F472B6',
    softBg: '#FCE7F3',
  },
  {
    id: 'dinosaurus',
    label: 'Dinosaurus',
    emoji: '🦕',
    stageTitle: 'Pulau Hutan Dino',
    stageSubtitle: 'Pohon palem tropis dan batu gunung berapi halus',
    accentColor: '#34D399',
    softBg: '#D1FAE5',
  },
  {
    id: 'hewan',
    label: 'Hewan',
    emoji: '🐾',
    stageTitle: 'Pulau Taman Hewan',
    stageSubtitle: 'Pohon bulat lucu, batu pijakan, dan taman bunga',
    accentColor: '#FBBF24',
    softBg: '#FEF3C7',
  },
];
