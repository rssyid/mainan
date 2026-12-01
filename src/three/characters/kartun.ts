import * as THREE from 'three';
import type { CharacterDefinition, CharacterRig } from '../../types/character';
import {
  createCapsuleMesh,
  createConeMesh,
  createCuteEye,
  createCylinderMesh,
  createGlossyMaterial,
  createMetallicMaterial,
  createRoundedBoxGeometry,
  createSphereMesh,
  createTorusMesh,
  createVinylMaterial,
  enableShadows,
} from '../materials';

interface HeelerPalette {
  bodyColor: number;
  patchColor: number;
  bellyColor: number;
  muzzleColor: number;
  lowerMuzzleColor?: number;
  pawColor: number;
  innerEarColor: number;
  browColor: number;
  noseColor: number;
  tailTipColor: number;
  scale: number;
  widthScale: number;
  heightScale: number;
  eyelashes?: boolean;
}

/**
 * Builds a cute chubby vinyl-toy Heeler family character (Bluey, Bingo, Dad Bandit, Mom Chilli)
 * with iconic rounded-rectangular body, signature color patches, upright pointy ears, expressive face,
 * and articulated arms, legs, head, ears, eyes, and tail.
 */
function buildHeelerCharacter(p: HeelerPalette): CharacterRig {
  const root = new THREE.Group();

  const bodyMat = createVinylMaterial(p.bodyColor, { roughness: 0.54 });
  const patchMat = createVinylMaterial(p.patchColor, { roughness: 0.56 });
  const bellyMat = createVinylMaterial(p.bellyColor, { roughness: 0.58 });
  const muzzleMat = createVinylMaterial(p.muzzleColor, { roughness: 0.52 });
  const lowerMuzzleMat = createVinylMaterial(p.lowerMuzzleColor ?? p.muzzleColor, {
    roughness: 0.55,
  });
  const pawMat = createVinylMaterial(p.pawColor, { roughness: 0.55 });
  const innerEarMat = createVinylMaterial(p.innerEarColor, { roughness: 0.58 });
  const browMat = createVinylMaterial(p.browColor, { roughness: 0.5 });
  const noseMat = createGlossyMaterial(p.noseColor, 0.16);
  const tailTipMat = createVinylMaterial(p.tailTipColor, { roughness: 0.55 });
  const mouthMat = createVinylMaterial(0x281e2c, { roughness: 0.45 });

  // Articulated torso + head unit pivoted near hips for natural breathing/dancing
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.52, 0);
  root.add(bodyGroup);

  // Iconic chubby rounded-rectangular Heeler torso + head block
  const torsoW = 0.92 * p.widthScale;
  const torsoH = 1.18 * p.heightScale;
  const torsoD = 0.68 * p.widthScale;
  const torsoGeo = createRoundedBoxGeometry(torsoW, torsoH, torsoD, 0.22, 0.14);
  const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
  torsoMesh.position.set(0, torsoH * 0.48, 0);
  bodyGroup.add(torsoMesh);

  // Belly oval patch on lower front
  const belly = createSphereMesh(0.32 * p.widthScale, bellyMat, 20, 16);
  belly.scale.set(0.95, 1.05 * p.heightScale, 0.32);
  belly.position.set(0, torsoH * 0.25, torsoD * 0.43);
  bodyGroup.add(belly);

  // Cute back spots (characteristic Heeler coat markings)
  const backSpot1 = createSphereMesh(0.24 * p.widthScale, patchMat, 16, 12);
  backSpot1.scale.set(1.15, 0.95, 0.25);
  backSpot1.position.set(-0.14 * p.widthScale, torsoH * 0.42, -torsoD * 0.46);
  bodyGroup.add(backSpot1);

  const backSpot2 = createSphereMesh(0.16 * p.widthScale, patchMat, 14, 12);
  backSpot2.scale.set(1.0, 0.9, 0.25);
  backSpot2.position.set(0.18 * p.widthScale, torsoH * 0.22, -torsoD * 0.46);
  bodyGroup.add(backSpot2);

  // Head facial feature group sits on upper torso so head can bob/tilt cleanly
  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoH * 0.72, 0);
  bodyGroup.add(headGroup);

  // Left & Right darker eye-mask patches on the upper face
  for (const side of [-1, 1]) {
    const maskPatch = createSphereMesh(0.24 * p.widthScale, patchMat, 18, 14);
    maskPatch.scale.set(0.92, 1.12, 0.34);
    maskPatch.position.set(side * 0.24 * p.widthScale, 0.08 * p.heightScale, torsoD * 0.44);
    headGroup.add(maskPatch);
  }

  // Expressive white oval eyes with glossy pupils and catchlights
  const eyes: THREE.Object3D[] = [];
  const leftEye = createCuteEye({
    radius: 0.085,
    scleraWidth: 0.115,
    scleraHeight: 0.155,
    withSclera: true,
    eyelashSide: p.eyelashes ? 'left' : null,
  });
  leftEye.position.set(-0.15 * p.widthScale, 0.08 * p.heightScale, torsoD * 0.52);
  headGroup.add(leftEye);
  eyes.push(leftEye);

  const rightEye = createCuteEye({
    radius: 0.085,
    scleraWidth: 0.115,
    scleraHeight: 0.155,
    withSclera: true,
    eyelashSide: p.eyelashes ? 'right' : null,
  });
  rightEye.position.set(0.15 * p.widthScale, 0.08 * p.heightScale, torsoD * 0.52);
  headGroup.add(rightEye);
  eyes.push(rightEye);

  // Iconic floating rounded eyebrows above eyes
  for (const side of [-1, 1]) {
    const brow = createCapsuleMesh(0.042, 0.11 * p.widthScale, browMat, 6, 10);
    brow.rotation.z = Math.PI / 2 + side * -0.14;
    brow.position.set(side * 0.17 * p.widthScale, 0.29 * p.heightScale, torsoD * 0.5);
    headGroup.add(brow);
  }

  // Soft chubby snout / muzzle
  const muzzleGroup = new THREE.Group();
  muzzleGroup.position.set(0, -0.11 * p.heightScale, torsoD * 0.48);
  headGroup.add(muzzleGroup);

  const upperMuzzle = createSphereMesh(0.24 * p.widthScale, muzzleMat, 20, 16);
  upperMuzzle.scale.set(1.22, 0.72, 0.92);
  upperMuzzle.position.set(0, 0.03, 0.08);
  muzzleGroup.add(upperMuzzle);

  const lowerMuzzle = createSphereMesh(0.2 * p.widthScale, lowerMuzzleMat, 18, 14);
  lowerMuzzle.scale.set(1.12, 0.56, 0.8);
  lowerMuzzle.position.set(0, -0.06, 0.05);
  muzzleGroup.add(lowerMuzzle);

  // Cute oval glossy nose at front of snout
  const nose = createSphereMesh(0.092 * p.widthScale, noseMat, 16, 12);
  nose.scale.set(1.2, 0.85, 0.82);
  nose.position.set(0, 0.075, 0.28);
  muzzleGroup.add(nose);

  // Cheerful curved smile arc
  const smile = createTorusMesh(0.095 * p.widthScale, 0.017, mouthMat, 8, 18, Math.PI * 0.85);
  smile.rotation.z = Math.PI * 1.075;
  smile.position.set(0, -0.02, 0.25);
  muzzleGroup.add(smile);

  // Upright pointy triangular-rounded Heeler ears (pivoted at base for ear wiggle)
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.28 * p.widthScale, torsoH * 0.26, -0.02);
    earPivot.rotation.z = side * -0.14;

    const outerEar = createConeMesh(0.18 * p.widthScale, 0.44 * p.heightScale, patchMat, 18);
    outerEar.scale.set(1.0, 1.0, 0.58);
    outerEar.position.y = 0.19 * p.heightScale;
    earPivot.add(outerEar);

    // Rounded ear tip sphere so cone feels soft and vinyl-safe
    const earTip = createSphereMesh(0.055 * p.widthScale, patchMat, 12, 10);
    earTip.position.y = 0.38 * p.heightScale;
    earPivot.add(earTip);

    const innerEar = createConeMesh(0.105 * p.widthScale, 0.29 * p.heightScale, innerEarMat, 14);
    innerEar.scale.set(1.0, 1.0, 0.38);
    innerEar.position.set(0, 0.16 * p.heightScale, 0.055 * p.widthScale);
    earPivot.add(innerEar);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Articulated Left & Right Arms (pivoted at shoulder)
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * (torsoW * 0.5 + 0.04), torsoH * 0.42, 0.04);

    const upperArm = createCapsuleMesh(0.115 * p.widthScale, 0.26 * p.heightScale, bodyMat, 8, 14);
    upperArm.position.set(side * 0.04, -0.15 * p.heightScale, 0);
    upperArm.rotation.z = side * 0.24;
    armPivot.add(upperArm);

    const paw = createSphereMesh(0.125 * p.widthScale, pawMat, 14, 12);
    paw.scale.set(1.0, 0.85, 1.05);
    paw.position.set(side * 0.09, -0.32 * p.heightScale, 0.03);
    armPivot.add(paw);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Left & Right Legs (feet rest cleanly at y = 0)
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.23 * p.widthScale, 0.54, 0.02);

    const legCol = createCapsuleMesh(0.135 * p.widthScale, 0.26, bodyMat, 8, 14);
    legCol.position.y = -0.22;
    legPivot.add(legCol);

    const foot = createSphereMesh(0.155 * p.widthScale, pawMat, 16, 12);
    foot.scale.set(1.0, 0.62, 1.38);
    foot.position.set(0, -0.44, 0.08);
    legPivot.add(foot);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Cute stubby wagging tail at lower back
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, torsoH * 0.16, -torsoD * 0.45);
  const tailBase = createCapsuleMesh(0.095 * p.widthScale, 0.24, bodyMat, 8, 12);
  tailBase.rotation.x = -0.75;
  tailBase.position.set(0, 0.08, -0.14);
  tailPivot.add(tailBase);

  const tailTip = createSphereMesh(0.105 * p.widthScale, tailTipMat, 12, 10);
  tailTip.position.set(0, 0.19, -0.25);
  tailPivot.add(tailTip);
  bodyGroup.add(tailPivot);

  root.scale.setScalar(p.scale);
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
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * Doraemon: Iconic round sky-blue robot cat with white face mask, 4D pocket belly,
 * bright glossy red nose, 3 whiskers per cheek, red collar + shiny gold bell,
 * white round hands, stubby white feet, and tiny red tail.
 */
