import { Crosshair, Shield, Zap, Flashlight, Disc } from 'lucide-react';
import { LiveHudState } from '../types/game';

interface GameHUDProps {
  hud: LiveHudState;
  minimalMode: boolean;
  onResumeClick: () => void;
}

const DIRECTIONS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];

export function GameHUD({ hud, minimalMode, onResumeClick }: GameHUDProps) {
  const dirIndex = Math.round(hud.compassDeg / 45) % 8;
  const compassLabel = DIRECTIONS[dirIndex];

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Subtle Bodycam / Helmet Visor Edge Vignette (0ms GPU cost) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, transparent 62%, rgba(4, 6, 10, 0.42) 100%)',
        }}
      />

      {/* Damage Vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="absolute inset-0 transition-opacity duration-75"
          style={{
            opacity: Math.min(0.85, hud.damageFlash),
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(185, 28, 28, 0.72) 100%)',
          }}
        />
      )}

      {/* Flashbang Whiteout */}
      {hud.flashbangBlind > 0.02 && (
        <div
          className="absolute inset-0 bg-white"
          style={{ opacity: Math.min(0.95, hud.flashbangBlind) }}
        />
      )}

      {/* Click to Lock Pointer Banner */}
      {!hud.pointerLocked && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/55">
          <button
            onClick={onResumeClick}
            className="px-8 py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg tracking-wide rounded-md shadow-xl transition-colors cursor-pointer"
          >
            OPERASYONA DÖNMEK İÇİN TIKLAYIN (Nişan Kilidi)
          </button>
        </div>
      )}

      {/* Top Left: FPS Telemetry & Live Mission Objectives */}
      <div className="absolute top-4 left-4 flex flex-col gap-2.5 max-w-sm">
        <div className="inline-flex items-center gap-3 px-3.5 py-2 bg-[#0B0E13]/85 border border-white/10 rounded text-xs font-mono-tabular">
          <span className={hud.fps >= 60 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
            {hud.fps} FPS
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300">{hud.frameMs} ms</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300">{formatTime(hud.elapsedSec)}</span>
        </div>

        {!minimalMode && (
          <div className="px-3.5 py-2.5 bg-[#0B0E13]/80 border border-white/10 rounded text-xs space-y-1.5">
            <div className="text-[11px] font-semibold text-amber-400 tracking-wide">
              Görev Hedefleri
            </div>
            <div className="flex items-center justify-between gap-4 text-slate-200">
              <span>Silahlı Şüpheliler</span>
              <span className="font-mono-tabular text-slate-300">
                {hud.suspectsTotal - hud.suspectsRemaining}/{hud.suspectsTotal} ({hud.suspectsArrested} Tutuklu)
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 text-slate-200">
              <span>Sivil Rehineler</span>
              <span className="font-mono-tabular text-slate-300">
                {hud.civiliansSecured}/{hud.civiliansTotal} Güvende
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 text-slate-200">
              <span className="truncate max-w-[200px]">{hud.specialObjectiveLabel}</span>
              <span className={`font-mono-tabular font-semibold ${hud.specialObjectiveDone ? 'text-emerald-400' : 'text-amber-400'}`}>
                {hud.specialObjectiveDone ? 'Tamam' : 'Bekliyor'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Top Center: Tactical Compass */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-1.5 bg-[#0B0E13]/80 border border-white/10 rounded font-mono-tabular text-xs">
        <span className="text-amber-400 font-bold">{compassLabel}</span>
        <span className="text-slate-500">·</span>
        <span className="text-slate-200">{Math.round(hud.compassDeg)}°</span>
      </div>

      {/* Top Right: Radio Feed & ROE Warning */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2 max-w-md">
        {hud.roeViolations > 0 && (
          <div className="px-3 py-1.5 bg-red-950/90 border border-red-500/40 rounded text-xs text-red-200 font-mono-tabular">
            Angajman İhlali: {hud.roeViolations}
          </div>
        )}
        <div className="flex flex-col items-end gap-1.5">
          {hud.radioFeed.map((msg) => (
            <div
              key={msg.id}
              className={`px-3 py-1.5 rounded border text-xs bg-[#0B0E13]/85 ${
                msg.tone === 'danger'
                  ? 'border-red-500/40 text-red-200'
                  : msg.tone === 'success'
                  ? 'border-emerald-500/40 text-emerald-200'
                  : msg.tone === 'warn'
                  ? 'border-amber-500/40 text-amber-200'
                  : 'border-white/10 text-slate-200'
              }`}
            >
              {msg.text}
            </div>
          ))}
        </div>
      </div>

      {/* Center Crosshair (Fades during ADS so 3D weapon sight/reticle takes over) */}
      {hud.pointerLocked && !hud.isAds && !minimalMode && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
          <div className="relative w-6 h-6">
            <span className="absolute left-1/2 top-0 -translate-x-1/2 w-[1.5px] h-1.5 bg-white/80" />
            <span className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[1.5px] h-1.5 bg-white/80" />
            <span className="absolute top-1/2 left-0 -translate-y-1/2 h-[1.5px] w-1.5 bg-white/80" />
            <span className="absolute top-1/2 right-0 -translate-y-1/2 h-[1.5px] w-1.5 bg-white/80" />
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-amber-400/90" />
          </div>
        </div>
      )}

      {/* Hitmarker */}
      {hud.hitMarker !== 'none' && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
          <Crosshair
            className={`w-6 h-6 rotate-45 ${
              hud.hitMarker === 'head' ? 'text-red-500' : 'text-white'
            }`}
          />
        </div>
      )}

      {/* Interaction Prompt */}
      {hud.interactionPrompt && (
        <div className="absolute top-[60%] left-1/2 -translate-x-1/2 px-4 py-2 bg-[#0B0E13]/90 border border-amber-400/60 rounded text-sm font-semibold text-amber-300">
          {hud.interactionPrompt}
        </div>
      )}

      {/* Bottom Left: Health, Kevlar Armor, Stance */}
      <div className="absolute bottom-5 left-5 flex flex-col gap-2 w-64 px-4 py-3 bg-[#0B0E13]/85 border border-white/10 rounded">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span>
            {hud.stance === 'crouching' ? 'Çömelmiş' : hud.stance === 'sprinting' ? 'Depar' : 'Ayakta'}
            {hud.leanDir !== 0 ? (hud.leanDir === -1 ? ' · Sola Eğili' : ' · Sağa Eğili') : ''}
          </span>
          <span className="font-mono-tabular text-slate-400">[G] Teslim Çağrısı</span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono-tabular">
            <span className="text-slate-300">Sağlık</span>
            <span className={hud.health <= 30 ? 'text-red-400 font-bold' : 'text-white font-bold'}>
              {hud.health}
            </span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                hud.health <= 30 ? 'bg-red-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, hud.health))}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono-tabular pt-0.5">
            <span className="inline-flex items-center gap-1 text-slate-300">
              <Shield className="w-3 h-3 text-sky-400" /> Çelik Yelek
            </span>
            <span className="text-sky-300 font-semibold">{hud.armor}</span>
          </div>
          <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-100"
              style={{ width: `${Math.max(0, Math.min(100, (hud.armor / 140) * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Right: Weapon, Ammo, Tactical Gear */}
      <div className="absolute bottom-5 right-5 flex flex-col items-end gap-2 px-4 py-3 bg-[#0B0E13]/85 border border-white/10 rounded min-w-[260px]">
        <div className="flex items-center justify-between w-full text-xs text-slate-400">
          <span className="font-display font-semibold text-slate-200 tracking-wide">
            {hud.weaponName}
          </span>
          <span className="font-mono-tabular text-amber-400">[{hud.fireMode}]</span>
        </div>

        <div className="flex items-baseline gap-2 font-mono-tabular">
          {hud.isReloading ? (
            <span className="text-lg font-bold text-amber-400">ŞARJÖR DEĞİŞİYOR...</span>
          ) : (
            <>
              <span className={`text-3xl font-bold ${hud.ammoInMag <= 5 ? 'text-red-400' : 'text-white'}`}>
                {hud.ammoInMag}
              </span>
              <span className="text-sm text-slate-400">/ {hud.ammoReserve}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-tabular text-slate-400 pt-1 border-t border-white/10 w-full justify-end">
          <span className={hud.flashlightOn ? 'text-sky-300' : 'text-slate-500'}>
            <Flashlight className="w-3.5 h-3.5 inline mr-1" />
            Fener [F]
          </span>
          <span className={hud.laserOn ? 'text-red-400' : 'text-slate-500'}>
            <Disc className="w-3.5 h-3.5 inline mr-1" />
            Lazer [T]
          </span>
          <span className={hud.flashbangs > 0 ? 'text-amber-300' : 'text-slate-500'}>
            <Zap className="w-3.5 h-3.5 inline mr-1" />
            Flash ({hud.flashbangs}) [3]
          </span>
        </div>
      </div>
    </div>
  );
}
