import * as THREE from 'three';
import type { CharacterDefinition, CharacterRig } from '../../types/character';
import {
  createCapsuleMesh,
  createConeMesh,
  createCuteEye,
  createCylinderMesh,
  createSphereMesh,
  createTorusMesh,
  createVinylMaterial,
  enableShadows,
} from '../materials';

/**
 * 1. T-REX (biped)
 * Adorable chubby emerald-green baby T-Rex with pastel yellow belly, big rounded snout
 * with cute tiny friendly white teeth, tiny stubby arms, chunky dino legs, soft orange
 * rounded back spines, and a plump wagging tail.
 */
function buildTRex(): CharacterRig {
  const root = new THREE.Group();

  const greenMat = createVinylMaterial(0x4ade80, { roughness: 0.5 });
  const bellyMat = createVinylMaterial(0xfef08a, { roughness: 0.56 });
  const ridgeMat = createVinylMaterial(0xfb923c, { roughness: 0.48 });
  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.4 });
  const cheekMat = createVinylMaterial(0xff9ebb, { roughness: 0.55 });
  const mouthMat = createVinylMaterial(0x166534, { roughness: 0.45 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.36, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.5, greenMat, 26, 20);
  torso.scale.set(0.96, 1.1, 1.04);
  torso.position.set(0, 0.46, 0);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.38, bellyMat, 20, 16);
  belly.scale.set(0.92, 1.08, 0.45);
  belly.position.set(0, 0.44, 0.34);
  bodyGroup.add(belly);

  // Cute rounded orange dorsal spines down the back
  for (let i = 0; i < 4; i++) {
    const spine = createConeMesh(0.085, 0.16, ridgeMat, 12);
    spine.position.set(0, 0.78 - i * 0.18, -0.44 - i * 0.04);
    spine.rotation.x = -1.2;
    bodyGroup.add(spine);
  }

  // Big cute chubby T-Rex head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.94, 0.14);
  bodyGroup.add(headGroup);

  const cranium = createSphereMesh(0.42, greenMat, 24, 20);
  cranium.scale.set(1.0, 0.96, 1.04);
  cranium.position.set(0, 0.36, 0);
  headGroup.add(cranium);

  const snout = createSphereMesh(0.34, greenMat, 22, 18);
  snout.scale.set(1.04, 0.8, 1.16);
  snout.position.set(0, 0.28, 0.32);
  headGroup.add(snout);

  // Friendly wide smile + 3 tiny cute white teeth
  const smile = createTorusMesh(0.18, 0.016, mouthMat, 8, 18, Math.PI * 0.82);
  smile.rotation.z = Math.PI * 1.09;
  smile.position.set(0, 0.18, 0.54);
  headGroup.add(smile);

  for (const xPos of [-0.09, 0, 0.09]) {
    const tooth = createConeMesh(0.032, 0.068, whiteMat, 8);
    tooth.rotation.x = Math.PI;
    tooth.position.set(xPos, 0.16, 0.65 - Math.abs(xPos) * 0.2);
    headGroup.add(tooth);
  }

  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.08,
      scleraWidth: 0.1,
      scleraHeight: 0.12,
      withSclera: true,
    });
    eye.position.set(side * 0.22, 0.44, 0.34);
    eye.rotation.y = side * 0.22;
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.072, cheekMat, 10, 8);
    cheek.scale.set(1.15, 0.72, 0.35);
    cheek.position.set(side * 0.3, 0.28, 0.36);
    headGroup.add(cheek);
  }

  // Adorable tiny stubby T-Rex arms
  const makeDinoArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.42, 0.64, 0.24);
    const arm = createCapsuleMesh(0.085, 0.15, greenMat, 8, 12);
    arm.position.set(side * 0.04, -0.08, 0.08);
    arm.rotation.x = -0.65;
    arm.rotation.z = side * 0.25;
    armPivot.add(arm);
    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeDinoArm(-1);
  const rightArm = makeDinoArm(1);

  // Chunky dino legs resting solidly at y = 0
  const makeDinoLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.26, 0.42, 0.02);

    const thigh = createSphereMesh(0.19, greenMat, 16, 12);
    thigh.scale.set(0.95, 1.15, 1.05);
    thigh.position.y = -0.14;
    legPivot.add(thigh);

    const foot = createSphereMesh(0.175, greenMat, 16, 12);
    foot.scale.set(1.0, 0.62, 1.38);
    foot.position.set(0, -0.31, 0.08);
    legPivot.add(foot);

    for (let i = -1; i <= 1; i++) {
      const claw = createSphereMesh(0.036, whiteMat, 8, 8);
      claw.position.set(i * 0.065, -0.36, 0.27 - Math.abs(i) * 0.02);
      legPivot.add(claw);
    }

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeDinoLeg(-1);
  const rightLeg = makeDinoLeg(1);

  // Thick chubby wagging T-Rex tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.34, -0.44);
  const tailCone = createConeMesh(0.24, 0.72, greenMat, 16);
  tailCone.rotation.x = -Math.PI / 2 - 0.15;
  tailCone.position.set(0, -0.02, -0.32);
  tailPivot.add(tailCone);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(0.96);
  enableShadows(root, true, true);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail: tailPivot,
    eyes,
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * 2. TRICERATOPS (quadruped)
 * Chubby warm coral-orange baby triceratops with scalloped sunny-yellow head frill,
 * 3 cute rounded cream horns, cream belly, four sturdy dino legs, and a wagging tail.
 */
