import * as THREE from 'three';
import type { CharacterDefinition, CharacterRig } from '../../types/character';
import {
  createCapsuleMesh,
  createConeMesh,
  createCuteEye,
  createCylinderMesh,
  createGlossyMaterial,
  createSphereMesh,
  createTorusMesh,
  createVinylMaterial,
  enableShadows,
} from '../materials';

/**
 * 1. BABI (quadruped)
 * Round pastel bubblegum-pink piggy with chubby belly, iconic flat oval snout with two darker
 * pink nostrils, cute folded-tip triangular ears, shiny dark eyes, rosy cheeks, four little
 * trotter legs, and a cute curly spiral spring tail built with a helical tube curve.
 */
function buildBabi(): CharacterRig {
  const root = new THREE.Group();

  const pinkMat = createVinylMaterial(0xffa6c9, { roughness: 0.52 });
  const bellyMat = createVinylMaterial(0xffd1e3, { roughness: 0.56 });
  const snoutMat = createVinylMaterial(0xff85b3, { roughness: 0.48 });
  const darkPinkMat = createVinylMaterial(0xc94a7c, { roughness: 0.48 });
  const cheekMat = createVinylMaterial(0xff7aa8, { roughness: 0.52 });
  const mouthMat = createVinylMaterial(0x7c2d52, { roughness: 0.45 });

  // Plump round piggy body pivoted above trotters
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.38, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.56, pinkMat, 28, 22);
  torso.scale.set(1.02, 0.94, 1.16);
  torso.position.set(0, 0.32, -0.04);
  bodyGroup.add(torso);

  // Chubby soft lighter-pink belly
  const belly = createSphereMesh(0.42, bellyMat, 20, 16);
  belly.scale.set(0.95, 0.68, 1.08);
  belly.position.set(0, 0.14, 0.02);
  bodyGroup.add(belly);

  // Cute round piggy head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.48, 0.46);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.46, pinkMat, 26, 22);
  headSphere.scale.set(1.08, 0.96, 0.95);
  headSphere.position.y = 0.22;
  headGroup.add(headSphere);

  // Iconic flat oval piggy snout with two darker pink nostrils
  const snout = createCylinderMesh(0.165, 0.175, 0.15, snoutMat, 22);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(1.25, 1.0, 0.86);
  snout.position.set(0, 0.16, 0.44);
  headGroup.add(snout);

  for (const side of [-1, 1]) {
    const nostril = createSphereMesh(0.036, darkPinkMat, 12, 10);
    nostril.scale.set(0.85, 1.25, 0.5);
    nostril.position.set(side * 0.072, 0.165, 0.512);
    headGroup.add(nostril);
  }

  // Cheerful smile underneath snout
  const smile = createTorusMesh(0.08, 0.015, mouthMat, 8, 16, Math.PI * 0.8);
  smile.rotation.z = Math.PI * 1.1;
  smile.position.set(0, 0.04, 0.42);
  headGroup.add(smile);

  // Shiny dark eyes & rosy cheeks
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.07,
      scleraWidth: 0.09,
      scleraHeight: 0.105,
      withSclera: true,
    });
    eye.position.set(side * 0.19, 0.3, 0.37);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.08, cheekMat, 12, 10);
    cheek.scale.set(1.22, 0.72, 0.32);
    cheek.position.set(side * 0.3, 0.17, 0.34);
    headGroup.add(cheek);
  }

  // Cute folded-tip triangular piggy ears
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.31, 0.54, 0.04);
    earPivot.rotation.z = side * -0.32;
    earPivot.userData.earStyle = 'floppy';

    const earBase = createConeMesh(0.15, 0.22, pinkMat, 14);
    earBase.scale.set(1.0, 1.0, 0.45);
    earBase.position.y = 0.09;
    earPivot.add(earBase);

    // Folded forward tip
    const earFold = createConeMesh(0.115, 0.18, snoutMat, 12);
    earFold.scale.set(1.0, 1.0, 0.42);
    earFold.position.set(side * 0.02, 0.17, 0.08);
    earFold.rotation.x = 1.15;
    earPivot.add(earFold);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Four cute little trotter legs resting cleanly at y = 0
  const makeTrotter = (x: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.38, z);

    const leg = createCylinderMesh(0.115, 0.095, 0.28, pinkMat, 14);
    leg.position.y = -0.14;
    pivot.add(leg);

    const hoof = createCylinderMesh(0.095, 0.105, 0.1, darkPinkMat, 14);
    hoof.position.y = -0.33;
    pivot.add(hoof);

    root.add(pivot);
    return pivot;
  };
  const leftArm = makeTrotter(-0.26, 0.24);
  const rightArm = makeTrotter(0.26, 0.24);
  const leftLeg = makeTrotter(-0.26, -0.34);
  const rightLeg = makeTrotter(0.26, -0.34);

  // Cute curly helical spiral spring tail!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.36, -0.66);
  const spiralPts: THREE.Vector3[] = [];
  const turns = 1.65;
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const angle = u * Math.PI * 2 * turns;
    const rad = 0.075 * (1 - u * 0.25);
    spiralPts.push(
      new THREE.Vector3(
        Math.cos(angle) * rad,
        Math.sin(angle) * rad + u * 0.08,
        -u * 0.26,
      ),
    );
  }
  const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
  const tailTube = new THREE.Mesh(
    new THREE.TubeGeometry(spiralCurve, 32, 0.032, 10, false),
    snoutMat,
  );
  tailPivot.add(tailTube);

  const tailTip = createSphereMesh(0.034, snoutMat, 10, 8);
  tailTip.position.copy(spiralPts[spiralPts.length - 1]);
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
    baseY: 0,
    bodyType: 'quadruped',
  };
}

