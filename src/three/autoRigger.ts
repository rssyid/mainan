import * as THREE from 'three';
import type { CharacterRig, ManualRigConfig } from '../types/character';

/**
 * Bone indices for our 8-bone procedural biped toy skeleton:
 * 0: hips (root)
 * 1: torso (child of hips)
 * 2: head (child of torso)
 * 3: leftArm (child of torso)
 * 4: rightArm (child of torso)
 * 5: leftLeg (child of hips)
 * 6: rightLeg (child of hips)
 * 7: tail (child of hips)
 */
export const BONE_HIPS = 0;
export const BONE_TORSO = 1;
export const BONE_HEAD = 2;
export const BONE_LEFT_ARM = 3;
export const BONE_RIGHT_ARM = 4;
export const BONE_LEFT_LEG = 5;
export const BONE_RIGHT_LEG = 6;
export const BONE_TAIL = 7;

const BONE_HEATMAP_COLORS: Array<[number, number, number]> = [
  [0.78, 0.82, 0.88], // 0 hips (soft neutral slate)
  [0.82, 0.85, 0.91], // 1 torso (soft neutral slate)
  [0.98, 0.8, 0.08], // 2 head (sunny yellow)
  [0.23, 0.51, 0.96], // 3 leftArm (vivid blue)
  [0.93, 0.28, 0.6], // 4 rightArm (vivid pink)
  [0.06, 0.73, 0.51], // 5 leftLeg (emerald)
  [0.08, 0.72, 0.65], // 6 rightLeg (teal)
  [0.55, 0.36, 0.96], // 7 tail (violet)
];

export interface NormalizedMeshSource {
  mesh: THREE.Mesh;
  normMatrix: THREE.Matrix4;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Shortest 3D distance from point P to line segment AB, plus projection scalar along normalized AB.
 */
function distPointToSegment(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { dist: number; t: number; proj: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  const apx = px - ax;
  const apy = py - ay;
  const apz = pz - az;

  if (lenSq < 1e-8) {
    return { dist: Math.hypot(apx, apy, apz), t: 0, proj: 0 };
  }
  const len = Math.sqrt(lenSq);
  const dot = apx * abx + apy * aby + apz * abz;
  const proj = dot / len;
  const t = clamp(dot / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return {
    dist: Math.hypot(px - cx, py - cy, pz - cz),
    t,
    proj,
  };
}

/**
 * Tier 1 Auto-Rig: Detects existing skeletal bones inside an already-rigged GLB
 * (e.g. Blender/Mixamo rig exported with zero animation clips) and binds them to CharacterRig.
 */
export function tryBindExistingBones(
  root: THREE.Group,
  clonedScene: THREE.Object3D,
): CharacterRig | null {
  const bones: THREE.Bone[] = [];
  clonedScene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones.push(obj as THREE.Bone);
    }
  });
  if (bones.length < 3) return null;

  const findBone = (pattern: RegExp, exclude?: RegExp): THREE.Bone | undefined =>
    bones.find((b) => pattern.test(b.name) && (!exclude || !exclude.test(b.name)));

  const body = findBone(/spine|torso|chest|hips|pelvis|body/i);
  const head = findBone(/head|skull/i, /end|top|tip/i);
  const leftArm = findBone(
    /(left|l_|_l\b|\.l\b).*(upper.?arm|arm|shoulder)|(upper.?arm|arm|shoulder).*(left|_l\b|\.l\b)/i,
    /forearm|lower|hand|finger|wrist/i,
  );
  const rightArm = findBone(
    /(right|r_|_r\b|\.r\b).*(upper.?arm|arm|shoulder)|(upper.?arm|arm|shoulder).*(right|_r\b|\.r\b)/i,
    /forearm|lower|hand|finger|wrist/i,
  );
  const leftLeg = findBone(
    /(left|l_|_l\b|\.l\b).*(up.?leg|thigh|leg)|(up.?leg|thigh|leg).*(left|_l\b|\.l\b)/i,
    /lower|shin|calf|foot|toe/i,
  );
  const rightLeg = findBone(
    /(right|r_|_r\b|\.r\b).*(up.?leg|thigh|leg)|(up.?leg|thigh|leg).*(right|_r\b|\.r\b)/i,
    /lower|shin|calf|foot|toe/i,
  );
  const tail = findBone(/tail/i, /tip|end/i);

  const matchedCount = [body, head, leftArm, rightArm, leftLeg, rightLeg, tail].filter(
    Boolean,
  ).length;
  if (matchedCount < 2) return null;

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail,
    baseY: 0,
    bodyType: 'biped',
    isGlbRig: true,
    isAutoRigged: true,
  };
}

