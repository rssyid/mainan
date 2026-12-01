import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type {
  BlueyFacingYaw,
  BlueyFamilySlotId,
  BlueySlotMapping,
  CharacterRig,
  GlbRigMode,
  ManualRigConfig,
} from '../types/character';
import {
  buildCapsuleAutoSkinnedRig,
  estimateInitialRigConfig,
  tryBindExistingBones,
  type NormalizedMeshSource,
} from './autoRigger';
import { disposeObject3D } from './materials';

export const BLUEY_SLOT_META: Array<{
  id: BlueyFamilySlotId;
  name: string;
  subtitle: string;
  accentColor: string;
  emoji: string;
  targetHeight: number;
}> = [
  {
    id: 'bluey',
    name: 'Bluey',
    subtitle: 'Anak anjing biru ceria',
    accentColor: '#4A90E2',
    emoji: '🐶',
    targetHeight: 1.56,
  },
  {
    id: 'bingo',
    name: 'Bingo',
    subtitle: 'Adik oranye yang manis',
    accentColor: '#F59E0B',
    emoji: '🧡',
    targetHeight: 1.34,
  },
  {
    id: 'dad',
    name: 'Ayah Bandit',
    subtitle: 'Ayah biru yang tinggi',
    accentColor: '#2563EB',
    emoji: '🧔',
    targetHeight: 1.98,
  },
  {
    id: 'mom',
    name: 'Ibu Chilli',
    subtitle: 'Ibu oranye yang hangat',
    accentColor: '#EA580C',
    emoji: '🧡',
    targetHeight: 1.88,
  },
];

export interface ExtractedGlbCluster {
  id: string;
  label: string;
  meshIndices: number[];
  splitMode: 'meshes' | 'island';
  islandIndex?: number;
  height: number;
  width: number;
  centerX: number;
  dominantHex: string;
  hueClass: 'blue' | 'warm' | 'other';
  searchText: string;
  thumbnailDataUrl: string;
}

interface IslandSubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  matrixWorld: THREE.Matrix4;
  box: THREE.Box3;
}

export interface ParsedBlueyGlbPack {
  gltf: GLTF;
  fileName: string;
  clusters: ExtractedGlbCluster[];
  animationCount: number;
  islandSubMeshes?: IslandSubMesh[];
  dispose: () => void;
}

interface IndexedMeshInfo {
  index: number;
  mesh: THREE.Mesh;
  box: THREE.Box3;
  size: THREE.Vector3;
  center: THREE.Vector3;
  ancestorPath: string;
}

function validateGlbBuffer(buffer: ArrayBuffer): void {
  if (buffer.byteLength < 12) {
    throw new Error('File terlalu kecil atau rusak. Pilih file .glb yang valid dari Sketchfab.');
  }
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  // "glTF" in little-endian ASCII = 0x46546C67
  if (magic !== 0x46546c67) {
    const firstTwo = view.getUint16(0, false);
    if (firstTwo === 0x504b) {
      throw new Error(
        'File ini berformat .zip. Di Sketchfab pilih format "glTF / GLB" (.glb), atau ekstrak file .glb di dalamnya terlebih dahulu.',
      );
    }
    throw new Error(
      'Format file bukan .glb (Binary glTF). Pastikan Anda mengunduh versi .glb dari Sketchfab.',
    );
  }
}

function collectIndexedMeshes(root: THREE.Object3D): IndexedMeshInfo[] {
  root.updateMatrixWorld(true);
  const list: IndexedMeshInfo[] = [];
  let idx = 0;

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const currentIndex = idx++;
    if (!mesh.geometry) return;

    const box = new THREE.Box3().setFromObject(mesh);
    if (box.isEmpty()) return;

    const size = box.getSize(new THREE.Vector3());
    if (size.x < 1e-5 && size.y < 1e-5 && size.z < 1e-5) return;

    const center = box.getCenter(new THREE.Vector3());
    const names: string[] = [];
    let cursor: THREE.Object3D | null = mesh;
    while (cursor) {
      if (cursor.name) names.push(cursor.name);
      cursor = cursor.parent;
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (m && m.name) names.push(m.name);
    });

    list.push({
      index: currentIndex,
      mesh,
      box,
      size,
      center,
      ancestorPath: names.join(' ').toLowerCase(),
    });
  });

  return list;
}

