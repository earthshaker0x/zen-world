import * as THREE from 'three';

/**
 * Macroscopic 200m x 200m Chinese mountain valley heightfield.
 * Every structure, tree, bridge, and actor queries this analytical function
 * so nothing ever floats above or sinks beneath the terrain.
 */
export function getTerrainHeight(x: number, z: number): number {
  // Flat stepped terraces for the temple complex
  // 1. Upper Mahavira Terrace (大雄宝殿台基): x in [-16, 16], z in [-20, 2]
  if (Math.abs(x) <= 16 && z >= -20 && z <= 2) {
    return 4.8;
  }

  // Upper staircase connecting middle courtyard (z=8, y=2.8) to upper terrace (z=2, y=4.8)
  if (Math.abs(x) <= 5.5 && z > 2 && z < 8) {
    const t = (8 - z) / 6;
    return 2.8 + t * 2.0;
  }

  // 2. Middle Courtyard Plaza (中庭广场): x in [-26, 26], z in [2, 26]
  if (Math.abs(x) <= 26 && z >= 2 && z <= 26) {
    // Carve lotus pond basin on east courtyard: center (15, 14), radius ~7.2
    const pondDist = Math.hypot((x - 15) / 7.2, (z - 14) / 6.2);
    if (pondDist < 1) {
      return 2.8 - (1 - pondDist * pondDist) * 1.35;
    }
    return 2.8;
  }

  // Lower pilgrimage stairs connecting approach (z=36, y=0.4) to middle courtyard (z=26, y=2.8)
  if (Math.abs(x) <= 5.5 && z > 26 && z < 36) {
    const t = (36 - z) / 10;
    return 0.4 + t * 2.4;
  }

  // 3. Mountain Gate Approach (山门道): x in [-10, 10], z in [36, 56]
  if (Math.abs(x) <= 10 && z >= 36 && z <= 56) {
    return 0.4;
  }

  // 4. Cliffside Meditation Overlook (观云亭): center (-24, -6), radius 6.5
  const cliffDist = Math.hypot(x + 24, z + 6);
  if (cliffDist < 6.5) {
    return 5.4;
  }

  // 5. East Sanctuary Overlook (塔院 / 听雨茶亭): center (20, -5), radius 6.2
  const eastDist = Math.hypot(x - 20, z + 5);
  if (eastDist < 6.2) {
    return 4.9;
  }

  // Surrounding rolling mountain ridges & deep valley floor
  const distFromCenter = Math.hypot(x, z);
  const valleySlope = Math.max(0, (distFromCenter - 30) * 0.14);
  const ridge =
    Math.sin(x * 0.055) * Math.cos(z * 0.05) * 4.2 +
    Math.sin(x * 0.12 + z * 0.09) * 1.4;

  // Back mountain peak rises behind the temple (z < -24)
  const backPeak = z < -22 ? Math.pow((-22 - z) * 0.08, 1.35) * 9.5 : 0;

  // Front valley drops gently below the mountain gate (z > 56)
  const frontDrop = z > 54 ? -(z - 54) * 0.16 : 0;

  const base = 1.6 + valleySlope + ridge + backPeak + frontDrop;

  // Smooth blend near courtyard edges
  const courtyardMaskX = Math.max(0, Math.abs(x) - 26);
  const courtyardMaskZ = z < -20 ? -20 - z : z > 36 ? z - 36 : 0;
  const edgeDist = Math.hypot(courtyardMaskX, courtyardMaskZ);
  const blend = THREE.MathUtils.smoothstep(edgeDist, 0, 10);

  return THREE.MathUtils.lerp(2.4, base, blend);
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
