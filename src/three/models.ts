import * as THREE from 'three';
import { createContactShadowTexture, getTerrainHeight } from './terrain';

export interface TempleMaterials {
  stone: THREE.MeshStandardMaterial;
  darkStone: THREE.MeshStandardMaterial;
  lacquerWood: THREE.MeshStandardMaterial;
  agedTimber: THREE.MeshStandardMaterial;
  roofTile: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  paperGlow: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  monkRobe: THREE.MeshStandardMaterial;
  kasaya: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
}

export function createTempleMaterials(
  stoneTex: THREE.CanvasTexture,
  woodTex: THREE.CanvasTexture
): TempleMaterials {
  return {
    stone: new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: 0xc2beb4,
      roughness: 0.88,
      metalness: 0.04,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      color: 0x454946,
      roughness: 0.9,
      metalness: 0.08,
    }),
    lacquerWood: new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x7c2b21,
      roughness: 0.42,
      metalness: 0.08,
    }),
    agedTimber: new THREE.MeshStandardMaterial({
      color: 0x4a3528,
      roughness: 0.82,
      metalness: 0.04,
    }),
    roofTile: new THREE.MeshStandardMaterial({
      color: 0x262c2e,
      roughness: 0.48,
      metalness: 0.24,
    }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xd4a957,
      roughness: 0.28,
      metalness: 0.86,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0x7a6544,
      roughness: 0.34,
      metalness: 0.85,
    }),
    paperGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4b0,
      emissive: 0xffaa44,
      emissiveIntensity: 1.4,
      roughness: 0.6,
      metalness: 0.0,
    }),
    sand: new THREE.MeshStandardMaterial({
      color: 0xc9c2b2,
      roughness: 0.95,
      metalness: 0.0,
    }),
    monkRobe: new THREE.MeshStandardMaterial({
      color: 0x47534e,
      roughness: 0.86,
      metalness: 0.02,
    }),
    kasaya: new THREE.MeshStandardMaterial({
      color: 0xb08245,
      roughness: 0.78,
      metalness: 0.05,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xe3c3a4,
      roughness: 0.72,
      metalness: 0.0,
    }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  };
}

function addContactShadow(
  group: THREE.Group,
  mat: THREE.MeshBasicMaterial,
  radius: number
) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.025;
  group.add(plane);
}

/**
 * Helper to create a curved Chinese hip-and-gable roof tier (歇山顶)
 */
function buildChineseRoof(
  width: number,
  depth: number,
  height: number,
  mats: TempleMaterials
): THREE.Group {
  const roofGroup = new THREE.Group();

  // Main sloped roof pyramid (4-sided frustum rotated 45deg)
  const mainGeo = new THREE.ConeGeometry(
    Math.max(width, depth) * 0.72,
    height,
    4
  );
  mainGeo.rotateY(Math.PI / 4);
  mainGeo.scale(width / Math.max(width, depth), 1, depth / Math.max(width, depth));
  const mainMesh = new THREE.Mesh(mainGeo, mats.roofTile);
  mainMesh.position.y = height * 0.5;
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  roofGroup.add(mainMesh);

  // Upturned flying corner eaves (飞檐翘角)
  const corners = [
    [-width * 0.48, -depth * 0.48],
    [width * 0.48, -depth * 0.48],
    [width * 0.48, depth * 0.48],
    [-width * 0.48, depth * 0.48],
  ];
  const eaveGeo = new THREE.ConeGeometry(0.42, 1.35, 4);
  corners.forEach(([cx, cz]) => {
    const eave = new THREE.Mesh(eaveGeo, mats.roofTile);
    eave.position.set(cx, 0.25, cz);
    eave.lookAt(cx * 1.4, 0.9, cz * 1.4);
    eave.rotateX(Math.PI / 2);
    roofGroup.add(eave);
  });

  // Main horizontal ridge beam + golden ridge finials (正脊与吻兽)
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.24, 0.28),
    mats.roofTile
  );
  ridge.position.y = height - 0.05;
  roofGroup.add(ridge);

  const finialGeo = new THREE.BoxGeometry(0.24, 0.52, 0.24);
  [-width * 0.27, width * 0.27].forEach((fx) => {
    const finial = new THREE.Mesh(finialGeo, mats.goldTrim);
    finial.position.set(fx, height + 0.16, 0);
    roofGroup.add(finial);
  });

  return roofGroup;
}

/**
 * Composite 10+ part Grand Mahavira Hall (大雄宝殿)
 */
