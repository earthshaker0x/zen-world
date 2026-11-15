import * as THREE from 'three';
import { Season, Weather } from '../types/zen';

export interface AtmosphereState {
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPosition: THREE.Vector3;
  moonPosition: THREE.Vector3;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  rimPosition: THREE.Vector3;
  exposure: number;
  envIntensity: number;
  lanternFactor: number;
  sunElevationDeg: number;
  shadowLengthRatio: number;
  dayFactor: number; // 0 = deep night, 1 = full day
}

interface SeasonProfile {
  sunrise: number;
  sunset: number;
  maxElevationDeg: number;
  noonSky: number;
  dawnSky: number;
  duskSky: number;
  nightSky: number;
  noonSun: number;
  dawnSun: number;
  duskSun: number;
  hemiDayGround: number;
  baseFog: number;
  morningMistBoost: number;
}

const SEASON_PROFILES: Record<Season, SeasonProfile> = {
  spring: {
    sunrise: 5.75,
    sunset: 18.5,
    maxElevationDeg: 58,
    noonSky: 0x6f98ad,
    dawnSky: 0xdca596, // Soft sakura-peach dawn
    duskSky: 0xc97b72,
    nightSky: 0x0e1824,
    noonSun: 0xfff5e4,
    dawnSun: 0xffc39c,
    duskSun: 0xff9b78,
    hemiDayGround: 0x455843, // Tender spring moss bounce
    baseFog: 0.0076,
    morningMistBoost: 0.0045,
  },
  summer: {
    sunrise: 5.0,
    sunset: 19.35,
    maxElevationDeg: 74,
    noonSky: 0x5584a8,
    dawnSky: 0xd99e73,
    duskSky: 0xd16c4a,
    nightSky: 0x0b1522,
    noonSun: 0xfff9ed,
    dawnSun: 0xffb77a,
    duskSun: 0xff8952,
    hemiDayGround: 0x3b4d39,
    baseFog: 0.0064,
    morningMistBoost: 0.0032,
  },
  autumn: {
    sunrise: 6.15,
    sunset: 17.85,
    maxElevationDeg: 48,
    noonSky: 0x618299,
    dawnSky: 0xd89364,
    duskSky: 0xc9633d, // Rich amber-maple dusk
    nightSky: 0x0f1621,
    noonSun: 0xffeccf,
    dawnSun: 0xffae6b,
    duskSun: 0xff7e45,
    hemiDayGround: 0x544533, // Warm fallen-leaf ground bounce
    baseFog: 0.0062,
    morningMistBoost: 0.0036,
  },
  winter: {
    sunrise: 7.05,
    sunset: 16.85,
    maxElevationDeg: 34, // Low winter sun -> perpetually long poetic shadows
    noonSky: 0x7b8f9e,
    dawnSky: 0xb99b9d,
    duskSky: 0x997987,
    nightSky: 0x0c1420,
    noonSun: 0xf4f6ff, // Crisp cool winter sunlight
    dawnSun: 0xffc6aa,
    duskSun: 0xf09b88,
    hemiDayGround: 0x6d7882, // Snow-albedo sky bounce
    baseFog: 0.0082,
    morningMistBoost: 0.0042,
  },
};

// Pre-allocated scratch colors so evaluating every frame creates zero GC
const _cNoonSky = new THREE.Color();
const _cDawnSky = new THREE.Color();
const _cDuskSky = new THREE.Color();
const _cNightSky = new THREE.Color();
const _cNoonSun = new THREE.Color();
const _cDawnSun = new THREE.Color();
const _cDuskSun = new THREE.Color();
const _cMoonSun = new THREE.Color(0x88acd8);
const _cDayGround = new THREE.Color();
const _cNightGround = new THREE.Color(0x13191e);
const _cWeatherTint = new THREE.Color();

export function createAtmosphereState(): AtmosphereState {
  return {
    skyColor: new THREE.Color(0x618299),
    fogColor: new THREE.Color(0x618299),
    fogDensity: 0.0068,
    sunColor: new THREE.Color(0xffeccf),
    sunIntensity: 2.0,
    sunPosition: new THREE.Vector3(30, 35, 25),
    moonPosition: new THREE.Vector3(-30, 35, -25),
    hemiSkyColor: new THREE.Color(0xc8dcf0),
    hemiGroundColor: new THREE.Color(0x455843),
    hemiIntensity: 0.72,
    rimColor: new THREE.Color(0x9ab8d8),
    rimIntensity: 0.35,
    rimPosition: new THREE.Vector3(-25, 18, -32),
    exposure: 1.06,
    envIntensity: 0.65,
    lanternFactor: 0.15,
    sunElevationDeg: 35,
    shadowLengthRatio: 1.4,
    dayFactor: 1,
  };
}