function filterOutBackdropPlanes(meshes: IndexedMeshInfo[]): IndexedMeshInfo[] {
  if (meshes.length <= 2) return meshes;
  const maxHeight = Math.max(...meshes.map((m) => m.size.y));
  const filtered = meshes.filter((m) => {
    const isFlatBackdrop =
      m.size.y < maxHeight * 0.05 &&
      Math.max(m.size.x, m.size.z) > maxHeight * 2.6 &&
      /floor|ground|plane|stage|base|shadow|backdrop|grid/i.test(m.ancestorPath);
    return !isFlatBackdrop;
  });
  return filtered.length > 0 ? filtered : meshes;
}

function boxesOverlapExpanded(a: THREE.Box3, b: THREE.Box3, padXZ: number, padY: number): boolean {
  const overlapX = a.min.x - padXZ <= b.max.x && a.max.x + padXZ >= b.min.x;
  if (!overlapX) return false;
  const overlapZ = a.min.z - padXZ <= b.max.z && a.max.z + padXZ >= b.min.z;
  if (!overlapZ) return false;
  const overlapY = a.min.y - padY <= b.max.y && a.max.y + padY >= b.min.y;
  return overlapY;
}

function xzCenterInside(inner: IndexedMeshInfo, outer: IndexedMeshInfo, padXZ: number): boolean {
  return (
    inner.center.x >= outer.box.min.x - padXZ &&
    inner.center.x <= outer.box.max.x + padXZ &&
    inner.center.z >= outer.box.min.z - padXZ &&
    inner.center.z <= outer.box.max.z + padXZ
  );
}

function clusterByBoundingBoxes(meshes: IndexedMeshInfo[]): IndexedMeshInfo[][] {
  const totalBox = new THREE.Box3();
  meshes.forEach((m) => totalBox.union(m.box));
  const totalSize = totalBox.getSize(new THREE.Vector3());

  const padXZ = Math.max(0.01, totalSize.x * 0.012);
  const padY = Math.max(0.02, totalSize.y * 0.04);

  const parent = meshes.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < meshes.length; i++) {
    for (let j = i + 1; j < meshes.length; j++) {
      if (
        boxesOverlapExpanded(meshes[i].box, meshes[j].box, padXZ, padY) ||
        xzCenterInside(meshes[i], meshes[j], padXZ * 0.6) ||
        xzCenterInside(meshes[j], meshes[i], padXZ * 0.6)
      ) {
        union(i, j);
      }
    }
  }

  const groups = new Map<number, IndexedMeshInfo[]>();
  meshes.forEach((m, i) => {
    const rootIdx = find(i);
    const list = groups.get(rootIdx) ?? [];
    list.push(m);
    groups.set(rootIdx, list);
  });

  // Merge tiny detached pieces (e.g. an eye highlight or floating eyebrow) into nearest main cluster
  const allGroups = Array.from(groups.values());
  if (allGroups.length <= 1) return allGroups;

  const groupBoxes = allGroups.map((g) => {
    const b = new THREE.Box3();
    g.forEach((m) => b.union(m.box));
    return { items: g, box: b, size: b.getSize(new THREE.Vector3()), center: b.getCenter(new THREE.Vector3()) };
  });

  const maxH = Math.max(...groupBoxes.map((g) => g.size.y));
  const major = groupBoxes.filter((g) => g.size.y >= maxH * 0.22);
  const minor = groupBoxes.filter((g) => g.size.y < maxH * 0.22);

  if (major.length > 0 && minor.length > 0) {
    for (const small of minor) {
      let bestDist = Infinity;
      let bestTarget = major[0];
      for (const big of major) {
        const dx = small.center.x - big.center.x;
        const dz = small.center.z - big.center.z;
        const dist = Math.hypot(dx, dz);
        if (dist < bestDist) {
          bestDist = dist;
          bestTarget = big;
        }
      }
      bestTarget.items.push(...small.items);
      bestTarget.box.union(small.box);
    }
    return major.map((g) => g.items);
  }

  return allGroups;
}