export function createGrandTempleHall(mats: TempleMaterials): {
  group: THREE.Group;
  lanternLights: THREE.PointLight[];
} {
  const group = new THREE.Group();
  const lanternLights: THREE.PointLight[] = [];

  // 1. Stone Sumeru Pedestal (须弥座台基)
  const base = new THREE.Mesh(new THREE.BoxGeometry(20, 1.1, 13.5), mats.stone);
  base.position.y = 0.55;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // 2. Front stone steps
  for (let i = 0; i < 4; i++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.25, 1.8 - i * 0.35),
      mats.stone
    );
    step.position.set(0, 0.125 + i * 0.25, 7.1 - i * 0.2);
    step.receiveShadow = true;
    group.add(step);
  }

  // 3. Inner Sanctuary Walls & Glowing Doorway
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(16.4, 4.8, 9.6),
    mats.agedTimber
  );
  wall.position.y = 1.1 + 2.4;
  wall.castShadow = true;
  wall.receiveShadow = true;
  group.add(wall);

  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 3.4, 0.2),
    mats.paperGlow
  );
  doorway.position.set(0, 2.8, 4.85);
  group.add(doorway);

  // 4. Vermilion Lacquered Pillars (8 front & back perimeter pillars)
  const pillarGeo = new THREE.CylinderGeometry(0.26, 0.28, 4.9, 14);
  const plinthGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.24, 12);
  const pillarXs = [-7.8, -3.4, 3.4, 7.8];
  const pillarZs = [5.6, -5.6];

  pillarZs.forEach((pz) => {
    pillarXs.forEach((px) => {
      const plinth = new THREE.Mesh(plinthGeo, mats.stone);
      plinth.position.set(px, 1.22, pz);
      group.add(plinth);

      const pillar = new THREE.Mesh(pillarGeo, mats.lacquerWood);
      pillar.position.set(px, 1.1 + 2.45, pz);
      pillar.castShadow = true;
      group.add(pillar);
    });
  });

  // 5. Lower Eave Skirt + Upper Double-Tier Roof (重檐歇山顶)
  const lowerRoof = buildChineseRoof(21.5, 14.5, 2.3, mats);
  lowerRoof.position.y = 5.95;
  group.add(lowerRoof);

  const upperWall = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 1.5, 7.8),
    mats.lacquerWood
  );
  upperWall.position.y = 7.4;
  group.add(upperWall);

  const upperRoof = buildChineseRoof(17.5, 11.2, 3.2, mats);
  upperRoof.position.y = 8.1;
  group.add(upperRoof);

  // 6. Temple Plaque (栖云禅院牌匾)
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.0, 0.18),
    mats.goldTrim
  );
  plaque.position.set(0, 5.45, 5.75);
  group.add(plaque);

  // 7. Two Hanging Palace Lanterns (宫灯)
  [-3.4, 3.4].forEach((lx) => {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6),
      mats.agedTimber
    );
    cord.position.set(lx, 5.55, 5.65);
    group.add(cord);

    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10),
      mats.paperGlow
    );
    lantern.scale.set(1, 1.3, 1);
    lantern.position.set(lx, 4.95, 5.65);
    group.add(lantern);

    const light = new THREE.PointLight(0xffa94d, 4.5, 18, 1.6);
    light.position.set(lx, 4.6, 5.9);
    group.add(light);
    lanternLights.push(light);
  });

  return { group, lanternLights };
}

/**
 * Composite Mountain Gate (山门牌坊)
 */
export function createMountainGate(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const plinthGeo = new THREE.BoxGeometry(1.1, 0.6, 1.1);
  const pillarGeo = new THREE.CylinderGeometry(0.26, 0.3, 5.2, 12);
  [-4.2, -1.8, 1.8, 4.2].forEach((px, idx) => {
    const hScale = idx === 1 || idx === 2 ? 1.18 : 0.92;
    const plinth = new THREE.Mesh(plinthGeo, mats.stone);
    plinth.position.set(px, 0.3, 0);
    group.add(plinth);

    const pillar = new THREE.Mesh(pillarGeo, mats.lacquerWood);
    pillar.scale.y = hScale;
    pillar.position.set(px, 0.6 + (5.2 * hScale) / 2, 0);
    pillar.castShadow = true;
    group.add(pillar);
  });

  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 0.55, 0.5),
    mats.agedTimber
  );
  beam.position.set(0, 4.7, 0);
  group.add(beam);

  const centerRoof = buildChineseRoof(6.2, 2.5, 1.6, mats);
  centerRoof.position.set(0, 6.4, 0);
  group.add(centerRoof);

  [-3.2, 3.2].forEach((sx) => {
    const sideRoof = buildChineseRoof(3.4, 2.1, 1.2, mats);
    sideRoof.position.set(sx, 5.1, 0);
    group.add(sideRoof);
  });

  return group;
}

/**
 * Walk-through Hall of Heavenly Kings (天王山门殿) with open central archway
 */
export function createTianwangGateHall(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  // Left & Right stone plinth wings (leaving |x| <= 4.3 open for central stone passage)
  [-9.0, 9.0].forEach((wx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.85, 8.2), mats.stone);
    base.position.set(wx, 0.425, 0);
    base.receiveShadow = true;
    base.castShadow = true;
    group.add(base);

    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.4, 6.4), mats.agedTimber);
    sideWall.position.set(wx, 0.85 + 2.2, 0);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);

    const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 6.52), mats.paperGlow);
    win.position.set(wx, 3.0, 0);
    group.add(win);
  });

  // Grand colonnade pillars spanning across wings & archway
  const pillarGeo = new THREE.CylinderGeometry(0.24, 0.27, 4.8, 12);
  const plinthGeo = new THREE.CylinderGeometry(0.36, 0.4, 0.24, 10);
  [-13.0, -4.6, 4.6, 13.0].forEach((px) => {
    [-3.6, 3.6].forEach((pz) => {
      const plinth = new THREE.Mesh(plinthGeo, mats.stone);
      plinth.position.set(px, Math.abs(px) < 5 ? 0.12 : 0.97, pz);
      group.add(plinth);

      const pillar = new THREE.Mesh(pillarGeo, mats.lacquerWood);
      pillar.position.set(px, 2.75, pz);
      pillar.castShadow = true;
      group.add(pillar);
    });
  });

  // Overhead lintel beam & plaque above open central archway
  const beam = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.75, 7.6), mats.agedTimber);
  beam.position.set(0, 5.45, 0);
  beam.castShadow = true;
  group.add(beam);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.05, 0.2), mats.goldTrim);
  plaque.position.set(0, 5.3, 4.0);
  group.add(plaque);

  const roof = buildChineseRoof(30.5, 11.2, 3.4, mats);
  roof.position.y = 5.8;
  group.add(roof);

  return group;
}

