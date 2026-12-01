import * as THREE from 'three';
import type { CharacterRig, ToyAction } from '../types/character';
import {
  createHeartGeometry,
  createStarGeometry,
  createVinylMaterial,
} from './materials';

interface RestTransform {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: THREE.Vector3;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  age: number;
  lifetime: number;
  baseScale: number;
}

const PARTICLE_COLORS = [0xff6b9d, 0xffd166, 0x60a5fa, 0xc084fc, 0x34d399, 0xff8fab];

/**
 * 60fps procedural character animation engine supporting biped, quadruped, and bird rigs,
 * smooth spring pop-in, blinking eyes, timed/looped actions, and 3D heart/star particle bursts.
 */
export class ToyAnimationEngine {
  private rig: CharacterRig | null = null;
  private restMap = new Map<THREE.Object3D, RestTransform>();
  private baseRootScale = 1;

  private action: ToyAction = 'idle';
  private actionElapsed = 0;
  private totalElapsed = 0;
  private popInProgress = 1;
  private blinkTimer = 2.4;
  private sleepBubbleTimer = 0;
  private activeGlbAction: THREE.AnimationAction | null = null;

  private onActionEnd?: (nextAction: ToyAction) => void;

  // 3D particle pool for tap bursts & sleepy sparkles
  public readonly particleGroup = new THREE.Group();
  private particles: BurstParticle[] = [];
  private heartGeo: THREE.BufferGeometry;
  private starGeo: THREE.BufferGeometry;
  private particleMats: THREE.MeshStandardMaterial[];

  constructor(onActionEnd?: (nextAction: ToyAction) => void) {
    this.onActionEnd = onActionEnd;
    this.heartGeo = createHeartGeometry(0.18);
    this.starGeo = createStarGeometry(0.16, 0.075, 0.05);
    this.particleMats = PARTICLE_COLORS.map((col) =>
      createVinylMaterial(col, {
        roughness: 0.32,
        emissive: col,
        emissiveIntensity: 0.22,
      }),
    );
  }

  private pickClipForAction(clips: THREE.AnimationClip[], act: ToyAction): THREE.AnimationClip {
    const patterns: Record<ToyAction, RegExp> = {
      idle: /idle|stand|breath|wait|default/i,
      jump: /jump|hop|leap|bounce/i,
      dance: /dance|groove|run|walk|happy|celebrate/i,
      wave: /wave|greet|hello|hi|clap/i,
      sleep: /sleep|rest|sit|nap|lie/i,
      tapReact: /spin|jump|cheer|happy|dance|wave/i,
    };
    return clips.find((c) => patterns[act].test(c.name)) ?? clips[0];
  }

  private syncGlbClip(act: ToyAction) {
    const rig = this.rig;
    if (!rig?.mixer || !rig.clips || rig.clips.length === 0) return;

    const targetClip = this.pickClipForAction(rig.clips, act);
    const nextAction = rig.mixer.clipAction(targetClip);

    const speedMap: Record<ToyAction, number> = {
      idle: 0.9,
      jump: 1.3,
      dance: 1.25,
      wave: 1.15,
      sleep: 0.25,
      tapReact: 1.4,
    };
    nextAction.timeScale = speedMap[act];
    nextAction.setLoop(THREE.LoopRepeat, Infinity);

    if (this.activeGlbAction && this.activeGlbAction !== nextAction) {
      nextAction.reset().fadeIn(0.24).play();
      this.activeGlbAction.fadeOut(0.24);
    } else if (!nextAction.isRunning()) {
      nextAction.reset().fadeIn(0.2).play();
    }
    this.activeGlbAction = nextAction;
  }

  public setRig(rig: CharacterRig | null, triggerPopIn = true) {
    if (this.rig?.mixer) {
      this.rig.mixer.stopAllAction();
    }
    this.activeGlbAction = null;
    this.rig = rig;
    this.restMap.clear();
    this.action = 'idle';
    this.actionElapsed = 0;

    if (!rig) return;

    this.baseRootScale = rig.root.scale.x || 1;
    const parts: Array<THREE.Object3D | undefined> = [
      rig.body,
      rig.head,
      rig.leftArm,
      rig.rightArm,
      rig.leftLeg,
      rig.rightLeg,
      rig.tail,
      ...(rig.ears ?? []),
      ...(rig.eyes ?? []),
      ...(rig.extraParts ?? []),
    ];
    for (const part of parts) {
      if (!part) continue;
      this.restMap.set(part, {
        pos: part.position.clone(),
        rot: part.rotation.clone(),
        scale: part.scale.clone(),
      });
    }

    this.syncGlbClip('idle');

    if (triggerPopIn) {
      this.popInProgress = 0;
      rig.root.scale.setScalar(0.01);
    } else {
      this.popInProgress = 1;
    }
  }

  public getAction(): ToyAction {
    return this.action;
  }