/**
 * 2. MONYET (biped)
 * Warm chocolate-brown chubby monkey with heart-shaped beige face mask & beige belly,
 * big round side ears with beige insides, smiling face, playful long curved brown tail
 * coiled upward in back, and expressive swinging arms.
 */
function buildMonyet(): CharacterRig {
  const root = new THREE.Group();

  const brownMat = createVinylMaterial(0x8d552f, { roughness: 0.54 });
  const darkBrownMat = createVinylMaterial(0x63381c, { roughness: 0.56 });
  const beigeMat = createVinylMaterial(0xf7d6aa, { roughness: 0.54 });
  const cheekMat = createVinylMaterial(0xffa0b4, { roughness: 0.54 });
  const mouthMat = createVinylMaterial(0x3b2013, { roughness: 0.45 });

  // Chubby monkey torso pivoted above legs
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.36, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.46, brownMat, 26, 20);
  torso.scale.set(0.98, 1.08, 0.92);
  torso.position.y = 0.46;
  bodyGroup.add(torso);

  // Warm oval beige belly
  const belly = createSphereMesh(0.34, beigeMat, 20, 16);
  belly.scale.set(0.92, 1.04, 0.36);
  belly.position.set(0, 0.44, 0.33);
  bodyGroup.add(belly);

  // Expressive chubby monkey head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0.02);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.48, brownMat, 26, 22);
  headSphere.scale.set(1.06, 0.98, 0.96);
  headSphere.position.y = 0.42;
  headGroup.add(headSphere);

  // Cute tuft of hair on top of head
  const tuft = createConeMesh(0.08, 0.16, darkBrownMat, 10);
  tuft.position.set(0, 0.9, 0.05);
  tuft.rotation.x = 0.25;
  headGroup.add(tuft);

  // Heart-shaped beige face mask (two upper brow ovals + lower rounded muzzle)
  for (const side of [-1, 1]) {
    const browMask = createSphereMesh(0.21, beigeMat, 18, 14);
    browMask.scale.set(0.95, 1.02, 0.34);
    browMask.position.set(side * 0.14, 0.49, 0.38);
    headGroup.add(browMask);
  }
  const muzzleMask = createSphereMesh(0.32, beigeMat, 22, 16);
  muzzleMask.scale.set(1.16, 0.78, 0.52);
  muzzleMask.position.set(0, 0.31, 0.36);
  headGroup.add(muzzleMask);

  // Big round side ears with beige insides
  const ears: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const earPivot = new THREE.Group();
    earPivot.position.set(side * 0.48, 0.44, -0.02);

    const outer = createSphereMesh(0.18, brownMat, 16, 14);
    outer.scale.set(1.0, 1.0, 0.42);
    earPivot.add(outer);

    const inner = createSphereMesh(0.12, beigeMat, 14, 12);
    inner.scale.set(1.0, 1.0, 0.32);
    inner.position.z = 0.045;
    earPivot.add(inner);

    headGroup.add(earPivot);
    ears.push(earPivot);
  }

  // Bright glossy monkey eyes & rosy cheeks
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.072,
      scleraWidth: 0.09,
      scleraHeight: 0.11,
      withSclera: true,
    });
    eye.position.set(side * 0.15, 0.49, 0.44);
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.068, cheekMat, 10, 8);
    cheek.scale.set(1.22, 0.72, 0.3);
    cheek.position.set(side * 0.27, 0.34, 0.44);
    headGroup.add(cheek);
  }

  // Cute tiny monkey nostrils + wide happy smile
  for (const side of [-1, 1]) {
    const nos = createSphereMesh(0.02, mouthMat, 8, 8);
    nos.position.set(side * 0.042, 0.36, 0.525);
    headGroup.add(nos);
  }
  const smile = createTorusMesh(0.12, 0.016, mouthMat, 8, 18, Math.PI * 0.85);
  smile.rotation.z = Math.PI * 1.075;
  smile.position.set(0, 0.31, 0.5);
  headGroup.add(smile);

  // Expressive playful long swinging arms
  const makeMonkeyArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.43, 0.74, 0.03);

    const arm = createCapsuleMesh(0.1, 0.36, brownMat, 8, 14);
    arm.position.set(side * 0.1, -0.22, 0.03);
    arm.rotation.z = side * 0.34;
    armPivot.add(arm);

    const hand = createSphereMesh(0.115, beigeMat, 14, 12);
    hand.position.set(side * 0.18, -0.44, 0.06);
    armPivot.add(hand);

    bodyGroup.add(armPivot);
    return armPivot;
  };
  const leftArm = makeMonkeyArm(-1);
  const rightArm = makeMonkeyArm(1);

  // Sturdy monkey legs & beige feet resting cleanly at y = 0
  const makeMonkeyLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.22, 0.38, 0.02);

    const leg = createCapsuleMesh(0.115, 0.18, brownMat, 8, 14);
    leg.position.y = -0.17;
    legPivot.add(leg);

    const foot = createSphereMesh(0.145, beigeMat, 14, 12);
    foot.scale.set(1.0, 0.62, 1.42);
    foot.position.set(0, -0.29, 0.08);
    legPivot.add(foot);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeMonkeyLeg(-1);
  const rightLeg = makeMonkeyLeg(1);

  // Playful long curved brown tail coiled gracefully upward in back!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.26, -0.4);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.05, 0.06, -0.3),
    new THREE.Vector3(0.24, 0.34, -0.44),
    new THREE.Vector3(0.32, 0.72, -0.34),
    new THREE.Vector3(0.2, 0.92, -0.24),
    new THREE.Vector3(0.08, 0.82, -0.28),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 28, 0.052, 12, false),
    brownMat,
  );
  tailPivot.add(tailMesh);

  const tailTip = createSphereMesh(0.056, brownMat, 10, 8);
  tailTip.position.set(0.08, 0.82, -0.28);
  tailPivot.add(tailTip);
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
    ears,
    eyes,
    baseY: 0,
    bodyType: 'biped',
  };
}