function tryClusterBySemanticSubtrees(
  root: THREE.Object3D,
  meshes: IndexedMeshInfo[],
): IndexedMeshInfo[][] | null {
  const meshMap = new Map<THREE.Mesh, IndexedMeshInfo>();
  meshes.forEach((info) => meshMap.set(info.mesh, info));

  // Unwrap single-child Sketchfab wrapper nodes
  let cursor: THREE.Object3D = root;
  while (cursor.children.length === 1 && !(cursor.children[0] as THREE.Mesh).isMesh) {
    cursor = cursor.children[0];
  }

  if (cursor.children.length < 2 || cursor.children.length > 20) {
    return null;
  }

  const branchGroups: IndexedMeshInfo[][] = [];
  for (const child of cursor.children) {
    const found: IndexedMeshInfo[] = [];
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const info = meshMap.get(obj as THREE.Mesh);
        if (info) found.push(info);
      }
    });
    if (found.length > 0) {
      branchGroups.push(found);
    }
  }

  if (branchGroups.length < 2) return null;

  // Verify branches are mostly spatially distinct (not overlapping body parts of a single dog)
  const boxes = branchGroups.map((g) => {
    const b = new THREE.Box3();
    g.forEach((m) => b.union(m.box));
    return b;
  });

  let overlappingPairs = 0;
  let totalPairs = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      totalPairs++;
      const a = boxes[i];
      const b = boxes[j];
      const ix = Math.max(0, Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x));
      const iz = Math.max(0, Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z));
      const areaA = Math.max(1e-5, (a.max.x - a.min.x) * (a.max.z - a.min.z));
      const areaB = Math.max(1e-5, (b.max.x - b.min.x) * (b.max.z - b.min.z));
      if ((ix * iz) / Math.min(areaA, areaB) > 0.35) {
        overlappingPairs++;
      }
    }
  }

  if (totalPairs > 0 && overlappingPairs / totalPairs > 0.3) {
    return null;
  }

  return branchGroups;
}

/**
 * Fallback for single-merged-mesh exports where all characters live inside one BufferGeometry.
 * Finds disconnected triangle islands via quantized vertex welding + BFS.
 */
