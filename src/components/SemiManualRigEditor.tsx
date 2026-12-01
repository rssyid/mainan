import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Check,
  Eye,
  FlipHorizontal2,
  RotateCcw,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  BlueyFacingYaw,
  CharacterRig,
  GlbRigMode,
  ManualRigConfig,
  ToyAction,
  Vec3Tuple,
} from '../types/character';
import { ToyAnimationEngine } from '../three/animationEngine';
import {
  buildGlbCharacterRig,
  estimateClusterRigConfig,
  type ExtractedGlbCluster,
  type ParsedBlueyGlbPack,
} from '../three/glbSplitter';

export interface SemiManualRigSaveResult {
  facingYaw: BlueyFacingYaw;
  rigMode: GlbRigMode;
  rigConfig: ManualRigConfig;
}

interface SemiManualRigEditorProps {
  characterName: string;
  pack: ParsedBlueyGlbPack;
  cluster: ExtractedGlbCluster;
  targetHeight: number;
  initialFacingYaw: BlueyFacingYaw;
  initialRigConfig?: ManualRigConfig;
  onSave: (result: SemiManualRigSaveResult) => void;
  onCancel?: () => void;
}

type PinKey =
  | 'neck'
  | 'hips'
  | 'leftShoulder'
  | 'leftHand'
  | 'rightShoulder'
  | 'rightHand'
  | 'tailBase'
  | 'tailTip';

type PreviewMode = 'edit' | 'wave' | 'dance' | 'jump';

interface PinSpec {
  key: PinKey;
  label: string;
  hint: string;
  color: number;
  hex: string;
}

const PIN_SPECS: PinSpec[] = [
  {
    key: 'neck',
    label: 'Leher',
    hint: 'Letakkan di pangkal leher antara badan dan kepala',
    color: 0xfacc15,
    hex: '#FACC15',
  },
  {
    key: 'hips',
    label: 'Pinggul',
    hint: 'Letakkan di tengah pinggul di atas pangkal kaki',
    color: 0x10b981,
    hex: '#10B981',
  },
  {
    key: 'leftShoulder',
    label: 'Bahu Kiri',
    hint: 'Geser tepat ke pangkal lengan kiri (sisi kiri layar)',
    color: 0x3b82f6,
    hex: '#3B82F6',
  },
  {
    key: 'leftHand',
    label: 'Tangan Kiri',
    hint: 'Geser ke ujung telapak tangan kiri',
    color: 0x0ea5e9,
    hex: '#0EA5E9',
  },
  {
    key: 'rightShoulder',
    label: 'Bahu Kanan',
    hint: 'Geser tepat ke pangkal lengan kanan (sisi kanan layar)',
    color: 0xec4899,
    hex: '#EC4899',
  },
  {
    key: 'rightHand',
    label: 'Tangan Kanan',
    hint: 'Geser ke ujung telapak tangan kanan',
    color: 0xf43f5e,
    hex: '#F43F5E',
  },
  {
    key: 'tailBase',
    label: 'Pangkal Ekor',
    hint: 'Letakkan di pangkal ekor belakang',
    color: 0x8b5cf6,
    hex: '#8B5CF6',
  },
  {
    key: 'tailTip',
    label: 'Ujung Ekor',
    hint: 'Letakkan di ujung ekor belakang',
    color: 0xa855f7,
    hex: '#A855F7',
  },
];

const YAW_OPTIONS: Array<{ value: BlueyFacingYaw; label: string }> = [
  { value: 0, label: '0°' },
  { value: 90, label: '90°' },
  { value: 180, label: '180°' },
  { value: 270, label: '270°' },
];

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

function cloneConfig(cfg: ManualRigConfig): ManualRigConfig {
  return {
    neck: [...cfg.neck],
    hips: [...cfg.hips],
    leftShoulder: [...cfg.leftShoulder],
    leftHand: [...cfg.leftHand],
    rightShoulder: [...cfg.rightShoulder],
    rightHand: [...cfg.rightHand],
    tailBase: [...cfg.tailBase],
    tailTip: [...cfg.tailTip],
    hasTail: cfg.hasTail,
    armRadius: cfg.armRadius,
    armSharpness: cfg.armSharpness,
  };
}

