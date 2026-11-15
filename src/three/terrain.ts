import * as THREE from 'three';

/**
 * Macroscopic 520m x 520m Chinese mountain valley heightfield (6x expanded monastery complex).
 * Every structure, tree, bridge, and actor queries this analytical function
 * so nothing ever floats above or sinks beneath the terrain.
 */
export function getTerrainHeight(x: number, z: number): number {
  // 1. Upper Mahavira Terrace (大雄宝殿崇台): x in [-46, 46], z in [-64, -12]
  if (Math.abs(x) <= 46 && z >= -64 && z <= -12) {
    return 7.6;
  }

  // Upper Imperial Dragon Stairway connecting central courtyard (z=-2, y=4.8) to upper terrace (z=-12, y=7.6)
  if (Math.abs(x) <= 10.5 && z > -12 && z < -2) {
    const t = (-2 - z) / 10;
    return 4.8 + t * 2.8;
  }

  // 2. Central Grand Courtyard & East/West Cloister Precinct (中庭大广场): x in [-68, 68], z in [-12, 34]
  if (Math.abs(x) <= 68 && z >= -12 && z <= 34) {
    // Carve expansive lotus pond basin on east courtyard: center (31, 10), radii (11.5, 9.2)
    const pondDist = Math.hypot((x - 31) / 11.5, (z - 10) / 9.2);
    if (pondDist < 1) {
      return 4.8 - (1 - pondDist * pondDist) * 1.65;
    }
    return 4.8;
  }

  // Middle Ceremonial Steps connecting forecourt (z=40, y=3.2) to central courtyard (z=34, y=4.8)
  if (Math.abs(x) <= 9.5 && z > 34 && z < 40) {
    const t = (40 - z) / 6;
    return 3.2 + t * 1.6;
  }

  // 3. Forecourt Bell & Drum Plaza (前庭钟鼓广场): x in [-54, 54], z in [40, 66]
  if (Math.abs(x) <= 54 && z >= 40 && z <= 66) {
    return 3.2;
  }

  // Lower 24-Step Pilgrimage Stairway connecting outer approach (z=90, y=0.4) to forecourt (z=66, y=3.2)
  if (Math.abs(x) <= 10.5 && z > 66 && z < 90) {
    const t = (90 - z) / 24;
    return 0.4 + t * 2.8;
  }

  // 4. Outer Mountain Gate Avenue (山门御道): x in [-18, 18], z in [90, 124]
  if (Math.abs(x) <= 18 && z >= 90 && z <= 124) {
    return 0.4;
  }

  // 5. West Cliffside Singing Bowl Overlook (西崖观云台): center (-58, -24), radius 10.5
  const cliffDist = Math.hypot(x + 58, z + 24);
  if (cliffDist < 10.5) {
    return 8.8;
  }
  // Connecting West Stone Ridge Path from (-46, -20) to (-58, -24)
  if (x <= -40 && x >= -60 && Math.abs(z + 22) <= 4.2) {
    const t = THREE.MathUtils.clamp((-40 - x) / 18, 0, 1);
    return 7.6 + t * 1.2;
  }

  // 6. East Sanctuary Pagoda/Tea Overlook (东岭塔茶台): center (56, -22), radius 10.5
  const eastDist = Math.hypot(x - 56, z + 22);
  if (eastDist < 10.5) {
    return 8.2;
  }
  if (x >= 40 && x <= 58 && Math.abs(z + 22) <= 4.2) {
    const t = THREE.MathUtils.clamp((x - 40) / 16, 0, 1);
    return 7.6 + t * 0.6;
  }

  // 7. Surrounding Rolling Mountain Ridges & Deep Valley Floor
  const distFromCenter = Math.hypot(x, z);
  const valleySlope = Math.max(0, (distFromCenter - 78) * 0.11);
  const ridge =
    Math.sin(x * 0.026) * Math.cos(z * 0.024) * 7.5 +
    Math.sin(x * 0.06 + z * 0.045) * 2.4;

  // Back mountain range rises behind the sanctuary (z < -68)
  const backPeak = z < -66 ? Math.pow((-66 - z) * 0.04, 1.35) * 16.0 : 0;

  // Front valley drops gently below the outer mountain gate (z > 124)
  const frontDrop = z > 122 ? -(z - 122) * 0.12 : 0;

  const base = 2.4 + valleySlope + ridge + backPeak + frontDrop;

  // Smooth blend near sanctuary terrace edges
  const courtyardMaskX = Math.max(0, Math.abs(x) - 68);
  const courtyardMaskZ = z < -64 ? -64 - z : z > 66 ? z - 66 : 0;
  const edgeDist = Math.hypot(courtyardMaskX, courtyardMaskZ);
  const blend = THREE.MathUtils.smoothstep(edgeDist, 0, 18);

  return THREE.MathUtils.lerp(4.2, base, blend);
}

/**
 * Procedural stone flagstone + moss CanvasTexture (zero external URLs)
 */
export function createStoneTexture(
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5B5C56';
  ctx.fillRect(0, 0, 512, 512);

  // Mineral grain
  for (let i = 0; i < 4000; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const shade = 75 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 6})`;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Flagstone mortar grid
  ctx.strokeStyle = 'rgba(28, 30, 27, 0.55)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    const offset = (y / 64) % 2 === 0 ? 0 : 48;
    for (let x = offset; x < 512; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/**
 * Procedural natural mountain terrain texture
 */
export function createMountainTexture(
  renderer: THREE.WebGLRenderer
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334033';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 3.5;
    const pick = Math.random();
    ctx.fillStyle =
      pick < 0.45
        ? 'rgba(65, 82, 58, 0.35)'
        : pick < 0.8
          ? 'rgba(42, 54, 41, 0.4)'
          : 'rgba(92, 86, 74, 0.25)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

/**
 * Procedural radial contact shadow texture
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Procedural wood grain texture for pillars and beams
 */
export function createWoodTexture(
  renderer: THREE.WebGLRenderer,
  baseHex = '#5E241C'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(24, 10, 8, 0.22)';
  for (let x = 0; x < 256; x += 6) {
    ctx.lineWidth = 1 + Math.random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 3, 85, x - 3, 170, x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}