/**
 * Symmetrical Eastern Drum Pavilion (东鼓楼) matching Western Bell Pavilion
 */
export function createDrumPavilion(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 0.75, 8), mats.stone);
  base.position.y = 0.375;
  base.receiveShadow = true;
  group.add(base);

  const pillarGeo = new THREE.CylinderGeometry(0.18, 0.2, 4.1, 10);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const p = new THREE.Mesh(pillarGeo, mats.lacquerWood);
    p.position.set(Math.cos(ang) * 2.3, 0.75 + 2.05, Math.sin(ang) * 2.3);
    p.castShadow = true;
    group.add(p);
  }

  const roof = buildChineseRoof(6.5, 6.5, 2.2, mats);
  roof.position.y = 4.75;
  group.add(roof);

  // Carved timber drum cradle & ceremonial temple drum
  const stand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.9), mats.agedTimber);
  stand.position.y = 1.3;
  group.add(stand);

  const drumBody = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 1.25, 20), mats.lacquerWood);
  drumBody.rotation.z = Math.PI / 2;
  drumBody.position.y = 2.3;
  drumBody.castShadow = true;
  group.add(drumBody);

  const drumHeadGeo = new THREE.CylinderGeometry(0.7, 0.7, 1.3, 20);
  const drumHead = new THREE.Mesh(drumHeadGeo, mats.sand);
  drumHead.rotation.z = Math.PI / 2;
  drumHead.position.y = 2.3;
  group.add(drumHead);

  addContactShadow(group, mats.contactShadow, 3.8);
  return group;
}

/**
 * Covered Monastery Cloister Corridor (禅林长廊) flanking central courtyard
 */
export function createCloisterCorridor(
  mats: TempleMaterials,
  length = 44
): THREE.Group {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, length), mats.stone);
  plinth.position.y = 0.225;
  plinth.receiveShadow = true;
  group.add(plinth);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, length - 1.0), mats.agedTimber);
  backWall.position.set(-1.5, 0.45 + 1.8, 0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  const bayCount = Math.max(4, Math.round(length / 5.5));
  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.16, 3.6, 10);
  for (let i = 0; i <= bayCount; i++) {
    const z = -length / 2 + 1.2 + (i / bayCount) * (length - 2.4);
    const p = new THREE.Mesh(pillarGeo, mats.lacquerWood);
    p.position.set(1.4, 0.45 + 1.8, z);
    p.castShadow = true;
    group.add(p);

    if (i % 2 === 1) {
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mats.paperGlow);
      lantern.scale.set(1, 1.25, 1);
      lantern.position.set(1.4, 3.55, z);
      group.add(lantern);
    }
  }

  const roof = buildChineseRoof(4.8, length + 1.8, 1.5, mats);
  roof.position.y = 4.05;
  group.add(roof);

  return group;
}

/**
 * Composite Bell Pavilion with swinging LatheGeometry bronze bell (钟楼)
 */
export function createBellPavilion(mats: TempleMaterials): {
  group: THREE.Group;
  bellPivot: THREE.Group;
} {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.8, 0.7, 8),
    mats.stone
  );
  base.position.y = 0.35;
  base.receiveShadow = true;
  group.add(base);

  const pillarGeo = new THREE.CylinderGeometry(0.18, 0.2, 4.1, 10);
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const p = new THREE.Mesh(pillarGeo, mats.lacquerWood);
    p.position.set(Math.cos(ang) * 2.2, 0.7 + 2.05, Math.sin(ang) * 2.2);
    p.castShadow = true;
    group.add(p);
  }

  const roof = buildChineseRoof(6.2, 6.2, 2.1, mats);
  roof.position.y = 4.7;
  group.add(roof);

  // Swinging bell pivot
  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 4.5, 0);

  const bellProfile = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.32, 0.05),
    new THREE.Vector2(0.45, 0.35),
    new THREE.Vector2(0.55, 0.9),
    new THREE.Vector2(0.75, 1.35),
    new THREE.Vector2(0.66, 1.35),
    new THREE.Vector2(0.48, 0.85),
    new THREE.Vector2(0.0, 0.2),
  ];
  const bellGeo = new THREE.LatheGeometry(bellProfile, 24);
  bellGeo.rotateX(Math.PI);
  const bellMesh = new THREE.Mesh(bellGeo, mats.bronze);
  bellMesh.position.y = -0.35;
  bellMesh.castShadow = true;
  bellPivot.add(bellMesh);

  group.add(bellPivot);
  addContactShadow(group, mats.contactShadow, 3.6);
  return { group, bellPivot };
}

/**
 * Composite Cliffside Pavilion with Singing Bowl (观云颂钵亭)
 */
export function createSingingBowlPavilion(mats: TempleMaterials): {
  group: THREE.Group;
  bowlMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.5, 0.6, 8),
    mats.stone
  );
  base.position.y = 0.3;
  base.receiveShadow = true;
  group.add(base);

  const pillarGeo = new THREE.CylinderGeometry(0.15, 0.17, 3.6, 10);
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const p = new THREE.Mesh(pillarGeo, mats.agedTimber);
    p.position.set(Math.cos(ang) * 2.3, 0.6 + 1.8, Math.sin(ang) * 2.3);
    p.castShadow = true;
    group.add(p);
  }

  const roof = buildChineseRoof(6.0, 6.0, 2.0, mats);
  roof.position.y = 4.1;
  group.add(roof);

  // Stone altar table + Bronze Singing Bowl
  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.72, 0.85, 16),
    mats.darkStone
  );
  table.position.y = 0.6 + 0.425;
  group.add(table);

  const bowlPts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.46, 0.16),
    new THREE.Vector2(0.5, 0.34),
    new THREE.Vector2(0.46, 0.34),
    new THREE.Vector2(0.41, 0.17),
    new THREE.Vector2(0.24, 0.05),
    new THREE.Vector2(0.0, 0.04),
  ];
  const bowlGeo = new THREE.LatheGeometry(bowlPts, 28);
  const bowlMesh = new THREE.Mesh(bowlGeo, mats.goldTrim);
  bowlMesh.position.y = 1.46;
  bowlMesh.castShadow = true;
  group.add(bowlMesh);

  addContactShadow(group, mats.contactShadow, 3.5);
  return { group, bowlMesh };
}