function buildDoraemon(): CharacterRig {
  const root = new THREE.Group();

  const blueMat = createVinylMaterial(0x009be5, { roughness: 0.44 });
  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.48 });
  const redMat = createGlossyMaterial(0xe6292f, 0.18);
  const collarMat = createVinylMaterial(0xdc2626, { roughness: 0.42 });
  const goldMat = createMetallicMaterial(0xffd23f, 0.18, 0.88);
  const darkMat = createVinylMaterial(0x1f2430, { roughness: 0.35 });
  const pinkTongueMat = createVinylMaterial(0xf4728c, { roughness: 0.45 });

  // Body group pivoted near hips
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.32, 0);
  root.add(bodyGroup);

  // Chubby pear-round sky-blue torso
  const torso = createSphereMesh(0.58, blueMat, 28, 22);
  torso.scale.set(1.02, 0.98, 0.96);
  torso.position.y = 0.5;
  bodyGroup.add(torso);

  // Big round white belly patch
  const belly = createSphereMesh(0.45, whiteMat, 24, 18);
  belly.scale.set(1.0, 0.96, 0.42);
  belly.position.set(0, 0.47, 0.42);
  bodyGroup.add(belly);

  // 4D Magic Pocket outline on belly (semicircle rim + top lip)
  const pocketRim = createTorusMesh(0.24, 0.014, darkMat, 8, 24, Math.PI);
  pocketRim.rotation.z = Math.PI;
  pocketRim.position.set(0, 0.43, 0.61);
  bodyGroup.add(pocketRim);

  const pocketTop = createCapsuleMesh(0.013, 0.46, darkMat, 4, 8);
  pocketTop.rotation.z = Math.PI / 2;
  pocketTop.position.set(0, 0.43, 0.61);
  bodyGroup.add(pocketTop);

  const pocketFill = createCylinderMesh(0.23, 0.23, 0.025, whiteMat, 20);
  pocketFill.rotation.x = Math.PI / 2;
  pocketFill.scale.set(1, 1, 0.55);
  pocketFill.position.set(0, 0.36, 0.595);
  bodyGroup.add(pocketFill);

  // Red collar torus + shiny golden bell
  const collar = createTorusMesh(0.42, 0.068, collarMat, 14, 32);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.95, 0.02);
  bodyGroup.add(collar);

  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 0.9, 0.48);
  const bellSphere = createSphereMesh(0.115, goldMat, 20, 16);
  bellGroup.add(bellSphere);
  const bellRing = createTorusMesh(0.112, 0.016, goldMat, 8, 20);
  bellRing.rotation.x = Math.PI / 2;
  bellGroup.add(bellRing);
  const bellDot = createSphereMesh(0.026, darkMat, 10, 8);
  bellDot.position.set(0, -0.04, 0.1);
  bellGroup.add(bellDot);
  bodyGroup.add(bellGroup);

  // Big round head pivoted cleanly above collar
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.66, blueMat, 30, 24);
  headSphere.scale.set(1.04, 0.97, 0.98);
  headSphere.position.y = 0.52;
  headGroup.add(headSphere);

  // Big white face mask
  const faceMask = createSphereMesh(0.56, whiteMat, 26, 20);
  faceMask.scale.set(1.04, 0.9, 0.54);
  faceMask.position.set(0, 0.44, 0.37);
  headGroup.add(faceMask);

  // Large oval Doraemon eyes positioned side-by-side above the red nose
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.095,
      scleraWidth: 0.135,
      scleraHeight: 0.175,
      withSclera: true,
    });
    eye.position.set(side * 0.135, 0.72, 0.61);
    headGroup.add(eye);
    eyes.push(eye);
  }

  // Bright glossy red round nose
  const nose = createSphereMesh(0.105, redMat, 20, 16);
  nose.position.set(0, 0.55, 0.69);
  headGroup.add(nose);

  // Nose catchlight
  const noseShine = createSphereMesh(0.028, new THREE.MeshBasicMaterial({ color: 0xffffff }), 10, 8);
  noseShine.position.set(0.032, 0.585, 0.78);
  headGroup.add(noseShine);

  // Vertical mouth line + big cheerful red-lined smile
  const mouthStem = createCapsuleMesh(0.013, 0.2, darkMat, 4, 8);
  mouthStem.position.set(0, 0.37, 0.67);
  headGroup.add(mouthStem);

  const smileArc = createTorusMesh(0.24, 0.016, darkMat, 8, 24, Math.PI * 0.85);
  smileArc.rotation.z = Math.PI * 1.075;
  smileArc.position.set(0, 0.42, 0.65);
  headGroup.add(smileArc);

  // Cute rosy smiling inner mouth
  const happyMouth = createSphereMesh(0.13, pinkTongueMat, 14, 10);
  happyMouth.scale.set(1.25, 0.68, 0.3);
  happyMouth.position.set(0, 0.24, 0.64);
  headGroup.add(happyMouth);

  // 3 signature whiskers on each cheek
  for (const side of [-1, 1]) {
    const angles = [0.22, 0.0, -0.22];
    const yOffsets = [0.51, 0.43, 0.35];
    angles.forEach((ang, idx) => {
      const whisker = createCapsuleMesh(0.011, 0.23, darkMat, 4, 8);
      whisker.rotation.z = Math.PI / 2 + side * ang;
      whisker.rotation.y = side * -0.28;
      whisker.position.set(side * 0.35, yOffsets[idx], 0.59);
      headGroup.add(whisker);
    });
  }

  // Chubby arms with round white ball hands
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.52, 0.78, 0.05);

    const armTube = createCapsuleMesh(0.11, 0.25, blueMat, 8, 14);
    armTube.position.set(side * 0.14, -0.14, 0.02);
    armTube.rotation.z = side * 0.68;
    armPivot.add(armTube);

    const hand = createSphereMesh(0.145, whiteMat, 16, 14);
    hand.position.set(side * 0.28, -0.26, 0.05);
    armPivot.add(hand);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Stubby white oval feet resting cleanly at y = 0
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.25, 0.34, 0.02);

    const legStub = createCylinderMesh(0.16, 0.15, 0.18, blueMat, 16);
    legStub.position.y = -0.11;
    legPivot.add(legStub);

    const foot = createSphereMesh(0.21, whiteMat, 18, 14);
    foot.scale.set(1.05, 0.58, 1.32);
    foot.position.set(0, -0.22, 0.06);
    legPivot.add(foot);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Tiny red ball tail at back
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.34, -0.54);
  const tailStem = createCylinderMesh(0.02, 0.02, 0.12, darkMat, 8);
  tailStem.rotation.x = Math.PI / 2;
  tailStem.position.z = -0.05;
  tailPivot.add(tailStem);
  const tailBall = createSphereMesh(0.088, redMat, 14, 12);
  tailBall.position.z = -0.13;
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
    eyes,
    extraParts: [bellGroup],
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * Cute companion Snowy (Milou) sitting faithfully right next to Tintin's feet.
 */
