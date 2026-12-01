import * as THREE from 'three';
import type { CharacterCategory } from '../types/character';
import {
  createCapsuleMesh,
  createConeMesh,
  createCylinderMesh,
  createMetallicMaterial,
  createSphereMesh,
  createStarGeometry,
  createTorusMesh,
  createVinylMaterial,
  disposeObject3D,
  enableShadows,
} from './materials';

export interface StageInstance {
  category: CharacterCategory;
  root: THREE.Group;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  floorY: number;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

type FloatingProp = {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  spinSpeed?: number;
  orbitRadius?: number;
  orbitSpeed?: number;
};

function createCloud(scale = 1, color: THREE.ColorRepresentation = 0xffffff): THREE.Group {
  const cloud = new THREE.Group();
  const mat = createVinylMaterial(color, { roughness: 0.72, metalness: 0.0 });
  const puffs: Array<[number, number, number, number]> = [
    [0, 0.1, 0, 0.52],
    [-0.44, -0.02, 0.04, 0.38],
    [0.45, -0.02, -0.03, 0.4],
    [-0.18, 0.24, -0.08, 0.36],
    [0.2, 0.22, 0.08, 0.34],
  ];
  puffs.forEach(([x, y, z, r]) => {
    const p = createSphereMesh(r, mat, 16, 12);
    p.position.set(x, y, z);
    p.scale.set(1.12, 0.85, 0.92);
    cloud.add(p);
  });
  cloud.scale.setScalar(scale);
  return cloud;
}

function createFlower(
  petalColor: THREE.ColorRepresentation,
  centerColor: THREE.ColorRepresentation = 0xffd54f,
  scale = 1,
): THREE.Group {
  const flower = new THREE.Group();
  const stemMat = createVinylMaterial(0x4ade80, { roughness: 0.65 });
  const stem = createCylinderMesh(0.022, 0.026, 0.22, stemMat, 8);
  stem.position.y = 0.11;
  flower.add(stem);

  const head = new THREE.Group();
  head.position.y = 0.22;
  head.rotation.x = 0.28;

  const petalMat = createVinylMaterial(petalColor, { roughness: 0.5 });
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const petal = createSphereMesh(0.065, petalMat, 10, 8);
    petal.scale.set(1, 0.52, 1.25);
    petal.position.set(Math.cos(angle) * 0.085, 0, Math.sin(angle) * 0.085);
    petal.rotation.y = -angle;
    head.add(petal);
  }
  const center = createSphereMesh(0.055, createVinylMaterial(centerColor, { roughness: 0.45 }), 10, 8);
  center.scale.set(1, 0.65, 1);
  center.position.y = 0.02;
  head.add(center);

  flower.add(head);
  flower.scale.setScalar(scale);
  return flower;
}

function createButterfly(wingColor: THREE.ColorRepresentation): THREE.Group {
  const group = new THREE.Group();
  const body = createCapsuleMesh(0.018, 0.08, createVinylMaterial(0x3b2f4a), 6, 8);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const wingMat = createVinylMaterial(wingColor, { roughness: 0.4 });
  const leftWing = createSphereMesh(0.075, wingMat, 10, 8);
  leftWing.scale.set(1.2, 0.18, 0.9);
  leftWing.position.set(-0.07, 0.02, 0);
  leftWing.name = 'leftWing';
  group.add(leftWing);

  const rightWing = createSphereMesh(0.075, wingMat, 10, 8);
  rightWing.scale.set(1.2, 0.18, 0.9);
  rightWing.position.set(0.07, 0.02, 0);
  rightWing.name = 'rightWing';
  group.add(rightWing);

  return group;
}

