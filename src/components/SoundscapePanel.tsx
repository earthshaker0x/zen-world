import React from 'react';
import { SEASON_META } from '../data/zenContent';
import { Season, SoundLayers } from '../types/zen';

interface SoundscapePanelProps {
  audioActive: boolean;
  season: Season;
  layers: SoundLayers;
  windLevel: number;
  onToggleAudio: () => void;
  onChangeLayer: (key: keyof SoundLayers, value: number) => void;
  onChangeWind: (value: number) => void;
  onApplySeasonPreset: () => void;
}

export const SoundscapePanel: React.FC<SoundscapePanelProps> = ({
  audioActive,
  season,
  layers,
  windLevel,
  onToggleAudio,
  onChangeLayer,
  onChangeWind,
  onApplySeasonPreset,
}) => {
  const sliders: { key: keyof SoundLayers; label: string }[] = [
    { key: 'rain', label: '山雨淅沥' },
    { key: 'wind', label: '松风穿林' },
    { key: 'stream', label: '山泉潺潺' },
    { key: 'nature', label: SEASON_META[season].natureSoundLabel },
    { key: 'drone', label: '梵音冥想' },
    { key: 'instruments', label: '法器清音' },
  ];

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-white/10 bg-[#161B18] p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-base text-[#EAE6DF]">
            实时自然声景
          </h3>
          <p className="mt-0.5 text-xs text-[#9C988F]">
            Web Audio 实时合成 · 随四季节律变化
          </p>
        </div>

        <button
          onClick={onToggleAudio}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            audioActive
              ? 'bg-[#5B8C7A] text-white hover:bg-[#4E7A6A]'
              : 'bg-white/10 text-[#EAE6DF] hover:bg-white/15'
          }`}
        >
          {audioActive ? '静音禅境' : '开启禅音'}
        </button>
      </div>

      <div className="space-y-4">
        {sliders.map(({ key, label }) => {
          const pct = Math.round(layers[key] * 100);
          return (
            <div key={key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`slider-${key}`}
                  className="text-[#CFCBC2]"
                >
                  {label}
                </label>
                <span className="font-tabular text-[#A8A39A]">{pct}%</span>
              </div>
              <input
                id={`slider-${key}`}
                type="range"
                min={0}
                max={100}
                value={pct}
                onChange={(e) => {
                  const val = Number(e.target.value) / 100;
                  onChangeLayer(key, val);
                  if (key === 'wind') onChangeWind(val);
                }}
                className="zen-slider w-full cursor-pointer"
              />
            </div>
          );
        })}
      </div>

      <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
        <span className="text-xs text-[#9C988F]">
          山风强度 · <span className="font-tabular">{Math.round(windLevel * 100)}%</span>
        </span>
        <button
          onClick={onApplySeasonPreset}
          className="px-3 py-1.5 rounded-lg text-xs text-[#D8B37C] bg-white/5 hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          恢复{SEASON_META[season].label}推荐配比
        </button>
      </div>
    </div>
  );
};
