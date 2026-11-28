import * as THREE from 'three';
import {
  createCelStandardMaterial,
  setMaterialCelEnabled,
  updateMaterialCelDayNight,
} from './celMaterial';
import type { DayNightSample } from './dayNight';
import {
  type BramblesHeightfield,
  type BramblesMapData,
  type MapMarker,
  tileCenterX,
  tileCenterZ,
  worldToLocal,
} from './types';

export interface OverlaysHandle {
  group: THREE.Group;
  setCelShading(enabled: boolean): void;
  setDayNightSample(sample: DayNightSample): void;
  setRaysVisible(visible: boolean): void;
  setDebugRingsVisible(visible: boolean): void;
  update(elapsedSec: number): void;
  dispose(): void;
}

const LASER_CORE_RADIUS = 0.09;
const LASER_HALO_RADIUS = 0.24;
const LASER_ELEVATION_OFFSET = 0.65;
const ZIPLINE_RADIUS = 0.045;
const ZIPLINE_CURVE_POINTS = 12;
const ZIPLINE_START_ATTACH_H = 1.45;
const ZIPLINE_END_ATTACH_H = 1.15;
const RING_SEGMENTS = 64;
const OVERLAY_SECTOR_SIZE = 64;

interface MergedOverlayBucket {
  positions: number[];
  normals: number[];
}

const tmpPos = new THREE.Vector3();
const tmpNorm = new THREE.Vector3();
const tmpNormalMat = new THREE.Matrix3();
const tmpMatrix = new THREE.Matrix4();
const tmpScaleOne = new THREE.Vector3(1, 1, 1);
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

function getOrCreateOverlayBucket(
  map: Map<string, MergedOverlayBucket>,
  x: number,
  z: number,
): MergedOverlayBucket {
  const sx = Math.floor(x / OVERLAY_SECTOR_SIZE);
  const sz = Math.floor(z / OVERLAY_SECTOR_SIZE);
  const key = `${sx}_${sz}`;
  let bucket = map.get(key);
  if (!bucket) {
    bucket = { positions: [], normals: [] };
    map.set(key, bucket);
  }
  return bucket;
}

function appendTransformedGeometry(
  bucket: MergedOverlayBucket,
  geo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
): void {
  const posAttr = geo.getAttribute('position');
  if (!posAttr) {
    return;
  }
  const normAttr = geo.getAttribute('normal');
  const indexAttr = geo.getIndex();
  tmpNormalMat.getNormalMatrix(matrix);

  const pushVertex = (idx: number): void => {
    tmpPos.fromBufferAttribute(posAttr, idx).applyMatrix4(matrix);
    bucket.positions.push(tmpPos.x, tmpPos.y, tmpPos.z);
    if (normAttr) {
      tmpNorm.fromBufferAttribute(normAttr, idx).applyMatrix3(tmpNormalMat).normalize();
      bucket.normals.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
    } else {
      bucket.normals.push(0, 1, 0);
    }
  };

  if (indexAttr) {
    for (let i = 0; i < indexAttr.count; i++) {
      pushVertex(indexAttr.getX(i));
    }
  } else {
    for (let i = 0; i < posAttr.count; i++) {
      pushVertex(i);
    }
  }
}