function buildSnowyCompanion(): THREE.Group {
  const snowy = new THREE.Group();
  const whiteMat = createVinylMaterial(0xfbfbfd, { roughness: 0.58 });
  const noseMat = createGlossyMaterial(0x181820, 0.14);

  // Plump sitting body
  const body = createCapsuleMesh(0.15, 0.18, whiteMat, 8, 14);
  body.rotation.x = 0.35;
  body.position.set(0, 0.21, -0.02);
  snowy.add(body);

  // Cute front paws sitting cleanly on ground
  for (const side of [-1, 1]) {
    const paw = createCapsuleMesh(0.048, 0.14, whiteMat, 6, 10);
    paw.position.set(side * 0.08, 0.11, 0.11);
    snowy.add(paw);
  }
  // Back haunches
  for (const side of [-1, 1]) {
    const haunch = createSphereMesh(0.085, whiteMat, 12, 10);
    haunch.position.set(side * 0.11, 0.1, -0.06);
    snowy.add(haunch);
  }

  // Head + signature wire-haired fox terrier fluffy rectangular snout
  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.09);
  snowy.add(head);

  const cranium = createSphereMesh(0.145, whiteMat, 16, 14);
  head.add(cranium);

  // Fluffy beard/snout box-capsule
  const snout = createCapsuleMesh(0.082, 0.11, whiteMat, 8, 12);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.02, 0.13);
  head.add(snout);

  // Glossy black button nose
  const nose = createSphereMesh(0.036, noseMat, 12, 10);
  nose.position.set(0, 0.015, 0.22);
  head.add(nose);

  // Cute dot eyes
  for (const side of [-1, 1]) {
    const eye = createCuteEye({ radius: 0.024, withSclera: false });
    eye.position.set(side * 0.068, 0.045, 0.115);
    head.add(eye);
  }

  // Cute terrier ears angled slightly forward
  for (const side of [-1, 1]) {
    const ear = createConeMesh(0.055, 0.12, whiteMat, 10);
    ear.position.set(side * 0.11, 0.11, 0.01);
    ear.rotation.z = side * -0.42;
    ear.rotation.x = 0.28;
    head.add(ear);
  }

  // Fluffy upright terrier tail
  const tail = createCapsuleMesh(0.04, 0.11, whiteMat, 6, 10);
  tail.position.set(0, 0.27, -0.2);
  tail.rotation.x = -0.55;
  snowy.add(tail);

  return snowy;
}

