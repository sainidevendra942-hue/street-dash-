import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { gameplayStart, gameplayStop } from './crazygames';
import {
  BarrierRig,
  CarRig,
  RunnerRig,
  createBarrierModel,
  createBusModel,
  createCarModel,
  createCoinMesh,
  createConesModel,
  createLampModel,
  createOverheadModel,
  createRunnerModel,
  createTreeModel,
} from './models';
import {
  createBarrierStripeTexture,
  createBuildingFacadeTexture,
  createCurbTexture,
  createOverheadSignTexture,
  createRoadTexture,
  createShadowBlobTexture,
  createSidewalkTexture,
} from './textures';
import {
  FREE_COINS_COOLDOWN_MS,
  ShopSaveData,
  getSkinById,
  getTrailById,
  loadShopData,
  saveShopData,
} from './shop';
import { GamePhase, HudSnapshot, Lane, ObstacleKind } from './types';

const STORAGE_BEST_KEY = 'street_dash_best_score_v1';
const STORAGE_MUTE_KEY = 'street_dash_muted_v1';

const LANE_WIDTH = 2.85;
const BASE_SPEED = 14.5; // comfortable beginner starting speed (m/s)
const MAX_SPEED = 36;
const BASE_GRAVITY = 29;
const BASE_JUMP_VEL = 12.6; // peak ≈ 2.74m (clears 1.55m cars & 1.25m barriers)
const SLIDE_DURATION = 0.62;
const COYOTE_TIME = 0.095;
const JUMP_BUFFER_TIME = 0.14;

const SEGMENT_LENGTH = 24;
const SEGMENT_COUNT = 7;

interface ActiveObstacle {
  kind: ObstacleKind;
  lane: Lane;
  x: number;
  z: number;
  halfW: number;
  halfZ: number;
  minY: number;
  maxY: number;
  movingSpeed: number; // oncoming extra speed for some cars
  group: THREE.Group;
  wheels?: THREE.Object3D[];
  beacons?: THREE.Mesh[];
  phase: number;
}

interface ActiveCoin {
  x: number;
  y: number;
  z: number;
  phase: number;
  collected: boolean;
  collectTimer: number;
  mesh: THREE.Group;
}

interface ActiveParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  spinX: number;
  spinY: number;
}

const BUILDING_PALETTES = [
  { base: '#FCA5A5', trim: '#B91C1C', awning: '#EF4444' },
  { base: '#FDE68A', trim: '#D97706', awning: '#F59E0B' },
  { base: '#BAE6FD', trim: '#0369A1', awning: '#0EA5E9' },
  { base: '#A7F3D0', trim: '#047857', awning: '#10B981' },
  { base: '#FED7AA', trim: '#C2410C', awning: '#EA580C' },
  { base: '#F1F5F9', trim: '#475569', awning: '#2563EB' },
  { base: '#E2E8F0', trim: '#334155', awning: '#DC2626' },
];

// Detect software WebGL (SwiftShader/llvmpipe) to adapt rendering cost without changing scene content
function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return true;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

// Pre-allocated math helpers (zero per-frame GC churn)
const _skyDay = new THREE.Color('#38BDF8');
const _skyGolden = new THREE.Color('#F59E0B');
const _fogDay = new THREE.Color('#BAE6FD');
const _fogGolden = new THREE.Color('#FDE68A');
const _curSky = new THREE.Color();
const _curFog = new THREE.Color();