function buildTriceratops(): CharacterRig {
  const root = new THREE.Group();

  const bodyMat = createVinylMaterial(0xfb8552, { roughness: 0.52 });
  const frillMat = createVinylMaterial(0xfcd34d, { roughness: 0.48 });
  const bellyMat = createVinylMaterial(0xfef3c7, { roughness: 0.56 });
  const hornMat = createVinylMaterial(0xfffbeb, { roughness: 0.42 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.4, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.56, bodyMat, 26, 20);
  torso.scale.set(0.96, 0.9, 1.24);
  torso.position.set(0, 0.32, -0.06);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.42, bellyMat, 18, 14);
  belly.scale.set(0.9, 0.64, 1.12);
  belly.position.set(0, 0.12, -0.02);
  bodyGroup.add(belly);

  // Cute triceratops head with iconic scalloped frill & 3 cream horns!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.5, 0.52);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.38, bodyMat, 24, 18);
  headSphere.scale.set(1.02, 0.94, 1.12);
  headSphere.position.set(0, 0.16, 0.08);
  headGroup.add(headSphere);

  // Scalloped yellow crest frill behind head
  const frill = createCylinderMesh(0.52, 0.52, 0.12, bodyMat, 24);
  frill.rotation.x = Math.PI / 2 - 0.3;
  frill.scale.set(1.12, 1.0, 0.94);
  frill.position.set(0, 0.32, -0.1);
  headGroup.add(frill);

  for (let i = 0; i < 7; i++) {
    const ang = -1.25 + (i / 6) * 2.5;
    const bump = createSphereMesh(0.085, frillMat, 10, 8);
    bump.position.set(Math.sin(ang) * 0.56, 0.32 + Math.cos(ang) * 0.46, -0.12);
    headGroup.add(bump);
  }

  // 2 brow horns + 1 cute nose horn
  for (const side of [-1, 1]) {
    const browHorn = createConeMesh(0.058, 0.3, hornMat, 12);
    browHorn.position.set(side * 0.2, 0.4, 0.28);
    browHorn.rotation.x = 1.05;
    browHorn.rotation.z = side * -0.18;
    headGroup.add(browHorn);
  }
  const noseHorn = createConeMesh(0.052, 0.2, hornMat, 12);
  noseHorn.position.set(0, 0.24, 0.48);
  noseHorn.rotation.x = 0.65;
  headGroup.add(noseHorn);

  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.068,
      scleraWidth: 0.088,
      scleraHeight: 0.105,
      withSclera: true,
    });
    eye.position.set(side * 0.24, 0.22, 0.32);
    eye.rotation.y = side * 0.32;
    headGroup.add(eye);
    eyes.push(eye);
  }

  // Four sturdy triceratops legs resting at y = 0
  const makeLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.4, z);
    const leg = createCylinderMesh(0.13, 0.14, 0.4, bodyMat, 14);
    leg.position.y = -0.2;
    pivot.add(leg);
    for (let i = -1; i <= 1; i++) {
      const nail = createSphereMesh(0.032, hornMat, 8, 8);
      nail.position.set(i * 0.052, -0.37, 0.13);
      pivot.add(nail);
    }
    root.add(pivot);
    return pivot;
  };
  const leftArm = makeLeg(-0.28, 0.24);
  const rightArm = makeLeg(0.28, 0.24);
  const leftLeg = makeLeg(-0.28, -0.38);
  const rightLeg = makeLeg(0.28, -0.38);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.3, -0.68);
  const tailCone = createConeMesh(0.19, 0.56, bodyMat, 14);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.z = -0.24;
  tailPivot.add(tailCone);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(0.96);
  enableShadows(root, true, true);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail: tailPivot,
    eyes,
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 3. BRACHIOSAURUS (quadruped)
 * Gentle pastel sky-teal/mint baby long-neck dino with graceful tall curved neck,
 * cute rounded crest head with sweet eyes, soft lime polka spots, four pillar legs, and tail.
 */
