import * as THREE from 'three';
import type { TempleMaterials } from './models';

export interface SkeletalZenPractitioner {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  skinnedMeshes: THREE.SkinnedMesh[];
  dispose: () => void;
  updateBlendTree: (
    dt: number,
    elapsed: number,
    params: {
      moveSpeedRatio: number; // 0 = idle, 1 = mindful walk, ~1.7 = brisk stride
      isMeditating: boolean;
      turnRate: number; // rad/s yaw velocity for subtle torso banking
      bowTriggerActive: boolean;
      strikeTriggerActive: boolean;
    }
  ) => {
    footstepFired: boolean;
    activeGait: 'idle' | 'walk' | 'run' | 'meditate';
    blendWeights: {
      idle: number;
      walk: number;
      run: number;
      meditate: number;
    };
  };
}

interface SkinWeightRule {
  boneIndices: number[];
  weights: number[];
}

/**
 * Generates a subtle woven linen canvas texture for realistic monastic robes
 */
function createLinenWeaveTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dcdad2';
  ctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, y, 128, 1);
  }
  for (let x = 0; x < 128; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, 0, 1, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function normalizeSkinTuple(
  pairs: { idx: number; w: number }[]
): SkinWeightRule {
  const filtered = pairs.filter((p) => p.w > 0.0001).sort((a, b) => b.w - a.w);
  const top4 = filtered.slice(0, 4);
  while (top4.length < 4) top4.push({ idx: 0, w: 0 });
  const sum = top4.reduce((acc, p) => acc + p.w, 0) || 1;
  return {
    boneIndices: top4.map((p) => p.idx),
    weights: top4.map((p) => p.w / sum),
  };
}

function attachSkinAttributes(
  geo: THREE.BufferGeometry,
  computeRule: (x: number, y: number, z: number) => SkinWeightRule
) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const skinIndices = new Uint16Array(pos.count * 4);
  const skinWeights = new Float32Array(pos.count * 4);

  for (let i = 0; i < pos.count; i++) {
    const rule = computeRule(pos.getX(i), pos.getY(i), pos.getZ(i));
    for (let j = 0; j < 4; j++) {
      skinIndices[i * 4 + j] = rule.boneIndices[j];
      skinWeights[i * 4 + j] = rule.weights[j];
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

/**
 * Helper to create a QuaternionKeyframeTrack from Euler XYZ key poses
 */
function makeEulerQuatTrack(
  boneName: string,
  times: number[],
  eulers: [number, number, number][]
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (let i = 0; i < eulers.length; i++) {
    e.set(eulers[i][0], eulers[i][1], eulers[i][2], 'XYZ');
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

/**
 * Builds the realistic 3D Skeletal Zen Practitioner ('写实禅修行者')
 * with 21 anatomical bones, 5 skinned meshes, bone-attached garments/accessories,
 * and an AnimationMixer Blend Tree (idle breathing <-> walk <-> brisk stride <-> meditate + bow/strike).
 */
export function createSkeletalZenPractitioner(
  mats: TempleMaterials,
  opts: { scale?: number } = {}
): SkeletalZenPractitioner {
  const root = new THREE.Group();
  root.name = 'zen-practitioner-player';
  root.userData.role = '修行者';

  // ---- 1. Hierarchical Skeleton (21 Anatomical Bones) ----
  const bones: THREE.Bone[] = [];
  const boneIndexMap = new Map<string, number>();

  const addBone = (
    name: string,
    parent: THREE.Bone | null,
    x: number,
    y: number,
    z: number
  ): THREE.Bone => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    const idx = bones.length;
    bones.push(b);
    boneIndexMap.set(name, idx);
    return b;
  };

  const bRoot = addBone('ZenRoot', null, 0, 0, 0);
  const bHips = addBone('ZenHips', bRoot, 0, 0.88, 0);
  const bSpine = addBone('ZenSpine', bHips, 0, 0.14, 0);
  const bChest = addBone('ZenChest', bSpine, 0, 0.22, 0);
  // Dedicated ribcage bone prevents breathing scale from distorting neck/head/arms
  const bRibcage = addBone('ZenRibcage', bChest, 0, 0.02, 0);
  const bNeck = addBone('ZenNeck', bChest, 0, 0.20, 0);
  const bHead = addBone('ZenHead', bNeck, 0, 0.11, 0);

  const bLeftShoulder = addBone('ZenLeftShoulder', bChest, 0.125, 0.16, 0);
  const bLeftUpperArm = addBone('ZenLeftUpperArm', bLeftShoulder, 0.095, -0.02, 0);
  const bLeftForearm = addBone('ZenLeftForearm', bLeftUpperArm, 0, -0.26, 0);
  const bLeftHand = addBone('ZenLeftHand', bLeftForearm, 0, -0.23, 0);

  const bRightShoulder = addBone('ZenRightShoulder', bChest, -0.125, 0.16, 0);
  const bRightUpperArm = addBone('ZenRightUpperArm', bRightShoulder, -0.095, -0.02, 0);
  const bRightForearm = addBone('ZenRightForearm', bRightUpperArm, 0, -0.26, 0);
  const bRightHand = addBone('ZenRightHand', bRightForearm, 0, -0.23, 0);

  const bLeftThigh = addBone('ZenLeftThigh', bHips, 0.105, -0.04, 0);
  const bLeftShin = addBone('ZenLeftShin', bLeftThigh, 0, -0.40, 0);
  const bLeftFoot = addBone('ZenLeftFoot', bLeftShin, 0, -0.38, 0);

  const bRightThigh = addBone('ZenRightThigh', bHips, -0.105, -0.04, 0);
  const bRightShin = addBone('ZenRightShin', bRightThigh, 0, -0.40, 0);
  const bRightFoot = addBone('ZenRightFoot', bRightShin, 0, -0.38, 0);

  root.add(bRoot);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const idxOf = (name: string) => boneIndexMap.get(name)!;

  // ---- 2. Authentic Tactile Monastic Materials ----
  const linenTex = createLinenWeaveTexture();
  const outerRobeMat = new THREE.MeshStandardMaterial({
    map: linenTex,
    color: 0x526b62, // Misty pine-jade linen outer Haiqing robe
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const innerTunicMat = new THREE.MeshStandardMaterial({
    map: linenTex,
    color: 0x2d3834, // Deep ink-slate inner garment & trousers
    roughness: 0.9,
    metalness: 0.02,
  });
  const kasayaMat = new THREE.MeshStandardMaterial({
    map: linenTex,
    color: 0xb97b3d, // Aged saffron-ochre draped kasaya
    roughness: 0.78,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x222625,
    roughness: 0.88,
    metalness: 0.04,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xd9d4c8,
    roughness: 0.92,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x232524,
    roughness: 0.85,
    metalness: 0.04,
  });
  const bambooHatMat = new THREE.MeshStandardMaterial({
    color: 0xab905b,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const jadeMat = new THREE.MeshPhysicalMaterial({
    color: 0x6ba892,
    roughness: 0.22,
    metalness: 0.05,
    clearcoat: 0.8,
    clearcoatRoughness: 0.16,
  });

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [
    outerRobeMat,
    innerTunicMat,
    kasayaMat,
    shoeMat,
    soleMat,
    hairMat,
    bambooHatMat,
    jadeMat,
  ];
  const skinnedMeshes: THREE.SkinnedMesh[] = [];

  // ---- 3. Skinned Meshes (Continuous Robe + Sleeves + Trousers) ----

  // 3A. Main Monastic Robe & Skirt (y: 0.25 -> 1.43)
  const robeRadial = 28;
  const robeHeightSegs = 26;
  const robeGeo = new THREE.CylinderGeometry(1, 1, 1.18, robeRadial, robeHeightSegs, true);
  // Shift cylinder from [-0.59, 0.59] to [0.25, 1.43] and sculpt human torso + flared robe profile
  const robePos = robeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < robePos.count; i++) {
    const rawX = robePos.getX(i);
    const rawZ = robePos.getZ(i);
    const y = robePos.getY(i) + 0.84;
    const ang = Math.atan2(rawZ, rawX);

    let rx = 0.2;
    let rz = 0.16;
    if (y < 0.88) {
      // Flared skirt from hem (y=0.25) up to waist (y=0.88)
      const t = (y - 0.25) / 0.63;
      rx = THREE.MathUtils.lerp(0.32, 0.195, Math.pow(t, 0.78));
      rz = THREE.MathUtils.lerp(0.27, 0.145, Math.pow(t, 0.78));
      // Subtle vertical fabric pleat ripples around skirt
      const pleat = Math.sin(ang * 7) * 0.012 * (1 - t);
      rx += pleat;
      rz += pleat;
    } else if (y < 1.28) {
      // Waist (0.88) to chest/shoulders (1.28)
      const t = (y - 0.88) / 0.40;
      rx = THREE.MathUtils.lerp(0.195, 0.225, Math.sin(t * Math.PI * 0.5));
      rz = THREE.MathUtils.lerp(0.145, 0.155, Math.sin(t * Math.PI * 0.5));
    } else {
      // Upper chest (1.28) tapering to collar (1.43)
      const t = (y - 1.28) / 0.15;
      rx = THREE.MathUtils.lerp(0.225, 0.095, t * t);
      rz = THREE.MathUtils.lerp(0.155, 0.09, t * t);
    }

    robePos.setXYZ(i, Math.cos(ang) * rx, y, Math.sin(ang) * rz);
  }
  robeGeo.computeVertexNormals();
  attachSkinAttributes(robeGeo, (x, y, _z) => {
    const pairs: { idx: number; w: number }[] = [];
    if (y >= 1.36) {
      const t = THREE.MathUtils.clamp((y - 1.36) / 0.08, 0, 1);
      pairs.push({ idx: idxOf('ZenChest'), w: 1 - t * 0.7 });
      pairs.push({ idx: idxOf('ZenNeck'), w: t * 0.7 });
    } else if (y >= 1.12) {
      const t = THREE.MathUtils.clamp((y - 1.12) / 0.22, 0, 1);
      pairs.push({ idx: idxOf('ZenSpine'), w: (1 - t) * 0.55 });
      pairs.push({ idx: idxOf('ZenChest'), w: 0.45 + t * 0.25 });
      pairs.push({ idx: idxOf('ZenRibcage'), w: Math.sin(t * Math.PI) * 0.45 });
    } else if (y >= 0.88) {
      const t = THREE.MathUtils.clamp((y - 0.88) / 0.24, 0, 1);
      pairs.push({ idx: idxOf('ZenHips'), w: 1 - t });
      pairs.push({ idx: idxOf('ZenSpine'), w: t });
    } else {
      // Skirt deforms gracefully with legs as practitioner walks/meditates
      const skirtDepth = THREE.MathUtils.clamp((0.88 - y) / 0.63, 0, 1);
      const legShare = skirtDepth * 0.72;
      const sideBlend = THREE.MathUtils.clamp(x / 0.12, -1, 1);
      const leftRatio = (sideBlend + 1) * 0.5;
      pairs.push({ idx: idxOf('ZenHips'), w: 1 - legShare });
      pairs.push({ idx: idxOf('ZenLeftThigh'), w: legShare * leftRatio });
      pairs.push({ idx: idxOf('ZenRightThigh'), w: legShare * (1 - leftRatio) });
    }
    return normalizeSkinTuple(pairs);
  });
  disposableGeos.push(robeGeo);

  const robeSkinned = new THREE.SkinnedMesh(robeGeo, outerRobeMat);
  robeSkinned.castShadow = true;
  robeSkinned.receiveShadow = true;
  robeSkinned.frustumCulled = false;
  robeSkinned.bind(skeleton, robeSkinned.matrixWorld);
  root.add(robeSkinned);
  skinnedMeshes.push(robeSkinned);

  // 3B. Skinned Sleeves (Left & Right)
  const buildSkinnedSleeve = (isLeft: boolean) => {
    const sign = isLeft ? 1 : -1;
    const shoulderX = sign * 0.22;
    const shoulderIdx = idxOf(isLeft ? 'ZenLeftShoulder' : 'ZenRightShoulder');
    const upperIdx = idxOf(isLeft ? 'ZenLeftUpperArm' : 'ZenRightUpperArm');
    const foreIdx = idxOf(isLeft ? 'ZenLeftForearm' : 'ZenRightForearm');

    const geo = new THREE.CylinderGeometry(1, 1, 0.50, 14, 12, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const rawX = pos.getX(i);
      const rawZ = pos.getZ(i);
      const y = pos.getY(i) + 1.15; // [0.90 .. 1.40]
      const ang = Math.atan2(rawZ, rawX);
      const t = (1.40 - y) / 0.50; // 0 at shoulder, 1 at wrist
      // Authentic wide Zen sleeve contour tapering gently at cuff
      const rad =
        t < 0.75
          ? THREE.MathUtils.lerp(0.088, 0.118, t / 0.75)
          : THREE.MathUtils.lerp(0.118, 0.068, (t - 0.75) / 0.25);
      pos.setXYZ(i, shoulderX + Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    }
    geo.computeVertexNormals();
    attachSkinAttributes(geo, (_x, y, _z) => {
      if (y > 1.32) {
        const t = THREE.MathUtils.clamp((1.40 - y) / 0.08, 0, 1);
        return normalizeSkinTuple([
          { idx: shoulderIdx, w: 1 - t * 0.65 },
          { idx: upperIdx, w: t * 0.65 },
        ]);
      }
      if (y >= 1.15) {
        const t = THREE.MathUtils.clamp((1.22 - y) / 0.08, 0, 1);
        return normalizeSkinTuple([
          { idx: upperIdx, w: 1 - t * 0.45 },
          { idx: foreIdx, w: t * 0.45 },
        ]);
      }
      const t = THREE.MathUtils.clamp((1.15 - y) / 0.08, 0, 1);
      return normalizeSkinTuple([
        { idx: upperIdx, w: (1 - t) * 0.55 },
        { idx: foreIdx, w: 0.45 + t * 0.55 },
      ]);
    });
    disposableGeos.push(geo);

    const mesh = new THREE.SkinnedMesh(geo, outerRobeMat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, mesh.matrixWorld);
    root.add(mesh);
    skinnedMeshes.push(mesh);
  };
  buildSkinnedSleeve(true);
  buildSkinnedSleeve(false);

  // 3C. Skinned Legs (Monastic Linen Trousers, y: 0.07 -> 0.85)
  const buildSkinnedLeg = (isLeft: boolean) => {
    const hipX = isLeft ? 0.105 : -0.105;
    const thighIdx = idxOf(isLeft ? 'ZenLeftThigh' : 'ZenRightThigh');
    const shinIdx = idxOf(isLeft ? 'ZenLeftShin' : 'ZenRightShin');
    const footIdx = idxOf(isLeft ? 'ZenLeftFoot' : 'ZenRightFoot');

    const geo = new THREE.CylinderGeometry(1, 1, 0.78, 12, 12, false);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const rawX = pos.getX(i);
      const rawZ = pos.getZ(i);
      const y = pos.getY(i) + 0.46; // [0.07 .. 0.85]
      const ang = Math.atan2(rawZ, rawX);
      const t = (0.85 - y) / 0.78;
      const rad = THREE.MathUtils.lerp(0.098, 0.064, t);
      pos.setXYZ(i, hipX + Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    }
    geo.computeVertexNormals();
    attachSkinAttributes(geo, (_x, y, _z) => {
      if (y > 0.48) {
        return normalizeSkinTuple([{ idx: thighIdx, w: 1 }]);
      }
      if (y >= 0.40) {
        const t = (0.48 - y) / 0.08;
        return normalizeSkinTuple([
          { idx: thighIdx, w: 1 - t },
          { idx: shinIdx, w: t },
        ]);
      }
      if (y >= 0.12) {
        return normalizeSkinTuple([{ idx: shinIdx, w: 1 }]);
      }
      const t = THREE.MathUtils.clamp((0.12 - y) / 0.06, 0, 1);
      return normalizeSkinTuple([
        { idx: shinIdx, w: 1 - t * 0.7 },
        { idx: footIdx, w: t * 0.7 },
      ]);
    });
    disposableGeos.push(geo);

    const mesh = new THREE.SkinnedMesh(geo, innerTunicMat);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.bind(skeleton, mesh.matrixWorld);
    root.add(mesh);
    skinnedMeshes.push(mesh);
  };
  buildSkinnedLeg(true);
  buildSkinnedLeg(false);

  // ---- 4. Bone-Attached Sculptural Garment & Anatomy Details ----

  // 4A. Head, Hair Bun, Collar & Wooden Prayer Necklace (attached to Head/Neck/Chest)
  const headMeshGeo = new THREE.SphereGeometry(0.132, 20, 16);
  headMeshGeo.scale(0.92, 1.08, 0.96);
  disposableGeos.push(headMeshGeo);
  const headMesh = new THREE.Mesh(headMeshGeo, mats.skin);
  headMesh.position.set(0, 0.04, 0);
  headMesh.castShadow = true;
  bHead.add(headMesh);

  // Subtle nose bridge for profile realism
  const noseGeo = new THREE.ConeGeometry(0.022, 0.055, 6);
  disposableGeos.push(noseGeo);
  const nose = new THREE.Mesh(noseGeo, mats.skin);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.02, 0.128);
  bHead.add(nose);

  // Dark hair cap & topknot bun (道冠/发髻)
  const hairCapGeo = new THREE.SphereGeometry(
    0.136,
    18,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56
  );
  hairCapGeo.scale(0.93, 1.06, 0.98);
  disposableGeos.push(hairCapGeo);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.046, -0.012);
  hairCap.rotation.x = -0.18;
  bHead.add(hairCap);

  const topknotGeo = new THREE.SphereGeometry(0.048, 12, 10);
  disposableGeos.push(topknotGeo);
  const topknot = new THREE.Mesh(topknotGeo, hairMat);
  topknot.position.set(0, 0.185, -0.02);
  bHead.add(topknot);

  const hairpinGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6);
  hairpinGeo.rotateZ(Math.PI / 2);
  disposableGeos.push(hairpinGeo);
  const hairpin = new THREE.Mesh(hairpinGeo, mats.agedTimber);
  hairpin.position.set(0, 0.185, -0.02);
  bHead.add(hairpin);

  // Neck & Collar Mala (108-bead rosary around neck/chest)
  const collarGeo = new THREE.TorusGeometry(0.115, 0.02, 8, 22);
  disposableGeos.push(collarGeo);
  const collarTrim = new THREE.Mesh(collarGeo, innerTunicMat);
  collarTrim.rotation.x = Math.PI / 2 + 0.12;
  collarTrim.position.set(0, 0.19, 0.01);
  bChest.add(collarTrim);

  const malaGeo = new THREE.TorusGeometry(0.16, 0.018, 8, 24);
  disposableGeos.push(malaGeo);
  const mala = new THREE.Mesh(malaGeo, mats.agedTimber);
  mala.rotation.x = Math.PI / 2 + 0.36;
  mala.position.set(0, 0.14, 0.03);
  bChest.add(mala);

  // 4B. Draped Diagonal Saffron Kasaya + Bronze Ring + Slung Bamboo Hat (on Chest)
  const kasayaGeo = new THREE.TorusGeometry(0.215, 0.046, 10, 26);
  kasayaGeo.scale(1.08, 1.24, 0.82);
  disposableGeos.push(kasayaGeo);
  const kasayaSash = new THREE.Mesh(kasayaGeo, kasayaMat);
  kasayaSash.position.set(0.01, 0.02, 0.0);
  kasayaSash.rotation.set(Math.PI / 3.1, 0.32, 0.56);
  kasayaSash.castShadow = true;
  bChest.add(kasayaSash);

  const claspGeo = new THREE.TorusGeometry(0.042, 0.011, 8, 16);
  disposableGeos.push(claspGeo);
  const clasp = new THREE.Mesh(claspGeo, mats.goldTrim);
  clasp.position.set(-0.13, 0.12, 0.15);
  clasp.rotation.y = -0.4;
  bChest.add(clasp);

  // Iconic Woven Bamboo Pilgrim Hat slung across upper back (visible in 3rd-person follow cam!)
  const hatConeGeo = new THREE.ConeGeometry(0.32, 0.13, 22, 1, true);
  disposableGeos.push(hatConeGeo);
  const hatMesh = new THREE.Mesh(hatConeGeo, bambooHatMat);
  hatMesh.position.set(0.02, 0.05, -0.21);
  hatMesh.rotation.set(-Math.PI * 0.44, 0.08, -0.14);
  hatMesh.castShadow = true;
  bChest.add(hatMesh);

  const hatCrownGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.05, 14);
  disposableGeos.push(hatCrownGeo);
  const hatCrown = new THREE.Mesh(hatCrownGeo, bambooHatMat);
  hatCrown.position.set(0, -0.01, 0);
  hatMesh.add(hatCrown);

  // 4C. Waist Belt, Hanging Sash & Carved Jade Pendant (on Hips)
  const beltGeo = new THREE.CylinderGeometry(0.202, 0.205, 0.065, 22);
  beltGeo.scale(1.0, 1, 0.78);
  disposableGeos.push(beltGeo);
  const belt = new THREE.Mesh(beltGeo, innerTunicMat);
  belt.position.set(0, 0.01, 0);
  bHips.add(belt);

  const sashDropGeo = new THREE.BoxGeometry(0.075, 0.36, 0.018);
  disposableGeos.push(sashDropGeo);
  const frontSashDrop = new THREE.Mesh(sashDropGeo, kasayaMat);
  frontSashDrop.position.set(0.04, -0.17, 0.165);
  frontSashDrop.rotation.x = -0.06;
  bHips.add(frontSashDrop);

  const jadeGeo = new THREE.TorusGeometry(0.032, 0.011, 8, 16);
  disposableGeos.push(jadeGeo);
  const jadePendant = new THREE.Mesh(jadeGeo, jadeMat);
  jadePendant.position.set(-0.15, -0.06, 0.11);
  jadePendant.rotation.y = -0.6;
  bHips.add(jadePendant);

  // 4D. Hands & Wrist Prayer Beads
  const handGeo = new THREE.SphereGeometry(0.048, 10, 8);
  handGeo.scale(0.85, 1.25, 0.72);
  disposableGeos.push(handGeo);
  const leftHandMesh = new THREE.Mesh(handGeo, mats.skin);
  leftHandMesh.position.set(0, -0.03, 0);
  bLeftHand.add(leftHandMesh);

  const rightHandMesh = new THREE.Mesh(handGeo, mats.skin);
  rightHandMesh.position.set(0, -0.03, 0);
  bRightHand.add(rightHandMesh);

  const wristBeadsGeo = new THREE.TorusGeometry(0.045, 0.01, 6, 12);
  wristBeadsGeo.rotateX(Math.PI / 2);
  disposableGeos.push(wristBeadsGeo);
  const wristBeads = new THREE.Mesh(wristBeadsGeo, mats.agedTimber);
  wristBeads.position.set(0, 0.01, 0);
  bLeftHand.add(wristBeads);

  // 4E. Monastic Cloth Shoes (Left & Right Feet)
  const shoeUpperGeo = new THREE.BoxGeometry(0.095, 0.065, 0.21);
  const shoeSoleGeo = new THREE.BoxGeometry(0.102, 0.022, 0.22);
  disposableGeos.push(shoeUpperGeo, shoeSoleGeo);
  [bLeftFoot, bRightFoot].forEach((footBone) => {
    const upper = new THREE.Mesh(shoeUpperGeo, shoeMat);
    upper.position.set(0, -0.022, 0.042);
    upper.castShadow = true;
    footBone.add(upper);

    const sole = new THREE.Mesh(shoeSoleGeo, soleMat);
    sole.position.set(0, -0.052, 0.042);
    footBone.add(sole);
  });

  // Ground contact shadow plane
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  disposableGeos.push(shadowGeo);
  const shadowPlane = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  if (opts.scale) {
    root.scale.setScalar(opts.scale);
  }

  // ---- 5. Skeletal AnimationClips (Idle Breath, Walk, Brisk Stride, Meditate, Bow, Strike) ----

  // 5A. Idle Zen Breathing Clip (4.4s organic diaphragmatic inhale/exhale & micro-sway)
  const idleT = [0, 1.1, 2.2, 3.3, 4.4];
  const idleClip = new THREE.AnimationClip('idle', 4.4, [
    new THREE.VectorKeyframeTrack('ZenHips.position', idleT, [
      0, 0.88, 0,
      0.004, 0.886, 0,
      0, 0.882, 0,
      -0.004, 0.876, 0,
      0, 0.88, 0,
    ]),
    makeEulerQuatTrack('ZenHips', idleT, [
      [0, 0, 0],
      [0, 0.015, 0.008],
      [0, 0, 0],
      [0, -0.015, -0.008],
      [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenSpine', idleT, [
      [0.01, 0, 0],
      [-0.012, -0.01, -0.006],
      [0.005, 0, 0],
      [0.022, 0.01, 0.006],
      [0.01, 0, 0],
    ]),
    makeEulerQuatTrack('ZenChest', idleT, [
      [0.01, 0, 0],
      [-0.028, 0, 0],
      [-0.01, 0, 0],
      [0.02, 0, 0],
      [0.01, 0, 0],
    ]),
    new THREE.VectorKeyframeTrack('ZenRibcage.scale', idleT, [
      1.0, 1.0, 1.0,
      1.032, 1.0, 1.044,
      1.022, 1.0, 1.028,
      0.992, 1.0, 0.99,
      1.0, 1.0, 1.0,
    ]),
    makeEulerQuatTrack('ZenLeftShoulder', idleT, [
      [0, 0, 0],
      [0, 0, 0.032],
      [0, 0, 0.014],
      [0, 0, -0.015],
      [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightShoulder', idleT, [
      [0, 0, 0],
      [0, 0, -0.032],
      [0, 0, -0.014],
      [0, 0, 0.015],
      [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenNeck', idleT, [
      [0.02, 0, 0],
      [-0.015, 0.02, 0],
      [0.01, 0, 0],
      [0.03, -0.02, 0],
      [0.02, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftUpperArm', idleT, [
      [0.04, 0, -0.10],
      [0.02, 0, -0.125],
      [0.035, 0, -0.11],
      [0.055, 0, -0.09],
      [0.04, 0, -0.10],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', idleT, [
      [0.04, 0, 0.10],
      [0.02, 0, 0.125],
      [0.035, 0, 0.11],
      [0.055, 0, 0.09],
      [0.04, 0, 0.10],
    ]),
    makeEulerQuatTrack('ZenLeftForearm', idleT, [
      [-0.24, 0, 0],
      [-0.28, 0, 0],
      [-0.25, 0, 0],
      [-0.21, 0, 0],
      [-0.24, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightForearm', idleT, [
      [-0.24, 0, 0],
      [-0.28, 0, 0],
      [-0.25, 0, 0],
      [-0.21, 0, 0],
      [-0.24, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftThigh', idleT, [
      [0, 0, 0.02], [0, 0, 0.02], [0, 0, 0.02], [0, 0, 0.02], [0, 0, 0.02],
    ]),
    makeEulerQuatTrack('ZenRightThigh', idleT, [
      [0, 0, -0.02], [0, 0, -0.02], [0, 0, -0.02], [0, 0, -0.02], [0, 0, -0.02],
    ]),
    makeEulerQuatTrack('ZenLeftShin', idleT, [
      [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightShin', idleT, [
      [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0], [0.04, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftFoot', idleT, [
      [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightFoot', idleT, [
      [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0], [-0.03, 0, 0],
    ]),
  ]);

  // 5B. Mindful Zen Walk Cycle (1.08s, 5 keyframes: 0, 0.27, 0.54, 0.81, 1.08)
  const walkT = [0, 0.27, 0.54, 0.81, 1.08];
  const walkClip = new THREE.AnimationClip('walk', 1.08, [
    new THREE.VectorKeyframeTrack('ZenHips.position', walkT, [
      0, 0.87, 0,
      0.015, 0.905, 0,
      0, 0.87, 0,
      -0.015, 0.905, 0,
      0, 0.87, 0,
    ]),
    makeEulerQuatTrack('ZenHips', walkT, [
      [0.02, -0.08, -0.02],
      [0.01, 0, 0.025],
      [0.02, 0.08, 0.02],
      [0.01, 0, -0.025],
      [0.02, -0.08, -0.02],
    ]),
    makeEulerQuatTrack('ZenSpine', walkT, [
      [0.05, 0.06, 0.01],
      [0.04, 0, -0.015],
      [0.05, -0.06, -0.01],
      [0.04, 0, 0.015],
      [0.05, 0.06, 0.01],
    ]),
    makeEulerQuatTrack('ZenChest', walkT, [
      [0.03, 0.07, 0],
      [0.02, 0, 0],
      [0.03, -0.07, 0],
      [0.02, 0, 0],
      [0.03, 0.07, 0],
    ]),
    makeEulerQuatTrack('ZenNeck', walkT, [
      [-0.04, -0.04, 0],
      [-0.03, 0, 0],
      [-0.04, 0.04, 0],
      [-0.03, 0, 0],
      [-0.04, -0.04, 0],
    ]),
    // Left leg: forward at t=0, passing under body at t=0.27, push-back at t=0.54, swing forward knee bent at t=0.81
    makeEulerQuatTrack('ZenLeftThigh', walkT, [
      [-0.42, 0, 0.02],
      [0.06, 0, 0.02],
      [0.38, 0, 0.02],
      [-0.24, 0, 0.02],
      [-0.42, 0, 0.02],
    ]),
    makeEulerQuatTrack('ZenLeftShin', walkT, [
      [0.10, 0, 0],
      [0.12, 0, 0],
      [0.24, 0, 0],
      [0.64, 0, 0],
      [0.10, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftFoot', walkT, [
      [-0.14, 0, 0],
      [-0.05, 0, 0],
      [0.24, 0, 0],
      [0.10, 0, 0],
      [-0.14, 0, 0],
    ]),
    // Right leg: opposite phase
    makeEulerQuatTrack('ZenRightThigh', walkT, [
      [0.38, 0, -0.02],
      [-0.24, 0, -0.02],
      [-0.42, 0, -0.02],
      [0.06, 0, -0.02],
      [0.38, 0, -0.02],
    ]),
    makeEulerQuatTrack('ZenRightShin', walkT, [
      [0.24, 0, 0],
      [0.64, 0, 0],
      [0.10, 0, 0],
      [0.12, 0, 0],
      [0.24, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightFoot', walkT, [
      [0.24, 0, 0],
      [0.10, 0, 0],
      [-0.14, 0, 0],
      [-0.05, 0, 0],
      [0.24, 0, 0],
    ]),
    // Arms swing opposite to legs with natural elbow bend
    makeEulerQuatTrack('ZenLeftUpperArm', walkT, [
      [0.32, 0, -0.09],
      [0.04, 0, -0.10],
      [-0.36, 0, -0.09],
      [-0.04, 0, -0.10],
      [0.32, 0, -0.09],
    ]),
    makeEulerQuatTrack('ZenLeftForearm', walkT, [
      [-0.18, 0, 0],
      [-0.26, 0, 0],
      [-0.44, 0, 0],
      [-0.28, 0, 0],
      [-0.18, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', walkT, [
      [-0.36, 0, 0.09],
      [-0.04, 0, 0.10],
      [0.32, 0, 0.09],
      [0.04, 0, 0.10],
      [-0.36, 0, 0.09],
    ]),
    makeEulerQuatTrack('ZenRightForearm', walkT, [
      [-0.44, 0, 0],
      [-0.28, 0, 0],
      [-0.18, 0, 0],
      [-0.26, 0, 0],
      [-0.44, 0, 0],
    ]),
  ]);

  // 5C. Brisk Pilgrim Stride / Jog (0.68s, phase-aligned to walk for seamless blend!)
  const runT = [0, 0.17, 0.34, 0.51, 0.68];
  const runClip = new THREE.AnimationClip('run', 0.68, [
    new THREE.VectorKeyframeTrack('ZenHips.position', runT, [
      0, 0.84, 0,
      0.02, 0.92, 0,
      0, 0.84, 0,
      -0.02, 0.92, 0,
      0, 0.84, 0,
    ]),
    makeEulerQuatTrack('ZenHips', runT, [
      [0.06, -0.12, -0.03],
      [0.04, 0, 0.04],
      [0.06, 0.12, 0.03],
      [0.04, 0, -0.04],
      [0.06, -0.12, -0.03],
    ]),
    makeEulerQuatTrack('ZenSpine', runT, [
      [0.10, 0.09, 0],
      [0.09, 0, -0.02],
      [0.10, -0.09, 0],
      [0.09, 0, 0.02],
      [0.10, 0.09, 0],
    ]),
    makeEulerQuatTrack('ZenChest', runT, [
      [0.08, 0.11, 0],
      [0.07, 0, 0],
      [0.08, -0.11, 0],
      [0.07, 0, 0],
      [0.08, 0.11, 0],
    ]),
    makeEulerQuatTrack('ZenNeck', runT, [
      [-0.10, -0.06, 0],
      [-0.08, 0, 0],
      [-0.10, 0.06, 0],
      [-0.08, 0, 0],
      [-0.10, -0.06, 0],
    ]),
    makeEulerQuatTrack('ZenLeftThigh', runT, [
      [-0.64, 0, 0.02],
      [0.12, 0, 0.02],
      [0.58, 0, 0.02],
      [-0.36, 0, 0.02],
      [-0.64, 0, 0.02],
    ]),
    makeEulerQuatTrack('ZenLeftShin', runT, [
      [0.16, 0, 0],
      [0.24, 0, 0],
      [0.36, 0, 0],
      [0.98, 0, 0],
      [0.16, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftFoot', runT, [
      [-0.18, 0, 0],
      [0.02, 0, 0],
      [0.34, 0, 0],
      [0.12, 0, 0],
      [-0.18, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightThigh', runT, [
      [0.58, 0, -0.02],
      [-0.36, 0, -0.02],
      [-0.64, 0, -0.02],
      [0.12, 0, -0.02],
      [0.58, 0, -0.02],
    ]),
    makeEulerQuatTrack('ZenRightShin', runT, [
      [0.36, 0, 0],
      [0.98, 0, 0],
      [0.16, 0, 0],
      [0.24, 0, 0],
      [0.36, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightFoot', runT, [
      [0.34, 0, 0],
      [0.12, 0, 0],
      [-0.18, 0, 0],
      [0.02, 0, 0],
      [0.34, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftUpperArm', runT, [
      [0.54, 0, -0.11],
      [0.06, 0, -0.12],
      [-0.60, 0, -0.11],
      [-0.08, 0, -0.12],
      [0.54, 0, -0.11],
    ]),
    makeEulerQuatTrack('ZenLeftForearm', runT, [
      [-0.62, 0, 0],
      [-0.78, 0, 0],
      [-0.96, 0, 0],
      [-0.76, 0, 0],
      [-0.62, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', runT, [
      [-0.60, 0, 0.11],
      [-0.08, 0, 0.12],
      [0.54, 0, 0.11],
      [0.06, 0, 0.12],
      [-0.60, 0, 0.11],
    ]),
    makeEulerQuatTrack('ZenRightForearm', runT, [
      [-0.96, 0, 0],
      [-0.76, 0, 0],
      [-0.62, 0, 0],
      [-0.78, 0, 0],
      [-0.96, 0, 0],
    ]),
  ]);

  // 5D. Seated Lotus Meditation Clip (5.0s loop with deep pranayama breathing)
  const medT = [0, 2.5, 5.0];
  const meditateClip = new THREE.AnimationClip('meditate', 5.0, [
    new THREE.VectorKeyframeTrack('ZenHips.position', medT, [
      0, 0.25, 0,
      0, 0.26, 0,
      0, 0.25, 0,
    ]),
    makeEulerQuatTrack('ZenHips', medT, [
      [0, 0, 0], [0, 0, 0], [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenSpine', medT, [
      [-0.02, 0, 0], [-0.04, 0, 0], [-0.02, 0, 0],
    ]),
    makeEulerQuatTrack('ZenChest', medT, [
      [0.02, 0, 0], [-0.02, 0, 0], [0.02, 0, 0],
    ]),
    new THREE.VectorKeyframeTrack('ZenRibcage.scale', medT, [
      1.0, 1.0, 1.0,
      1.042, 1.0, 1.055,
      1.0, 1.0, 1.0,
    ]),
    makeEulerQuatTrack('ZenNeck', medT, [
      [0.06, 0, 0], [0.02, 0, 0], [0.06, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftThigh', medT, [
      [-1.38, -0.48, 0.22], [-1.38, -0.48, 0.22], [-1.38, -0.48, 0.22],
    ]),
    makeEulerQuatTrack('ZenRightThigh', medT, [
      [-1.38, 0.48, -0.22], [-1.38, 0.48, -0.22], [-1.38, 0.48, -0.22],
    ]),
    makeEulerQuatTrack('ZenLeftShin', medT, [
      [1.82, 0, 0.35], [1.82, 0, 0.35], [1.82, 0, 0.35],
    ]),
    makeEulerQuatTrack('ZenRightShin', medT, [
      [1.82, 0, -0.35], [1.82, 0, -0.35], [1.82, 0, -0.35],
    ]),
    makeEulerQuatTrack('ZenLeftUpperArm', medT, [
      [-0.18, 0, -0.18], [-0.20, 0, -0.20], [-0.18, 0, -0.18],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', medT, [
      [-0.18, 0, 0.18], [-0.20, 0, 0.20], [-0.18, 0, 0.18],
    ]),
    makeEulerQuatTrack('ZenLeftForearm', medT, [
      [-0.95, 0, -0.26], [-0.95, 0, -0.26], [-0.95, 0, -0.26],
    ]),
    makeEulerQuatTrack('ZenRightForearm', medT, [
      [-0.95, 0, 0.26], [-0.95, 0, 0.26], [-0.95, 0, 0.26],
    ]),
  ]);

  // 5E. One-shot Anjali Bow Gesture (问讯合十礼, 1.25s)
  const bowT = [0, 0.35, 0.68, 1.25];
  const bowClip = new THREE.AnimationClip('bow', 1.25, [
    makeEulerQuatTrack('ZenSpine', bowT, [
      [0, 0, 0], [0.22, 0, 0], [0.24, 0, 0], [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenChest', bowT, [
      [0, 0, 0], [0.24, 0, 0], [0.26, 0, 0], [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenNeck', bowT, [
      [0, 0, 0], [0.16, 0, 0], [0.18, 0, 0], [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenLeftUpperArm', bowT, [
      [0.04, 0, -0.10], [-0.68, 0.28, -0.05], [-0.68, 0.28, -0.05], [0.04, 0, -0.10],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', bowT, [
      [0.04, 0, 0.10], [-0.68, -0.28, 0.05], [-0.68, -0.28, 0.05], [0.04, 0, 0.10],
    ]),
    makeEulerQuatTrack('ZenLeftForearm', bowT, [
      [-0.24, 0, 0], [-1.35, 0, -0.24], [-1.35, 0, -0.24], [-0.24, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightForearm', bowT, [
      [-0.24, 0, 0], [-1.35, 0, 0.24], [-1.35, 0, 0.24], [-0.24, 0, 0],
    ]),
  ]);

  // 5F. One-shot Woodfish/Bell Strike Gesture (敲木鱼/叩颂钵, 0.38s)
  const strikeT = [0, 0.14, 0.24, 0.38];
  const strikeClip = new THREE.AnimationClip('strike', 0.38, [
    makeEulerQuatTrack('ZenChest', strikeT, [
      [0, 0, 0], [0.06, -0.06, 0], [0.10, 0.04, 0], [0, 0, 0],
    ]),
    makeEulerQuatTrack('ZenRightUpperArm', strikeT, [
      [0.04, 0, 0.10], [-0.95, 0, 0.08], [-0.55, 0, 0.08], [0.04, 0, 0.10],
    ]),
    makeEulerQuatTrack('ZenRightForearm', strikeT, [
      [-0.24, 0, 0], [-0.65, 0, 0], [-0.32, 0, 0], [-0.24, 0, 0],
    ]),
  ]);

  // ---- 6. AnimationMixer & Blend Tree State Machine ----
  const mixer = new THREE.AnimationMixer(root);

  const idleAction = mixer.clipAction(idleClip);
  const walkAction = mixer.clipAction(walkClip);
  const runAction = mixer.clipAction(runClip);
  const meditateAction = mixer.clipAction(meditateClip);
  const bowAction = mixer.clipAction(bowClip);
  const strikeAction = mixer.clipAction(strikeClip);

  [idleAction, walkAction, runAction, meditateAction].forEach((act) => {
    act.setLoop(THREE.LoopRepeat, Infinity);
    act.play();
  });
  idleAction.setEffectiveWeight(1);
  walkAction.setEffectiveWeight(0);
  runAction.setEffectiveWeight(0);
  meditateAction.setEffectiveWeight(0);

  bowAction.setLoop(THREE.LoopOnce, 1);
  bowAction.clampWhenFinished = false;
  bowAction.setEffectiveWeight(0);

  strikeAction.setLoop(THREE.LoopOnce, 1);
  strikeAction.clampWhenFinished = false;
  strikeAction.setEffectiveWeight(0);

  let blendedSpeed = 0;
  let meditateWeight = 0;
  let smoothedTurnBank = 0;
  let prevStepHalf = 0;
  let wasBowActive = false;
  let wasStrikeActive = false;

  const updateBlendTree: SkeletalZenPractitioner['updateBlendTree'] = (
    dt,
    _elapsed,
    {
      moveSpeedRatio,
      isMeditating,
      turnRate,
      bowTriggerActive,
      strikeTriggerActive,
    }
  ) => {
    const targetSpeed = isMeditating ? 0 : THREE.MathUtils.clamp(moveSpeedRatio, 0, 1.8);
    blendedSpeed = THREE.MathUtils.damp(blendedSpeed, targetSpeed, 10.5, dt);
    if (blendedSpeed < 0.008 && targetSpeed === 0) blendedSpeed = 0;

    meditateWeight = THREE.MathUtils.damp(meditateWeight, isMeditating ? 1 : 0, 7.5, dt);
    if (meditateWeight < 0.005 && !isMeditating) meditateWeight = 0;
    const locoTotal = Math.max(0, 1 - meditateWeight);

    let wIdle = 0;
    let wWalk = 0;
    let wRun = 0;

    if (blendedSpeed <= 1.0) {
      const t = blendedSpeed;
      const smoothT = t * t * (3 - 2 * t);
      wIdle = (1 - smoothT) * locoTotal;
      wWalk = smoothT * locoTotal;
      wRun = 0;
    } else {
      const t = THREE.MathUtils.clamp((blendedSpeed - 1.0) / 0.72, 0, 1);
      const smoothT = t * t * (3 - 2 * t);
      wIdle = 0;
      wWalk = (1 - smoothT) * locoTotal;
      wRun = smoothT * locoTotal;
    }

    // Trigger one-shot gestures smoothly over locomotion/idle
    if (bowTriggerActive && !wasBowActive) {
      bowAction.reset();
      bowAction.setEffectiveWeight(1);
      bowAction.play();
    }
    wasBowActive = bowTriggerActive;

    if (strikeTriggerActive && !wasStrikeActive) {
      strikeAction.reset();
      strikeAction.setEffectiveWeight(1);
      strikeAction.play();
    }
    wasStrikeActive = strikeTriggerActive;

    // Synchronize walk <-> run stride phase so feet never snap when pressing/releasing Shift
    if (wWalk > 0.01 && wRun > 0.01) {
      const walkPhase = (walkAction.time % walkClip.duration) / walkClip.duration;
      runAction.time = walkPhase * runClip.duration;
    }

    // Scale playback rate slightly with velocity to prevent foot sliding
    const speedTimeScale =
      blendedSpeed > 0.05
        ? THREE.MathUtils.clamp(0.84 + blendedSpeed * 0.24, 0.78, 1.28)
        : 1.0;
    walkAction.timeScale = speedTimeScale;
    runAction.timeScale = speedTimeScale;

    // Reduce base pose weights cleanly when bow gesture is actively playing
    const bowFactor = bowAction.isRunning()
      ? 1 - Math.sin(THREE.MathUtils.clamp(bowAction.time / bowClip.duration, 0, 1) * Math.PI) * 0.85
      : 1;

    idleAction.setEffectiveWeight(wIdle * bowFactor);
    walkAction.setEffectiveWeight(wWalk * bowFactor);
    runAction.setEffectiveWeight(wRun * bowFactor);
    meditateAction.setEffectiveWeight(meditateWeight * bowFactor);

    mixer.update(dt);

    // Subtle procedural turn banking on Spine & Neck after mixer updates keyframe poses
    const targetBank = isMeditating
      ? 0
      : THREE.MathUtils.clamp(-turnRate * 0.032, -0.14, 0.14);
    smoothedTurnBank = THREE.MathUtils.damp(smoothedTurnBank, targetBank, 9.0, dt);
    if (Math.abs(smoothedTurnBank) > 0.001) {
      bSpine.rotation.z += smoothedTurnBank;
      bHead.rotation.y += THREE.MathUtils.clamp(turnRate * 0.045, -0.22, 0.22);
    }

    // Detect synced footstep contact from active walk/run phase
    let footstepFired = false;
    if (wWalk + wRun > 0.36 && !isMeditating) {
      const normPhase =
        wRun >= wWalk
          ? (runAction.time % runClip.duration) / runClip.duration
          : (walkAction.time % walkClip.duration) / walkClip.duration;
      const stepHalf = Math.floor(((normPhase + 0.06) % 1) * 2);
      if (stepHalf !== prevStepHalf) {
        prevStepHalf = stepHalf;
        footstepFired = true;
      }
    }

    const activeGait: 'idle' | 'walk' | 'run' | 'meditate' = isMeditating
      ? 'meditate'
      : wRun > 0.45
        ? 'run'
        : wWalk > 0.25
          ? 'walk'
          : 'idle';

    return {
      footstepFired,
      activeGait,
      blendWeights: {
        idle: wIdle,
        walk: wWalk,
        run: wRun,
        meditate: meditateWeight,
      },
    };
  };

  const dispose = () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    linenTex.dispose();
  };

  return {
    root,
    skeleton,
    mixer,
    skinnedMeshes,
    dispose,
    updateBlendTree,
  };
}
