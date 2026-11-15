import React, { useEffect, useRef, useState } from 'react';
import { BREATH_PATTERNS } from '../data/zenContent';
import { BreathPattern } from '../types/zen';

interface BreathGuideOverlayProps {
  onPhaseChime: (pitch: number) => void;
  onSessionComplete: (minutes: number) => void;
  onAddMeditatedSeconds: (sec: number) => void;
}

type Phase = 'inhale' | 'holdIn' | 'exhale' | 'holdOut';

const PHASE_LABEL: Record<Phase, string> = {
  inhale: '吸气 · 纳山岚',
  holdIn: '止息 · 观自在',
  exhale: '呼气 · 散尘劳',
  holdOut: '空静 · 待新息',
};

const DURATIONS = [
  { label: '3 分钟', seconds: 180 },
  { label: '5 分钟', seconds: 300 },
  { label: '10 分钟', seconds: 600 },
  { label: '无尽静坐', seconds: 0 },
];

interface BreathParticle {
  angle: number;
  baseRadius: number;
  angularSpeed: number;
  size: number;
  phaseOffset: number;
  depth: number;
  tone: 'jade' | 'gold' | 'mist';
}

interface RippleWave {
  radius: number;
  maxRadius: number;
  alpha: number;
  tone: 'jade' | 'gold';
}