/**
 * Tintin + Snowy: Chibi vinyl Tintin with iconic upright blonde quiff hair tuft,
 * sky-blue sweater over white shirt collar, brown knickerbocker pants, white socks,
 * brown shoes, and adorable little white Snowy sitting at his side.
 */
function buildTintin(): CharacterRig {
  const root = new THREE.Group();

  const skinMat = createVinylMaterial(0xfcd5b5, { roughness: 0.5 });
  const hairMat = createVinylMaterial(0xf0b849, { roughness: 0.48 });
  const sweaterMat = createVinylMaterial(0x4ba3e3, { roughness: 0.56 });
  const collarMat = createVinylMaterial(0xffffff, { roughness: 0.5 });
  const pantsMat = createVinylMaterial(0x8c5830, { roughness: 0.6 });
  const socksMat = createVinylMaterial(0xf8fafc, { roughness: 0.56 });
  const shoeMat = createVinylMaterial(0x5a351c, { roughness: 0.42 });
  const cheekMat = createVinylMaterial(0xfca5a5, { roughness: 0.58 });
  const mouthMat = createVinylMaterial(0x523128, { roughness: 0.45 });

  // Offset Tintin slightly left so Tintin + Snowy feel balanced together in center
  const tintinGroup = new THREE.Group();
  tintinGroup.position.set(-0.22, 0, 0);
  root.add(tintinGroup);

  // Body pivoted at waist
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.66, 0);
  tintinGroup.add(bodyGroup);

  // Chubby light-blue sweater torso
  const torso = createCapsuleMesh(0.36, 0.34, sweaterMat, 10, 20);
  torso.scale.set(1.06, 1.0, 0.88);
  torso.position.y = 0.35;
  bodyGroup.add(torso);

  // White shirt collar peeking crisply above the blue sweater neckline
  const shirtCollar = createTorusMesh(0.21, 0.055, collarMat, 12, 24);
  shirtCollar.rotation.x = Math.PI / 2;
  shirtCollar.position.set(0, 0.66, 0.02);
  bodyGroup.add(shirtCollar);

  // Two tiny white collar flaps in front
  for (const side of [-1, 1]) {
    const flap = createConeMesh(0.075, 0.11, collarMat, 4);
    flap.rotation.x = Math.PI;
    flap.rotation.z = side * 0.35;
    flap.position.set(side * 0.09, 0.61, 0.21);
    bodyGroup.add(flap);
  }

  // Chibi rounded head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.45, skinMat, 26, 22);
  headSphere.scale.set(1.0, 1.03, 0.96);
  headSphere.position.y = 0.42;
  headGroup.add(headSphere);

  // Cute round ears on sides of head
  for (const side of [-1, 1]) {
    const ear = createSphereMesh(0.09, skinMat, 12, 10);
    ear.scale.set(0.65, 1.0, 0.85);
    ear.position.set(side * 0.43, 0.4, -0.02);
    headGroup.add(ear);
  }

  // Blonde hair cap wrapping top and back of head
  const hairCap = createSphereMesh(0.47, hairMat, 24, 18);
  hairCap.scale.set(1.02, 0.88, 1.0);
  hairCap.position.set(0, 0.54, -0.06);
  headGroup.add(hairCap);

  // Iconic upright curled blonde quiff tuft right in front!
  const quiffGroup = new THREE.Group();
  quiffGroup.position.set(0.02, 0.82, 0.25);
  const quiffBase = createConeMesh(0.15, 0.36, hairMat, 14);
  quiffBase.scale.set(0.85, 1.0, 1.25);
  quiffBase.rotation.x = 0.32;
  quiffBase.rotation.z = -0.18;
  quiffBase.position.y = 0.12;
  quiffGroup.add(quiffBase);

  const quiffCurl = createSphereMesh(0.115, hairMat, 14, 12);
  quiffCurl.scale.set(0.95, 1.15, 1.25);
  quiffCurl.position.set(0.03, 0.21, 0.08);
  quiffGroup.add(quiffCurl);

  const quiffTip = createConeMesh(0.075, 0.19, hairMat, 12);
  quiffTip.position.set(0.05, 0.31, 0.14);
  quiffTip.rotation.x = 0.72;
  quiffTip.rotation.z = -0.25;
  quiffGroup.add(quiffTip);
  headGroup.add(quiffGroup);

  // Classic expressive Tintin eyes (glossy beads with catchlights)
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({ radius: 0.056, withSclera: false });
    eye.position.set(side * 0.145, 0.44, 0.415);
    headGroup.add(eye);
    eyes.push(eye);

    // Friendly blonde eyebrows
    const brow = createCapsuleMesh(0.016, 0.085, hairMat, 4, 8);
    brow.rotation.z = Math.PI / 2 + side * -0.15;
    brow.position.set(side * 0.15, 0.56, 0.4);
    headGroup.add(brow);

    // Soft rosy vinyl cheeks
    const cheek = createSphereMesh(0.058, cheekMat, 10, 8);
    cheek.scale.set(1.2, 0.75, 0.35);
    cheek.position.set(side * 0.23, 0.34, 0.38);
    headGroup.add(cheek);
  }

  // Cute little button nose + warm smile
  const nose = createSphereMesh(0.048, skinMat, 12, 10);
  nose.position.set(0, 0.38, 0.45);
  headGroup.add(nose);

  const smile = createTorusMesh(0.082, 0.014, mouthMat, 8, 16, Math.PI * 0.8);
  smile.rotation.z = Math.PI * 1.1;
  smile.position.set(0, 0.31, 0.415);
  headGroup.add(smile);

  // Articulated sweater arms + chubby skin hands
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.38, 0.56, 0.02);

    const sleeve = createCapsuleMesh(0.098, 0.26, sweaterMat, 8, 12);
    sleeve.position.set(side * 0.06, -0.15, 0);
    sleeve.rotation.z = side * 0.26;
    armPivot.add(sleeve);

    const hand = createSphereMesh(0.092, skinMat, 14, 12);
    hand.position.set(side * 0.12, -0.32, 0.02);
    armPivot.add(hand);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Hip pelvis + brown knickerbocker pants + white socks + brown shoes (rest cleanly at y = 0)
  const hips = createSphereMesh(0.34, pantsMat, 18, 14);
  hips.scale.set(1.06, 0.72, 0.9);
  hips.position.y = 0.66;
  tintinGroup.add(hips);

  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.17, 0.64, 0);

    // Puffy knickerbocker trouser leg
    const knicker = createSphereMesh(0.165, pantsMat, 14, 12);
    knicker.scale.set(1.0, 1.38, 1.0);
    knicker.position.y = -0.18;
    legPivot.add(knicker);

    // Trouser cuff band
    const cuff = createTorusMesh(0.11, 0.028, pantsMat, 8, 16);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.36;
    legPivot.add(cuff);

    // Crisp white socks
    const sock = createCylinderMesh(0.088, 0.082, 0.22, socksMat, 14);
    sock.position.y = -0.47;
    legPivot.add(sock);

    // Chunky brown vinyl shoe resting at y = 0
    const shoe = createSphereMesh(0.135, shoeMat, 16, 12);
    shoe.scale.set(0.95, 0.62, 1.45);
    shoe.position.set(0, -0.56, 0.06);
    legPivot.add(shoe);

    tintinGroup.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Snowy sitting cheerfully right next to Tintin's right foot!
  const snowy = buildSnowyCompanion();
  snowy.position.set(0.66, 0, 0.22);
  snowy.rotation.y = -0.35;
  root.add(snowy);

  enableShadows(root, true, true);

  return {
    root,
    body: bodyGroup,
    head: headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyes,
    extraParts: [snowy],
    baseY: 0,
    bodyType: 'biped',
  };
}

