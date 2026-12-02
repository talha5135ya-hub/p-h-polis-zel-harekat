import { RotateCcw, Home, Play } from 'lucide-react';
import { GraphicsSettings, MissionResult } from '../types/game';

interface PauseModalProps {
  graphics: GraphicsSettings;
  onUpdateGraphics: (next: GraphicsSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuitToMenu: () => void;
}

export function PauseModal({
  graphics,
  onUpdateGraphics,
  onResume,
  onRestart,
  onQuitToMenu,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-6">
      <div className="w-full max-w-md bg-[#0E1218] border border-white/15 rounded p-6 space-y-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Operasyon Duraklatıldı</h2>
          <p className="text-xs text-slate-400 mt-1">
            Ayarları güncelleyebilir veya operasyona kaldığınız yerden devam edebilirsiniz.
          </p>
        </div>

        <div className="space-y-4">
          <label className="block space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between font-mono-tabular">
              <span>Çözünürlük Ölçeği (FPS Boost)</span>
              <span className="text-amber-400">{graphics.renderScale.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.75}
              step={0.05}
              value={graphics.renderScale}
              onChange={(e) =>
                onUpdateGraphics({ ...graphics, renderScale: Number(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </label>

          <label className="block space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between font-mono-tabular">
              <span>Fare Hassasiyeti</span>
              <span className="text-amber-400">{graphics.sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.5}
              step={0.1}
              value={graphics.sensitivity}
              onChange={(e) =>
                onUpdateGraphics({ ...graphics, sensitivity: Number(e.target.value) })
              }
              className="w-full accent-amber-500"
            />
          </label>

          <label className="block space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between font-mono-tabular">
              <span>Görüş Açısı (FOV)</span>
              <span className="text-amber-400">{graphics.fov}°</span>
            </div>
            <input
              type="range"
              min={65}
              max={105}
              value={graphics.fov}
              onChange={(e) => onUpdateGraphics({ ...graphics, fov: Number(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </label>

          <label className="block space-y-1.5 text-xs text-slate-300">
            <div className="flex justify-between font-mono-tabular">
              <span>Ses Seviyesi</span>
              <span className="text-amber-400">{Math.round(graphics.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={graphics.volume}
              onChange={(e) => onUpdateGraphics({ ...graphics, volume: Number(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={graphics.shadows}
              onChange={(e) => onUpdateGraphics({ ...graphics, shadows: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
            Gerçek Zamanlı Gölgeler
          </label>
        </div>

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            onClick={onResume}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold rounded transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Devam Et
          </button>
          <button
            onClick={onRestart}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#171D26] hover:bg-[#1F2733] text-white border border-white/10 rounded text-sm font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Görevi Yeniden Başlat
          </button>
          <button
            onClick={onQuitToMenu}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-transparent hover:bg-white/5 text-slate-300 border border-white/10 rounded text-sm font-medium transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Karargaha Dön
          </button>
        </div>
      </div>
    </div>
  );
}

interface AARModalProps {
  result: MissionResult;
  onReplay: () => void;
  onReturnToHQ: () => void;
}

export function AARModal({ result, onReplay, onReturnToHQ }: AARModalProps) {
  const accuracy =
    result.shotsFired > 0 ? Math.round((result.shotsHit / result.shotsFired) * 100) : 0;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6">
      <div className="w-full max-w-2xl bg-[#0E1218] border border-white/15 rounded p-8 space-y-6">
        <div className="flex items-start justify-between gap-6 border-b border-white/10 pb-5">
          <div>
            <div
              className={`text-xs font-semibold ${
                result.status === 'victory' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {result.status === 'victory' ? 'OPERASYON BAŞARILI' : 'OPERASYON BAŞARISIZ'}
            </div>
            <h2 className="font-display text-3xl font-bold text-white mt-1">
              Operasyon Sonrası Raporu
            </h2>
            <div className="text-xs text-slate-400 mt-1">
              {result.mapName} · {result.difficultyName} · {result.operatorName}
            </div>
            {result.failReason && (
              <div className="mt-2 text-sm text-red-300">{result.failReason}</div>
            )}
          </div>

          <div className="text-right shrink-0">
            <div className="text-xs text-slate-400">Değerlendirme</div>
            <div
              className={`font-display text-5xl font-bold mt-1 ${
                result.grade === 'S' || result.grade === 'A+'
                  ? 'text-amber-400'
                  : result.grade === 'F'
                  ? 'text-red-500'
                  : 'text-emerald-400'
              }`}
            >
              {result.grade}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono-tabular">
          <div className="p-3.5 bg-[#090B0E] border border-white/10 rounded">
            <div className="text-xs text-slate-400">Toplam Puan</div>
            <div className="text-xl font-bold text-amber-400 mt-1">{result.score}</div>
          </div>
          <div className="p-3.5 bg-[#090B0E] border border-white/10 rounded">
            <div className="text-xs text-slate-400">Süre</div>
            <div className="text-xl font-bold text-white mt-1">
              {formatTime(result.elapsedSec)}
            </div>
          </div>
          <div className="p-3.5 bg-[#090B0E] border border-white/10 rounded">
            <div className="text-xs text-slate-400">İsabet Oranı</div>
            <div className="text-xl font-bold text-white mt-1">%{accuracy}</div>
          </div>
          <div className="p-3.5 bg-[#090B0E] border border-white/10 rounded">
            <div className="text-xs text-slate-400">Kafa İsabeti</div>
            <div className="text-xl font-bold text-white mt-1">{result.headshots}</div>
          </div>
        </div>

        <div className="space-y-2.5 text-sm border-t border-b border-white/10 py-4 font-mono-tabular">
          <div className="flex justify-between">
            <span className="text-slate-300">Tutuklanan Şüpheli (Canlı)</span>
            <span className="text-emerald-400 font-semibold">
              {result.suspectsArrested} / {result.suspectsTotal}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Etkisiz Hale Getirilen Şüpheli</span>
            <span className="text-white">
              {result.suspectsNeutralized} / {result.suspectsTotal}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Kurtarılan Sivil Rehineler</span>
            <span className="text-white">
              {result.civiliansSecured} / {result.civiliansTotal}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Kritik Görev Hedefi</span>
            <span className={result.specialObjectiveDone ? 'text-emerald-400' : 'text-red-400'}>
              {result.specialObjectiveDone ? 'Tamamlandı' : 'Tamamlanmadı'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-300">Angajman Kuralı (ROE) İhlali</span>
            <span className={result.roeViolations === 0 ? 'text-emerald-400' : 'text-red-400'}>
              {result.roeViolations}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            onClick={onReturnToHQ}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#171D26] hover:bg-[#1F2733] text-white border border-white/10 rounded text-sm font-medium transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Karargaha Dön
          </button>
          <button
            onClick={onReplay}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold rounded text-sm transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Tekrar Oyna
          </button>
        </div>
      </div>
    </div>
  );
}
