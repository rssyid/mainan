import * as THREE from 'three';
import type { CharacterDefinition, CharacterRig } from '../../types/character';
import {
  createCapsuleMesh,
  createConeMesh,
  createCuteEye,
  createCylinderMesh,
  createGlossyMaterial,
  createMetallicMaterial,
  createSphereMesh,
  createTorusMesh,
  createVinylMaterial,
  enableShadows,
} from '../materials';

/**
 * 1. PANDA (biped)
 * Plump white body and round white head, black round ears, tilted black eye patches
 * with shiny catchlight eyes inside, black shoulder band connecting chubby black arms,
 * black stubby legs, tiny round white tail, and a cute green bamboo stick held near one paw.
 */
function buildPanda(): CharacterRig {
  const root = new THREE.Group();

  const whiteMat = createVinylMaterial(0xfcfbf7, { roughness: 0.56 });
  const blackMat = createVinylMaterial(0x23242b, { roughness: 0.52 });
  const noseMat = createGlossyMaterial(0x16161c, 0.14);
  const cheekMat = createVinylMaterial(0xffb4c8, { roughness: 0.55 });
  const pawPadMat = createVinylMaterial(0xf8b4c4, { roughness: 0.56 });
  const bambooMat = createVinylMaterial(0x4ade80, { roughness: 0.48 });
  const bambooRingMat = createVinylMaterial(0xbbf7d0, { roughness: 0.52 });
  const bambooLeafMat = createVinylMaterial(0x22c55e, { roughness: 0.5 });

  // Plump torso pivoted near hips
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.34, 0);
  root.add(bodyGroup);

  // Chubby pear-round white panda belly
  const torso = createSphereMesh(0.58, whiteMat, 28, 22);
  torso.scale.set(1.06, 0.98, 0.96);
  torso.position.y = 0.5;
  bodyGroup.add(torso);

  // Iconic black shoulder band wrapping around upper torso
  const shoulderBand = createTorusMesh(0.45, 0.14, blackMat, 16, 32);
  shoulderBand.rotation.x = Math.PI / 2;
  shoulderBand.scale.set(1.12, 0.96, 1.0);
  shoulderBand.position.set(0, 0.82, 0);
  bodyGroup.add(shoulderBand);

  // Big round chubby white head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.02);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.6, whiteMat, 28, 24);
  headSphere.scale.set(1.08, 0.96, 0.96);
  headSphere.position.y = 0.46;
  headGroup.add(headSphere);

  // Round black ears perched on top sides of head
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.46, 0.92, -0.02);
    const earMesh = createSphereMesh(0.19, blackMat, 18, 14);
    earMesh.scale.set(1.0, 0.96, 0.58);
    earPivot.add(earMesh);
    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Iconic tilted oval black eye patches with bright shiny eyes inside
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const patch = createSphereMesh(0.18, blackMat, 18, 14);
    patch.scale.set(0.92, 1.18, 0.3);
    patch.rotation.z = side * 0.34;
    patch.position.set(side * 0.22, 0.49, 0.51);
    headGroup.add(patch);

    const eye = createCuteEye({
      radius: 0.072,
      scleraWidth: 0.085,
      scleraHeight: 0.1,
      withSclera: true,
    });
    eye.position.set(side * 0.2, 0.51, 0.57);
    headGroup.add(eye);
    eyes.push(eye);

    // Cute soft rosy cheeks below eye patches
    const cheek = createSphereMesh(0.085, cheekMat, 12, 10);
    cheek.scale.set(1.25, 0.72, 0.3);
    cheek.position.set(side * 0.34, 0.32, 0.48);
    headGroup.add(cheek);
  }

  // Glossy black button nose + happy W-shaped smile
  const nose = createSphereMesh(0.075, noseMat, 16, 12);
  nose.scale.set(1.28, 0.85, 0.75);
  nose.position.set(0, 0.38, 0.58);
  headGroup.add(nose);

  for (const side of [-1, 1]) {
    const mouthCurve = createTorusMesh(0.055, 0.014, blackMat, 8, 14, Math.PI * 0.82);
    mouthCurve.rotation.z = Math.PI * 1.09;
    mouthCurve.position.set(side * 0.052, 0.31, 0.55);
    headGroup.add(mouthCurve);
  }

  // Chubby black arms connected seamlessly to the black shoulder band
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.54, 0.82, 0.06);

    const arm = createCapsuleMesh(0.145, 0.28, blackMat, 8, 14);
    arm.position.set(side * 0.12, -0.18, 0.04);
    arm.rotation.z = side * 0.52;
    arm.rotation.x = -0.2;
    armPivot.add(arm);

    const paw = createSphereMesh(0.145, blackMat, 14, 12);
    paw.position.set(side * 0.22, -0.34, 0.1);
    armPivot.add(paw);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Cute green bamboo stick prop held right near Panda's right paw!
  const bambooGroup = new THREE.Group();
  bambooGroup.userData.partRole = 'bamboo';
  bambooGroup.position.set(0.24, -0.32, 0.14);
  bambooGroup.rotation.z = -0.35;
  bambooGroup.rotation.x = 0.18;

  for (let i = 0; i < 3; i++) {
    const seg = createCylinderMesh(0.042, 0.046, 0.24, bambooMat, 12);
    seg.position.y = -0.14 + i * 0.24;
    bambooGroup.add(seg);

    if (i < 2) {
      const nodeRing = createTorusMesh(0.046, 0.012, bambooRingMat, 8, 14);
      nodeRing.rotation.x = Math.PI / 2;
      nodeRing.position.y = -0.02 + i * 0.24;
      bambooGroup.add(nodeRing);
    }
  }
  // Two cute little bamboo leaves sprouting near the top
  for (const [lx, ly, rotZ] of [
    [0.11, 0.36, -0.75],
    [-0.1, 0.42, 0.85],
  ]) {
    const leaf = createCapsuleMesh(0.032, 0.14, bambooLeafMat, 6, 8);
    leaf.scale.set(0.85, 1.0, 0.35);
    leaf.position.set(lx, ly, 0);
    leaf.rotation.z = rotZ;
    bambooGroup.add(leaf);
  }
  rightArm.add(bambooGroup);

  // Stubby black legs resting solidly at y = 0
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.28, 0.38, 0.04);

    const leg = createCapsuleMesh(0.165, 0.18, blackMat, 8, 14);
    leg.position.y = -0.16;
    legPivot.add(leg);

    const foot = createSphereMesh(0.19, blackMat, 16, 12);
    foot.scale.set(1.0, 0.62, 1.28);
    foot.position.set(0, -0.26, 0.06);
    legPivot.add(foot);

    const pad = createSphereMesh(0.08, pawPadMat, 10, 8);
    pad.scale.set(1.0, 0.35, 1.1);
    pad.position.set(0, -0.28, 0.16);
    legPivot.add(pad);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Tiny round white tail in back
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.3, -0.52);
  const tailBall = createSphereMesh(0.13, whiteMat, 14, 12);
  tailBall.position.z = -0.06;
  tailPivot.add(tailBall);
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
    ears,
    eyes,
    extraParts: [bambooGroup],
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * 2. KUCING (quadruped)
 * Soft pastel peach/calico-orange chubby kitty with cream chest/paws, triangular pink-lined ears,
 * cute pink triangle nose, delicate whiskers, colorful collar with tiny golden bell,
 * and expressive upright curved tail that swishes smoothly.
 */