/**
 * Estimates smart initial 3D joint pin positions from normalized mesh vertices.
 * Automatically adapts to T-pose, A-pose, and arms-down poses (like Bluey!).
 */
export function estimateInitialRigConfig(
  sources: NormalizedMeshSource[],
  targetHeight: number,
): ManualRigConfig {
  const fullBox = new THREE.Box3();
  const tmpV = new THREE.Vector3();

  let headMaxAbsX = 0;
  let chestMaxAbsX = 0;
  let headMinZ = 0;
  let lowerMinZ = 0;
  let headSamples = 0;
  let chestSamples = 0;

  // Track outermost right-arm vertices to detect T-pose vs A-pose vs arms-down automatically
  const flankVerts: Array<{ absX: number; y: number; z: number }> = [];

  for (const src of sources) {
    const pos = src.mesh.geometry.getAttribute('position');
    if (!pos) continue;
    const stride = Math.max(1, Math.floor(pos.count / 3000));
    for (let i = 0; i < pos.count; i += stride) {
      tmpV.fromBufferAttribute(pos, i).applyMatrix4(src.normMatrix);
      fullBox.expandByPoint(tmpV);

      const ny = tmpV.y / Math.max(0.001, targetHeight);
      if (ny >= 0.68 && ny <= 0.85) {
        headMaxAbsX = Math.max(headMaxAbsX, Math.abs(tmpV.x));
        headMinZ = headSamples === 0 ? tmpV.z : Math.min(headMinZ, tmpV.z);
        headSamples++;
      } else if (ny >= 0.24 && ny <= 0.62) {
        chestMaxAbsX = Math.max(chestMaxAbsX, Math.abs(tmpV.x));
        chestSamples++;
        flankVerts.push({ absX: Math.abs(tmpV.x), y: tmpV.y, z: tmpV.z });
      }
      if (ny >= 0.12 && ny <= 0.5) {
        lowerMinZ = Math.min(lowerMinZ, tmpV.z);
      }
    }
  }

  const size = fullBox.isEmpty()
    ? new THREE.Vector3(targetHeight * 0.6, targetHeight, targetHeight * 0.5)
    : fullBox.getSize(new THREE.Vector3());

  const H = Math.max(0.2, size.y);
  const W = Math.max(0.2, size.x);
  const D = Math.max(0.2, size.z);

  const halfChest = chestSamples > 8 ? chestMaxAbsX : W * 0.48;
  const halfHead = headSamples > 8 ? headMaxAbsX : halfChest * 0.85;

  // Shoulder X sits right where arm emerges from torso flank
  const isWideArms = halfChest > halfHead * 1.15;
  const shoulderX = isWideArms
    ? clamp(halfHead * 0.78, W * 0.14, W * 0.34)
    : clamp(halfChest * 0.68, W * 0.14, W * 0.36);

  // Estimate hand tip from outermost arm flank vertices
  let handX = halfChest * 0.92;
  let handY = H * 0.33;
  let handZ = 0.02;
  if (flankVerts.length > 10) {
    const outer = flankVerts.filter((v) => v.absX >= halfChest * 0.82);
    if (outer.length > 0) {
      let sumX = 0;
      let sumY = 0;
      let sumZ = 0;
      for (const v of outer) {
        sumX += v.absX;
        sumY += v.y;
        sumZ += v.z;
      }
      handX = clamp(sumX / outer.length, shoulderX + 0.08, halfChest * 0.98);
      handY = clamp(sumY / outer.length, H * 0.24, H * 0.58);
      handZ = clamp(sumZ / outer.length, -D * 0.25, D * 0.25);
    }
  }

  const backTorsoZ = headSamples > 8 ? headMinZ : -D * 0.26;
  const hasTail = lowerMinZ < backTorsoZ - D * 0.07;

  const armRadius = Number(clamp(halfChest * 0.34, 0.1, 0.24).toFixed(3));

  return {
    neck: [0, Number((H * 0.64).toFixed(3)), 0],
    hips: [0, Number((H * 0.26).toFixed(3)), 0],
    leftShoulder: [Number((-shoulderX).toFixed(3)), Number((H * 0.53).toFixed(3)), 0],
    leftHand: [
      Number((-handX).toFixed(3)),
      Number(handY.toFixed(3)),
      Number(handZ.toFixed(3)),
    ],
    rightShoulder: [Number(shoulderX.toFixed(3)), Number((H * 0.53).toFixed(3)), 0],
    rightHand: [
      Number(handX.toFixed(3)),
      Number(handY.toFixed(3)),
      Number(handZ.toFixed(3)),
    ],
    tailBase: [0, Number((H * 0.3).toFixed(3)), Number((backTorsoZ * 0.85).toFixed(3))],
    tailTip: [
      0,
      Number((H * 0.26).toFixed(3)),
      Number(Math.min(lowerMinZ, backTorsoZ - D * 0.22).toFixed(3)),
    ],
    hasTail,
    armRadius,
    armSharpness: 4.8,
  };
}