function createBaseIsland(
  topColor: THREE.ColorRepresentation,
  rimColor: THREE.ColorRepresentation,
  underColor: THREE.ColorRepresentation,
  radius = 3.2,
): THREE.Group {
  const island = new THREE.Group();

  // Top playable turntable disc (top surface sits cleanly at y = 0)
  const topDisc = createCylinderMesh(
    radius,
    radius * 1.03,
    0.34,
    createVinylMaterial(topColor, { roughness: 0.68 }),
    48,
  );
  topDisc.position.y = -0.17;
  topDisc.receiveShadow = true;
  island.add(topDisc);

  // Soft chamfer rim ring around the top edge
  const edgeRing = createTorusMesh(
    radius * 0.99,
    0.13,
    createVinylMaterial(topColor, { roughness: 0.64 }),
    12,
    48,
  );
  edgeRing.rotation.x = Math.PI / 2;
  edgeRing.position.y = -0.08;
  edgeRing.receiveShadow = true;
  island.add(edgeRing);

  // Mid earthy/pastel trim band
  const midBand = createCylinderMesh(
    radius * 0.98,
    radius * 0.84,
    0.48,
    createVinylMaterial(rimColor, { roughness: 0.72 }),
    40,
  );
  midBand.position.y = -0.56;
  island.add(midBand);

  // Tapered bottom island belly
  const bottomCap = createCylinderMesh(
    radius * 0.82,
    radius * 0.42,
    0.58,
    createVinylMaterial(underColor, { roughness: 0.78 }),
    32,
  );
  bottomCap.position.y = -1.06;
  island.add(bottomCap);

  return island;
}

