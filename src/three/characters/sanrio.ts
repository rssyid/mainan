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
 * 1. HELLO KITTY (biped)
 * Iconic snowy-white chubby kitty with wide oval head, pointy ears, signature bright red bow
 * on her left ear, golden-yellow oval button nose, shiny black bead eyes, 3 whiskers per cheek,
 * cute red overalls dress over a soft yellow shirt, and stubby white paws & feet.
 */
function buildHelloKitty(): CharacterRig {
  const root = new THREE.Group();

  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.48 });
  const redMat = createVinylMaterial(0xef233c, { roughness: 0.44 });
  const yellowMat = createVinylMaterial(0xffd166, { roughness: 0.48 });
  const blueDressMat = createVinylMaterial(0x3b82f6, { roughness: 0.52 });
  const whiskerMat = createVinylMaterial(0x1f2430, { roughness: 0.4 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.28, 0);
  root.add(bodyGroup);

  // Cute dress/overalls torso
  const shirt = createSphereMesh(0.42, yellowMat, 22, 18);
  shirt.scale.set(1.02, 1.0, 0.9);
  shirt.position.y = 0.5;
  bodyGroup.add(shirt);

  const dress = createCylinderMesh(0.36, 0.48, 0.46, blueDressMat, 24);
  dress.position.y = 0.3;
  bodyGroup.add(dress);

  // Cute overalls buttons
  for (const side of [-1, 1]) {
    const btn = createSphereMesh(0.048, yellowMat, 12, 10);
    btn.position.set(side * 0.14, 0.48, 0.36);
    bodyGroup.add(btn);
  }

  // Iconic wide oval white Hello Kitty head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.84, 0);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.56, whiteMat, 28, 22);
  headSphere.scale.set(1.18, 0.92, 0.92);
  headSphere.position.y = 0.42;
  headGroup.add(headSphere);

  // Pointy white kitty ears
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.42, 0.78, 0);
    earPivot.rotation.z = side * -0.34;

    const ear = createConeMesh(0.18, 0.34, whiteMat, 16);
    ear.scale.set(1.0, 1.0, 0.65);
    ear.position.y = 0.14;
    earPivot.add(ear);

    const earTip = createSphereMesh(0.055, whiteMat, 10, 8);
    earTip.position.y = 0.28;
    earPivot.add(earTip);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Iconic bright red ribbon bow on her ear!
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0.38, 0.74, 0.24);
  bowGroup.rotation.z = -0.32;
  const bowCenter = createSphereMesh(0.09, redMat, 14, 12);
  bowGroup.add(bowCenter);
  for (const side of [-1, 1]) {
    const loop = createSphereMesh(0.145, redMat, 14, 12);
    loop.scale.set(1.1, 0.88, 0.65);
    loop.position.set(side * 0.15, 0, 0);
    bowGroup.add(loop);
  }
  headGroup.add(bowGroup);

  // Iconic glossy black bead eyes & golden-yellow oval nose
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({ radius: 0.058, withSclera: false });
    eye.position.set(side * 0.24, 0.42, 0.48);
    headGroup.add(eye);
    eyes.push(eye);
  }

  const nose = createSphereMesh(0.055, yellowMat, 14, 12);
  nose.scale.set(1.35, 0.88, 0.65);
  nose.position.set(0, 0.34, 0.52);
  headGroup.add(nose);

  // 3 iconic black whiskers per side
  for (const side of [-1, 1]) {
    [0.18, 0.0, -0.18].forEach((ang, idx) => {
      const w = createCapsuleMesh(0.011, 0.2, whiskerMat, 4, 8);
      w.rotation.z = Math.PI / 2 + side * ang;
      w.rotation.y = side * -0.22;
      w.position.set(side * 0.56, 0.44 - idx * 0.08, 0.36);
      headGroup.add(w);
    });
  }

  // Chubby white arms with yellow sleeves
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.42, 0.64, 0.04);

    const sleeve = createSphereMesh(0.14, yellowMat, 14, 12);
    sleeve.position.set(side * 0.06, -0.08, 0);
    armPivot.add(sleeve);

    const hand = createSphereMesh(0.125, whiteMat, 14, 12);
    hand.position.set(side * 0.15, -0.22, 0.03);
    armPivot.add(hand);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Stubby white kitty feet resting cleanly at y = 0
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.2, 0.28, 0.02);

    const leg = createCylinderMesh(0.13, 0.12, 0.18, whiteMat, 14);
    leg.position.y = -0.11;
    legPivot.add(leg);

    const foot = createSphereMesh(0.15, whiteMat, 14, 12);
    foot.scale.set(1.0, 0.62, 1.3);
    foot.position.set(0, -0.19, 0.05);
    legPivot.add(foot);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Tiny round white tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.22, -0.44);
  const tailBall = createSphereMesh(0.1, whiteMat, 12, 10);
  tailBall.position.z = -0.05;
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
    extraParts: [bowGroup],
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * 2. MY MELODY (biped)
 * Adorable bunny wearing her iconic pastel-pink hooded bonnet with tall rabbit ears
 * (right ear playfully folded down!), white flower accent on her hood, snowy-white face,
 * shiny bead eyes, tiny yellow oval nose, and sweet pastel pink dress.
 */