function splitMergedMeshIntoIslands(meshInfo: IndexedMeshInfo): IslandSubMesh[] | null {
  const { mesh } = meshInfo;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return null;
  const geom = mesh.geometry;
  const posAttr = geom.getAttribute('position');
  if (!posAttr || posAttr.count < 12) return null;

  const indexAttr = geom.getIndex();
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posAttr.count / 3);
  if (triCount < 4 || triCount > 160000) return null;

  // Map welded vertex keys to vertex IDs
  const vertToWelded = new Int32Array(posAttr.count);
  const keyMap = new Map<string, number>();
  let weldedCount = 0;
  const boxSize = meshInfo.size;
  const invScale = 1000 / Math.max(0.001, Math.max(boxSize.x, boxSize.y, boxSize.z));

  for (let i = 0; i < posAttr.count; i++) {
    const qx = Math.round(posAttr.getX(i) * invScale);
    const qy = Math.round(posAttr.getY(i) * invScale);
    const qz = Math.round(posAttr.getZ(i) * invScale);
    const key = `${qx},${qy},${qz}`;
    let wid = keyMap.get(key);
    if (wid === undefined) {
      wid = weldedCount++;
      keyMap.set(key, wid);
    }
    vertToWelded[i] = wid;
  }

  // Union-Find over welded vertices connected by triangles
  const parent = new Int32Array(weldedCount);
  for (let i = 0; i < weldedCount; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const w0 = vertToWelded[i0];
    const w1 = vertToWelded[i1];
    const w2 = vertToWelded[i2];
    union(w0, w1);
    union(w1, w2);
  }

  // Group triangles by root component & compute bounding boxes in world space
  const compTris = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const rootComp = find(vertToWelded[i0]);
    const list = compTris.get(rootComp);
    if (list) list.push(t);
    else compTris.set(rootComp, [t]);
  }

  if (compTris.size < 2) return null;

  // Build world boxes for each raw component and spatially merge sub-islands of the same dog (e.g. eyes + body)
  const rawComps: Array<{ tris: number[]; box: THREE.Box3 }> = [];
  const tmpV = new THREE.Vector3();
  mesh.updateMatrixWorld(true);

  compTris.forEach((tris) => {
    if (tris.length < 2) return;
    const b = new THREE.Box3();
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const vi = indexAttr ? indexAttr.getX(t * 3 + k) : t * 3 + k;
        tmpV.fromBufferAttribute(posAttr, vi).applyMatrix4(mesh.matrixWorld);
        b.expandByPoint(tmpV);
      }
    }
    rawComps.push({ tris, box: b });
  });

  if (rawComps.length < 2) return null;

  const padXZ = Math.max(0.01, boxSize.x * 0.014);
  const padY = Math.max(0.02, boxSize.y * 0.04);
  const cParent = rawComps.map((_, i) => i);
  const cFind = (i: number): number => {
    while (cParent[i] !== i) {
      cParent[i] = cParent[cParent[i]];
      i = cParent[i];
    }
    return i;
  };
  for (let i = 0; i < rawComps.length; i++) {
    for (let j = i + 1; j < rawComps.length; j++) {
      if (boxesOverlapExpanded(rawComps[i].box, rawComps[j].box, padXZ, padY)) {
        const ra = cFind(i);
        const rb = cFind(j);
        if (ra !== rb) cParent[rb] = ra;
      }
    }
  }

  const merged = new Map<number, { tris: number[]; box: THREE.Box3 }>();
  rawComps.forEach((c, i) => {
    const r = cFind(i);
    const existing = merged.get(r);
    if (existing) {
      existing.tris.push(...c.tris);
      existing.box.union(c.box);
    } else {
      merged.set(r, { tris: [...c.tris], box: c.box.clone() });
    }
  });

  const mergedList = Array.from(merged.values()).filter((m) => m.tris.length > triCount * 0.02);
  if (mergedList.length < 2) return null;

  // Build clean BufferGeometries for each merged island
  const normAttr = geom.getAttribute('normal');
  const uvAttr = geom.getAttribute('uv');
  const colAttr = geom.getAttribute('color');

  const results: IslandSubMesh[] = mergedList.map((comp) => {
    const vCount = comp.tris.length * 3;
    const posArr = new Float32Array(vCount * 3);
    const normArr = normAttr ? new Float32Array(vCount * 3) : null;
    const uvArr = uvAttr ? new Float32Array(vCount * 2) : null;
    const colArr = colAttr ? new Float32Array(vCount * colAttr.itemSize) : null;

    let outIdx = 0;
    for (const t of comp.tris) {
      for (let k = 0; k < 3; k++) {
        const vi = indexAttr ? indexAttr.getX(t * 3 + k) : t * 3 + k;
        posArr[outIdx * 3] = posAttr.getX(vi);
        posArr[outIdx * 3 + 1] = posAttr.getY(vi);
        posArr[outIdx * 3 + 2] = posAttr.getZ(vi);
        if (normArr && normAttr) {
          normArr[outIdx * 3] = normAttr.getX(vi);
          normArr[outIdx * 3 + 1] = normAttr.getY(vi);
          normArr[outIdx * 3 + 2] = normAttr.getZ(vi);
        }
        if (uvArr && uvAttr) {
          uvArr[outIdx * 2] = uvAttr.getX(vi);
          uvArr[outIdx * 2 + 1] = uvAttr.getY(vi);
        }
        if (colArr && colAttr) {
          for (let c = 0; c < colAttr.itemSize; c++) {
            colArr[outIdx * colAttr.itemSize + c] = colAttr.array[vi * colAttr.itemSize + c];
          }
        }
        outIdx++;
      }
    }

    const subGeom = new THREE.BufferGeometry();
    subGeom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    if (normArr) subGeom.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
    else subGeom.computeVertexNormals();
    if (uvArr) subGeom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
    if (colArr && colAttr) {
      subGeom.setAttribute('color', new THREE.BufferAttribute(colArr, colAttr.itemSize));
    }

    return {
      geometry: subGeom,
      material: mesh.material,
      matrixWorld: mesh.matrixWorld.clone(),
      box: comp.box,
    };
  });

  return results;
}