/**
 * Composite Wooden Fish Altar (木鱼案台)
 */
export function createWoodenFishAltar(mats: TempleMaterials): {
  group: THREE.Group;
  woodfishMesh: THREE.Mesh;
} {
  const group = new THREE.Group();

  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.85, 0.9),
    mats.agedTimber
  );
  stand.position.y = 0.425;
  stand.castShadow = true;
  group.add(stand);

  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.4, 0.14, 18),
    mats.lacquerWood
  );
  cushion.position.y = 0.92;
  group.add(cushion);

  const fishGeo = new THREE.SphereGeometry(0.28, 18, 14);
  fishGeo.scale(1.18, 0.88, 1.0);
  const woodfishMesh = new THREE.Mesh(fishGeo, mats.kasaya);
  woodfishMesh.position.y = 1.18;
  woodfishMesh.castShadow = true;
  group.add(woodfishMesh);

  addContactShadow(group, mats.contactShadow, 1.0);
  return { group, woodfishMesh };
}

/**
 * Composite Three-Legged Bronze Incense Cauldron (三足青铜香炉)
 */
export function createIncenseCauldron(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.25, 0.35, 8),
    mats.stone
  );
  plinth.position.y = 0.175;
  group.add(plinth);

  const legGeo = new THREE.CylinderGeometry(0.09, 0.06, 0.65, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(legGeo, mats.bronze);
    leg.position.set(Math.cos(a) * 0.42, 0.65, Math.sin(a) * 0.42);
    group.add(leg);
  }

  const bowlPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.45, 0.08),
    new THREE.Vector2(0.68, 0.32),
    new THREE.Vector2(0.62, 0.62),
    new THREE.Vector2(0.72, 0.68),
    new THREE.Vector2(0.55, 0.68),
    new THREE.Vector2(0.5, 0.3),
    new THREE.Vector2(0, 0.15),
  ];
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 24), mats.bronze);
  bowl.position.y = 0.85;
  bowl.castShadow = true;
  group.add(bowl);

  // Two side ears
  const earGeo = new THREE.TorusGeometry(0.16, 0.04, 8, 16);
  [-0.68, 0.68].forEach((ex) => {
    const ear = new THREE.Mesh(earGeo, mats.bronze);
    ear.position.set(ex, 1.32, 0);
    group.add(ear);
  });

  addContactShadow(group, mats.contactShadow, 1.2);
  return group;
}

/**
 * Composite Stone Lantern (石灯笼)
 */
export function createStoneLantern(
  mats: TempleMaterials,
  withLight = false
): {
  group: THREE.Group;
  light: THREE.PointLight | null;
} {
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.25, 0.75),
    mats.stone
  );
  base.position.y = 0.125;
  group.add(base);

  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 1.15, 8),
    mats.stone
  );
  post.position.y = 0.82;
  post.castShadow = true;
  group.add(post);

  const firebox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.38, 6),
    mats.paperGlow
  );
  firebox.position.y = 1.55;
  group.add(firebox);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.52, 0.34, 6),
    mats.darkStone
  );
  cap.position.y = 1.9;
  cap.castShadow = true;
  group.add(cap);

  let light: THREE.PointLight | null = null;
  if (withLight) {
    light = new THREE.PointLight(0xffaa55, 2.4, 15, 1.5);
    light.position.y = 1.6;
    group.add(light);
  }

  addContactShadow(group, mats.contactShadow, 0.65);
  return { group, light };
}

/**
 * Composite Stone Arch Bridge over the Lotus Pond (石拱桥)
 */
export function createStoneArchBridge(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();
  const segments = 10;
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1) - 0.5;
    const x = t * 7.6;
    const y = (1 - 4 * t * t) * 0.9;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.24, 2.2),
      mats.stone
    );
    slab.position.set(x, y, 0);
    slab.rotation.z = Math.atan(-8 * t * 0.9 / 7.6);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    if (i % 2 === 0) {
      [-1.0, 1.0].forEach((rz) => {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.65, 0.14),
          mats.darkStone
        );
        post.position.set(x, y + 0.42, rz);
        group.add(post);
      });
    }
  }
  return group;
}

/**
 * Composite Dry-Landscape Zen Garden Bed (枯山水庭)
 */
