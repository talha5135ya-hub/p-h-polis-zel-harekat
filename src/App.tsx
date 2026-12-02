import { useEffect, useRef, useState } from 'react';
import {
  DifficultyId,
  GraphicsSettings,
  LiveHudState,
  MapId,
  MissionResult,
  OperatorId,
  WeaponAttachments,
  WeaponId,
} from './types/game';
import { DIFFICULTIES } from './data/gameData';
import { TacticalFpsEngine } from './engine/fpsEngine';
import { TacticalMenu } from './components/TacticalMenu';
import { GameHUD } from './components/GameHUD';
import { AARModal, PauseModal } from './components/PauseAndAARModal';

const INITIAL_HUD: LiveHudState = {
  fps: 120,
  frameMs: 8.3,
  health: 100,
  armor: 100,
  activeSlot: 'primary',
  weaponName: 'MK18 CQBR MOD-1',
  fireMode: 'OTO',
  ammoInMag: 30,
  ammoReserve: 120,
  magCapacity: 30,
  isReloading: false,
  isAds: false,
  leanDir: 0,
  stance: 'standing',
  flashlightOn: false,
  laserOn: true,
  hasFlashlight: true,
  hasLaser: true,
  flashbangs: 3,
  suspectsRemaining: 7,
  suspectsTotal: 7,
  suspectsArrested: 0,
  civiliansSecured: 0,
  civiliansTotal: 3,
  specialObjectiveDone: false,
  specialObjectiveLabel: 'Hedefi Etkisizleştir',
  interactionPrompt: null,
  radioFeed: [],
  hitMarker: 'none',
  damageFlash: 0,
  flashbangBlind: 0,
  compassDeg: 0,
  pointerLocked: false,
  elapsedSec: 0,
  roeViolations: 0,
};

export default function App() {
  const [screen, setScreen] = useState<'menu' | 'playing'>('menu');
  const [deployNonce, setDeployNonce] = useState(0);

  // Loadout & Mission Selections
  const [selectedMap, setSelectedMap] = useState<MapId>('warehouse');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('standard');
  const [selectedOperator, setSelectedOperator] = useState<OperatorId>('poh');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('mk18');
  const [attachments, setAttachments] = useState<WeaponAttachments>({
    optic: 'holo',
    muzzle: 'suppressor',
    underbarrel: 'peq15',
    magazine: 'standard',
  });
  const [graphics, setGraphics] = useState<GraphicsSettings>({
    targetFpsMode: 'uncapped',
    qualityPreset: 'balanced',
    renderScale: 1.0,
    shadows: true,
    particles: true,
    fov: 78,
    sensitivity: 1.0,
    volume: 0.7,
  });

  // In-Game State
  const [hud, setHud] = useState<LiveHudState>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const [missionResult, setMissionResult] = useState<MissionResult | null>(null);

  const gameContainerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TacticalFpsEngine | null>(null);

  const handleDeploy = () => {
    setMissionResult(null);
    setPaused(false);
    setScreen('playing');
    setDeployNonce((n) => n + 1);
  };

  useEffect(() => {
    if (screen !== 'playing') return;
    const container = gameContainerRef.current;
    if (!container) return;

    const engine = new TacticalFpsEngine(
      container,
      {
        mapId: selectedMap,
        operatorId: selectedOperator,
        difficultyId: selectedDifficulty,
        primaryWeaponId: selectedWeapon,
        primaryAttachments: attachments,
        sidearmAttachments: {
          optic: 'iron',
          muzzle: attachments.muzzle === 'suppressor' ? 'suppressor' : 'standard',
          underbarrel: 'flashlight',
          magazine: 'standard',
        },
        graphics,
      },
      {
        onHudUpdate: (nextHud) => setHud(nextHud),
        onMissionEnd: (res) => setMissionResult(res),
        onPauseChange: (isPaused) => setPaused(isPaused),
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Only re-initialize engine when starting or restarting a mission
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, deployNonce]);

  const handleUpdateGraphics = (next: GraphicsSettings) => {
    setGraphics(next);
    engineRef.current?.updateGraphics(next);
  };

  if (screen === 'menu') {
    return (
      <TacticalMenu
        selectedMap={selectedMap}
        onSelectMap={setSelectedMap}
        selectedDifficulty={selectedDifficulty}
        onSelectDifficulty={setSelectedDifficulty}
        selectedOperator={selectedOperator}
        onSelectOperator={setSelectedOperator}
        selectedWeapon={selectedWeapon}
        onSelectWeapon={setSelectedWeapon}
        attachments={attachments}
        onUpdateAttachments={setAttachments}
        graphics={graphics}
        onUpdateGraphics={handleUpdateGraphics}
        onDeploy={handleDeploy}
      />
    );
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={gameContainerRef} className="fixed inset-0 w-screen h-screen" />

      {/* Tactical Bodycam/Visor HUD */}
      {!missionResult && (
        <GameHUD
          hud={hud}
          minimalMode={DIFFICULTIES[selectedDifficulty].minimalHud}
          onResumeClick={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {/* Pause Menu */}
      {paused && !missionResult && (
        <PauseModal
          graphics={graphics}
          onUpdateGraphics={handleUpdateGraphics}
          onResume={() => engineRef.current?.requestPointerLock()}
          onRestart={handleDeploy}
          onQuitToMenu={() => setScreen('menu')}
        />
      )}

      {/* Post-Mission AAR */}
      {missionResult && (
        <AARModal
          result={missionResult}
          onReplay={handleDeploy}
          onReturnToHQ={() => {
            setMissionResult(null);
            setScreen('menu');
          }}
        />
      )}
    </div>
  );
}