export interface AutoSkinOptions {
  heatmap?: boolean;
}

/**
 * Tier 2 & Semi-Manual Auto-Rig: True Capsule-Segment 3D Skinning.
 * Converts static (or rest-pose) normalized meshes into live 8-bone THREE.SkinnedMeshes using
 * shortest distance to the actual 3D bone segments (Shoulder->Hand, Hips->Feet, Neck->Head, Tail).
 * Supports live vertex-colored Heatmap Preview so parents see exact bone regions!
 */
export function buildCapsuleAutoSkinnedRig(
  sources: NormalizedMeshSource[],
  targetHeight: number,
  providedConfig?: ManualRigConfig,
  options?: AutoSkinOptions,
): CharacterRig | null {
  if (sources.length === 0) return null;

  const config = providedConfig ?? estimateInitialRigConfig(sources, targetHeight);
  const H = Math.max(0.2, targetHeight);
  const heatmap = Boolean(options?.heatmap);

  const [nx, ny, nz] = config.neck;
  const [hx, hy, hz] = config.hips;
  const [lsx, lsy, lsz] = config.leftShoulder;
  const [lhx, lhy, lhz] = config.leftHand;
  const [rsx, rsy, rsz] = config.rightShoulder;
  const [rhx, rhy, rhz] = config.rightHand;
  const [tbx, tby, tbz] = config.tailBase;
  const [ttx, tty, ttz] = config.tailTip;

  const midX = (nx + hx) * 0.5;
  const midY = (ny + hy) * 0.5;
  const midZ = (nz + hz) * 0.5;

  const shoulderSpan = Math.max(0.16, Math.abs(rsx - lsx) * 0.5);
  const legSpread = clamp(shoulderSpan * 0.52, 0.08, 0.26);

  // Build 8-bone hierarchy at exact user/estimated 3D joint positions
  const hipsBone = new THREE.Bone();
  hipsBone.name = 'Rig_Hips';
  hipsBone.position.set(hx, hy, hz);

  const torsoBone = new THREE.Bone();
  torsoBone.name = 'Rig_Torso';
  torsoBone.position.set(midX - hx, midY - hy, midZ - hz);
  hipsBone.add(torsoBone);

  const headBone = new THREE.Bone();
  headBone.name = 'Rig_Head';
  headBone.position.set(nx - midX, ny - midY, nz - midZ);
  torsoBone.add(headBone);

  const leftArmBone = new THREE.Bone();
  leftArmBone.name = 'Rig_LeftArm';
  leftArmBone.position.set(lsx - midX, lsy - midY, lsz - midZ);
  leftArmBone.userData.armRestAngle = Math.atan2(lhy - lsy, -(lhx - lsx));
  torsoBone.add(leftArmBone);

  const rightArmBone = new THREE.Bone();
  rightArmBone.name = 'Rig_RightArm';
  rightArmBone.position.set(rsx - midX, rsy - midY, rsz - midZ);
  rightArmBone.userData.armRestAngle = Math.atan2(rhy - rsy, rhx - rsx);
  torsoBone.add(rightArmBone);

  const leftLegBone = new THREE.Bone();
  leftLegBone.name = 'Rig_LeftLeg';
  leftLegBone.position.set(-legSpread, -H * 0.02, 0);
  hipsBone.add(leftLegBone);

  const rightLegBone = new THREE.Bone();
  rightLegBone.name = 'Rig_RightLeg';
  rightLegBone.position.set(legSpread, -H * 0.02, 0);
  hipsBone.add(rightLegBone);

  const tailBone = new THREE.Bone();
  tailBone.name = 'Rig_Tail';
  tailBone.position.set(tbx - hx, tby - hy, tbz - hz);
  hipsBone.add(tailBone);

  const bones = [
    hipsBone,
    torsoBone,
    headBone,
    leftArmBone,
    rightArmBone,
    leftLegBone,
    rightLegBone,
    tailBone,
  ];

  const root = new THREE.Group();
  root.add(hipsBone);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const heatmapMat = heatmap
    ? new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.52,
        metalness: 0.04,
      })
    : null;

  const armRadius = clamp(config.armRadius || 0.16, 0.05, 0.42);
  const sharpness = clamp(config.armSharpness || 4.8, 2.0, 9.0);
  const torsoRadius = Math.max(0.16, shoulderSpan * 0.88);
  const headRadius = Math.max(0.18, shoulderSpan * 0.95);
  const legRadius = Math.max(0.1, legSpread * 0.95);
  const tailRadius = Math.max(0.08, armRadius * 0.9);

  const leftLegTopX = hx - legSpread;
  const rightLegTopX = hx + legSpread;
  const weights = new Float32Array(8);

  for (const src of sources) {
    const rawGeo = src.mesh.geometry;
    if (!rawGeo.getAttribute('position')) continue;

    const geo = rawGeo.clone();
    if (geo.getAttribute('skinIndex')) geo.deleteAttribute('skinIndex');
    if (geo.getAttribute('skinWeight')) geo.deleteAttribute('skinWeight');

    geo.applyMatrix4(src.normMatrix);
    if (src.normMatrix.determinant() < 0) {
      geo.computeVertexNormals();
    }

    const posAttr = geo.getAttribute('position');
    const vCount = posAttr.count;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    const heatColors = heatmap ? new Float32Array(vCount * 3) : null;

    for (let i = 0; i < vCount; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);

      weights.fill(0);

      // Torso & Hips spine segments
      const dHips = distPointToSegment(vx, vy, vz, hx, hy, hz, midX, midY, midZ).dist;
      const dTorso = distPointToSegment(vx, vy, vz, midX, midY, midZ, nx, ny, nz).dist;
      const dHead = distPointToSegment(vx, vy, vz, nx, ny, nz, nx, H * 1.02, nz).dist;

      // Arms capsule segments with directional shoulder guard so torso chest stays clean
      const lArmSeg = distPointToSegment(vx, vy, vz, lsx, lsy, lsz, lhx, lhy, lhz);
      const rArmSeg = distPointToSegment(vx, vy, vz, rsx, rsy, rsz, rhx, rhy, rhz);

      // Legs capsule segments
      const dLLeg = distPointToSegment(vx, vy, vz, leftLegTopX, hy, hz, leftLegTopX, 0, hz).dist;
      const dRLeg = distPointToSegment(vx, vy, vz, rightLegTopX, hy, hz, rightLegTopX, 0, hz).dist;

      // Tail segment
      const tailSeg = config.hasTail
        ? distPointToSegment(vx, vy, vz, tbx, tby, tbz, ttx, tty, ttz)
        : null;

      // Inverse-distance power scores per anatomical bone
      const invPow = (d: number, rad: number, p = sharpness) =>
        Math.pow(1 / (d / rad + 0.045), p);

      // Core torso/hips weights
      weights[BONE_HIPS] = invPow(dHips, torsoRadius, sharpness * 0.85);
      weights[BONE_TORSO] = invPow(dTorso, torsoRadius, sharpness * 0.85);

      // Head dominates smoothly above neck height
      const headGate = smoothstep(ny - H * 0.07, ny + H * 0.05, vy);
      weights[BONE_HEAD] = invPow(dHead, headRadius, sharpness * 0.9) * (0.15 + headGate * 1.6);

      // Left arm: strictly on left side & past shoulder plane, boosted cleanly inside armRadius
      if (vx <= midX + 0.03) {
        const lProjGate = smoothstep(-H * 0.06, H * 0.03, lArmSeg.proj);
        const lDistGate = 1 - smoothstep(armRadius * 0.85, armRadius * 1.75, lArmSeg.dist);
        const lHeadCap = 1 - smoothstep(ny + H * 0.05, ny + H * 0.16, vy);
        weights[BONE_LEFT_ARM] =
          invPow(lArmSeg.dist, armRadius * 1.08, sharpness) * lProjGate * lDistGate * lHeadCap * 1.9;
      }

      // Right arm: strictly on right side & past shoulder plane
      if (vx >= midX - 0.03) {
        const rProjGate = smoothstep(-H * 0.06, H * 0.03, rArmSeg.proj);
        const rDistGate = 1 - smoothstep(armRadius * 0.85, armRadius * 1.75, rArmSeg.dist);
        const rHeadCap = 1 - smoothstep(ny + H * 0.05, ny + H * 0.16, vy);
        weights[BONE_RIGHT_ARM] =
          invPow(rArmSeg.dist, armRadius * 1.08, sharpness) * rProjGate * rDistGate * rHeadCap * 1.9;
      }

      // Legs: active below hips line
      const legGate = 1 - smoothstep(hy - H * 0.02, hy + H * 0.08, vy);
      if (legGate > 0.001) {
        const rightSide = smoothstep(hx - 0.04, hx + 0.04, vx);
        weights[BONE_LEFT_LEG] =
          invPow(dLLeg, legRadius, sharpness) * legGate * (1 - rightSide) * 1.5;
        weights[BONE_RIGHT_LEG] =
          invPow(dRLeg, legRadius, sharpness) * legGate * rightSide * 1.5;
      }

      // Tail: behind tailBase when enabled
      if (tailSeg) {
        const tailGate =
          smoothstep(-H * 0.04, H * 0.03, tailSeg.proj) *
          (1 - smoothstep(tailRadius * 0.9, tailRadius * 1.9, tailSeg.dist));
        weights[BONE_TAIL] = invPow(tailSeg.dist, tailRadius * 1.1, sharpness) * tailGate * 2.0;
      }

      // Pick top 4 bone influences and normalize to exact sum = 1.0
      let i0 = 0,
        i1 = 1,
        i2 = 2,
        i3 = 3;
      let w0 = -1,
        w1 = -1,
        w2 = -1,
        w3 = -1;

      for (let b = 0; b < 8; b++) {
        const w = weights[b];
        if (w > w0) {
          w3 = w2;
          i3 = i2;
          w2 = w1;
          i2 = i1;
          w1 = w0;
          i1 = i0;
          w0 = w;
          i0 = b;
        } else if (w > w1) {
          w3 = w2;
          i3 = i2;
          w2 = w1;
          i2 = i1;
          w1 = w;
          i1 = b;
        } else if (w > w2) {
          w3 = w2;
          i3 = i2;
          w2 = w;
          i2 = b;
        } else if (w > w3) {
          w3 = w;
          i3 = b;
        }
      }

      w0 = Math.max(0, w0);
      w1 = Math.max(0, w1);
      w2 = Math.max(0, w2);
      w3 = Math.max(0, w3);
      const sum = w0 + w1 + w2 + w3;
      const invSum = sum > 1e-6 ? 1 / sum : 1;

      const base = i * 4;
      if (sum <= 1e-6) {
        skinIndices[base] = BONE_TORSO;
        skinWeights[base] = 1;
        w0 = 1;
        i0 = BONE_TORSO;
        w1 = 0;
        w2 = 0;
        w3 = 0;
      } else {
        w0 *= invSum;
        w1 *= invSum;
        w2 *= invSum;
        w3 *= invSum;
        skinIndices[base] = i0;
        skinIndices[base + 1] = i1;
        skinIndices[base + 2] = i2;
        skinIndices[base + 3] = i3;
        skinWeights[base] = w0;
        skinWeights[base + 1] = w1;
        skinWeights[base + 2] = w2;
        skinWeights[base + 3] = w3;
      }

      if (heatColors) {
        const c0 = BONE_HEATMAP_COLORS[i0];
        const c1 = BONE_HEATMAP_COLORS[i1];
        const c2 = BONE_HEATMAP_COLORS[i2];
        const c3 = BONE_HEATMAP_COLORS[i3];
        heatColors[i * 3] = c0[0] * w0 + c1[0] * w1 + c2[0] * w2 + c3[0] * w3;
        heatColors[i * 3 + 1] = c0[1] * w0 + c1[1] * w1 + c2[1] * w2 + c3[1] * w3;
        heatColors[i * 3 + 2] = c0[2] * w0 + c1[2] * w1 + c2[2] * w2 + c3[2] * w3;
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    if (heatColors) {
      geo.setAttribute('color', new THREE.BufferAttribute(heatColors, 3));
    }
    ownedGeometries.push(geo);

    const skinned = new THREE.SkinnedMesh(geo, heatmapMat ?? src.mesh.material);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    skinned.bind(skeleton);
    root.add(skinned);
  }

  if (ownedGeometries.length === 0) {
    skeleton.dispose();
    heatmapMat?.dispose();
    return null;
  }

  return {
    root,
    body: torsoBone,
    head: headBone,
    leftArm: leftArmBone,
    rightArm: rightArmBone,
    leftLeg: leftLegBone,
    rightLeg: rightLegBone,
    tail: config.hasTail ? tailBone : undefined,
    baseY: 0,
    bodyType: 'biped',
    isGlbRig: true,
    isAutoRigged: true,
    disposeExtra: () => {
      skeleton.dispose();
      heatmapMat?.dispose();
      ownedGeometries.forEach((g) => g.dispose());
    },
  };
}