/**
 * 3. BURUNG FLAMINGO (bird)
 * Bright coral-pink teardrop plump body with layered pastel pink wing feathers on sides
 * (bound to leftArm/rightArm for flapping!), graceful S-curved slender pink neck, rounded head
 * with downward-curved black-tipped white/pink beak, and tall slender legs (classic balanced pose).
 */
function buildFlamingo(): CharacterRig {
  const root = new THREE.Group();

  const coralMat = createVinylMaterial(0xff6b9d, { roughness: 0.48 });
  const softPinkMat = createVinylMaterial(0xffa4c6, { roughness: 0.52 });
  const lightPinkMat = createVinylMaterial(0xffd0e3, { roughness: 0.54 });
  const legPinkMat = createVinylMaterial(0xf472a6, { roughness: 0.52 });
  const beakWhiteMat = createVinylMaterial(0xfff5f8, { roughness: 0.42 });
  const beakBlackMat = createGlossyMaterial(0x1b1c24, 0.16);
  const cheekMat = createVinylMaterial(0xff85b3, { roughness: 0.52 });

  // Plump teardrop bird body perched atop slender legs
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.78, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.42, coralMat, 26, 20);
  torso.scale.set(0.88, 0.92, 1.24);
  torso.position.set(0, 0.14, -0.02);
  bodyGroup.add(torso);

  // Soft pastel chest highlight
  const chest = createSphereMesh(0.3, softPinkMat, 18, 14);
  chest.scale.set(0.85, 0.85, 0.7);
  chest.position.set(0, 0.12, 0.28);
  bodyGroup.add(chest);

  // Layered pastel pink wing feathers on sides (bound to leftArm/rightArm for bird wing-flapping!)
  const makeFlamingoWing = (side: -1 | 1) => {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.34, 0.22, -0.02);

    // Primary upper wing feather shell
    const mainWing = createSphereMesh(0.32, softPinkMat, 18, 14);
    mainWing.scale.set(0.32, 0.72, 1.28);
    mainWing.position.set(side * 0.06, -0.05, -0.04);
    mainWing.rotation.z = side * 0.14;
    wingPivot.add(mainWing);

    // Layered secondary feather accents
    for (let i = 0; i < 3; i++) {
      const feather = createCapsuleMesh(0.065, 0.22 - i * 0.03, i === 1 ? lightPinkMat : coralMat, 6, 10);
      feather.scale.set(0.42, 1.0, 0.85);
      feather.rotation.x = Math.PI / 2 + 0.18;
      feather.position.set(side * (0.1 + i * 0.01), -0.08 - i * 0.06, -0.14 - i * 0.06);
      wingPivot.add(feather);
    }

    bodyGroup.add(wingPivot);
    return wingPivot;
  };
  const leftArm = makeFlamingoWing(-1);
  const rightArm = makeFlamingoWing(1);

  // Cute tufted coral-pink tail feathers at rear of teardrop body
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.18, -0.48);
  for (let i = -1; i <= 1; i++) {
    const f = createConeMesh(0.095, 0.28, i === 0 ? coralMat : softPinkMat, 12);
    f.rotation.x = -Math.PI / 2 - 0.22;
    f.rotation.z = i * 0.22;
    f.position.set(i * 0.06, 0.03, -0.1);
    tailPivot.add(f);
  }
  bodyGroup.add(tailPivot);

  // Graceful S-curved slender pink neck rising from front of body
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.28, 0.34),
    new THREE.Vector3(0, 0.56, 0.44),
    new THREE.Vector3(0, 0.84, 0.22),
    new THREE.Vector3(0, 1.06, 0.32),
  ]);
  const neckMesh = new THREE.Mesh(
    new THREE.TubeGeometry(neckCurve, 24, 0.085, 14, false),
    coralMat,
  );
  bodyGroup.add(neckMesh);

  // Cute rounded flamingo head perched gracefully on top of the S-neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.08, 0.34);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.24, coralMat, 22, 18);
  headSphere.scale.set(0.98, 0.96, 1.06);
  headSphere.position.set(0, 0.08, 0.02);
  headGroup.add(headSphere);

  // Glossy eyes on sides-front of head
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.056,
      scleraWidth: 0.072,
      scleraHeight: 0.086,
      withSclera: true,
    });
    eye.position.set(side * 0.14, 0.12, 0.18);
    eye.rotation.y = side * 0.28;
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.048, cheekMat, 10, 8);
    cheek.scale.set(1.2, 0.72, 0.35);
    cheek.position.set(side * 0.18, 0.03, 0.16);
    headGroup.add(cheek);
  }

  // Iconic downward-curved flamingo beak (white/pink upper bridge + glossy black hooked tip!)
  const beakGroup = new THREE.Group();
  beakGroup.position.set(0, 0.05, 0.24);
  const beakUpper = createCapsuleMesh(0.068, 0.12, beakWhiteMat, 8, 14);
  beakUpper.rotation.x = Math.PI / 2 + 0.18;
  beakUpper.position.set(0, 0.0, 0.06);
  beakGroup.add(beakUpper);

  const beakTip = createConeMesh(0.062, 0.2, beakBlackMat, 14);
  beakTip.rotation.x = Math.PI - 0.28;
  beakTip.position.set(0, -0.1, 0.14);
  beakGroup.add(beakTip);
  headGroup.add(beakGroup);

  // Tall slender flamingo legs: right leg planted firmly at y = 0, left leg poised in adorable slight lift!
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.76, 0.0);
  const rShaft = createCylinderMesh(0.038, 0.034, 0.72, legPinkMat, 12);
  rShaft.position.y = -0.36;
  rightLeg.add(rShaft);
  const rKnee = createSphereMesh(0.052, coralMat, 10, 8);
  rKnee.position.y = -0.36;
  rightLeg.add(rKnee);
  const rFoot = createConeMesh(0.13, 0.05, legPinkMat, 3);
  rFoot.scale.set(1.0, 1.0, 1.35);
  rFoot.position.set(0, -0.735, 0.05);
  rightLeg.add(rFoot);
  root.add(rightLeg);

  // Left leg poised gracefully slightly bent/lifted in iconic flamingo stance
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.76, 0.0);
  const lUpper = createCylinderMesh(0.038, 0.035, 0.36, legPinkMat, 12);
  lUpper.position.set(0, -0.18, 0.03);
  lUpper.rotation.x = -0.18;
  leftLeg.add(lUpper);

  const lKnee = createSphereMesh(0.052, coralMat, 10, 8);
  lKnee.position.set(0, -0.35, 0.06);
  leftLeg.add(lKnee);

  const lLower = createCylinderMesh(0.034, 0.032, 0.34, legPinkMat, 12);
  lLower.position.set(0.04, -0.43, -0.07);
  lLower.rotation.x = 1.05;
  lLower.rotation.z = 0.22;
  leftLeg.add(lLower);

  const lFoot = createConeMesh(0.11, 0.045, legPinkMat, 3);
  lFoot.position.set(0.08, -0.5, -0.2);
  lFoot.rotation.x = 0.65;
  leftLeg.add(lFoot);
  root.add(leftLeg);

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
    bodyType: 'bird',
  };
}

