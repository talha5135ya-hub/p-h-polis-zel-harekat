import { useState } from 'react';
import { Play, Shield, Crosshair, Sliders, MapPin, Wrench } from 'lucide-react';
import {
  DifficultyId,
  GraphicsSettings,
  MapId,
  OperatorId,
  WeaponAttachments,
  WeaponId,
} from '../types/game';
import {
  DIFFICULTIES,
  MAGAZINE_ATTACHMENTS,
  MAPS,
  MUZZLE_ATTACHMENTS,
  OPERATORS,
  OPTIC_ATTACHMENTS,
  UNDERBARREL_ATTACHMENTS,
  WEAPONS,
} from '../data/gameData';
import { ShowcaseViewport } from './ShowcaseViewport';

type MenuTab = 'mission' | 'armory' | 'operators' | 'settings';

interface TacticalMenuProps {
  selectedMap: MapId;
  onSelectMap: (id: MapId) => void;
  selectedDifficulty: DifficultyId;
  onSelectDifficulty: (id: DifficultyId) => void;
  selectedOperator: OperatorId;
  onSelectOperator: (id: OperatorId) => void;
  selectedWeapon: WeaponId;
  onSelectWeapon: (id: WeaponId) => void;
  attachments: WeaponAttachments;
  onUpdateAttachments: (next: WeaponAttachments) => void;
  graphics: GraphicsSettings;
  onUpdateGraphics: (next: GraphicsSettings) => void;
  onDeploy: () => void;
}