function buildKucing(): CharacterRig {
  const root = new THREE.Group();

  const peachMat = createVinylMaterial(0xffb87a, { roughness: 0.54 });
  const calicoMat = createVinylMaterial(0xe8833a, { roughness: 0.56 });
  const creamMat = createVinylMaterial(0xfff5e4, { roughness: 0.56 });
  const pinkMat = createVinylMaterial(0xff9ebb, { roughness: 0.5 });
  const collarMat = createVinylMaterial(0x38bdf8, { roughness: 0.44 });
  const goldMat = createMetallicMaterial(0xffd23f, 0.18, 0.86);
  const whiskerMat = createVinylMaterial(0x4a3832, { roughness: 0.45 });

  // Quadruped body pivoted above legs
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.46, 0);
  root.add(bodyGroup);

  // Plump horizontal kitty body
  const torso = createCapsuleMesh(0.36, 0.46, peachMat, 12, 20);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.06, 1.0, 0.94);
  torso.position.set(0, 0.18, -0.04);
  bodyGroup.add(torso);

  // Cream fluffy chest & belly
  const chest = createSphereMesh(0.3, creamMat, 18, 14);
  chest.scale.set(0.95, 0.92, 0.72);
  chest.position.set(0, 0.14, 0.28);
  bodyGroup.add(chest);

  // Adorable calico-orange patches on back & flank
  const patch1 = createSphereMesh(0.22, calicoMat, 16, 12);
  patch1.scale.set(1.05, 0.5, 1.15);
  patch1.position.set(-0.16, 0.42, -0.14);
  bodyGroup.add(patch1);

  const patch2 = createSphereMesh(0.16, calicoMat, 14, 12);
  patch2.scale.set(0.55, 0.9, 1.05);
  patch2.position.set(0.3, 0.24, -0.22);
  bodyGroup.add(patch2);

  // Colorful collar with shiny golden tiny bell
  const collar = createTorusMesh(0.26, 0.045, collarMat, 12, 28);
  collar.rotation.x = Math.PI / 2 + 0.35;
  collar.position.set(0, 0.34, 0.34);
  bodyGroup.add(collar);

  const bell = createSphereMesh(0.065, goldMat, 14, 12);
  bell.position.set(0, 0.24, 0.58);
  bodyGroup.add(bell);

  // Chubby round kitty head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.56, 0.42);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.45, peachMat, 26, 20);
  headSphere.scale.set(1.12, 0.94, 0.95);
  headSphere.position.y = 0.24;
  headGroup.add(headSphere);

  // Cute calico forehead patch
  const headPatch = createSphereMesh(0.22, calicoMat, 16, 12);
  headPatch.scale.set(1.0, 0.55, 0.95);
  headPatch.position.set(0.18, 0.55, 0.06);
  headGroup.add(headPatch);

  // Soft cream muzzle puffs
  for (const side of [-1, 1]) {
    const puff = createSphereMesh(0.115, creamMat, 14, 12);
    puff.scale.set(1.05, 0.85, 0.72);
    puff.position.set(side * 0.085, 0.14, 0.39);
    headGroup.add(puff);
  }

  // Triangular pink-lined kitty ears
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.3, 0.55, 0.02);
    earPivot.rotation.z = side * -0.28;

    const outer = createConeMesh(0.16, 0.32, side > 0 ? calicoMat : peachMat, 14);
    outer.scale.set(1.0, 1.0, 0.52);
    outer.position.y = 0.14;
    earPivot.add(outer);

    const tip = createSphereMesh(0.042, side > 0 ? calicoMat : peachMat, 10, 8);
    tip.position.y = 0.28;
    earPivot.add(tip);

    const inner = createConeMesh(0.095, 0.21, pinkMat, 12);
    inner.scale.set(1.0, 1.0, 0.35);
    inner.position.set(0, 0.12, 0.045);
    earPivot.add(inner);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Big shiny kitty eyes
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.075,
      scleraWidth: 0.095,
      scleraHeight: 0.115,
      withSclera: true,
    });
    eye.position.set(side * 0.18, 0.28, 0.38);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.068, pinkMat, 10, 8);
    cheek.scale.set(1.25, 0.7, 0.3);
    cheek.position.set(side * 0.28, 0.17, 0.34);
    headGroup.add(cheek);
  }

  // Cute pink inverted-triangle nose + sweet kitty 'w' smile
  const nose = createConeMesh(0.052, 0.055, pinkMat, 3);
  nose.rotation.x = Math.PI;
  nose.rotation.y = Math.PI;
  nose.position.set(0, 0.2, 0.45);
  headGroup.add(nose);

  for (const side of [-1, 1]) {
    const kittySmile = createTorusMesh(0.044, 0.011, whiskerMat, 8, 14, Math.PI * 0.82);
    kittySmile.rotation.z = Math.PI * 1.09;
    kittySmile.position.set(side * 0.042, 0.14, 0.435);
    headGroup.add(kittySmile);
  }

  // Delicate whiskers (3 on each cheek)
  for (const side of [-1, 1]) {
    [-0.18, 0.0, 0.18].forEach((ang, idx) => {
      const w = createCapsuleMesh(0.008, 0.2, whiskerMat, 4, 6);
      w.rotation.z = Math.PI / 2 + side * ang;
      w.rotation.y = side * -0.24;
      w.position.set(side * 0.34, 0.19 - idx * 0.045, 0.37);
      headGroup.add(w);
    });
  }

  // 4 cute quadruped legs with cream mittens resting at y = 0
  const makeKittyLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.46, z);

    const upper = createCapsuleMesh(0.11, 0.24, peachMat, 8, 12);
    upper.position.y = -0.18;
    pivot.add(upper);

    const paw = createSphereMesh(0.12, creamMat, 14, 12);
    paw.scale.set(1.0, 0.72, 1.25);
    paw.position.set(0, -0.37, 0.04);
    pivot.add(paw);

    root.add(pivot);
    return pivot;
  };

  // Quadruped mapping: leftArm/rightArm = front legs, leftLeg/rightLeg = hind legs
  const leftArm = makeKittyLeg(-0.22, 0.22);
  const rightArm = makeKittyLeg(0.22, 0.22);
  const leftLeg = makeKittyLeg(-0.23, -0.32);
  const rightLeg = makeKittyLeg(0.23, -0.32);

  // Expressive upright curved tail (smooth CatmullRomCurve3 TubeGeometry + cream tip)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.34, -0.44);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.16, -0.22),
    new THREE.Vector3(0, 0.48, -0.28),
    new THREE.Vector3(0, 0.74, -0.14),
    new THREE.Vector3(0, 0.82, 0.02),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 22, 0.068, 12, false),
    peachMat,
  );
  tailPivot.add(tailMesh);

  const tailTip = createSphereMesh(0.078, creamMat, 12, 10);
  tailTip.position.set(0, 0.82, 0.03);
  tailPivot.add(tailTip);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(1.06);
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
    ears,
    eyes,
    extraParts: [bell],
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 3. ANJING (quadruped)
 * Warm golden-brown puppy with lighter tan belly, soft floppy drooping ears that bounce on jump,
 * big glossy black nose, cute little pink tongue sticking out happily, red collar, and fast-wagging tail.
 */