function finalizeOverlayBuckets(
  buckets: Map<string, MergedOverlayBucket>,
  parent: THREE.Group,
  material: THREE.Material,
  geometries: THREE.BufferGeometry[],
  options: {
    namePrefix: string;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder?: number;
  },
): void {
  for (const [sectorKey, bucket] of buckets) {
    if (bucket.positions.length === 0) {
      continue;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    geometries.push(geo);

    const mesh = new THREE.Mesh(geo, material);
    mesh.name = `${options.namePrefix}_${sectorKey}`;
    mesh.castShadow = options.castShadow;
    mesh.receiveShadow = options.receiveShadow;
    mesh.frustumCulled = true;
    if (options.renderOrder !== undefined) {
      mesh.renderOrder = options.renderOrder;
    }
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    parent.add(mesh);
  }
}

function clampGrid(val: number, maxExclusive: number): number {
  if (val < 0) {
    return 0;
  }
  if (val >= maxExclusive) {
    return Math.max(0, maxExclusive - 1);
  }
  return val;
}

function sampleClampedGroundY(heightfield: BramblesHeightfield, lx: number, ly: number): number {
  const cx = clampGrid(Math.round(lx), heightfield.width);
  const cy = clampGrid(Math.round(ly), heightfield.height);
  return heightfield.groundYAt(cx, cy);
}

function classifyWardenRingKind(marker: MapMarker): 'watcher_owl' | 'dozing_toad' | null {
  if (marker.kind === 'watcher_owl' || marker.meta.archetype === 'watcher_owl') {
    return 'watcher_owl';
  }
  if (marker.kind === 'dozing_toad' || marker.meta.archetype === 'dozing_toad') {
    return 'dozing_toad';
  }
  return null;
}

/**
 * Builds a terrain-hugging ground torus/ribbon ring mesh around (cx, cz) with radius `radius`
 * so sight/sound rings stay crisp and visible across sloped ramps and stepped bluffs.
 */
function buildTerrainRingGeometry(
  heightfield: BramblesHeightfield,
  cx: number,
  cz: number,
  centerGroundY: number,
  radius: number,
  halfBandWidth: number,
): THREE.BufferGeometry {
  const rInner = Math.max(0.25, radius - halfBandWidth);
  const rOuter = radius + halfBandWidth;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= RING_SEGMENTS; i++) {
    const theta = (i / RING_SEGMENTS) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const ix = cx + cosT * rInner;
    const iz = cz + sinT * rInner;
    const ox = cx + cosT * rOuter;
    const oz = cz + sinT * rOuter;

    const gInner = sampleClampedGroundY(heightfield, ix - 0.5, iz - 0.5);
    const gOuter = sampleClampedGroundY(heightfield, ox - 0.5, oz - 0.5);
    const ringY = Math.max(centerGroundY - 0.15, gInner, gOuter) + 0.065;

    positions.push(ix, ringY, iz, ox, ringY, oz);
    normals.push(0, 1, 0, 0, 1, 0);
  }

  for (let i = 0; i < RING_SEGMENTS; i++) {
    const base = i * 2;
    // CCW when viewed from +Y
    indices.push(base, base + 2, base + 3);
    indices.push(base, base + 3, base + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildBramblesOverlays(
  map: BramblesMapData,
  heightfield: BramblesHeightfield,
): OverlaysHandle {
  const group = new THREE.Group();
  group.name = 'BramblesOverlaysGroup';

  const raysGroup = new THREE.Group();
  raysGroup.name = 'BramblesRaysGroup';
  raysGroup.visible = true;
  raysGroup.matrixAutoUpdate = false;
  raysGroup.updateMatrix();
  group.add(raysGroup);

  const ziplinesGroup = new THREE.Group();
  ziplinesGroup.name = 'BramblesZiplinesGroup';
  ziplinesGroup.visible = true;
  ziplinesGroup.matrixAutoUpdate = false;
  ziplinesGroup.updateMatrix();
  group.add(ziplinesGroup);

  const debugRingsGroup = new THREE.Group();
  debugRingsGroup.name = 'BramblesDebugRingsGroup';
  debugRingsGroup.visible = false;
  debugRingsGroup.matrixAutoUpdate = false;
  debugRingsGroup.updateMatrix();
  group.add(debugRingsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Shared materials
  const laserCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe6,
    transparent: true,
    opacity: 1.0,
  });
  const laserHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffe082,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ziplineRopeMat = createCelStandardMaterial({
    color: 0x9e7e56,
    roughness: 0.84,
    metalness: 0.12,
  });
  const timberPostMat = createCelStandardMaterial({
    color: 0x8c623c,
    roughness: 0.86,
    metalness: 0.04,
  });
  const ironHardwareMat = createCelStandardMaterial({
    color: 0x4b545e,
    roughness: 0.48,
    metalness: 0.52,
  });
  const postShadowMat = new THREE.MeshBasicMaterial({
    color: 0x2b3e58,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const owlRingMat = new THREE.MeshBasicMaterial({
    color: 0xf2be5c,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const toadRingMat = new THREE.MeshBasicMaterial({
    color: 0x8fa8e8,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  materials.push(
    laserCoreMat,
    laserHaloMat,
    ziplineRopeMat,
    timberPostMat,
    ironHardwareMat,
    postShadowMat,
    owlRingMat,
    toadRingMat,
  );

  const upAxis = new THREE.Vector3(0, 1, 0);
  const jointCoreGeo = new THREE.SphereGeometry(LASER_CORE_RADIUS * 1.35, 10, 8);
  const jointHaloGeo = new THREE.SphereGeometry(LASER_HALO_RADIUS * 1.2, 12, 10);

  // Reusable zipline anchor & landing post geometries
  const startPostBodyH = 1.68;
  const endPostBodyH = 1.38;
  const postSink = 0.06;
  const startPostGeo = new THREE.CylinderGeometry(0.085, 0.115, startPostBodyH, 8);
  const endPostGeo = new THREE.CylinderGeometry(0.085, 0.115, endPostBodyH, 8);
  const postPlinthGeo = new THREE.CylinderGeometry(0.155, 0.185, 0.12, 8);
  const postCapGeo = new THREE.ConeGeometry(0.115, 0.13, 8);
  const ironCollarGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.11, 8);
  const pulleyRingGeo = new THREE.TorusGeometry(0.082, 0.024, 6, 12);
  const postShadowGeo = new THREE.CircleGeometry(0.34, 12);
  postShadowGeo.rotateX(-Math.PI / 2);

  geometries.push(
    jointCoreGeo,
    jointHaloGeo,
    startPostGeo,
    endPostGeo,
    postPlinthGeo,
    postCapGeo,
    ironCollarGeo,
    pulleyRingGeo,
    postShadowGeo,
  );

  const placedJointKeys = new Set<string>();
  const placedZiplinePostKeys = new Set<string>();

  // Per-64x64-sector merged overlay buckets so all posts, hardware, ropes & lasers batch cleanly
  const laserCoreBuckets = new Map<string, MergedOverlayBucket>();
  const laserHaloBuckets = new Map<string, MergedOverlayBucket>();
  const ziplineShadowBuckets = new Map<string, MergedOverlayBucket>();
  const ziplineTimberBuckets = new Map<string, MergedOverlayBucket>();
  const ziplineIronBuckets = new Map<string, MergedOverlayBucket>();
  const ziplineRopeBuckets = new Map<string, MergedOverlayBucket>();
  const identityMat = new THREE.Matrix4();

  const emitZiplinePost = (
    lx: number,
    ly: number,
    x: number,
    z: number,
    groundY: number,
    isStart: boolean,
    dirX: number,
    dirZ: number,
  ): { attachX: number; attachY: number; attachZ: number } => {
    const attachH = isStart ? ZIPLINE_START_ATTACH_H : ZIPLINE_END_ATTACH_H;
    const attachY = groundY + attachH;
    const postKey = `${lx},${ly}`;

    if (!placedZiplinePostKeys.has(postKey)) {
      placedZiplinePostKeys.add(postKey);
      const bodyH = isStart ? startPostBodyH : endPostBodyH;
      const bodyGeo = isStart ? startPostGeo : endPostGeo;
      const topY = groundY - postSink + bodyH;

      // Grounded contact shadow disc
      tmpMatrix.makeTranslation(x, groundY + 0.015, z);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineShadowBuckets, x, z),
        postShadowGeo,
        tmpMatrix,
      );

      // Base iron/stone collar plinth
      tmpMatrix.makeTranslation(x, groundY + 0.06, z);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineIronBuckets, x, z),
        postPlinthGeo,
        tmpMatrix,
      );

      // Sturdy timber post planted on groundY
      tmpMatrix.makeTranslation(x, groundY - postSink + bodyH * 0.5, z);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineTimberBuckets, x, z),
        bodyGeo,
        tmpMatrix,
      );

      // Weatherproof conical timber cap
      tmpMatrix.makeTranslation(x, topY + 0.06, z);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineTimberBuckets, x, z),
        postCapGeo,
        tmpMatrix,
      );

      // Dark iron band at rope attachment height
      tmpMatrix.makeTranslation(x, attachY, z);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineIronBuckets, x, z),
        ironCollarGeo,
        tmpMatrix,
      );
    }

    // Directional dark-iron pulley hitch ring facing along the cable span
    const ringOffset = 0.11;
    const attachX = x + dirX * ringOffset;
    const attachZ = z + dirZ * ringOffset;
    tmpEuler.set(0, Math.atan2(-dirZ, dirX), 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(attachX, attachY, attachZ);
    tmpMatrix.compose(tmpPos, tmpQuat, tmpScaleOne);
    appendTransformedGeometry(
      getOrCreateOverlayBucket(ziplineIronBuckets, attachX, attachZ),
      pulleyRingGeo,
      tmpMatrix,
    );

    return { attachX, attachY, attachZ };
  };

  // 1. Sunbeam Lasers & Zipline Cables from map.rays
  for (let i = 0; i < map.rays.length; i++) {
    const ray = map.rays[i];
    if (!ray) {
      continue;
    }

    const p0Local = worldToLocal(map.window, ray.wx0, ray.wy0);
    const p1Local = worldToLocal(map.window, ray.wx1, ray.wy1);

    const x0 = tileCenterX(p0Local.lx);
    const z0 = tileCenterZ(p0Local.ly);
    const x1 = tileCenterX(p1Local.lx);
    const z1 = tileCenterZ(p1Local.ly);

    const g0 = sampleClampedGroundY(heightfield, p0Local.lx, p0Local.ly);
    const g1 = sampleClampedGroundY(heightfield, p1Local.lx, p1Local.ly);

    if (ray.kind === 'laser') {
      const beamY = Math.max(g0, g1) + LASER_ELEVATION_OFFSET;
      const start = new THREE.Vector3(x0, beamY, z0);
      const end = new THREE.Vector3(x1, beamY, z1);
      const delta = end.clone().sub(start);
      const len = delta.length();
      if (len < 1e-3) {
        continue;
      }

      const mid = start.clone().addScaledVector(delta, 0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(upAxis, delta.normalize());

      const coreGeo = new THREE.CylinderGeometry(
        LASER_CORE_RADIUS,
        LASER_CORE_RADIUS,
        len,
        12,
        1,
        false,
      );
      const haloGeo = new THREE.CylinderGeometry(
        LASER_HALO_RADIUS,
        LASER_HALO_RADIUS,
        len,
        16,
        1,
        false,
      );

      tmpMatrix.compose(mid, quat, tmpScaleOne);
      appendTransformedGeometry(
        getOrCreateOverlayBucket(laserCoreBuckets, mid.x, mid.z),
        coreGeo,
        tmpMatrix,
      );
      appendTransformedGeometry(
        getOrCreateOverlayBucket(laserHaloBuckets, mid.x, mid.z),
        haloGeo,
        tmpMatrix,
      );
      coreGeo.dispose();
      haloGeo.dispose();

      // Endpoint sunbeam nodes so right-angle mirror relays join seamlessly
      const endpoints: readonly [THREE.Vector3, THREE.Vector3] = [start, end];
      for (let e = 0; e < endpoints.length; e++) {
        const pt = endpoints[e];
        if (!pt) {
          continue;
        }
        const key = `${pt.x.toFixed(2)},${pt.y.toFixed(2)},${pt.z.toFixed(2)}`;
        if (!placedJointKeys.has(key)) {
          placedJointKeys.add(key);
          tmpMatrix.makeTranslation(pt.x, pt.y, pt.z);
          appendTransformedGeometry(
            getOrCreateOverlayBucket(laserCoreBuckets, pt.x, pt.z),
            jointCoreGeo,
            tmpMatrix,
          );
          appendTransformedGeometry(
            getOrCreateOverlayBucket(laserHaloBuckets, pt.x, pt.z),
            jointHaloGeo,
            tmpMatrix,
          );
        }
      }
    } else if (ray.kind === 'zipline') {
      const horizSpan = Math.hypot(x1 - x0, z1 - z0);
      if (horizSpan < 1e-3) {
        continue;
      }

      const dirX = (x1 - x0) / horizSpan;
      const dirZ = (z1 - z0) / horizSpan;

      const startAnchor = emitZiplinePost(p0Local.lx, p0Local.ly, x0, z0, g0, true, dirX, dirZ);
      const endAnchor = emitZiplinePost(p1Local.lx, p1Local.ly, x1, z1, g1, false, -dirX, -dirZ);

      const sagAmount = Math.min(0.62, Math.max(0.14, horizSpan * 0.022));
      const curvePts: THREE.Vector3[] = [];

      for (let s = 0; s < ZIPLINE_CURVE_POINTS; s++) {
        const t = s / (ZIPLINE_CURVE_POINTS - 1);
        const px = startAnchor.attachX + (endAnchor.attachX - startAnchor.attachX) * t;
        const pz = startAnchor.attachZ + (endAnchor.attachZ - startAnchor.attachZ) * t;
        const linearY = startAnchor.attachY + (endAnchor.attachY - startAnchor.attachY) * t;
        const catenarySag = sagAmount * 4 * t * (1 - t);
        let py = linearY - catenarySag;

        if (s > 0 && s < ZIPLINE_CURVE_POINTS - 1) {
          const underGround = sampleClampedGroundY(heightfield, px - 0.5, pz - 0.5);
          py = Math.max(py, underGround + 0.35);
        }
        curvePts.push(new THREE.Vector3(px, py, pz));
      }

      const curve = new THREE.CatmullRomCurve3(curvePts);
      const tubeGeo = new THREE.TubeGeometry(curve, 28, ZIPLINE_RADIUS, 7, false);
      const midX = (startAnchor.attachX + endAnchor.attachX) * 0.5;
      const midZ = (startAnchor.attachZ + endAnchor.attachZ) * 0.5;
      appendTransformedGeometry(
        getOrCreateOverlayBucket(ziplineRopeBuckets, midX, midZ),
        tubeGeo,
        identityMat,
      );
      tubeGeo.dispose();
    }
  }

  // Finalize per-sector merged laser & zipline meshes (cuts ~10-16 draw calls at 1x down to ~3-4)
  finalizeOverlayBuckets(laserCoreBuckets, raysGroup, laserCoreMat, geometries, {
    namePrefix: 'BramblesLaserCore',
    castShadow: false,
    receiveShadow: false,
  });
  finalizeOverlayBuckets(laserHaloBuckets, raysGroup, laserHaloMat, geometries, {
    namePrefix: 'BramblesLaserHalo',
    castShadow: false,
    receiveShadow: false,
    renderOrder: 2,
  });
  finalizeOverlayBuckets(ziplineShadowBuckets, ziplinesGroup, postShadowMat, geometries, {
    namePrefix: 'BramblesZiplinePostShadows',
    castShadow: false,
    receiveShadow: false,
  });
  finalizeOverlayBuckets(ziplineTimberBuckets, ziplinesGroup, timberPostMat, geometries, {
    namePrefix: 'BramblesZiplinePosts',
    castShadow: true,
    receiveShadow: true,
  });
  finalizeOverlayBuckets(ziplineIronBuckets, ziplinesGroup, ironHardwareMat, geometries, {
    namePrefix: 'BramblesZiplineHardware',
    castShadow: true,
    receiveShadow: true,
  });
  finalizeOverlayBuckets(ziplineRopeBuckets, ziplinesGroup, ziplineRopeMat, geometries, {
    namePrefix: 'BramblesZiplineRopes',
    castShadow: true,
    receiveShadow: true,
  });

  // Dispose prototype template geometries now that all vertices are baked into merged sector meshes
  jointCoreGeo.dispose();
  jointHaloGeo.dispose();
  startPostGeo.dispose();
  endPostGeo.dispose();
  postPlinthGeo.dispose();
  postCapGeo.dispose();
  ironCollarGeo.dispose();
  pulleyRingGeo.dispose();
  postShadowGeo.dispose();
  geometries.splice(0, 9);

  // 2. Toggleable Warden Sight/Sound Rings (default visible = false)
  for (let i = 0; i < map.markers.length; i++) {
    const marker = map.markers[i];
    if (!marker) {
      continue;
    }
    const wardenKind = classifyWardenRingKind(marker);
    if (!wardenKind) {
      continue;
    }

    const defaultRadius = wardenKind === 'watcher_owl' ? 12 : 7;
    const radius =
      typeof marker.meta.radius === 'number' && marker.meta.radius > 0
        ? marker.meta.radius
        : defaultRadius;

    const local = worldToLocal(map.window, marker.wx, marker.wy);
    const cx = tileCenterX(local.lx);
    const cz = tileCenterZ(local.ly);
    const centerGroundY = sampleClampedGroundY(heightfield, local.lx, local.ly);

    const ringGeo = buildTerrainRingGeometry(heightfield, cx, cz, centerGroundY, radius, 0.16);
    geometries.push(ringGeo);

    const ringMesh = new THREE.Mesh(
      ringGeo,
      wardenKind === 'watcher_owl' ? owlRingMat : toadRingMat,
    );
    ringMesh.name = `WardenRing_${marker.id}`;
    ringMesh.castShadow = false;
    ringMesh.receiveShadow = false;
    ringMesh.renderOrder = 1;
    ringMesh.matrixAutoUpdate = false;
    ringMesh.updateMatrix();
    debugRingsGroup.add(ringMesh);
  }

  const sunCoreColor = new THREE.Color(0xfffbe6);
  const sunsetCoreColor = new THREE.Color(0xfff0c2);
  const moonCoreColor = new THREE.Color(0xbfd8ff);
  const sunHaloColor = new THREE.Color(0xffe082);
  const sunsetHaloColor = new THREE.Color(0xffbe66);
  const moonHaloColor = new THREE.Color(0x9bc4ff);

  let currentSunbeamIntensity = 1.0;
  let lastElapsedSec = 0;

  return {
    group,
    setCelShading(enabled: boolean): void {
      setMaterialCelEnabled(ziplineRopeMat, enabled);
      setMaterialCelEnabled(timberPostMat, enabled);
      setMaterialCelEnabled(ironHardwareMat, enabled);
    },
    setDayNightSample(sample: DayNightSample): void {
      updateMaterialCelDayNight(ziplineRopeMat, sample);
      updateMaterialCelDayNight(timberPostMat, sample);
      updateMaterialCelDayNight(ironHardwareMat, sample);
      postShadowMat.opacity = sample.contactShadowOpacity;

      currentSunbeamIntensity = THREE.MathUtils.clamp(sample.sunbeamIntensity, 0, 1.25);
      const moonMix = 1 - THREE.MathUtils.smoothstep(currentSunbeamIntensity, 0.28, 0.68);
      const warmMix =
        sample.phaseLabel === 'Sunset' || sample.phaseLabel === 'Dawn' ? 1 - moonMix : 0;

      laserCoreMat.color
        .copy(sunCoreColor)
        .lerp(sunsetCoreColor, warmMix * 0.75)
        .lerp(moonCoreColor, moonMix);
      laserHaloMat.color
        .copy(sunHaloColor)
        .lerp(sunsetHaloColor, warmMix * 0.8)
        .lerp(moonHaloColor, moonMix);

      laserCoreMat.opacity = THREE.MathUtils.clamp(0.36 + 0.64 * currentSunbeamIntensity, 0.42, 1);
      const pulse = 0.5 + 0.5 * Math.sin(lastElapsedSec * 3.4);
      laserHaloMat.opacity = (0.22 + 0.12 * pulse) * Math.max(0.28, currentSunbeamIntensity);
    },
    setRaysVisible(visible: boolean): void {
      raysGroup.visible = visible;
      ziplinesGroup.visible = visible;
    },
    setDebugRingsVisible(visible: boolean): void {
      debugRingsGroup.visible = visible;
    },
    update(elapsedSec: number): void {
      lastElapsedSec = elapsedSec;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 3.4);
      laserHaloMat.opacity = (0.22 + 0.12 * pulse) * Math.max(0.28, currentSunbeamIntensity);
      if (debugRingsGroup.visible) {
        const ringPulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.2);
        owlRingMat.opacity = 0.34 + 0.14 * ringPulse;
        toadRingMat.opacity = 0.32 + 0.14 * ringPulse;
      }
    },
    dispose(): void {
      for (let i = 0; i < geometries.length; i++) {
        geometries[i]?.dispose();
      }
      for (let i = 0; i < materials.length; i++) {
        materials[i]?.dispose();
      }
    },
  };
}