function sampleDominantColorFromMeshes(meshes: THREE.Mesh[]): {
  hex: string;
  hueClass: 'blue' | 'warm' | 'other';
} {
  const accum = { r: 0, g: 0, b: 0, weight: 0 };
  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = 12;
  sampleCanvas.height = 12;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });

  const addColor = (r: number, g: number, b: number, w: number) => {
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
    // Prefer saturated character body colors over pure white eyes or black noses
    const weight = w * (0.15 + sat * 2.5);
    accum.r += r * weight;
    accum.g += g * weight;
    accum.b += b * weight;
    accum.weight += weight;
  };

  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std) continue;
      if (std.map && std.map.image && ctx) {
        try {
          ctx.clearRect(0, 0, 12, 12);
          ctx.drawImage(std.map.image as CanvasImageSource, 0, 0, 12, 12);
          const data = ctx.getImageData(0, 0, 12, 12).data;
          for (let p = 0; p < data.length; p += 16) {
            if (data[p + 3] < 128) continue;
            addColor(data[p] / 255, data[p + 1] / 255, data[p + 2] / 255, 1);
          }
        } catch {
          // Ignore tainted/unreadable texture image
        }
      } else if (std.color) {
        addColor(std.color.r, std.color.g, std.color.b, 3);
      }
    }
  }

  if (accum.weight <= 0) {
    return { hex: '#60A5FA', hueClass: 'other' };
  }

  const col = new THREE.Color(
    accum.r / accum.weight,
    accum.g / accum.weight,
    accum.b / accum.weight,
  );
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl);
  const deg = hsl.h * 360;

  let hueClass: 'blue' | 'warm' | 'other' = 'other';
  if (hsl.s > 0.14) {
    if (deg >= 175 && deg <= 265) hueClass = 'blue';
    else if (deg <= 68 || deg >= 335) hueClass = 'warm';
  }

  return { hex: `#${col.getHexString()}`, hueClass };
}

function cleanClusterLabel(searchText: string, index: number): string {
  if (/\bbluey\b/i.test(searchText)) return 'Bluey';
  if (/\bbingo\b/i.test(searchText)) return 'Bingo';
  if (/\b(bandit|dad|ayah)\b/i.test(searchText)) return 'Bandit (Dad)';
  if (/\b(chilli|chili|mom|mum|ibu)\b/i.test(searchText)) return 'Chilli (Mom)';
  return `Karakter ${index + 1}`;
}

export function autoMatchBlueySlots(clusters: ExtractedGlbCluster[]): BlueySlotMapping {
  const result: BlueySlotMapping = {
    bluey: null,
    bingo: null,
    dad: null,
    mom: null,
  };
  if (clusters.length === 0) return result;

  const sortedByHeight = [...clusters].sort((a, b) => a.height - b.height);
  const minH = sortedByHeight[0].height;
  const maxH = sortedByHeight[sortedByHeight.length - 1].height;
  const spanH = Math.max(0.001, maxH - minH);

  const scoreSlot = (slot: BlueyFamilySlotId, c: ExtractedGlbCluster): number => {
    let score = 0;
    const normH = (c.height - minH) / spanH; // 0 = shortest, 1 = tallest

    if (slot === 'bluey') {
      if (/\bbluey\b/i.test(c.searchText)) score += 120;
      if (c.hueClass === 'blue') score += 35;
      score += (1 - Math.abs(normH - 0.35)) * 18;
    } else if (slot === 'bingo') {
      if (/\bbingo\b/i.test(c.searchText)) score += 120;
      if (c.hueClass === 'warm') score += 35;
      score += (1 - normH) * 24;
    } else if (slot === 'dad') {
      if (/\b(bandit|dad|ayah|papa)\b/i.test(c.searchText)) score += 120;
      if (c.hueClass === 'blue') score += 35;
      score += normH * 26;
    } else if (slot === 'mom') {
      if (/\b(chilli|chili|mom|mum|ibu|mama)\b/i.test(c.searchText)) score += 120;
      if (c.hueClass === 'warm') score += 35;
      score += normH * 22;
    }
    return score;
  };

  const slots: BlueyFamilySlotId[] = ['bluey', 'bingo', 'dad', 'mom'];
  const pairs: Array<{ slot: BlueyFamilySlotId; clusterId: string; score: number }> = [];
  for (const slot of slots) {
    for (const c of clusters) {
      pairs.push({ slot, clusterId: c.id, score: scoreSlot(slot, c) });
    }
  }
  pairs.sort((a, b) => b.score - a.score);

  const usedClusters = new Set<string>();
  const assignedSlots = new Set<BlueyFamilySlotId>();

  for (const p of pairs) {
    if (assignedSlots.has(p.slot)) continue;
    if (clusters.length >= 4 && usedClusters.has(p.clusterId)) continue;
    result[p.slot] = p.clusterId;
    assignedSlots.add(p.slot);
    usedClusters.add(p.clusterId);
    if (assignedSlots.size === 4) break;
  }

  return result;
}