export const BreathGuideOverlay: React.FC<BreathGuideOverlayProps> = ({
  onPhaseChime,
  onSessionComplete,
  onAddMeditatedSeconds,
}) => {
  const [pattern, setPattern] = useState<BreathPattern>(BREATH_PATTERNS[0]);
  const [durationSec, setDurationSec] = useState<number>(300);
  const [running, setRunning] = useState<boolean>(false);
  const [elapsedInSession, setElapsedInSession] = useState<number>(0);
  const [phase, setPhase] = useState<Phase>('inhale');
  const [phaseProgress, setPhaseProgress] = useState<number>(0);
  const [phaseRemaining, setPhaseRemaining] = useState<number>(pattern.inhale);
  const [completedBanner, setCompletedBanner] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const breathVisualRef = useRef({
    running: false,
    phase: 'inhale' as Phase,
    progress: 0,
    breathLevel: 0.25, // 0 (empty) -> 1 (full)
  });

  const stateRef = useRef({
    phase: 'inhale' as Phase,
    phaseElapsed: 0,
    totalElapsed: 0,
    secondAccumulator: 0,
  });

  const resetSession = (nextPattern = pattern) => {
    setRunning(false);
    setElapsedInSession(0);
    setPhase('inhale');
    setPhaseProgress(0);
    setPhaseRemaining(nextPattern.inhale);
    setCompletedBanner(false);
    stateRef.current = {
      phase: 'inhale',
      phaseElapsed: 0,
      totalElapsed: 0,
      secondAccumulator: 0,
    };
    breathVisualRef.current = {
      running: false,
      phase: 'inhale',
      progress: 0,
      breathLevel: 0.25,
    };
  };

  // Sync breath level for particle wave simulation
  useEffect(() => {
    const level =
      phase === 'inhale'
        ? phaseProgress
        : phase === 'holdIn'
          ? 1
          : phase === 'exhale'
            ? 1 - phaseProgress
            : 0;
    breathVisualRef.current = {
      running,
      phase,
      progress: phaseProgress,
      breathLevel: running ? level : 0.28,
    };
  }, [running, phase, phaseProgress]);

  // Center Particle Wave System synced with breath phase & frequency
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particleCount = 108;
    const particles: BreathParticle[] = Array.from({ length: particleCount }, (_, idx) => {
      const ring = idx % 3;
      return {
        angle: (idx / particleCount) * Math.PI * 2 + Math.random() * 0.25,
        baseRadius: 0.28 + ring * 0.22 + Math.random() * 0.16,
        angularSpeed: (ring % 2 === 0 ? 1 : -1) * (0.14 + Math.random() * 0.18),
        size: 1.3 + Math.random() * 2.1,
        phaseOffset: Math.random() * Math.PI * 2,
        depth: 0.55 + Math.random() * 0.45,
        tone: idx % 7 === 0 ? 'gold' : idx % 3 === 0 ? 'mist' : 'jade',
      };
    });

    const ripples: RippleWave[] = [];
    let lastPhase: Phase = breathVisualRef.current.phase;
    let rippleAccum = 0;

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth || 420;
      const h = parent.clientHeight || 300;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let smoothLevel = 0.28;

    const renderFrame = (now: number) => {
      const dt = Math.max(0.001, Math.min(0.05, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      const vis = breathVisualRef.current;
      smoothLevel += (vis.breathLevel - smoothLevel) * Math.min(1, dt * 6);

      const width = canvas.clientWidth || 420;
      const height = canvas.clientHeight || 300;
      const cx = width / 2;
      const cy = height / 2;
      const maxSpan = Math.min(width, height) * 0.47;

      ctx.clearRect(0, 0, width, height);

      // Spawn soft concentric breath waves on phase transitions or during exhale/inhale
      if (vis.running) {
        if (vis.phase !== lastPhase) {
          lastPhase = vis.phase;
          if (vis.phase === 'exhale' || vis.phase === 'inhale') {
            ripples.push({
              radius: vis.phase === 'exhale' ? maxSpan * 0.24 : maxSpan * 0.88,
              maxRadius: maxSpan,
              alpha: 0.48,
              tone: vis.phase === 'exhale' ? 'jade' : 'gold',
            });
          }
        }
        rippleAccum += dt;
        const interval = vis.phase === 'exhale' ? 0.65 : vis.phase === 'inhale' ? 0.85 : 1.4;
        if (rippleAccum >= interval && ripples.length < 7) {
          rippleAccum = 0;
          ripples.push({
            radius: vis.phase === 'inhale' ? maxSpan * 0.92 : maxSpan * 0.22,
            maxRadius: maxSpan,
            alpha: vis.phase === 'holdIn' || vis.phase === 'holdOut' ? 0.24 : 0.36,
            tone: vis.phase === 'holdIn' ? 'gold' : 'jade',
          });
        }
      } else {
        lastPhase = vis.phase;
        rippleAccum += dt;
        if (rippleAccum >= 2.2 && ripples.length < 3) {
          rippleAccum = 0;
          ripples.push({
            radius: maxSpan * 0.28,
            maxRadius: maxSpan * 0.92,
            alpha: 0.2,
            tone: 'jade',
          });
        }
      }

      // Draw concentric breath wave rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        const inward = vis.running && vis.phase === 'inhale';
        if (inward) {
          rp.radius -= dt * maxSpan * 0.42;
          rp.alpha -= dt * 0.26;
          if (rp.radius <= maxSpan * 0.16 || rp.alpha <= 0.01) {
            ripples.splice(i, 1);
            continue;
          }
        } else {
          rp.radius += dt * maxSpan * (vis.phase === 'exhale' ? 0.52 : 0.32);
          rp.alpha -= dt * (vis.phase === 'exhale' ? 0.28 : 0.18);
          if (rp.radius >= rp.maxRadius || rp.alpha <= 0.01) {
            ripples.splice(i, 1);
            continue;
          }
        }

        ctx.save();
        ctx.beginPath();
        // Harmonic wavy contour around ring center
        const segments = 64;
        const waveAmp = vis.running ? (vis.phase === 'exhale' ? 3.8 : 2.4) : 1.6;
        for (let s = 0; s <= segments; s++) {
          const theta = (s / segments) * Math.PI * 2;
          const wave =
            Math.sin(theta * 5 + elapsed * 2.2) * waveAmp +
            Math.cos(theta * 3 - elapsed * 1.5) * (waveAmp * 0.5);
          const rr = Math.max(8, rp.radius + wave);
          const px = cx + Math.cos(theta) * rr;
          const py = cy + Math.sin(theta) * rr;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle =
          rp.tone === 'gold'
            ? `rgba(216, 179, 124, ${rp.alpha.toFixed(3)})`
            : `rgba(139, 184, 166, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();
      }

      // Draw gentle qi particles driven by breath expansion/contraction frequency
      const breathExpand = 0.52 + smoothLevel * 0.62;
      const harmonicFreq = vis.phase === 'holdIn' ? 2.4 : 1.65;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const speedMul =
          !vis.running
            ? 0.45
            : vis.phase === 'inhale'
              ? 1.05
              : vis.phase === 'holdIn'
                ? 0.6
                : vis.phase === 'exhale'
                  ? 0.85
                  : 0.35;
        p.angle += p.angularSpeed * speedMul * dt;

        const rippleOffset =
          Math.sin(elapsed * harmonicFreq + p.phaseOffset + p.baseRadius * 6) *
          (vis.running ? 9 : 4);
        const radius = Math.max(
          26,
          p.baseRadius * maxSpan * breathExpand + rippleOffset
        );
        const px = cx + Math.cos(p.angle) * radius;
        const py = cy + Math.sin(p.angle) * radius;

        const shimmer =
          0.55 + 0.45 * Math.sin(elapsed * 2.1 + p.phaseOffset);
        const alpha =
          (vis.running ? 0.32 + smoothLevel * 0.42 : 0.24) * p.depth * shimmer;

        const rgba =
          p.tone === 'gold'
            ? `rgba(216, 179, 124, ${alpha.toFixed(3)})`
            : p.tone === 'mist'
              ? `rgba(220, 232, 228, ${alpha.toFixed(3)})`
              : `rgba(139, 184, 166, ${alpha.toFixed(3)})`;

        ctx.fillStyle = rgba;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (0.85 + smoothLevel * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let last = performance.now();

    const getPhaseDuration = (p: Phase, pat: BreathPattern) => {
      if (p === 'inhale') return pat.inhale;
      if (p === 'holdIn') return pat.holdIn;
      if (p === 'exhale') return pat.exhale;
      return pat.holdOut;
    };

    const nextNonZeroPhase = (current: Phase, pat: BreathPattern): Phase => {
      const order: Phase[] = ['inhale', 'holdIn', 'exhale', 'holdOut'];
      let idx = order.indexOf(current);
      for (let i = 0; i < 4; i++) {
        idx = (idx + 1) % 4;
        if (getPhaseDuration(order[idx], pat) > 0) return order[idx];
      }
      return 'inhale';
    };

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const st = stateRef.current;
      st.phaseElapsed += dt;
      st.totalElapsed += dt;
      st.secondAccumulator += dt;

      if (st.secondAccumulator >= 1) {
        const wholeSec = Math.floor(st.secondAccumulator);
        st.secondAccumulator -= wholeSec;
        onAddMeditatedSeconds(wholeSec);
        setElapsedInSession(Math.floor(st.totalElapsed));
      }

      const curDur = getPhaseDuration(st.phase, pattern);
      if (st.phaseElapsed >= curDur) {
        st.phaseElapsed = 0;
        const nextP = nextNonZeroPhase(st.phase, pattern);
        st.phase = nextP;
        setPhase(nextP);
        if (nextP === 'inhale') onPhaseChime(264);
        else if (nextP === 'exhale') onPhaseChime(198);
      }

      const activeDur = getPhaseDuration(st.phase, pattern);
      const prog = Math.min(1, st.phaseElapsed / Math.max(0.1, activeDur));
      setPhaseProgress(prog);
      setPhaseRemaining(Math.max(1, Math.ceil(activeDur - st.phaseElapsed)));

      if (durationSec > 0 && st.totalElapsed >= durationSec) {
        setRunning(false);
        setCompletedBanner(true);
        onPhaseChime(132);
        onSessionComplete(Math.round(durationSec / 60));
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [running, pattern, durationSec, onPhaseChime, onSessionComplete, onAddMeditatedSeconds]);

  // Scale factor for breathing lotus ring (compositor transform only)
  const scale =
    phase === 'inhale'
      ? 0.72 + phaseProgress * 0.44
      : phase === 'holdIn'
        ? 1.16
        : phase === 'exhale'
          ? 1.16 - phaseProgress * 0.44
          : 0.72;

  const remainingTotal =
    durationSec > 0 ? Math.max(0, durationSec - elapsedInSession) : elapsedInSession;
  const mins = String(Math.floor(remainingTotal / 60)).padStart(2, '0');
  const secs = String(remainingTotal % 60).padStart(2, '0');

  return (
    <div className="relative flex flex-col items-center justify-between h-full rounded-xl border border-white/10 bg-gradient-to-b from-[#161D1A] to-[#111513] px-6 py-8 overflow-hidden">
      {/* Pattern & Duration Selector */}
      <div className="relative z-10 w-full max-w-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          {BREATH_PATTERNS.map((pat) => (
            <button
              key={pat.id}
              onClick={() => {
                setPattern(pat);
                resetSession(pat);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                pattern.id === pat.id
                  ? 'bg-[#5B8C7A] text-white'
                  : 'bg-white/5 text-[#CFCBC2] hover:bg-white/10'
              }`}
            >
              {pat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {DURATIONS.map((d) => (
            <button
              key={d.label}
              onClick={() => {
                setDurationSec(d.seconds);
                resetSession();
              }}
              className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                durationSec === d.seconds
                  ? 'bg-white/15 text-white'
                  : 'bg-white/5 text-[#A8A39A] hover:text-white'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Central Breath Circle + Gentle Particle Wave Field */}
      <div className="relative flex flex-col items-center justify-center my-4 w-full">
        <div className="relative w-full max-w-[440px] h-72 flex items-center justify-center">
          {/* Particle wave canvas centered behind lotus ring */}
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute inset-0 w-full h-full"
          />

          {/* Outer fixed boundary guide */}
          <div className="relative z-10 w-60 h-60 flex items-center justify-center">
            <div className="absolute inset-3 rounded-full border border-white/10" />

            {/* Animated inner halo */}
            <div
              style={{
                transform: `scale(${running ? scale : 0.84})`,
                opacity: running ? 0.92 : 0.58,
              }}
              className="w-40 h-40 rounded-full bg-gradient-to-br from-[#5B8C7A]/35 to-[#2D483E]/40 border border-[#8BB8A6]/45 shadow-[0_0_50px_rgba(91,140,122,0.2)] transition-transform duration-150 ease-out flex items-center justify-center"
            >
              <div className="w-22 h-22 rounded-full border border-[#D8B37C]/35 bg-[#141916]/65" />
            </div>

            {/* Center text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="font-display text-lg text-[#F0ECE4] tracking-wide">
                {running ? PHASE_LABEL[phase] : '调身正坐'}
              </span>
              <span className="mt-2 font-tabular text-2xl text-[#D8B37C]">
                {running ? `${phaseRemaining}s` : `${mins}:${secs}`}
              </span>
            </div>
          </div>
        </div>

        <p className="relative z-10 mt-1 text-xs text-[#A8A39A]">
          {pattern.subtitle}
          {running && (
            <>
              <span className="mx-2">·</span>
              <span className="font-tabular">
                {durationSec > 0 ? `余 ${mins}:${secs}` : `已坐 ${mins}:${secs}`}
              </span>
            </>
          )}
        </p>

        {completedBanner && (
          <p className="relative z-10 mt-3 text-sm text-[#8BB8A6]">
            一炷香毕，心如止水。可随时再启禅坐。
          </p>
        )}
      </div>

      {/* Action Buttons */}
      <div className="relative z-10 flex items-center gap-3">
        <button
          onClick={() => {
            if (!running) {
              setCompletedBanner(false);
              onPhaseChime(264);
            }
            setRunning((r) => !r);
          }}
          className="px-6 py-2.5 rounded-lg text-sm font-medium bg-[#5B8C7A] text-white hover:bg-[#4E7A6A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {running ? '暂停息观' : elapsedInSession > 0 ? '继续静坐' : '开始呼吸'}
        </button>

        <button
          onClick={() => resetSession()}
          className="px-5 py-2.5 rounded-lg text-sm font-medium bg-white/5 text-[#EAE6DF] hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          重置
        </button>
      </div>
    </div>
  );
};