export function createDryGardenZone(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const border = new THREE.Mesh(
    new THREE.BoxGeometry(11.6, 0.24, 8.6),
    mats.darkStone
  );
  border.position.y = 0.12;
  border.receiveShadow = true;
  group.add(border);

  const sandBed = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 0.28, 8.0),
    mats.sand
  );
  sandBed.position.y = 0.15;
  sandBed.receiveShadow = true;
  group.add(sandBed);

  // Subtle raised sand ripple rings
  const ringGeo = new THREE.TorusGeometry(1.4, 0.04, 6, 32);
  ringGeo.rotateX(Math.PI / 2);
  [
    { x: -2.6, z: -1.1, s: 1.1 },
    { x: -2.6, z: -1.1, s: 1.45 },
    { x: 2.5, z: 1.2, s: 1.0 },
    { x: 2.5, z: 1.2, s: 1.35 },
  ].forEach((r) => {
    const ring = new THREE.Mesh(ringGeo, mats.sand);
    ring.scale.set(r.s, 1, r.s);
    ring.position.set(r.x, 0.3, r.z);
    group.add(ring);
  });

  // Sculpted Taihu scholar rocks (太湖石)
  const rockGeo = new THREE.DodecahedronGeometry(0.75, 1);
  [
    { x: -2.6, z: -1.1, sy: 1.5, r: 0.4 },
    { x: -1.7, z: -0.6, sy: 0.7, r: 1.1 },
    { x: 2.5, z: 1.2, sy: 1.25, r: 2.2 },
  ].forEach((rk) => {
    const rock = new THREE.Mesh(rockGeo, mats.darkStone);
    rock.position.set(rk.x, 0.55, rk.z);
    rock.scale.set(1, rk.sy, 0.85);
    rock.rotation.y = rk.r;
    rock.castShadow = true;
    group.add(rock);
  });

  return group;
}

export interface MonkAppearanceOptions {
  robeColor?: number;
  kasayaColor?: number;
  hasBambooHat?: boolean;
  hasStaff?: boolean;
  scale?: number;
}

/**
 * Articulated Composite 3D Monk / Practitioner Avatar (小沙弥 / 云游行者)
 */
export interface ArticulatedMonk {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  headGroup: THREE.Group;
}

export function createMonkAvatar(
  mats: TempleMaterials,
  opts: MonkAppearanceOptions = {}
): ArticulatedMonk {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const robeMat =
    opts.robeColor !== undefined
      ? new THREE.MeshStandardMaterial({
          color: opts.robeColor,
          roughness: 0.86,
          metalness: 0.02,
        })
      : mats.monkRobe;

  const kasayaMat =
    opts.kasayaColor !== undefined
      ? new THREE.MeshStandardMaterial({
          color: opts.kasayaColor,
          roughness: 0.78,
          metalness: 0.05,
        })
      : mats.kasaya;

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10);
  const leftLeg = new THREE.Mesh(legGeo, robeMat);
  leftLeg.position.set(-0.14, 0.28, 0);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, robeMat);
  rightLeg.position.set(0.14, 0.28, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  // Torso Robe
  const robeGeo = new THREE.CylinderGeometry(0.22, 0.34, 0.88, 14);
  const robe = new THREE.Mesh(robeGeo, robeMat);
  robe.position.y = 0.84;
  robe.castShadow = true;
  bodyGroup.add(robe);

  // Diagonal Kasaya Sash
  const sashGeo = new THREE.TorusGeometry(0.27, 0.055, 8, 18);
  const sash = new THREE.Mesh(sashGeo, kasayaMat);
  sash.position.y = 0.98;
  sash.rotation.set(Math.PI / 3, 0.35, 0.55);
  bodyGroup.add(sash);

  // Arms
  const armGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.52, 10);
  const leftArm = new THREE.Mesh(armGeo, robeMat);
  leftArm.position.set(-0.3, 0.96, 0);
  leftArm.castShadow = true;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, robeMat);
  rightArm.position.set(0.3, 0.96, 0);
  rightArm.castShadow = true;
  bodyGroup.add(rightArm);

  // Optional Wooden Pilgrim Staff attached to right arm
  if (opts.hasStaff) {
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.028, 1.85, 8),
      mats.agedTimber
    );
    staff.position.set(0.06, -0.05, 0.18);
    staff.castShadow = true;
    rightArm.add(staff);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.015, 6, 12),
      mats.goldTrim
    );
    ring.position.set(0.06, 0.92, 0.18);
    rightArm.add(ring);
  }

  // Head + Peaceful Face
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.46, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 14), mats.skin);
  head.castShadow = true;
  headGroup.add(head);

  // Optional Woven Bamboo Rain Hat (斗笠)
  if (opts.hasBambooHat) {
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0xa88f5a,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const brim = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.22, 18, 1, true), hatMat);
    brim.position.y = 0.2;
    brim.castShadow = true;
    headGroup.add(brim);
  }

  // Subtle prayer bead necklace (念珠)
  const beads = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.025, 6, 14),
    mats.agedTimber
  );
  beads.rotation.x = Math.PI / 2;
  beads.position.y = -0.18;
  headGroup.add(beads);

  bodyGroup.add(headGroup);
  addContactShadow(root, mats.contactShadow, 0.55);

  if (opts.scale) {
    root.scale.setScalar(opts.scale);
  }

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
  };
}

/**
 * Translucent Zen-Styled Practitioner ('修行者') 3D Player Model
 * Features layered translucent jade-mist cloak, luminous inner dharma core,
 * translucent amber kasaya sash, lotus aura pedestal, and orbiting prayer beads.
 */
export interface ArticulatedZenPractitioner extends ArticulatedMonk {
  beadRingGroup: THREE.Group;
  zenHaloRing: THREE.Mesh;
  innerCore: THREE.Mesh;
  lotusBaseGroup: THREE.Group;
}