/**
 * 4. BURUNG KAKAK TUA (bird)
 * Plump snowy-white cockatoo with a vibrant sunny-yellow fan crest of feathers on top of its head
 * (bound to extraParts so it fans/bobs excitedly when tapped!), cute curved gray parrot beak,
 * rosy cheek blushes, flapping white wings with yellow underside accents, bright yellow tail
 * feathers, and sturdy perched bird feet.
 */
function buildKakakTua(): CharacterRig {
  const root = new THREE.Group();

  const whiteMat = createVinylMaterial(0xffffff, { roughness: 0.5 });
  const creamMat = createVinylMaterial(0xfffbeb, { roughness: 0.54 });
  const yellowMat = createVinylMaterial(0xffd43b, { roughness: 0.44 });
  const deepYellowMat = createVinylMaterial(0xf59e0b, { roughness: 0.48 });
  const beakMat = createVinylMaterial(0x64748b, { roughness: 0.38 });
  const footMat = createVinylMaterial(0x94a3b8, { roughness: 0.5 });
  const cheekMat = createVinylMaterial(0xff9ebb, { roughness: 0.52 });

  // Plump cockatoo body perched cleanly above bird feet
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.24, 0);
  root.add(bodyGroup);

  const torso = createSphereMesh(0.48, whiteMat, 26, 22);
  torso.scale.set(0.96, 1.12, 0.94);
  torso.position.set(0, 0.5, 0);
  bodyGroup.add(torso);

  const belly = createSphereMesh(0.36, creamMat, 18, 14);
  belly.scale.set(0.9, 1.05, 0.45);
  belly.position.set(0, 0.46, 0.31);
  bodyGroup.add(belly);

  // Flapping snowy-white wings with sunny-yellow underside accents (bound to leftArm/rightArm)
  const makeCockatooWing = (side: -1 | 1) => {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.42, 0.72, -0.02);

    const wingOuter = createSphereMesh(0.36, whiteMat, 18, 14);
    wingOuter.scale.set(0.34, 1.08, 0.88);
    wingOuter.position.set(side * 0.08, -0.22, -0.04);
    wingOuter.rotation.z = side * 0.16;
    wingPivot.add(wingOuter);

    // Sunny-yellow underside wing accent visible when flapping!
    const wingUnder = createSphereMesh(0.28, yellowMat, 16, 12);
    wingUnder.scale.set(0.22, 0.95, 0.75);
    wingUnder.position.set(side * 0.02, -0.24, -0.03);
    wingUnder.rotation.z = side * 0.16;
    wingPivot.add(wingUnder);

    bodyGroup.add(wingPivot);
    return wingPivot;
  };
  const leftArm = makeCockatooWing(-1);
  const rightArm = makeCockatooWing(1);

  // Bright yellow fanned tail feathers at lower back
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.24, -0.4);
  for (let i = -1; i <= 1; i++) {
    const feather = createCapsuleMesh(0.085, 0.34, i === 0 ? yellowMat : deepYellowMat, 6, 10);
    feather.scale.set(0.85, 1.0, 0.32);
    feather.rotation.x = 0.72;
    feather.rotation.z = i * -0.24;
    feather.position.set(i * 0.1, -0.1, -0.16);
    tailPivot.add(feather);
  }
  bodyGroup.add(tailPivot);

  // Plump adorable white cockatoo head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.04);
  bodyGroup.add(headGroup);

  const headSphere = createSphereMesh(0.42, whiteMat, 26, 22);
  headSphere.scale.set(1.04, 0.98, 0.98);
  headSphere.position.y = 0.32;
  headGroup.add(headSphere);

  // Vibrant sunny-yellow fan crest of feathers on top of head! (extraParts role: 'crest')
  const crestPivot = new THREE.Group();
  crestPivot.position.set(0, 0.68, 0.02);
  crestPivot.userData.partRole = 'crest';

  const crestSpecs: Array<{ rotX: number; rotZ: number; len: number; z: number; y: number }> = [
    { rotX: 0.38, rotZ: 0, len: 0.34, z: 0.1, y: 0.18 },
    { rotX: 0.14, rotZ: 0.12, len: 0.42, z: 0.03, y: 0.24 },
    { rotX: -0.12, rotZ: -0.06, len: 0.4, z: -0.05, y: 0.22 },
    { rotX: -0.4, rotZ: 0.08, len: 0.34, z: -0.12, y: 0.17 },
    { rotX: -0.68, rotZ: -0.1, len: 0.26, z: -0.18, y: 0.1 },
  ];
  crestSpecs.forEach((f, idx) => {
    const plume = createCapsuleMesh(0.055, f.len, idx % 2 === 0 ? yellowMat : deepYellowMat, 6, 10);
    plume.scale.set(0.42, 1.0, 0.95);
    plume.position.set(0, f.y, f.z);
    plume.rotation.set(f.rotX, 0, f.rotZ);
    crestPivot.add(plume);
  });
  headGroup.add(crestPivot);

  // Cute curved gray parrot beak
  const beakUpper = createConeMesh(0.115, 0.24, beakMat, 14);
  beakUpper.scale.set(0.88, 1.0, 1.08);
  beakUpper.rotation.x = Math.PI * 0.72;
  beakUpper.position.set(0, 0.26, 0.43);
  headGroup.add(beakUpper);

  const beakLower = createSphereMesh(0.082, beakMat, 12, 10);
  beakLower.scale.set(0.82, 0.72, 0.9);
  beakLower.position.set(0, 0.2, 0.39);
  headGroup.add(beakLower);

  // Big shiny eyes & rosy cheek blushes
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = createCuteEye({
      radius: 0.072,
      scleraWidth: 0.09,
      scleraHeight: 0.108,
      withSclera: true,
    });
    eye.position.set(side * 0.2, 0.37, 0.34);
    eye.rotation.y = side * 0.2;
    headGroup.add(eye);
    eyes.push(eye);

    const cheek = createSphereMesh(0.075, cheekMat, 12, 10);
    cheek.scale.set(1.22, 0.76, 0.32);
    cheek.position.set(side * 0.28, 0.24, 0.31);
    headGroup.add(cheek);
  }

  // Sturdy perched cockatoo bird feet resting cleanly at y = 0
  const makeBirdFoot = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.2, 0.26, 0.04);

    const ankle = createCylinderMesh(0.052, 0.048, 0.22, footMat, 12);
    ankle.position.y = -0.11;
    legPivot.add(ankle);

    // 3 cute front toes + 1 back toe gripping flat on ground
    for (const toeAngle of [-0.42, 0, 0.42]) {
      const toe = createCapsuleMesh(0.036, 0.14, footMat, 6, 8);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = toeAngle;
      toe.position.set(Math.sin(toeAngle) * 0.06, -0.224, 0.09);
      legPivot.add(toe);
    }
    const backToe = createCapsuleMesh(0.034, 0.1, footMat, 6, 8);
    backToe.rotation.x = Math.PI / 2;
    backToe.position.set(0, -0.224, -0.07);
    legPivot.add(backToe);

    root.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeBirdFoot(-1);
  const rightLeg = makeBirdFoot(1);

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
    extraParts: [crestPivot],
    baseY: 0,
    bodyType: 'bird',
  };
}