function buildAnjing(): CharacterRig {
  const root = new THREE.Group();

  const furMat = createVinylMaterial(0xd89648, { roughness: 0.56 });
  const earMat = createVinylMaterial(0x9b5a22, { roughness: 0.58 });
  const bellyMat = createVinylMaterial(0xf8dfb8, { roughness: 0.58 });
  const noseMat = createGlossyMaterial(0x16161c, 0.12);
  const tongueMat = createGlossyMaterial(0xff7aa2, 0.28);
  const collarMat = createVinylMaterial(0xe11d48, { roughness: 0.42 });
  const goldMat = createMetallicMaterial(0xffd23f, 0.2, 0.85);
  const mouthMat = createVinylMaterial(0x3a241b, { roughness: 0.45 });

  // Body pivoted cleanly above legs
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.46, 0);
  root.add(bodyGroup);

  const torso = createCapsuleMesh(0.38, 0.5, furMat, 12, 20);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.04, 1.0, 0.96);
  torso.position.set(0, 0.2, -0.04);
  bodyGroup.add(torso);

  // Soft lighter tan belly & chest
  const belly = createSphereMesh(0.32, bellyMat, 18, 14);
  belly.scale.set(0.92, 0.72, 1.25);
  belly.position.set(0, 0.06, 0.04);
  bodyGroup.add(belly);

  // Red collar + golden round puppy tag
  const collar = createTorusMesh(0.28, 0.052, collarMat, 12, 28);
  collar.rotation.x = Math.PI / 2 + 0.35;
  collar.position.set(0, 0.38, 0.36);
  bodyGroup.add(collar);

  const tag = createCylinderMesh(0.06, 0.06, 0.022, goldMat, 16);
  tag.rotation.x = Math.PI / 2;
  tag.position.set(0, 0.27, 0.62);
  bodyGroup.add(tag);

  // Cheerful chubby puppy head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.6, 0.44);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.45, furMat, 26, 20);
  headSphere.scale.set(1.04, 0.96, 1.0);
  headSphere.position.y = 0.26;
  headGroup.add(headSphere);

  // Warm tan muzzle snout
  const snout = createSphereMesh(0.22, bellyMat, 18, 14);
  snout.scale.set(1.15, 0.78, 1.05);
  snout.position.set(0, 0.15, 0.37);
  headGroup.add(snout);

  // Big glossy black puppy nose
  const nose = createSphereMesh(0.1, noseMat, 18, 14);
  nose.scale.set(1.18, 0.88, 0.85);
  nose.position.set(0, 0.23, 0.56);
  headGroup.add(nose);

  // Happy mouth + cute little pink tongue sticking out!
  const smile = createTorusMesh(0.095, 0.016, mouthMat, 8, 18, Math.PI * 0.85);
  smile.rotation.z = Math.PI * 1.075;
  smile.position.set(0, 0.12, 0.52);
  headGroup.add(smile);

  const tongue = createCapsuleMesh(0.048, 0.08, tongueMat, 6, 10);
  tongue.scale.set(1.0, 1.0, 0.45);
  tongue.rotation.x = 0.38;
  tongue.position.set(0.02, 0.01, 0.55);
  tongue.userData.partRole = 'tongue';
  headGroup.add(tongue);

  // Bright expressive eyes + cute tan eyebrows
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.075,
      scleraWidth: 0.095,
      scleraHeight: 0.115,
      withSclera: true,
    });
    eye.position.set(side * 0.17, 0.33, 0.38);
    headGroup.add(eye);
    eyes.push(eye);

    const brow = createCapsuleMesh(0.032, 0.085, bellyMat, 6, 8);
    brow.rotation.z = Math.PI / 2 + side * -0.18;
    brow.position.set(side * 0.18, 0.48, 0.35);
    headGroup.add(brow);
  }

  // Soft floppy drooping puppy ears that bounce when jumping/dancing
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.39, 0.45, 0.04);
    earPivot.userData.earStyle = 'floppy';

    const earDrop = createCapsuleMesh(0.125, 0.3, earMat, 8, 14);
    earDrop.scale.set(0.58, 1.0, 0.92);
    earDrop.position.set(side * 0.06, -0.2, 0.02);
    earDrop.rotation.z = side * 0.24;
    earPivot.add(earDrop);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // 4 sturdy chubby puppy legs resting solidly at y = 0
  const makeDogLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.46, z);

    const leg = createCapsuleMesh(0.118, 0.24, furMat, 8, 14);
    leg.position.y = -0.18;
    pivot.add(leg);

    const paw = createSphereMesh(0.13, bellyMat, 14, 12);
    paw.scale.set(1.0, 0.68, 1.32);
    paw.position.set(0, -0.37, 0.05);
    pivot.add(paw);

    root.add(pivot);
    return pivot;
  };
  const leftArm = makeDogLeg(-0.24, 0.24);
  const rightArm = makeDogLeg(0.24, 0.24);
  const leftLeg = makeDogLeg(-0.24, -0.34);
  const rightLeg = makeDogLeg(0.24, -0.34);

  // Fast-wagging happy puppy tail with cream tip
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.36, -0.46);
  tailPivot.userData.tailStyle = 'fast';

  const tailSeg = createCapsuleMesh(0.075, 0.28, furMat, 8, 12);
  tailSeg.rotation.x = -0.65;
  tailSeg.position.set(0, 0.14, -0.12);
  tailPivot.add(tailSeg);

  const tailTip = createSphereMesh(0.088, bellyMat, 12, 10);
  tailTip.position.set(0, 0.28, -0.24);
  tailPivot.add(tailTip);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(1.04);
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
    ears,
    eyes,
    extraParts: [tongue, tag],
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 4. GAJAH (quadruped)
 * Soft baby-blue/periwinkle-gray chubby elephant, huge flat rounded flapping ears with pastel
 * pink insides, curved segmented 3D trunk pointing slightly upward in a happy curve (wiggles &
 * waves!), two tiny cute white tusks, four chunky pillar legs, and a little tufted tail.
 */