  public setAction(next: ToyAction) {
    this.action = next;
    this.actionElapsed = 0;
    this.syncGlbClip(next);
    if (next === 'tapReact' && this.rig) {
      this.spawnBurst(0, 1.35, 0.2, 14);
    } else if (next === 'jump' && this.rig) {
      this.spawnBurst(0, 0.65, 0.15, 7);
    } else if (next === 'dance' && this.rig) {
      this.spawnBurst(0, 1.45, 0.1, 8);
    }
  }

  public spawnBurst(x: number, y: number, z: number, count = 12, gentle = false) {
    for (let i = 0; i < count; i++) {
      const geo = i % 2 === 0 ? this.heartGeo : this.starGeo;
      const mat = this.particleMats[i % this.particleMats.length];
      const mesh = new THREE.Mesh(geo, mat);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = gentle ? 0.35 + Math.random() * 0.4 : 1.15 + Math.random() * 1.45;
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.35,
        y + (Math.random() - 0.5) * 0.25,
        z + (Math.random() - 0.5) * 0.35,
      );
      const baseScale = gentle ? 0.55 + Math.random() * 0.35 : 0.72 + Math.random() * 0.55;
      mesh.scale.setScalar(0.01);
      this.particleGroup.add(mesh);

      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed * (gentle ? 0.45 : 0.8),
          gentle ? 0.9 + Math.random() * 0.4 : 1.9 + Math.random() * 1.4,
          Math.sin(angle) * speed * (gentle ? 0.45 : 0.8),
        ),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 4,
        ),
        age: 0,
        lifetime: gentle ? 1.5 : 0.95 + Math.random() * 0.45,
        baseScale,
      });
    }
  }

  private dampPart(
    obj: THREE.Object3D | undefined,
    dt: number,
    posOffset?: [number, number, number],
    rotOffset?: [number, number, number],
    scaleMult?: [number, number, number],
    lambda = 12,
  ) {
    if (!obj) return;
    const rest = this.restMap.get(obj);
    if (!rest) return;

    const px = rest.pos.x + (posOffset ? posOffset[0] : 0);
    const py = rest.pos.y + (posOffset ? posOffset[1] : 0);
    const pz = rest.pos.z + (posOffset ? posOffset[2] : 0);

    const rx = rest.rot.x + (rotOffset ? rotOffset[0] : 0);
    const ry = rest.rot.y + (rotOffset ? rotOffset[1] : 0);
    const rz = rest.rot.z + (rotOffset ? rotOffset[2] : 0);

    const sx = rest.scale.x * (scaleMult ? scaleMult[0] : 1);
    const sy = rest.scale.y * (scaleMult ? scaleMult[1] : 1);
    const sz = rest.scale.z * (scaleMult ? scaleMult[2] : 1);

    obj.position.x = THREE.MathUtils.damp(obj.position.x, px, lambda, dt);
    obj.position.y = THREE.MathUtils.damp(obj.position.y, py, lambda, dt);
    obj.position.z = THREE.MathUtils.damp(obj.position.z, pz, lambda, dt);

    obj.rotation.x = THREE.MathUtils.damp(obj.rotation.x, rx, lambda, dt);
    obj.rotation.y = THREE.MathUtils.damp(obj.rotation.y, ry, lambda, dt);
    obj.rotation.z = THREE.MathUtils.damp(obj.rotation.z, rz, lambda, dt);

    obj.scale.x = THREE.MathUtils.damp(obj.scale.x, sx, lambda, dt);
    obj.scale.y = THREE.MathUtils.damp(obj.scale.y, sy, lambda, dt);
    obj.scale.z = THREE.MathUtils.damp(obj.scale.z, sz, lambda, dt);
  }

  /**
   * Returns current root Y elevation above floor (useful to scale the ground contact shadow).
   */
  public update(delta: number): number {
    const dt = Math.min(delta, 0.05);
    this.totalElapsed += dt;
    this.actionElapsed += dt;

    this.updateParticles(dt);

    const rig = this.rig;
    if (!rig) return 0;

    // Advance built-in GLB skeletal/keyframe animations seamlessly beneath procedural bounce
    if (rig.mixer) {
      rig.mixer.update(dt);
    }

    // Pop-in elastic spring entrance
    let popScale = 1;
    if (this.popInProgress < 1) {
      this.popInProgress = Math.min(1, this.popInProgress + dt * 2.4);
      const t = this.popInProgress;
      // Smooth elastic overshoot curve
      popScale =
        t >= 1
          ? 1
          : 1 - Math.pow(2, -10 * t) * Math.cos((t * 10 - 0.75) * ((2 * Math.PI) / 3));
    }

    const t = this.totalElapsed;
    const at = this.actionElapsed;

    // Default root targets
    let rootY = rig.baseY;
    let rootRotY = 0;
    let rootRotZ = 0;
    let rootScaleX = 1;
    let rootScaleY = 1;
    let rootScaleZ = 1;

    // Eye blinking logic (natural blink unless sleeping)
    let eyeScaleY = 1;
    if (this.action === 'sleep') {
      eyeScaleY = 0.14;
    } else {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkTimer = 2.8 + Math.random() * 2.2;
      } else if (this.blinkTimer < 0.13) {
        const blinkPhase = Math.sin((this.blinkTimer / 0.13) * Math.PI);
        eyeScaleY = 1 - blinkPhase * 0.88;
      }
    }

    const isQuadruped = rig.bodyType === 'quadruped';
    const isBird = rig.bodyType === 'bird';
    const isAutoRigged = Boolean(rig.isAutoRigged);
    const leftRestAngle =
      typeof rig.leftArm?.userData.armRestAngle === 'number'
        ? (rig.leftArm.userData.armRestAngle as number)
        : -1.15;
    const rightRestAngle =
      typeof rig.rightArm?.userData.armRestAngle === 'number'
        ? (rig.rightArm.userData.armRestAngle as number)
        : -1.15;
    const leftRelaxZ = isAutoRigged && leftRestAngle > -0.38 ? Math.min(0.62, leftRestAngle + 0.65) : 0;
    const rightRelaxZ = isAutoRigged && rightRestAngle > -0.38 ? -Math.min(0.62, rightRestAngle + 0.65) : 0;
    const hasTrunk = Boolean(rig.extraParts?.some((p) => p.userData.partRole === 'trunk'));
    const fastTail = rig.tail?.userData.tailStyle === 'fast';

    const animateEars = (
      mode: 'idle' | 'jump' | 'dance' | 'wave' | 'sleep' | 'tapReact',
      intensity = 1,
      osc = 0,
    ) => {
      rig.ears?.forEach((ear, i) => {
        const dir = i === 0 ? 1 : -1;
        const style = ear.userData.earStyle as string | undefined;
        if (style === 'flap') {
          // Elephant huge flat ears flap cheerfully on Y axis!
          if (mode === 'sleep') {
            this.dampPart(ear, dt, undefined, [0, dir * -0.18, 0], undefined, 6);
          } else {
            this.dampPart(ear, dt, undefined, [0, dir * osc * 0.42 * intensity, 0], undefined, 14);
          }
        } else if (style === 'floppy') {
          // Puppy floppy drooping ears bounce outward on Z and sway slightly on X
          if (mode === 'sleep') {
            this.dampPart(ear, dt, undefined, [0.1, 0, dir * -0.08], undefined, 6);
          } else {
            this.dampPart(
              ear,
              dt,
              undefined,
              [Math.abs(osc) * 0.14 * intensity, 0, dir * (0.06 + Math.abs(osc) * 0.34 * intensity)],
              undefined,
              15,
            );
          }
        } else if (style === 'tall') {
          // Tall bunny ears sway playfully with cute bounce
          if (mode === 'sleep') {
            this.dampPart(ear, dt, undefined, [0.35, 0, dir * -0.32], undefined, 6);
          } else {
            this.dampPart(
              ear,
              dt,
              undefined,
              [osc * 0.16 * intensity, 0, dir * osc * 0.14 * intensity],
              undefined,
              15,
            );
          }
        } else {
          // Default upright ears (Heelers, Kitty, Panda)
          if (mode === 'sleep') {
            this.dampPart(ear, dt, undefined, [0.18, 0, dir * -0.28], undefined, 6);
          } else {
            this.dampPart(ear, dt, undefined, [0, 0, dir * osc * 0.22 * intensity], undefined, 15);
          }
        }
      });
    };

    const animateExtraParts = (
      mode: 'idle' | 'jump' | 'dance' | 'wave' | 'sleep' | 'tapReact',
      env = 1,
      phase = 0,
    ) => {
      rig.extraParts?.forEach((extra, i) => {
        const role = extra.userData.partRole as string | undefined;
        if (role === 'trunk') {
          if (mode === 'wave') {
            // Elephant waves its curved trunk cheerfully upward & side-to-side!
            this.dampPart(
              extra,
              dt,
              undefined,
              [-0.58 * env, Math.sin(at * 9.5) * 0.42 * env, Math.sin(at * 9.5) * 0.16 * env],
              undefined,
              16,
            );
          } else if (mode === 'tapReact') {
            this.dampPart(
              extra,
              dt,
              undefined,
              [-0.52 * env, Math.sin(at * 16) * 0.45 * env, 0],
              undefined,
              18,
            );
          } else if (mode === 'dance') {
            this.dampPart(
              extra,
              dt,
              undefined,
              [-0.25 + Math.sin(phase) * 0.22, Math.cos(phase * 0.5) * 0.35, 0],
              undefined,
              16,
            );
          } else if (mode === 'jump') {
            this.dampPart(extra, dt, undefined, [-0.45 * env, 0, 0], undefined, 16);
          } else if (mode === 'sleep') {
            this.dampPart(extra, dt, undefined, [0.32, 0, 0], undefined, 6);
          } else {
            this.dampPart(
              extra,
              dt,
              undefined,
              [Math.sin(t * 2.1) * 0.1, Math.sin(t * 1.4) * 0.12, 0],
              undefined,
              10,
            );
          }
          return;
        }
        if (role === 'nose') {
          // Cute twitching bunny nose
          const twitch = mode === 'sleep' ? 0 : Math.sin(t * 14) * 0.012;
          this.dampPart(extra, dt, [0, twitch, 0], undefined, [1 + twitch * 4, 1 - twitch * 4, 1], 20);
          return;
        }
        if (role === 'bamboo') {
          // Bamboo stick is child of Panda's rightArm so just subtle gentle swivel
          const sway = mode === 'dance' ? Math.sin(phase) * 0.15 : Math.sin(t * 2) * 0.04;
          this.dampPart(extra, dt, undefined, [0, 0, sway], undefined, 14);
          return;
        }
        if (role === 'tongue') {
          // Puppy tongue wags happily
          const pant = mode === 'sleep' ? 0 : Math.abs(Math.sin(t * 7)) * 0.02;
          this.dampPart(extra, dt, [0, -pant, 0], [pant * 4, 0, 0], undefined, 16);
          return;
        }
        if (role === 'crest') {
          // Cockatoo sunny-yellow fan crest spreads & bobs excitedly!
          if (mode === 'tapReact') {
            this.dampPart(
              extra,
              dt,
              [0, 0.04 * env, 0],
              [Math.sin(at * 20) * 0.28 * env, 0, 0],
              [1, 1 + 0.25 * env, 1 + 0.22 * env],
              20,
            );
          } else if (mode === 'dance') {
            this.dampPart(
              extra,
              dt,
              [0, Math.abs(Math.sin(phase)) * 0.03, 0],
              [Math.sin(phase) * 0.2, 0, 0],
              [1, 1.12, 1.12],
              16,
            );
          } else if (mode === 'wave' || mode === 'jump') {
            this.dampPart(
              extra,
              dt,
              [0, 0.03 * env, 0],
              [-0.18 * env, 0, 0],
              [1, 1 + 0.18 * env, 1 + 0.16 * env],
              16,
            );
          } else if (mode === 'sleep') {
            this.dampPart(extra, dt, undefined, [-0.28, 0, 0], [1, 0.86, 0.88], 6);
          } else {
            this.dampPart(extra, dt, undefined, [Math.sin(t * 2.5) * 0.06, 0, 0], undefined, 10);
          }
          return;
        }

        // Default companion / bell extra part behavior (e.g. Tintin's Snowy, Doraemon's bell)
        if (mode === 'idle') {
          this.dampPart(
            extra,
            dt,
            [0, Math.abs(Math.sin(t * 2.2 + i)) * 0.02, 0],
            [0, Math.sin(t * 1.4 + i) * 0.08, 0],
          );
        } else if (mode === 'jump') {
          this.dampPart(extra, dt, [0, env * 0.35, 0], [0, Math.sin(at * 10) * 0.2, 0], undefined, 16);
        } else if (mode === 'dance') {
          const eHop = Math.abs(Math.sin(phase + i * 0.7)) * 0.16;
          this.dampPart(extra, dt, [0, eHop, 0], [0, Math.sin(phase * 0.5) * 0.45, Math.sin(phase) * 0.12], undefined, 16);
        } else if (mode === 'wave') {
          this.dampPart(extra, dt, [0, Math.abs(Math.sin(at * 6)) * 0.08 * env, 0], [0, 0.2 * env, 0], undefined, 14);
        } else if (mode === 'sleep') {
          const slowBreath = Math.sin(t * 1.45);
          this.dampPart(extra, dt, [0, -0.03, 0], [0.1, 0, 0.12], [1.03, 0.92 + slowBreath * 0.03, 1.03], 6);
        } else if (mode === 'tapReact') {
          this.dampPart(extra, dt, [0, env * 0.35, 0], [0, phase, 0], undefined, 18);
        }
      });
    };

    switch (this.action) {
      case 'idle': {
        const breath = Math.sin(t * 2.4);
        rootScaleX = 1 + breath * 0.018;
        rootScaleY = 1 - breath * 0.018;
        rootScaleZ = 1 + breath * 0.018;

        this.dampPart(rig.body, dt, [0, breath * 0.015, 0], [0, 0, Math.sin(t * 1.1) * 0.025]);
        this.dampPart(
          rig.head,
          dt,
          undefined,
          [Math.sin(t * 1.5) * 0.04, Math.sin(t * 0.9) * 0.08, Math.sin(t * 1.2) * 0.04],
        );
        if (isQuadruped) {
          this.dampPart(rig.leftArm, dt);
          this.dampPart(rig.rightArm, dt);
        } else if (isBird) {
          // Gentle cozy bird wing rustle while resting
          const flutter = Math.sin(t * 3.0) * 0.1;
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, -0.06 + flutter]);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, 0.06 - flutter]);
        } else {
          const idleSway = isAutoRigged ? 0.08 : 0.05;
          this.dampPart(
            rig.leftArm,
            dt,
            undefined,
            [0, 0, leftRelaxZ - 0.05 + Math.sin(t * 2.2) * idleSway],
          );
          this.dampPart(
            rig.rightArm,
            dt,
            undefined,
            [0, 0, rightRelaxZ + 0.05 - Math.sin(t * 2.2) * idleSway],
          );
        }
        this.dampPart(rig.leftLeg, dt);
        this.dampPart(rig.rightLeg, dt);
        this.dampPart(
          rig.tail,
          dt,
          undefined,
          [0, Math.sin(t * (fastTail ? 9.5 : 5.2)) * (fastTail ? 0.42 : 0.28), 0],
        );
        animateEars('idle', 0.4, Math.sin(t * 2.2));
        animateExtraParts('idle');
        break;
      }

      case 'jump': {
        const dur = 1.15;
        const p = Math.min(1, at / dur);
        if (p < 0.18) {
          const c = p / 0.18;
          rootScaleY = 1 - c * 0.16;
          rootScaleX = 1 + c * 0.12;
          rootScaleZ = 1 + c * 0.12;
        } else if (p < 0.8) {
          const airP = (p - 0.18) / 0.62;
          const arc = Math.sin(airP * Math.PI);
          rootY = rig.baseY + arc * 0.92;
          rootScaleY = 1 + arc * 0.1;
          rootScaleX = 1 - arc * 0.06;
          rootScaleZ = 1 - arc * 0.06;
        } else {
          const landP = (p - 0.8) / 0.2;
          const sq = Math.sin(landP * Math.PI);
          rootScaleY = 1 - sq * 0.14;
          rootScaleX = 1 + sq * 0.1;
          rootScaleZ = 1 + sq * 0.1;
        }

        const airEnv = Math.sin(p * Math.PI);
        const inJumpAir = p > 0.15 && p < 0.82;
        const leftJumpRaise = inJumpAir
          ? isAutoRigged
            ? THREE.MathUtils.clamp(0.42 - leftRestAngle, 0.58, 1.55)
            : 1.45
          : 0;
        const rightJumpRaise = inJumpAir
          ? isAutoRigged
            ? THREE.MathUtils.clamp(0.42 - rightRestAngle, 0.58, 1.55)
            : 1.45
          : 0;
        this.dampPart(rig.body, dt, undefined, [-0.1 * airEnv, 0, 0], undefined, 16);
        this.dampPart(rig.head, dt, undefined, [-0.14 * airEnv, 0, 0], undefined, 16);
        if (isQuadruped) {
          this.dampPart(rig.leftArm, dt, undefined, [-0.55 * airEnv, 0, 0], undefined, 16);
          this.dampPart(rig.rightArm, dt, undefined, [-0.55 * airEnv, 0, 0], undefined, 16);
          this.dampPart(rig.leftLeg, dt, undefined, [0.45 * airEnv, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [0.45 * airEnv, 0, 0], undefined, 16);
        } else if (isBird) {
          // Energetic joyful bird wing flapping during jump!
          const wingFlap = (0.55 + Math.sin(at * 22) * 0.65) * airEnv;
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, -wingFlap], undefined, 22);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, wingFlap], undefined, 22);
          this.dampPart(rig.leftLeg, dt, undefined, [0.35 * airEnv, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [0.35 * airEnv, 0, 0], undefined, 16);
        } else {
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, inJumpAir ? -leftJumpRaise : leftRelaxZ], undefined, 16);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, inJumpAir ? rightJumpRaise : rightRelaxZ], undefined, 16);
          this.dampPart(rig.leftLeg, dt, undefined, [(isAutoRigged ? 0.24 : 0.35) * airEnv, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [(isAutoRigged ? -0.18 : -0.25) * airEnv, 0, 0], undefined, 16);
        }
        this.dampPart(rig.tail, dt, undefined, [0, Math.sin(at * 18) * 0.45, 0], undefined, 18);
        animateEars('jump', 1.1, airEnv);
        animateExtraParts('jump', p > 0.22 && p < 0.86 ? Math.sin(((p - 0.22) / 0.64) * Math.PI) : 0);

        if (at >= dur) {
          this.action = 'idle';
          this.actionElapsed = 0;
          this.syncGlbClip('idle');
          this.onActionEnd?.('idle');
        }
        break;
      }

      case 'dance': {
        const beat = at * 7.2;
        const hop = Math.abs(Math.sin(beat));
        rootY = rig.baseY + hop * 0.22;
        rootRotZ = Math.sin(beat * 0.5) * 0.14;
        rootRotY = Math.sin(beat * 0.5) * 0.32;
        rootScaleY = 1 + (hop - 0.4) * 0.08;
        rootScaleX = 1 - (hop - 0.4) * 0.05;
        rootScaleZ = 1 - (hop - 0.4) * 0.05;

        this.dampPart(
          rig.body,
          dt,
          [0, hop * 0.04, 0],
          [0, Math.sin(beat * 0.5) * 0.18, Math.sin(beat * 0.5) * 0.1],
          undefined,
          16,
        );
        this.dampPart(
          rig.head,
          dt,
          undefined,
          [Math.sin(beat) * 0.12, Math.cos(beat * 0.5) * 0.2, -Math.sin(beat * 0.5) * 0.15],
          undefined,
          16,
        );
        if (isQuadruped) {
          this.dampPart(rig.leftArm, dt, undefined, [Math.sin(beat) * 0.48, 0, 0], undefined, 16);
          this.dampPart(rig.rightArm, dt, undefined, [-Math.sin(beat) * 0.48, 0, 0], undefined, 16);
          this.dampPart(rig.leftLeg, dt, undefined, [-Math.sin(beat) * 0.42, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [Math.sin(beat) * 0.42, 0, 0], undefined, 16);
        } else if (isBird) {
          // Rhythmic cheerful bird wing flap dance!
          const wingBeat = 0.55 + Math.sin(beat * 1.5) * 0.52;
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, -wingBeat], undefined, 20);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, wingBeat], undefined, 20);
          this.dampPart(rig.leftLeg, dt, undefined, [Math.sin(beat) * 0.24, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [-Math.sin(beat) * 0.24, 0, 0], undefined, 16);
        } else {
          const armSwingX = isAutoRigged ? 0.36 : 0.4;
          const leftLiftZ = isAutoRigged
            ? THREE.MathUtils.clamp(0.08 - leftRestAngle, 0.38, 1.18)
            : 0.85;
          const rightLiftZ = isAutoRigged
            ? THREE.MathUtils.clamp(0.08 - rightRestAngle, 0.38, 1.18)
            : 0.85;
          const armBeatZ = isAutoRigged ? 0.44 : 0.55;
          const legStep = isAutoRigged ? 0.22 : 0.28;
          this.dampPart(
            rig.leftArm,
            dt,
            undefined,
            [Math.sin(beat) * armSwingX, 0, -leftLiftZ - Math.sin(beat) * armBeatZ],
            undefined,
            16,
          );
          this.dampPart(
            rig.rightArm,
            dt,
            undefined,
            [-Math.sin(beat) * armSwingX, 0, rightLiftZ - Math.sin(beat) * armBeatZ],
            undefined,
            16,
          );
          this.dampPart(rig.leftLeg, dt, undefined, [Math.sin(beat) * legStep, 0, 0], undefined, 16);
          this.dampPart(rig.rightLeg, dt, undefined, [-Math.sin(beat) * legStep, 0, 0], undefined, 16);
        }
        this.dampPart(rig.tail, dt, undefined, [0, Math.sin(beat * 2) * 0.55, 0], undefined, 18);
        animateEars('dance', 1.15, Math.sin(beat));
        animateExtraParts('dance', 1, beat);
        break;
      }

      case 'wave': {
        const dur = 1.85;
        const p = Math.min(1, at / dur);
        const env = Math.sin(p * Math.PI);
        const waveOsc = Math.sin(at * 13);

        rootY = rig.baseY + Math.abs(Math.sin(at * 4.5)) * (rig.isGlbRig && !isAutoRigged ? 0.14 : 0.07) * env;
        if (rig.isGlbRig && !isAutoRigged) {
          rootRotZ = Math.sin(at * 8.5) * 0.18 * env;
          rootRotY = Math.sin(at * 4.5) * 0.22 * env;
          rootScaleY = 1 + Math.abs(Math.sin(at * 8.5)) * 0.06 * env;
          rootScaleX = 1 - Math.abs(Math.sin(at * 8.5)) * 0.03 * env;
          rootScaleZ = 1 - Math.abs(Math.sin(at * 8.5)) * 0.03 * env;
        }

        if (isQuadruped && hasTrunk) {
          this.dampPart(rig.body, dt, undefined, [-0.06 * env, 0, Math.sin(at * 6) * 0.05 * env], undefined, 14);
          this.dampPart(rig.head, dt, undefined, [-0.14 * env, Math.sin(at * 5) * 0.1 * env, 0.06 * env], undefined, 14);
          this.dampPart(rig.leftArm, dt);
          this.dampPart(rig.rightArm, dt);
          this.dampPart(rig.leftLeg, dt);
          this.dampPart(rig.rightLeg, dt);
          animateEars('wave', 1.35, Math.sin(at * 10) * env);
        } else if (isQuadruped) {
          this.dampPart(rig.body, dt, [0, 0.06 * env, -0.04 * env], [-0.22 * env, -0.08 * env, -0.06 * env], undefined, 14);
          this.dampPart(rig.head, dt, undefined, [0.12 * env, 0.12 * env, 0.14 * env], undefined, 14);
          this.dampPart(
            rig.rightArm,
            dt,
            [0, 0.08 * env, 0.06 * env],
            [(-1.25 + waveOsc * 0.34) * env, 0, (0.28 + waveOsc * 0.24) * env],
            undefined,
            18,
          );
          this.dampPart(rig.leftArm, dt, undefined, [0.12 * env, 0, 0], undefined, 12);
          this.dampPart(rig.leftLeg, dt);
          this.dampPart(rig.rightLeg, dt);
          animateEars('wave', 0.9, Math.sin(at * 8) * env);
        } else if (isBird) {
          // Proud cheerful bird wing-flap greeting wave!
          const wingWave = (0.78 + waveOsc * 0.42) * env;
          this.dampPart(rig.body, dt, undefined, [-0.06 * env, 0, Math.sin(at * 6) * 0.06 * env], undefined, 14);
          this.dampPart(rig.head, dt, undefined, [-0.08 * env, 0.12 * env, 0.14 * env], undefined, 14);
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, -wingWave * 0.72], undefined, 20);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, wingWave], undefined, 20);
          this.dampPart(rig.leftLeg, dt);
          this.dampPart(rig.rightLeg, dt);
        } else {
          const rightWaveLift = isAutoRigged
            ? THREE.MathUtils.clamp(0.42 - rightRestAngle, 0.72, 1.65)
            : 2.25;
          const rightWaveAmp = isAutoRigged ? 0.34 : 0.38;
          this.dampPart(rig.body, dt, undefined, [0, -0.08 * env, -0.08 * env], undefined, 14);
          this.dampPart(rig.head, dt, undefined, [-0.05 * env, 0.1 * env, 0.14 * env], undefined, 14);
          this.dampPart(
            rig.rightArm,
            dt,
            undefined,
            [
              (isAutoRigged ? -0.22 : -0.25) * env,
              0,
              (rightWaveLift + waveOsc * rightWaveAmp) * env + rightRelaxZ * (1 - env),
            ],
            undefined,
            18,
          );
          this.dampPart(
            rig.leftArm,
            dt,
            undefined,
            [0, 0, leftRelaxZ - 0.15 * env],
            undefined,
            12,
          );
          this.dampPart(rig.leftLeg, dt);
          this.dampPart(rig.rightLeg, dt);
          animateEars('wave', 0.8, env);
        }

        this.dampPart(rig.tail, dt, undefined, [0, Math.sin(at * 12) * 0.42 * env, 0], undefined, 16);
        animateExtraParts('wave', env);

        if (at >= dur) {
          this.action = 'idle';
          this.actionElapsed = 0;
          this.syncGlbClip('idle');
          this.onActionEnd?.('idle');
        }
        break;
      }

      case 'sleep': {
        const slowBreath = Math.sin(t * 1.45);
        rootY = rig.baseY - 0.1;
        rootScaleY = 0.92 + slowBreath * 0.035;
        rootScaleX = 1.05 - slowBreath * 0.025;
        rootScaleZ = 1.05 - slowBreath * 0.025;

        this.dampPart(rig.body, dt, [0, -0.08, 0], [0.14, 0, 0.06], undefined, 6);
        this.dampPart(rig.head, dt, undefined, [0.24 + slowBreath * 0.04, 0.06, 0.2], undefined, 6);
        if (isQuadruped) {
          this.dampPart(rig.leftArm, dt, undefined, [0.45, 0, 0], undefined, 6);
          this.dampPart(rig.rightArm, dt, undefined, [0.45, 0, 0], undefined, 6);
          this.dampPart(rig.leftLeg, dt, undefined, [-0.4, 0, 0], undefined, 6);
          this.dampPart(rig.rightLeg, dt, undefined, [-0.4, 0, 0], undefined, 6);
        } else if (isBird) {
          // Wings tucked snugly against body while sleeping
          this.dampPart(rig.leftArm, dt, undefined, [0.06, 0, 0.08], undefined, 6);
          this.dampPart(rig.rightArm, dt, undefined, [0.06, 0, -0.08], undefined, 6);
          this.dampPart(rig.leftLeg, dt);
          this.dampPart(rig.rightLeg, dt);
        } else {
          const sleepArmX = isAutoRigged ? 0.16 : 0.35;
          const sleepArmZ = isAutoRigged ? 0.1 : 0.18;
          const sleepLegX = isAutoRigged ? -0.12 : -0.25;
          this.dampPart(rig.leftArm, dt, undefined, [sleepArmX, 0, sleepArmZ], undefined, 6);
          this.dampPart(rig.rightArm, dt, undefined, [sleepArmX, 0, -sleepArmZ], undefined, 6);
          this.dampPart(rig.leftLeg, dt, undefined, [sleepLegX, 0, 0], undefined, 6);
          this.dampPart(rig.rightLeg, dt, undefined, [sleepLegX, 0, 0], undefined, 6);
        }
        this.dampPart(rig.tail, dt, undefined, [0, Math.sin(t * 0.9) * 0.06, 0], undefined, 6);
        animateEars('sleep');
        animateExtraParts('sleep');

        this.sleepBubbleTimer += dt;
        if (this.sleepBubbleTimer >= 1.35) {
          this.sleepBubbleTimer = 0;
          this.spawnBurst(0.28, 1.55, 0.15, 2, true);
        }
        break;
      }

      case 'tapReact': {
        const dur = 1.05;
        const p = Math.min(1, at / dur);
        const hop = Math.sin(p * Math.PI);
        const wiggle = Math.sin(p * Math.PI * 4) * (1 - p);

        rootY = rig.baseY + hop * 0.58;
        rootRotY = THREE.MathUtils.smootherstep(p, 0, 1) * Math.PI * 2;
        rootRotZ = wiggle * 0.22;
        rootScaleY = 1 + hop * 0.12;
        rootScaleX = 1 - hop * 0.07;
        rootScaleZ = 1 - hop * 0.07;

        this.dampPart(rig.body, dt, undefined, [0, 0, wiggle * 0.12], undefined, 18);
        this.dampPart(rig.head, dt, undefined, [-0.15 * hop, 0, -wiggle * 0.18], undefined, 18);
        if (isQuadruped) {
          this.dampPart(rig.leftArm, dt, undefined, [-0.45 * hop, 0, 0], undefined, 18);
          this.dampPart(rig.rightArm, dt, undefined, [-0.45 * hop, 0, 0], undefined, 18);
          this.dampPart(rig.leftLeg, dt, undefined, [0.38 * hop, 0, 0], undefined, 18);
          this.dampPart(rig.rightLeg, dt, undefined, [0.38 * hop, 0, 0], undefined, 18);
        } else if (isBird) {
          // Super-happy rapid wing flutter during tapReact!
          const rapidFlap = (0.65 + Math.sin(at * 28) * 0.55) * hop;
          this.dampPart(rig.leftArm, dt, undefined, [0, 0, -rapidFlap], undefined, 24);
          this.dampPart(rig.rightArm, dt, undefined, [0, 0, rapidFlap], undefined, 24);
          this.dampPart(rig.leftLeg, dt, undefined, [0.3 * hop, 0, 0], undefined, 18);
          this.dampPart(rig.rightLeg, dt, undefined, [0.3 * hop, 0, 0], undefined, 18);
        } else {
          const leftTapZ = isAutoRigged
            ? THREE.MathUtils.clamp(0.42 - leftRestAngle, 0.55, 1.48)
            : 1.65;
          const rightTapZ = isAutoRigged
            ? THREE.MathUtils.clamp(0.42 - rightRestAngle, 0.55, 1.48)
            : 1.65;
          const tapLegX = isAutoRigged ? 0.24 : 0.3;
          this.dampPart(
            rig.leftArm,
            dt,
            undefined,
            [0, 0, -leftTapZ * hop + leftRelaxZ * (1 - hop)],
            undefined,
            18,
          );
          this.dampPart(
            rig.rightArm,
            dt,
            undefined,
            [0, 0, rightTapZ * hop + rightRelaxZ * (1 - hop)],
            undefined,
            18,
          );
          this.dampPart(rig.leftLeg, dt, undefined, [tapLegX * hop, 0, 0], undefined, 18);
          this.dampPart(rig.rightLeg, dt, undefined, [-tapLegX * hop, 0, 0], undefined, 18);
        }
        this.dampPart(rig.tail, dt, undefined, [0, Math.sin(at * 22) * 0.55, 0], undefined, 20);
        animateEars('tapReact', 1.3, Math.sin(at * 14) * hop);
        animateExtraParts('tapReact', hop, p * Math.PI * 2);

        if (at >= dur) {
          this.action = 'idle';
          this.actionElapsed = 0;
          rig.root.rotation.y = 0;
          this.syncGlbClip('idle');
          this.onActionEnd?.('idle');
        }
        break;
      }
    }

    // Apply blink/sleep scale to eyes
    rig.eyes?.forEach((eye) => {
      const rest = this.restMap.get(eye);
      if (!rest) return;
      eye.scale.y = THREE.MathUtils.damp(eye.scale.y, rest.scale.y * eyeScaleY, 22, dt);
    });

    // Apply smooth damped root transform
    const finalScale = this.baseRootScale * popScale;
    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, rootY, 16, dt);
    rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, rootRotZ, 14, dt);
    if (this.action === 'tapReact') {
      rig.root.rotation.y = rootRotY;
    } else {
      rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, rootRotY, 12, dt);
    }
    rig.root.scale.set(
      finalScale * rootScaleX,
      finalScale * rootScaleY,
      finalScale * rootScaleZ,
    );

    return Math.max(0, rig.root.position.y - rig.baseY);
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.lifetime) {
        this.particleGroup.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.age / p.lifetime;
      p.vel.y -= 1.35 * dt; // Gentle gravity float
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      // Pop in fast, then gracefully shrink away
      const scaleCurve =
        progress < 0.2
          ? progress / 0.2
          : Math.max(0, 1 - (progress - 0.2) / 0.8);
      p.mesh.scale.setScalar(Math.max(0.001, p.baseScale * scaleCurve));
    }
  }

  public dispose() {
    for (const p of this.particles) {
      this.particleGroup.remove(p.mesh);
    }
    this.particles = [];
    this.heartGeo.dispose();
    this.starGeo.dispose();
    this.particleMats.forEach((m) => m.dispose());
  }
}
