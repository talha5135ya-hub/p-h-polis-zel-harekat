import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ActiveSlot,
  DifficultyId,
  GraphicsSettings,
  LiveHudState,
  MapId,
  MissionResult,
  OperatorId,
  SidearmId,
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
import { audioEngine } from './audioEngine';
import { buildTacticalMap, BuiltMap } from './mapBuilder';
import {
  buildCharacterActor,
  buildWeaponModel,
  BuiltWeapon,
  CharacterActorRig,
} from './weaponBuilder';

// Pre-allocated scratch math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _playerBox = new THREE.Box3();
const _playerSize = new THREE.Vector3(0.68, 1.72, 0.68);
const _raycaster = new THREE.Raycaster();

interface SuspectEntity {
  id: number;
  rig: CharacterActorRig;
  hp: number;
  maxHp: number;
  state: 'patrol' | 'alert' | 'engaging' | 'stunned' | 'surrendered' | 'arrested' | 'dead';
  morale: number;
  stunTimer: number;
  fireCooldown: number;
  reactionTimer: number;
  hasSeenPlayer: boolean;
  cachedCanSee: boolean;
  losTimer: number;
  walkPhase: number;
  patrolOrigin: THREE.Vector3;
  patrolTarget: THREE.Vector3;
  strafeDir: number;
  strafeTimer: number;
  surrenderProgress: number;
}

interface CivilianEntity {
  id: number;
  rig: CharacterActorRig;
  state: 'idle' | 'panicked' | 'secured' | 'dead';
}

interface ActiveFlashbang {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  timer: number;
}

interface ImpactParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

export interface FpsLaunchConfig {
  mapId: MapId;
  operatorId: OperatorId;
  difficultyId: DifficultyId;
  primaryWeaponId: WeaponId;
  primaryAttachments: WeaponAttachments;
  sidearmAttachments: WeaponAttachments;
  graphics: GraphicsSettings;
}

export class TacticalFpsEngine {
  private container: HTMLElement;
  private config: FpsLaunchConfig;
  private onHudUpdate: (hud: LiveHudState) => void;
  private onMissionEnd: (result: MissionResult) => void;
  private onPauseChange: (paused: boolean) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private paused = false;
  private missionEnded = false;

  private mapData!: BuiltMap;
  private suspects: SuspectEntity[] = [];
  private civilians: CivilianEntity[] = [];
  private flashbangs: ActiveFlashbang[] = [];
  private particles: ImpactParticle[] = [];
  private tracers: TracerLine[] = [];

  // Viewmodel & Attachments
  private viewModelRoot = new THREE.Group();
  private primaryWeaponBuilt!: BuiltWeapon;
  private sidearmBuilt!: BuiltWeapon;
  private activeSlot: ActiveSlot = 'primary';
  private weaponSpotLight!: THREE.SpotLight;
  private laserDotMesh!: THREE.Mesh;
  private muzzleLight!: THREE.PointLight;
  private muzzleFlashTimer = 0;

  // Player Physics & Input
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private playerPos = new THREE.Vector3();
  private playerVel = new THREE.Vector3();
  private isGrounded = true;
  private isCrouching = false;
  private isSprinting = false;
  private isAds = false;
  private leanTarget: -1 | 0 | 1 = 0;
  private leanCurrent = 0;
  private currentEyeHeight = 1.62;
  private pointerLocked = false;
  private mouseLeftDown = false;
  private semiShotConsumed = false;
  private walkBobPhase = 0;
  private footstepAccum = 0;
  private swayX = 0;
  private swayY = 0;

  // Recoil & Ballistics
  private recoilPitch = 0;
  private recoilYaw = 0;
  private weaponKickZ = 0;
  private fireCooldown = 0;

  // Player Combat State
  private health = 100;
  private armor = 100;
  private primaryAmmo = 30;
  private primaryReserve = 120;
  private primaryCap = 30;
  private primaryAuto = true;
  private sidearmAmmo = 15;
  private sidearmReserve = 60;
  private sidearmCap = 15;
  private reloadTimer = 0;
  private flashlightOn = false;
  private laserOn = false;
  private flashbangCount = 3;
  private specialObjectiveDone = false;

  // Stats & Telemetry
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private suspectsNeutralized = 0;
  private suspectsArrested = 0;
  private civiliansHarmed = 0;
  private roeViolations = 0;
  private elapsedSec = 0;
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private flashbangBlind = 0;
  private radioFeed: { id: number; text: string; tone: 'info' | 'warn' | 'success' | 'danger' }[] = [];
  private radioNextId = 1;

  // FPS Tracking
  private lastTime = performance.now();
  private fpsFrames = 0;
  private fpsTimer = 0;
  private currentFps = 120;
  private currentFrameMs = 8.3;
  private hudSyncTimer = 0;
  private shoutCooldown = 0;

  constructor(
    container: HTMLElement,
    config: FpsLaunchConfig,
    callbacks: {
      onHudUpdate: (hud: LiveHudState) => void;
      onMissionEnd: (result: MissionResult) => void;
      onPauseChange: (paused: boolean) => void;
    }
  ) {
    this.container = container;
    this.config = config;
    this.onHudUpdate = callbacks.onHudUpdate;
    this.onMissionEnd = callbacks.onMissionEnd;
    this.onPauseChange = callbacks.onPauseChange;

    this.initRenderer();
    this.initScene();
    this.bindEvents();
    this.pushRadio(`${OPERATORS[config.operatorId].unit} sahada. Kurallara uyun: Sivillere ateş etmeyin.`, 'info');
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initRenderer() {
    this.isSoftwareGl = this.detectSoftwareGl();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.config.graphics.qualityPreset !== 'high_fps',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    const targetScale = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, this.config.graphics.renderScale);
    this.renderer.setPixelRatio(targetScale);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.config.graphics.shadows;
    this.renderer.shadowMap.type =
      this.config.graphics.qualityPreset === 'ultra'
        ? THREE.PCFSoftShadowMap
        : THREE.PCFShadowMap;

    this.container.appendChild(this.renderer.domElement);
  }