function buildKartunStage(): StageInstance {
  const root = new THREE.Group();
  const floating: FloatingProp[] = [];
  const butterflies: THREE.Group[] = [];

  // Sunny green meadow island
  const island = createBaseIsland(0x7be05b, 0xd8a169, 0xb87d4b, 3.25);
  root.add(island);

  // Lighter sunny grass highlight circle in center
  const centerGrass = createCylinderMesh(
    1.85,
    1.95,
    0.03,
    createVinylMaterial(0x95ec74, { roughness: 0.72 }),
    36,
  );
  centerGrass.position.y = 0.004;
  centerGrass.receiveShadow = true;
  root.add(centerGrass);

  // Cute white picket fence arc in the back
  const fenceMat = createVinylMaterial(0xfffdf8, { roughness: 0.45 });
  const fenceGroup = new THREE.Group();
  const picketCount = 11;
  const fenceRadius = 2.68;
  for (let i = 0; i < picketCount; i++) {
    const t = i / (picketCount - 1);
    const angle = Math.PI + (t - 0.5) * 1.45;
    const x = Math.sin(angle) * fenceRadius;
    const z = Math.cos(angle) * fenceRadius;

    const picket = new THREE.Group();
    const post = createCapsuleMesh(0.085, 0.5, fenceMat, 6, 10);
    post.scale.set(1, 1, 0.45);
    post.position.y = 0.3;
    picket.add(post);

    const tip = createConeMesh(0.09, 0.14, fenceMat, 4);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 0.62;
    picket.add(tip);

    picket.position.set(x, 0, z);
    picket.lookAt(0, 0, 0);
    fenceGroup.add(picket);
  }
  // Curved fence rails
  for (const railY of [0.22, 0.46]) {
    const rail = createTorusMesh(fenceRadius, 0.038, fenceMat, 8, 28, 1.45);
    rail.rotation.x = Math.PI / 2;
    rail.rotation.z = Math.PI / 2 - 1.45 / 2;
    rail.position.y = railY;
    fenceGroup.add(rail);
  }
  enableShadows(fenceGroup, true, true);
  root.add(fenceGroup);

  // Colorful flowers scattered around outer meadow
  const flowerColors = [0xff7eb6, 0xffd166, 0xff8c69, 0xc084fc, 0x60a5fa, 0xfef08a];
  const flowerCoords: Array<[number, number, number]> = [
    [-2.05, 1.45, 1.05],
    [-2.45, 0.35, 0.9],
    [-1.85, -1.35, 1.1],
    [1.95, 1.55, 1.0],
    [2.45, 0.2, 0.95],
    [1.9, -1.25, 1.12],
    [-0.95, 2.35, 0.85],
    [1.1, 2.25, 0.9],
    [-2.25, -0.55, 0.85],
    [2.25, -0.65, 0.92],
  ];
  flowerCoords.forEach(([x, z, sc], i) => {
    const fl = createFlower(flowerColors[i % flowerColors.length], 0xffe066, sc);
    fl.position.set(x, 0.01, z);
    fl.rotation.y = i * 1.1;
    enableShadows(fl, true, false);
    root.add(fl);
  });

  // Fluffy white clouds floating in the cheerful sky
  const cloudSpots: Array<[number, number, number, number]> = [
    [-4.2, 3.6, -4.6, 1.25],
    [3.8, 4.1, -5.2, 1.4],
    [0.2, 4.8, -6.4, 1.15],
    [-5.4, 2.7, -1.2, 0.9],
    [5.1, 2.9, -1.5, 0.95],
  ];
  cloudSpots.forEach(([x, y, z, sc], i) => {
    const cloud = createCloud(sc, 0xffffff);
    cloud.position.set(x, y, z);
    root.add(cloud);
    floating.push({
      obj: cloud,
      basePos: new THREE.Vector3(x, y, z),
      bobAmp: 0.14 + (i % 3) * 0.04,
      bobSpeed: 0.7 + i * 0.15,
      phase: i * 1.3,
    });
  });

  // Gentle fluttering butterflies orbiting high around the meadow
  const bfColors = [0xff8fab, 0xffd166];
  bfColors.forEach((col, i) => {
    const bf = createButterfly(col);
    const baseY = 1.65 + i * 0.45;
    root.add(bf);
    butterflies.push(bf);
    floating.push({
      obj: bf,
      basePos: new THREE.Vector3(0, baseY, 0),
      bobAmp: 0.22,
      bobSpeed: 2.2 + i * 0.4,
      phase: i * Math.PI,
      orbitRadius: 2.25 + i * 0.35,
      orbitSpeed: 0.38 - i * 0.1,
    });
  });

  return {
    category: 'kartun',
    root,
    skyColor: new THREE.Color(0x9ee4ff),
    fogColor: new THREE.Color(0xbcecff),
    fogNear: 12,
    fogFar: 28,
    floorY: 0,
    update(elapsed: number) {
      for (const item of floating) {
        if (item.orbitRadius && item.orbitSpeed) {
          const angle = elapsed * item.orbitSpeed + item.phase;
          item.obj.position.set(
            Math.cos(angle) * item.orbitRadius,
            item.basePos.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp,
            Math.sin(angle) * item.orbitRadius,
          );
          item.obj.rotation.y = -angle;
        } else {
          item.obj.position.y =
            item.basePos.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp;
          item.obj.position.x =
            item.basePos.x + Math.cos(elapsed * 0.35 + item.phase) * 0.18;
        }
      }
      for (let i = 0; i < butterflies.length; i++) {
        const bf = butterflies[i];
        const flap = Math.sin(elapsed * 13 + i * 2) * 0.55;
        const lw = bf.getObjectByName('leftWing');
        const rw = bf.getObjectByName('rightWing');
        if (lw) lw.rotation.z = flap;
        if (rw) rw.rotation.z = -flap;
      }
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}

function buildSanrioStage(): StageInstance {
  const root = new THREE.Group();
  const floating: FloatingProp[] = [];

  // Pastel pink & lavender cloud island
  const island = createBaseIsland(0xffd6ec, 0xe9d5ff, 0xd8b4fe, 3.15);
  root.add(island);

  // Scalloped fluffy cloud puffs ringing the island perimeter
  const puffMatPink = createVinylMaterial(0xffe8f5, { roughness: 0.65 });
  const puffMatLav = createVinylMaterial(0xf3e8ff, { roughness: 0.65 });
  const puffCount = 16;
  for (let i = 0; i < puffCount; i++) {
    const angle = (i / puffCount) * Math.PI * 2;
    const puff = createSphereMesh(0.62, i % 2 === 0 ? puffMatPink : puffMatLav, 16, 12);
    puff.scale.set(1.05, 0.68, 1.05);
    puff.position.set(Math.cos(angle) * 2.95, -0.22, Math.sin(angle) * 2.95);
    puff.receiveShadow = true;
    root.add(puff);
  }

  // Soft pastel rainbow arch behind the island
  const rainbowColors = [0xffa6c9, 0xffd6a5, 0xfdffb6, 0xb8f2e6, 0xc7ceea];
  const rainbowGroup = new THREE.Group();
  rainbowColors.forEach((col, idx) => {
    const arc = createTorusMesh(
      2.65 - idx * 0.15,
      0.075,
      createVinylMaterial(col, { roughness: 0.45 }),
      12,
      36,
      Math.PI,
    );
    rainbowGroup.add(arc);
  });
  rainbowGroup.position.set(0, -0.1, -2.55);
  root.add(rainbowGroup);

  // Floating golden pastel stars
  const starGeo = createStarGeometry(0.26, 0.12, 0.08);
  const goldMat = createMetallicMaterial(0xffde7d, 0.25, 0.65);
  const pinkStarMat = createVinylMaterial(0xffb5d8, { roughness: 0.35 });
  const starPositions: Array<[number, number, number, number]> = [
    [-2.5, 2.4, -1.6, 1.1],
    [2.6, 2.7, -1.4, 1.0],
    [-1.7, 3.4, -2.5, 0.85],
    [1.8, 3.3, -2.6, 0.9],
    [-3.1, 1.4, 0.7, 0.78],
    [3.0, 1.6, 0.8, 0.82],
    [0.0, 3.8, -3.0, 1.05],
  ];
  starPositions.forEach(([x, y, z, sc], i) => {
    const star = new THREE.Mesh(starGeo, i % 3 === 0 ? pinkStarMat : goldMat);
    star.position.set(x, y, z);
    star.scale.setScalar(sc);
    root.add(star);
    floating.push({
      obj: star,
      basePos: new THREE.Vector3(x, y, z),
      bobAmp: 0.2,
      bobSpeed: 1.2 + i * 0.18,
      phase: i * 1.1,
      spinSpeed: 0.65 * (i % 2 === 0 ? 1 : -1),
    });
  });

  // Dreamy floating pastel clouds
  const clouds: Array<[number, number, number, number]> = [
    [-4.3, 3.4, -4.5, 1.2],
    [4.1, 3.7, -4.8, 1.3],
    [0.0, 4.6, -6.2, 1.1],
  ];
  clouds.forEach(([x, y, z, sc], i) => {
    const cloud = createCloud(sc, 0xfff5fb);
    cloud.position.set(x, y, z);
    root.add(cloud);
    floating.push({
      obj: cloud,
      basePos: new THREE.Vector3(x, y, z),
      bobAmp: 0.16,
      bobSpeed: 0.75 + i * 0.2,
      phase: i * 2.1,
    });
  });

  return {
    category: 'sanrio',
    root,
    skyColor: new THREE.Color(0xfce4f7),
    fogColor: new THREE.Color(0xfdeaf9),
    fogNear: 12,
    fogFar: 28,
    floorY: 0,
    update(elapsed: number, delta: number) {
      for (const item of floating) {
        item.obj.position.y =
          item.basePos.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp;
        if (item.spinSpeed) {
          item.obj.rotation.y += item.spinSpeed * delta;
        }
      }
    },
    dispose() {
      starGeo.dispose();
      disposeObject3D(root);
    },
  };
}

function createPalmTree(scale = 1): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = createVinylMaterial(0xb97a4b, { roughness: 0.68 });
  const leafMat = createVinylMaterial(0x38b46c, { roughness: 0.55 });
  const cocoMat = createVinylMaterial(0x6d452c, { roughness: 0.62 });

  // Segmented gently curving palm trunk
  let curX = 0;
  let curY = 0;
  for (let i = 0; i < 5; i++) {
    const seg = createCylinderMesh(0.15 - i * 0.015, 0.18 - i * 0.015, 0.42, trunkMat, 12);
    const tilt = i * 0.08;
    seg.position.set(curX, curY + 0.19, 0);
    seg.rotation.z = -tilt;
    tree.add(seg);
    curX += Math.sin(tilt) * 0.36;
    curY += Math.cos(tilt) * 0.36;
  }

  // Crown of rounded palm fronds
  const crown = new THREE.Group();
  crown.position.set(curX + 0.05, curY + 0.08, 0);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = angle;
    const frond = createCapsuleMesh(0.14, 0.72, leafMat, 6, 10);
    frond.scale.set(0.75, 1, 0.25);
    frond.rotation.z = -1.15;
    frond.position.set(0.45, -0.04, 0);
    frondPivot.add(frond);
    crown.add(frondPivot);
  }

  // Cute coconuts under fronds
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    const coco = createSphereMesh(0.11, cocoMat, 12, 10);
    coco.position.set(Math.cos(angle) * 0.15, -0.1, Math.sin(angle) * 0.15);
    crown.add(coco);
  }

  tree.add(crown);
  tree.scale.setScalar(scale);
  enableShadows(tree, true, true);
  return tree;
}

