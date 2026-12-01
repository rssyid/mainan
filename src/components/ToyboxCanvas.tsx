import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CharacterCategory,
  CharacterDefinition,
  CharacterRig,
  ToyAction,
} from '../types/character';
import { ToyAnimationEngine } from '../three/animationEngine';
import { createSoftContactShadow, disposeObject3D } from '../three/materials';
import { buildStage, type StageInstance } from '../three/stages';

interface ToyboxCanvasProps {
  character: CharacterDefinition | null;
  rigVersion?: number;
  stageCategory: CharacterCategory;
  action: ToyAction;
  actionNonce: number;
  resetCameraNonce: number;
  paused?: boolean;
  onCharacterTap: () => void;
  onActionComplete: (next: ToyAction) => void;
}

function isObjectChainVisible(obj: THREE.Object3D): boolean {
  let cursor: THREE.Object3D | null = obj;
  while (cursor) {
    if (!cursor.visible) return false;
    cursor = cursor.parent;
  }
  return true;
}

const _pointerNdc = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getDefaultCameraFraming(width: number, height: number) {
  const aspect = width / Math.max(1, height);
  const isPortrait = aspect < 0.86;
  if (isPortrait) {
    // Portrait mobile: lift toy cleanly above the floating bottom action bar
    return {
      pos: new THREE.Vector3(0, 2.15, 6.2),
      target: new THREE.Vector3(0, 0.68, 0),
    };
  }
  return {
    pos: new THREE.Vector3(0, 1.95, 4.95),
    target: new THREE.Vector3(0, 0.92, 0),
  };
}