export function createZenPractitionerAvatar(
  mats: TempleMaterials,
  opts: MonkAppearanceOptions = {}
): ArticulatedZenPractitioner {
  const root = new THREE.Group();
  root.name = 'zen-practitioner-player';
  root.userData.role = '修行者';

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const outerRobeMat = new THREE.MeshPhysicalMaterial({
    color: opts.robeColor ?? 0x8adbc4,
    emissive: 0x266e59,
    emissiveIntensity: 0.62,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const translucentKasayaMat = new THREE.MeshStandardMaterial({
    color: opts.kasayaColor ?? 0xef9535,
    emissive: 0xa64e0e,
    emissiveIntensity: 0.52,
    roughness: 0.36,
    metalness: 0.08,
    transparent: true,
    opacity: 0.9,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const innerCoreMat = new THREE.MeshStandardMaterial({
    color: 0x264c42,
    emissive: 0x3b7a67,
    emissiveIntensity: 0.68,
    roughness: 0.58,
    metalness: 0.05,
    transparent: true,
    opacity: 0.9,
    depthWrite: true,
  });

  const translucentSkinMat = new THREE.MeshStandardMaterial({
    color: 0xf4dac0,
    emissive: 0x6b4f34,
    emissiveIntensity: 0.3,
    roughness: 0.52,
    metalness: 0.0,
    transparent: true,
    opacity: 0.94,
    depthWrite: true,
  });

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xf9dc98,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beadMat = new THREE.MeshStandardMaterial({
    color: 0xf7d894,
    emissive: 0xd89d42,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.3,
    transparent: true,
    opacity: 0.94,
  });

  // Legs (inner solid-core silhouette)
  const legGeo = new THREE.CylinderGeometry(0.105, 0.11, 0.54, 12);
  const leftLeg = new THREE.Mesh(legGeo, innerCoreMat);
  leftLeg.position.set(-0.14, 0.28, 0);
  leftLeg.castShadow = true;
  leftLeg.renderOrder = 6;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, innerCoreMat);
  rightLeg.position.set(0.14, 0.28, 0);
  rightLeg.castShadow = true;
  rightLeg.renderOrder = 6;
  bodyGroup.add(rightLeg);

  // Inner luminous deep-jade silhouette core (defines crisp human figure inside translucent robe)
  const innerCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.25, 0.84, 14),
    innerCoreMat
  );
  innerCore.position.y = 0.84;
  innerCore.castShadow = true;
  innerCore.renderOrder = 6;
  bodyGroup.add(innerCore);

  // Outer translucent flowing Zen cloak
  const robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.42, 0.94, 18),
    outerRobeMat
  );
  robe.position.y = 0.84;
  robe.renderOrder = 10;
  bodyGroup.add(robe);

  // Diagonal translucent Saffron Kasaya sash (high-visibility over back & chest)
  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(0.29, 0.064, 10, 24),
    translucentKasayaMat
  );
  sash.position.y = 0.98;
  sash.rotation.set(Math.PI / 3, 0.35, 0.55);
  sash.renderOrder = 9;
  bodyGroup.add(sash);

  // Sleeved Arms (inner core inside translucent wide Zen sleeves)
  const armCoreGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.48, 10);
  const armGeo = new THREE.CylinderGeometry(0.09, 0.125, 0.56, 12);
  const leftArm = new THREE.Mesh(armGeo, outerRobeMat);
  leftArm.position.set(-0.33, 0.96, 0);
  leftArm.castShadow = true;
  leftArm.renderOrder = 10;
  const leftArmCore = new THREE.Mesh(armCoreGeo, innerCoreMat);
  leftArmCore.renderOrder = 6;
  leftArm.add(leftArmCore);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, outerRobeMat);
  rightArm.position.set(0.33, 0.96, 0);
  rightArm.castShadow = true;
  rightArm.renderOrder = 10;
  const rightArmCore = new THREE.Mesh(armCoreGeo, innerCoreMat);
  rightArmCore.renderOrder = 6;
  rightArm.add(rightArmCore);
  bodyGroup.add(rightArm);

  // Head + Zen Collar + Floating Halo Ring
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 18, 16),
    translucentSkinMat
  );
  head.castShadow = true;
  head.renderOrder = 8;
  headGroup.add(head);

  const collarBeads = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.028, 8, 18),
    beadMat
  );
  collarBeads.rotation.x = Math.PI / 2;
  collarBeads.position.y = -0.18;
  collarBeads.renderOrder = 11;
  headGroup.add(collarBeads);

  const zenHaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.024, 8, 36),
    haloMat
  );
  zenHaloRing.position.set(0, 0.04, -0.14);
  zenHaloRing.renderOrder = 12;
  headGroup.add(zenHaloRing);

  bodyGroup.add(headGroup);

  // Orbiting 9-bead Zen Mala ring around practitioner waist
  const beadRingGroup = new THREE.Group();
  beadRingGroup.position.y = 0.92;
  const beadGeo = new THREE.SphereGeometry(0.044, 10, 8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.position.set(Math.cos(a) * 0.56, Math.sin(a * 2) * 0.06, Math.sin(a) * 0.56);
    bead.renderOrder = 12;
    beadRingGroup.add(bead);
  }
  bodyGroup.add(beadRingGroup);

  // Translucent Lotus Petal Base under feet
  const lotusBaseGroup = new THREE.Group();
  lotusBaseGroup.position.y = 0.04;
  const petalGeo = new THREE.ConeGeometry(0.15, 0.34, 4);
  petalGeo.rotateX(Math.PI * 0.42);
  const petalMat = new THREE.MeshBasicMaterial({
    color: 0xa4e2cd,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(Math.cos(a) * 0.42, 0.04, Math.sin(a) * 0.42);
    petal.rotation.y = -a + Math.PI / 2;
    petal.renderOrder = 5;
    lotusBaseGroup.add(petal);
  }
  root.add(lotusBaseGroup);

  addContactShadow(root, mats.contactShadow, 0.65);

  if (opts.scale) {
    root.scale.setScalar(opts.scale);
  }
  root.traverse((obj) => {
    obj.frustumCulled = false;
  });

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    beadRingGroup,
    zenHaloRing,
    innerCore,
    lotusBaseGroup,
  };
}