/**
 * Generates crisp offscreen 3D portrait thumbnails for each extracted cluster so parents can
 * visually verify and swap Bluey, Bingo, Dad, and Mom at a glance.
 */
export function renderClusterThumbnails(
  pack: ParsedBlueyGlbPack,
  facingYaw: BlueyFacingYaw,
): Record<string, string> {
  const thumbnails: Record<string, string> = {};
  if (typeof document === 'undefined' || pack.clusters.length === 0) return thumbnails;

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(180, 180);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.45);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.5);
    key.position.set(2.5, 4, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xe0f2fe, 0.7);
    rim.position.set(-3, 2, -3);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0.35, 1.05, 3.15);
    camera.lookAt(0, 0.78, 0);

    for (const cluster of pack.clusters) {
      const rig = buildGlbCharacterRig(pack, cluster, 1.55, facingYaw, { rigMode: 'none' });
      scene.add(rig.root);
      renderer.render(scene, camera);
      thumbnails[cluster.id] = renderer.domElement.toDataURL('image/png');
      scene.remove(rig.root);
      rig.disposeExtra?.();
    }
  } catch {
    // Gracefully skip thumbnails if offscreen WebGL context cannot be allocated
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }

  return thumbnails;
}

/**
 * Parses a Sketchfab .glb ArrayBuffer, auto-splits individual character clusters, and renders
 * visual thumbnails for the 4-slot assignment studio.
 */
export async function parseAndSplitBlueyGlb(
  buffer: ArrayBuffer,
  fileName: string,
  facingYaw: BlueyFacingYaw = 0,
  withThumbnails = true,
): Promise<ParsedBlueyGlbPack> {
  validateGlbBuffer(buffer);

  const loader = new GLTFLoader();
  const gltf = await new Promise<GLTF>((resolve, reject) => {
    loader.parse(
      buffer.slice(0),
      '',
      (result) => resolve(result),
      (err) =>
        reject(
          new Error(
            err instanceof Error
              ? `Gagal membaca model 3D: ${err.message}`
              : 'File .glb tidak dapat dibaca. Coba unduh ulang format .glb standar.',
          ),
        ),
    );
  });

  const allMeshes = collectIndexedMeshes(gltf.scene);
  if (allMeshes.length === 0) {
    disposeObject3D(gltf.scene);
    throw new Error('Tidak ditemukan bentuk 3D (mesh) di dalam file .glb ini.');
  }

  const cleanMeshes = filterOutBackdropPlanes(allMeshes);

  // Strategy 1: Semantic subtrees -> Strategy 2: Spatial bounding-box clustering
  let groups = tryClusterBySemanticSubtrees(gltf.scene, cleanMeshes);
  if (!groups || groups.length < 2) {
    groups = clusterByBoundingBoxes(cleanMeshes);
  }

  let islandSubMeshes: IslandSubMesh[] | undefined;
  let clusters: ExtractedGlbCluster[] = [];

  // Strategy 3: If everything is fused into 1 wide non-skinned mesh, split disconnected vertex islands
  if (groups.length === 1 && groups[0].length === 1) {
    const only = groups[0][0];
    if (only.size.x > only.size.y * 1.25 || only.size.z > only.size.y * 1.25) {
      const splitIslands = splitMergedMeshIntoIslands(only);
      if (splitIslands && splitIslands.length >= 2) {
        islandSubMeshes = splitIslands;
        clusters = splitIslands.map((isl, idx) => {
          const size = isl.box.getSize(new THREE.Vector3());
          const center = isl.box.getCenter(new THREE.Vector3());
          const tempMesh = new THREE.Mesh(isl.geometry, isl.material);
          const colorInfo = sampleDominantColorFromMeshes([tempMesh]);
          return {
            id: `island-${idx}`,
            label: `Karakter ${idx + 1}`,
            meshIndices: [only.index],
            splitMode: 'island',
            islandIndex: idx,
            height: size.y,
            width: Math.max(size.x, size.z),
            centerX: center.x,
            dominantHex: colorInfo.hex,
            hueClass: colorInfo.hueClass,
            searchText: only.ancestorPath,
            thumbnailDataUrl: '',
          };
        });
      }
    }
  }

  if (clusters.length === 0) {
    clusters = groups.map((group, idx) => {
      const box = new THREE.Box3();
      const searchParts: string[] = [];
      group.forEach((m) => {
        box.union(m.box);
        searchParts.push(m.ancestorPath);
      });
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const searchText = searchParts.join(' ');
      const colorInfo = sampleDominantColorFromMeshes(group.map((g) => g.mesh));

      return {
        id: `cluster-${idx}`,
        label: cleanClusterLabel(searchText, idx),
        meshIndices: group.map((g) => g.index),
        splitMode: 'meshes',
        height: size.y,
        width: Math.max(size.x, size.z),
        centerX: center.x,
        dominantHex: colorInfo.hex,
        hueClass: colorInfo.hueClass,
        searchText,
        thumbnailDataUrl: '',
      };
    });
  }

  // Sort left-to-right for natural display in the 4-slot assignment studio
  clusters.sort((a, b) => a.centerX - b.centerX);
  clusters.forEach((c, idx) => {
    if (/^Karakter \d+$/.test(c.label)) {
      c.label = `Karakter ${idx + 1}`;
    }
  });

  const pack: ParsedBlueyGlbPack = {
    gltf,
    fileName,
    clusters,
    animationCount: gltf.animations.length,
    islandSubMeshes,
    dispose: () => {
      disposeObject3D(gltf.scene);
      islandSubMeshes?.forEach((isl) => isl.geometry.dispose());
    },
  };

  if (withThumbnails) {
    const thumbs = renderClusterThumbnails(pack, facingYaw);
    pack.clusters.forEach((c) => {
      c.thumbnailDataUrl = thumbs[c.id] ?? '';
    });
  }

  return pack;
}