export const HEWAN_BURUNG_CHARACTERS: CharacterDefinition[] = [
  {
    id: 'babi',
    name: 'Babi',
    category: 'hewan',
    greetingId: 'Oink oink! Aku Babi merah muda!',
    accentColor: '#F472B6',
    iconEmoji: '🐷',
    soundStyle: 'pig',
    build: buildBabi,
  },
  {
    id: 'monyet',
    name: 'Monyet',
    category: 'hewan',
    greetingId: 'Uuu aaa! Aku Monyet yang suka main!',
    accentColor: '#A16207',
    iconEmoji: '🐵',
    soundStyle: 'monkey',
    build: buildMonyet,
  },
  {
    id: 'flamingo',
    name: 'Burung Flamingo',
    category: 'hewan',
    greetingId: 'Halo! Aku Burung Flamingo warna pink!',
    accentColor: '#FB7185',
    iconEmoji: '🦩',
    soundStyle: 'bird',
    build: buildFlamingo,
  },
  {
    id: 'kakak-tua',
    name: 'Burung Kakak Tua',
    category: 'hewan',
    greetingId: 'Halo! Aku Burung Kakak Tua yang pintar!',
    accentColor: '#FACC15',
    iconEmoji: '🦜',
    soundStyle: 'bird',
    build: buildKakakTua,
  },
];