function buildGajah(): CharacterRig {
  const root = new THREE.Group();

  const skinMat = createVinylMaterial(0x9bb8eb, { roughness: 0.56 });
  const bellyMat = createVinylMaterial(0xc8daf7, { roughness: 0.58 });
  const earPinkMat = createVinylMaterial(0xffc2db, { roughness: 0.55 });
  const tuskMat = createVinylMaterial(0xfffdf5, { roughness: 0.42 });
  const nailMat = createVinylMaterial(0xeaf1fc, { roughness: 0.5 });
  const tuftMat = createVinylMaterial(0x6d8cc4, { roughness: 0.6 });
  const cheekMat = createVinylMaterial(0xffb6d0, { roughness: 0.55 });

  // Plump elephant torso pivoted cleanly above pillar legs
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.44, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.62, skinMat, 28, 22);
  torso.scale.set(0.98, 0.92, 1.18);
  torso.position.set(0, 0.36, -0.08);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.45, bellyMat, 18, 14);
  belly.scale.set(0.9, 0.65, 1.05);
  belly.position.set(0, 0.14, -0.02);
  bodyGroup.add(belly);

  // Big round adorable elephant head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0.46);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.52, skinMat, 28, 22);
  headSphere.scale.set(1.04, 1.0, 0.96);
  headSphere.position.y = 0.24;
  headGroup.add(headSphere);

  // Huge flat rounded flapping ears with pastel pink insides!
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.44, 0.32, -0.05);
    earPivot.rotation.y = side * -0.22;
    earPivot.userData.earStyle = 'flap';

    const outerEar = createSphereMesh(0.42, skinMat, 22, 16);
    outerEar.scale.set(1.08, 1.16, 0.18);
    outerEar.position.set(side * 0.34, -0.04, 0);
    earPivot.add(outerEar);

    const innerPink = createSphereMesh(0.3, earPinkMat, 18, 14);
    innerPink.scale.set(0.98, 1.04, 0.16);
    innerPink.position.set(side * 0.32, -0.05, 0.045);
    earPivot.add(innerPink);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Expressive shiny eyes & rosy cheeks
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.075,
      scleraWidth: 0.095,
      scleraHeight: 0.115,
      withSclera: true,
    });
    eye.position.set(side * 0.22, 0.32, 0.43);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.078, cheekMat, 12, 10);
    cheek.scale.set(1.2, 0.72, 0.3);
    cheek.position.set(side * 0.31, 0.16, 0.38);
    headGroup.add(cheek);
  }

  // Curved segmented 3D trunk pointing slightly upward in a happy curve!
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, 0.14, 0.44);
  trunkPivot.userData.partRole = 'trunk';

  const trunkSegments: Array<{ y: number; z: number; r: number; rotX: number }> = [
    { y: -0.02, z: 0.08, r: 0.145, rotX: 0.25 },
    { y: -0.07, z: 0.2, r: 0.125, rotX: 0.1 },
    { y: -0.08, z: 0.32, r: 0.108, rotX: -0.2 },
    { y: -0.03, z: 0.43, r: 0.094, rotX: -0.58 },
    { y: 0.07, z: 0.51, r: 0.082, rotX: -0.95 },
    { y: 0.19, z: 0.54, r: 0.074, rotX: -1.25 },
  ];
  trunkSegments.forEach((seg) => {
    const piece = createSphereMesh(seg.r, skinMat, 16, 12);
    piece.scale.set(1.0, 1.0, 1.15);
    piece.position.set(0, seg.y, seg.z);
    piece.rotation.x = seg.rotX;
    trunkPivot.add(piece);
  });
  // Cute flat trunk tip with tiny nostrils
  const trunkTip = createCylinderMesh(0.068, 0.076, 0.06, skinMat, 14);
  trunkTip.position.set(0, 0.25, 0.53);
  trunkTip.rotation.x = -0.3;
  trunkPivot.add(trunkTip);

  const nostrilMat = createVinylMaterial(0x5d76a6, { roughness: 0.6 });
  for (const side of [-1, 1]) {
    const nostril = createSphereMesh(0.018, nostrilMat, 8, 8);
    nostril.position.set(side * 0.026, 0.28, 0.525);
    trunkPivot.add(nostril);
  }
  headGroup.add(trunkPivot);

  // Two tiny cute white tusks flanking the trunk
  for (const side of [-1, 1]) {
    const tusk = createConeMesh(0.044, 0.19, tuskMat, 12);
    tusk.position.set(side * 0.17, 0.02, 0.47);
    tusk.rotation.x = 1.25;
    tusk.rotation.z = side * -0.26;
    headGroup.add(tusk);
  }

  // Four chunky elephant pillar legs resting cleanly at y = 0
  const makeElephantLeg = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.46, z);

    const pillar = createCylinderMesh(0.155, 0.17, 0.46, skinMat, 18);
    pillar.position.y = -0.23;
    pivot.add(pillar);

    // 3 cute cream toenails at front bottom of each pillar foot
    for (let i = -1; i <= 1; i++) {
      const nail = createSphereMesh(0.036, nailMat, 10, 8);
      nail.scale.set(1.0, 0.85, 0.65);
      nail.position.set(i * 0.062, -0.42, 0.155 - Math.abs(i) * 0.02);
      pivot.add(nail);
    }

    root.add(pivot);
    return pivot;
  };
  const leftArm = makeElephantLeg(-0.3, 0.24);
  const rightArm = makeElephantLeg(0.3, 0.24);
  const leftLeg = makeElephantLeg(-0.3, -0.4);
  const rightLeg = makeElephantLeg(0.3, -0.4);

  // Cute little tufted elephant tail in back
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.34, -0.74);
  const tailStem = createCapsuleMesh(0.032, 0.22, skinMat, 6, 10);
  tailStem.rotation.x = 0.45;
  tailStem.position.set(0, -0.1, -0.07);
  tailPivot.add(tailStem);
  const tailTuft = createSphereMesh(0.068, tuftMat, 12, 10);
  tailTuft.scale.set(0.85, 1.25, 0.85);
  tailTuft.position.set(0, -0.24, -0.14);
  tailPivot.add(tailTuft);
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
    ears,
    eyes,
    extraParts: [trunkPivot],
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 5. KELINCI (biped)
 * Fluffy snow-white/cream bunny with very tall upright pink-lined ears (one ear slightly bent
 * at the tip for extra cuteness), twitching pink button nose, rosy cheeks, chubby round body,
 * big cute bunny feet, and a super fluffy round cotton-ball tail in the back.
 */