  private initScene() {
    const mapSpec = MAPS[this.config.mapId];
    const opSpec = OPERATORS[this.config.operatorId];
    const diffSpec = DIFFICULTIES[this.config.difficultyId];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(mapSpec.fogColor);
    this.scene.fog = new THREE.FogExp2(mapSpec.fogColor, mapSpec.fogDensity);

    // Studio/Tactical Environment Reflection (IBL)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(this.config.graphics.fov, w / h, 0.05, 160);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Three-point Tactical Lighting
    const hemi = new THREE.HemisphereLight(0x9ec5ff, 0x262930, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(mapSpec.keyLightColor, mapSpec.keyLightIntensity);
    keyLight.position.set(18, 34, 16);
    if (!this.isSoftwareGl && this.config.graphics.shadows) {
      keyLight.castShadow = true;
      const smSize = this.config.graphics.qualityPreset === 'ultra' ? 2048 : 1024;
      keyLight.shadow.mapSize.set(smSize, smSize);
      keyLight.shadow.camera.left = -28;
      keyLight.shadow.camera.right = 28;
      keyLight.shadow.camera.top = 28;
      keyLight.shadow.camera.bottom = -28;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 85;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6b8fb8, 0.45);
    rimLight.position.set(-20, 14, -24);
    this.scene.add(rimLight);

    // Build 3D Map
    this.mapData = buildTacticalMap(
      this.config.mapId,
      maxAniso,
      !this.isSoftwareGl && this.config.graphics.shadows
    );
    this.scene.add(this.mapData.root);

    // Player Init
    this.health = opSpec.maxHealth;
    this.armor = opSpec.maxArmor;
    this.flashbangCount = opSpec.flashbangCount;
    this.playerPos.set(this.mapData.playerSpawn.x, 0, this.mapData.playerSpawn.z);
    this.yaw = this.mapData.playerSpawn.rotY;
    this.pitch = 0;

    // Weapons Init
    const primSpec = WEAPONS[this.config.primaryWeaponId];
    const magBonus = MAGAZINE_ATTACHMENTS[this.config.primaryAttachments.magazine].magBonus || 0;
    this.primaryCap = primSpec.magSize + (primSpec.id === 'm870' ? 0 : magBonus);
    this.primaryAmmo = this.primaryCap;
    this.primaryReserve = this.primaryCap * primSpec.reserveMags;
    this.primaryAuto = primSpec.auto;

    const sideSpec = WEAPONS.g19;
    this.sidearmCap = sideSpec.magSize;
    this.sidearmAmmo = this.sidearmCap;
    this.sidearmReserve = this.sidearmCap * sideSpec.reserveMags;

    this.initViewModel(opSpec);

    // Spawn Armed Suspects
    const totalSuspects = Math.min(
      this.mapData.suspectSpawns.length,
      mapSpec.suspectCountBase + diffSpec.extraSuspects
    );
    for (let i = 0; i < totalSuspects; i++) {
      const sp = this.mapData.suspectSpawns[i];
      const rig = buildCharacterActor(true, i);
      rig.group.position.set(sp.x, 0, sp.z);
      rig.group.rotation.y = sp.rotY;
      rig.headMesh.userData = { entityType: 'suspect', entityIndex: i, hitZone: 'head' };
      rig.torsoMesh.userData = { entityType: 'suspect', entityIndex: i, hitZone: 'torso' };
      this.scene.add(rig.group);

      this.suspects.push({
        id: i,
        rig,
        hp: 100,
        maxHp: 100,
        state: 'patrol',
        morale: diffSpec.suspectMorale + (Math.random() - 0.5) * 0.2,
        stunTimer: 0,
        fireCooldown: 0.4 + Math.random() * 0.4,
        reactionTimer: diffSpec.enemyReactionMs / 1000,
        hasSeenPlayer: false,
        cachedCanSee: false,
        losTimer: (i % 5) * 0.02,
        walkPhase: Math.random() * Math.PI * 2,
        patrolOrigin: new THREE.Vector3(sp.x, 0, sp.z),
        patrolTarget: new THREE.Vector3(sp.x, 0, sp.z),
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 2,
        surrenderProgress: 0,
      });
    }

    // Spawn Civilians / Hostages
    const totalCivs = Math.min(this.mapData.civilianSpawns.length, mapSpec.civilianCount);
    for (let i = 0; i < totalCivs; i++) {
      const cp = this.mapData.civilianSpawns[i];
      const rig = buildCharacterActor(false, i);
      rig.group.position.set(cp.x, 0, cp.z);
      rig.group.rotation.y = cp.rotY;
      rig.headMesh.userData = { entityType: 'civilian', entityIndex: i, hitZone: 'head' };
      rig.torsoMesh.userData = { entityType: 'civilian', entityIndex: i, hitZone: 'torso' };
      this.scene.add(rig.group);

      this.civilians.push({
        id: i,
        rig,
        state: 'idle',
      });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    audioEngine.setVolume(this.config.graphics.volume);
  }

  private initViewModel(opSpec: typeof OPERATORS[OperatorId]) {
    this.camera.add(this.viewModelRoot);

    this.primaryWeaponBuilt = buildWeaponModel(
      this.config.primaryWeaponId,
      this.config.primaryAttachments,
      true
    );
    this.sidearmBuilt = buildWeaponModel('g19', this.config.sidearmAttachments, true);
    this.sidearmBuilt.group.visible = false;

    this.viewModelRoot.add(this.primaryWeaponBuilt.group);
    this.viewModelRoot.add(this.sidearmBuilt.group);

    // Tactical Gloved Hands, Sleeves & Tactical Wristwatch
    const matSleeve = new THREE.MeshStandardMaterial({ color: opSpec.uniformColor, roughness: 0.86 });
    const matGlove = new THREE.MeshStandardMaterial({ color: opSpec.gloveColor, roughness: 0.72 });
    const matWatch = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.35, metalness: 0.7 });
    const matDial = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.065, 0.14), matGlove);
    rightHand.position.set(0.02, -0.08, 0.06);
    const rightForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.28, 10), matSleeve);
    rightForearm.rotation.x = Math.PI / 2 - 0.18;
    rightForearm.position.set(0.05, -0.11, 0.24);

    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.058, 0.12), matGlove);
    leftHand.position.set(-0.02, -0.025, -0.22);
    const leftForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.3, 10), matSleeve);
    leftForearm.rotation.set(Math.PI / 2 - 0.15, 0, -0.45);
    leftForearm.position.set(-0.14, -0.1, -0.08);

    const watchStrap = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.026, 12), matWatch);
    watchStrap.rotation.set(Math.PI / 2 - 0.15, 0, -0.45);
    watchStrap.position.set(-0.095, -0.072, -0.15);
    const watchFace = new THREE.Mesh(new THREE.CircleGeometry(0.015, 12), matDial);
    watchFace.position.set(-0.078, -0.042, -0.145);
    watchFace.rotation.x = -Math.PI / 2;

    this.viewModelRoot.add(rightHand, rightForearm, leftHand, leftForearm, watchStrap, watchFace);

    // Tactical Weapon Flashlight (SpotLight)
    this.weaponSpotLight = new THREE.SpotLight(0xeef6ff, 0, 32, Math.PI / 6.5, 0.45, 1.3);
    this.weaponSpotLight.position.set(0, 0, -0.2);
    this.weaponSpotLight.target.position.set(0, 0, -12);
    this.camera.add(this.weaponSpotLight);
    this.camera.add(this.weaponSpotLight.target);

    // Tactical Laser Dot
    this.laserDotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff1e1e })
    );
    this.laserDotMesh.visible = false;
    this.scene.add(this.laserDotMesh);

    // Muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 10, 2);
    this.muzzleLight.position.set(0.1, -0.05, -0.6);
    this.camera.add(this.muzzleLight);

    // Default toggle states if equipped
    const ub = UNDERBARREL_ATTACHMENTS[this.config.primaryAttachments.underbarrel];
    this.flashlightOn = Boolean(ub.hasFlashlight && this.config.mapId === 'warehouse');
    this.laserOn = Boolean(ub.hasLaser);
  }

  public requestPointerLock() {
    if (this.disposed || this.missionEnded) return;
    this.paused = false;
    this.onPauseChange(false);
    this.renderer.domElement.requestPointerLock?.();
  }

  public updateGraphics(next: GraphicsSettings) {
    this.config.graphics = next;
    audioEngine.setVolume(next.volume);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, next.renderScale)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && next.shadows;
    if (!this.isAds) {
      this.camera.fov = next.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setPaused(val: boolean) {
    this.paused = val;
    this.onPauseChange(val);
    if (val && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.missionEnded) return;
    this.keys.add(e.code);

    if (e.code === 'Escape') {
      this.setPaused(!this.paused);
      return;
    }
    if (this.paused) return;

    if (e.code === 'Digit1') this.switchSlot('primary');
    else if (e.code === 'Digit2') this.switchSlot('sidearm');
    else if (e.code === 'Digit3' || e.code === 'KeyB') this.throwFlashbang();
    else if (e.code === 'KeyR') this.startReload();
    else if (e.code === 'KeyF') this.toggleFlashlight();
    else if (e.code === 'KeyT') this.toggleLaser();
    else if (e.code === 'KeyG' || e.code === 'KeyV') this.shoutCompliance();
    else if (e.code === 'KeyE') {
      // If close to interactable, arrest/secure/defuse; otherwise lean right
      if (!this.tryInteract()) {
        this.leanTarget = this.leanTarget === 1 ? 0 : 1;
      }
    } else if (e.code === 'KeyQ') {
      this.leanTarget = this.leanTarget === -1 ? 0 : -1;
    } else if (e.code === 'KeyX') {
      if (this.activeSlot === 'primary' && WEAPONS[this.config.primaryWeaponId].auto) {
        this.primaryAuto = !this.primaryAuto;
        this.pushRadio(`Atış modu: ${this.primaryAuto ? 'OTOMATİK' : 'TEK ATIM'}`, 'info');
      }
    } else if (e.code === 'KeyC') {
      this.isCrouching = !this.isCrouching;
    } else if (e.code === 'Space' && this.isGrounded) {
      this.playerVel.y = 4.6;
      this.isGrounded = false;
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked || this.paused || this.missionEnded) return;
    const sensBase = 0.0018 * this.config.graphics.sensitivity;
    const adsScale = this.isAds ? 0.58 : 1.0;
    this.yaw -= e.movementX * sensBase * adsScale;
    this.pitch -= e.movementY * sensBase * adsScale;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -Math.PI * 0.47, Math.PI * 0.47);

    this.swayX = THREE.MathUtils.clamp(this.swayX - e.movementX * 0.00025, -0.025, 0.025);
    this.swayY = THREE.MathUtils.clamp(this.swayY + e.movementY * 0.00025, -0.025, 0.025);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.missionEnded) return;
    if (!this.pointerLocked && !this.paused) {
      this.requestPointerLock();
      return;
    }
    if (this.paused) return;
    if (e.button === 0) {
      this.mouseLeftDown = true;
      this.semiShotConsumed = false;
    } else if (e.button === 2) {
      this.isAds = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseLeftDown = false;
      this.semiShotConsumed = false;
    } else if (e.button === 2) {
      this.isAds = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && !this.missionEnded && !this.paused) {
      // Allow user to click back in cleanly without losing state
      this.mouseLeftDown = false;
      this.isAds = false;
    }
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('resize', this.onResize);
  }

  private pushRadio(text: string, tone: 'info' | 'warn' | 'success' | 'danger') {
    this.radioFeed.push({ id: this.radioNextId++, text, tone });
    if (this.radioFeed.length > 4) this.radioFeed.shift();
    audioEngine.playRadioBeep();
  }

  private switchSlot(slot: ActiveSlot) {
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.reloadTimer = 0;
    this.primaryWeaponBuilt.group.visible = slot === 'primary';
    this.sidearmBuilt.group.visible = slot === 'sidearm';
    this.weaponKickZ = 0.08;
    audioEngine.playShellClink();
  }

  private getCurrentAttachments(): WeaponAttachments {
    return this.activeSlot === 'primary'
      ? this.config.primaryAttachments
      : this.config.sidearmAttachments;
  }

  private hasFlashlight(): boolean {
    const ub = UNDERBARREL_ATTACHMENTS[this.getCurrentAttachments().underbarrel];
    return Boolean(ub.hasFlashlight);
  }

  private hasLaser(): boolean {
    const ub = UNDERBARREL_ATTACHMENTS[this.getCurrentAttachments().underbarrel];
    return Boolean(ub.hasLaser);
  }

  private toggleFlashlight() {
    if (!this.hasFlashlight()) {
      this.pushRadio('Bu silahta taktik fener takılı değil.', 'warn');
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    audioEngine.playShellClink();
  }

  private toggleLaser() {
    if (!this.hasLaser()) {
      this.pushRadio('Bu silahta lazer işaretçi takılı değil.', 'warn');
      return;
    }
    this.laserOn = !this.laserOn;
    audioEngine.playShellClink();
  }

  private startReload() {
    if (this.reloadTimer > 0) return;
    const isPrim = this.activeSlot === 'primary';
    const ammo = isPrim ? this.primaryAmmo : this.sidearmAmmo;
    const cap = isPrim ? this.primaryCap : this.sidearmCap;
    const reserve = isPrim ? this.primaryReserve : this.sidearmReserve;
    if (ammo >= cap || reserve <= 0) return;

    const spec = WEAPONS[isPrim ? this.config.primaryWeaponId : 'g19'];
    this.reloadTimer = spec.reloadTime;
    this.isAds = false;
    audioEngine.playReload();
  }

  private finishReload() {
    const isPrim = this.activeSlot === 'primary';
    if (isPrim) {
      const needed = this.primaryCap - this.primaryAmmo;
      const take = Math.min(needed, this.primaryReserve);
      this.primaryAmmo += take;
      this.primaryReserve -= take;
    } else {
      const needed = this.sidearmCap - this.sidearmAmmo;
      const take = Math.min(needed, this.sidearmReserve);
      this.sidearmAmmo += take;
      this.sidearmReserve -= take;
    }
  }

  private shoutCompliance() {
    if (this.shoutCooldown > 0) return;
    this.shoutCooldown = 1.4;
    const op = OPERATORS[this.config.operatorId];
    this.pushRadio('OPERATÖR: "POLİS! SİLAHI BIRAK, ELLERİNİ GÖREYİM!"', 'info');

    for (const s of this.suspects) {
      if (s.state === 'dead' || s.state === 'arrested' || s.state === 'surrendered') continue;
      const dist = s.rig.group.position.distanceTo(this.playerPos);
      if (dist > 15) continue;

      const stunBonus = s.state === 'stunned' ? 0.45 : 0;
      const chance = Math.max(0.08, 1 - s.morale + op.complianceBonus + stunBonus);
      if (Math.random() < chance) {
        s.state = 'surrendered';
        if (s.rig.weaponGroup) s.rig.weaponGroup.visible = false;
        this.pushRadio('ŞÜPHELİ: "TAMAM, ATEŞ ETMEYİN! TESLİM OLUYORUM!"', 'success');
      } else {
        s.state = 'engaging';
        s.hasSeenPlayer = true;
        this.pushRadio('ŞÜPHELİ: "ASLA TESLİM OLMAYACAĞIM!"', 'danger');
      }
    }

    for (const c of this.civilians) {
      if (c.state === 'dead' || c.state === 'secured') continue;
      if (c.rig.group.position.distanceTo(this.playerPos) < 15) {
        c.state = 'panicked';
      }
    }
  }

  private findNearbyInteraction(): { label: string; action: () => void } | null {
    // 1. Check surrendered suspects within 2.6m
    for (const s of this.suspects) {
      if (s.state === 'surrendered') {
        const d = s.rig.group.position.distanceTo(this.playerPos);
        if (d < 2.6) {
          return {
            label: '[E] Şüpheliyi Kelepçele / Tutukla',
            action: () => {
              s.state = 'arrested';
              this.suspectsArrested++;
              this.pushRadio('TİM: "Şüpheli kelepçelendi ve güvenceye alındı."', 'success');
              this.checkMissionCompletion();
            },
          };
        }
      }
    }

    // 2. Check unsecured civilians within 2.6m
    for (const c of this.civilians) {
      if (c.state === 'idle' || c.state === 'panicked') {
        const d = c.rig.group.position.distanceTo(this.playerPos);
        if (d < 2.6) {
          return {
            label: '[E] Sivili Güvenceye Al',
            action: () => {
              c.state = 'secured';
              this.pushRadio('TİM: "Sivil rehine güvenceye alındı."', 'success');
              this.checkMissionCompletion();
            },
          };
        }
      }
    }

    // 3. Check Map Special Objective Prop within 2.8m
    if (!this.specialObjectiveDone) {
      const dist = _v1.copy(this.mapData.objectivePosition).setY(0).distanceTo(_v2.copy(this.playerPos).setY(0));
      if (dist < 2.8) {
        const objSpec = MAPS[this.config.mapId].objectives.find((o) => o.type === 'interact');
        return {
          label: objSpec?.interactLabel || '[E] Hedefi Etkisizleştir',
          action: () => {
            this.specialObjectiveDone = true;
            this.mapData.objectiveLedMat.color.setHex(0x22c55e);
            this.pushRadio(`TİM: "${MAPS[this.config.mapId].objectivePropName} güvenceye alındı!"`, 'success');
            this.checkMissionCompletion();
          },
        };
      }
    }

    return null;
  }

  private tryInteract(): boolean {
    const inter = this.findNearbyInteraction();
    if (inter) {
      inter.action();
      audioEngine.playRadioBeep();
      return true;
    }
    return false;
  }

  private throwFlashbang() {
    if (this.flashbangCount <= 0) {
      this.pushRadio('Flashbang mühimmatı tükendi.', 'warn');
      return;
    }
    this.flashbangCount--;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, metalness: 0.6, roughness: 0.4 })
    );
    this.camera.getWorldDirection(_dir);
    mesh.position.copy(this.camera.position).addScaledVector(_dir, 0.5);
    const vel = _dir.clone().multiplyScalar(13.5);
    vel.y += 3.2;
    this.scene.add(mesh);
    this.flashbangs.push({ mesh, vel, timer: 1.35 });
    audioEngine.playShellClink();
  }

  private detonateFlashbang(pos: THREE.Vector3) {
    audioEngine.playFlashbang();

    // Bright momentary light pulse
    const flashLight = new THREE.PointLight(0xffffff, 18, 22, 1.4);
    flashLight.position.copy(pos).add(new THREE.Vector3(0, 0.4, 0));
    this.scene.add(flashLight);
    setTimeout(() => this.scene.remove(flashLight), 140);

    // Check if player looks at or is near flashbang
    const pDist = pos.distanceTo(this.playerPos);
    if (pDist < 5.5) {
      this.flashbangBlind = Math.max(this.flashbangBlind, 0.65 * (1 - pDist / 6));
    }

    // Stun suspects within 10.5m
    let stunnedCount = 0;
    for (const s of this.suspects) {
      if (s.state === 'dead' || s.state === 'arrested' || s.state === 'surrendered') continue;
      const d = s.rig.group.position.distanceTo(pos);
      if (d < 10.5) {
        s.state = 'stunned';
        s.stunTimer = 5.5;
        s.morale = Math.max(0.1, s.morale - 0.38);
        stunnedCount++;
      }
    }
    if (stunnedCount > 0) {
      this.pushRadio(`FLASHBANG: ${stunnedCount} şüpheli sersemletildi! Teslim olmaya zorlayın [G]!`, 'success');
    }
  }

  private fireWeapon() {
    const isPrim = this.activeSlot === 'primary';
    const spec = WEAPONS[isPrim ? this.config.primaryWeaponId : 'g19'];
    const ammo = isPrim ? this.primaryAmmo : this.sidearmAmmo;

    if (ammo <= 0) {
      audioEngine.playDryFire();
      this.fireCooldown = 0.25;
      this.startReload();
      return;
    }

    if (isPrim) this.primaryAmmo--;
    else this.sidearmAmmo--;

    this.shotsFired++;
    this.fireCooldown = 60 / spec.rpm;

    const atts = this.getCurrentAttachments();
    const opticSpec = OPTIC_ATTACHMENTS[atts.optic];
    const muzzleSpec = MUZZLE_ATTACHMENTS[atts.muzzle];
    const ubSpec = UNDERBARREL_ATTACHMENTS[atts.underbarrel];
    const opSpec = OPERATORS[this.config.operatorId];

    const suppressed = Boolean(muzzleSpec.suppressed);
    audioEngine.playGunshot(spec.id, suppressed);

    // Visual Muzzle Flash
    const built = isPrim ? this.primaryWeaponBuilt : this.sidearmBuilt;
    if (!suppressed) {
      built.muzzleFlashMesh.visible = true;
      built.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
      this.muzzleLight.intensity = 6.5;
      this.muzzleFlashTimer = 0.045;
    } else {
      this.muzzleLight.intensity = 1.2;
      this.muzzleFlashTimer = 0.025;
    }

    // Recoil Calculation
    const recoilMult =
      opticSpec.recoilMult * muzzleSpec.recoilMult * ubSpec.recoilMult * opSpec.recoilControlMult * (this.isAds ? 0.72 : 1.0);
    this.recoilPitch += spec.recoilPitch * recoilMult;
    this.recoilYaw += (Math.random() - 0.5) * 2 * spec.recoilYaw * recoilMult;
    this.weaponKickZ = Math.min(0.065, this.weaponKickZ + 0.028);

    // Spread Calculation
    const baseSpread = this.isAds ? spec.spreadAds : spec.spreadHip;
    const laserBonus = this.laserOn && !this.isAds ? 0.65 : 1.0;
    const totalSpread = baseSpread * opticSpec.spreadMult * muzzleSpec.spreadMult * ubSpec.spreadMult * laserBonus;

    // Alert nearby suspects (suppressed reduces hearing radius!)
    const noiseRadius = suppressed ? 9.5 : 26;
    for (const s of this.suspects) {
      if (s.state === 'patrol' && s.rig.group.position.distanceTo(this.playerPos) < noiseRadius) {
        s.state = 'alert';
        s.patrolTarget.copy(this.playerPos);
      }
    }

    // Cast Pellets / Bullet Ray
    const pellets = spec.pellets || 1;
    const rayTargets: THREE.Object3D[] = [...this.mapData.raycastTargets];
    for (const s of this.suspects) {
      if (s.state !== 'dead') {
        rayTargets.push(s.rig.headMesh, s.rig.torsoMesh);
      }
    }
    for (const c of this.civilians) {
      if (c.state !== 'dead') {
        rayTargets.push(c.rig.headMesh, c.rig.torsoMesh);
      }
    }

    this.camera.getWorldDirection(_v1);
    built.muzzleFlashMesh.getWorldPosition(_v4);

    for (let p = 0; p < pellets; p++) {
      _dir.copy(_v1);
      _dir.x += (Math.random() - 0.5) * totalSpread * 2;
      _dir.y += (Math.random() - 0.5) * totalSpread * 2;
      _dir.z += (Math.random() - 0.5) * totalSpread * 2;
      _dir.normalize();

      _raycaster.set(this.camera.position, _dir);
      _raycaster.far = 110;
      const hits = _raycaster.intersectObjects(rayTargets, false);

      if (hits.length > 0) {
        const hit = hits[0];
        const ud = hit.object.userData as { entityType?: string; entityIndex?: number; hitZone?: string };

        if (ud && ud.entityType === 'suspect' && ud.entityIndex !== undefined) {
          const suspect = this.suspects[ud.entityIndex];
          if (suspect && suspect.state !== 'dead') {
            const isHead = ud.hitZone === 'head';
            const dmg = spec.damage * (isHead ? spec.headshotMult : 1.0);
            suspect.hp -= dmg;
            this.shotsHit++;
            if (isHead) this.headshots++;

            // ROE Check: Shooting a surrendered suspect
            if (suspect.state === 'surrendered' || suspect.state === 'arrested') {
              this.roeViolations++;
              this.pushRadio('ANGAJMAN İHLALİ: Teslim olmuş şüpheliye ateş açıldı!', 'danger');
            }

            this.hitMarker = isHead ? 'head' : 'body';
            this.hitMarkerTimer = 0.16;
            audioEngine.playHitConfirm(isHead);
            this.spawnImpactParticles(hit.point, 0x8b1d1d, 6);

            if (suspect.hp <= 0) {
              this.killSuspect(suspect, isHead);
            } else {
              suspect.state = 'engaging';
              suspect.hasSeenPlayer = true;
            }
          }
        } else if (ud && ud.entityType === 'civilian' && ud.entityIndex !== undefined) {
          const civ = this.civilians[ud.entityIndex];
          if (civ && civ.state !== 'dead') {
            civ.state = 'dead';
            civ.rig.group.rotation.x = -Math.PI / 2;
            civ.rig.group.position.y = 0.16;
            this.civiliansHarmed++;
            this.roeViolations += 2;
            this.pushRadio('KRİTİK İHLAL: Sivil vuruldu! Ateş kontrolüne dikkat edin!', 'danger');
            this.spawnImpactParticles(hit.point, 0x8b1d1d, 6);
          }
        } else {
          // Wall / Cover impact sparks
          this.spawnImpactParticles(hit.point, 0xd8c8a8, 4);
        }

        if (this.config.graphics.particles && p === 0) {
          this.spawnTracer(_v4, hit.point);
        }
      }
    }
  }

  private killSuspect(suspect: SuspectEntity, isHeadshot: boolean) {
    suspect.state = 'dead';
    suspect.rig.group.rotation.x = -Math.PI / 2;
    suspect.rig.group.position.y = 0.16;
    if (suspect.rig.weaponGroup) suspect.rig.weaponGroup.visible = false;
    this.suspectsNeutralized++;
    if (isHeadshot) {
      this.pushRadio('TİM: "Hedef kafa isabetiyle etkisiz hale getirildi."', 'info');
    }
    this.checkMissionCompletion();
  }

  private sharedSparkGeo = new THREE.BoxGeometry(0.035, 0.035, 0.035);
  private sharedSparkMatDust = new THREE.MeshBasicMaterial({ color: 0xd8c8a8 });
  private sharedSparkMatBlood = new THREE.MeshBasicMaterial({ color: 0x8b1d1d });

  private spawnImpactParticles(pos: THREE.Vector3, colorHex: number, count: number) {
    if (!this.config.graphics.particles || this.particles.length > 36) return;
    const mat = colorHex === 0x8b1d1d ? this.sharedSparkMatBlood : this.sharedSparkMatDust;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.sharedSparkGeo, mat);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        Math.random() * 3.5,
        (Math.random() - 0.5) * 4
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.22 + Math.random() * 0.16 });
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3) {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffd584, transparent: true, opacity: 0.72 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.055 });
  }

  private checkMissionCompletion() {
    if (this.missionEnded) return;
    const activeSuspects = this.suspects.filter((s) => s.state !== 'dead' && s.state !== 'arrested').length;
    const unsecuredCivs = this.civilians.filter((c) => c.state !== 'secured' && c.state !== 'dead').length;

    if (activeSuspects === 0 && unsecuredCivs === 0 && this.specialObjectiveDone) {
      this.finishMission('victory');
    }
  }

  private finishMission(status: 'victory' | 'failed', failReason?: string) {
    if (this.missionEnded) return;
    this.missionEnded = true;
    if (document.pointerLockElement) document.exitPointerLock?.();

    const diff = DIFFICULTIES[this.config.difficultyId];
    const map = MAPS[this.config.mapId];
    const op = OPERATORS[this.config.operatorId];

    const civSecured = this.civilians.filter((c) => c.state === 'secured').length;
    const arrestScore = this.suspectsArrested * 350;
    const killScore = this.suspectsNeutralized * 150;
    const civScore = civSecured * 300;
    const objScore = this.specialObjectiveDone ? 500 : 0;
    const penalty = this.roeViolations * 350 + this.civiliansHarmed * 600;
    const rawScore = Math.max(0, Math.round((arrestScore + killScore + civScore + objScore - penalty) * diff.scoreMult));

    let grade: MissionResult['grade'] = 'F';
    if (status === 'victory') {
      if (this.roeViolations === 0 && this.civiliansHarmed === 0 && this.suspectsArrested >= 2) grade = 'S';
      else if (this.roeViolations === 0 && this.civiliansHarmed === 0) grade = 'A+';
      else if (this.roeViolations <= 1 && this.civiliansHarmed === 0) grade = 'A';
      else if (this.civiliansHarmed === 0) grade = 'B';
      else grade = 'C';
    }

    this.onMissionEnd({
      status,
      failReason,
      grade,
      score: status === 'victory' ? rawScore : Math.round(rawScore * 0.25),
      elapsedSec: this.elapsedSec,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      suspectsNeutralized: this.suspectsNeutralized,
      suspectsArrested: this.suspectsArrested,
      suspectsTotal: this.suspects.length,
      civiliansSecured: civSecured,
      civiliansHarmed: this.civiliansHarmed,
      civiliansTotal: this.civilians.length,
      specialObjectiveDone: this.specialObjectiveDone,
      roeViolations: this.roeViolations,
      mapName: map.name,
      difficultyName: diff.name,
      operatorName: op.name,
    });
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    _dir.subVectors(to, from);
    const dist = _dir.length();
    if (dist < 0.1) return true;
    _dir.divideScalar(dist);
    _raycaster.set(from, _dir);
    _raycaster.far = dist - 0.15;
    const hits = _raycaster.intersectObjects(this.mapData.raycastTargets, false);
    return hits.length === 0;
  }

  private resolvePlayerCollision(pos: THREE.Vector3) {
    const b = this.mapData.bounds;
    pos.x = THREE.MathUtils.clamp(pos.x, b.minX, b.maxX);
    pos.z = THREE.MathUtils.clamp(pos.z, b.minZ, b.maxZ);

    _playerBox.setFromCenterAndSize(_v1.set(pos.x, 0.9, pos.z), _playerSize);
    for (const box of this.mapData.colliders) {
      if (_playerBox.intersectsBox(box)) {
        // Push out on minimum penetration axis (X or Z)
        const overlapX1 = box.max.x - _playerBox.min.x;
        const overlapX2 = _playerBox.max.x - box.min.x;
        const overlapZ1 = box.max.z - _playerBox.min.z;
        const overlapZ2 = _playerBox.max.z - box.min.z;

        const minX = overlapX1 < overlapX2 ? overlapX1 : -overlapX2;
        const minZ = overlapZ1 < overlapZ2 ? overlapZ1 : -overlapZ2;

        if (Math.abs(minX) < Math.abs(minZ)) {
          pos.x += minX;
        } else {
          pos.z += minZ;
        }
        _playerBox.setFromCenterAndSize(_v1.set(pos.x, 0.9, pos.z), _playerSize);
      }
    }
  }

  private updatePlayer(dt: number) {
    const opSpec = OPERATORS[this.config.operatorId];

    // Reload timer
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.finishReload();
      }
    }

    // Firing logic
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    const isPrim = this.activeSlot === 'primary';
    const isAuto = isPrim ? this.primaryAuto : false;
    if (this.mouseLeftDown && this.pointerLocked && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
      if (isAuto || !this.semiShotConsumed) {
        this.fireWeapon();
        this.semiShotConsumed = true;
      }
    }

    // Movement Input
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const slowWalk = this.keys.has('AltLeft');
    this.isSprinting = shiftHeld && forward > 0 && !this.isCrouching && !this.isAds;

    let speed = 4.2 * opSpec.moveSpeedMult;
    if (this.isSprinting) speed = 6.5 * opSpec.moveSpeedMult;
    else if (this.isCrouching) speed = 2.4 * opSpec.moveSpeedMult;
    else if (this.isAds || slowWalk) speed = 2.5 * opSpec.moveSpeedMult;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const moveX = -sinY * forward + cosY * strafe;
    const moveZ = -cosY * forward - sinY * strafe;
    const moveLen = Math.hypot(moveX, moveZ);

    if (moveLen > 0.01) {
      const nx = moveX / moveLen;
      const nz = moveZ / moveLen;
      this.playerPos.x += nx * speed * dt;
      this.resolvePlayerCollision(this.playerPos);
      this.playerPos.z += nz * speed * dt;
      this.resolvePlayerCollision(this.playerPos);

      this.walkBobPhase += dt * (this.isSprinting ? 13 : 8.5);
      this.footstepAccum += dt * (this.isSprinting ? 2.8 : 1.7);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        audioEngine.playFootstep(this.isSprinting);
      }
    } else {
      this.walkBobPhase = THREE.MathUtils.damp(this.walkBobPhase, 0, 6, dt);
    }

    // Vertical Gravity
    if (!this.isGrounded) {
      this.playerVel.y -= 15.0 * dt;
      this.playerPos.y += this.playerVel.y * dt;
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.isGrounded = true;
      }
    }

    // Crouch & Lean Smooth Damping
    const targetHeight = this.isCrouching ? 1.05 : 1.62;
    this.currentEyeHeight = THREE.MathUtils.damp(this.currentEyeHeight, targetHeight, 12, dt);
    this.leanCurrent = THREE.MathUtils.damp(this.leanCurrent, this.leanTarget, 11, dt);

    // Recoil Recovery
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 10, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 10, dt);
    this.weaponKickZ = THREE.MathUtils.damp(this.weaponKickZ, 0, 14, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 10, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 10, dt);

    // Apply Camera Position + Lean Offset
    const leanOffset = this.leanCurrent * 0.34;
    const bobY = moveLen > 0.01 ? Math.sin(this.walkBobPhase) * (this.isAds ? 0.008 : 0.025) : 0;
    this.camera.position.set(
      this.playerPos.x + cosY * leanOffset,
      this.playerPos.y + this.currentEyeHeight + bobY,
      this.playerPos.z - sinY * leanOffset
    );
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.5, 1.5),
      this.yaw + this.recoilYaw,
      -this.leanCurrent * 0.14
    );

    // ADS FOV Zoom
    const opticZoom =
      this.activeSlot === 'primary'
        ? OPTIC_ATTACHMENTS[this.config.primaryAttachments.optic].zoomFov || 56
        : 62;
    const targetFov = this.isAds ? opticZoom : this.config.graphics.fov + (this.isSprinting ? 4 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Viewmodel Position (Hip vs ADS vs Reload)
    const built = isPrim ? this.primaryWeaponBuilt : this.sidearmBuilt;
    const adsX = -built.opticEyeOffset.x;
    const adsY = -built.opticEyeOffset.y;
    const adsZ = isPrim ? -0.22 : -0.34;

    const hipX = 0.19;
    const hipY = -0.18;
    const hipZ = isPrim ? -0.34 : -0.44;

    const targetVmX = (this.isAds ? adsX : hipX) + this.swayX;
    const targetVmY = (this.isAds ? adsY : hipY) + this.swayY - (this.reloadTimer > 0 ? 0.14 : 0);
    const targetVmZ = (this.isAds ? adsZ : hipZ) + this.weaponKickZ;

    this.viewModelRoot.position.x = THREE.MathUtils.damp(this.viewModelRoot.position.x, targetVmX, 18, dt);
    this.viewModelRoot.position.y = THREE.MathUtils.damp(this.viewModelRoot.position.y, targetVmY, 18, dt);
    this.viewModelRoot.position.z = THREE.MathUtils.damp(this.viewModelRoot.position.z, targetVmZ, 18, dt);

    const targetSprintPitch = this.isSprinting ? -0.22 : this.reloadTimer > 0 ? -0.35 : 0;
    const targetSprintYaw = this.isSprinting ? 0.32 : 0;
    this.viewModelRoot.rotation.x = THREE.MathUtils.damp(this.viewModelRoot.rotation.x, targetSprintPitch, 12, dt);
    this.viewModelRoot.rotation.y = THREE.MathUtils.damp(this.viewModelRoot.rotation.y, targetSprintYaw, 12, dt);

    // Muzzle Flash decay
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.primaryWeaponBuilt.muzzleFlashMesh.visible = false;
        this.sidearmBuilt.muzzleFlashMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Flashlight & Laser update
    this.weaponSpotLight.intensity = this.flashlightOn && this.hasFlashlight() ? 14 : 0;
    if (this.laserOn && this.hasLaser()) {
      this.camera.getWorldDirection(_dir);
      _raycaster.set(this.camera.position, _dir);
      _raycaster.far = 50;
      const hits = _raycaster.intersectObjects(this.mapData.raycastTargets, false);
      if (hits.length > 0) {
        this.laserDotMesh.visible = true;
        this.laserDotMesh.position.copy(hits[0].point).addScaledVector(_dir, -0.04);
      } else {
        this.laserDotMesh.visible = false;
      }
    } else {
      this.laserDotMesh.visible = false;
    }
  }

  private updateAI(dt: number) {
    const diff = DIFFICULTIES[this.config.difficultyId];
    _v1.set(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z);

    for (const s of this.suspects) {
      if (s.state === 'dead' || s.state === 'arrested') continue;

      if (s.state === 'surrendered') {
        // Kneel / raise hands animation
        s.rig.leftArm.rotation.x = THREE.MathUtils.damp(s.rig.leftArm.rotation.x, -2.75, 8, dt);
        s.rig.rightArm.rotation.x = THREE.MathUtils.damp(s.rig.rightArm.rotation.x, -2.75, 8, dt);
        s.rig.group.position.y = THREE.MathUtils.damp(s.rig.group.position.y, -0.38, 8, dt);
        continue;
      }

      if (s.state === 'stunned') {
        s.stunTimer -= dt;
        s.rig.leftArm.rotation.x = -2.0;
        s.rig.rightArm.rotation.x = -2.0;
        if (s.stunTimer <= 0) {
          s.state = 'engaging';
          s.rig.leftArm.rotation.x = -1.15;
          s.rig.rightArm.rotation.x = -1.25;
        }
        continue;
      }

      const pos = s.rig.group.position;
      const eyePos = _v2.set(pos.x, 1.5, pos.z);
      const distToPlayer = eyePos.distanceTo(_v1);

      // Throttled LOS raycast (~10Hz per suspect) for 120+ FPS efficiency
      s.losTimer -= dt;
      if (s.losTimer <= 0) {
        s.losTimer = 0.09 + Math.random() * 0.04;
        s.cachedCanSee = distToPlayer < 28 && this.hasLineOfSight(eyePos, _v1);
      }
      const canSee = s.cachedCanSee;

      if (canSee) {
        s.hasSeenPlayer = true;
        s.state = 'engaging';
      }

      let isMoving = false;
      if (s.state === 'engaging') {
        const targetYaw = Math.atan2(this.playerPos.x - pos.x, this.playerPos.z - pos.z);
        s.rig.group.rotation.y = targetYaw;

        if (canSee) {
          s.strafeTimer -= dt;
          if (s.strafeTimer <= 0) {
            s.strafeDir *= -1;
            s.strafeTimer = 1.2 + Math.random() * 1.4;
          }
          if (distToPlayer > 4.5) {
            const sx = Math.cos(targetYaw) * s.strafeDir * 1.4 * dt;
            const sz = -Math.sin(targetYaw) * s.strafeDir * 1.4 * dt;
            pos.x += sx;
            pos.z += sz;
            this.resolveSimpleActorBounds(pos);
            isMoving = true;
          }

          if (s.reactionTimer > 0) {
            s.reactionTimer -= dt;
          } else {
            s.fireCooldown -= dt;
            if (s.fireCooldown <= 0) {
              s.fireCooldown = 0.34 + Math.random() * 0.35;
              audioEngine.playGunshot('mk18', false);

              const hitChance = diff.enemyAccuracy * (distToPlayer < 8 ? 1.1 : 0.72);
              if (Math.random() < hitChance) {
                const rawDmg = 14 * diff.enemyDamageMult;
                this.applyPlayerDamage(rawDmg);
              }
            }
          }
        } else if (distToPlayer > 3.0 && distToPlayer < 22) {
          _dir.subVectors(this.playerPos, pos).setY(0).normalize();
          pos.addScaledVector(_dir, 2.2 * dt);
          this.resolveSimpleActorBounds(pos);
          isMoving = true;
        }
      } else if (s.state === 'alert') {
        const targetYaw = Math.atan2(s.patrolTarget.x - pos.x, s.patrolTarget.z - pos.z);
        s.rig.group.rotation.y = targetYaw;
        const d = pos.distanceTo(s.patrolTarget);
        if (d > 2.5) {
          _dir.subVectors(s.patrolTarget, pos).setY(0).normalize();
          pos.addScaledVector(_dir, 2.0 * dt);
          this.resolveSimpleActorBounds(pos);
          isMoving = true;
        }
      }

      // Realistic walking leg stride animation
      if (isMoving) {
        s.walkPhase += dt * 9.5;
        const swing = Math.sin(s.walkPhase) * 0.48;
        s.rig.leftLeg.rotation.x = swing;
        s.rig.rightLeg.rotation.x = -swing;
      } else {
        s.rig.leftLeg.rotation.x = THREE.MathUtils.damp(s.rig.leftLeg.rotation.x, 0, 10, dt);
        s.rig.rightLeg.rotation.x = THREE.MathUtils.damp(s.rig.rightLeg.rotation.x, 0, 10, dt);
      }
    }

    // Civilians animation
    for (const c of this.civilians) {
      if (c.state === 'panicked' || c.state === 'secured') {
        c.rig.leftArm.rotation.x = THREE.MathUtils.damp(c.rig.leftArm.rotation.x, -2.8, 8, dt);
        c.rig.rightArm.rotation.x = THREE.MathUtils.damp(c.rig.rightArm.rotation.x, -2.8, 8, dt);
        c.rig.group.position.y = THREE.MathUtils.damp(c.rig.group.position.y, -0.4, 8, dt);
      }
    }
  }

  private resolveSimpleActorBounds(pos: THREE.Vector3) {
    const b = this.mapData.bounds;
    pos.x = THREE.MathUtils.clamp(pos.x, b.minX + 0.5, b.maxX - 0.5);
    pos.z = THREE.MathUtils.clamp(pos.z, b.minZ + 0.5, b.maxZ - 0.5);
    _playerBox.setFromCenterAndSize(_v3.set(pos.x, 0.9, pos.z), _v4.set(0.65, 1.7, 0.65));
    for (const box of this.mapData.colliders) {
      if (_playerBox.intersectsBox(box)) {
        const overlapX1 = box.max.x - _playerBox.min.x;
        const overlapX2 = _playerBox.max.x - box.min.x;
        const overlapZ1 = box.max.z - _playerBox.min.z;
        const overlapZ2 = _playerBox.max.z - box.min.z;
        const minX = overlapX1 < overlapX2 ? overlapX1 : -overlapX2;
        const minZ = overlapZ1 < overlapZ2 ? overlapZ1 : -overlapZ2;
        if (Math.abs(minX) < Math.abs(minZ)) pos.x += minX;
        else pos.z += minZ;
        _playerBox.setFromCenterAndSize(_v3.set(pos.x, 0.9, pos.z), _v4.set(0.65, 1.7, 0.65));
      }
    }
  }

  private applyPlayerDamage(dmg: number) {
    this.damageFlash = 0.85;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.68);
      this.armor -= absorbed;
      this.health -= dmg - absorbed;
    } else {
      this.health -= dmg;
    }
    if (this.health <= 0) {
      this.health = 0;
      this.finishMission('failed', 'Operatör ağır ateş altında etkisiz hale geldi.');
    }
  }

  private updateProjectilesAndFX(dt: number) {
    // Flashbangs
    for (let i = this.flashbangs.length - 1; i >= 0; i--) {
      const fb = this.flashbangs[i];
      fb.vel.y -= 14.0 * dt;
      fb.mesh.position.addScaledVector(fb.vel, dt);
      fb.mesh.rotation.x += 9 * dt;
      fb.mesh.rotation.z += 7 * dt;
      if (fb.mesh.position.y < 0.08) {
        fb.mesh.position.y = 0.08;
        fb.vel.y *= -0.45;
        fb.vel.x *= 0.65;
        fb.vel.z *= 0.65;
      }
      fb.timer -= dt;
      if (fb.timer <= 0) {
        const pos = fb.mesh.position.clone();
        this.scene.remove(fb.mesh);
        this.flashbangs.splice(i, 1);
        this.detonateFlashbang(pos);
      }
    }

    // Impact Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Bullet Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    this.damageFlash = THREE.MathUtils.damp(this.damageFlash, 0, 5, dt);
    this.flashbangBlind = THREE.MathUtils.damp(this.flashbangBlind, 0, 2.2, dt);
    if (this.shoutCooldown > 0) this.shoutCooldown -= dt;
  }

  private emitHud() {
    const isPrim = this.activeSlot === 'primary';
    const spec = WEAPONS[isPrim ? this.config.primaryWeaponId : 'g19'];
    const inter = this.findNearbyInteraction();
    const objSpec = MAPS[this.config.mapId].objectives.find((o) => o.type === 'interact');

    const compassDeg = (((-THREE.MathUtils.radToDeg(this.yaw)) % 360) + 360) % 360;

    this.onHudUpdate({
      fps: this.currentFps,
      frameMs: this.currentFrameMs,
      health: Math.ceil(this.health),
      armor: Math.ceil(this.armor),
      activeSlot: this.activeSlot,
      weaponName: spec.name,
      fireMode: isPrim ? (this.primaryAuto ? 'OTO' : 'TEK') : 'TEK',
      ammoInMag: isPrim ? this.primaryAmmo : this.sidearmAmmo,
      ammoReserve: isPrim ? this.primaryReserve : this.sidearmReserve,
      magCapacity: isPrim ? this.primaryCap : this.sidearmCap,
      isReloading: this.reloadTimer > 0,
      isAds: this.isAds,
      leanDir: this.leanTarget,
      stance: this.isSprinting ? 'sprinting' : this.isCrouching ? 'crouching' : 'standing',
      flashlightOn: this.flashlightOn,
      laserOn: this.laserOn,
      hasFlashlight: this.hasFlashlight(),
      hasLaser: this.hasLaser(),
      flashbangs: this.flashbangCount,
      suspectsRemaining: this.suspects.filter((s) => s.state !== 'dead' && s.state !== 'arrested').length,
      suspectsTotal: this.suspects.length,
      suspectsArrested: this.suspectsArrested,
      civiliansSecured: this.civilians.filter((c) => c.state === 'secured').length,
      civiliansTotal: this.civilians.length,
      specialObjectiveDone: this.specialObjectiveDone,
      specialObjectiveLabel: objSpec?.title || 'Görevi Tamamla',
      interactionPrompt: inter ? inter.label : null,
      radioFeed: [...this.radioFeed],
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      flashbangBlind: this.flashbangBlind,
      compassDeg,
      pointerLocked: this.pointerLocked,
      elapsedSec: this.elapsedSec,
      roeViolations: this.roeViolations,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.fpsFrames++;
      this.fpsTimer += rawDt;
      if (this.fpsTimer >= 0.4) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsTimer);
        this.currentFrameMs = +(1000 / Math.max(1, this.currentFps)).toFixed(1);
        this.fpsFrames = 0;
        this.fpsTimer = 0;
      }

      if (!this.paused && !this.missionEnded) {
        this.elapsedSec += dt;
        this.updatePlayer(dt);
        this.updateAI(dt);
        this.updateProjectilesAndFX(dt);
      }

      this.renderer.render(this.scene, this.camera);

      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.05) {
        this.hudSyncTimer = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };

    if (this.isSoftwareGl) this.afterDraw(tick);
    else this.frameId = requestAnimationFrame(tick);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('resize', this.onResize);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material?.dispose();
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
