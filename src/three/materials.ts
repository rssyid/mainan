import * as THREE from 'three';

/**
 * Shared vinyl-toy material helpers with gentle satin/matte PBR response
 * and reusable procedural shape builders for cute chubby vinyl aesthetics.
 */

export function createVinylMaterial(
  color: THREE.ColorRepresentation,
  options?: {
    roughness?: number;
    metalness?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
  },
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options?.roughness ?? 0.54,
    metalness: options?.metalness ?? 0.03,
    emissive: options?.emissive ?? 0x000000,
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
}

export function createGlossyMaterial(
  color: THREE.ColorRepresentation,
  roughness = 0.14,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.08,
  });
}

export function createMetallicMaterial(
  color: THREE.ColorRepresentation,
  roughness = 0.2,
  metalness = 0.86,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  });
}

/**
 * Creates a cute glossy toy eye with optional white sclera oval and bright catchlight specks.
 * Returned group can be placed directly into rig.eyes[] for blink scaling on Y.
 */
export function createCuteEye(options?: {
  radius?: number;
  scleraWidth?: number;
  scleraHeight?: number;
  pupilColor?: THREE.ColorRepresentation;
  withSclera?: boolean;
  eyelashSide?: 'left' | 'right' | null;
}): THREE.Group {
  const group = new THREE.Group();
  const radius = options?.radius ?? 0.085;
  const withSclera = options?.withSclera ?? true;

  if (withSclera) {
    const sw = options?.scleraWidth ?? radius * 1.45;
    const sh = options?.scleraHeight ?? radius * 1.95;
    const scleraGeo = new THREE.SphereGeometry(1, 20, 16);
    const scleraMat = createGlossyMaterial(0xffffff, 0.22);
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(sw, sh, radius * 0.65);
    group.add(sclera);

    const pupilGeo = new THREE.SphereGeometry(radius * 0.72, 18, 14);
    const pupilMat = createGlossyMaterial(options?.pupilColor ?? 0x16161d, 0.1);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(0.95, 1.12, 0.65);
    pupil.position.set(0, -radius * 0.05, radius * 0.42);
    group.add(pupil);

    const catchGeo = new THREE.SphereGeometry(radius * 0.26, 12, 10);
    const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const catchLight = new THREE.Mesh(catchGeo, catchMat);
    catchLight.position.set(radius * 0.25, radius * 0.28, radius * 0.78);
    group.add(catchLight);

    const catchSmall = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.12, 10, 8),
      catchMat,
    );
    catchSmall.position.set(-radius * 0.18, -radius * 0.2, radius * 0.78);
    group.add(catchSmall);
  } else {
    const pupilGeo = new THREE.SphereGeometry(radius, 18, 14);
    const pupilMat = createGlossyMaterial(options?.pupilColor ?? 0x181820, 0.1);
    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(1, 1.08, 0.78);
    group.add(pupil);

    const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const catchLight = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.32, 10, 8),
      catchMat,
    );
    catchLight.position.set(radius * 0.3, radius * 0.34, radius * 0.65);
    group.add(catchLight);
  }

  if (options?.eyelashSide) {
    const lashMat = createVinylMaterial(0x221b2b, { roughness: 0.4 });
    const dir = options.eyelashSide === 'left' ? -1 : 1;
    const sw = options?.scleraWidth ?? radius * 1.45;
    const sh = options?.scleraHeight ?? radius * 1.95;
    for (let i = 0; i < 2; i++) {
      const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 8), lashMat);
      lash.position.set(dir * (sw * 0.85), sh * (0.45 - i * 0.32), radius * 0.28);
      lash.rotation.z = dir * (-0.65 - i * 0.32);
      group.add(lash);
    }
  }

  return group;
}

/**
 * Smooth rounded rectangular prism (ExtrudeGeometry with generous bevels),
 * centered on X, Y, Z. Ideal for Bluey/Heeler chubby rectangular-rounded bodies.
 */
export function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.18,
  bevelSize = 0.12,
): THREE.ExtrudeGeometry {
  const innerW = Math.max(0.05, width - bevelSize * 2);
  const innerH = Math.max(0.05, height - bevelSize * 2);
  const innerD = Math.max(0.05, depth - bevelSize * 2);
  const r = Math.min(radius, innerW * 0.45, innerH * 0.45);

  const shape = new THREE.Shape();
  const hw = innerW / 2;
  const hh = innerH / 2;

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

export function createCapsuleMesh(
  radius: number,
  length: number,
  material: THREE.Material,
  capSegments = 8,
  radialSegments = 16,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments),
    material,
  );
}

export function createSphereMesh(
  radius: number,
  material: THREE.Material,
  widthSegments = 24,
  heightSegments = 18,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, widthSegments, heightSegments),
    material,
  );
}

export function createCylinderMesh(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  material: THREE.Material,
  radialSegments = 20,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    material,
  );
}

export function createConeMesh(
  radius: number,
  height: number,
  material: THREE.Material,
  radialSegments = 18,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.ConeGeometry(radius, height, radialSegments),
    material,
  );
}

export function createTorusMesh(
  radius: number,
  tube: number,
  material: THREE.Material,
  radialSegments = 14,
  tubularSegments = 32,
  arc = Math.PI * 2,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc),
    material,
  );
}

export function createLatheMesh(
  points: THREE.Vector2[],
  material: THREE.Material,
  segments = 24,
): THREE.Mesh {
  return new THREE.Mesh(new THREE.LatheGeometry(points, segments), material);
}

/**
 * Creates a plump 3D heart geometry for tap particle bursts.
 */
export function createHeartGeometry(scale = 0.18): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.25);
  s.bezierCurveTo(0, 0.25, -0.05, 0.55, -0.35, 0.55);
  s.bezierCurveTo(-0.7, 0.55, -0.7, 0.1, -0.7, 0.1);
  s.bezierCurveTo(-0.7, -0.25, -0.35, -0.58, 0, -0.82);
  s.bezierCurveTo(0.35, -0.58, 0.7, -0.25, 0.7, 0.1);
  s.bezierCurveTo(0.7, 0.1, 0.7, 0.55, 0.35, 0.55);
  s.bezierCurveTo(0.05, 0.55, 0, 0.25, 0, 0.25);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.2,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    curveSegments: 10,
  });
  geo.center();
  geo.scale(scale, scale, scale);
  return geo;
}

/**
 * Creates a plump 5-point 3D star geometry for particles and Sanrio stage decor.
 */
export function createStarGeometry(
  outerRadius = 0.2,
  innerRadius = 0.095,
  depth = 0.06,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: depth * 0.4,
    bevelThickness: depth * 0.4,
  });
  geo.center();
  return geo;
}

/**
 * Creates a soft radial contact shadow disc that grounds characters onto the stage.
 */
export function createSoftContactShadow(radius = 1.05): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(34, 42, 68, 0.36)');
    grad.addColorStop(0.55, 'rgba(34, 42, 68, 0.16)');
    grad.addColorStop(1, 'rgba(34, 42, 68, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  mesh.renderOrder = 1;
  return mesh;
}

export function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
}

export function disposeObject3D(obj: THREE.Object3D) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        std.alphaMap?.dispose();
        mat.dispose();
      }
    }
  });
}