function buildDinosaurusStage(): StageInstance {
  const root = new THREE.Group();
  const floating: FloatingProp[] = [];

  // Lush prehistoric sandy-green island
  const island = createBaseIsland(0x8fd662, 0xc98b55, 0x8a5a3c, 3.25);
  root.add(island);

  // Warm sandy patch in center
  const sandPatch = createCylinderMesh(
    1.75,
    1.85,
    0.03,
    createVinylMaterial(0xf2d398, { roughness: 0.75 }),
    36,
  );
  sandPatch.position.y = 0.005;
  sandPatch.receiveShadow = true;
  root.add(sandPatch);

  // 2 stylized low-poly palm trees
  const palmLeft = createPalmTree(1.02);
  palmLeft.position.set(-2.15, 0, -1.35);
  palmLeft.rotation.y = 0.5;
  root.add(palmLeft);

  const palmRight = createPalmTree(0.88);
  palmRight.position.set(2.2, 0, -1.15);
  palmRight.rotation.y = -2.2;
  root.add(palmRight);

  // Smooth volcanic rocks
  const rockMatDark = createVinylMaterial(0x6b6878, { roughness: 0.72 });
  const rockMatWarm = createVinylMaterial(0x888196, { roughness: 0.7 });
  const rocks: Array<[number, number, number, number, number]> = [
    [-2.4, 0.24, 0.7, 0.45, 0.35],
    [-2.0, 0.16, 1.15, 0.3, 0.24],
    [2.3, 0.28, 0.85, 0.5, 0.38],
    [1.75, 0.14, 1.45, 0.28, 0.2],
    [0.2, 0.24, -2.55, 0.55, 0.4],
    [-0.45, 0.18, -2.35, 0.36, 0.28],
  ];
  rocks.forEach(([x, y, z, r, h], i) => {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 1),
      i % 2 === 0 ? rockMatDark : rockMatWarm,
    );
    rock.scale.set(1.15, h / r, 1.0);
    rock.position.set(x, y * 0.65, z);
    rock.rotation.set(i * 0.4, i * 0.9, 0);
    rock.castShadow = true;
    rock.receiveShadow = true;
    root.add(rock);
  });

  // Warm sunlit clouds
  const clouds: Array<[number, number, number, number]> = [
    [-4.1, 3.7, -4.8, 1.2],
    [3.9, 4.0, -5.1, 1.3],
  ];
  clouds.forEach(([x, y, z, sc], i) => {
    const cloud = createCloud(sc, 0xfff8eb);
    cloud.position.set(x, y, z);
    root.add(cloud);
    floating.push({
      obj: cloud,
      basePos: new THREE.Vector3(x, y, z),
      bobAmp: 0.14,
      bobSpeed: 0.7 + i * 0.2,
      phase: i * 1.5,
    });
  });

  return {
    category: 'dinosaurus',
    root,
    skyColor: new THREE.Color(0xffe7ba),
    fogColor: new THREE.Color(0xffefd0),
    fogNear: 12,
    fogFar: 28,
    floorY: 0,
    update(elapsed: number) {
      for (const item of floating) {
        item.obj.position.y =
          item.basePos.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp;
      }
      // Subtle breeze sway on palm trees
      palmLeft.rotation.z = Math.sin(elapsed * 1.3) * 0.03;
      palmRight.rotation.z = Math.sin(elapsed * 1.1 + 1.2) * 0.035;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}

function createRoundParkTree(scale = 1, leafHex = 0x52c96c): THREE.Group {
  const tree = new THREE.Group();
  const trunk = createCylinderMesh(
    0.15,
    0.2,
    0.85,
    createVinylMaterial(0xa76e45, { roughness: 0.7 }),
    14,
  );
  trunk.position.y = 0.42;
  tree.add(trunk);

  const canopyMat = createVinylMaterial(leafHex, { roughness: 0.58 });
  const mainPuff = createSphereMesh(0.62, canopyMat, 18, 14);
  mainPuff.position.set(0, 1.18, 0);
  tree.add(mainPuff);

  const side1 = createSphereMesh(0.42, canopyMat, 14, 12);
  side1.position.set(-0.38, 1.0, 0.12);
  tree.add(side1);

  const side2 = createSphereMesh(0.4, canopyMat, 14, 12);
  side2.position.set(0.36, 1.02, -0.1);
  tree.add(side2);

  tree.scale.setScalar(scale);
  enableShadows(tree, true, true);
  return tree;
}

function buildHewanStage(): StageInstance {
  const root = new THREE.Group();
  const floating: FloatingProp[] = [];

  // Cheerful park island
  const island = createBaseIsland(0x6fd968, 0xd49c6a, 0xa87143, 3.25);
  root.add(island);

  // Cute round trees framing the back
  const tree1 = createRoundParkTree(1.05, 0x4bc868);
  tree1.position.set(-2.1, 0, -1.4);
  root.add(tree1);

  const tree2 = createRoundParkTree(0.92, 0x62d878);
  tree2.position.set(2.15, 0, -1.3);
  root.add(tree2);

  const tree3 = createRoundParkTree(0.76, 0x45ba62);
  tree3.position.set(-0.35, 0, -2.35);
  root.add(tree3);

  // Curved stepping stones leading forward
  const stoneMat = createVinylMaterial(0xe7dfd5, { roughness: 0.7 });
  const stoneCoords: Array<[number, number, number]> = [
    [-0.1, 1.25, 0.34],
    [0.35, 1.75, 0.3],
    [-0.15, 2.25, 0.32],
    [0.25, 2.68, 0.25],
  ];
  stoneCoords.forEach(([x, z, r]) => {
    const stone = createCylinderMesh(r, r * 1.08, 0.07, stoneMat, 16);
    stone.scale.set(1.15, 1, 0.85);
    stone.position.set(x, 0.02, z);
    stone.receiveShadow = true;
    root.add(stone);
  });

  // Park flowers
  const colors = [0xff85a1, 0xffd166, 0xa78bfa, 0x60a5fa, 0xfb923c];
  const flowerSpots: Array<[number, number]> = [
    [-1.6, 1.7],
    [-2.2, 0.7],
    [1.65, 1.6],
    [2.3, 0.6],
    [1.15, -1.85],
    [-1.25, -1.9],
  ];
  flowerSpots.forEach(([x, z], i) => {
    const fl = createFlower(colors[i % colors.length], 0xffe566, 1.0);
    fl.position.set(x, 0.01, z);
    root.add(fl);
  });

  // Cheerful floating clouds
  const clouds: Array<[number, number, number, number]> = [
    [-4.2, 3.6, -4.6, 1.25],
    [4.0, 3.9, -4.9, 1.3],
    [0.0, 4.7, -6.0, 1.1],
  ];
  clouds.forEach(([x, y, z, sc], i) => {
    const cloud = createCloud(sc, 0xffffff);
    cloud.position.set(x, y, z);
    root.add(cloud);
    floating.push({
      obj: cloud,
      basePos: new THREE.Vector3(x, y, z),
      bobAmp: 0.14,
      bobSpeed: 0.75 + i * 0.18,
      phase: i * 1.6,
    });
  });

  return {
    category: 'hewan',
    root,
    skyColor: new THREE.Color(0xb8eeff),
    fogColor: new THREE.Color(0xcff4ff),
    fogNear: 12,
    fogFar: 28,
    floorY: 0,
    update(elapsed: number) {
      for (const item of floating) {
        item.obj.position.y =
          item.basePos.y + Math.sin(elapsed * item.bobSpeed + item.phase) * item.bobAmp;
      }
      tree1.rotation.z = Math.sin(elapsed * 1.1) * 0.02;
      tree2.rotation.z = Math.sin(elapsed * 1.25 + 1.0) * 0.025;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}

export function buildStage(category: CharacterCategory): StageInstance {
  switch (category) {
    case 'sanrio':
      return buildSanrioStage();
    case 'dinosaurus':
      return buildDinosaurusStage();
    case 'hewan':
      return buildHewanStage();
    case 'kartun':
    default:
      return buildKartunStage();
  }
}