function buildMyMelody(): CharacterRig {
  const root = new THREE.Group();

  const hoodPinkMat = createVinylMaterial(0xff8fab, { roughness: 0.5 });
  const dressPinkMat = createVinylMaterial(0xffb3c6, { roughness: 0.54 });
  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.48 });
  const yellowMat = createVinylMaterial(0xffd166, { roughness: 0.46 });
  const cheekMat = createVinylMaterial(0xff9ebb, { roughness: 0.54 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.28, 0);
  root.add(bodyGroup);

  // Cute pastel-pink dress body with crisp white collar
  const dress = createCylinderMesh(0.32, 0.48, 0.56, dressPinkMat, 24);
  dress.position.y = 0.36;
  bodyGroup.add(dress);

  const collar = createTorusMesh(0.28, 0.055, whiteMat, 12, 24);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.66;
  bodyGroup.add(collar);

  // Rounded pink hooded head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0);
  bodyGroup.add(headGroup);

  const hoodSphere = createSphereMesh(0.54, hoodPinkMat, 28, 22);
  hoodSphere.scale.set(1.12, 0.96, 0.98);
  hoodSphere.position.y = 0.4;
  headGroup.add(hoodSphere);

  // White face peeking sweetly out of the pink hood
  const faceOval = createSphereMesh(0.42, whiteMat, 24, 18);
  faceOval.scale.set(1.1, 0.86, 0.5);
  faceOval.position.set(0, 0.35, 0.35);
  headGroup.add(faceOval);

  // Tall pastel-pink hooded bunny ears (right ear playfully folded down!)
  const ears: THREE.Object3D[] = [];

  const leftEarPivot = new THREE.Group();
  leftEarPivot.position.set(-0.22, 0.84, -0.02);
  leftEarPivot.rotation.z = 0.1;
  leftEarPivot.userData.earStyle = 'tall';
  const leftEarMesh = createCapsuleMesh(0.13, 0.54, hoodPinkMat, 8, 14);
  leftEarMesh.scale.set(1.0, 1.0, 0.65);
  leftEarMesh.position.y = 0.32;
  leftEarPivot.add(leftEarMesh);
  headGroup.add(leftEarPivot);
  ears.push(leftEarPivot);

  const rightEarPivot = new THREE.Group();
  rightEarPivot.position.set(0.24, 0.82, -0.02);
  rightEarPivot.rotation.z = -0.18;
  rightEarPivot.userData.earStyle = 'tall';
  const rightLower = createCapsuleMesh(0.125, 0.24, hoodPinkMat, 8, 14);
  rightLower.scale.set(1.0, 1.0, 0.65);
  rightLower.position.y = 0.16;
  rightEarPivot.add(rightLower);

  const rightFold = createCapsuleMesh(0.12, 0.32, hoodPinkMat, 8, 14);
  rightFold.scale.set(1.0, 1.0, 0.65);
  rightFold.position.set(0.12, 0.24, 0.14);
  rightFold.rotation.x = 1.05;
  rightFold.rotation.z = -0.45;
  rightEarPivot.add(rightFold);
  headGroup.add(rightEarPivot);
  ears.push(rightEarPivot);

  // Cute white 5-petal flower with sunny yellow center on her hood!
  const flower = new THREE.Group();
  flower.position.set(-0.32, 0.72, 0.32);
  flower.rotation.y = -0.35;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const petal = createSphereMesh(0.068, whiteMat, 10, 8);
    petal.scale.set(1.0, 1.0, 0.5);
    petal.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0);
    flower.add(petal);
  }
  const flowerCenter = createSphereMesh(0.055, yellowMat, 12, 10);
  flowerCenter.position.z = 0.03;
  flower.add(flowerCenter);
  headGroup.add(flower);

  // Shiny bead eyes, rosy cheeks & tiny yellow nose
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({ radius: 0.052, withSclera: false });
    eye.position.set(side * 0.19, 0.38, 0.54);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.065, cheekMat, 10, 8);
    cheek.scale.set(1.25, 0.7, 0.3);
    cheek.position.set(side * 0.27, 0.28, 0.5);
    headGroup.add(cheek);
  }

  const nose = createSphereMesh(0.042, yellowMat, 12, 10);
  nose.scale.set(1.25, 0.85, 0.7);
  nose.position.set(0, 0.32, 0.565);
  headGroup.add(nose);

  // Stubby white arms
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.38, 0.58, 0.04);

    const arm = createCapsuleMesh(0.105, 0.2, whiteMat, 8, 12);
    arm.position.set(side * 0.09, -0.14, 0.03);
    arm.rotation.z = side * 0.45;
    armPivot.add(arm);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Cute white bunny feet resting cleanly at y = 0
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.28, 0.02);

    const foot = createSphereMesh(0.145, whiteMat, 14, 12);
    foot.scale.set(1.0, 0.65, 1.32);
    foot.position.set(0, -0.185, 0.05);
    legPivot.add(foot);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Fluffy white cotton tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.22, -0.44);
  const tailBall = createSphereMesh(0.125, whiteMat, 14, 12);
  tailBall.position.z = -0.05;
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
    extraParts: [flower],
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * 3. CINNAMOROLL (biped)
 * Fluffy snow-white chubby puppy with long wing-like floppy cloud ears that flap softly,
 * bright sky-blue glossy eyes, soft pink cheeks, pastel-blue neck bow, and iconic curled
 * cinnamon-roll spiral tail in back!
 */