export function ToyboxCanvas({
  character,
  rigVersion = 0,
  stageCategory,
  action,
  actionNonce,
  resetCameraNonce,
  paused = false,
  onCharacterTap,
  onActionComplete,
}: ToyboxCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Refs synced to imperative Three.js controller without recreating WebGL context
  const onTapRef = useRef(onCharacterTap);
  const onActionEndRef = useRef(onActionComplete);
  const pausedRef = useRef(paused);
  onTapRef.current = onCharacterTap;
  onActionEndRef.current = onActionComplete;
  pausedRef.current = paused;

  const sceneApiRef = useRef<{
    setCharacter: (def: CharacterDefinition | null, version: number) => void;
    setStage: (cat: CharacterCategory) => void;
    triggerAction: (act: ToyAction) => void;
    resetCamera: () => void;
  } | null>(null);

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9ee4ff);
    scene.fog = new THREE.Fog(0xbcecff, 12, 28);

    const camera = new THREE.PerspectiveCamera(42, width / Math.max(1, height), 0.1, 60);
    const initialFrame = getDefaultCameraFraming(width, height);
    camera.position.copy(initialFrame.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    // Mandatory studio environment map for soft vinyl sheen & golden bell sparkle
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Bright, soft, studio-warm 3-point lighting
    const hemiLight = new THREE.HemisphereLight(0xfffdf5, 0x99d99c, 0.95);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3dc, 1.38);
    keyLight.position.set(4.5, 8.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    const d = 4.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    // Gentle cool rim light from behind to pop character silhouettes
    const rimLight = new THREE.DirectionalLight(0xdbf0ff, 0.58);
    rimLight.position.set(-4.5, 5.2, -5.0);
    scene.add(rimLight);

    // OrbitControls with safe toddler guardrails
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.85;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.minDistance = 3.2;
    controls.maxDistance = 8.6;
    controls.target.copy(initialFrame.target);
    controls.update();

    let isResettingCamera = false;
    const onControlStart = () => {
      isResettingCamera = false;
    };
    controls.addEventListener('start', onControlStart);

    // Contact shadow plane grounded on the turntable surface
    const contactShadow = createSoftContactShadow(1.08);
    scene.add(contactShadow);

    // Animation engine + 3D particle burst group
    const animEngine = new ToyAnimationEngine((next) => {
      onActionEndRef.current(next);
    });
    scene.add(animEngine.particleGroup);

    let activeStage: StageInstance | null = null;
    let activeRig: CharacterRig | null = null;
    let activeCharId: string | null = null;
    let activeRigVer = -1;

    const mountStage = (cat: CharacterCategory) => {
      if (activeStage && activeStage.category === cat) return;
      if (activeStage) {
        scene.remove(activeStage.root);
        activeStage.dispose();
        activeStage = null;
      }
      const nextStage = buildStage(cat);
      scene.add(nextStage.root);
      scene.background = nextStage.skyColor;
      scene.fog = new THREE.Fog(nextStage.fogColor, nextStage.fogNear, nextStage.fogFar);
      activeStage = nextStage;
    };

    const disposeActiveRig = () => {
      if (!activeRig) return;
      scene.remove(activeRig.root);
      activeRig.disposeExtra?.();
      // GLB clones share geometry/textures with the cached pack; pack.dispose() frees them on replacement/unmount
      if (!activeRig.isGlbRig) {
        disposeObject3D(activeRig.root);
      }
      activeRig = null;
    };

    const mountCharacter = (def: CharacterDefinition | null, version: number) => {
      const nextId = def ? def.id : null;
      if (
        nextId === activeCharId &&
        version === activeRigVer &&
        (activeRig !== null) === (def !== null)
      ) {
        return;
      }
      disposeActiveRig();
      activeCharId = nextId;
      activeRigVer = version;
      if (def) {
        const rig = def.build();
        scene.add(rig.root);
        activeRig = rig;
        animEngine.setRig(rig, true);
        contactShadow.visible = true;
      } else {
        animEngine.setRig(null, false);
        contactShadow.visible = false;
      }
    };

    const triggerResetCamera = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const frame = getDefaultCameraFraming(w, h);
      _targetCamPos.copy(frame.pos);
      _targetLookAt.copy(frame.target);
      isResettingCamera = true;
    };

    sceneApiRef.current = {
      setCharacter: mountCharacter,
      setStage: mountStage,
      triggerAction: (act: ToyAction) => animEngine.setAction(act),
      resetCamera: triggerResetCamera,
    };

    // Initial mount from current props
    mountStage(stageCategory);
    mountCharacter(character, rigVersion);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting tap detection (pointer movement < 10px = tap, >= 10px = orbit drag)
    const raycaster = new THREE.Raycaster();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerActive = false;

    const handlePointerDown = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      pointerActive = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerActive || !e.isPrimary) return;
      pointerActive = false;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist >= 10 || !activeRig) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(activeRig.root, true);
      if (hits.some((h) => isObjectChainVisible(h.object))) {
        onTapRef.current();
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };

    const canvasEl = renderer.domElement;
    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointerup', handlePointerUp);
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    // Responsive resize handling
    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const frame = getDefaultCameraFraming(w, h);
      _targetCamPos.copy(frame.pos);
      _targetLookAt.copy(frame.target);
      isResettingCamera = true;
    };
    window.addEventListener('resize', handleResize);

    // Render loop with software-WebGL pacing discipline
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      if (pausedRef.current) {
        lastTime = now;
        frameId = window.setTimeout(tick, 140);
        return;
      }
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsedTotal += delta;

      // Smooth damped camera reset
      if (isResettingCamera) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 7, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 7, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 7, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 7, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 7, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 7, delta);
        if (
          camera.position.distanceTo(_targetCamPos) < 0.025 &&
          controls.target.distanceTo(_targetLookAt) < 0.025
        ) {
          isResettingCamera = false;
        }
      }

      controls.update();

      // Update stage ambient clouds, stars, butterflies, swaying palms
      activeStage?.update(elapsedTotal, delta);

      // Update character procedural animation & dynamic contact shadow
      const heightOffset = animEngine.update(delta);
      if (contactShadow.visible) {
        const shadowScale = Math.max(0.55, 1 - heightOffset * 0.35);
        contactShadow.scale.setScalar(shadowScale);
        const shadowMat = contactShadow.material as THREE.MeshBasicMaterial;
        shadowMat.opacity = Math.max(0.28, 0.85 - heightOffset * 0.45);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlStart);
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointerup', handlePointerUp);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      animEngine.dispose();
      if (activeStage) {
        scene.remove(activeStage.root);
        activeStage.dispose();
      }
      disposeActiveRig();
      disposeObject3D(contactShadow);
      envTarget.dispose();
      renderer.dispose();
      if (canvasEl.parentElement === container) {
        container.removeChild(canvasEl);
      }
      sceneApiRef.current = null;
    };
    // Intentionally initialize WebGL scene once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync stage changes smoothly without recreating WebGL context
  useEffect(() => {
    sceneApiRef.current?.setStage(stageCategory);
  }, [stageCategory]);

  // Sync character changes smoothly
  useEffect(() => {
    sceneApiRef.current?.setCharacter(character, rigVersion);
  }, [character, rigVersion]);

  // Sync triggered actions
  useEffect(() => {
    if (actionNonce > 0) {
      sceneApiRef.current?.triggerAction(action);
    }
  }, [action, actionNonce]);

  // Sync camera resets
  useEffect(() => {
    if (resetCameraNonce > 0) {
      sceneApiRef.current?.resetCamera();
    }
  }, [resetCameraNonce]);

  return (
    <div className="fixed inset-0 w-full h-full">
      <div
        ref={mountRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
        aria-label="Panggung 3D Kotak Mainan"
      />
      {contextLost && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#e0f4ff] p-6 text-center">
          <div className="rounded-3xl bg-white p-8 shadow-xl max-w-sm">
            <div className="text-5xl mb-3">🧸</div>
            <h2 className="font-display text-2xl font-bold text-[#2b2440] mb-2">
              Sebentar ya!
            </h2>
            <p className="text-sm text-[#5e5575]">
              Panggung 3D sedang bersiap kembali...
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