/**
 * Render crisp overhead nameplate texture onto an existing or new Sprite
 */
function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function paintNameplateCanvas(
  title: string,
  subtitle?: string,
  accentHex = '#D8B37C'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Clean dark wooden/stone plaque (rounded rect, no noisy glow)
  const w = subtitle ? 336 : 260;
  const h = subtitle ? 86 : 62;
  const x = (canvas.width - w) / 2;
  const y = (canvas.height - h) / 2;

  ctx.fillStyle = 'rgba(16, 21, 18, 0.90)';
  drawRoundedRectPath(ctx, x, y, w, h, 14);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, 13);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (subtitle) {
    ctx.fillStyle = accentHex;
    ctx.font = '500 21px "Noto Sans SC", sans-serif';
    ctx.fillText(subtitle.slice(0, 14), canvas.width / 2, y + 25);

    ctx.fillStyle = '#F4F1EA';
    ctx.font = '600 28px "Noto Serif SC", "Noto Sans SC", serif';
    ctx.fillText(title.slice(0, 12), canvas.width / 2, y + 58);
  } else {
    ctx.fillStyle = '#F4F1EA';
    ctx.font = '600 30px "Noto Serif SC", "Noto Sans SC", serif';
    ctx.fillText(title.slice(0, 12), canvas.width / 2, canvas.height / 2);
  }

  return canvas;
}

export function createNameplateSprite(
  title: string,
  subtitle?: string,
  accentHex = '#D8B37C',
  depthTest = true
): THREE.Sprite {
  const canvas = paintNameplateCanvas(title, subtitle, accentHex);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.68, 1);
  sprite.position.set(0, 2.28, 0);
  sprite.renderOrder = depthTest ? 10 : 25;
  return sprite;
}

export function updateNameplateSprite(
  sprite: THREE.Sprite,
  title: string,
  subtitle?: string,
  accentHex = '#D8B37C'
) {
  const mat = sprite.material as THREE.SpriteMaterial;
  const oldMap = mat.map;
  const canvas = paintNameplateCanvas(title, subtitle, accentHex);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  mat.map = tex;
  mat.needsUpdate = true;
  oldMap?.dispose();
}

/**
 * Instanced mountain pine & seasonal forest surrounding the monastery
 */
export function createMountainForest(parent: THREE.Object3D): {
  trunks: THREE.InstancedMesh;
  canopyLow: THREE.InstancedMesh;
  canopyHigh: THREE.InstancedMesh;
  count: number;
} {
  const positions: { x: number; z: number; scale: number; rot: number }[] = [];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 420; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 66 + rand() * 145;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Keep expanded 6x monastery terraces, avenues, and cliffside overlooks open
    if (Math.abs(x) < 21 && z >= 60 && z < 132) continue;
    if (Math.abs(x) < 71 && z >= -66 && z <= 68) continue;
    if (Math.hypot(x + 58, z + 24) < 13.5) continue;
    if (Math.hypot(x - 56, z + 22) < 13.5) continue;

    positions.push({
      x,
      z,
      scale: 0.95 + rand() * 0.65,
      rot: rand() * Math.PI * 2,
    });
  }

  const count = positions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.6, 8);
  trunkGeo.translate(0, 1.8, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c22,
    roughness: 0.9,
  });

  const canopyLowGeo = new THREE.ConeGeometry(2.1, 3.4, 9);
  canopyLowGeo.translate(0, 4.1, 0);
  const canopyHighGeo = new THREE.ConeGeometry(1.45, 2.7, 9);
  canopyHighGeo.translate(0, 5.9, 0);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const canopyLow = new THREE.InstancedMesh(canopyLowGeo, canopyMat, count);
  const canopyHigh = new THREE.InstancedMesh(canopyHighGeo, canopyMat, count);
  trunks.castShadow = true;
  canopyLow.castShadow = true;
  canopyHigh.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  positions.forEach((p, idx) => {
    const y = getTerrainHeight(p.x, p.z) - 0.15;
    dummy.position.set(p.x, y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(idx, dummy.matrix);
    canopyLow.setMatrixAt(idx, dummy.matrix);
    canopyHigh.setMatrixAt(idx, dummy.matrix);

    const tint = 0.85 + (idx % 5) * 0.06;
    color.setRGB(0.18 * tint, 0.32 * tint, 0.22 * tint);
    canopyLow.setColorAt(idx, color);
    canopyHigh.setColorAt(idx, color);
  });

  trunks.instanceMatrix.needsUpdate = true;
  canopyLow.instanceMatrix.needsUpdate = true;
  canopyHigh.instanceMatrix.needsUpdate = true;
  if (canopyLow.instanceColor) canopyLow.instanceColor.needsUpdate = true;
  if (canopyHigh.instanceColor) canopyHigh.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  canopyLow.computeBoundingSphere();
  canopyHigh.computeBoundingSphere();

  parent.add(trunks, canopyLow, canopyHigh);
  return { trunks, canopyLow, canopyHigh, count };
}

/**
 * 3-Tier Chinese Wooden Pagoda Tower (寒山古塔) for Maple Temple
 */
