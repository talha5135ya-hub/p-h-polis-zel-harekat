export type WeaponId = 'mk18' | 'hk416' | 'mp5' | 'm870';
export type SidearmId = 'g19';
export type ActiveSlot = 'primary' | 'sidearm';

export type OpticId = 'iron' | 'holo' | 'reddot' | 'acog';
export type MuzzleId = 'standard' | 'suppressor' | 'compensator';
export type UnderbarrelId = 'none' | 'grip' | 'laser' | 'flashlight' | 'peq15';
export type MagazineId = 'standard' | 'extended';

export interface WeaponAttachments {
  optic: OpticId;
  muzzle: MuzzleId;
  underbarrel: UnderbarrelId;
  magazine: MagazineId;
}

export interface WeaponSpec {
  id: WeaponId | SidearmId;
  name: string;
  caliber: string;
  category: 'Karabina' | 'Hafif Makineli' | 'Pompalı Tüfek' | 'Tabanca';
  damage: number;
  headshotMult: number;
  rpm: number;
  magSize: number;
  reserveMags: number;
  spreadHip: number;
  spreadAds: number;
  recoilPitch: number;
  recoilYaw: number;
  reloadTime: number;
  pellets?: number;
  auto: boolean;
  adsFov: number;
  description: string;
  receiverColor: number;
  accentColor: number;
}

export interface AttachmentSpec<T extends string> {
  id: T;
  name: string;
  slotLabel: string;
  description: string;
  recoilMult: number;
  spreadMult: number;
  adsSpeedMult: number;
  zoomFov?: number;
  magBonus?: number;
  suppressed?: boolean;
  hasLaser?: boolean;
  hasFlashlight?: boolean;
}

export type OperatorId = 'poh' | 'swat' | 'komando' | 'breacher';

export interface OperatorSpec {
  id: OperatorId;
  name: string;
  unit: string;
  role: string;
  description: string;
  maxHealth: number;
  maxArmor: number;
  moveSpeedMult: number;
  recoilControlMult: number;
  complianceBonus: number;
  flashbangCount: number;
  uniformColor: number;
  vestColor: number;
  helmetColor: number;
  gloveColor: number;
  accentHex: string;
}

export type MapId = 'warehouse' | 'bank' | 'compound';

export interface MapMissionObjective {
  id: string;
  title: string;
  type: 'neutralize' | 'civilians' | 'interact';
  interactLabel?: string;
}

export interface MapSpec {
  id: MapId;
  name: string;
  location: string;
  timeOfDay: string;
  briefing: string;
  suspectCountBase: number;
  civilianCount: number;
  objectivePropName: string;
  objectives: MapMissionObjective[];
  ambientHex: string;
  fogColor: number;
  fogDensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
}

export type DifficultyId = 'standard' | 'hard' | 'realistic';

export interface DifficultySpec {
  id: DifficultyId;
  name: string;
  subtitle: string;
  enemyDamageMult: number;
  enemyReactionMs: number;
  enemyAccuracy: number;
  suspectMorale: number;
  extraSuspects: number;
  minimalHud: boolean;
  scoreMult: number;
}

export interface GraphicsSettings {
  targetFpsMode: 'uncapped' | '144' | '120';
  qualityPreset: 'high_fps' | 'balanced' | 'ultra';
  renderScale: number;
  shadows: boolean;
  particles: boolean;
  fov: number;
  sensitivity: number;
  volume: number;
}

export interface LiveHudState {
  fps: number;
  frameMs: number;
  health: number;
  armor: number;
  activeSlot: ActiveSlot;
  weaponName: string;
  fireMode: 'OTO' | 'TEK';
  ammoInMag: number;
  ammoReserve: number;
  magCapacity: number;
  isReloading: boolean;
  isAds: boolean;
  leanDir: -1 | 0 | 1;
  stance: 'standing' | 'crouching' | 'sprinting';
  flashlightOn: boolean;
  laserOn: boolean;
  hasFlashlight: boolean;
  hasLaser: boolean;
  flashbangs: number;
  suspectsRemaining: number;
  suspectsTotal: number;
  suspectsArrested: number;
  civiliansSecured: number;
  civiliansTotal: number;
  specialObjectiveDone: boolean;
  specialObjectiveLabel: string;
  interactionPrompt: string | null;
  radioFeed: { id: number; text: string; tone: 'info' | 'warn' | 'success' | 'danger' }[];
  hitMarker: 'none' | 'body' | 'head';
  damageFlash: number;
  flashbangBlind: number;
  compassDeg: number;
  pointerLocked: boolean;
  elapsedSec: number;
  roeViolations: number;
}

export interface MissionResult {
  status: 'victory' | 'failed';
  failReason?: string;
  grade: 'S' | 'A+' | 'A' | 'B' | 'C' | 'F';
  score: number;
  elapsedSec: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  suspectsNeutralized: number;
  suspectsArrested: number;
  suspectsTotal: number;
  civiliansSecured: number;
  civiliansHarmed: number;
  civiliansTotal: number;
  specialObjectiveDone: boolean;
  roeViolations: number;
  mapName: string;
  difficultyName: string;
  operatorName: string;
}