export class RunnerGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private sound: SoundEngine;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private sunOrb!: THREE.Mesh;

  private runnerRig!: RunnerRig;
  private runnerSpriteGroup: THREE.Group | null = null;
  private runnerSpriteBody: THREE.Group | null = null;
  private runnerSpriteTextures = new Map<string, THREE.Texture>();
  private textureLoader = new THREE.TextureLoader();
  private usingSpriteRunner = false;
  private activeSpriteSkinId: string | null = null;
  private shadowBlob!: THREE.Mesh;
  private streetSegments: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];

  // Shared geometries/materials/textures for pooling & clean disposal
  private textures: THREE.Texture[] = [];
  private roadMat!: THREE.MeshStandardMaterial;
  private barrierTex!: THREE.CanvasTexture;
  private overheadTex!: THREE.CanvasTexture;
  private coinOuterGeo!: THREE.CylinderGeometry;
  private coinInnerGeo!: THREE.CylinderGeometry;
  private coinGoldMat!: THREE.MeshStandardMaterial;
  private coinShineMat!: THREE.MeshStandardMaterial;
  private particleGeo!: THREE.OctahedronGeometry;
  private sparkGoldMat!: THREE.MeshBasicMaterial;
  private sparkWhiteMat!: THREE.MeshBasicMaterial;
  private sparkRedMat!: THREE.MeshBasicMaterial;
  private dustMat!: THREE.MeshBasicMaterial;
  private trailColorIndex = 0;
  private trailMatsCache = new Map<number, THREE.MeshBasicMaterial>();
  private shopData: ShopSaveData;

  private obstacles: ActiveObstacle[] = [];
  private coins: ActiveCoin[] = [];
  private particles: ActiveParticle[] = [];

  // Loop & lifecycle
  private frameId = 0;
  private usingTimeout = false;
  private lastTimestamp = 0;
  private disposed = false;
  private contextLost = false;
  private width = 1;
  private height = 1;

  // Game state
  private phase: GamePhase = 'START';
  private time = 0;
  private runTime = 0;
  private speed = BASE_SPEED;
  private distance = 0;
  private coinCount = 0;
  private coinPoints = 0;
  private runBonusMultiplier: 1 | 2 | 3 = 1;
  private doubleCoinTimer = 0;
  private paused = false;
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private nextMilestone = 500;
  private hasSwitchedLane = false;
  private hasJumped = false;
  private hasSlid = false;
  private spawnTimer = 1.25;
  private hitStopTimer = 0;
  private shakeMagnitude = 0;
  private lastHudPush = 0;
  private dustTimer = 0;

  // Runner kinematics
  private targetLane: Lane = 0;
  private runnerX = 0;
  private runnerY = 0;
  private runnerVy = 0;
  private grounded = true;
  private sliding = false;
  private slideTimer = 0;
  private fastFalling = false;
  private coyoteTimer = COYOTE_TIME;
  private jumpBufferTimer = 0;
  private stridePhase = 0;
  private bankAngle = 0;
  private turnYaw = 0;
  private crashed = false;
  private crashSpin = 0;
  private crashVy = 0;
  private crashZ = 0;

  // Camera smoothing
  private camX = 0;
  private camY = 5.0;
  private camZ = 8.0;
  private camFov = 60;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();

    this.bestScore = 0;
    let savedMuted = false;
    try {
      this.bestScore = Number(window.localStorage.getItem(STORAGE_BEST_KEY)) || 0;
      savedMuted = window.localStorage.getItem(STORAGE_MUTE_KEY) === 'true';
    } catch {
      this.bestScore = 0;
    }
    this.shopData = loadShopData();
    this.sound = new SoundEngine(savedMuted);

    const initialized = this.initScene();
    if (!initialized) {
      this.emitHud(true, true);
      return;
    }

    this.resize();
    this.emitHud(true);
  }

  private initScene(): boolean {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      return false;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#38BDF8');
    this.scene.fog = new THREE.Fog('#BAE6FD', 42, 138);

    // Studio environment reflections for gleaming metallic gold coins & glossy cars
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.textures.push(envTex);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.2, 180);
    this.camera.position.set(0, 5.2, 8.2);
    this.camera.lookAt(0, 1.8, -14);

    // Balanced outdoor daylight rig (warm sun key + cool sky/ground fill + crisp rim backlight)
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x475569, 0.92);
    hemi.position.set(0, 40, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.65);
    this.sunLight.position.set(16, 28, 12);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 24;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(0, 0, -10);

    // Subtle cool rim light from behind the horizon separating runner hoodie & hair from dark asphalt
    const rim = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    rim.position.set(-10, 12, -24);
    this.scene.add(rim);

    // Distant warm sun disc right above the city vanishing point
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(9, 18, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
    );
    this.sunOrb.position.set(12, 34, -135);
    this.scene.add(this.sunOrb);

    // Procedural textures & shared assets
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const roadTex = createRoadTexture(maxAniso);
    const sidewalkTex = createSidewalkTexture(maxAniso);
    const curbTex = createCurbTexture(maxAniso);
    this.barrierTex = createBarrierStripeTexture(maxAniso);
    this.overheadTex = createOverheadSignTexture(maxAniso);
    const shadowTex = createShadowBlobTexture();
    this.textures.push(roadTex, sidewalkTex, curbTex, this.barrierTex, this.overheadTex, shadowTex);

    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.04,
    });

    // Shared gold coin geometries & materials
    this.coinOuterGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 20);
    this.coinOuterGeo.rotateX(Math.PI / 2);
    this.coinInnerGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.13, 18);
    this.coinInnerGeo.rotateX(Math.PI / 2);
    this.coinGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.32,
      metalness: 0.9,
      roughness: 0.16,
    });
    this.coinShineMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.42,
      metalness: 0.82,
      roughness: 0.18,
    });

    // Shared particle assets
    this.particleGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.sparkGoldMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.sparkWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.dustMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.72,
    });

    // Build sky clouds
    this.buildClouds();

    // Build endless recycling street + sidewalks + buildings on both sides
    this.buildStreetWorld(sidewalkTex, curbTex, maxAniso);

    // Build our rear-view runner character (3D articulated Street Runner or attached back-view sprite cutout)
    this.runnerRig = createRunnerModel(getSkinById(this.shopData.equippedSkin));
    this.scene.add(this.runnerRig.root);
    this.applyEquippedSkinVisual();

    this.shadowBlob = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 1.25),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.75,
      })
    );
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.025;
    this.scene.add(this.shadowBlob);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    return true;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = () => {
    this.contextLost = false;
  };

  private buildClouds(): void {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      fog: false,
    });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);

    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const s = 2.6 + Math.random() * 2.4;
      const p1 = new THREE.Mesh(puffGeo, cloudMat);
      p1.scale.set(s * 1.4, s * 0.72, s);
      const p2 = new THREE.Mesh(puffGeo, cloudMat);
      p2.scale.set(s * 1.1, s * 0.9, s * 0.9);
      p2.position.set(s * 0.85, s * 0.35, 0);
      const p3 = new THREE.Mesh(puffGeo, cloudMat);
      p3.scale.set(s * 0.95, s * 0.65, s * 0.85);
      p3.position.set(-s * 0.9, s * 0.12, 0);
      g.add(p1, p2, p3);
      g.position.set((Math.random() - 0.5) * 95, 22 + Math.random() * 14, -35 - i * 16);
      this.clouds.push(g);
      this.scene.add(g);
    }
  }

  private buildStreetWorld(
    sidewalkTex: THREE.CanvasTexture,
    curbTex: THREE.CanvasTexture,
    maxAniso: number
  ): void {
    const roadGeo = new THREE.PlaneGeometry(10.0, SEGMENT_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(6.2, 0.32, SEGMENT_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.36, 0.34, SEGMENT_LENGTH);
    const groundSkirtGeo = new THREE.PlaneGeometry(60, SEGMENT_LENGTH);
    groundSkirtGeo.rotateX(-Math.PI / 2);

    const sidewalkMat = new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 });
    const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.68 });
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 });

    // Pre-create colorful building facade materials so draw calls stay snappy
    const facadeMats = BUILDING_PALETTES.map((pal) => {
      const tex = createBuildingFacadeTexture(pal.base, pal.trim, pal.awning, maxAniso);
      this.textures.push(tex);
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.05 });
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const seg = new THREE.Group();
      seg.position.z = 16 - i * SEGMENT_LENGTH;

      // 3-lane asphalt road
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.receiveShadow = true;
      seg.add(road);

      // Extended outer city ground so no floating void is ever visible
      for (const side of [-1, 1] as Array<-1 | 1>) {
        const skirt = new THREE.Mesh(groundSkirtGeo, skirtMat);
        skirt.position.set(side * 40, -0.04, 0);
        seg.add(skirt);

        // Raised sidewalk
        const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
        sidewalk.position.set(side * 8.28, 0.14, 0);
        sidewalk.receiveShadow = true;
        seg.add(sidewalk);

        // Red/white striped curb edge
        const curb = new THREE.Mesh(curbGeo, curbMat);
        curb.position.set(side * 5.05, 0.15, 0);
        curb.receiveShadow = true;
        seg.add(curb);

        // Street buildings lining BOTH sides of the street (2 distinct buildings per side per segment)
        for (let b = 0; b < 2; b++) {
          const depth = 11.4;
          const width = 9.0 + ((i + b + (side === 1 ? 2 : 0)) % 3) * 1.4;
          const height = 10 + ((i * 5 + b * 3 + (side === 1 ? 1 : 0)) % 5) * 2.8;
          const mat = facadeMats[(i * 3 + b * 2 + (side === 1 ? 4 : 0)) % facadeMats.length];

          const building = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
          building.position.set(side * (9.2 + width / 2 - 1.1), height / 2 + 0.28, -SEGMENT_LENGTH * 0.25 + b * (SEGMENT_LENGTH * 0.5));
          building.receiveShadow = true;
          seg.add(building);

          // Rooftop parapet trim
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.45, depth + 0.25), roofMat);
          parapet.position.set(building.position.x, height + 0.48, building.position.z);
          seg.add(parapet);

          // Occasional rooftop water tower or AC box for skyline character
          if ((i + b) % 3 === 0) {
            const ac = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 2.2), roofMat);
            ac.position.set(building.position.x - side * 1.2, height + 1.2, building.position.z);
            seg.add(ac);
          }
        }

        // Leafy tree & modern street lamp on alternating spots along the curb
        const tree = createTreeModel(i + (side === 1 ? 1 : 0));
        tree.position.set(side * 6.35, 0.28, side === -1 ? -6 : 6);
        seg.add(tree);

        const lamp = createLampModel(side);
        lamp.position.set(side * 5.6, 0.28, side === -1 ? 6 : -6);
        seg.add(lamp);
      }

      this.streetSegments.push(seg);
      this.scene.add(seg);
    }
  }

  public startLoop(): void {
    if (this.disposed || this.frameId !== 0) return;
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.usingTimeout = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  // Required safe pacing on software WebGL so main thread stays responsive
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.usingTimeout = true;
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.usingTimeout = true;
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.usingTimeout = true;
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.usingTimeout = true;
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    this.frameId = 0;

    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.paused) {
      this.update(dt);
    }
    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextFrame();
  }

  public destroy(): void {
    this.disposed = true;
    if (this.phase === 'PLAYING') {
      gameplayStop();
    }
    if (this.frameId !== 0) {
      if (this.usingTimeout) {
        clearTimeout(this.frameId);
      } else {
        cancelAnimationFrame(this.frameId);
      }
      this.frameId = 0;
    }
    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      for (const tex of this.textures) tex.dispose();
      this.textures = [];
      this.coinOuterGeo?.dispose();
      this.coinInnerGeo?.dispose();
      this.coinGoldMat?.dispose();
      this.coinShineMat?.dispose();
      this.particleGeo?.dispose();
      this.sparkGoldMat?.dispose();
      this.sparkWhiteMat?.dispose();
      this.sparkRedMat?.dispose();
      this.dustMat?.dispose();
      this.trailMatsCache.forEach((m) => m.dispose());
      this.trailMatsCache.clear();
      this.runnerSpriteTextures.forEach((t) => t.dispose());
      this.runnerSpriteTextures.clear();
      this.renderer.dispose();
      if (canvas.parentNode === this.container) {
        this.container.removeChild(canvas);
      }
    }
  }

  public resize(): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(320, this.container.clientHeight || window.innerHeight);
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public startGame(): void {
    this.sound.unlock();
    this.sound.playButton();

    this.clearDynamicEntities();

    this.phase = 'PLAYING';
    this.runTime = 0;
    this.speed = BASE_SPEED;
    this.distance = 0;
    this.coinCount = 0;
    this.coinPoints = 0;
    this.runBonusMultiplier = 1;
    this.doubleCoinTimer = 0;
    this.paused = false;
    this.score = 0;
    this.isNewBest = false;
    this.nextMilestone = 500;
    this.spawnTimer = 1.25;
    this.hitStopTimer = 0;
    this.shakeMagnitude = 0;

    this.targetLane = 0;
    this.runnerX = 0;
    this.runnerY = 0;
    this.runnerVy = 0;
    this.grounded = true;
    this.sliding = false;
    this.slideTimer = 0;
    this.fastFalling = false;
    this.coyoteTimer = COYOTE_TIME;
    this.jumpBufferTimer = 0;
    this.bankAngle = 0;
    this.turnYaw = 0;
    this.crashed = false;
    this.crashSpin = 0;
    this.crashVy = 0;
    this.crashZ = 0;

    this.runnerRig.root.position.set(0, 0, 0);
    this.runnerRig.root.rotation.set(0, 0, 0);
    this.runnerRig.body.position.set(0, 0, 0);
    this.runnerRig.body.rotation.set(0, 0, 0);

    // Welcoming line of gold coins straight ahead down the center lane
    this.spawnCoinLine(0, -18, 5, 0.9, 2.8);

    gameplayStart();
    this.emitHud(true);
  }

  private clearDynamicEntities(): void {
    for (const obs of this.obstacles) this.scene.remove(obs.group);
    this.obstacles = [];
    for (const c of this.coins) this.scene.remove(c.mesh);
    this.coins = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
  }

  public moveLeft(): void {
    this.sound.unlock();
    if (this.phase !== 'PLAYING' || this.crashed || this.paused) return;
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as Lane;
      this.hasSwitchedLane = true;
      this.turnYaw = 0.34;
      this.sound.playLaneSwitch();
    }
  }

  public moveRight(): void {
    this.sound.unlock();
    if (this.phase !== 'PLAYING' || this.crashed || this.paused) return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
      this.hasSwitchedLane = true;
      this.turnYaw = -0.34;
      this.sound.playLaneSwitch();
    }
  }

  public triggerJump(): void {
    this.sound.unlock();
    if (this.paused) return;
    if (this.phase === 'START') {
      this.startGame();
      return;
    }
    if (this.phase !== 'PLAYING' || this.crashed) return;
    this.jumpBufferTimer = JUMP_BUFFER_TIME;
    this.hasJumped = true;
  }

  public triggerSlide(): void {
    this.sound.unlock();
    if (this.phase !== 'PLAYING' || this.crashed || this.paused) return;
    this.hasSlid = true;

    if (!this.grounded) {
      this.fastFalling = true;
      this.runnerVy = Math.min(this.runnerVy, -21);
      this.slideTimer = SLIDE_DURATION;
      return;
    }

    if (!this.sliding) {
      this.sound.playSlide();
      this.spawnBurst(this.runnerX, 0.25, 0.3, 6, this.sparkGoldMat, 3.2);
    }
    this.sliding = true;
    this.slideTimer = SLIDE_DURATION;
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    const muted = this.sound.toggleMute();
    try {
      window.localStorage.setItem(STORAGE_MUTE_KEY, String(muted));
    } catch {
      // ignore storage errors
    }
    this.emitHud(true);
    return muted;
  }

  private getTrailMaterial(hex: number): THREE.MeshBasicMaterial {
    let mat = this.trailMatsCache.get(hex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.9,
      });
      this.trailMatsCache.set(hex, mat);
    }
    return mat;
  }

  public buyOrEquipSkin(skinId: string): boolean {
    this.sound.unlock();
    const skin = getSkinById(skinId);
    if (this.shopData.unlockedSkins.includes(skin.id)) {
      this.shopData.equippedSkin = skin.id;
      saveShopData(this.shopData);
      this.rebuildRunnerRig();
      this.sound.playButton();
      this.emitHud(true);
      return true;
    }
    if (this.shopData.totalCoins < skin.price) {
      return false;
    }
    this.shopData.totalCoins -= skin.price;
    this.shopData.unlockedSkins = [...this.shopData.unlockedSkins, skin.id];
    this.shopData.equippedSkin = skin.id;
    saveShopData(this.shopData);
    this.rebuildRunnerRig();
    this.sound.playMilestone();
    this.spawnBurst(this.runnerX, 1.2, 0, 14, this.sparkGoldMat, 5.5);
    this.emitHud(true);
    return true;
  }

  public buyOrEquipTrail(trailId: string): boolean {
    this.sound.unlock();
    const trail = getTrailById(trailId);
    if (this.shopData.unlockedTrails.includes(trail.id)) {
      this.shopData.equippedTrail = trail.id;
      saveShopData(this.shopData);
      this.sound.playButton();
      this.emitHud(true);
      return true;
    }
    if (this.shopData.totalCoins < trail.price) {
      return false;
    }
    this.shopData.totalCoins -= trail.price;
    this.shopData.unlockedTrails = [...this.shopData.unlockedTrails, trail.id];
    this.shopData.equippedTrail = trail.id;
    saveShopData(this.shopData);
    this.sound.playMilestone();
    for (const hex of trail.colors) {
      this.spawnBurst(this.runnerX, 0.7, 0.3, 3, this.getTrailMaterial(hex), 4.2);
    }
    this.emitHud(true);
    return true;
  }

  public claimRunCoinMultiplier(multiplier: 2 | 3): boolean {
    if (this.phase !== 'GAME_OVER') return false;
    if (this.runBonusMultiplier !== 1 || this.coinCount <= 0) return false;
    this.sound.unlock();

    const extraCoins = this.coinCount * (multiplier - 1);
    this.runBonusMultiplier = multiplier;
    this.coinCount *= multiplier;
    this.shopData.totalCoins += extraCoins;
    saveShopData(this.shopData);

    this.sound.playMilestone();
    this.spawnBurst(this.runnerX, this.runnerY + 1.3, 0, 16, this.sparkGoldMat, 6.5);
    this.emitHud(true);
    return true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.lastTimestamp = performance.now();
    this.emitHud(true);
  }

  public setAdMuted(muted: boolean): void {
    this.sound.setAdMuted(muted);
  }

  public activateDoubleCoins(seconds = 15): void {
    this.sound.unlock();
    this.doubleCoinTimer = Math.max(this.doubleCoinTimer, seconds);
    this.paused = false;
    this.lastTimestamp = performance.now();
    this.sound.playMilestone();
    this.spawnBurst(this.runnerX, this.runnerY + 1.3, 0, 14, this.sparkGoldMat, 6.2);
    this.emitHud(true);
  }

  public grantBonusCoins(amount: number): boolean {
    const safeAmount = Math.max(0, Math.floor(amount));
    if (safeAmount <= 0) return false;
    const now = Date.now();
    if (now - this.shopData.lastFreeCoinsAdAt < FREE_COINS_COOLDOWN_MS) {
      return false;
    }
    this.sound.unlock();

    this.shopData.totalCoins += safeAmount;
    this.shopData.lastFreeCoinsAdAt = now;
    saveShopData(this.shopData);
    this.sound.playMilestone();
    this.spawnBurst(this.runnerX, this.runnerY + 1.3, 0, 14, this.sparkGoldMat, 5.8);
    this.emitHud(true);
    return true;
  }

  private rebuildRunnerRig(): void {
    if (!this.scene) return;
    this.applyEquippedSkinVisual();
  }

  private applyEquippedSkinVisual(): void {
    if (!this.scene) return;
    const skin = getSkinById(this.shopData.equippedSkin);

    // Clean up any previous sprite runner cutout
    if (this.runnerSpriteGroup) {
      this.scene.remove(this.runnerSpriteGroup);
      this.runnerSpriteGroup = null;
      this.runnerSpriteBody = null;
      this.activeSpriteSkinId = null;
    }

    // Rebuild fallback / classic articulated 3D rig matched to skin colors
    if (this.runnerRig) {
      this.scene.remove(this.runnerRig.root);
    }
    this.runnerRig = createRunnerModel(skin);
    this.runnerRig.root.position.set(this.runnerX, this.runnerY, this.crashed ? this.crashZ : 0);
    this.scene.add(this.runnerRig.root);

    if (!skin.useSpriteInGame) {
      this.usingSpriteRunner = false;
      return;
    }

    // Use the exact attached back-view character illustration in 3D chase view!
    this.usingSpriteRunner = true;
    this.activeSpriteSkinId = skin.id;
    this.runnerRig.root.visible = false; // hide 3D rig once sprite mounts

    const cached = this.runnerSpriteTextures.get(skin.id);
    if (cached) {
      this.mountSpriteRunner(cached, skin.id);
      return;
    }

    // Keep 3D rig momentarily visible until the PNG finishes loading
    this.runnerRig.root.visible = true;
    this.usingSpriteRunner = false;

    const skinIdAtLoad = skin.id;
    this.textureLoader.load(
      skin.imageSrc,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        this.runnerSpriteTextures.set(skinIdAtLoad, tex);
        if (!this.disposed && this.shopData.equippedSkin === skinIdAtLoad) {
          this.activeSpriteSkinId = skinIdAtLoad;
          this.usingSpriteRunner = true;
          this.runnerRig.root.visible = false;
          this.mountSpriteRunner(tex, skinIdAtLoad);
        }
      },
      undefined,
      () => {
        // Leave articulated 3D rig visible gracefully if image fails to load
        this.usingSpriteRunner = false;
        this.runnerRig.root.visible = true;
      }
    );
  }

  private mountSpriteRunner(tex: THREE.Texture, skinId: string): void {
    if (this.runnerSpriteGroup) {
      this.scene.remove(this.runnerSpriteGroup);
    }
    const img = tex.image as HTMLImageElement | undefined;
    const aspect = img && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.72;
    const height = skinId === 'superhero' ? 2.18 : 2.12;
    const width = height * aspect;

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const geo = new THREE.PlaneGeometry(width, height);
    // Pivot flush at bottom-center (feet sit directly on y = 0)
    geo.translate(0, height / 2, 0);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
    });

    const plane = new THREE.Mesh(geo, mat);
    body.add(plane);

    root.position.set(this.runnerX, this.runnerY, this.crashed ? this.crashZ : 0);
    this.runnerSpriteGroup = root;
    this.runnerSpriteBody = body;
    this.activeSpriteSkinId = skinId;
    this.scene.add(root);
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private getSpeedRatio(): number {
    return Math.max(0, Math.min(1, (this.speed - BASE_SPEED) / (MAX_SPEED - BASE_SPEED)));
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 2.5);
      this.updateCamera(dt);
      return;
    }

    const activeSpeed =
      this.phase === 'START' ? 9.5 : this.phase === 'GAME_OVER' ? 0 : this.speed;

    // Recycle street segments infinitely toward +Z
    const totalLen = SEGMENT_LENGTH * SEGMENT_COUNT;
    for (const seg of this.streetSegments) {
      seg.position.z += activeSpeed * dt;
      if (seg.position.z > 28) {
        seg.position.z -= totalLen;
      }
    }

    // Gentle cloud drift
    for (const c of this.clouds) {
      c.position.z += (activeSpeed * 0.08 + 0.5) * dt;
      if (c.position.z > 25) {
        c.position.z = -128 - Math.random() * 20;
        c.position.x = (Math.random() - 0.5) * 95;
      }
    }

    // Subtle day-to-golden sky cycle as score climbs
    const skyMix = Math.sin(this.score / 2200) * 0.5 + 0.5;
    _curSky.copy(_skyDay).lerp(_skyGolden, skyMix * 0.38);
    _curFog.copy(_fogDay).lerp(_fogGolden, skyMix * 0.42);
    this.scene.background = _curSky;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(_curFog);
    }

    this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 3.2);

    if (this.phase === 'START') {
      this.stridePhase += dt * 10.5;
      this.emitTrailParticles(dt, true);
      this.animateRunnerRig(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'GAME_OVER') {
      this.crashSpin = THREE.MathUtils.damp(this.crashSpin, -0.55, 6, dt);
      this.crashVy -= 18 * dt;
      this.runnerY = Math.max(0, this.runnerY + this.crashVy * dt);
      if (this.runnerY <= 0 && Math.abs(this.crashVy) > 1.5) {
        this.crashVy = -this.crashVy * 0.25;
      }
      this.crashZ = Math.min(0.85, this.crashZ + dt * 2.2);
      if (this.usingSpriteRunner && this.runnerSpriteGroup && this.runnerSpriteBody) {
        this.runnerSpriteGroup.position.set(this.runnerX, this.runnerY, this.crashZ);
        this.runnerSpriteBody.rotation.set(this.crashSpin * 0.5, 0, this.bankAngle + this.crashSpin * 0.65);
      } else {
        this.runnerRig.root.position.set(this.runnerX, this.runnerY, this.crashZ);
        this.runnerRig.body.rotation.set(this.crashSpin, 0, this.bankAngle);
      }
      this.updateParticles(dt);
      this.updateCamera(dt);
      return;
    }

    // --- ACTIVE PLAYING ---
    this.runTime += dt;
    this.distance += activeSpeed * dt;
    const rawScore = Math.floor(this.distance * 0.85) + this.coinPoints;
    this.score = Math.max(this.score, rawScore);

    // Smooth time-based speed progression:
    // 0–60s: gentle climb from 14.5 -> 22.0 m/s
    // 60–90s: steady ramp from 22.0 -> 26.5 m/s
    // 90s+: asymptotic climb toward MAX_SPEED (36.0 m/s)
    const t = this.runTime;
    let targetSpeed: number;
    if (t <= 60) {
      targetSpeed = BASE_SPEED + (t / 60) * 7.5;
    } else if (t <= 90) {
      targetSpeed = 22.0 + ((t - 60) / 30) * 4.5;
    } else {
      targetSpeed = 26.5 + (MAX_SPEED - 26.5) * (1 - Math.exp(-(t - 90) / 75));
    }
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 2.0, dt);

    if (this.score >= this.nextMilestone) {
      this.sound.playMilestone();
      this.spawnBurst(this.runnerX, 1.5, 0, 12, this.sparkGoldMat, 6);
      this.nextMilestone += 500;
    }

    this.updateRunnerPhysics(dt);
    this.animateRunnerRig(dt);
    this.updateSpawning(dt);
    this.updateObstacles(dt);
    this.updateCoins(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    if (this.time - this.lastHudPush > 0.065) {
      this.emitHud(false);
    }
  }

  private updateRunnerPhysics(dt: number): void {
    const targetX = this.targetLane * LANE_WIDTH;
    const prevX = this.runnerX;
    this.runnerX = THREE.MathUtils.damp(this.runnerX, targetX, 16.5, dt);
    const velX = (this.runnerX - prevX) / Math.max(0.001, dt);

    // Expressive lane-switch body lean
    this.bankAngle = THREE.MathUtils.damp(
      this.bankAngle,
      THREE.MathUtils.clamp(-velX * 0.032, -0.34, 0.34),
      15,
      dt
    );
    this.turnYaw = THREE.MathUtils.damp(this.turnYaw, 0, 10, dt);

    const speedRatio = this.getSpeedRatio();
    const gravScale = 1 + speedRatio * 0.28;
    const gravity = BASE_GRAVITY * gravScale;
    const jumpVel = BASE_JUMP_VEL * Math.sqrt(gravScale);

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.runnerVy = jumpVel;
      this.grounded = false;
      this.sliding = false;
      this.slideTimer = 0;
      this.fastFalling = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.sound.playJump();
      this.spawnBurst(this.runnerX, 0.18, 0.2, 6, this.dustMat, 2.5);
    }

    if (this.sliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0 && !this.isUnderOverhead()) {
        this.sliding = false;
      }
    }

    if (!this.grounded) {
      this.runnerVy -= gravity * dt;
      this.runnerY += this.runnerVy * dt;
      if (this.runnerY <= 0) {
        this.runnerY = 0;
        this.runnerVy = 0;
        this.grounded = true;
        this.sound.playLand();
        if (this.fastFalling) {
          this.fastFalling = false;
          this.sliding = true;
          this.slideTimer = Math.max(this.slideTimer, SLIDE_DURATION * 0.85);
          this.sound.playSlide();
          this.spawnBurst(this.runnerX, 0.2, 0.25, 8, this.sparkGoldMat, 3.6);
        } else {
          this.spawnBurst(this.runnerX, 0.15, 0.2, 5, this.dustMat, 2.2);
        }
      }
    }

    const cadence = 10.5 + this.getSpeedRatio() * 8.5;
    if (this.grounded && !this.sliding) {
      this.stridePhase += dt * cadence;
    }

    // Colorful running trail effects (plus crisp dust puffs for default trail)
    this.emitTrailParticles(dt, false);
  }

  private emitTrailParticles(dt: number, preview: boolean): void {
    const trail = getTrailById(this.shopData.equippedTrail);
    const isCustom = trail.id !== 'none';
    if (preview && !isCustom) return;

    this.dustTimer -= dt;
    if (this.dustTimer > 0) return;

    if (isCustom) {
      this.dustTimer = this.sliding ? 0.024 : preview ? 0.05 : 0.032;
      const color = trail.colors[this.trailColorIndex % trail.colors.length];
      this.trailColorIndex += 1;
      const mat = this.getTrailMaterial(color);
      const count = preview ? 1 : this.sliding ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(this.particleGeo, mat);
        const spreadX = (Math.random() - 0.5) * 0.62;
        const py = this.runnerY + (this.sliding ? 0.18 : 0.25 + Math.random() * 0.35);
        mesh.position.set(this.runnerX + spreadX, py, 0.25 + Math.random() * 0.22);
        const s = (0.7 + Math.random() * 0.65) * (this.sliding ? 1.2 : 1.0);
        mesh.scale.setScalar(s);
        this.scene.add(mesh);

        this.particles.push({
          mesh,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 0.4 + Math.random() * 1.6,
          vz: (preview ? 7 : this.speed * 0.42) + Math.random() * 2.5,
          life: 0.34 + Math.random() * 0.22,
          maxLife: 0.56,
          gravity: trail.id === 'fire' ? -3.5 : 2.5,
          spinX: (Math.random() - 0.5) * 10,
          spinY: (Math.random() - 0.5) * 10,
        });
      }
    } else if (this.grounded) {
      this.dustTimer = this.sliding ? 0.045 : 0.11;
      this.spawnBurst(
        this.runnerX + (Math.random() - 0.5) * 0.35,
        0.14,
        0.32,
        1,
        this.sliding ? this.sparkGoldMat : this.dustMat,
        1.4
      );
    }
  }

  private animateRunnerRig(dt: number): void {
    // Contact shadow stays flush on the street and shrinks as runner climbs
    const hNorm = Math.min(1, this.runnerY / 2.8);
    const sScale = 1 - hNorm * 0.55;
    this.shadowBlob.position.set(this.runnerX, 0.025, 0);
    this.shadowBlob.scale.set(
      (this.sliding ? 1.25 : 1.0) * sScale,
      (this.sliding ? 1.45 : 1.0) * sScale,
      1
    );
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.72 * sScale;

    // Animate attached back-view PNG character cutout when one of the 3 Shop skins is equipped
    if (this.usingSpriteRunner && this.runnerSpriteGroup && this.runnerSpriteBody && this.activeSpriteSkinId) {
      this.runnerSpriteGroup.position.set(this.runnerX, this.runnerY, 0);
      const sb = this.runnerSpriteBody;

      if (this.sliding) {
        sb.position.y = THREE.MathUtils.damp(sb.position.y, -0.05, 18, dt);
        sb.scale.x = THREE.MathUtils.damp(sb.scale.x, 1.18, 16, dt);
        sb.scale.y = THREE.MathUtils.damp(sb.scale.y, 0.56, 16, dt);
        sb.rotation.x = THREE.MathUtils.damp(sb.rotation.x, 0.52, 16, dt);
        sb.rotation.z = THREE.MathUtils.damp(sb.rotation.z, this.bankAngle * 1.1 - 0.14, 15, dt);
      } else if (!this.grounded) {
        sb.position.y = THREE.MathUtils.damp(sb.position.y, 0.04, 12, dt);
        sb.scale.x = THREE.MathUtils.damp(sb.scale.x, 0.94, 12, dt);
        sb.scale.y = THREE.MathUtils.damp(sb.scale.y, 1.08, 12, dt);
        const pitch = this.runnerVy > 0 ? -0.14 : 0.12;
        sb.rotation.x = THREE.MathUtils.damp(sb.rotation.x, pitch, 12, dt);
        sb.rotation.z = THREE.MathUtils.damp(sb.rotation.z, this.bankAngle * 1.05, 14, dt);
      } else {
        const bounce = Math.abs(Math.sin(this.stridePhase)) * 0.14;
        const sway = Math.sin(this.stridePhase) * 0.075;
        const stretch = 1 + Math.sin(this.stridePhase * 2) * 0.035;
        sb.position.y = bounce;
        sb.scale.x = THREE.MathUtils.damp(sb.scale.x, 1 / Math.sqrt(stretch), 14, dt);
        sb.scale.y = THREE.MathUtils.damp(sb.scale.y, stretch, 14, dt);
        sb.rotation.x = THREE.MathUtils.damp(sb.rotation.x, -0.06, 12, dt);
        sb.rotation.z = THREE.MathUtils.damp(sb.rotation.z, this.bankAngle * 1.15 + sway, 15, dt);
      }
      return;
    }

    const r = this.runnerRig;
    r.root.position.set(this.runnerX, this.runnerY, 0);

    // Billowing Superhero cape & Cyber Ninja headband scarf
    if (r.cape) {
      r.cape.rotation.x = 0.35 + Math.sin(this.time * 13) * 0.18 + (this.grounded ? 0.1 : 0.25);
      r.cape.rotation.z = this.bankAngle * 0.8 + Math.cos(this.time * 9) * 0.06;
    }
    if (r.scarf) {
      r.scarf.rotation.x = 0.1 + Math.sin(this.time * 16) * 0.14;
      r.scarf.rotation.y = this.turnYaw * 1.4 + Math.cos(this.time * 11) * 0.12;
    }

    if (this.sliding) {
      // Slick low power-slide pose clearing overhead barriers with generous headroom
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, -0.34, 18, dt);
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, 1.08, 18, dt);
      r.body.rotation.y = this.turnYaw;
      r.body.rotation.z = this.bankAngle;
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, -0.9, 16, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, -0.35, 16, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, 0.15, 16, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, 0.85, 16, dt);
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, -0.95, 16, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, -0.45, 16, dt);
      r.leftForearm.rotation.x = THREE.MathUtils.damp(r.leftForearm.rotation.x, -0.5, 16, dt);
      r.rightForearm.rotation.x = THREE.MathUtils.damp(r.rightForearm.rotation.x, -0.5, 16, dt);
      return;
    }

    if (!this.grounded) {
      // Dynamic athletic mid-air jump pose
      r.body.position.y = THREE.MathUtils.damp(r.body.position.y, 0.02, 14, dt);
      const pitch = this.runnerVy > 0 ? -0.22 : 0.18;
      r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, pitch, 12, dt);
      r.body.rotation.y = this.turnYaw;
      r.body.rotation.z = this.bankAngle;
      r.leftLeg.rotation.x = THREE.MathUtils.damp(r.leftLeg.rotation.x, -0.78, 12, dt);
      r.rightLeg.rotation.x = THREE.MathUtils.damp(r.rightLeg.rotation.x, 0.52, 12, dt);
      r.leftShin.rotation.x = THREE.MathUtils.damp(r.leftShin.rotation.x, 1.05, 12, dt);
      r.rightShin.rotation.x = THREE.MathUtils.damp(r.rightShin.rotation.x, 0.65, 12, dt);
      r.leftArm.rotation.x = THREE.MathUtils.damp(r.leftArm.rotation.x, -1.1, 12, dt);
      r.rightArm.rotation.x = THREE.MathUtils.damp(r.rightArm.rotation.x, 0.72, 12, dt);
      r.leftForearm.rotation.x = THREE.MathUtils.damp(r.leftForearm.rotation.x, -0.95, 12, dt);
      r.rightForearm.rotation.x = THREE.MathUtils.damp(r.rightForearm.rotation.x, -0.85, 12, dt);
      return;
    }

    // Energetic forward-leaning sprint cycle!
    const swing = Math.sin(this.stridePhase);
    const bounce = Math.abs(Math.cos(this.stridePhase)) * 0.11;

    r.body.position.y = bounce;
    r.body.rotation.x = THREE.MathUtils.damp(r.body.rotation.x, -0.2, 14, dt);
    r.body.rotation.y = this.turnYaw + swing * 0.08;
    r.body.rotation.z = this.bankAngle;

    r.leftLeg.rotation.x = swing * 0.92;
    r.rightLeg.rotation.x = -swing * 0.92;
    r.leftShin.rotation.x = Math.max(0.08, -Math.sin(this.stridePhase - 0.65) * 1.15);
    r.rightShin.rotation.x = Math.max(0.08, Math.sin(this.stridePhase - 0.65) * 1.15);

    r.leftArm.rotation.x = -swing * 0.98;
    r.rightArm.rotation.x = swing * 0.98;
    r.leftForearm.rotation.x = -0.95 - Math.max(0, -swing) * 0.45;
    r.rightForearm.rotation.x = -0.95 - Math.max(0, swing) * 0.45;
  }

  private isUnderOverhead(): boolean {
    for (const obs of this.obstacles) {
      if (obs.kind !== 'overhead') continue;
      if (Math.abs(obs.x - this.runnerX) < obs.halfW + 0.35 && Math.abs(obs.z) < obs.halfZ + 0.65) {
        return true;
      }
    }
    return false;
  }

  private updateSpawning(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const spawnZ = -108;
    const speedRatio = this.getSpeedRatio();
    const lanes: Lane[] = [-1, 0, 1];

    // Gentle obstacle density ramp across the first 60–90 seconds (ALWAYS leave >= 1 safe lane!)
    let twoLaneChance = 0;
    if (this.runTime >= 20 && this.runTime < 60) {
      twoLaneChance = 0.18 + ((this.runTime - 20) / 40) * 0.27;
    } else if (this.runTime >= 60) {
      twoLaneChance = 0.45 + speedRatio * 0.25;
    }
    const maxObstacles = Math.random() < twoLaneChance ? 2 : 1;

    // Shuffle lanes cleanly
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const chosenLanes = lanes.slice(0, maxObstacles);
    const openLane = lanes[maxObstacles] ?? null;

    for (const lane of chosenLanes) {
      const roll = Math.random();
      let kind: ObstacleKind;
      if (this.runTime < 12) {
        kind = roll < 0.55 ? 'barrier' : 'cones';
      } else if (this.runTime < 30) {
        if (roll < 0.34) {
          kind = 'barrier';
        } else if (roll < 0.62) {
          kind = 'cones';
        } else if (roll < 0.82) {
          kind = 'overhead';
        } else {
          kind = 'car';
        }
      } else if (roll < 0.24) {
        kind = 'barrier';
      } else if (roll < 0.44) {
        kind = 'cones';
      } else if (roll < 0.68) {
        kind = 'car';
      } else if (roll < 0.85) {
        kind = 'overhead';
      } else {
        kind = 'bus';
      }

      // Avoid double buses blocking side-by-side visually
      if (kind === 'bus' && maxObstacles === 2 && this.obstacles.some((o) => o.kind === 'bus' && Math.abs(o.z - spawnZ) < 6)) {
        kind = 'barrier';
      }

      this.spawnObstacle(kind, lane, spawnZ);

      // Reward jumping barriers/cars or sliding under overhead signs with crisp coin arcs/lines
      if (kind === 'barrier' || kind === 'cones') {
        this.spawnCoinArc(lane, spawnZ, 2.35, 5);
      } else if (kind === 'car') {
        this.spawnCoinArc(lane, spawnZ, 2.85, 5);
      } else if (kind === 'overhead') {
        this.spawnCoinLine(lane, spawnZ + 4, 5, 0.58, 2.3);
      }
    }

    // Place a shiny golden ribbon in the guaranteed open safe lane!
    if (openLane !== null && Math.random() < 0.72) {
      this.spawnCoinLine(openLane, spawnZ + 5, 5, 0.9, 2.6);
    }

    // Comfortable, fair spacing scaling smoothly with forward speed
    const baseInterval = Math.max(0.85, 1.75 - speedRatio * 0.85);
    this.spawnTimer = baseInterval + Math.random() * 0.35;
  }

  private spawnObstacle(kind: ObstacleKind, lane: Lane, z: number): void {
    const x = lane * LANE_WIDTH;
    const variant = Math.floor(Math.random() * 5);

    if (kind === 'barrier') {
      const rig: BarrierRig = createBarrierModel(this.barrierTex);
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      this.obstacles.push({
        kind,
        lane,
        x,
        z,
        halfW: 1.05,
        halfZ: 0.34,
        minY: 0,
        maxY: 1.24,
        movingSpeed: 0,
        group: rig.group,
        beacons: rig.beacons,
        phase: Math.random() * Math.PI * 2,
      });
    } else if (kind === 'cones') {
      const group = createConesModel();
      group.position.set(x, 0, z);
      this.scene.add(group);
      this.obstacles.push({
        kind,
        lane,
        x,
        z,
        halfW: 0.85,
        halfZ: 0.38,
        minY: 0,
        maxY: 0.86,
        movingSpeed: 0,
        group,
        phase: 0,
      });
    } else if (kind === 'car') {
      const rig: CarRig = createCarModel(variant);
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      const oncoming =
        this.runTime >= 35 && Math.random() < 0.3 ? 3 + this.getSpeedRatio() * 3.5 : 0;
      this.obstacles.push({
        kind,
        lane,
        x,
        z,
        halfW: 0.96,
        halfZ: 2.1,
        minY: 0,
        maxY: 1.56,
        movingSpeed: oncoming,
        group: rig.group,
        wheels: rig.wheels,
        phase: 0,
      });
    } else if (kind === 'bus') {
      const rig: CarRig = createBusModel(variant);
      rig.group.position.set(x, 0, z);
      this.scene.add(rig.group);
      const oncoming =
        this.runTime >= 35 && Math.random() < 0.35 ? 2.5 + this.getSpeedRatio() * 2.5 : 0;
      this.obstacles.push({
        kind,
        lane,
        x,
        z,
        halfW: 1.08,
        halfZ: 3.45,
        minY: 0,
        maxY: 3.25,
        movingSpeed: oncoming,
        group: rig.group,
        wheels: rig.wheels,
        phase: 0,
      });
    } else {
      const group = createOverheadModel(this.overheadTex);
      group.position.set(x, 0, z);
      this.scene.add(group);
      this.obstacles.push({
        kind,
        lane,
        x,
        z,
        halfW: 1.15,
        halfZ: 0.32,
        minY: 1.24, // Sliding runner top (~0.88m) clears underneath with generous headroom!
        maxY: 2.8,
        movingSpeed: 0,
        group,
        phase: 0,
      });
    }
  }

  private spawnCoinLine(
    lane: Lane,
    startZ: number,
    count: number,
    y: number,
    spacing: number
  ): void {
    const x = lane * LANE_WIDTH;
    for (let i = 0; i < count; i++) {
      this.createCoin(x, y, startZ - i * spacing, i * 0.4);
    }
  }

  private spawnCoinArc(lane: Lane, centerZ: number, peakY: number, count: number): void {
    const x = lane * LANE_WIDTH;
    const spacing = 2.1;
    const half = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const norm = (i - half) / Math.max(1, half);
      const y = peakY - norm * norm * 1.45;
      this.createCoin(x, Math.max(0.85, y), centerZ + (i - half) * spacing, i * 0.45);
    }
  }

  private createCoin(x: number, y: number, z: number, phase: number): void {
    const mesh = createCoinMesh(
      this.coinOuterGeo,
      this.coinInnerGeo,
      this.coinGoldMat,
      this.coinShineMat
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.coins.push({
      x,
      y,
      z,
      phase,
      collected: false,
      collectTimer: 0,
      mesh,
    });
  }

  private updateObstacles(dt: number): void {
    // Forgiving player bounding box centered at (runnerX, runnerY, 0)
    const pHalfW = 0.36;
    const pHalfZ = 0.32;
    const pMinY = this.runnerY;
    const pMaxY = this.runnerY + (this.sliding ? 0.86 : 1.88);

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z += (this.speed + obs.movingSpeed) * dt;
      obs.group.position.z = obs.z;

      if (obs.wheels) {
        const spin = (this.speed + obs.movingSpeed) * dt * 2.2;
        for (const w of obs.wheels) w.rotation.x += spin;
      }
      if (obs.beacons) {
        const on = Math.sin(this.time * 10 + obs.phase) > 0;
        for (const b of obs.beacons) {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 2.2 : 0.25;
        }
      }

      // 3D AABB collision test
      const overlapX = Math.abs(this.runnerX - obs.x) < pHalfW + obs.halfW;
      const overlapZ = Math.abs(obs.z) < pHalfZ + obs.halfZ;
      const overlapY = pMaxY > obs.minY && pMinY < obs.maxY;

      if (overlapX && overlapZ && overlapY) {
        this.handleCrash();
        return;
      }

      if (obs.z > 16) {
        this.scene.remove(obs.group);
        this.obstacles.splice(i, 1);
      }
    }
  }

  private updateCoins(dt: number): void {
    if (this.doubleCoinTimer > 0) {
      this.doubleCoinTimer = Math.max(0, this.doubleCoinTimer - dt);
    }
    const pCenterY = this.runnerY + (this.sliding ? 0.52 : 0.96);

    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.z += this.speed * dt;
      coin.mesh.position.z = coin.z;
      coin.mesh.rotation.y = this.time * 4.2 + coin.phase;

      if (coin.collected) {
        coin.collectTimer += dt * 4.8;
        coin.mesh.position.y = coin.y + coin.collectTimer * 1.4;
        const sc = Math.max(0.01, 1 + coin.collectTimer * 0.45 - coin.collectTimer * coin.collectTimer * 1.3);
        coin.mesh.scale.setScalar(sc);
        if (coin.collectTimer >= 1) {
          this.scene.remove(coin.mesh);
          this.coins.splice(i, 1);
        }
        continue;
      }

      const bob = Math.sin(this.time * 5 + coin.phase) * 0.14;
      coin.mesh.position.y = coin.y + bob;

      // Generous coin pickup magnet radius for joyful mobile play
      const dx = this.runnerX - coin.x;
      const dy = pCenterY - coin.y;
      const dz = coin.z;
      if (dx * dx + dy * dy + dz * dz < 1.55 * 1.55) {
        coin.collected = true;
        const coinGain = this.doubleCoinTimer > 0 ? 2 : 1;
        this.coinCount += coinGain;
        this.coinPoints += 10 * coinGain;
        this.score += 10 * coinGain;
        this.shopData.totalCoins += coinGain;
        this.sound.playCoin();
        this.spawnBurst(coin.x, coin.y, coin.z, coinGain > 1 ? 10 : 7, this.sparkGoldMat, coinGain > 1 ? 5.6 : 4.5);
      }

      if (coin.z > 14) {
        this.scene.remove(coin.mesh);
        this.coins.splice(i, 1);
      }
    }
  }

  private handleCrash(): void {
    this.phase = 'GAME_OVER';
    this.crashed = true;
    this.crashVy = 6.2;
    this.hitStopTimer = 0.08;
    this.shakeMagnitude = 0.55;
    this.sound.playCrash();
    saveShopData(this.shopData);

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
      try {
        window.localStorage.setItem(STORAGE_BEST_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }

    this.spawnBurst(this.runnerX, this.runnerY + 1.0, 0, 14, this.sparkGoldMat, 7.5);
    this.spawnBurst(this.runnerX, this.runnerY + 1.0, 0, 8, this.sparkRedMat, 6.2);
    gameplayStop();
    this.emitHud(true);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    mat: THREE.Material,
    power: number
  ): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const s = 0.65 + Math.random() * 0.7;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * power;
      this.particles.push({
        mesh,
        vx: Math.cos(angle) * spd,
        vy: 1.5 + Math.random() * power * 0.65,
        vz: Math.sin(angle) * spd * 0.7 + 2.2,
        life: 0.36 + Math.random() * 0.25,
        maxLife: 0.6,
        gravity: 11,
        spinX: (Math.random() - 0.5) * 14,
        spinY: (Math.random() - 0.5) * 14,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spinX * dt;
      p.mesh.rotation.y += p.spinY * dt;
      const k = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(k);
    }
  }

  private updateCamera(dt: number): void {
    const aspect = this.width / Math.max(1, this.height);
    const isPortrait = aspect < 0.85;
    const speedRatio = this.getSpeedRatio();

    // Widen FOV & step slightly higher/back on portrait mobile so all 3 lanes stay crystal clear!
    const baseFov = isPortrait ? 69 : 57;
    const targetFov = baseFov + (this.phase === 'PLAYING' ? speedRatio * 9 : 0);
    if (Math.abs(this.camFov - targetFov) > 0.05) {
      this.camFov = THREE.MathUtils.damp(this.camFov, targetFov, 4, dt);
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    const baseHeight = isPortrait ? 5.8 : 4.8;
    const baseBack = isPortrait ? 9.6 : 7.6;

    const targetCamX = this.runnerX * 0.54;
    const targetCamY = baseHeight + this.runnerY * 0.42;
    const targetCamZ = this.phase === 'START' ? baseBack - 0.8 : baseBack;

    this.camX = THREE.MathUtils.damp(this.camX, targetCamX, 8, dt);
    this.camY = THREE.MathUtils.damp(this.camY, targetCamY, 7, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, targetCamZ, 5, dt);

    const shakeX = this.shakeMagnitude > 0 ? (Math.random() - 0.5) * this.shakeMagnitude : 0;
    const shakeY = this.shakeMagnitude > 0 ? (Math.random() - 0.5) * this.shakeMagnitude : 0;

    this.camera.position.set(this.camX + shakeX, this.camY + shakeY, this.camZ);
    this.camera.lookAt(this.runnerX * 0.35, 1.55 + this.runnerY * 0.3, -15);
  }

  private emitHud(force: boolean, webglError = false): void {
    if (!force && this.time - this.lastHudPush < 0.065) return;
    this.lastHudPush = this.time;
    this.onHudUpdate({
      phase: this.phase,
      score: this.score,
      bestScore: this.bestScore,
      coins: this.coinCount,
      totalCoins: this.shopData.totalCoins,
      runBonusMultiplier: this.runBonusMultiplier,
      doubleCoinSecondsLeft: Math.ceil(this.doubleCoinTimer),
      paused: this.paused,
      lastFreeCoinsAdAt: this.shopData.lastFreeCoinsAdAt,
      distance: Math.floor(this.distance),
      speedKmh: Math.round(14 + this.getSpeedRatio() * 28),
      isNewBest: this.isNewBest,
      muted: this.sound.isMuted(),
      hasSwitchedLane: this.hasSwitchedLane,
      hasJumped: this.hasJumped,
      hasSlid: this.hasSlid,
      webglError,
      unlockedSkins: [...this.shopData.unlockedSkins],
      equippedSkin: this.shopData.equippedSkin,
      unlockedTrails: [...this.shopData.unlockedTrails],
      equippedTrail: this.shopData.equippedTrail,
    });
  }
}