function buildCinnamoroll(): CharacterRig {
  const root = new THREE.Group();

  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.48 });
  const blueRibbonMat = createVinylMaterial(0x7dd3fc, { roughness: 0.46 });
  const cheekMat = createVinylMaterial(0xffa8c8, { roughness: 0.52 });
  const smileMat = createVinylMaterial(0x4a5568, { roughness: 0.45 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.24, 0);
  root.add(bodyGroup);

  // Extra-chubby marshmallow white puppy body
  const torso = createSphereMesh(0.42, whiteMat, 26, 20);
  torso.scale.set(1.02, 0.96, 0.94);
  torso.position.y = 0.4;
  bodyGroup.add(torso);

  // Pastel sky-blue ribbon bow at neck
  const neckRibbon = new THREE.Group();
  neckRibbon.position.set(0, 0.72, 0.32);
  const knot = createSphereMesh(0.06, blueRibbonMat, 12, 10);
  neckRibbon.add(knot);
  for (const side of [-1, 1]) {
    const loop = createSphereMesh(0.1, blueRibbonMat, 12, 10);
    loop.scale.set(1.1, 0.75, 0.55);
    loop.position.set(side * 0.1, 0, 0);
    neckRibbon.add(loop);
  }
  bodyGroup.add(neckRibbon);

  // Big super-plump white cloud puppy head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.76, 0.02);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.54, whiteMat, 28, 22);
  headSphere.scale.set(1.18, 0.9, 0.94);
  headSphere.position.y = 0.36;
  headGroup.add(headSphere);

  // Super long fluffy floppy wing-like ears! (earStyle: 'floppy' so they bounce & flap like clouds)
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.56, 0.44, 0);
    earPivot.userData.earStyle = 'floppy';

    const longEar = createCapsuleMesh(0.16, 0.62, whiteMat, 10, 16);
    longEar.scale.set(0.95, 1.0, 0.56);
    longEar.rotation.z = side * 1.12;
    longEar.position.set(side * 0.38, -0.18, -0.02);
    earPivot.add(longEar);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Bright sky-blue glossy eyes + rosy pink cheeks + sweet little smile
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.064,
      pupilColor: 0x38bdf8,
      withSclera: false,
    });
    eye.position.set(side * 0.22, 0.38, 0.47);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.085, cheekMat, 12, 10);
    cheek.scale.set(1.3, 0.68, 0.32);
    cheek.position.set(side * 0.33, 0.27, 0.42);
    headGroup.add(cheek);
  }

  for (const side of [-1, 1]) {
    const smileArc = createTorusMesh(0.044, 0.011, smileMat, 8, 12, Math.PI * 0.8);
    smileArc.rotation.z = Math.PI * 1.1;
    smileArc.position.set(side * 0.042, 0.3, 0.495);
    headGroup.add(smileArc);
  }

  // Stubby cute white arms
  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.38, 0.58, 0.08);
    const arm = createCapsuleMesh(0.105, 0.16, whiteMat, 8, 12);
    arm.position.set(side * 0.08, -0.1, 0.04);
    arm.rotation.z = side * 0.55;
    armPivot.add(arm);
    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Chubby white stubby feet resting cleanly at y = 0
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.19, 0.24, 0.04);
    const foot = createSphereMesh(0.145, whiteMat, 14, 12);
    foot.scale.set(1.0, 0.65, 1.25);
    foot.position.set(0, -0.145, 0.05);
    legPivot.add(foot);
    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Iconic curled cinnamon-roll spiral tail in back!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.3, -0.4);
  const rollPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const angle = u * Math.PI * 2 * 1.45;
    const rad = 0.03 + u * 0.13;
    rollPts.push(new THREE.Vector3(Math.cos(angle) * rad, Math.sin(angle) * rad, -0.08 - u * 0.04));
  }
  const rollCurve = new THREE.CatmullRomCurve3(rollPts);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(rollCurve, 28, 0.068, 12, false),
    whiteMat,
  );
  tailPivot.add(tailMesh);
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
    extraParts: [neckRibbon],
    baseY: 0,
    bodyType: 'biped',
  };
}

export const SANRIO_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'hello-kitty',
    name: 'Hello Kitty',
    category: 'sanrio',
    greetingId: 'Halo! Aku Hello Kitty! Ayo kita bermain!',
    accentColor: '#EF4444',
    iconEmoji: '🎀',
    soundStyle: 'sweet',
    build: buildHelloKitty,
  },
  {
    id: 'my-melody',
    name: 'My Melody',
    category: 'sanrio',
    greetingId: 'Hai! Aku My Melody! Kamu manis sekali!',
    accentColor: '#F472B6',
    iconEmoji: '🌸',
    soundStyle: 'sweet',
    build: buildMyMelody,
  },
  {
    id: 'cinnamoroll',
    name: 'Cinnamoroll',
    category: 'sanrio',
    greetingId: 'Halo! Aku Cinnamoroll! Ayo terbang di awan!',
    accentColor: '#38BDF8',
    iconEmoji: '☁️',
    soundStyle: 'sweet',
    build: buildCinnamoroll,
  },
];