function buildKelinci(): CharacterRig {
  const root = new THREE.Group();

  const furMat = createVinylMaterial(0xfffaf2, { roughness: 0.56 });
  const bellyMat = createVinylMaterial(0xfff0f5, { roughness: 0.58 });
  const pinkMat = createVinylMaterial(0xff9ebb, { roughness: 0.48 });
  const cheekMat = createVinylMaterial(0xffa8c5, { roughness: 0.54 });
  const mouthMat = createVinylMaterial(0x5c3c4c, { roughness: 0.45 });

  // Chubby body pivoted above bunny feet
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.26, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.5, furMat, 26, 20);
  torso.scale.set(1.02, 1.06, 0.95);
  torso.position.y = 0.48;
  bodyGroup.add(torso);

  // Soft pastel-pink tummy oval
  const belly = createSphereMesh(0.35, bellyMat, 20, 16);
  belly.scale.set(0.92, 1.02, 0.38);
  belly.position.set(0, 0.45, 0.36);
  bodyGroup.add(belly);

  // Round plump bunny head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0.02);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.49, furMat, 26, 22);
  headSphere.scale.set(1.08, 0.96, 0.96);
  headSphere.position.y = 0.4;
  headGroup.add(headSphere);

  // Very tall upright pink-lined ears (right ear has a cute bent tip!)
  const ears: THREE.Object3D[] = [];

  // Left tall straight bunny ear
  const leftEarPivot = new THREE.Group();
  leftEarPivot.position.set(-0.2, 0.78, -0.02);
  leftEarPivot.rotation.z = 0.12;
  leftEarPivot.userData.earStyle = 'tall';

  const leftOuter = createCapsuleMesh(0.115, 0.58, furMat, 8, 14);
  leftOuter.scale.set(1.0, 1.0, 0.52);
  leftOuter.position.y = 0.34;
  leftEarPivot.add(leftOuter);

  const leftInner = createCapsuleMesh(0.068, 0.44, pinkMat, 6, 12);
  leftInner.scale.set(1.0, 1.0, 0.32);
  leftInner.position.set(0, 0.32, 0.048);
  leftEarPivot.add(leftInner);
  headGroup.add(leftEarPivot);
  ears.push(leftEarPivot);

  // Right tall bunny ear with cute playfully bent upper tip!
  const rightEarPivot = new THREE.Group();
  rightEarPivot.position.set(0.2, 0.78, -0.02);
  rightEarPivot.rotation.z = -0.14;
  rightEarPivot.userData.earStyle = 'tall';

  const rightLower = createCapsuleMesh(0.112, 0.3, furMat, 8, 14);
  rightLower.scale.set(1.0, 1.0, 0.52);
  rightLower.position.y = 0.2;
  rightEarPivot.add(rightLower);

  const rightLowerInner = createCapsuleMesh(0.065, 0.24, pinkMat, 6, 10);
  rightLowerInner.scale.set(1.0, 1.0, 0.32);
  rightLowerInner.position.set(0, 0.2, 0.046);
  rightEarPivot.add(rightLowerInner);

  // Bent tip segment leaning cheerfully forward & outward
  const rightTipGroup = new THREE.Group();
  rightTipGroup.position.set(0.02, 0.38, 0.02);
  rightTipGroup.rotation.x = 0.78;
  rightTipGroup.rotation.z = -0.35;

  const rightUpper = createCapsuleMesh(0.105, 0.26, furMat, 8, 14);
  rightUpper.scale.set(1.0, 1.0, 0.52);
  rightUpper.position.y = 0.14;
  rightTipGroup.add(rightUpper);

  const rightUpperInner = createCapsuleMesh(0.06, 0.18, pinkMat, 6, 10);
  rightUpperInner.scale.set(1.0, 1.0, 0.32);
  rightUpperInner.position.set(0, 0.13, 0.042);
  rightTipGroup.add(rightUpperInner);

  rightEarPivot.add(rightTipGroup);
  headGroup.add(rightEarPivot);
  ears.push(rightEarPivot);

  // Shiny adorable bunny eyes & rosy cheeks
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.078,
      scleraWidth: 0.095,
      scleraHeight: 0.12,
      withSclera: true,
    });
    eye.position.set(side * 0.18, 0.44, 0.43);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.082, cheekMat, 12, 10);
    cheek.scale.set(1.28, 0.72, 0.3);
    cheek.position.set(side * 0.3, 0.3, 0.39);
    headGroup.add(cheek);
  }

  // Cute twitching pink button nose
  const nose = createSphereMesh(0.056, pinkMat, 14, 12);
  nose.scale.set(1.22, 0.86, 0.8);
  nose.position.set(0, 0.34, 0.48);
  nose.userData.partRole = 'nose';
  headGroup.add(nose);

  // Sweet little bunny Y-smile
  for (const side of [-1, 1]) {
    const arc = createTorusMesh(0.048, 0.012, mouthMat, 8, 12, Math.PI * 0.8);
    arc.rotation.z = Math.PI * 1.1;
    arc.position.set(side * 0.046, 0.27, 0.45);
    headGroup.add(arc);
  }

  // Chubby little bunny arms
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.44, 0.72, 0.08);

    const arm = createCapsuleMesh(0.11, 0.2, furMat, 8, 12);
    arm.position.set(side * 0.08, -0.14, 0.06);
    arm.rotation.z = side * 0.48;
    arm.rotation.x = -0.25;
    armPivot.add(arm);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Big adorable bunny feet resting solidly at y = 0
  const makeBunnyFoot = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.24, 0.28, 0.02);

    const legStub = createCapsuleMesh(0.125, 0.12, furMat, 8, 12);
    legStub.position.y = -0.08;
    legPivot.add(legStub);

    const bigFoot = createSphereMesh(0.175, furMat, 16, 12);
    bigFoot.scale.set(0.95, 0.62, 1.65);
    bigFoot.position.set(0, -0.17, 0.14);
    legPivot.add(bigFoot);

    const toePad = createSphereMesh(0.068, pinkMat, 10, 8);
    toePad.scale.set(1.0, 0.32, 1.1);
    toePad.position.set(0, -0.2, 0.34);
    legPivot.add(toePad);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeBunnyFoot(-1);
  const rightLeg = makeBunnyFoot(1);

  // Super fluffy multi-puff cotton-ball tail in the back!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.28, -0.46);
  const puffs: Array<[number, number, number, number]> = [
    [0, 0, -0.08, 0.18],
    [-0.1, 0.06, -0.06, 0.12],
    [0.1, 0.05, -0.07, 0.12],
    [0, 0.11, -0.05, 0.12],
    [0, -0.08, -0.08, 0.11],
  ];
  puffs.forEach(([x, y, z, r]) => {
    const puff = createSphereMesh(r, furMat, 12, 10);
    puff.position.set(x, y, z);
    tailPivot.add(puff);
  });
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
    ears,
    eyes,
    extraParts: [nose],
    baseY: 0,
    bodyType: 'biped',
  };
}