/**
 * Evaluates physically grounded global atmosphere, sun/moon shadow angles,
 * seasonal color temperature, and valley mist density into `out` without allocating.
 */
export function evaluateAtmosphere(
  solarHour: number,
  season: Season,
  weather: Weather,
  out: AtmosphereState
): AtmosphereState {
  const h = ((solarHour % 24) + 24) % 24;
  const prof = SEASON_PROFILES[season];

  _cNoonSky.setHex(prof.noonSky);
  _cDawnSky.setHex(prof.dawnSky);
  _cDuskSky.setHex(prof.duskSky);
  _cNightSky.setHex(prof.nightSky);

  _cNoonSun.setHex(prof.noonSun);
  _cDawnSun.setHex(prof.dawnSun);
  _cDuskSun.setHex(prof.duskSun);
  _cDayGround.setHex(prof.hemiDayGround);

  const dayDuration = prof.sunset - prof.sunrise;
  const twilightSpan = 1.35; // hours of dawn / dusk transition

  // Normalized daylight progress: 0 at sunrise, 0.5 at solar noon, 1 at sunset
  const rawDayT = (h - prof.sunrise) / dayDuration;
  const isSunUp = h >= prof.sunrise - 0.35 && h <= prof.sunset + 0.35;

  // Smooth daylight weight (0 = full night, 1 = full day)
  const dawnRamp = THREE.MathUtils.smoothstep(
    h,
    prof.sunrise - twilightSpan,
    prof.sunrise + twilightSpan * 0.85
  );
  const duskRamp =
    1 -
    THREE.MathUtils.smoothstep(
      h,
      prof.sunset - twilightSpan * 0.85,
      prof.sunset + twilightSpan
    );
  const dayFactor = THREE.MathUtils.clamp(Math.min(dawnRamp, duskRamp), 0, 1);
  out.dayFactor = dayFactor;

  // Dawn & dusk golden weights (peak right near horizon crossings)
  const dawnGlow = Math.exp(-Math.pow((h - prof.sunrise) / 0.95, 2));
  const duskGlow = Math.exp(-Math.pow((h - prof.sunset) / 0.95, 2));

  // 1. Sky Color Grading
  out.skyColor.copy(_cNightSky).lerp(_cNoonSky, dayFactor);
  if (dawnGlow > 0.01) out.skyColor.lerp(_cDawnSky, dawnGlow * 0.78);
  if (duskGlow > 0.01) out.skyColor.lerp(_cDuskSky, duskGlow * 0.82);

  // Weather atmospheric desaturation & sky tinting
  if (weather === 'mist') {
    _cWeatherTint.setHex(0x98a8a6);
    out.skyColor.lerp(_cWeatherTint, 0.42);
  } else if (weather === 'rain') {
    _cWeatherTint.setHex(0x4a5961);
    out.skyColor.lerp(_cWeatherTint, 0.48);
  } else if (weather === 'snow') {
    _cWeatherTint.setHex(0xaab7c2);
    out.skyColor.lerp(_cWeatherTint, 0.38);
  }

  // 2. Solar & Lunar Orbital Trajectory (drives realistic shadow length & azimuth sweep)
  const clampedDayT = THREE.MathUtils.clamp(rawDayT, -0.06, 1.06);
  const sunArc = clampedDayT * Math.PI; // 0 = East horizon, PI/2 = South noon, PI = West horizon
  const maxElevRad = THREE.MathUtils.degToRad(prof.maxElevationDeg);

  // Elevation rises smoothly from 4 deg at horizon to seasonal peak at noon
  const elevSin = Math.max(0.065, Math.sin(THREE.MathUtils.clamp(sunArc, 0.07, Math.PI - 0.07)));
  const elevRad = elevSin * maxElevRad;
  const elevDeg = THREE.MathUtils.radToDeg(elevRad);
  out.sunElevationDeg = isSunUp ? elevDeg : 26;
  out.shadowLengthRatio = 1 / Math.tan(Math.max(0.11, elevRad));

  const sunDist = 64;
  // Azimuth sweeps from East (+X) through South (+Z) to West (-X)
  const azimX = Math.cos(sunArc) * Math.cos(elevRad) * sunDist;
  const azimZ = Math.sin(sunArc) * Math.cos(elevRad) * sunDist * 0.68 + 6;
  const sunY = Math.sin(elevRad) * sunDist;

  // Moon travels opposite nocturnal arc
  const nightElapsed =
    h >= prof.sunset ? h - prof.sunset : h + (24 - prof.sunset);
  const nightSpan = 24 - dayDuration;
  const moonArc = THREE.MathUtils.clamp(nightElapsed / nightSpan, 0, 1) * Math.PI;
  const moonElevRad = THREE.MathUtils.degToRad(
    22 + Math.sin(moonArc) * 32
  );
  out.moonPosition.set(
    -Math.cos(moonArc) * Math.cos(moonElevRad) * sunDist,
    Math.sin(moonElevRad) * sunDist,
    -Math.sin(moonArc) * Math.cos(moonElevRad) * sunDist * 0.55 - 8
  );

  // Primary shadow-casting key light smoothly transitions to moonlight when sun drops below horizon
  const sunKeyWeight = THREE.MathUtils.smoothstep(
    h,
    prof.sunrise - 0.3,
    prof.sunrise + 0.55
  ) * (1 - THREE.MathUtils.smoothstep(h, prof.sunset - 0.55, prof.sunset + 0.3));

  if (sunKeyWeight >= 0.08) {
    out.sunPosition.set(azimX, Math.max(5.2, sunY), azimZ);
  } else {
    out.sunPosition.copy(out.moonPosition);
  }

  // 3. Key Light Color & Intensity
  out.sunColor.copy(_cMoonSun).lerp(_cNoonSun, sunKeyWeight);
  if (dawnGlow > 0.01) out.sunColor.lerp(_cDawnSun, dawnGlow * 0.85 * sunKeyWeight);
  if (duskGlow > 0.01) out.sunColor.lerp(_cDuskSun, duskGlow * 0.9 * sunKeyWeight);

  const weatherKeyMul =
    weather === 'rain' ? 0.55 : weather === 'mist' ? 0.68 : weather === 'snow' ? 0.76 : 1.0;
  const dayKeyIntensity = (1.35 + elevSin * 1.15) * sunKeyWeight;
  const moonKeyIntensity = (0.48 + Math.sin(moonArc) * 0.14) * (1 - sunKeyWeight);
  out.sunIntensity = (dayKeyIntensity + moonKeyIntensity) * weatherKeyMul;

  // 4. Hemisphere Fill & Back Rim Light
  out.hemiSkyColor.copy(out.skyColor).lerp(_cNoonSun, dayFactor * 0.25);
  out.hemiGroundColor.copy(_cNightGround).lerp(_cDayGround, dayFactor);
  out.hemiIntensity = THREE.MathUtils.lerp(0.32, 0.88, dayFactor) *
    (weather === 'rain' ? 0.82 : 1.0);

  out.rimColor
    .setHex(0x6d8bb5)
    .lerp(duskGlow > dawnGlow ? _cDuskSun : _cDawnSun, Math.max(dawnGlow, duskGlow) * 0.7);
  out.rimIntensity = THREE.MathUtils.lerp(0.28, 0.45, Math.max(dayFactor, Math.max(dawnGlow, duskGlow)));
  out.rimPosition.set(-out.sunPosition.x * 0.65, 22, -out.sunPosition.z * 0.75);

  // 5. Valley Fog Density (peaks at sunrise mountain inversion & misty/rainy weather)
  const morningMist =
    Math.exp(-Math.pow((h - (prof.sunrise + 0.35)) / 1.6, 2)) *
    prof.morningMistBoost;
  const twilightMist =
    Math.exp(-Math.pow((h - (prof.sunset + 0.2)) / 1.4, 2)) *
    (prof.morningMistBoost * 0.55);
  const weatherFog =
    weather === 'mist'
      ? 0.0115
      : weather === 'rain'
        ? 0.0062
        : weather === 'snow'
          ? 0.0072
          : 0.0;

  out.fogColor.copy(out.skyColor);
  out.fogDensity = prof.baseFog + morningMist + twilightMist + weatherFog;

  // 6. Exposure, IBL Environment Intensity & Temple Lantern Warmth
  out.exposure = THREE.MathUtils.lerp(0.94, 1.1, dayFactor) +
    Math.max(dawnGlow, duskGlow) * 0.06;
  out.envIntensity = THREE.MathUtils.lerp(0.26, 0.74, dayFactor) *
    (weather === 'rain' ? 0.78 : 1.0);

  // Stone & palace lanterns brighten smoothly from twilight through night
  out.lanternFactor = THREE.MathUtils.clamp(1 - dayFactor * 1.15, 0.04, 1.0);

  return out;
}
