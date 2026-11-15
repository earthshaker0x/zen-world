import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArticulatedMonk,
  ArticulatedZenPractitioner,
  createBambooGrove,
  createBellPavilion,
  createDryGardenZone,
  createGrandTempleHall,
  createIncenseCauldron,
  createMonkAvatar,
  createMountainForest,
  createMountainGate,
  createNameplateSprite,
  createPagodaTower,
  createSingingBowlPavilion,
  createStoneArchBridge,
  createStoneLantern,
  createStoneStupaCluster,
  createTeaHearthPavilion,
  createTempleMaterials,
  createWoodenFishAltar,
  createZenPractitionerAvatar,
  updateNameplateSprite,
} from '../three/models';
import {
  createAtmosphereState,
  evaluateAtmosphere,
} from '../three/atmosphere';
import {
  createMountainTexture,
  createStoneTexture,
  createWoodTexture,
  getTerrainHeight,
} from '../three/terrain';
import {
  CameraPreset,
  CourtyardMode,
  FloatingLantern,
  GameState,
  NpcProfile,
  Season,
  TempleId,
  Weather,
  WorldHotspotId,
} from '../types/zen';

interface TempleWorld3DProps {
  gameState: GameState;
  templeId: TempleId;
  playerName: string;
  playerSubtitle?: string;
  npcs: NpcProfile[];
  season: Season;
  solarHour: number; // 0..24
  weather: Weather;
  cameraPreset: CameraPreset;
  courtyardMode: CourtyardMode;
  lanterns: FloatingLantern[];
  woodfishTrigger: number;
  bellTrigger: number;
  bowlTrigger: number;
  incenseTrigger: number;
  bowTrigger: number;
  locatePlayerTrigger?: number;
  onHotspotInteract: (id: WorldHotspotId) => void;
  onNpcInteract: (npc: NpcProfile, quote: string) => void;
  onFootstep: () => void;
  onWaterRipple?: (intensity: number) => void;
  onRequestFollowCamera?: () => void;
}

const HOTSPOT_META: Record<WorldHotspotId, { label: string; hint: string }> = {
  woodfish: { label: '大殿木鱼', hint: '点击或按空格敲击木鱼' },
  bowl: { label: '观云颂钵', hint: '点击叩响青铜颂钵' },
  bell: { label: '古刹钟楼', hint: '点击鸣响山谷晨钟' },
  incense: { label: '檀香宝鼎', hint: '点击敬香观烟' },
  pond: { label: '放生荷塘', hint: '点击水波或放莲灯' },
  garden: { label: '枯山水庭', hint: '点击进入沙庭理沙' },
  cushion: { label: '禅坐蒲团', hint: '点击入定正念息观' },
};

function detectSoftwareWebGL(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl =
      testCanvas.getContext('webgl2') ||
      testCanvas.getContext('webgl') ||
      (testCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe/i.test(rendererStr);
  } catch {
    return true;
  }
}