export function TacticalMenu({
  selectedMap,
  onSelectMap,
  selectedDifficulty,
  onSelectDifficulty,
  selectedOperator,
  onSelectOperator,
  selectedWeapon,
  onSelectWeapon,
  attachments,
  onUpdateAttachments,
  graphics,
  onUpdateGraphics,
  onDeploy,
}: TacticalMenuProps) {
  const [tab, setTab] = useState<MenuTab>('mission');

  const mapSpec = MAPS[selectedMap];
  const diffSpec = DIFFICULTIES[selectedDifficulty];
  const opSpec = OPERATORS[selectedOperator];
  const weaponSpec = WEAPONS[selectedWeapon];

  const opticSpec = OPTIC_ATTACHMENTS[attachments.optic];
  const muzzleSpec = MUZZLE_ATTACHMENTS[attachments.muzzle];
  const ubSpec = UNDERBARREL_ATTACHMENTS[attachments.underbarrel];
  const magSpec = MAGAZINE_ATTACHMENTS[attachments.magazine];

  // Effective weapon metrics
  const effectiveRecoilCtrl = Math.round(
    (1 -
      (weaponSpec.recoilPitch *
        opticSpec.recoilMult *
        muzzleSpec.recoilMult *
        ubSpec.recoilMult *
        opSpec.recoilControlMult) /
        0.06) *
      100
  );
  const effectiveAccuracy = Math.round(
    (1 -
      (weaponSpec.spreadAds * opticSpec.spreadMult * muzzleSpec.spreadMult * ubSpec.spreadMult) /
        0.04) *
      100
  );
  const effectiveMagCap =
    weaponSpec.magSize + (weaponSpec.id === 'm870' ? 0 : magSpec.magBonus || 0);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090B0E] text-[#E6E8EC] overflow-hidden">
      {/* 3-Zone Top Bar */}
      <header className="flex items-center justify-between gap-8 px-8 py-4 border-b border-white/10 bg-[#0C0F14] shrink-0">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setTab('mission');
          }}
          className="font-display text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
        >
          KARTAL TİMİ
        </a>

        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            onClick={() => setTab('mission')}
            className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
              tab === 'mission'
                ? 'border-amber-500 text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Operasyon
          </button>
          <button
            onClick={() => setTab('armory')}
            className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
              tab === 'armory'
                ? 'border-amber-500 text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Cephanelik
          </button>
          <button
            onClick={() => setTab('operators')}
            className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
              tab === 'operators'
                ? 'border-amber-500 text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Operatörler
          </button>
          <button
            onClick={() => setTab('settings')}
            className={`whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer ${
              tab === 'settings'
                ? 'border-amber-500 text-white'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            Kontroller & Grafik
          </button>
        </nav>

        <div className="shrink-0">
          <button
            onClick={onDeploy}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Operasyonu Başlat
          </button>
        </div>
      </header>

      {/* Main Content Split: Left Workbench + Right Live 3D Studio Viewport */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Control & Briefing Column */}
        <section className="lg:col-span-7 overflow-y-auto p-8 space-y-8 border-r border-white/10">
          {tab === 'mission' && (
            <div className="space-y-8">
              <div>
                <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                  Taktiksel Müdahale Brifingi
                </h1>
                <p className="mt-2 text-sm text-slate-400 max-w-2xl leading-relaxed">
                  Bölge, zorluk seviyesi ve operatör hazırlığınızı tamamlayın. Sahada silahlı şüphelileri teslim olmaya zorlayın, rehineleri güvenceye alın ve kritik hedefleri etkisizleştirin.
                </p>
              </div>

              {/* Maps Selection */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  <span>Operasyon Haritası Seçimi</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(Object.keys(MAPS) as MapId[]).map((mId) => {
                    const m = MAPS[mId];
                    const active = selectedMap === mId;
                    return (
                      <button
                        key={mId}
                        onClick={() => onSelectMap(mId)}
                        className={`text-left p-4 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="font-display font-semibold text-base text-white">
                          {m.name}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {m.location} · {m.timeOfDay}
                        </div>
                        <div className="mt-3 text-xs font-mono-tabular text-slate-300">
                          {m.suspectCountBase + diffSpec.extraSuspects} Şüpheli · {m.civilianCount} Rehine
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Map Briefing & Objectives */}
              <div className="p-5 bg-[#0E1218] border border-white/10 rounded space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">{mapSpec.name}</h2>
                    <div className="text-xs text-slate-400">
                      {mapSpec.location} · {mapSpec.timeOfDay}
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular text-amber-400">
                    Zorluk: {diffSpec.name}
                  </div>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">{mapSpec.briefing}</p>
                <div className="space-y-2 pt-1">
                  <div className="text-xs font-semibold text-slate-300">Görev Listesi</div>
                  <ul className="space-y-1.5 text-sm text-slate-300">
                    {mapSpec.objectives.map((obj, idx) => (
                      <li key={obj.id} className="flex items-start gap-2.5">
                        <span className="font-mono-tabular text-xs text-amber-400 mt-0.5">
                          0{idx + 1}.
                        </span>
                        <span>{obj.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Difficulty Selection */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                  <Shield className="w-4 h-4 text-amber-400" />
                  <span>Zorluk Seviyesi</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((dId) => {
                    const d = DIFFICULTIES[dId];
                    const active = selectedDifficulty === dId;
                    return (
                      <button
                        key={dId}
                        onClick={() => onSelectDifficulty(dId)}
                        className={`text-left p-4 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="font-display font-semibold text-sm text-white">
                          {d.name}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                          {d.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'armory' && (
            <div className="space-y-7">
              <div>
                <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                  Cephanelik & Silah Parçaları
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  Silah platformunu seçin ve optik, namlu ucu, alt ray ve şarjör parçalarını sağdaki 3D model üzerinde canlı özelleştirin.
                </p>
              </div>

              {/* Primary Weapon Grid */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-300">Birincil Silah Platformu</div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(['mk18', 'hk416', 'mp5', 'm870'] as WeaponId[]).map((wId) => {
                    const w = WEAPONS[wId];
                    const active = selectedWeapon === wId;
                    return (
                      <button
                        key={wId}
                        onClick={() => onSelectWeapon(wId)}
                        className={`text-left p-3.5 rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="font-display font-semibold text-sm text-white truncate">
                          {w.name}
                        </div>
                        <div className="mt-1 text-xs text-slate-400 truncate">
                          {w.category} · {w.caliber}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weapon Ballistic Metrics */}
              <div className="grid grid-cols-4 gap-4 p-4 bg-[#0E1218] border border-white/10 rounded font-mono-tabular">
                <div>
                  <div className="text-xs text-slate-400">Hasar</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {weaponSpec.damage}
                    {weaponSpec.pellets ? `x${weaponSpec.pellets}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Atış Hızı</div>
                  <div className="text-lg font-bold text-white mt-0.5">{weaponSpec.rpm} RPM</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Tepme Kontrolü</div>
                  <div className="text-lg font-bold text-emerald-400 mt-0.5">
                    %{Math.max(10, Math.min(99, effectiveRecoilCtrl))}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">İsabet / Şarjör</div>
                  <div className="text-lg font-bold text-amber-400 mt-0.5">
                    %{Math.max(15, Math.min(99, effectiveAccuracy))} · {effectiveMagCap}
                  </div>
                </div>
              </div>

              {/* Attachment Slots */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Optics */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Crosshair className="w-3.5 h-3.5 text-amber-400" />
                    <span>Üst Ray · Nişangah / Optik</span>
                  </div>
                  <div className="space-y-2">
                    {Object.values(OPTIC_ATTACHMENTS).map((att) => (
                      <button
                        key={att.id}
                        onClick={() => onUpdateAttachments({ ...attachments, optic: att.id })}
                        className={`w-full text-left p-3 rounded border transition-colors cursor-pointer ${
                          attachments.optic === att.id
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{att.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{att.description}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Muzzle */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Wrench className="w-3.5 h-3.5 text-amber-400" />
                    <span>Namlu Ucu Modifikasyonu</span>
                  </div>
                  <div className="space-y-2">
                    {Object.values(MUZZLE_ATTACHMENTS).map((att) => (
                      <button
                        key={att.id}
                        onClick={() => onUpdateAttachments({ ...attachments, muzzle: att.id })}
                        className={`w-full text-left p-3 rounded border transition-colors cursor-pointer ${
                          attachments.muzzle === att.id
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{att.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{att.description}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Underbarrel & Tactical Rail */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200">
                    Alt / Yan Ray · Fener, Lazer & Kabza
                  </div>
                  <div className="space-y-2">
                    {Object.values(UNDERBARREL_ATTACHMENTS).map((att) => (
                      <button
                        key={att.id}
                        onClick={() => onUpdateAttachments({ ...attachments, underbarrel: att.id })}
                        className={`w-full text-left p-3 rounded border transition-colors cursor-pointer ${
                          attachments.underbarrel === att.id
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{att.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{att.description}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Magazine */}
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-200">Şarjör Kapasitesi</div>
                  <div className="space-y-2">
                    {Object.values(MAGAZINE_ATTACHMENTS).map((att) => (
                      <button
                        key={att.id}
                        onClick={() => onUpdateAttachments({ ...attachments, magazine: att.id })}
                        className={`w-full text-left p-3 rounded border transition-colors cursor-pointer ${
                          attachments.magazine === att.id
                            ? 'bg-[#141922] border-amber-500'
                            : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="text-sm font-semibold text-white">{att.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{att.description}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'operators' && (
            <div className="space-y-7">
              <div>
                <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                  Polis, Asker & Özel Harekat Birimleri
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  Her sınıfın zırh plakası, hareket hızı, tepme kontrolü ve şüpheli teslim alma otoritesi farklıdır.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(Object.keys(OPERATORS) as OperatorId[]).map((oId) => {
                  const op = OPERATORS[oId];
                  const active = selectedOperator === oId;
                  return (
                    <button
                      key={oId}
                      onClick={() => onSelectOperator(oId)}
                      className={`text-left p-5 rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#141922] border-amber-500'
                          : 'bg-[#0E1218] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="font-display text-lg font-bold text-white">{op.name}</div>
                      <div className="text-xs text-amber-400 mt-0.5">
                        {op.unit} · {op.role}
                      </div>
                      <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
                        {op.description}
                      </p>
                      <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-3 gap-2 text-xs font-mono-tabular">
                        <div>
                          <div className="text-slate-400">Can / Zırh</div>
                          <div className="text-white font-semibold">
                            {op.maxHealth} / {op.maxArmor}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Hız</div>
                          <div className="text-white font-semibold">
                            {Math.round(op.moveSpeedMult * 100)}%
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Flashbang</div>
                          <div className="text-white font-semibold">{op.flashbangCount} Adet</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="space-y-8">
              <div>
                <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                  Kontroller & Performans Ayarları
                </h1>
                <p className="mt-1.5 text-sm text-slate-400">
                  120+ FPS yüksek akıcılık için donanım hızlandırmalı görüntü ayarları ve taktiksel tuş atamaları.
                </p>
              </div>

              {/* Graphics & Sensitivity */}
              <div className="p-5 bg-[#0E1218] border border-white/10 rounded space-y-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sliders className="w-4 h-4 text-amber-400" />
                  <span>Görüntü, FPS Modu & Fare Ayarları</span>
                </div>

                {/* Performance Presets */}
                <div className="grid grid-cols-3 gap-3">
                  {(
                    [
                      ['high_fps', 'Maksimum FPS', '0.85x Ölçek · En Yüksek Hız', 0.85, false],
                      ['balanced', 'Dengeli (Önerilen)', '1.0x Ölçek · Yüksek FPS & Gölge', 1.0, true],
                      ['ultra', 'Ultra Gerçekçi', '1.5x Ölçek · Yumuşak Gölgeler', 1.5, true],
                    ] as const
                  ).map(([presetId, title, desc, scale, sh]) => (
                    <button
                      key={presetId}
                      onClick={() =>
                        onUpdateGraphics({
                          ...graphics,
                          qualityPreset: presetId,
                          renderScale: scale,
                          shadows: sh,
                        })
                      }
                      className={`text-left p-3 rounded border transition-colors cursor-pointer ${
                        graphics.qualityPreset === presetId
                          ? 'bg-[#141922] border-amber-500'
                          : 'bg-[#090B0E] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold text-white">{title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{desc}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <label className="space-y-2 text-xs text-slate-300">
                    <div className="flex justify-between font-mono-tabular">
                      <span>Çözünürlük Ölçeği (FPS Etkisi)</span>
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

                  <label className="space-y-2 text-xs text-slate-300">
                    <div className="flex justify-between font-mono-tabular">
                      <span>Görüş Açısı (FOV)</span>
                      <span className="text-amber-400">{graphics.fov}°</span>
                    </div>
                    <input
                      type="range"
                      min={65}
                      max={105}
                      value={graphics.fov}
                      onChange={(e) =>
                        onUpdateGraphics({ ...graphics, fov: Number(e.target.value) })
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>

                  <label className="space-y-2 text-xs text-slate-300">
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

                  <label className="space-y-2 text-xs text-slate-300">
                    <div className="flex justify-between font-mono-tabular">
                      <span>Ana Ses Seviyesi</span>
                      <span className="text-amber-400">{Math.round(graphics.volume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={graphics.volume}
                      onChange={(e) =>
                        onUpdateGraphics({ ...graphics, volume: Number(e.target.value) })
                      }
                      className="w-full accent-amber-500"
                    />
                  </label>

                  <div className="flex items-center gap-6 pt-1 md:col-span-2">
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={graphics.shadows}
                        onChange={(e) =>
                          onUpdateGraphics({ ...graphics, shadows: e.target.checked })
                        }
                        className="accent-amber-500 w-4 h-4"
                      />
                      Gerçek Zamanlı Gölgeler
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={graphics.particles}
                        onChange={(e) =>
                          onUpdateGraphics({ ...graphics, particles: e.target.checked })
                        }
                        className="accent-amber-500 w-4 h-4"
                      />
                      Mermi İzi & Kıvılcımlar
                    </label>
                  </div>
                </div>
              </div>

              {/* Tactical Keybindings */}
              <div className="p-5 bg-[#0E1218] border border-white/10 rounded space-y-4">
                <div className="text-sm font-semibold text-white">Taktiksel Kontroller</div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                  {[
                    ['W / A / S / D', 'Hareket'],
                    ['Sol Tık', 'Ateş Et'],
                    ['Sağ Tık', 'Nişan Al (ADS)'],
                    ['Q / E', 'Köşeden Eğil'],
                    ['G', 'Teslim Olma Çağrısı'],
                    ['E (Yakında)', 'Tutukla / Etkileşim'],
                    ['F / T', 'Fener / Lazer Aç-Kapa'],
                    ['3 veya B', 'Flashbang At'],
                    ['R / X', 'Şarjör / Atış Modu'],
                    ['1 / 2', 'Ana Silah / Tabanca'],
                    ['C / Shift', 'Çömel / Depar'],
                    ['ESC', 'Duraklatma Menüsü'],
                  ].map(([k, label]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between p-2.5 bg-[#090B0E] border border-white/10 rounded"
                    >
                      <span className="font-mono-tabular text-amber-400 font-semibold">{k}</span>
                      <span className="text-slate-300">{label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Live 3D Studio Viewport */}
        <aside className="lg:col-span-5 flex flex-col bg-[#0B0E13] min-h-0">
          <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">
                {tab === 'armory' ? '3D Modüler Silah Atölyesi' : '3D Operatör Önizleme'}
              </div>
              <div className="font-display text-lg font-bold text-white">
                {tab === 'armory' ? weaponSpec.name : opSpec.name}
              </div>
            </div>
            <div className="text-right text-xs font-mono-tabular text-slate-300">
              <div>{tab === 'armory' ? weaponSpec.caliber : opSpec.unit}</div>
              <div className="text-amber-400">
                {tab === 'armory' ? opticSpec.name : `${weaponSpec.name}`}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0">
            <ShowcaseViewport
              mode={tab === 'armory' ? 'weapon' : 'operator'}
              weaponId={selectedWeapon}
              attachments={attachments}
              operatorId={selectedOperator}
            />
          </div>

          <div className="px-6 py-4 border-t border-white/10 bg-[#0C0F14] flex items-center justify-between text-xs text-slate-400">
            <span>
              Mevcut Ekipman: {opSpec.name} · {weaponSpec.name} · {muzzleSpec.name}
            </span>
            <button
              onClick={onDeploy}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Sahaya İn
            </button>
          </div>
        </aside>
      </main>
    </div>
  );
}