function buildBrachiosaurus(): CharacterRig {
  const root = new THREE.Group();

  const tealMat = createVinylMaterial(0x38d9a9, { roughness: 0.5 });
  const spotMat = createVinylMaterial(0xa7f3d0, { roughness: 0.54 });
  const bellyMat = createVinylMaterial(0xd1fae5, { roughness: 0.56 });
  const cheekMat = createVinylMaterial(0xffa8c5, { roughness: 0.55 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.42, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.5, tealMat, 26, 20);
  torso.scale.set(0.92, 0.94, 1.24);
  torso.position.set(0, 0.3, -0.06);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.36, bellyMat, 18, 14);
  belly.scale.set(0.88, 0.62, 1.08);
  belly.position.set(0, 0.1, -0.02);
  bodyGroup.add(belly);

  // Cute pastel back polka spots
  for (const [sx, sy, sz, r] of [
    [-0.24, 0.54, -0.18, 0.12],
    [0.22, 0.48, -0.26, 0.1],
    [0.0, 0.62, -0.34, 0.11],
  ]) {
    const spot = createSphereMesh(r, spotMat, 12, 10);
    spot.scale.set(1.0, 0.55, 1.0);
    spot.position.set(sx, sy, sz);
    bodyGroup.add(spot);
  }

  // Graceful tall curved neck rising forward
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.42, 0.34),
    new THREE.Vector3(0, 0.8, 0.44),
    new THREE.Vector3(0, 1.18, 0.38),
  ]);
  const neckMesh = new THREE.Mesh(
    new THREE.TubeGeometry(neckCurve, 20, 0.155, 14, false),
    tealMat,
  );
  bodyGroup.add(neckMesh);

  // Sweet rounded Brachiosaurus head with soft dome crest
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.2, 0.38);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.28, tealMat, 22, 18);
  headSphere.scale.set(0.95, 0.92, 1.2);
  headSphere.position.set(0, 0.08, 0.1);
  headGroup.add(headSphere);

  const crest = createSphereMesh(0.16, spotMat, 14, 12);
  crest.scale.set(0.75, 1.0, 1.1);
  crest.position.set(0, 0.25, 0.04);
  headGroup.add(crest);

  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.058,
      scleraWidth: 0.075,
      scleraHeight: 0.09,
      withSclera: true,
    });
    eye.position.set(side * 0.17, 0.12, 0.26);
    eye.rotation.y = side * 0.28;
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.052, cheekMat, 10, 8);
    cheek.scale.set(1.2, 0.72, 0.35);
    cheek.position.set(side * 0.21, 0.02, 0.25);
    headGroup.add(cheek);
  }

  // Four sturdy pillar legs resting at y = 0
  const makeLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.42, z);
    const leg = createCylinderMesh(0.125, 0.135, 0.42, tealMat, 14);
    leg.position.y = -0.21;
    pivot.add(leg);
    root.add(pivot);
    return pivot;
  };
  const leftArm = makeLeg(-0.24, 0.24);
  const rightArm = makeLeg(0.24, 0.24);
  const leftLeg = makeLeg(-0.24, -0.36);
  const rightLeg = makeLeg(0.24, -0.36);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.28, -0.62);
  const tailCone = createConeMesh(0.18, 0.66, tealMat, 14);
  tailCone.rotation.x = -Math.PI / 2 - 0.1;
  tailCone.position.z = -0.3;
  tailPivot.add(tailCone);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(0.95);
  enableShadows(root, true, true);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail: tailPivot,
    eyes,
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 4. STEGOSAURUS (quadruped)
 * Plump sunny pastel-purple baby stegosaurus with rows of rounded golden-yellow & peach
 * diamond dorsal plates along its curved back, friendly small head, four chunky legs, and
 * a cute wagging tail with 4 soft rounded pastel spikes!
 */