export function createPagodaTower(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.9, 8), mats.stone);
  plinth.position.y = 0.45;
  plinth.receiveShadow = true;
  group.add(plinth);

  const tiers = [
    { w: 5.2, h: 3.1, y: 0.9, roofW: 7.4 },
    { w: 4.1, h: 2.7, y: 4.5, roofW: 6.1 },
    { w: 3.1, h: 2.3, y: 7.7, roofW: 4.8 },
  ];

  tiers.forEach((t, idx) => {
    const core = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w), mats.lacquerWood);
    core.position.y = t.y + t.h * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    const windowPanel = new THREE.Mesh(
      new THREE.BoxGeometry(t.w * 0.42, t.h * 0.52, t.w + 0.08),
      mats.paperGlow
    );
    windowPanel.position.y = t.y + t.h * 0.52;
    group.add(windowPanel);

    const roof = buildChineseRoof(t.roofW, t.roofW, 1.55 - idx * 0.15, mats);
    roof.position.y = t.y + t.h;
    group.add(roof);
  });

  // Golden Pagoda Spire (塔刹)
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 2.2, 10), mats.goldTrim);
  spire.position.y = 12.1;
  group.add(spire);

  addContactShadow(group, mats.contactShadow, 4.6);
  return group;
}

/**
 * Hexagonal Tea & Charcoal-Hearth Pavilion (听雨煮茶亭) for Bamboo & Snow Temples
 */
export function createTeaHearthPavilion(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 0.55, 6), mats.stone);
  base.position.y = 0.275;
  base.receiveShadow = true;
  group.add(base);

  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.16, 3.4, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const p = new THREE.Mesh(pillarGeo, mats.agedTimber);
    p.position.set(Math.cos(a) * 2.5, 0.55 + 1.7, Math.sin(a) * 2.5);
    p.castShadow = true;
    group.add(p);
  }

  const roof = buildChineseRoof(6.4, 6.4, 2.0, mats);
  roof.position.y = 3.9;
  group.add(roof);

  // Low wooden tea table + glowing hearth brazier + teapot
  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.9, 0.45, 12), mats.agedTimber);
  table.position.y = 0.55 + 0.225;
  group.add(table);

  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.18, 12), mats.bronze);
  brazier.position.y = 1.06;
  group.add(brazier);

  const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 10), mats.paperGlow);
  ember.position.y = 1.15;
  group.add(ember);

  const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mats.darkStone);
  kettle.position.set(0.28, 1.14, 0.15);
  group.add(kettle);

  addContactShadow(group, mats.contactShadow, 3.8);
  return group;
}

/**
 * Carved Stone Stupa Forest Cluster (古禅塔林) for Snow Hermitage
 */
export function createStoneStupaCluster(mats: TempleMaterials): THREE.Group {
  const group = new THREE.Group();
  const specs = [
    { x: 0, z: 0, s: 1.15 },
    { x: -2.4, z: -1.4, s: 0.85 },
    { x: 2.3, z: -1.1, s: 0.92 },
  ];

  specs.forEach((sp) => {
    const stupa = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 1.3), mats.darkStone);
    base.position.y = 0.35;
    stupa.add(base);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 1.2, 12), mats.stone);
    drum.position.y = 1.3;
    drum.castShadow = true;
    stupa.add(drum);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10), mats.stone);
    dome.position.y = 1.95;
    stupa.add(dome);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 8), mats.bronze);
    finial.position.y = 2.65;
    stupa.add(finial);

    stupa.position.set(sp.x, 0, sp.z);
    stupa.scale.setScalar(sp.s);
    group.add(stupa);
  });

  return group;
}

/**
 * Instanced Emerald Bamboo Grove (翠竹林) for Bamboo Rain Cloister
 */
export function createBambooGrove(parent: THREE.Object3D): {
  culms: THREE.InstancedMesh;
  leaves: THREE.InstancedMesh;
  count: number;
} {
  const positions: { x: number; z: number; scale: number; tiltX: number; tiltZ: number }[] = [];
  let seed = 109;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 480; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 64 + rand() * 140;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    if (Math.abs(x) < 21 && z >= 60 && z < 132) continue;
    if (Math.abs(x) < 71 && z >= -66 && z <= 68) continue;
    if (Math.hypot(x + 58, z + 24) < 13.5) continue;
    if (Math.hypot(x - 56, z + 22) < 13.5) continue;

    positions.push({
      x,
      z,
      scale: 0.9 + rand() * 0.65,
      tiltX: (rand() - 0.5) * 0.08,
      tiltZ: (rand() - 0.5) * 0.08,
    });
  }

  const count = positions.length;
  const culmGeo = new THREE.CylinderGeometry(0.11, 0.14, 8.2, 7);
  culmGeo.translate(0, 4.1, 0);
  const culmMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 });

  const leafGeo = new THREE.ConeGeometry(1.6, 2.2, 7);
  leafGeo.translate(0, 7.6, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });

  const culms = new THREE.InstancedMesh(culmGeo, culmMat, count);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, count);
  culms.castShadow = true;
  leaves.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  positions.forEach((p, idx) => {
    const y = getTerrainHeight(p.x, p.z) - 0.15;
    dummy.position.set(p.x, y, p.z);
    dummy.rotation.set(p.tiltX, idx * 0.7, p.tiltZ);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    culms.setMatrixAt(idx, dummy.matrix);
    leaves.setMatrixAt(idx, dummy.matrix);

    const tint = 0.85 + (idx % 5) * 0.06;
    color.setRGB(0.24 * tint, 0.52 * tint, 0.3 * tint);
    culms.setColorAt(idx, color);
    color.setRGB(0.2 * tint, 0.45 * tint, 0.25 * tint);
    leaves.setColorAt(idx, color);
  });

  culms.instanceMatrix.needsUpdate = true;
  leaves.instanceMatrix.needsUpdate = true;
  if (culms.instanceColor) culms.instanceColor.needsUpdate = true;
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  culms.computeBoundingSphere();
  leaves.computeBoundingSphere();

  parent.add(culms, leaves);
  return { culms, leaves, count };
}