function applyPinMove(
  cfg: ManualRigConfig,
  key: PinKey,
  nextPos: Vec3Tuple,
  symmetry: boolean,
): ManualRigConfig {
  const out = cloneConfig(cfg);
  out[key] = nextPos;
  if (symmetry) {
    if (key === 'leftShoulder') {
      out.rightShoulder = [-nextPos[0], nextPos[1], nextPos[2]];
    } else if (key === 'rightShoulder') {
      out.leftShoulder = [-nextPos[0], nextPos[1], nextPos[2]];
    } else if (key === 'leftHand') {
      out.rightHand = [-nextPos[0], nextPos[1], nextPos[2]];
    } else if (key === 'rightHand') {
      out.leftHand = [-nextPos[0], nextPos[1], nextPos[2]];
    }
  }
  return out;
}

export function SemiManualRigEditor({
  characterName,
  pack,
  cluster,
  targetHeight,
  initialFacingYaw,
  initialRigConfig,
  onSave,
  onCancel,
}: SemiManualRigEditorProps) {
  const [facingYaw, setFacingYaw] = useState<BlueyFacingYaw>(initialFacingYaw);
  const [rigConfig, setRigConfig] = useState<ManualRigConfig>(() =>
    initialRigConfig
      ? cloneConfig(initialRigConfig)
      : estimateClusterRigConfig(pack, cluster, targetHeight, initialFacingYaw),
  );
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [symmetry, setSymmetry] = useState(true);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('edit');
  const [activePin, setActivePin] = useState<PinKey | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const symmetryRef = useRef(symmetry);
  symmetryRef.current = symmetry;
  const previewModeRef = useRef<PreviewMode>(previewMode);
  previewModeRef.current = previewMode;
  const rigConfigRef = useRef<ManualRigConfig>(rigConfig);
  rigConfigRef.current = rigConfig;

  const cameraPresetRef = useRef<((view: 'front' | 'side' | 'back') => void) | null>(null);
  const rebuildRigRef = useRef<
    ((cfg: ManualRigConfig, yaw: BlueyFacingYaw, heatmap: boolean, mode: PreviewMode) => void) | null
  >(null);

  // Sync whenever switching character or cluster inside the same editor mount
  useEffect(() => {
    setFacingYaw(initialFacingYaw);
    setRigConfig(
      initialRigConfig
        ? cloneConfig(initialRigConfig)
        : estimateClusterRigConfig(pack, cluster, targetHeight, initialFacingYaw),
    );
    setPreviewMode('edit');
    setShowHeatmap(true);
    setActivePin(null);
    setSavedNotice(false);
  }, [pack, cluster, targetHeight, initialFacingYaw, initialRigConfig]);

  // Mount dedicated 3D Rig Editor WebGL canvas
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 480;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef5fc);

    const camera = new THREE.PerspectiveCamera(36, width / Math.max(1, height), 0.05, 50);
    const lookY = targetHeight * 0.5;
    const camDist = Math.max(2.9, targetHeight * 2.15);
    camera.position.set(0, lookY + 0.18, camDist);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff9f0, 1.35);
    key.position.set(3.2, 5.5, 4.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdbeafe, 0.72);
    fill.position.set(-3.5, 3.0, -3.5);
    scene.add(fill);

    // Subtle ground turntable disc
    const floorGeo = new THREE.CircleGeometry(Math.max(1.05, targetHeight * 0.72), 40);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.9,
      metalness: 0,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.002;
    scene.add(floorMesh);

    const gridRingGeo = new THREE.RingGeometry(
      Math.max(0.88, targetHeight * 0.6),
      Math.max(0.92, targetHeight * 0.63),
      48,
    );
    const gridRingMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      side: THREE.DoubleSide,
    });
    const gridRing = new THREE.Mesh(gridRingGeo, gridRingMat);
    gridRing.rotation.x = -Math.PI / 2;
    gridRing.position.y = 0.001;
    scene.add(gridRing);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.09;
    controls.enablePan = false;
    controls.minDistance = 1.6;
    controls.maxDistance = 7.5;
    controls.target.set(0, lookY, 0);
    controls.update();

    cameraPresetRef.current = (view) => {
      if (view === 'front') {
        camera.position.set(0, lookY + 0.16, camDist);
      } else if (view === 'side') {
        camera.position.set(camDist, lookY + 0.16, 0);
      } else {
        camera.position.set(0, lookY + 0.16, -camDist);
      }
      controls.target.set(0, lookY, 0);
      controls.update();
    };

    // Pin visuals + invisible hit spheres + connecting bone lines
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const pinRadius = Math.max(0.052, targetHeight * 0.035);
    const pinGeo = new THREE.SphereGeometry(pinRadius, 18, 14);
    const hitGeo = new THREE.SphereGeometry(pinRadius * 2.0, 10, 8);
    const ringGeo = new THREE.SphereGeometry(pinRadius * 1.28, 16, 12);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.92,
      side: THREE.BackSide,
    });
    const hitMat = new THREE.MeshBasicMaterial({
      visible: false,
    });

    const pinMeshes = new Map<PinKey, THREE.Mesh>();
    const pinMats: THREE.MeshBasicMaterial[] = [];
    const hitTargets: THREE.Mesh[] = [];

    for (const spec of PIN_SPECS) {
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        depthTest: false,
        depthWrite: false,
      });
      pinMats.push(mat);

      const sphere = new THREE.Mesh(pinGeo, mat);
      sphere.renderOrder = 1000;
      sphere.userData.pinKey = spec.key;

      const outline = new THREE.Mesh(ringGeo, ringMat);
      outline.renderOrder = 999;
      sphere.add(outline);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.userData.pinKey = spec.key;
      sphere.add(hit);
      hitTargets.push(hit);

      overlayGroup.add(sphere);
      pinMeshes.set(spec.key, sphere);
    }

    // Bone guide lines (6 segments max = 12 vertices)
    const linePositions = new Float32Array(12 * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x1e293b,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.85,
    });
    const boneLines = new THREE.LineSegments(lineGeo, lineMat);
    boneLines.renderOrder = 998;
    boneLines.frustumCulled = false;
    overlayGroup.add(boneLines);

    const syncPinVisuals = (cfg: ManualRigConfig, visible: boolean) => {
      overlayGroup.visible = visible;
      for (const spec of PIN_SPECS) {
        const mesh = pinMeshes.get(spec.key);
        if (!mesh) continue;
        const pos = cfg[spec.key];
        mesh.position.set(pos[0], pos[1], pos[2]);
        const isTailPin = spec.key === 'tailBase' || spec.key === 'tailTip';
        mesh.visible = visible && (!isTailPin || cfg.hasTail);
      }

      const attr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
      const setSeg = (segIdx: number, a: Vec3Tuple, b: Vec3Tuple) => {
        attr.setXYZ(segIdx * 2, a[0], a[1], a[2]);
        attr.setXYZ(segIdx * 2 + 1, b[0], b[1], b[2]);
      };

      setSeg(0, cfg.hips, cfg.neck);
      setSeg(1, cfg.neck, cfg.leftShoulder);
      setSeg(2, cfg.leftShoulder, cfg.leftHand);
      setSeg(3, cfg.neck, cfg.rightShoulder);
      setSeg(4, cfg.rightShoulder, cfg.rightHand);
      if (cfg.hasTail) {
        setSeg(5, cfg.tailBase, cfg.tailTip);
        lineGeo.setDrawRange(0, 12);
      } else {
        lineGeo.setDrawRange(0, 10);
      }
      attr.needsUpdate = true;
    };

    // Character rig + live animation tester
    let activeRig: CharacterRig | null = null;
    let replayTimer = 0;

    const animEngine = new ToyAnimationEngine(() => {
      // Loop wave/jump automatically during testing so parents can inspect hands continuously
      if (previewModeRef.current === 'wave' || previewModeRef.current === 'jump') {
        replayTimer = 0.35;
      }
    });

    const mountRig = (
      cfg: ManualRigConfig,
      yaw: BlueyFacingYaw,
      heatmap: boolean,
      mode: PreviewMode,
    ) => {
      if (activeRig) {
        scene.remove(activeRig.root);
        activeRig.disposeExtra?.();
        activeRig = null;
      }

      const rig = buildGlbCharacterRig(pack, cluster, targetHeight, yaw, {
        rigMode: 'manual',
        rigConfig: cfg,
        heatmap,
      });
      scene.add(rig.root);
      activeRig = rig;
      animEngine.setRig(rig, false);
      replayTimer = 0;

      if (mode !== 'edit') {
        animEngine.setAction(mode as ToyAction);
      }
      syncPinVisuals(cfg, mode === 'edit');
    };

    rebuildRigRef.current = mountRig;
    mountRig(rigConfigRef.current, facingYaw, showHeatmap, previewMode);

    // Raycasted 3D pin dragging on camera-facing plane
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const camDir = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();
    let draggingPin: PinKey | null = null;
    let workingCfg: ManualRigConfig | null = null;

    const getNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!e.isPrimary || previewModeRef.current !== 'edit') return;
      getNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const visibleHits = hitTargets.filter((h) => h.parent?.visible);
      const hits = raycaster.intersectObjects(visibleHits, false);
      if (hits.length === 0) return;

      const pinKey = hits[0].object.userData.pinKey as PinKey | undefined;
      if (!pinKey) return;
      const pinMesh = pinMeshes.get(pinKey);
      if (!pinMesh) return;

      e.stopPropagation();
      draggingPin = pinKey;
      workingCfg = cloneConfig(rigConfigRef.current);
      setActivePin(pinKey);
      controls.enabled = false;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unsupported
      }

      camera.getWorldDirection(camDir);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.clone().negate(), pinMesh.position);
      renderer.domElement.style.cursor = 'grabbing';
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      getNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);

      if (!draggingPin || !workingCfg) {
        if (previewModeRef.current === 'edit') {
          const visibleHits = hitTargets.filter((h) => h.parent?.visible);
          const hover = raycaster.intersectObjects(visibleHits, false);
          renderer.domElement.style.cursor = hover.length > 0 ? 'grab' : 'default';
        }
        return;
      }

      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const limXZ = targetHeight * 1.15;
        const clamped: Vec3Tuple = [
          THREE.MathUtils.clamp(hitPoint.x, -limXZ, limXZ),
          THREE.MathUtils.clamp(hitPoint.y, 0.04, targetHeight * 1.15),
          THREE.MathUtils.clamp(hitPoint.z, -limXZ, limXZ),
        ];
        workingCfg = applyPinMove(workingCfg, draggingPin, clamped, symmetryRef.current);
        syncPinVisuals(workingCfg, true);
      }
    };

    const finishDrag = (e?: PointerEvent) => {
      if (!draggingPin) return;
      const committed = workingCfg;
      draggingPin = null;
      workingCfg = null;
      controls.enabled = true;
      renderer.domElement.style.cursor = 'default';
      if (e) {
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
      }
      if (committed) {
        rigConfigRef.current = committed;
        setRigConfig(committed);
        setSavedNotice(false);
      }
    };

    const canvasEl = renderer.domElement;
    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerup', finishDrag);
    canvasEl.addEventListener('pointercancel', finishDrag);

    const handleResize = () => {
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 420;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      controls.update();

      if (previewModeRef.current !== 'edit') {
        if (replayTimer > 0) {
          replayTimer -= dt;
          if (replayTimer <= 0) {
            animEngine.setAction(previewModeRef.current as ToyAction);
          }
        }
        animEngine.update(dt);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 55);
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
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('pointerup', finishDrag);
      canvasEl.removeEventListener('pointercancel', finishDrag);

      controls.dispose();
      animEngine.dispose();
      if (activeRig) {
        scene.remove(activeRig.root);
        activeRig.disposeExtra?.();
      }
      floorGeo.dispose();
      floorMat.dispose();
      gridRingGeo.dispose();
      gridRingMat.dispose();
      pinGeo.dispose();
      hitGeo.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      hitMat.dispose();
      pinMats.forEach((m) => m.dispose());
      lineGeo.dispose();
      lineMat.dispose();
      renderer.dispose();
      if (canvasEl.parentElement === container) {
        container.removeChild(canvasEl);
      }
      cameraPresetRef.current = null;
      rebuildRigRef.current = null;
    };
    // Recreate WebGL scene only if target pack/cluster/height changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pack, cluster, targetHeight]);

  // Rebuild skinned mesh + heatmap smoothly when pins, sliders, yaw, or previewMode change
  useEffect(() => {
    rebuildRigRef.current?.(rigConfig, facingYaw, showHeatmap, previewMode);
  }, [rigConfig, facingYaw, showHeatmap, previewMode]);

  const handleYawChange = useCallback(
    (nextYaw: BlueyFacingYaw) => {
      setFacingYaw(nextYaw);
      const nextEstimated = estimateClusterRigConfig(pack, cluster, targetHeight, nextYaw);
      setRigConfig(nextEstimated);
      setSavedNotice(false);
    },
    [pack, cluster, targetHeight],
  );

  const handleResetPins = useCallback(() => {
    const fresh = estimateClusterRigConfig(pack, cluster, targetHeight, facingYaw);
    setRigConfig(fresh);
    setPreviewMode('edit');
    setShowHeatmap(true);
    setSavedNotice(false);
  }, [pack, cluster, targetHeight, facingYaw]);

  const handlePreviewSwitch = useCallback((mode: PreviewMode) => {
    setPreviewMode(mode);
    if (mode !== 'edit') {
      // Switch to textured model automatically when testing animations so user sees real arm movement
      setShowHeatmap(false);
    }
  }, []);

  const handleSaveClick = useCallback(() => {
    onSave({
      facingYaw,
      rigMode: 'manual',
      rigConfig: cloneConfig(rigConfig),
    });
    setSavedNotice(true);
  }, [facingYaw, rigConfig, onSave]);

  const activePinSpec = activePin ? PIN_SPECS.find((p) => p.key === activePin) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Interactive 3D Viewport + Live Animation Test Bar */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="relative rounded-3xl overflow-hidden border-2 border-[#CBD5E1] bg-[#EEF5FC] shadow-sm">
          {/* Quick Camera View Buttons */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
            {(
              [
                { id: 'front', label: 'Depan' },
                { id: 'side', label: 'Samping' },
                { id: 'back', label: 'Belakang' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => cameraPresetRef.current?.(cam.id)}
                className="px-3 py-1.5 rounded-xl bg-white/95 text-[#2B2440] text-xs font-bold border border-[#CBD5E1] shadow-xs hover:bg-[#F8FAFC] cursor-pointer"
              >
                {cam.label}
              </button>
            ))}
          </div>

          {/* Active Joint Guidance Banner */}
          <div className="absolute top-3 left-3 z-10 max-w-[65%] rounded-2xl bg-white/95 border border-[#CBD5E1] px-3 py-1.5 shadow-xs">
            {previewMode === 'edit' ? (
              <p className="text-xs text-[#334155] leading-snug">
                {activePinSpec ? (
                  <>
                    <strong className="text-[#0F172A]">{activePinSpec.label}:</strong>{' '}
                    {activePinSpec.hint}
                  </>
                ) : (
                  <>
                    <strong className="text-[#0F172A]">Mode Edit Sendi:</strong> Tarik bola
                    sendi 3D ke bahu &amp; ujung tangan <strong>{characterName}</strong>.
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs text-[#0369A1] font-semibold">
                Tes gerak aktif — putar kamera untuk cek kelenturan lengan!
              </p>
            )}
          </div>

          {/* 3D Canvas Container */}
          <div
            ref={viewportRef}
            className="w-full h-[320px] sm:h-[390px] lg:h-[430px] select-none"
            aria-label={`Editor Rig 3D ${characterName}`}
          />
        </div>

        {/* Live Animation Test Bar */}
        <div className="rounded-2xl bg-white border-2 border-[#E2E8F0] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-bold text-[#475569]">
              Tes Gerak Langsung sebelum Simpan:
            </span>
            <button
              type="button"
              onClick={() => setShowHeatmap((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                showHeatmap
                  ? 'bg-[#EDE9FE] text-[#5B21B6] border-[#C4B5FD]'
                  : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showHeatmap ? 'Warna Area: Aktif' : 'Warna Area: Mati'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { id: 'edit', label: 'Edit Sendi', emoji: '🎯' },
                { id: 'wave', label: 'Melambai', emoji: '👋' },
                { id: 'dance', label: 'Menari', emoji: '🎵' },
                { id: 'jump', label: 'Lompat', emoji: '🦘' },
              ] as const
            ).map((btn) => {
              const active = previewMode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handlePreviewSwitch(btn.id)}
                  className={`flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-2xl font-display text-sm font-bold border-2 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#0284C7] text-white border-[#0369A1] shadow-[0_3px_0_#0369A1]'
                      : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <span aria-hidden="true">{btn.emoji}</span>
                  <span>{btn.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Heatmap Color Legend */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569]">
          <span className="font-bold text-[#1E293B]">Warna Heatmap:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#3B82F6] inline-block" /> Tangan Kiri
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#EC4899] inline-block" /> Tangan Kanan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#FACC15] inline-block" /> Kepala
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#10B981] inline-block" /> Kaki
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#8B5CF6] inline-block" /> Ekor
          </span>
        </div>
      </div>

      {/* Right: Controls Panel */}
      <div className="lg:col-span-5 flex flex-col gap-3.5 rounded-3xl bg-white border-2 border-[#E2E8F0] p-4 sm:p-5">
        <div>
          <h3 className="font-display text-lg font-bold text-[#2B2440] flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[#0284C7]" />
            <span>Pengaturan Sendi {characterName}</span>
          </h3>
          <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
            Pastikan warna <strong>Biru</strong> &amp; <strong>Pink</strong> menutupi seluruh
            lengan hingga ujung tangan, tanpa mengenai badan. Lalu klik <strong>Melambai</strong>{' '}
            untuk mengecek gerakannya.
          </p>
        </div>

        {/* Facing Yaw Selector */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
          <div className="text-xs font-bold text-[#334155] mb-2">
            Arah Hadap Depan (Jika karakter menghadap samping/belakang)
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {YAW_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleYawChange(opt.value)}
                className={`min-h-[38px] rounded-xl text-xs font-bold border cursor-pointer ${
                  facingYaw === opt.value
                    ? 'bg-[#0284C7] text-white border-[#0369A1]'
                    : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Symmetry & Tail Toggles */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSymmetry((s) => !s)}
            className={`flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-2xl text-xs font-bold border-2 cursor-pointer ${
              symmetry
                ? 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]'
                : 'bg-white text-[#475569] border-[#E2E8F0]'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" />
            <span>Simetri Lengan: {symmetry ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRigConfig((prev) => ({ ...prev, hasTail: !prev.hasTail }));
              setSavedNotice(false);
            }}
            className={`flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-2xl text-xs font-bold border-2 cursor-pointer ${
              rigConfig.hasTail
                ? 'bg-[#F3E8FF] text-[#6D28D9] border-[#C4B5FD]'
                : 'bg-white text-[#475569] border-[#E2E8F0]'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Tulang Ekor: {rigConfig.hasTail ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Arm Radius & Sharpness Sliders */}
        <div className="space-y-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-[#334155] mb-1">
              <label htmlFor="arm-radius-slider">Ketebalan Area Lengan</label>
              <span className="text-[#0284C7]">{Math.round(rigConfig.armRadius * 100)} cm</span>
            </div>
            <input
              id="arm-radius-slider"
              type="range"
              min={0.06}
              max={0.38}
              step={0.01}
              value={rigConfig.armRadius}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setRigConfig((prev) => ({ ...prev, armRadius: val }));
                setSavedNotice(false);
              }}
              className="w-full accent-[#0284C7] cursor-pointer"
            />
            <p className="text-[11px] text-[#64748B]">
              Besarkan jika jari/lengan kurang terwarnai; kecilkan jika dada ikut tertarik.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold text-[#334155] mb-1">
              <label htmlFor="arm-sharpness-slider">Ketegasan Pisah Lengan &amp; Badan</label>
              <span className="text-[#0284C7]">{rigConfig.armSharpness.toFixed(1)}</span>
            </div>
            <input
              id="arm-sharpness-slider"
              type="range"
              min={2.4}
              max={8.2}
              step={0.2}
              value={rigConfig.armSharpness}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                setRigConfig((prev) => ({ ...prev, armSharpness: val }));
                setSavedNotice(false);
              }}
              className="w-full accent-[#0284C7] cursor-pointer"
            />
            <p className="text-[11px] text-[#64748B]">
              Nilai tinggi membuat batas bahu lebih tegas saat melambai.
            </p>
          </div>
        </div>

        {/* Reset + Save Action Row */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleResetPins}
            className="flex items-center justify-center gap-1.5 min-h-[48px] px-4 rounded-2xl bg-[#F1F5F9] text-[#334155] font-display text-sm font-bold border border-[#CBD5E1] hover:bg-[#E2E8F0] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Sendi</span>
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            className="flex-1 flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-2xl bg-[#10B981] text-white font-display text-base font-bold shadow-[0_4px_0_#059669] hover:bg-[#0EA571] cursor-pointer"
          >
            <Check className="w-5 h-5 stroke-[2.8]" />
            <span>Simpan Rig 3D</span>
          </button>
        </div>

        {savedNotice && (
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7] px-3.5 py-2 text-xs font-bold text-[#047857] text-center">
            Rig 3D {characterName} tersimpan! Mainan langsung memakai sendi baru ini di panggung.
          </div>
        )}

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-[#64748B] hover:text-[#334155] text-center py-1 cursor-pointer"
          >
            Kembali ke Daftar Model
          </button>
        )}
      </div>
    </div>
  );
}