export const KARTUN_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'bluey',
    name: 'Bluey',
    category: 'kartun',
    greetingId: 'Halo! Aku Bluey! Ayo kita main!',
    accentColor: '#4A90E2',
    iconEmoji: '🐶',
    soundStyle: 'playful',
    build: () =>
      buildHeelerCharacter({
        bodyColor: 0x5aa3eb,
        patchColor: 0x2b4b8c,
        bellyColor: 0xa5d5ff,
        muzzleColor: 0xf5c894,
        pawColor: 0xf5c894,
        innerEarColor: 0xf7caa0,
        browColor: 0xf5c894,
        noseColor: 0x1b2136,
        tailTipColor: 0x2b4b8c,
        scale: 1.0,
        widthScale: 1.0,
        heightScale: 1.0,
      }),
  },
  {
    id: 'bingo',
    name: 'Bingo',
    category: 'kartun',
    greetingId: 'Hai! Aku Bingo, adiknya Bluey!',
    accentColor: '#F59E0B',
    iconEmoji: '🧡',
    soundStyle: 'sweet',
    build: () =>
      buildHeelerCharacter({
        bodyColor: 0xf39241,
        patchColor: 0xc95a24,
        bellyColor: 0xfce0b6,
        muzzleColor: 0xfde7c6,
        pawColor: 0xfde7c6,
        innerEarColor: 0xfce0b6,
        browColor: 0xfde7c6,
        noseColor: 0x3b231d,
        tailTipColor: 0xfde7c6,
        scale: 0.88,
        widthScale: 1.02,
        heightScale: 0.96,
      }),
  },
  {
    id: 'dad',
    name: 'Ayah Bandit',
    category: 'kartun',
    greetingId: 'Halo! Aku Ayah Bandit! Siap bermain?',
    accentColor: '#2563EB',
    iconEmoji: '🧔',
    soundStyle: 'warm',
    build: () =>
      buildHeelerCharacter({
        bodyColor: 0x5b89c9,
        patchColor: 0x223868,
        bellyColor: 0x9ec0ea,
        muzzleColor: 0xefc390,
        lowerMuzzleColor: 0xcfd7e6,
        pawColor: 0xefc390,
        innerEarColor: 0xefc390,
        browColor: 0xefc390,
        noseColor: 0x121622,
        tailTipColor: 0x223868,
        scale: 1.12,
        widthScale: 1.14,
        heightScale: 1.08,
      }),
  },
  {
    id: 'mom',
    name: 'Ibu Chilli',
    category: 'kartun',
    greetingId: 'Halo sayang! Aku Ibu Chilli!',
    accentColor: '#EA580C',
    iconEmoji: '🧡',
    soundStyle: 'warm',
    build: () =>
      buildHeelerCharacter({
        bodyColor: 0xe3763e,
        patchColor: 0xb7461d,
        bellyColor: 0xf9cea2,
        muzzleColor: 0xfce2be,
        pawColor: 0xfce2be,
        innerEarColor: 0xf9cea2,
        browColor: 0xfce2be,
        noseColor: 0x321d1a,
        tailTipColor: 0xfce2be,
        scale: 1.06,
        widthScale: 0.96,
        heightScale: 1.07,
        eyelashes: true,
      }),
  },
  {
    id: 'doraemon',
    name: 'Doraemon',
    category: 'kartun',
    greetingId: 'Halo! Aku Doraemon! Mau lihat kantong ajaibku?',
    accentColor: '#0284C7',
    iconEmoji: '🔔',
    soundStyle: 'robot',
    build: buildDoraemon,
  },
  {
    id: 'tintin',
    name: 'Tintin & Snowy',
    category: 'kartun',
    greetingId: 'Halo! Aku Tintin dan ini anjingku Snowy!',
    accentColor: '#0EA5E9',
    iconEmoji: '🕵️',
    soundStyle: 'adventure',
    build: buildTintin,
  },
];