export interface BuildGlbRigOptions {
  rigMode?: GlbRigMode;
  rigConfig?: ManualRigConfig;
  heatmap?: boolean;
}

function extractNormalizedSources(
  pack: ParsedBlueyGlbPack,
  cluster: ExtractedGlbCluster,
  targetHeight: number,
  facingYaw: BlueyFacingYaw,
): {
  root: THREE.Group;
  pivot: THREE.Group;
  clonedScene?: THREE.Object3D;
  sources: NormalizedMeshSource[];
  hasSkinned: boolean;
} {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  if (
    cluster.splitMode === 'island' &&
    cluster.islandIndex !== undefined &&
    pack.islandSubMeshes?.[cluster.islandIndex]
  ) {
    const isl = pack.islandSubMeshes[cluster.islandIndex];
    const mesh = new THREE.Mesh(isl.geometry, isl.material);
    mesh.applyMatrix4(isl.matrixWorld);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    pivot.add(mesh);

    pivot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = targetHeight / Math.max(0.001, size.y);

    mesh.position.x -= center.x;
    mesh.position.y -= box.min.y;
    mesh.position.z -= center.z;
    pivot.scale.setScalar(scale);
    pivot.rotation.y = THREE.MathUtils.degToRad(facingYaw);
    root.updateMatrixWorld(true);

    return {
      root,
      pivot,
      sources: [{ mesh, normMatrix: mesh.matrixWorld.clone() }],
      hasSkinned: false,
    };
  }

  const clonedScene = SkeletonUtils.clone(pack.gltf.scene);
  const keepSet = new Set(cluster.meshIndices);

  let idx = 0;
  const visibleMeshes: THREE.Mesh[] = [];
  let hasSkinned = false;
  clonedScene.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const currentIdx = idx++;
    if (!mesh.geometry) return;

    const isKept = keepSet.has(currentIdx);
    mesh.visible = isKept;
    mesh.castShadow = isKept;
    mesh.receiveShadow = isKept;
    if (isKept) {
      mesh.frustumCulled = false;
      visibleMeshes.push(mesh);
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinned = true;
      }
    }
  });

  pivot.add(clonedScene);
  clonedScene.updateMatrixWorld(true);

  const box = new THREE.Box3();
  for (const m of visibleMeshes) {
    box.union(new THREE.Box3().setFromObject(m));
  }
  if (!box.isEmpty()) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const safeHeight = Math.max(0.001, size.y);
    const scale = targetHeight / safeHeight;

    clonedScene.position.x -= center.x;
    clonedScene.position.y -= box.min.y;
    clonedScene.position.z -= center.z;

    pivot.scale.setScalar(scale);
    pivot.rotation.y = THREE.MathUtils.degToRad(facingYaw);
  }

  root.updateMatrixWorld(true);
  const sources: NormalizedMeshSource[] = visibleMeshes.map((m) => ({
    mesh: m,
    normMatrix: m.matrixWorld.clone(),
  }));

  return { root, pivot, clonedScene, sources, hasSkinned };
}