function buildStegosaurus(): CharacterRig {
  const root = new THREE.Group();

  const purpleMat = createVinylMaterial(0xa78bfa, { roughness: 0.52 });
  const bellyMat = createVinylMaterial(0xede9fe, { roughness: 0.56 });
  const plateGoldMat = createVinylMaterial(0xfcd34d, { roughness: 0.46 });
  const platePeachMat = createVinylMaterial(0xfda4af, { roughness: 0.48 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.38, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.55, purpleMat, 26, 20);
  torso.scale.set(0.94, 0.98, 1.26);
  torso.position.set(0, 0.34, -0.04);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.4, bellyMat, 18, 14);
  belly.scale.set(0.88, 0.62, 1.1);
  belly.position.set(0, 0.12, -0.02);
  bodyGroup.add(belly);

  // Iconic double row of rounded golden & peach dorsal plates along arched back!
  const plateSpecs: Array<[number, number, number, number]> = [
    [-0.1, 0.72, 0.32, 0.14],
    [0.1, 0.82, 0.14, 0.17],
    [-0.1, 0.88, -0.06, 0.19],
    [0.1, 0.84, -0.26, 0.17],
    [-0.1, 0.72, -0.44, 0.14],
  ];
  plateSpecs.forEach(([x, y, z, r], i) => {
    const plate = createConeMesh(r, r * 1.9, i % 2 === 0 ? plateGoldMat : platePeachMat, 4);
    plate.scale.set(0.38, 1.0, 1.05);
    plate.position.set(x, y, z);
    bodyGroup.add(plate);
  });

  // Cute gentle small head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.38, 0.58);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.3, purpleMat, 22, 18);
  headSphere.scale.set(0.95, 0.88, 1.18);
  headSphere.position.set(0, 0.08, 0.12);
  headGroup.add(headSphere);

  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.062,
      scleraWidth: 0.08,
      scleraHeight: 0.095,
      withSclera: true,
    });
    eye.position.set(side * 0.19, 0.14, 0.28);
    eye.rotation.y = side * 0.28;
    headGroup.add(eye);
    eyes.push(eye);
  }

  // Four chunky dino legs resting at y = 0
  const makeLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.38, z);
    const leg = createCylinderMesh(0.125, 0.135, 0.38, purpleMat, 14);
    leg.position.y = -0.19;
    pivot.add(leg);
    root.add(pivot);
    return pivot;
  };
  const leftArm = makeLeg(-0.26, 0.24);
  const rightArm = makeLeg(0.26, 0.24);
  const leftLeg = makeLeg(-0.26, -0.36);
  const rightLeg = makeLeg(0.26, -0.36);

  // Cute wagging tail with 4 soft pastel thagomizer spikes!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.3, -0.66);
  const tailCone = createConeMesh(0.19, 0.58, purpleMat, 14);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.z = -0.25;
  tailPivot.add(tailCone);

  for (const side of [-1, 1]) {
    for (const zOff of [-0.32, -0.44]) {
      const spike = createConeMesh(0.045, 0.16, plateGoldMat, 10);
      spike.position.set(side * 0.09, 0.06, zOff);
      spike.rotation.z = side * -0.85;
      tailPivot.add(spike);
    }
  }
  bodyGroup.add(tailPivot);

  root.scale.setScalar(0.98);
  enableShadows(root, true, true);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail: tailPivot,
    eyes,
    baseY: 0,
    bodyType: 'quadruped',
  };
}

export const DINOSAURUS_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'trex',
    name: 'T-Rex',
    category: 'dinosaurus',
    greetingId: 'Roar! Aku T-Rex yang ramah!',
    accentColor: '#22C55E',
    iconEmoji: '🦖',
    soundStyle: 'dino',
    build: buildTRex,
  },
  {
    id: 'triceratops',
    name: 'Triceratops',
    category: 'dinosaurus',
    greetingId: 'Halo! Aku Triceratops bertanduk tiga!',
    accentColor: '#F97316',
    iconEmoji: '🦕',
    soundStyle: 'dino',
    build: buildTriceratops,
  },
  {
    id: 'brachiosaurus',
    name: 'Brachiosaurus',
    category: 'dinosaurus',
    greetingId: 'Halo! Aku Brachiosaurus berleher panjang!',
    accentColor: '#14B8A6',
    iconEmoji: '🦕',
    soundStyle: 'dino',
    build: buildBrachiosaurus,
  },
  {
    id: 'stegosaurus',
    name: 'Stegosaurus',
    category: 'dinosaurus',
    greetingId: 'Halo! Aku Stegosaurus berpunggung duri!',
    accentColor: '#8B5CF6',
    iconEmoji: '🦖',
    soundStyle: 'dino',
    build: buildStegosaurus,
  },
];