export const HEWAN_MAMALIA_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'panda',
    name: 'Panda',
    category: 'hewan',
    greetingId: 'Halo! Aku Panda yang suka bambu!',
    accentColor: '#22C55E',
    iconEmoji: '🐼',
    soundStyle: 'panda',
    build: buildPanda,
  },
  {
    id: 'kucing',
    name: 'Kucing',
    category: 'hewan',
    greetingId: 'Meong! Aku Kucing manis!',
    accentColor: '#FB923C',
    iconEmoji: '🐱',
    soundStyle: 'cat',
    build: buildKucing,
  },
  {
    id: 'anjing',
    name: 'Anjing',
    category: 'hewan',
    greetingId: 'Guk guk! Aku Anjing yang ceria!',
    accentColor: '#D97706',
    iconEmoji: '🐕',
    soundStyle: 'dog',
    build: buildAnjing,
  },
  {
    id: 'gajah',
    name: 'Gajah',
    category: 'hewan',
    greetingId: 'Halo! Aku Gajah berbelalai panjang!',
    accentColor: '#60A5FA',
    iconEmoji: '🐘',
    soundStyle: 'elephant',
    build: buildGajah,
  },
  {
    id: 'kelinci',
    name: 'Kelinci',
    category: 'hewan',
    greetingId: 'Halo! Aku Kelinci yang suka melompat!',
    accentColor: '#F472B6',
    iconEmoji: '🐰',
    soundStyle: 'rabbit',
    build: buildKelinci,
  },
];
