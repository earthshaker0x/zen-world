import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GardenTool, Season, StonePlacement } from '../types/zen';

interface ZenGardenCanvasProps {
  season: Season;
  onRakeStroke: (speed: number) => void;
  onSweepLeaf: () => void;
  onPlaceElement: () => void;
}

interface FallenLeaf {
  id: number;
  xRatio: number;
  yRatio: number;
  rot: number;
  size: number;
  vx: number;
  vy: number;
}

const DEFAULT_STONES: StonePlacement[] = [
  { id: 's1', xRatio: 0.28, yRatio: 0.42, radius: 34, variant: 0, kind: 'stone' },
  { id: 's2', xRatio: 0.34, yRatio: 0.48, radius: 22, variant: 1, kind: 'moss' },
  { id: 's3', xRatio: 0.72, yRatio: 0.62, radius: 40, variant: 2, kind: 'stone' },
  { id: 's4', xRatio: 0.67, yRatio: 0.68, radius: 24, variant: 0, kind: 'moss' },
];

export const ZenGardenCanvas: React.FC<ZenGardenCanvasProps> = ({
  season,
  onRakeStroke,
  onSweepLeaf,
  onPlaceElement,
}) => {
  const sandCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<GardenTool>('rake');
  const [stones, setStones] = useState<StonePlacement[]>(DEFAULT_STONES);
  const [leaves, setLeaves] = useState<FallenLeaf[]>([]);
  const [sweptCount, setSweptCount] = useState(0);

  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  // Initialize / smooth sand canvas
  const initSandSurface = useCallback(() => {
    const canvas = sandCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Warm mineral river sand base
    ctx.fillStyle = '#C9C3B5';
    ctx.fillRect(0, 0, w, h);

    // Subtle mineral grain texture
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const grain = (Math.random() - 0.5) * 14;
      data[i] = Math.min(255, Math.max(0, data[i] + grain));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + grain));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + grain));
    }
    ctx.putImageData(imgData, 0, 0);

    // Initial serene horizontal meditation waves
    ctx.lineCap = 'round';
    for (let y = 26; y < h - 20; y += 16) {
      ctx.strokeStyle = 'rgba(84, 78, 66, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(248, 245, 238, 0.38)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(20, y + 4);
      ctx.lineTo(w - 20, y + 4);
      ctx.stroke();
    }
  }, []);

  // Size canvas on mount
  useEffect(() => {
    const canvas = sandCanvasRef.current;
    if (!canvas || !canvas.parentElement) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(600, Math.floor(rect.width));
    canvas.height = Math.max(400, Math.floor(rect.height));
    initSandSurface();
  }, [initSandSurface]);

  // Spawn seasonal fallen leaves/petals/snowflakes on sand bed
  useEffect(() => {
    const initial: FallenLeaf[] = Array.from({ length: 14 }, (_, idx) => ({
      id: Date.now() + idx,
      xRatio: 0.08 + Math.random() * 0.84,
      yRatio: 0.1 + Math.random() * 0.8,
      rot: Math.random() * Math.PI * 2,
      size: 7 + Math.random() * 6,
      vx: 0,
      vy: 0,
    }));
    setLeaves(initial);
  }, [season]);

  // Gently drift 1 new leaf every few seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLeaves((prev) => {
        if (prev.length >= 22) return prev;
        return [
          ...prev,
          {
            id: Date.now() + Math.random(),
            xRatio: 0.06 + Math.random() * 0.88,
            yRatio: 0.08 + Math.random() * 0.84,
            rot: Math.random() * Math.PI * 2,
            size: 7 + Math.random() * 6,
            vx: 0,
            vy: 0,
          },
        ];
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sandCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      rx: (e.clientX - rect.left) / rect.width,
      ry: (e.clientY - rect.top) / rect.height,
    };
  };

  const drawRakeSegment = (
    p1: { x: number; y: number },
    p2: { x: number; y: number }
  ) => {
    const canvas = sandCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    // Perpendicular unit vector for 5-prong bamboo rake tines
    const nx = -dy / dist;
    const ny = dx / dist;

    // Smooth existing grooves underneath the rake head first
    ctx.strokeStyle = '#C9C3B5';
    ctx.lineWidth = 54;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    const offsets = [-20, -10, 0, 10, 20];
    offsets.forEach((off) => {
      const ox = nx * off;
      const oy = ny * off;

      // Shadow trough
      ctx.strokeStyle = 'rgba(78, 72, 60, 0.42)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(p1.x + ox, p1.y + oy);
      ctx.lineTo(p2.x + ox, p2.y + oy);
      ctx.stroke();

      // Sunlit ridge beside trough
      ctx.strokeStyle = 'rgba(248, 245, 236, 0.52)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(p1.x + ox + 2.5, p1.y + oy + 2.5);
      ctx.lineTo(p2.x + ox + 2.5, p2.y + oy + 2.5);
      ctx.stroke();
    });

    onRakeStroke(dist);
  };

  const sweepNear = (rx: number, ry: number) => {
    setLeaves((prev) => {
      let removed = 0;
      const remaining = prev.filter((lf) => {
        const d = Math.hypot(lf.xRatio - rx, lf.yRatio - ry);
        if (d < 0.085) {
          removed += 1;
          return false;
        }
        return true;
      });
      if (removed > 0) {
        setSweptCount((c) => c + removed);
        onSweepLeaf();
      }
      return remaining;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (tool === 'stone' || tool === 'moss') {
      setStones((prev) => [
        ...prev,
        {
          id: `st-${Date.now()}`,
          xRatio: pt.rx,
          yRatio: pt.ry,
          radius: tool === 'stone' ? 24 + Math.random() * 18 : 18 + Math.random() * 12,
          variant: Math.floor(Math.random() * 3),
          kind: tool,
        },
      ]);
      onPlaceElement();
      return;
    }

    isDrawingRef.current = true;
    lastPtRef.current = { x: pt.x, y: pt.y };
    e.currentTarget.setPointerCapture(e.pointerId);

    if (tool === 'sweep') {
      sweepNear(pt.rx, pt.ry);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const pt = getCanvasPoint(e);
    if (tool === 'rake') {
      drawRakeSegment(lastPtRef.current, { x: pt.x, y: pt.y });
    } else if (tool === 'sweep') {
      sweepNear(pt.rx, pt.ry);
    }
    lastPtRef.current = { x: pt.x, y: pt.y };
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const leafColor =
    season === 'spring'
      ? '#DF9EA9'
      : season === 'summer'
        ? '#588B6E'
        : season === 'autumn'
          ? '#B85435'
          : '#E8EFF1';

  return (
    <div className="flex flex-col h-full gap-3">
      {/* Garden Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#171C19] px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'rake', label: '竹耙理沙' },
              { id: 'sweep', label: '竹帚扫叶' },
              { id: 'stone', label: '置太湖石' },
              { id: 'moss', label: '点青苔' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => setTool(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tool === item.id
                  ? 'bg-[#5B8C7A] text-white'
                  : 'bg-white/5 text-[#CFCBC2] hover:bg-white/10 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <span className="text-xs text-[#A8A39A] font-tabular">
            落叶余 {leaves.length} · 已扫净 {sweptCount}
          </span>
          <button
            onClick={() => {
              initSandSurface();
              onRakeStroke(25);
            }}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/5 text-[#EAE6DF] hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            平沙重置
          </button>
          <button
            onClick={() => setStones(DEFAULT_STONES)}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/5 text-[#EAE6DF] hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            复原石阵
          </button>
        </div>
      </div>

      {/* Sand Courtyard Frame */}
      <div className="relative flex-1 min-h-[380px] rounded-xl border-4 border-[#27231E] overflow-hidden shadow-inner bg-[#C9C3B5]">
        <canvas
          ref={sandCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block touch-none cursor-crosshair"
          aria-label="枯山水沙庭画布"
        />

        {/* Stones & Moss Overlay */}
        {stones.map((st) => (
          <button
            key={st.id}
            type="button"
            title="点击移去此石/苔"
            onClick={() => {
              setStones((prev) => prev.filter((item) => item.id !== st.id));
              onPlaceElement();
            }}
            style={{
              left: `${st.xRatio * 100}%`,
              top: `${st.yRatio * 100}%`,
              width: `${st.radius * 2}px`,
              height: `${st.radius * 1.45}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className={`absolute transition-transform hover:scale-105 cursor-pointer ${
              st.kind === 'stone'
                ? 'rounded-[46%_54%_62%_38%/52%_44%_56%_48%] bg-gradient-to-br from-[#5D625E] via-[#414542] to-[#272A28] shadow-[0_8px_16px_rgba(0,0,0,0.45)] border border-white/10'
                : 'rounded-[60%_40%_55%_45%] bg-gradient-to-br from-[#527A55] to-[#345037] shadow-[0_3px_8px_rgba(0,0,0,0.28)]'
            }`}
          />
        ))}

        {/* Seasonal Fallen Leaves */}
        {leaves.map((lf) => (
          <div
            key={lf.id}
            style={{
              left: `${lf.xRatio * 100}%`,
              top: `${lf.yRatio * 100}%`,
              width: `${lf.size * 1.3}px`,
              height: `${lf.size * 0.85}px`,
              backgroundColor: leafColor,
              transform: `translate(-50%, -50%) rotate(${lf.rot}rad)`,
            }}
            className="pointer-events-none absolute rounded-full opacity-90 shadow-sm"
          />
        ))}
      </div>
    </div>
  );
};