export const TempleWorld3D: React.FC<TempleWorld3DProps> = ({
  gameState,
  templeId,
  playerName,
  playerSubtitle,
  npcs,
  season,
  solarHour,
  weather,
  cameraPreset,
  courtyardMode,
  lanterns,
  woodfishTrigger,
  bellTrigger,
  bowlTrigger,
  incenseTrigger,
  bowTrigger,
  locatePlayerTrigger = 0,
  onHotspotInteract,
  onNpcInteract,
  onFootstep,
  onWaterRipple,
  onRequestFollowCamera,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const minimapPlayerRef = useRef<HTMLDivElement | null>(null);
  const minimapNpcDotsRef = useRef<(HTMLDivElement | null)[]>([]);
  const offscreenBtnRef = useRef<HTMLButtonElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [hoveredHotspot, setHoveredHotspot] = useState<{
    id: WorldHotspotId;
    x: number;
    y: number;
  } | null>(null);
  const [hoveredNpc, setHoveredNpc] = useState<{
    npc: NpcProfile;
    x: number;
    y: number;
  } | null>(null);

  // Latest props in refs so our single Three.js loop reads them without re-mounting
  const propsRef = useRef({
    gameState,
    templeId,
    playerName,
    playerSubtitle,
    npcs,
    season,
    solarHour,
    weather,
    cameraPreset,
    courtyardMode,
    lanterns,
    onHotspotInteract,
    onNpcInteract,
    onFootstep,
    onWaterRipple,
    onRequestFollowCamera,
  });
  propsRef.current = {
    gameState,
    templeId,
    playerName,
    playerSubtitle,
    npcs,
    season,
    solarHour,
    weather,
    cameraPreset,
    courtyardMode,
    lanterns,
    onHotspotInteract,
    onNpcInteract,
    onFootstep,
    onWaterRipple,
    onRequestFollowCamera,
  };

  // Animation impulse counters shared with loop
  const animPulseRef = useRef({
    bellVel: 0,
    bellAngle: 0,
    woodfishBounce: 0,
    bowlPulse: 0,
    incenseBoost: 0,
    bowTimer: 0,
    strikeTimer: 0,
  });

  const prevTriggersRef = useRef({
    woodfish: woodfishTrigger,
    bell: bellTrigger,
    bowl: bowlTrigger,
    incense: incenseTrigger,
    bow: bowTrigger,
  });

  useEffect(() => {
    if (woodfishTrigger !== prevTriggersRef.current.woodfish) {
      prevTriggersRef.current.woodfish = woodfishTrigger;
      animPulseRef.current.woodfishBounce = 1.0;
      animPulseRef.current.strikeTimer = 0.36;
    }
  }, [woodfishTrigger]);

  useEffect(() => {
    if (bellTrigger !== prevTriggersRef.current.bell) {
      prevTriggersRef.current.bell = bellTrigger;
      animPulseRef.current.bellVel += 2.2;
    }
  }, [bellTrigger]);

  useEffect(() => {
    if (bowlTrigger !== prevTriggersRef.current.bowl) {
      prevTriggersRef.current.bowl = bowlTrigger;
      animPulseRef.current.bowlPulse = 1.0;
    }
  }, [bowlTrigger]);

  useEffect(() => {
    if (incenseTrigger !== prevTriggersRef.current.incense) {
      prevTriggersRef.current.incense = incenseTrigger;
      animPulseRef.current.incenseBoost = 1.6;
    }
  }, [incenseTrigger]);

  useEffect(() => {
    if (bowTrigger !== prevTriggersRef.current.bow) {
      prevTriggersRef.current.bow = bowTrigger;
      animPulseRef.current.bowTimer = 1.25;
    }
  }, [bowTrigger]);

  // Dynamic pond wish lantern, player nameplate, temple variant & NPC sync refs
  const lanternMeshesRef = useRef<
    {
      group: THREE.Group;
      baseX: number;
      baseZ: number;
      phase: number;
    }[]
  >([]);
  const lanternLayerGroupRef = useRef<THREE.Group | null>(null);
  const rebuildLanternsRef = useRef<((list: FloatingLantern[]) => void) | null>(null);
  const rebuildTempleVariantRef = useRef<((id: TempleId) => void) | null>(null);
  const rebuildNpcsRef = useRef<((list: NpcProfile[]) => void) | null>(null);
  const updatePlayerNameplateRef = useRef<((name: string, sub?: string) => void) | null>(null);
  const locatePlayerFnRef = useRef<((resetToCourtyard?: boolean) => void) | null>(null);

  useEffect(() => {
    rebuildLanternsRef.current?.(lanterns);
  }, [lanterns]);

  useEffect(() => {
    rebuildTempleVariantRef.current?.(templeId);
  }, [templeId]);

  useEffect(() => {
    rebuildNpcsRef.current?.(npcs);
  }, [npcs]);

  useEffect(() => {
    updatePlayerNameplateRef.current?.(playerName, playerSubtitle);
  }, [playerName, playerSubtitle]);

  useEffect(() => {
    if (locatePlayerTrigger > 0) {
      locatePlayerFnRef.current?.(false);
    }
  }, [locatePlayerTrigger]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      console.warn('[TempleWorld3D] WebGL initialization failed:', err);
      setWebglUnavailable(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x1f2b30);
    scene.background = bgColor;
    const fog = new THREE.FogExp2(0x1f2b30, 0.0085);
    scene.fog = fog;

    // Studio/Sanctuary PBR reflections (guarded so constrained GPUs still render)
    let pmrem: THREE.PMREMGenerator | null = null;
    let roomEnv: RoomEnvironment | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.65;
    } catch (envErr) {
      console.warn('[TempleWorld3D] PMREM fallback:', envErr);
    }

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 340);
    camera.position.set(0, 6.45, 27.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minDistance = 4.6;
    controls.maxDistance = 56;
    controls.enablePan = false;
    controls.target.set(0, 3.98, 20);

    // Pre-allocated scratch math & atmosphere state declared BEFORE any scene builders
    const _forward = new THREE.Vector3();
    const _right = new THREE.Vector3();
    const _moveVec = new THREE.Vector3();
    const _camGoal = new THREE.Vector3();
    const _targetGoal = new THREE.Vector3();
    const _targetDelta = new THREE.Vector3();
    const _losOrigin = new THREE.Vector3();
    const _losDir = new THREE.Vector3();
    const _projVec = new THREE.Vector3();
    const _prevMonkXZ = new THREE.Vector2();
    const _dummy = new THREE.Object3D();
    const _colA = new THREE.Color();
    const losRaycaster = new THREE.Raycaster();
    const atmoTarget = createAtmosphereState();

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      console.warn('[TempleWorld3D] WebGL context lost');
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    try {

    // ---- Global Dynamic Lighting Rig (Key + Sky/Ground Hemisphere + Rim) ----
    const hemiLight = new THREE.HemisphereLight(0xc8dcf0, 0x384237, 0.72);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sunLight.position.set(28, 42, 22);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(isSoftwareGl ? 512 : 2048, isSoftwareGl ? 512 : 2048);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 165;
    sunLight.shadow.camera.left = -54;
    sunLight.shadow.camera.right = 54;
    sunLight.shadow.camera.top = 54;
    sunLight.shadow.camera.bottom = -54;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    scene.add(sunLight.target);
    sunLight.target.position.set(0, 3, 6);

    const rimLight = new THREE.DirectionalLight(0x88a8cc, 0.35);
    rimLight.position.set(-25, 20, -30);
    scene.add(rimLight);

    // Celestial Sun & Moon Discs (horizon-distant cues)
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), sunDiscMat);
    scene.add(sunDisc);

    const moonDiscMat = new THREE.MeshBasicMaterial({
      color: 0xd8e6ff,
      transparent: true,
      opacity: 0.0,
      fog: false,
    });
    const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(2.8, 16, 12), moonDiscMat);
    scene.add(moonDisc);

    // Low Valley Mountain Mist Ribbon Layer
    const mistRingMat = new THREE.MeshBasicMaterial({
      color: 0xdce6e4,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mistLayer = new THREE.Mesh(
      new THREE.RingGeometry(24, 96, 48, 1),
      mistRingMat
    );
    mistLayer.rotation.x = -Math.PI / 2;
    mistLayer.position.y = 1.4;
    scene.add(mistLayer);

    // ---- Procedural Materials & Textures ----
    const stoneTex = createStoneTexture(renderer);
    const mountainTex = createMountainTexture(renderer);
    const woodTex = createWoodTexture(renderer);
    const mats = createTempleMaterials(stoneTex, woodTex);

    // ---- Displaced 200m x 200m Mountain Valley Terrain ----
    const segs = isSoftwareGl ? 72 : 112;
    const terrainGeo = new THREE.PlaneGeometry(200, 200, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colorsArr = new Float32Array(posAttr.count * 3);
    const baseTerrainColors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = getTerrainHeight(x, z);
      posAttr.setY(i, y);

      // Classify plaza/stone vs mountain turf
      const onUpper = Math.abs(x) <= 16.5 && z >= -20.5 && z <= 2.5;
      const onMid = Math.abs(x) <= 26.5 && z >= 2 && z <= 26.5;
      const onGate = Math.abs(x) <= 10.5 && z >= 35.5 && z <= 56.5;
      const onStairs = Math.abs(x) <= 6 && ((z > 2 && z < 8) || (z > 26 && z < 36));
      const onCliff = Math.hypot(x + 24, z + 6) < 6.8;

      let r = 0.25,
        g = 0.34,
        b = 0.25;
      if (onUpper || onMid || onGate || onStairs || onCliff) {
        r = 0.56;
        g = 0.55;
        b = 0.52;
      } else if (y > 9) {
        r = 0.36;
        g = 0.38;
        b = 0.35;
      }

      baseTerrainColors[i * 3] = r;
      baseTerrainColors[i * 3 + 1] = g;
      baseTerrainColors[i * 3 + 2] = b;
      colorsArr[i * 3] = r;
      colorsArr[i * 3 + 1] = g;
      colorsArr[i * 3 + 2] = b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colorsArr, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: mountainTex,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Courtyard paved flagstone inlay apron with elliptical cutout for the Lotus Pond at (15, 14)
    const courtyardShape = new THREE.Shape();
    courtyardShape.moveTo(-25.5, -12);
    courtyardShape.lineTo(25.5, -12);
    courtyardShape.lineTo(25.5, 12);
    courtyardShape.lineTo(-25.5, 12);
    courtyardShape.closePath();
    const pondHole = new THREE.Path();
    pondHole.absellipse(15, 0, 7.05, 6.05, 0, Math.PI * 2, true, 0);
    courtyardShape.holes.push(pondHole);

    const courtyardGeo = new THREE.ShapeGeometry(courtyardShape, 36);
    const courtyardPos = courtyardGeo.attributes.position as THREE.BufferAttribute;
    const courtyardUv = courtyardGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < courtyardPos.count; i++) {
      const sx = courtyardPos.getX(i);
      const sy = courtyardPos.getY(i);
      courtyardUv.setXY(i, (sx + 25.5) / 51, (sy + 12) / 24);
    }
    courtyardUv.needsUpdate = true;
    courtyardGeo.rotateX(-Math.PI / 2);

    const courtyardPlaza = new THREE.Mesh(courtyardGeo, mats.stone);
    courtyardPlaza.position.set(0, 2.82, 14);
    courtyardPlaza.receiveShadow = true;
    scene.add(courtyardPlaza);

    const upperPlaza = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 21),
      mats.stone
    );
    upperPlaza.rotation.x = -Math.PI / 2;
    upperPlaza.position.set(0, 4.82, -9.5);
    upperPlaza.receiveShadow = true;
    scene.add(upperPlaza);

    // Stone stairs treads (Lower & Upper)
    const stepGeo = new THREE.BoxGeometry(8.4, 0.24, 0.85);
    for (let i = 0; i < 11; i++) {
      const z = 35.4 - i * 0.9;
      const y = getTerrainHeight(0, z) + 0.02;
      const step = new THREE.Mesh(stepGeo, mats.stone);
      step.position.set(0, y, z);
      step.receiveShadow = true;
      scene.add(step);
    }
    for (let i = 0; i < 8; i++) {
      const z = 7.6 - i * 0.72;
      const y = getTerrainHeight(0, z) + 0.02;
      const step = new THREE.Mesh(stepGeo, mats.stone);
      step.position.set(0, y, z);
      step.receiveShadow = true;
      scene.add(step);
    }

    // ---- Architectural Temple Landmarks ----
    const allHotspotMeshes: THREE.Object3D[] = [];
    const registerHotspot = (
      id: WorldHotspotId,
      x: number,
      y: number,
      z: number,
      radius: number
    ) => {
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 10, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(x, y, z);
      hitMesh.userData.hotspotId = id;
      scene.add(hitMesh);
      allHotspotMeshes.push(hitMesh);
    };

    const gate = createMountainGate(mats);
    gate.position.set(0, getTerrainHeight(0, 44), 44);
    scene.add(gate);

    const hallObj = createGrandTempleHall(mats);
    hallObj.group.position.set(0, getTerrainHeight(0, -10) - 0.05, -10);
    scene.add(hallObj.group);

    const woodfishObj = createWoodenFishAltar(mats);
    woodfishObj.group.position.set(0, getTerrainHeight(0, -1.2), -1.2);
    scene.add(woodfishObj.group);
    registerHotspot('woodfish', 0, getTerrainHeight(0, -1.2) + 1.1, -1.2, 1.35);

    // Meditation Cushions (蒲团)
    const cushionGeo = new THREE.CylinderGeometry(0.65, 0.72, 0.18, 18);
    [
      [0, 1.1],
      [-2.3, 1.1],
      [2.3, 1.1],
    ].forEach(([cx, cz], idx) => {
      const cMesh = new THREE.Mesh(cushionGeo, mats.kasaya);
      cMesh.position.set(cx, getTerrainHeight(cx, cz) + 0.09, cz);
      cMesh.receiveShadow = true;
      scene.add(cMesh);
      if (idx === 0) {
        registerHotspot('cushion', cx, getTerrainHeight(cx, cz) + 0.35, cz, 1.1);
      }
    });

    const incense = createIncenseCauldron(mats);
    incense.position.set(0, getTerrainHeight(0, 12.5), 12.5);
    scene.add(incense);
    registerHotspot('incense', 0, getTerrainHeight(0, 12.5) + 1.2, 12.5, 1.45);

    const dryGarden = createDryGardenZone(mats);
    dryGarden.position.set(-14, getTerrainHeight(-14, 13), 13);
    scene.add(dryGarden);
    registerHotspot('garden', -14, getTerrainHeight(-14, 13) + 0.8, 13, 4.4);

    const bellObj = createBellPavilion(mats);
    bellObj.group.position.set(-19, getTerrainHeight(-19, 14), 14);
    scene.add(bellObj.group);
    registerHotspot('bell', -19, getTerrainHeight(-19, 14) + 3.0, 14, 3.2);

    const bowlObj = createSingingBowlPavilion(mats);
    bowlObj.group.position.set(-24, getTerrainHeight(-24, -6), -6);
    scene.add(bowlObj.group);
    registerHotspot('bowl', -24, getTerrainHeight(-24, -6) + 1.7, -6, 2.8);

    // ---- Lotus Pond + Water + Arch Bridge + Floating Lanterns ----
    const pondCenter = new THREE.Vector3(15, 2.52, 14);
    const waterGeo = new THREE.CircleGeometry(6.8, 36);
    waterGeo.rotateX(-Math.PI / 2);
    waterGeo.scale(1.06, 1, 0.88);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x26544c,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.86,
      reflectivity: 0.9,
    });
    const pondMesh = new THREE.Mesh(waterGeo, waterMat);
    pondMesh.position.copy(pondCenter);
    pondMesh.receiveShadow = true;
    scene.add(pondMesh);
    registerHotspot('pond', pondCenter.x, pondCenter.y + 0.3, pondCenter.z, 5.2);

    // Pooled Raindrop Water Surface Ripples on Lotus Pond
    interface WaterRippleSlot {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      age: number;
      maxAge: number;
      active: boolean;
      maxScale: number;
    }
    const rippleGeo = new THREE.RingGeometry(0.14, 0.21, 24);
    rippleGeo.rotateX(-Math.PI / 2);
    const ripplePool: WaterRippleSlot[] = [];
    for (let i = 0; i < 16; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xd6eef7,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(rippleGeo, rMat);
      rMesh.visible = false;
      rMesh.position.set(pondCenter.x, pondCenter.y + 0.032, pondCenter.z);
      scene.add(rMesh);
      ripplePool.push({
        mesh: rMesh,
        mat: rMat,
        age: 0,
        maxAge: 0.9,
        active: false,
        maxScale: 4.0,
      });
    }
    let rippleCursor = 0;
    let lastWaterHoverAudioAt = 0;
    const spawnWaterRipple = (
      wx: number,
      wz: number,
      withAudio = false,
      intensity = 0.65,
      maxScale = 3.8
    ) => {
      const slot = ripplePool[rippleCursor];
      rippleCursor = (rippleCursor + 1) % ripplePool.length;
      slot.mesh.position.set(wx, pondCenter.y + 0.034, wz);
      slot.mesh.scale.setScalar(0.5);
      slot.age = 0;
      slot.maxAge = 0.75 + Math.random() * 0.35;
      slot.maxScale = maxScale;
      slot.active = true;
      slot.mesh.visible = true;
      slot.mat.opacity = 0.72;
      if (withAudio) {
        propsRef.current.onWaterRipple?.(intensity);
      }
    };

    // Lotus pads & blossoms
    const padGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.04, 14, 1, false, 0.25, Math.PI * 1.85);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.72 });
    const lotusMat = new THREE.MeshStandardMaterial({
      color: 0xf0b5c4,
      emissive: 0x552233,
      emissiveIntensity: 0.2,
      roughness: 0.45,
    });
    [
      [12.2, 12.2],
      [17.5, 11.8],
      [13.8, 16.4],
      [18.1, 15.8],
      [11.6, 15.0],
    ].forEach(([lx, lz], i) => {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(lx, pondCenter.y + 0.02, lz);
      pad.rotation.y = i * 1.1;
      scene.add(pad);
      if (i % 2 === 0) {
        const flower = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.22, 7), lotusMat);
        flower.rotation.x = Math.PI;
        flower.position.set(lx, pondCenter.y + 0.14, lz);
        scene.add(flower);
      }
    });

    const bridge = createStoneArchBridge(mats);
    bridge.position.set(15, 2.86, 14);
    scene.add(bridge);

    // Floating Wish Lantern Layer
    const lanternLayerGroup = new THREE.Group();
    scene.add(lanternLayerGroup);
    lanternLayerGroupRef.current = lanternLayerGroup;

    const lanternBaseGeo = new THREE.CylinderGeometry(0.24, 0.18, 0.08, 8);
    const lanternShadeGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.26, 8);

    const rebuildLanterns = (list: FloatingLantern[]) => {
      while (lanternLayerGroup.children.length > 0) {
        lanternLayerGroup.remove(lanternLayerGroup.children[0]);
      }
      lanternMeshesRef.current = [];
      list.slice(0, 18).forEach((ln) => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(lanternBaseGeo, mats.agedTimber);
        const shade = new THREE.Mesh(lanternShadeGeo, mats.paperGlow);
        shade.position.y = 0.15;
        g.add(base, shade);

        const baseX = pondCenter.x + (ln.xRatio - 0.72) * 14;
        const baseZ = pondCenter.z + (ln.yRatio - 0.78) * 12;
        g.position.set(baseX, pondCenter.y + 0.05, baseZ);
        lanternLayerGroup.add(g);
        lanternMeshesRef.current.push({
          group: g,
          baseX,
          baseZ,
          phase: ln.phase,
        });
      });
    };
    rebuildLanternsRef.current = rebuildLanterns;
    rebuildLanterns(propsRef.current.lanterns);

    // ---- Stone Lanterns Along Pilgrimage Path (cap real PointLights to keep WebGL shaders lightweight) ----
    const allLanternLights: THREE.PointLight[] = [...hallObj.lanternLights];
    [
      [-5.2, 41.5],
      [5.2, 41.5],
      [-5.0, 25.5],
      [5.0, 25.5],
      [-5.2, 7.6],
      [5.2, 7.6],
      [-10.2, 13],
      [8.5, 13],
    ].forEach(([lx, lz], idx) => {
      const sl = createStoneLantern(mats, idx === 4 || idx === 5);
      sl.group.position.set(lx, getTerrainHeight(lx, lz), lz);
      scene.add(sl.group);
      if (sl.light) {
        allLanternLights.push(sl.light);
      }
    });

    // ---- Temple Variant Architecture & Forest Layer (Swappable per TempleId) ----
    const templeVariantGroup = new THREE.Group();
    scene.add(templeVariantGroup);

    let activeForest: ReturnType<typeof createMountainForest> | null = null;
    let activeBamboo: ReturnType<typeof createBambooGrove> | null = null;
    const activeVariantBuildings: THREE.Object3D[] = [];

    const applyForestSeasonColor = (s: Season) => {
      if (activeForest) {
        for (let i = 0; i < activeForest.count; i++) {
          const tint = 0.84 + (i % 5) * 0.06;
          if (s === 'spring') {
            if (i % 4 === 0) _colA.setRGB(0.86 * tint, 0.56 * tint, 0.64 * tint);
            else _colA.setRGB(0.24 * tint, 0.45 * tint, 0.27 * tint);
          } else if (s === 'summer') {
            _colA.setRGB(0.14 * tint, 0.36 * tint, 0.21 * tint);
          } else if (s === 'autumn') {
            if (i % 3 === 0) _colA.setRGB(0.74 * tint, 0.26 * tint, 0.14 * tint);
            else if (i % 3 === 1) _colA.setRGB(0.82 * tint, 0.62 * tint, 0.18 * tint);
            else _colA.setRGB(0.22 * tint, 0.32 * tint, 0.21 * tint);
          } else {
            _colA.setRGB(0.55 * tint, 0.63 * tint, 0.66 * tint);
          }
          activeForest.canopyLow.setColorAt(i, _colA);
          activeForest.canopyHigh.setColorAt(i, _colA);
        }
        if (activeForest.canopyLow.instanceColor)
          activeForest.canopyLow.instanceColor.needsUpdate = true;
        if (activeForest.canopyHigh.instanceColor)
          activeForest.canopyHigh.instanceColor.needsUpdate = true;
      }
      if (activeBamboo) {
        for (let i = 0; i < activeBamboo.count; i++) {
          const tint = 0.85 + (i % 5) * 0.06;
          if (s === 'winter') {
            _colA.setRGB(0.45 * tint, 0.58 * tint, 0.52 * tint);
          } else if (s === 'autumn') {
            _colA.setRGB(0.32 * tint, 0.5 * tint, 0.26 * tint);
          } else {
            _colA.setRGB(0.22 * tint, 0.48 * tint, 0.27 * tint);
          }
          activeBamboo.leaves.setColorAt(i, _colA);
        }
        if (activeBamboo.leaves.instanceColor)
          activeBamboo.leaves.instanceColor.needsUpdate = true;
      }
    };

    const rebuildTempleVariant = (id: TempleId) => {
      templeVariantGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      while (templeVariantGroup.children.length > 0) {
        templeVariantGroup.remove(templeVariantGroup.children[0]);
      }
      activeForest = null;
      activeBamboo = null;
      activeVariantBuildings.length = 0;

      // Distinct architectural color signature + landmark per temple
      const eastY = getTerrainHeight(20, -5);
      if (id === 'bamboo') {
        mats.lacquerWood.color.setHex(0x523b2c);
        mats.roofTile.color.setHex(0x1f3028);
        activeBamboo = createBambooGrove(templeVariantGroup);
        const teaPavilion = createTeaHearthPavilion(mats);
        teaPavilion.position.set(20, eastY, -5);
        templeVariantGroup.add(teaPavilion);
        activeVariantBuildings.push(teaPavilion);
      } else if (id === 'maple') {
        mats.lacquerWood.color.setHex(0x8e2b20);
        mats.roofTile.color.setHex(0x2a2626);
        activeForest = createMountainForest(templeVariantGroup);
        const pagoda = createPagodaTower(mats);
        pagoda.position.set(20, eastY, -5);
        templeVariantGroup.add(pagoda);
        activeVariantBuildings.push(pagoda);
      } else if (id === 'snow') {
        mats.lacquerWood.color.setHex(0x4e352b);
        mats.roofTile.color.setHex(0x262f36);
        activeForest = createMountainForest(templeVariantGroup);
        const teaPavilion = createTeaHearthPavilion(mats);
        teaPavilion.position.set(20, eastY, -5);
        templeVariantGroup.add(teaPavilion);
        activeVariantBuildings.push(teaPavilion);

        const stupas = createStoneStupaCluster(mats);
        stupas.position.set(-14, getTerrainHeight(-14, -7), -7);
        templeVariantGroup.add(stupas);
        activeVariantBuildings.push(stupas);
      } else {
        mats.lacquerWood.color.setHex(0x7c2b21);
        mats.roofTile.color.setHex(0x262c2e);
        activeForest = createMountainForest(templeVariantGroup);
        const stupaSentinel = createStoneStupaCluster(mats);
        stupaSentinel.position.set(20, eastY, -5);
        templeVariantGroup.add(stupaSentinel);
        activeVariantBuildings.push(stupaSentinel);
      }
      applyForestSeasonColor(propsRef.current.season);
    };
    rebuildTempleVariantRef.current = rebuildTempleVariant;
    rebuildTempleVariant(propsRef.current.templeId);

    // Distant hazy mountain peaks ring for macroscopic depth
    const peakGeo = new THREE.ConeGeometry(28, 36, 7);
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x263532,
      roughness: 0.95,
      flatShading: true,
    });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const dist = 102 + (i % 3) * 16;
      const peak = new THREE.Mesh(peakGeo, peakMat);
      peak.position.set(
        Math.cos(a) * dist,
        6 + (i % 4) * 4,
        Math.sin(a) * dist
      );
      peak.scale.set(1.2 + (i % 3) * 0.35, 0.8 + (i % 4) * 0.25, 1.1);
      peak.rotation.y = a;
      scene.add(peak);
    }

    // ---- Incense Smoke Plumes + Seasonal Weather Particle System ----
    const smokeCount = 24;
    const smokeGeo = new THREE.SphereGeometry(0.18, 6, 6);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe6ece8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const smokeInstanced = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
    const smokeSeeds = Array.from({ length: smokeCount }, (_, i) => ({
      t: i / smokeCount,
      drift: (Math.random() - 0.5) * 0.8,
    }));
    scene.add(smokeInstanced);

    // Procedural soft radial texture for snow & seasonal petals (avoids harsh square points)
    const softParticleCanvas = document.createElement('canvas');
    softParticleCanvas.width = 64;
    softParticleCanvas.height = 64;
    const spCtx = softParticleCanvas.getContext('2d')!;
    const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    spGrad.addColorStop(0, 'rgba(255,255,255,1)');
    spGrad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    spGrad.addColorStop(1, 'rgba(255,255,255,0)');
    spCtx.fillStyle = spGrad;
    spCtx.fillRect(0, 0, 64, 64);
    const softParticleTex = new THREE.CanvasTexture(softParticleCanvas);
    softParticleTex.colorSpace = THREE.SRGBColorSpace;

    // 1) Seasonal Blossom / Maple / Firefly Particles
    const particleCount = isSoftwareGl ? 320 : 750;
    const pPositions = new Float32Array(particleCount * 3);
    const pVelocities = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 90;
      pPositions[i * 3 + 1] = Math.random() * 32;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      pVelocities[i * 3] = (Math.random() - 0.5) * 0.6;
      pVelocities[i * 3 + 1] = -(0.9 + Math.random() * 1.1);
      pVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      map: softParticleTex,
      color: 0xf4cdd6,
      size: 0.36,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // 2) Global Rain Streaks (LineSegments) for crisp slanted downpour
    const rainCount = isSoftwareGl ? 360 : 900;
    const rainPositions = new Float32Array(rainCount * 6);
    const rainSeeds = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 86;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 86;
      rainSeeds[i * 3] = rx;
      rainSeeds[i * 3 + 1] = ry;
      rainSeeds[i * 3 + 2] = rz;
      rainPositions[i * 6] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;
      rainPositions[i * 6 + 3] = rx - 0.14;
      rainPositions[i * 6 + 4] = ry - 1.15;
      rainPositions[i * 6 + 5] = rz - 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xc2dfee,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.visible = false;
    rainLines.frustumCulled = false;
    scene.add(rainLines);

    // 3) Global Soft Snowflakes (Points with procedural radial crystal texture)
    const snowCount = isSoftwareGl ? 380 : 960;
    const snowPositions = new Float32Array(snowCount * 3);
    const snowSpeeds = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 90;
      snowPositions[i * 3 + 1] = Math.random() * 34;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      snowSpeeds[i] = 1.1 + Math.random() * 1.4;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: softParticleTex,
      color: 0xf4f8fc,
      size: 0.44,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.visible = false;
    snowPoints.frustumCulled = false;
    scene.add(snowPoints);

    // ---- Translucent Zen Practitioner ('修行者') Player Avatar + Luminous Halo + Nameplate ----
    const PLAYER_CENTER_Y = 1.18;
    const THIRD_PERSON_DIST = 7.6;
    const THIRD_PERSON_HEIGHT = 3.6;
    const monk: ArticulatedZenPractitioner = createZenPractitionerAvatar(mats, {
      robeColor: 0x8adbc4,
      kasayaColor: 0xe88d2c,
      scale: 1.24,
    });
    const getPlayerFloorY = (x: number, z: number): number => {
      let y = getTerrainHeight(x, z);
      // Courtyard flagstone apron
      if (Math.abs(x) <= 25.5 && z >= 2 && z <= 26 && Math.hypot((x - 15) / 7.2, (z - 14) / 6.2) >= 1) {
        y = Math.max(y, 2.83);
      }
      // Upper Mahavira terrace flagstone apron
      if (Math.abs(x) <= 15.5 && z >= -20 && z <= 1.5) {
        y = Math.max(y, 4.83);
      }
      // Grand Mahavira Hall front stone steps (z = -2.0 -> -3.5) and front veranda platform (z = -3.5 -> -5.0)
      if (Math.abs(x) <= 3.7 && z <= -1.9 && z >= -3.5) {
        const stepT = THREE.MathUtils.clamp((-1.9 - z) / 1.6, 0, 1);
        y = Math.max(y, 4.83 + stepT * 1.08);
      } else if (Math.abs(x) <= 9.8 && z < -3.5 && z >= -16.6) {
        y = Math.max(y, 5.91);
      }
      // Stone Arch Bridge over Lotus Pond
      if (Math.abs(z - 14) < 1.3 && Math.abs(x - 15) < 4.0) {
        const bt = (x - 15) / 7.6;
        y = Math.max(y, 2.94 + (1 - 4 * bt * bt) * 0.9);
      }
      // West Bell Pavilion & Cliffside Singing Bowl Pavilion bases
      if (Math.hypot(x + 19, z - 14) < 3.4) {
        y = Math.max(y, getTerrainHeight(-19, 14) + 0.72);
      }
      if (Math.hypot(x + 24, z + 6) < 3.2) {
        y = Math.max(y, getTerrainHeight(-24, -6) + 0.62);
      }
      return y;
    };
    const clampPlayerObstacles = (pos: THREE.Vector3) => {
      // Keep inside walkable monastery sanctuary & flanking pavilions (never behind opaque north hall wall)
      pos.x = THREE.MathUtils.clamp(pos.x, -36, 36);
      pos.z = THREE.MathUtils.clamp(pos.z, -14.8, 52);

      // Keep outside Grand Hall solid inner sanctuary walls (x in [-8.6, 8.6], z in [-15.2, -4.8])
      if (Math.abs(pos.x) < 8.6 && pos.z > -15.2 && pos.z < -4.8) {
        const dFront = Math.abs(pos.z - -4.8);
        const dLeft = Math.abs(pos.x - -8.6);
        const dRight = Math.abs(8.6 - pos.x);
        const m = Math.min(dFront, dLeft, dRight);
        if (m === dFront) pos.z = -4.8;
        else if (m === dLeft) pos.x = -8.6;
        else pos.x = 8.6;
      }
      // Keep outside side edges of Grand Hall stone pedestal when not using front stairs
      if (Math.abs(pos.x) >= 3.7 && Math.abs(pos.x) < 10.3 && pos.z > -17.0 && pos.z < -3.1) {
        if (pos.x < 0) pos.x = -10.3;
        else pos.x = 10.3;
      }
      // Keep outside Wooden Fish Altar at (0, -1.2)
      const wfDist = Math.hypot(pos.x, pos.z + 1.2);
      if (wfDist < 1.05) {
        const push = wfDist > 0.01 ? 1.05 / wfDist : 1;
        pos.x = wfDist > 0.01 ? pos.x * push : 0;
        pos.z = wfDist > 0.01 ? -1.2 + (pos.z + 1.2) * push : -0.15;
      }
      // Keep outside incense cauldron plinth at (0, 12.5)
      const incDx = pos.x;
      const incDz = pos.z - 12.5;
      const incDist = Math.hypot(incDx, incDz);
      if (incDist < 1.65) {
        const push = incDist > 0.01 ? 1.65 / incDist : 1;
        pos.x = incDist > 0.01 ? incDx * push : 0;
        pos.z = incDist > 0.01 ? 12.5 + incDz * push : 14.15;
      }
      // Keep player out of deep pond water unless walking across the stone arch bridge
      const onBridge = Math.abs(pos.z - 14) < 1.15 && Math.abs(pos.x - 15) < 4.1;
      if (!onBridge) {
        const pdx = (pos.x - 15) / 6.8;
        const pdz = (pos.z - 14) / 5.8;
        const pDist = Math.hypot(pdx, pdz);
        if (pDist < 1.0) {
          const push = pDist > 0.01 ? 1.0 / pDist : 1;
          pos.x = pDist > 0.01 ? 15 + pdx * 6.8 * push : 8.2;
          pos.z = pDist > 0.01 ? 14 + pdz * 5.8 * push : 14;
        }
      }
    };

    const monkPos = new THREE.Vector3(0, getPlayerFloorY(0, 20), 20);
    let monkYaw = Math.PI; // Facing north toward Mahavira Hall
    let walkTarget: THREE.Vector3 | null = null;
    let stridePhase = 0;
    let lastStepCheck = 0;
    monk.root.position.copy(monkPos);
    monk.root.rotation.y = monkYaw;

    // Bright dual-ring golden lotus halo + floating crown diamond + warm aura light
    const playerHaloGeo = new THREE.RingGeometry(0.56, 0.78, 36);
    playerHaloGeo.rotateX(-Math.PI / 2);
    const playerHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf4cf82,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const playerHalo = new THREE.Mesh(playerHaloGeo, playerHaloMat);
    playerHalo.position.y = 0.07;
    monk.root.add(playerHalo);

    const playerDiamondGeo = new THREE.OctahedronGeometry(0.18, 0);
    const playerDiamondMat = new THREE.MeshBasicMaterial({
      color: 0xf7d894,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    const playerDiamond = new THREE.Mesh(playerDiamondGeo, playerDiamondMat);
    playerDiamond.position.set(0, 2.98, 0);
    playerDiamond.renderOrder = 26;
    monk.root.add(playerDiamond);

    const playerBeaconGeo = new THREE.CylinderGeometry(0.03, 0.22, 3.2, 16, 1, true);
    const playerBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf4cf82,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const playerBeacon = new THREE.Mesh(playerBeaconGeo, playerBeaconMat);
    playerBeacon.position.y = 1.65;
    monk.root.add(playerBeacon);

    const walkMarkerGeo = new THREE.RingGeometry(0.28, 0.42, 24);
    walkMarkerGeo.rotateX(-Math.PI / 2);
    const walkMarkerMat = new THREE.MeshBasicMaterial({
      color: 0x9fd0be,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const walkMarker = new THREE.Mesh(walkMarkerGeo, walkMarkerMat);
    walkMarker.visible = false;
    scene.add(walkMarker);

    const playerAuraLight = new THREE.PointLight(0xffe1a6, 1.8, 8.5, 1.5);
    playerAuraLight.position.set(0, 1.4, 0.35);
    monk.root.add(playerAuraLight);

    const formatPlayerPlateTitle = (name: string) =>
      `修行者 · ${(name || '栖云行者').slice(0, 9)}`;

    const playerNameplate = createNameplateSprite(
      formatPlayerPlateTitle(propsRef.current.playerName),
      `我本人 · ${(propsRef.current.playerSubtitle || '山中行者').slice(0, 8)}`,
      '#F4CF82',
      false
    );
    playerNameplate.scale.set(2.35, 0.68, 1);
    playerNameplate.position.set(0, 2.28, 0);
    monk.root.add(playerNameplate);
    scene.add(monk.root);

    updatePlayerNameplateRef.current = (name: string, sub?: string) => {
      updateNameplateSprite(
        playerNameplate,
        formatPlayerPlateTitle(name),
        `我本人 · ${(sub || '山中行者').slice(0, 8)}`,
        '#F4CF82'
      );
    };

    // ---- Randomized Living NPCs Layer ----
    interface NpcActor {
      profile: NpcProfile;
      rig: ArticulatedMonk;
      pos: THREE.Vector3;
      yaw: number;
      wpIndex: number;
      pauseTimer: number;
      stride: number;
      greetTimer: number;
    }
    const npcLayerGroup = new THREE.Group();
    scene.add(npcLayerGroup);
    let npcActors: NpcActor[] = [];
    let npcHitboxes: THREE.Mesh[] = [];
    const npcRingGeo = new THREE.RingGeometry(0.42, 0.56, 24);
    npcRingGeo.rotateX(-Math.PI / 2);

    const rebuildNpcs = (list: NpcProfile[]) => {
      npcLayerGroup.traverse((obj) => {
        if ((obj as THREE.Sprite).isSprite) {
          const sm = (obj as THREE.Sprite).material as THREE.SpriteMaterial;
          sm.map?.dispose();
          sm.dispose();
        }
      });
      while (npcLayerGroup.children.length > 0) {
        npcLayerGroup.remove(npcLayerGroup.children[0]);
      }
      npcActors = [];
      npcHitboxes = [];

      list.forEach((npc, idx) => {
        const rig = createMonkAvatar(mats, {
          robeColor: npc.robeColor,
          kasayaColor: npc.kasayaColor,
          hasBambooHat: npc.hasBambooHat,
          hasStaff: npc.hasStaff,
          scale: 1.05 + (idx % 3) * 0.03,
        });
        const y = getPlayerFloorY(npc.spawnX, npc.spawnZ);
        const pos = new THREE.Vector3(npc.spawnX, y, npc.spawnZ);
        const yaw = npc.behavior === 'meditate' ? Math.PI : idx * 1.4;
        rig.root.position.copy(pos);
        rig.root.rotation.y = yaw;

        const npcRingMat = new THREE.MeshBasicMaterial({
          color: 0x8bb8a6,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const npcRing = new THREE.Mesh(npcRingGeo, npcRingMat);
        npcRing.position.y = 0.06;
        rig.root.add(npcRing);

        const plate = createNameplateSprite(npc.name, npc.title, '#8BB8A6', false);
        plate.scale.set(2.35, 0.68, 1);
        plate.position.set(0, 2.38, 0);
        plate.renderOrder = 22;
        rig.root.add(plate);

        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 2.1, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.y = 1.05;
        hitMesh.userData.npcId = npc.id;
        rig.root.add(hitMesh);

        npcLayerGroup.add(rig.root);
        npcHitboxes.push(hitMesh);
        npcActors.push({
          profile: npc,
          rig,
          pos,
          yaw,
          wpIndex: 1 % npc.waypoints.length,
          pauseTimer: idx * 0.8,
          stride: idx * 1.7,
          greetTimer: 0,
        });
      });
    };
    rebuildNpcsRef.current = rebuildNpcs;
    rebuildNpcs(propsRef.current.npcs);

    // ---- Input Tracking (WASD + Raycast) ----
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      keys.add(e.code);
      if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        walkTarget = null;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (propsRef.current.gameState !== 'PLAYING') {
        setHoveredHotspot(null);
        setHoveredNpc(null);
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const npcHits = raycaster.intersectObjects(npcHitboxes, false);
      if (npcHits.length > 0) {
        const npcId = npcHits[0].object.userData.npcId as string;
        const found = npcActors.find((a) => a.profile.id === npcId);
        if (found) {
          setHoveredNpc({ npc: found.profile, x: e.clientX, y: e.clientY });
          setHoveredHotspot(null);
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      setHoveredNpc(null);

      const hits = raycaster.intersectObjects(allHotspotMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.hotspotId as WorldHotspotId;
        setHoveredHotspot({ id, x: e.clientX, y: e.clientY });
        renderer.domElement.style.cursor = 'pointer';

        if (id === 'pond' && propsRef.current.weather === 'rain') {
          const waterHits = raycaster.intersectObject(pondMesh, false);
          if (waterHits.length > 0) {
            const nowTs = performance.now();
            if (nowTs - lastWaterHoverAudioAt > 170) {
              lastWaterHoverAudioAt = nowTs;
              spawnWaterRipple(waterHits[0].point.x, waterHits[0].point.z, true, 0.55, 3.2);
            }
          }
        }
      } else {
        setHoveredHotspot(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (propsRef.current.gameState !== 'PLAYING') return;
      const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dragDist > 6) return; // Ignore orbit drags

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const npcHits = raycaster.intersectObjects(npcHitboxes, false);
      if (npcHits.length > 0) {
        const npcId = npcHits[0].object.userData.npcId as string;
        const found = npcActors.find((a) => a.profile.id === npcId);
        if (found) {
          found.greetTimer = 2.6;
          found.yaw = Math.atan2(monkPos.x - found.pos.x, monkPos.z - found.pos.z);
          const quote =
            found.profile.quotes[
              Math.floor(Math.random() * found.profile.quotes.length)
            ];
          propsRef.current.onNpcInteract(found.profile, quote);
          return;
        }
      }

      const hotspotHits = raycaster.intersectObjects(allHotspotMeshes, false);
      if (hotspotHits.length > 0) {
        const id = hotspotHits[0].object.userData.hotspotId as WorldHotspotId;
        if (id === 'pond') {
          const pt = hotspotHits[0].point;
          spawnWaterRipple(pt.x, pt.z, propsRef.current.weather === 'rain', 0.95, 4.6);
        }
        propsRef.current.onHotspotInteract(id);
        return;
      }

      const groundHits = raycaster.intersectObjects(
        [terrainMesh, courtyardPlaza, upperPlaza],
        false
      );
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const nextTarget = new THREE.Vector3(
          THREE.MathUtils.clamp(pt.x, -36, 36),
          pt.y,
          THREE.MathUtils.clamp(pt.z, -14.8, 52)
        );
        clampPlayerObstacles(nextTarget);
        nextTarget.y = getPlayerFloorY(nextTarget.x, nextTarget.z);
        walkTarget = nextTarget;
        if (propsRef.current.weather === 'rain') {
          const px = pondCenter.x + (Math.random() - 0.5) * 6;
          const pz = pondCenter.z + (Math.random() - 0.5) * 5;
          spawnWaterRipple(px, pz, true, 0.45, 2.8);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ---- Resize Observer (works inside responsive panels & iframes) ----
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleResize())
        : null;
    resizeObserver?.observe(container);

    let atmoInitialized = false;
    let followGlideActive = false;
    let locatePulseTimer = 0;
    let walkStuckTimer = 0;
    let lastGameState: GameState = propsRef.current.gameState;
    let lastCamPreset: CameraPreset = propsRef.current.cameraPreset;
    let lastTempleId: TempleId = propsRef.current.templeId;
    let rainPondTimer = 0;

    const snapCameraToPlayer = (resetToCourtyard = false) => {
      if (resetToCourtyard) {
        monkPos.set(0, getPlayerFloorY(0, 20), 20);
        monkYaw = Math.PI;
        walkTarget = null;
        monk.root.position.copy(monkPos);
        monk.root.rotation.y = monkYaw;
      }
      clampPlayerObstacles(monkPos);
      // Lock target strictly onto the '修行者' center in clear third-person behind-the-back view
      const backX = -Math.sin(monkYaw);
      const backZ = -Math.cos(monkYaw);
      controls.target.set(monkPos.x, monkPos.y + PLAYER_CENTER_Y, monkPos.z);
      camera.position.set(
        monkPos.x + backX * THIRD_PERSON_DIST,
        monkPos.y + THIRD_PERSON_HEIGHT,
        monkPos.z + backZ * THIRD_PERSON_DIST
      );
      // Flush any residual OrbitControls damping velocity from title orbit or drags
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
      followGlideActive = false;
      locatePulseTimer = 2.6;
    };
    locatePlayerFnRef.current = snapCameraToPlayer;

    const onControlsStart = () => {
      followGlideActive = false;
    };
    controls.addEventListener('start', onControlsStart);

    let lastSeasonApplied: Season | null = null;
    let lastTime = performance.now();
    let totalTime = 0;
    let frameId = 0;
    let disposed = false;

    const applySeasonVisuals = (s: Season) => {
      applyForestSeasonColor(s);

      // Update terrain seasonal frost/moss vertex tint
      const vColors = terrainGeo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const br = baseTerrainColors[i * 3];
        const bg = baseTerrainColors[i * 3 + 1];
        const bb = baseTerrainColors[i * 3 + 2];
        const isStone = br > 0.5;
        if (s === 'winter') {
          vColors.setXYZ(
            i,
            THREE.MathUtils.lerp(br, 0.78, isStone ? 0.28 : 0.72),
            THREE.MathUtils.lerp(bg, 0.83, isStone ? 0.28 : 0.72),
            THREE.MathUtils.lerp(bb, 0.87, isStone ? 0.28 : 0.72)
          );
        } else if (s === 'autumn' && !isStone) {
          vColors.setXYZ(i, br * 1.18, bg * 0.96, bb * 0.75);
        } else {
          vColors.setXYZ(i, br, bg, bb);
        }
      }
      vColors.needsUpdate = true;
      mats.stone.color.setHex(s === 'winter' ? 0xcad1d6 : 0xc2beb4);
    };

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch (compileErr) {
        console.warn('[TempleWorld3D] Precompile skipped:', compileErr);
      }
    }

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl && typeof (renderer as unknown as { afterDraw?: (cb: () => void) => void }).afterDraw === 'function') {
        (renderer as unknown as { afterDraw: (cb: () => void) => void }).afterDraw(() => {
          if (!disposed) frameId = window.requestAnimationFrame(animate);
        });
      } else {
        frameId = window.requestAnimationFrame(animate);
      }
    };

    const animate = (now: number) => {
      if (disposed) return;
      try {
        const dt = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
        lastTime = now;
        totalTime += dt;

      const {
        gameState: gs,
        templeId: curTempleId,
        season: curSeason,
        solarHour: curHour,
        weather: curWeather,
        cameraPreset: curCamPreset,
        courtyardMode: curMode,
      } = propsRef.current;

      // Detect TITLE -> PLAYING, Temple switch, or preset switch back to 'follow'
      if (gs === 'PLAYING' && lastGameState !== 'PLAYING') {
        snapCameraToPlayer(true);
      } else if (curTempleId !== lastTempleId) {
        snapCameraToPlayer(true);
      } else if (curCamPreset === 'follow' && lastCamPreset !== 'follow') {
        snapCameraToPlayer(false);
      }
      lastGameState = gs;
      lastCamPreset = curCamPreset;
      lastTempleId = curTempleId;

      // 1. Season Sync
      if (lastSeasonApplied !== curSeason) {
        lastSeasonApplied = curSeason;
        applySeasonVisuals(curSeason);
      }

      // 2. Global Seasonal & Solar Dynamic Lighting System
      evaluateAtmosphere(curHour, curSeason, curWeather, atmoTarget);
      const blend = atmoInitialized ? 1 - Math.exp(-5.5 * dt) : 1;
      atmoInitialized = true;

      bgColor.lerp(atmoTarget.skyColor, blend);
      fog.color.copy(bgColor);
      fog.density = THREE.MathUtils.lerp(fog.density, atmoTarget.fogDensity, blend);

      sunLight.position.lerp(atmoTarget.sunPosition, blend);
      sunLight.color.lerp(atmoTarget.sunColor, blend);
      sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, atmoTarget.sunIntensity, blend);

      hemiLight.color.lerp(atmoTarget.hemiSkyColor, blend);
      hemiLight.groundColor.lerp(atmoTarget.hemiGroundColor, blend);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, atmoTarget.hemiIntensity, blend);

      rimLight.position.lerp(atmoTarget.rimPosition, blend);
      rimLight.color.lerp(atmoTarget.rimColor, blend);
      rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, atmoTarget.rimIntensity, blend);

      renderer.toneMappingExposure = THREE.MathUtils.lerp(
        renderer.toneMappingExposure,
        atmoTarget.exposure,
        blend
      );
      scene.environmentIntensity = THREE.MathUtils.lerp(
        scene.environmentIntensity,
        atmoTarget.envIntensity,
        blend
      );

      // Update celestial discs in distant sky
      sunDisc.position.copy(atmoTarget.sunPosition).multiplyScalar(2.9);
      sunDiscMat.color.copy(atmoTarget.sunColor);
      sunDiscMat.opacity =
        atmoTarget.dayFactor > 0.04 && curWeather !== 'rain'
          ? THREE.MathUtils.clamp(atmoTarget.dayFactor * 0.92, 0, 0.92)
          : 0;
      sunDisc.visible = sunDiscMat.opacity > 0.02;

      moonDisc.position.copy(atmoTarget.moonPosition).multiplyScalar(3.0);
      moonDiscMat.opacity =
        atmoTarget.dayFactor < 0.7 && curWeather !== 'rain'
          ? THREE.MathUtils.clamp((1 - atmoTarget.dayFactor) * 0.85, 0, 0.85)
          : 0;
      moonDisc.visible = moonDiscMat.opacity > 0.02;

      // Valley Mist Ribbon follows fog density & drifts subtly
      mistRingMat.color.copy(fog.color).lerp(_colA.setHex(0xffffff), 0.25);
      mistRingMat.opacity = THREE.MathUtils.clamp((fog.density - 0.0055) * 24, 0.03, 0.34);
      mistLayer.position.y = 1.3 + Math.sin(totalTime * 0.25) * 0.22;

      // Temple stone lanterns & hanging palace lights warm up smoothly at twilight/night
      const nightFactor = 1 - atmoTarget.dayFactor;
      const flicker = 0.96 + Math.sin(totalTime * 5.2) * 0.04;
      const lanternGlow = (0.18 + atmoTarget.lanternFactor * 4.2) * flicker;
      mats.paperGlow.emissiveIntensity = 0.35 + atmoTarget.lanternFactor * 2.0;
      for (let i = 0; i < allLanternLights.length; i++) {
        allLanternLights[i].intensity = lanternGlow;
      }

      // 3. Monk Locomotion & Gestures
      let moving = false;
      if (gs === 'PLAYING' && curMode !== 'meditate') {
        let moveX = 0;
        let moveZ = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;

        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.8 : 4.2;

        if (moveX !== 0 || moveZ !== 0) {
          walkStuckTimer = 0;
          camera.getWorldDirection(_forward);
          _forward.y = 0;
          _forward.normalize();
          _right.crossVectors(_forward, THREE.Object3D.DEFAULT_UP).normalize();
          _moveVec
            .set(0, 0, 0)
            .addScaledVector(_forward, moveZ)
            .addScaledVector(_right, moveX)
            .normalize();
          monkPos.x = THREE.MathUtils.clamp(monkPos.x + _moveVec.x * speed * dt, -36, 36);
          monkPos.z = THREE.MathUtils.clamp(monkPos.z + _moveVec.z * speed * dt, -14.8, 52);
          const targetYaw = Math.atan2(_moveVec.x, _moveVec.z);
          let diff = targetYaw - monkYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          monkYaw += diff * Math.min(1, dt * 10);
          moving = true;
        } else if (walkTarget) {
          const dx = walkTarget.x - monkPos.x;
          const dz = walkTarget.z - monkPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.35) {
            walkTarget = null;
            walkStuckTimer = 0;
          } else {
            _prevMonkXZ.set(monkPos.x, monkPos.z);
            monkPos.x += (dx / dist) * 4.2 * dt;
            monkPos.z += (dz / dist) * 4.2 * dt;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - monkYaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            monkYaw += diff * Math.min(1, dt * 10);
            moving = true;
          }
        }
      }

      // Snap monk elevation cleanly to plaza / terrain / bridge & enforce wall clearance
      clampPlayerObstacles(monkPos);
      if (walkTarget && moving && keys.size === 0) {
        const moved = Math.hypot(monkPos.x - _prevMonkXZ.x, monkPos.z - _prevMonkXZ.y);
        if (moved < 0.012) {
          walkStuckTimer += dt;
          if (walkStuckTimer > 0.35) {
            walkTarget = null;
            walkStuckTimer = 0;
          }
        } else {
          walkStuckTimer = 0;
        }
      }
      const targetY = getPlayerFloorY(monkPos.x, monkPos.z);
      monkPos.y = THREE.MathUtils.damp(monkPos.y, targetY, 14, dt);
      monk.root.position.copy(monkPos);
      monk.root.rotation.y = monkYaw;

      // Animate translucent Zen '修行者' aura elements (orbiting prayer beads, halo & breathing core)
      monk.beadRingGroup.rotation.y = totalTime * 0.72;
      monk.zenHaloRing.rotation.z = totalTime * 0.35;
      monk.lotusBaseGroup.rotation.y = -totalTime * 0.25;
      const coreScale = 0.96 + Math.sin(totalTime * 2.2) * 0.06;
      monk.innerCore.scale.set(coreScale, 1, coreScale);

      const pulse = animPulseRef.current;
      if (curMode === 'meditate') {
        // Seated lotus pose near cushion
        monk.bodyGroup.position.y = THREE.MathUtils.damp(monk.bodyGroup.position.y, -0.34, 8, dt);
        monk.leftLeg.rotation.x = THREE.MathUtils.damp(monk.leftLeg.rotation.x, -1.25, 8, dt);
        monk.rightLeg.rotation.x = THREE.MathUtils.damp(monk.rightLeg.rotation.x, -1.25, 8, dt);
        monk.leftArm.rotation.x = THREE.MathUtils.damp(monk.leftArm.rotation.x, -0.45, 8, dt);
        monk.rightArm.rotation.x = THREE.MathUtils.damp(monk.rightArm.rotation.x, -0.45, 8, dt);
        monk.headGroup.rotation.x = Math.sin(totalTime * 0.9) * 0.04;
      } else {
        monk.bodyGroup.position.y = THREE.MathUtils.damp(monk.bodyGroup.position.y, 0, 10, dt);
        if (moving) {
          stridePhase += dt * 7.5;
          const swing = Math.sin(stridePhase) * 0.45;
          monk.leftLeg.rotation.x = swing;
          monk.rightLeg.rotation.x = -swing;
          monk.leftArm.rotation.x = -swing * 0.65;
          monk.rightArm.rotation.x = swing * 0.65;
          monk.bodyGroup.position.y = Math.abs(Math.cos(stridePhase)) * 0.045;
          if (Math.floor(stridePhase / Math.PI) !== lastStepCheck) {
            lastStepCheck = Math.floor(stridePhase / Math.PI);
            propsRef.current.onFootstep();
            if (curWeather === 'rain' && Math.hypot(monkPos.x - pondCenter.x, monkPos.z - pondCenter.z) < 8.5) {
              spawnWaterRipple(
                pondCenter.x + (Math.random() - 0.5) * 4.5,
                pondCenter.z + (Math.random() - 0.5) * 4.0,
                true,
                0.55,
                3.1
              );
            }
          }
        } else {
          monk.leftLeg.rotation.x = THREE.MathUtils.damp(monk.leftLeg.rotation.x, 0, 10, dt);
          monk.rightLeg.rotation.x = THREE.MathUtils.damp(monk.rightLeg.rotation.x, 0, 10, dt);
          monk.leftArm.rotation.x = THREE.MathUtils.damp(monk.leftArm.rotation.x, 0, 10, dt);
          monk.rightArm.rotation.x = THREE.MathUtils.damp(monk.rightArm.rotation.x, 0, 10, dt);
        }

        if (pulse.bowTimer > 0) {
          pulse.bowTimer = Math.max(0, pulse.bowTimer - dt);
          const bend = Math.sin((pulse.bowTimer / 1.25) * Math.PI);
          monk.bodyGroup.rotation.x = bend * 0.35;
          monk.leftArm.rotation.x = -bend * 0.95;
          monk.rightArm.rotation.x = -bend * 0.95;
        } else if (pulse.strikeTimer > 0) {
          pulse.strikeTimer = Math.max(0, pulse.strikeTimer - dt);
          const hit = Math.sin((pulse.strikeTimer / 0.36) * Math.PI);
          monk.rightArm.rotation.x = -hit * 1.1;
          monk.bodyGroup.rotation.x = hit * 0.08;
        } else {
          monk.bodyGroup.rotation.x = THREE.MathUtils.damp(monk.bodyGroup.rotation.x, 0, 10, dt);
        }
      }

      // 4. Autonomous NPC Stroll, Meditation & Greeting Behaviors
      for (let i = 0; i < npcActors.length; i++) {
        const npc = npcActors[i];
        const r = npc.rig;
        if (npc.greetTimer > 0) {
          npc.greetTimer = Math.max(0, npc.greetTimer - dt);
          const bend = Math.sin(Math.min(1, npc.greetTimer / 1.4) * Math.PI) * 0.3;
          r.bodyGroup.rotation.x = bend;
          r.leftArm.rotation.x = -bend * 2.4;
          r.rightArm.rotation.x = -bend * 2.4;
          r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0, 10, dt);
          r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, 0, 10, dt);
        } else if (npc.profile.behavior === 'meditate') {
          r.bodyGroup.position.y = -0.34;
          r.leftLeg.rotation.x = -1.25;
          r.rightLeg.rotation.x = -1.25;
          r.leftArm.rotation.x = -0.45;
          r.rightArm.rotation.x = -0.45;
          r.headGroup.rotation.x = Math.sin(totalTime * 0.9 + i) * 0.04;
        } else if (npc.profile.behavior === 'contemplate') {
          r.bodyGroup.rotation.x = THREE.MathUtils.damp(r.bodyGroup.rotation.x, 0, 8, dt);
          r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 0, 8, dt);
          r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 0, 8, dt);
          r.headGroup.rotation.y = Math.sin(totalTime * 0.45 + i * 1.3) * 0.28;
        } else {
          // Strolling between monastery waypoints
          r.bodyGroup.rotation.x = THREE.MathUtils.damp(r.bodyGroup.rotation.x, 0, 8, dt);
          if (npc.pauseTimer > 0) {
            npc.pauseTimer = Math.max(0, npc.pauseTimer - dt);
            r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, 0, 10, dt);
            r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, 0, 10, dt);
            r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, 0, 10, dt);
            r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 0, 10, dt);
          } else {
            const wp = npc.profile.waypoints[npc.wpIndex];
            const dx = wp[0] - npc.pos.x;
            const dz = wp[1] - npc.pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.45) {
              npc.wpIndex = (npc.wpIndex + 1) % npc.profile.waypoints.length;
              npc.pauseTimer = 2.2 + ((i * 7) % 3);
            } else {
              const spd = 1.65;
              npc.pos.x += (dx / dist) * spd * dt;
              npc.pos.z += (dz / dist) * spd * dt;
              const targetYaw = Math.atan2(dx, dz);
              let diff = targetYaw - npc.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              npc.yaw += diff * Math.min(1, dt * 6);

              npc.stride += dt * 4.8;
              const sw = Math.sin(npc.stride) * 0.36;
              r.leftLeg.rotation.x = sw;
              r.rightLeg.rotation.x = -sw;
              r.leftArm.rotation.x = -sw * 0.55;
              r.rightArm.rotation.x = sw * 0.55;
              r.bodyGroup.position.y = Math.abs(Math.cos(npc.stride)) * 0.03;
            }
          }
        }

        let ny = getPlayerFloorY(npc.pos.x, npc.pos.z);
        npc.pos.y = THREE.MathUtils.damp(npc.pos.y, ny, 12, dt);
        r.root.position.copy(npc.pos);
        r.root.rotation.y = npc.yaw;
      }

      // 4b. Interactive Props Animations
      if (Math.abs(pulse.bellVel) > 0.001 || Math.abs(pulse.bellAngle) > 0.001) {
        const accel = -14 * pulse.bellAngle - 1.2 * pulse.bellVel;
        pulse.bellVel += accel * dt;
        pulse.bellAngle += pulse.bellVel * dt;
        bellObj.bellPivot.rotation.z = pulse.bellAngle;
      }

      if (pulse.woodfishBounce > 0) {
        pulse.woodfishBounce = Math.max(0, pulse.woodfishBounce - dt * 4.2);
        const s = 1 + Math.sin(pulse.woodfishBounce * Math.PI) * 0.14;
        woodfishObj.woodfishMesh.scale.set(s, 1 / s, s);
      } else {
        woodfishObj.woodfishMesh.scale.set(1, 1, 1);
      }

      if (pulse.bowlPulse > 0) {
        pulse.bowlPulse = Math.max(0, pulse.bowlPulse - dt * 1.4);
        const s = 1 + Math.sin(totalTime * 42) * 0.03 * pulse.bowlPulse;
        bowlObj.bowlMesh.scale.set(s, 1, s);
      }

      // Floating wish lanterns gentle drift & bob
      for (let i = 0; i < lanternMeshesRef.current.length; i++) {
        const lm = lanternMeshesRef.current[i];
        lm.group.position.x = lm.baseX + Math.sin(totalTime * 0.35 + lm.phase) * 0.35;
        lm.group.position.z = lm.baseZ + Math.cos(totalTime * 0.28 + lm.phase) * 0.3;
        lm.group.position.y = pondCenter.y + 0.04 + Math.sin(totalTime * 1.6 + lm.phase) * 0.02;
        lm.group.rotation.z = Math.sin(totalTime * 1.1 + lm.phase) * 0.05;
      }

      // 5. Incense Smoke Plume
      pulse.incenseBoost = Math.max(0, pulse.incenseBoost - dt * 0.35);
      const incenseBaseY = getTerrainHeight(0, 12.5) + 1.35;
      for (let i = 0; i < smokeCount; i++) {
        const seed = smokeSeeds[i];
        seed.t = (seed.t + dt * (0.24 + pulse.incenseBoost * 0.12)) % 1;
        const h = seed.t * 4.5;
        const sway = Math.sin(totalTime * 1.4 + i) * 0.35 * seed.t + seed.drift * seed.t;
        _dummy.position.set(sway, incenseBaseY + h, 12.5 + Math.cos(totalTime + i) * 0.2 * seed.t);
        const sc = (0.35 + seed.t * 1.4) * (1 - seed.t * 0.45);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        smokeInstanced.setMatrixAt(i, _dummy.matrix);
      }
      smokeInstanced.instanceMatrix.needsUpdate = true;

      // 6. Global Weather & Seasonal Particle Systems + Pond Raindrop Ripples
      const isRain = curWeather === 'rain';
      const isSnow = curWeather === 'snow' || (curSeason === 'winter' && !isRain);

      // 6a. Rain Streaks (LineSegments)
      rainLines.visible = isRain;
      if (isRain) {
        const rAttr = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let rx = rainSeeds[i * 3] - 2.2 * dt;
          let ry = rainSeeds[i * 3 + 1] - 24.0 * dt;
          let rz = rainSeeds[i * 3 + 2] - 1.2 * dt;
          if (ry < 0) {
            ry = 30 + Math.random() * 4;
            rx = monkPos.x + (Math.random() - 0.5) * 82;
            rz = monkPos.z + (Math.random() - 0.5) * 82;
          }
          rainSeeds[i * 3] = rx;
          rainSeeds[i * 3 + 1] = ry;
          rainSeeds[i * 3 + 2] = rz;
          rainPositions[i * 6] = rx;
          rainPositions[i * 6 + 1] = ry;
          rainPositions[i * 6 + 2] = rz;
          rainPositions[i * 6 + 3] = rx - 0.14;
          rainPositions[i * 6 + 4] = ry - 1.15;
          rainPositions[i * 6 + 5] = rz - 0.08;
        }
        rAttr.needsUpdate = true;

        rainPondTimer += dt;
        if (rainPondTimer >= 0.14) {
          rainPondTimer = 0;
          const angle = Math.random() * Math.PI * 2;
          const rad = Math.sqrt(Math.random()) * 5.6;
          spawnWaterRipple(
            pondCenter.x + Math.cos(angle) * rad * 1.02,
            pondCenter.z + Math.sin(angle) * rad * 0.84,
            false,
            0.35,
            2.9 + Math.random() * 1.4
          );
        }
      }

      // 6b. Update active water surface ripples
      for (let i = 0; i < ripplePool.length; i++) {
        const slot = ripplePool[i];
        if (!slot.active) continue;
        slot.age += dt;
        const progress = slot.age / slot.maxAge;
        if (progress >= 1) {
          slot.active = false;
          slot.mesh.visible = false;
        } else {
          const sc = 0.5 + progress * slot.maxScale;
          slot.mesh.scale.setScalar(sc);
          slot.mat.opacity = (1 - progress) * (1 - progress) * 0.72;
        }
      }

      // 6c. Soft Layered Snowflakes
      snowPoints.visible = isSnow;
      if (isSnow) {
        const sAttr = snowGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < snowCount; i++) {
          let sx = snowPositions[i * 3] + Math.sin(totalTime * 1.15 + i * 0.7) * 0.85 * dt;
          let sy = snowPositions[i * 3 + 1] - snowSpeeds[i] * 1.35 * dt;
          let sz = snowPositions[i * 3 + 2] + Math.cos(totalTime * 0.9 + i * 0.5) * 0.65 * dt;
          if (sy < 0) {
            sy = 31 + Math.random() * 3;
            sx = monkPos.x + (Math.random() - 0.5) * 84;
            sz = monkPos.z + (Math.random() - 0.5) * 84;
          }
          snowPositions[i * 3] = sx;
          snowPositions[i * 3 + 1] = sy;
          snowPositions[i * 3 + 2] = sz;
        }
        sAttr.needsUpdate = true;
      }

      // 6d. Seasonal Blossom Petals / Autumn Leaves / Fireflies
      particles.visible = !isRain && !isSnow;
      if (particles.visible) {
        const pAttr = particleGeo.attributes.position as THREE.BufferAttribute;
        particleMat.color.setHex(
          curSeason === 'spring'
            ? 0xf5c4cf
            : curSeason === 'autumn'
              ? 0xd67442
              : nightFactor > 0.5
                ? 0xe8e28a
                : 0xd9e8d4
        );
        particleMat.size = curSeason === 'summer' && nightFactor > 0.5 ? 0.34 : 0.38;
        particleMat.opacity =
          curWeather === 'clear' && curSeason === 'summer' && nightFactor < 0.3 ? 0.24 : 0.8;

        for (let i = 0; i < particleCount; i++) {
          let px = pPositions[i * 3] + (pVelocities[i * 3] + Math.sin(totalTime * 0.65 + i) * 0.9) * dt;
          let py = pPositions[i * 3 + 1] + pVelocities[i * 3 + 1] * 0.9 * dt;
          let pz = pPositions[i * 3 + 2] + pVelocities[i * 3 + 2] * dt;
          if (py < 0) {
            py = 31;
            px = monkPos.x + (Math.random() - 0.5) * 78;
            pz = monkPos.z + (Math.random() - 0.5) * 78;
          }
          pPositions[i * 3] = px;
          pPositions[i * 3 + 1] = py;
          pPositions[i * 3 + 2] = pz;
        }
        pAttr.needsUpdate = true;
      }

      // 7. Camera Framing, Distance-Adaptive Beacons, Minimap & Occlusion Guard
      const camDist = camera.position.distanceTo(monkPos);
      const markerScale = THREE.MathUtils.clamp(camDist / 12.0, 0.9, 2.2);
      playerHalo.visible = true;
      playerHalo.rotation.z = totalTime * 0.45;
      playerDiamond.visible = true;
      playerDiamond.rotation.y = totalTime * 1.5;
      playerDiamond.position.y = 2.68 + Math.sin(totalTime * 2.8) * 0.06;
      playerDiamond.scale.setScalar(markerScale * 0.85);
      playerNameplate.scale.set(2.25 * markerScale, 0.65 * markerScale, 1);
      // Only show tall beacon pillar when camera is far away (e.g., overview mode) so it never blocks third-person view
      playerBeacon.visible = gs === 'PLAYING' && camDist > 20;
      playerBeaconMat.opacity = THREE.MathUtils.clamp((camDist - 20) * 0.015, 0.1, 0.24);

      if (walkTarget && gs === 'PLAYING') {
        walkMarker.visible = true;
        walkMarker.position.set(walkTarget.x, getPlayerFloorY(walkTarget.x, walkTarget.z) + 0.05, walkTarget.z);
        walkMarker.scale.setScalar(0.9 + Math.sin(totalTime * 6) * 0.12);
      } else {
        walkMarker.visible = false;
      }

      if (locatePulseTimer > 0) {
        locatePulseTimer = Math.max(0, locatePulseTimer - dt);
        const pulseScale = 1 + Math.sin(totalTime * 10) * 0.28 + 0.15;
        playerHalo.scale.setScalar(pulseScale);
        playerHaloMat.opacity = 0.96;
      } else {
        playerHalo.scale.setScalar(1 + Math.sin(totalTime * 2.4) * 0.08);
        playerHaloMat.opacity = gs === 'PLAYING' ? 0.86 : 0.72;
      }

      if (gs === 'TITLE') {
        // Third-person courtyard showcase keeping the translucent '修行者' clearly visible in right-center view
        const orbitA = 0.24 + Math.sin(totalTime * 0.22) * 0.36;
        _targetGoal.set(monkPos.x - 1.9, monkPos.y + PLAYER_CENTER_Y, monkPos.z);
        _camGoal.set(
          monkPos.x + Math.sin(orbitA) * 8.4 - 1.2,
          monkPos.y + 3.7 + Math.sin(totalTime * 0.3) * 0.25,
          monkPos.z + Math.cos(orbitA) * 8.4
        );
        camera.position.lerp(_camGoal, Math.min(1, dt * 3.0));
        controls.target.lerp(_targetGoal, Math.min(1, dt * 3.5));
        controls.update();
      } else if (curCamPreset === 'overview') {
        _targetGoal.set(0, 4.0, 10);
        controls.target.lerp(_targetGoal, Math.min(1, dt * 3.5));
        if (!moving) {
          _camGoal.set(34, 30, 48);
          camera.position.lerp(_camGoal, Math.min(1, dt * 1.4));
        }
        controls.update();
      } else if (curCamPreset === 'contemplate') {
        _targetGoal.set(monkPos.x, monkPos.y + PLAYER_CENTER_Y, monkPos.z - 2.0);
        _camGoal.set(monkPos.x, monkPos.y + 4.4, monkPos.z + 9.6);
        controls.target.lerp(_targetGoal, Math.min(1, dt * 3.5));
        camera.position.lerp(_camGoal, Math.min(1, dt * 2.8));
        controls.update();
      } else {
        // 'follow' third-person chase mode: strictly lock controls.target onto the '修行者' center every frame
        _targetGoal.set(monkPos.x, monkPos.y + PLAYER_CENTER_Y, monkPos.z);
        if (followGlideActive) {
          _camGoal.set(
            monkPos.x - Math.sin(monkYaw) * THIRD_PERSON_DIST,
            monkPos.y + THIRD_PERSON_HEIGHT,
            monkPos.z - Math.cos(monkYaw) * THIRD_PERSON_DIST
          );
          const glideAlpha = 1 - Math.exp(-6.5 * dt);
          controls.target.lerp(_targetGoal, glideAlpha);
          camera.position.lerp(_camGoal, glideAlpha);
          if (
            camera.position.distanceTo(_camGoal) < 0.14 &&
            controls.target.distanceTo(_targetGoal) < 0.08
          ) {
            controls.target.copy(_targetGoal);
            followGlideActive = false;
          }
        } else {
          // Translate camera by the exact player center delta so OrbitControls keeps the '修行者' pinned at screen center (0, 0)
          _targetDelta.copy(_targetGoal).sub(controls.target);
          controls.target.copy(_targetGoal);
          camera.position.add(_targetDelta);
        }
        controls.update();
      }

      // Clamp camera above ground/terraces & clear any architectural wall/roof between camera and player
      const camGround =
        Math.max(
          getTerrainHeight(camera.position.x, camera.position.z),
          getPlayerFloorY(camera.position.x, camera.position.z)
        ) + 1.35;
      if (camera.position.y < camGround) {
        camera.position.y = camGround;
      }
      if (gs === 'PLAYING' && curCamPreset === 'follow') {
        if (camera.position.y < monkPos.y + 1.85) {
          camera.position.y = THREE.MathUtils.lerp(
            camera.position.y,
            monkPos.y + 2.0,
            Math.min(1, dt * 8)
          );
        }
        if (
          Math.abs(camera.position.x) < 11.2 &&
          camera.position.z < -2.2 &&
          camera.position.z > -17.8 &&
          camera.position.y < 14.5
        ) {
          camera.position.y = Math.max(camera.position.y, 14.5);
        }

        _losOrigin.set(monkPos.x, monkPos.y + PLAYER_CENTER_Y, monkPos.z);
        _losDir.copy(camera.position).sub(_losOrigin);
        const losDist = _losDir.length();
        if (losDist > controls.minDistance + 0.35) {
          _losDir.divideScalar(losDist);
          losRaycaster.set(_losOrigin, _losDir);
          losRaycaster.near = 0.25;
          losRaycaster.far = losDist - 0.2;
          const occluders: THREE.Object3D[] = [
            hallObj.group,
            bellObj.group,
            bowlObj.group,
            gate,
            ...activeVariantBuildings,
          ];
          const losHits = losRaycaster.intersectObjects(occluders, true);
          if (losHits.length > 0 && losHits[0].distance > 0.5) {
            const clearDist = Math.max(controls.minDistance + 0.1, losHits[0].distance - 0.45);
            _camGoal.copy(_losOrigin).addScaledVector(_losDir, clearDist);
            camera.position.lerp(_camGoal, Math.min(1, dt * 12));
          }
        }
        // Hard third-person safety guard: never let camera sit closer than 4.6m (no first-person clipping)
        _losDir.copy(camera.position).sub(controls.target);
        const finalDist = _losDir.length();
        if (finalDist < controls.minDistance) {
          if (finalDist > 0.01) {
            _losDir.divideScalar(finalDist);
          } else {
            _losDir.set(-Math.sin(monkYaw), 0.4, -Math.cos(monkYaw)).normalize();
          }
          camera.position.copy(controls.target).addScaledVector(_losDir, controls.minDistance);
        }
        // Keep camera pointed strictly at the '修行者' center after any ground/occlusion adjustment
        camera.lookAt(controls.target);
      }

      try {
        renderer.render(scene, camera);
      } catch (renderErr) {
        console.error('[TempleWorld3D] WebGL render error:', renderErr);
        disposed = true;
        setWebglUnavailable(true);
        return;
      }

      // Update live 2D Minimap & off-screen player indicator (direct DOM refs = zero React re-renders)
      if (minimapPlayerRef.current) {
        const mx = THREE.MathUtils.clamp(((monkPos.x + 36) / 72) * 100, 4, 96);
        const mz = THREE.MathUtils.clamp(((monkPos.z + 18) / 70) * 100, 4, 96);
        minimapPlayerRef.current.style.left = `${mx}%`;
        minimapPlayerRef.current.style.top = `${mz}%`;
        minimapPlayerRef.current.style.transform = `translate(-50%, -50%) rotate(${-monkYaw + Math.PI}rad)`;
      }
      for (let i = 0; i < npcActors.length; i++) {
        const dot = minimapNpcDotsRef.current[i];
        if (!dot) continue;
        const nx = THREE.MathUtils.clamp(((npcActors[i].pos.x + 36) / 72) * 100, 4, 96);
        const nz = THREE.MathUtils.clamp(((npcActors[i].pos.z + 18) / 70) * 100, 4, 96);
        dot.style.left = `${nx}%`;
        dot.style.top = `${nz}%`;
      }
      if (offscreenBtnRef.current) {
        if (gs === 'PLAYING') {
          _projVec.set(monkPos.x, monkPos.y + 1.35, monkPos.z).project(camera);
          const isOffscreen =
            _projVec.z > 1 ||
            Math.abs(_projVec.x) > 0.95 ||
            Math.abs(_projVec.y) > 0.9;
          offscreenBtnRef.current.style.display = isOffscreen ? 'inline-flex' : 'none';
        } else {
          offscreenBtnRef.current.style.display = 'none';
        }
      }

        scheduleNext();
      } catch (loopErr) {
        console.error('[TempleWorld3D] Frame loop error:', loopErr);
        disposed = true;
        setWebglUnavailable(true);
      }
    };

    frameId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      roomEnv?.dispose();
      envTarget?.dispose();
      pmrem?.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      particleGeo.dispose();
      particleMat.dispose();
      rainGeo.dispose();
      rainMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      softParticleTex.dispose();
      rippleGeo.dispose();
      npcRingGeo.dispose();
      playerHaloGeo.dispose();
      playerHaloMat.dispose();
      playerDiamondGeo.dispose();
      playerDiamondMat.dispose();
      playerBeaconGeo.dispose();
      playerBeaconMat.dispose();
      walkMarkerGeo.dispose();
      walkMarkerMat.dispose();
      stoneTex.dispose();
      mountainTex.dispose();
      woodTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
    } catch (initErr) {
      console.error('[TempleWorld3D] Scene initialization failed:', initErr);
      controls.dispose();
      roomEnv?.dispose();
      envTarget?.dispose();
      pmrem?.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      setWebglUnavailable(true);
      return;
    }
  }, []);

  const triggerLocateSelf = () => {
    if (propsRef.current.onRequestFollowCamera) {
      propsRef.current.onRequestFollowCamera();
    } else {
      locatePlayerFnRef.current?.(false);
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />
      {webglUnavailable && (
        <div className="absolute inset-0 bg-gradient-to-b from-[#17211D] via-[#121815] to-[#0D110F] flex items-center justify-center p-6">
          <div className="max-w-sm rounded-xl border border-white/10 bg-[#141A17]/95 p-5 text-center space-y-2">
            <div className="font-display text-base text-[#EAE6DF]">
              禅院静景模式
            </div>
            <p className="text-xs text-[#9C988F] leading-relaxed">
              当前设备暂未开启 3D WebGL 加速，晨课、木鱼、正念呼吸、禅师茶谈与云端档案仍可正常使用。
            </p>
          </div>
        </div>
      )}

      {/* Off-screen player locator badge */}
      <button
        ref={offscreenBtnRef}
        type="button"
        onClick={triggerLocateSelf}
        style={{ display: 'none' }}
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-20 items-center gap-1.5 rounded-lg border border-[#F4CF82]/60 bg-[#171A14]/95 px-3.5 py-2 text-xs text-[#F7DC9C] shadow-xl hover:bg-[#23261C] cursor-pointer"
      >
        <span className="w-2 h-2 rounded-full bg-[#F4CF82]" />
        <span>「我 · {playerName || '栖云行者'}」在当前画面外 · 点击回到身旁 (C)</span>
      </button>

      {/* Compact Monastery Radar / Minimap showing Player (Gold) & Fellow Monks (Jade) */}
      {gameState === 'PLAYING' && !webglUnavailable && (
        <button
          type="button"
          onClick={triggerLocateSelf}
          title="禅院方位微图：金色为您本人，青色为院内行者。点击将镜头回到身旁 (C)"
          className="fixed bottom-24 right-4 z-15 w-28 h-28 rounded-xl border border-white/15 bg-[#121714]/92 p-1.5 shadow-xl text-left hover:border-[#D8B37C]/55 transition-colors cursor-pointer hidden sm:block"
        >
          <div className="relative w-full h-full rounded-lg bg-[#18201C] overflow-hidden border border-white/5">
            {/* Temple landmarks schematic */}
            <div
              className="absolute bg-[#D8B37C]/22 border border-[#D8B37C]/45 rounded-xs"
              style={{ left: '36%', top: '3%', width: '28%', height: '14%' }}
              title="大雄宝殿"
            />
            <div
              className="absolute rounded-full bg-[#2F6A60]/70 border border-[#5B8C7A]/40"
              style={{ left: '62%', top: '38%', width: '19%', height: '17%' }}
              title="放生荷塘"
            />
            <div
              className="absolute bg-[#C9C2B2]/25 border border-white/15 rounded-xs"
              style={{ left: '22%', top: '38%', width: '16%', height: '13%' }}
              title="枯山水"
            />
            <div
              className="absolute bg-white/15 rounded-xs"
              style={{ left: '44%', top: '86%', width: '12%', height: '6%' }}
              title="山门"
            />

            {/* Fellow Practitioners (NPCs) */}
            {npcs.map((n, idx) => (
              <div
                key={n.id}
                ref={(el) => {
                  minimapNpcDotsRef.current[idx] = el;
                }}
                style={{
                  left: `${THREE.MathUtils.clamp(((n.spawnX + 36) / 72) * 100, 4, 96)}%`,
                  top: `${THREE.MathUtils.clamp(((n.spawnZ + 18) / 70) * 100, 4, 96)}%`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute w-2 h-2 rounded-full bg-[#7EC4AC] border border-[#0E1512]"
              />
            ))}

            {/* Player Avatar Arrow (Gold) */}
            <div
              ref={minimapPlayerRef}
              style={{ left: '50%', top: '54%', transform: 'translate(-50%, -50%)' }}
              className="absolute w-3.5 h-3.5 flex items-center justify-center"
            >
              <span className="block w-2.5 h-2.5 rounded-full bg-[#F7D894] border border-[#1A140B] shadow" />
            </div>

            <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] text-[#B8B2A6] pointer-events-none">
              <span className="text-[#F4CF82]">● 修行者(我)</span>
              <span className="text-[#8BB8A6]">● 行者({npcs.length})</span>
            </div>
          </div>
        </button>
      )}

      {/* Crisp floating hotspot or NPC inspection label (zero backdrop-blur) */}
      {gameState === 'PLAYING' && hoveredNpc && (
        <div
          style={{
            left: Math.min(window.innerWidth - 190, hoveredNpc.x + 14),
            top: Math.max(16, hoveredNpc.y - 16),
          }}
          className="pointer-events-none fixed z-30 rounded-lg border border-[#8BB8A6]/45 bg-[#121714]/95 px-3 py-1.5 shadow-lg"
        >
          <div className="text-xs font-medium text-[#F0ECE4]">
            {hoveredNpc.npc.title} · {hoveredNpc.npc.name}
          </div>
          <div className="text-[11px] text-[#8BB8A6]">点击行礼问禅</div>
        </div>
      )}

      {gameState === 'PLAYING' && !hoveredNpc && hoveredHotspot && (
        <div
          style={{
            left: Math.min(window.innerWidth - 180, hoveredHotspot.x + 14),
            top: Math.max(16, hoveredHotspot.y - 16),
          }}
          className="pointer-events-none fixed z-30 rounded-lg border border-[#D8B37C]/35 bg-[#121714]/95 px-3 py-1.5 shadow-lg"
        >
          <div className="text-xs font-medium text-[#F0ECE4]">
            {HOTSPOT_META[hoveredHotspot.id].label}
          </div>
          <div className="text-[11px] text-[#B8B2A6]">
            {HOTSPOT_META[hoveredHotspot.id].hint}
          </div>
        </div>
      )}
    </div>
  );
};