/**
 * Computes smart initial semi-manual joint pin positions for any GLB character cluster.
 */
export function estimateClusterRigConfig(
  pack: ParsedBlueyGlbPack,
  cluster: ExtractedGlbCluster,
  targetHeight: number,
  facingYaw: BlueyFacingYaw,
): ManualRigConfig {
  const { sources } = extractNormalizedSources(pack, cluster, targetHeight, facingYaw);
  return estimateInitialRigConfig(sources, targetHeight);
}

/**
 * Builds an isolated, normalized, grounded CharacterRig for any GLB character cluster.
 * Supports:
 * - 'manual': Capsule-segment 3D skinning using user-positioned semi-manual pins (+ optional heatmap)
 * - 'auto': Native animation mixer if clips exist, else Tier-1 existing bones or Tier-2 capsule skinning
 * - 'native': Built-in GLB animations + bouncy root only
 * - 'none': Static normalized mesh with bouncy root only
 */
export function buildGlbCharacterRig(
  pack: ParsedBlueyGlbPack,
  cluster: ExtractedGlbCluster,
  targetHeight: number,
  facingYaw: BlueyFacingYaw,
  options: BuildGlbRigOptions = {},
): CharacterRig {
  const rigMode = options.rigMode ?? 'auto';
  const hasBuiltInAnimations = pack.gltf.animations.length > 0;
  const { root, pivot, clonedScene, sources, hasSkinned } = extractNormalizedSources(
    pack,
    cluster,
    targetHeight,
    facingYaw,
  );

  // Explicit semi-manual capsule rig (works even on previously-skinned meshes!)
  if (rigMode === 'manual' && sources.length > 0) {
    const skinned = buildCapsuleAutoSkinnedRig(sources, targetHeight, options.rigConfig, {
      heatmap: options.heatmap,
    });
    if (skinned) return skinned;
  }

  // Automatic mode: native animations -> Tier-1 bone binding -> Tier-2 capsule auto-skinning
  if (rigMode === 'auto') {
    if (hasBuiltInAnimations && clonedScene) {
      const mixer = new THREE.AnimationMixer(clonedScene);
      return {
        root,
        body: pivot,
        baseY: 0,
        bodyType: 'biped',
        mixer,
        clips: pack.gltf.animations,
        isGlbRig: true,
        disposeExtra: () => {
          mixer.stopAllAction();
          mixer.uncacheRoot(clonedScene);
        },
      };
    }

    if (clonedScene && !options.heatmap) {
      const existingBoneRig = tryBindExistingBones(root, clonedScene);
      if (existingBoneRig) return existingBoneRig;
    }

    if (sources.length > 0) {
      const skinned = buildCapsuleAutoSkinnedRig(sources, targetHeight, options.rigConfig, {
        heatmap: options.heatmap,
      });
      if (skinned) return skinned;
    }
  }

  // Native-only mode (uses built-in clips if present, no procedural re-skinning)
  if (rigMode === 'native' && hasBuiltInAnimations && clonedScene) {
    const mixer = new THREE.AnimationMixer(clonedScene);
    return {
      root,
      body: pivot,
      baseY: 0,
      bodyType: 'biped',
      mixer,
      clips: pack.gltf.animations,
      isGlbRig: true,
      disposeExtra: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(clonedScene);
      },
    };
  }

  // Fallback / 'none' (or skinned without clips)
  void hasSkinned;
  return {
    root,
    body: pivot,
    baseY: 0,
    bodyType: 'biped',
    isGlbRig: true,
  };
}
