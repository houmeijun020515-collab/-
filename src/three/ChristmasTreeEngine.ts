import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { PhotoItem, TreeState } from '../types/christmas';
import {
  createBaubleSparkleTexture,
  createCandyCaneGeometry,
  createCandyCaneTexture,
  createGiftBoxGeometry,
  createGiftBoxTexture,
  createGingerbreadGeometry,
  createGingerbreadTexture,
  createRadialGlowTexture,
  createStarTopperGroup,
  createStockingGeometry,
  createStockingTexture,
  createWreathGeometry,
  createWreathTexture,
} from './proceduralAssets';
import { createStardustParticleSystem, type ParticleCloudSystem } from './particleShaders';
import { WishOrbManager } from './wishOrbSystem';
import { createWinterScenery, type WinterScenerySystem } from './winterScenery';
import { createSpiralTextRibbon, type SpiralTextRibbonSystem } from './spiralTextRibbon';

interface DualTransformItem {
  convergedPos: THREE.Vector3;
  convergedRot: THREE.Euler;
  convergedScale: number;
  scatteredPos: THREE.Vector3;
  scatteredRot: THREE.Euler;
  scatteredScale: number;
  phase: number;
  spinSpeed: THREE.Vector3;
}

interface PhotoFrameNode {
  item: PhotoItem;
  index: number;
  group: THREE.Group;
  photoMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  frameMat: THREE.MeshPhysicalMaterial;
  texture: THREE.Texture;
  convergedPos: THREE.Vector3;
  convergedQuat: THREE.Quaternion;
  scatteredPos: THREE.Vector3;
  scatteredQuat: THREE.Quaternion;
  phase: number;
}

export interface EngineCallbacks {
  onPhotoFocused?: (index: number | null) => void;
  onWebGLContextError?: (message: string) => void;
}

// Pre-allocated scratch math objects (Zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _eulerA = new THREE.Euler();
const _mat4A = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3(0, 0.8, 0);

function detectSoftwareGl(): boolean {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function generateConePos(hNorm: number, angle: number, radialJitter = 0): THREE.Vector3 {
  const treeHeight = 11.4;
  const baseRadius = 3.35;
  const yOffset = -4.65;
  const y = yOffset + hNorm * treeHeight;
  const tierWave = 1.0 + 0.055 * Math.sin(hNorm * Math.PI * 10.0);
  const r = Math.max(0.14, baseRadius * (1.0 - hNorm * 0.93) * tierWave + radialJitter);
  return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
}

function generateScatteredPos(minR: number, maxR: number): THREE.Vector3 {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const r = minR + Math.pow(Math.random(), 0.72) * (maxR - minR);
  return new THREE.Vector3(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi) * 0.75 + 0.8,
    r * Math.sin(phi) * Math.sin(theta),
  );
}

export class ChristmasTreeEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private rootGroup: THREE.Group;
  private starTopper: THREE.Group;
  private particleSystem: ParticleCloudSystem;
  private groundGlowMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private wishGroup: THREE.Group;
  private wishOrbManager: WishOrbManager;
  private winterScenery: WinterScenerySystem;
  private textRibbon: SpiralTextRibbonSystem;

  // Dynamic lights & emissive materials for 1-second wish energy boost
  private coreLight!: THREE.PointLight;
  private topperLight!: THREE.PointLight;
  private fairyMaterial: THREE.MeshStandardMaterial | null = null;
  private wishBoostTimer = 0;

  // Instanced ornament collections
  private instancedMeshes: Array<{
    mesh: THREE.InstancedMesh;
    items: DualTransformItem[];
    isFairy?: boolean;
  }> = [];

  private photoNodes: PhotoFrameNode[] = [];
  private photoGroup: THREE.Group;
  private textureLoader = new THREE.TextureLoader();

  // Shared disposable assets
  private disposables: Array<{ dispose: () => void }> = [];

  // State & interpolation
  private state: TreeState = 'CONVERGED';
  private focusedPhotoIndex: number | null = null;
  private morphProgress = 0; // 0 = converged, 1 = scattered
  private focusProgress = 0; // 0 = normal, 1 = photo focused
  private clock = new THREE.Clock();
  private elapsedTime = 0;

  // Spherical camera rig with exponential damping
  private targetAzimuth = 0.25;
  private currentAzimuth = 0.25;
  private targetPolar = 1.42;
  private currentPolar = 1.42;
  private targetRadius = 17.5;
  private currentRadius = 17.5;
  private autoSpinAngle = 0;

  // Pointer interaction state
  private isDragging = false;
  private dragDistance = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private raycaster = new THREE.Raycaster();
  private ndcPointer = new THREE.Vector2();

  // Loop management
  private frameId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer setup (r160+ color pipeline & software WebGL guard)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    // 2. Scene, crisp winter twilight sky & far-only horizon fog (keeps foreground snow crystal clear)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#122032');
    this.scene.fog = new THREE.Fog('#122032', 42, 105);

    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    this.updateCameraFromRig();

    // 3. Studio PMREM environment for luxurious metallic gold speculars
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.65;
    pmremGenerator.dispose();
    this.disposables.push(envTex);

    // 4. Three-point cinematic warm/cool lighting rig
    this.setupLighting();

    // 5. Post-processing composer (Restrained UnrealBloomPass on hardware GPUs)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.26, // restrained glow strength
        0.34, // crisp radius
        0.9,  // high threshold so ornaments and star stay razor-sharp
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // 6. Winter Wonderland natural scenery, snowfall, Santa & Reindeer
    this.winterScenery = createWinterScenery(
      this.isSoftwareGl,
      this.renderer.getPixelRatio(),
    );
    this.scene.add(this.winterScenery.group);

    // 6b. Root hierarchy
    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.photoGroup = new THREE.Group();
    this.scene.add(this.photoGroup);

    // 7. Crisp, tight tree-base glow plane on snow clearing (no sprawling haze)
    const glowTex = createRadialGlowTexture(
      'rgba(218, 172, 74, 0.13)',
      'rgba(22, 56, 42, 0.04)',
      'rgba(18, 32, 50, 0)',
    );
    const groundGeo = new THREE.PlaneGeometry(8.2, 8.2);
    const groundMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: THREE.AdditiveBlending,
    });
    this.groundGlowMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundGlowMesh.rotation.x = -Math.PI / 2;
    this.groundGlowMesh.position.y = -4.93;
    this.scene.add(this.groundGlowMesh);
    this.disposables.push(glowTex, groundGeo, groundMat);

    // 8. Hero 5-pointed star topper
    this.starTopper = createStarTopperGroup();
    this.starTopper.position.set(0, 7.25, 0);
    this.rootGroup.add(this.starTopper);

    // 9. Instanced ornament & element collections
    this.buildOrnamentInstances();

    // 10. Custom GLSL stardust particle cloud (balanced density for crisp silhouette)
    this.particleSystem = createStardustParticleSystem(2200);
    this.particleSystem.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.rootGroup.add(this.particleSystem.points);

    // 10a. Delicate spiraling pale-pink calligraphic "Merry Christmas" silk ribbon
    this.textRibbon = createSpiralTextRibbon(this.renderer.capabilities.getMaxAnisotropy());
    this.rootGroup.add(this.textRibbon.mesh);
    this.disposables.push(this.textRibbon);

    // 10b. Make-a-Wish particle orb & glowburst system
    this.wishGroup = new THREE.Group();
    this.scene.add(this.wishGroup);
    this.wishOrbManager = new WishOrbManager(
      this.wishGroup,
      this.renderer.getPixelRatio(),
      () => {
        this.wishBoostTimer = 1.15;
      },
    );

    // 11. Pre-warm shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 12. Bind DOM interaction events
    this.bindEvents();
    this.tick();
  }

  private setupLighting(): void {
    // Cool spruce/midnight hemisphere fill vs warm floor bounce
    const hemi = new THREE.HemisphereLight('#7AA692', '#2E1E0F', 0.58);
    this.scene.add(hemi);

    // Warm golden key directional light
    const keyLight = new THREE.DirectionalLight('#FFE4A8', 1.85);
    keyLight.position.set(9, 14, 10);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 10;
      keyLight.shadow.camera.bottom = -8;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Cool emerald-teal rim light for crisp edge separation
    const rimLight = new THREE.DirectionalLight('#4CA887', 0.95);
    rimLight.position.set(-10, 6, -11);
    this.scene.add(rimLight);

    // Warm crimson-amber accent fill from lower opposite side
    const accentLight = new THREE.PointLight('#E6485E', 6.5, 22, 1.8);
    accentLight.position.set(-5.5, -1.5, 6.5);
    this.scene.add(accentLight);

    // Central golden tree-heart glow light
    this.coreLight = new THREE.PointLight('#FFD57A', 8.0, 18, 1.6);
    this.coreLight.position.set(0, 1.5, 0);
    this.scene.add(this.coreLight);

    // Apex star halo point light
    this.topperLight = new THREE.PointLight('#FFE8A3', 5.5, 12, 1.7);
    this.topperLight.position.set(0, 7.2, 0.5);
    this.scene.add(this.topperLight);
  }

  private buildOrnamentInstances(): void {
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const dummy = new THREE.Object3D();

    // Helper to create DualTransformItem with golden-angle spiral cone layout
    const createSpiralItems = (
      count: number,
      hMin: number,
      hMax: number,
      radialOffsetMin: number,
      radialOffsetMax: number,
      scaleMin: number,
      scaleMax: number,
      angleSeedOffset: number,
    ): DualTransformItem[] => {
      const list: DualTransformItem[] = [];
      for (let i = 0; i < count; i++) {
        const frac = i / Math.max(1, count - 1);
        // Surface-area-weighted cone distribution so the bottom skirt is as dense as the apex
        const areaWeighted = 1 - Math.pow(1 - frac, 0.54);
        const hNorm = hMin + areaWeighted * (hMax - hMin);
        const angle = i * 2.3999632 + angleSeedOffset;
        const radialOffset =
          radialOffsetMin + Math.random() * (radialOffsetMax - radialOffsetMin);

        const convergedPos = generateConePos(hNorm, angle, radialOffset);
        const convergedRot = new THREE.Euler(
          (Math.random() - 0.5) * 0.35,
          -angle + Math.PI / 2,
          (Math.random() - 0.5) * 0.35,
        );

        const scatteredPos = generateScatteredPos(5.2, 17.5);
        const scatteredRot = new THREE.Euler(
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2,
        );

        const taperScale = 1.14 - hNorm * 0.24;
        const baseScale = (scaleMin + Math.random() * (scaleMax - scaleMin)) * taperScale;
        list.push({
          convergedPos,
          convergedRot,
          convergedScale: baseScale,
          scatteredPos,
          scatteredRot,
          scatteredScale: baseScale * (0.95 + Math.random() * 0.3),
          phase: Math.random() * Math.PI * 2,
          spinSpeed: new THREE.Vector3(
            (Math.random() - 0.5) * 0.45,
            (Math.random() - 0.5) * 0.55,
            (Math.random() - 0.5) * 0.35,
          ),
        });
      }
      return list;
    };

    const registerInstanced = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      items: DualTransformItem[],
      paletteHexes: string[],
      isFairy = false,
    ) => {
      const mesh = new THREE.InstancedMesh(geometry, material, items.length);
      mesh.frustumCulled = false;
      mesh.castShadow = !this.isSoftwareGl && !isFairy;
      mesh.receiveShadow = !this.isSoftwareGl && !isFairy;

      const c = new THREE.Color();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        dummy.position.copy(item.convergedPos);
        dummy.rotation.copy(item.convergedRot);
        dummy.scale.setScalar(item.convergedScale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        if (paletteHexes.length > 0) {
          c.set(paletteHexes[i % paletteHexes.length]);
          mesh.setColorAt(i, c);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      this.rootGroup.add(mesh);
      this.disposables.push(geometry, material);
      this.instancedMeshes.push({ mesh, items, isFairy });
    };

    // 1. Glossy Reflective & Sparkle Emerald Green Bauble Spheres (320, densely gathered base-to-apex)
    const sphereGeoGreen = new THREE.SphereGeometry(0.29, 24, 18);
    const greenSparkleTex = createBaubleSparkleTexture();
    this.disposables.push(greenSparkleTex);
    const matGreen = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      metalness: 0.46,
      roughness: 0.85,
      roughnessMap: greenSparkleTex,
      bumpMap: greenSparkleTex,
      bumpScale: 0.008,
      clearcoat: 0.96,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.45,
      iridescence: 0.22,
      iridescenceIOR: 1.32,
    });
    const greenItems = createSpiralItems(320, 0.01, 0.94, -0.34, 0.08, 0.78, 1.32, 0.4);
    registerInstanced(sphereGeoGreen, matGreen, greenItems, ['#1F6B48', '#2A8259', '#195439', '#329666']);

    // 2. Brushed Metallic Gold Bauble Spheres (210)
    const sphereGeoGold = new THREE.SphereGeometry(0.24, 24, 18);
    const matGold = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      metalness: 0.96,
      roughness: 0.14,
      clearcoat: 0.5,
      clearcoatRoughness: 0.15,
      anisotropy: 0.8,
    });
    const goldItems = createSpiralItems(210, 0.02, 0.96, -0.14, 0.16, 0.68, 1.24, 1.7);
    registerInstanced(sphereGeoGold, matGold, goldItems, ['#E6C25A', '#D4AF37', '#F5DA84', '#C9A136']);

    // 3. Glossy Velvet Crimson Red Bauble Spheres (170)
    const sphereGeoRed = new THREE.SphereGeometry(0.25, 22, 18);
    const matRed = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      metalness: 0.24,
      roughness: 0.2,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
    });
    const redItems = createSpiralItems(170, 0.03, 0.92, -0.12, 0.16, 0.72, 1.22, 3.1);
    registerInstanced(sphereGeoRed, matRed, redItems, ['#B81D33', '#9E1428', '#C9243B', '#871020']);

    // 4. Festive Ribbon-Wrapped Gift Cubes (120)
    const cubeGeo = createGiftBoxGeometry();
    const giftTex = createGiftBoxTexture(maxAnisotropy);
    this.disposables.push(giftTex);
    const matCube = new THREE.MeshPhysicalMaterial({
      map: giftTex,
      color: '#ffffff',
      roughness: 0.38,
      metalness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const cubeItems = createSpiralItems(120, 0.01, 0.84, -0.22, 0.16, 0.65, 1.14, 4.4);
    registerInstanced(cubeGeo, matCube, cubeItems, ['#214F3A', '#A8182C', '#D6B146', '#183C2C']);

    // 5. Striped Candy Canes (84)
    const caneGeo = createCandyCaneGeometry();
    const caneTex = createCandyCaneTexture(maxAnisotropy);
    this.disposables.push(caneTex);
    const matCane = new THREE.MeshPhysicalMaterial({
      map: caneTex,
      roughness: 0.2,
      metalness: 0.08,
      clearcoat: 0.88,
      clearcoatRoughness: 0.08,
    });
    const caneItems = createSpiralItems(84, 0.06, 0.88, -0.04, 0.18, 0.88, 1.22, 5.2);
    // Keep candy canes upright/tilted naturally on tree boughs
    for (const item of caneItems) {
      item.convergedRot.x = (Math.random() - 0.5) * 0.25;
      item.convergedRot.z = (Math.random() - 0.5) * 0.35;
    }
    registerInstanced(caneGeo, matCane, caneItems, []);

    // 6. Delicate Warm Golden Fairy Light Bulbs (160)
    const fairyGeo = new THREE.SphereGeometry(0.058, 10, 10);
    const matFairy = new THREE.MeshStandardMaterial({
      color: '#FFF4C8',
      emissive: new THREE.Color('#FFD269'),
      emissiveIntensity: 1.25,
      roughness: 0.15,
      metalness: 0.0,
    });
    this.fairyMaterial = matFairy;
    const fairyItems: DualTransformItem[] = [];
    for (let i = 0; i < 160; i++) {
      const frac = i / 159;
      const hNorm = (1 - Math.pow(1 - frac, 0.62)) * 0.96;
      const spiralAngle = hNorm * Math.PI * 16.0; // Double-helix garland
      const convergedPos = generateConePos(hNorm, spiralAngle, 0.14);
      const scatteredPos = generateScatteredPos(4.5, 18.0);
      fairyItems.push({
        convergedPos,
        convergedRot: new THREE.Euler(),
        convergedScale: 0.85 + Math.random() * 0.55,
        scatteredPos,
        scatteredRot: new THREE.Euler(),
        scatteredScale: 0.9 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
        spinSpeed: new THREE.Vector3(),
      });
    }
    registerInstanced(fairyGeo, matFairy, fairyItems, [], true);

    // 7. Gingerbread Men Cookies (34, prominently perched on outer boughs)
    const gingerbreadGeo = createGingerbreadGeometry();
    const gingerbreadTex = createGingerbreadTexture(maxAnisotropy);
    this.disposables.push(gingerbreadTex);
    const matGingerbread = new THREE.MeshStandardMaterial({
      map: gingerbreadTex,
      roughness: 0.58,
      metalness: 0.06,
    });
    const gingerbreadItems = createSpiralItems(34, 0.06, 0.84, 0.24, 0.42, 1.08, 1.35, 0.9);
    for (const item of gingerbreadItems) {
      item.convergedRot.x = (Math.random() - 0.5) * 0.14;
      item.convergedRot.z = (Math.random() - 0.5) * 0.16;
    }
    registerInstanced(gingerbreadGeo, matGingerbread, gingerbreadItems, []);

    // 8. Crimson-Knit Christmas Stockings (34, clearly visible on outer boughs)
    const stockingGeo = createStockingGeometry();
    const stockingTex = createStockingTexture(maxAnisotropy);
    this.disposables.push(stockingTex);
    const matStocking = new THREE.MeshPhysicalMaterial({
      map: stockingTex,
      roughness: 0.58,
      metalness: 0.06,
      clearcoat: 0.2,
      clearcoatRoughness: 0.4,
    });
    const stockingItems = createSpiralItems(34, 0.05, 0.82, 0.22, 0.4, 0.94, 1.18, 2.55);
    for (const item of stockingItems) {
      item.convergedRot.x = (Math.random() - 0.5) * 0.12;
      item.convergedRot.z = (Math.random() - 0.5) * 0.2;
    }
    registerInstanced(stockingGeo, matStocking, stockingItems, []);

    // 9. Evergreen Christmas Wreaths (28, larger & proudly mounted on outer silhouette)
    const wreathGeo = createWreathGeometry();
    const wreathTex = createWreathTexture(maxAnisotropy);
    this.disposables.push(wreathTex);
    const matWreath = new THREE.MeshPhysicalMaterial({
      map: wreathTex,
      roughness: 0.42,
      metalness: 0.16,
      clearcoat: 0.42,
      clearcoatRoughness: 0.2,
    });
    const wreathItems = createSpiralItems(28, 0.08, 0.8, 0.26, 0.44, 1.24, 1.52, 4.1);
    for (const item of wreathItems) {
      item.convergedRot.x = (Math.random() - 0.5) * 0.14;
      item.convergedRot.z = (Math.random() - 0.5) * 0.14;
    }
    registerInstanced(wreathGeo, matWreath, wreathItems, []);
  }

  public setPhotos(photos: PhotoItem[]): void {
    // Clear previous photo nodes cleanly
    for (const node of this.photoNodes) {
      this.photoGroup.remove(node.group);
      node.texture.dispose();
      node.photoMesh.geometry.dispose();
      node.photoMesh.material.dispose();
      node.frameMat.dispose();
    }
    this.photoNodes = [];

    if (photos.length === 0) return;

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    photos.forEach((item, index) => {
      const aspect = Math.min(1.5, Math.max(0.65, item.aspectRatio || 0.8));
      const cardH = 1.38;
      const cardW = cardH * aspect;

      const group = new THREE.Group();
      group.userData.photoIndex = index;

      // Brushed champagne gold bezel frame
      const frameMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#E3BE5A'),
        metalness: 0.92,
        roughness: 0.2,
        clearcoat: 0.5,
      });
      const frameGeo = new THREE.BoxGeometry(cardW + 0.14, cardH + 0.2, 0.055);
      const frameMesh = new THREE.Mesh(frameGeo, frameMat);
      frameMesh.userData.photoIndex = index;
      group.add(frameMesh);

      // Archival ivory inner mat
      const matGeo = new THREE.BoxGeometry(cardW + 0.06, cardH + 0.12, 0.062);
      const matMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#F7EFE0'),
        roughness: 0.85,
        metalness: 0.02,
      });
      const matMesh = new THREE.Mesh(matGeo, matMaterial);
      matMesh.userData.photoIndex = index;
      group.add(matMesh);

      // Photo plane
      const texture = this.textureLoader.load(item.url);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = maxAnisotropy;

      const photoGeo = new THREE.PlaneGeometry(cardW, cardH);
      const photoMat = new THREE.MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.14,
        roughness: 0.65,
        metalness: 0.02,
      });
      const photoMesh = new THREE.Mesh(photoGeo, photoMat);
      photoMesh.position.z = 0.034;
      photoMesh.userData.photoIndex = index;
      group.add(photoMesh);

      // Backside photo copy so rotating around in scattered state shows photo on both sides
      const backPhotoMesh = new THREE.Mesh(photoGeo, photoMat);
      backPhotoMesh.position.z = -0.034;
      backPhotoMesh.rotation.y = Math.PI;
      backPhotoMesh.userData.photoIndex = index;
      group.add(backPhotoMesh);

      // Top golden hanging loop
      const ringGeo = new THREE.TorusGeometry(0.06, 0.014, 10, 24);
      const ringMesh = new THREE.Mesh(ringGeo, frameMat);
      ringMesh.position.set(0, cardH / 2 + 0.12, 0);
      group.add(ringMesh);

      // Converged position: distributed along a graceful spiral hugging the tree canopy
      const frac = (index + 0.5) / photos.length;
      const hNorm = 0.1 + (1 - Math.pow(1 - frac, 0.58)) * 0.72;
      const angle = index * 2.3999632 + 0.8;
      const convergedPos = generateConePos(hNorm, angle, 0.36);

      const dummy = new THREE.Object3D();
      dummy.position.copy(convergedPos);
      // Face outward from tree axis + slight upward cone tilt
      dummy.lookAt(convergedPos.x * 2, convergedPos.y + 0.28, convergedPos.z * 2);
      const convergedQuat = dummy.quaternion.clone();

      // Scattered position: evenly distributed in spherical shell around center
      const scatAngle = (index / photos.length) * Math.PI * 2 + 0.4;
      const scatY = ((index % 3) - 1) * 2.6 + (Math.random() - 0.5) * 1.4;
      const scatR = 6.2 + (index % 4) * 1.65;
      const scatteredPos = new THREE.Vector3(
        Math.cos(scatAngle) * scatR,
        scatY + 0.8,
        Math.sin(scatAngle) * scatR,
      );
      dummy.position.copy(scatteredPos);
      dummy.lookAt(0, 0.8, 0);
      dummy.rotateY(Math.PI);
      const scatteredQuat = dummy.quaternion.clone();

      group.position.copy(convergedPos);
      group.quaternion.copy(convergedQuat);
      this.photoGroup.add(group);

      this.photoNodes.push({
        item,
        index,
        group,
        photoMesh,
        frameMat,
        texture,
        convergedPos,
        convergedQuat,
        scatteredPos,
        scatteredQuat,
        phase: index * 1.17,
      });
    });

    if (this.focusedPhotoIndex !== null && this.focusedPhotoIndex >= this.photoNodes.length) {
      this.focusedPhotoIndex = this.photoNodes.length > 0 ? 0 : null;
    }
  }

  public setState(nextState: TreeState, photoIndex?: number): void {
    if (nextState === 'PHOTO_FOCUS') {
      if (this.photoNodes.length === 0) {
        this.state = 'SCATTERED';
        this.focusedPhotoIndex = null;
        this.callbacks.onPhotoFocused?.(null);
        return;
      }
      if (typeof photoIndex === 'number' && photoIndex >= 0 && photoIndex < this.photoNodes.length) {
        this.focusedPhotoIndex = photoIndex;
      } else if (this.focusedPhotoIndex === null) {
        this.focusedPhotoIndex = this.findClosestPhotoIndexToNdc(0, 0);
      }
      this.state = 'PHOTO_FOCUS';
      this.callbacks.onPhotoFocused?.(this.focusedPhotoIndex);
    } else {
      this.state = nextState;
      this.focusedPhotoIndex = null;
      this.callbacks.onPhotoFocused?.(null);
    }
  }

  public cycleFocusedPhoto(direction: 1 | -1): number | null {
    if (this.photoNodes.length === 0) return null;
    const current = this.focusedPhotoIndex ?? 0;
    const next = (current + direction + this.photoNodes.length) % this.photoNodes.length;
    this.setState('PHOTO_FOCUS', next);
    return next;
  }

  public focusClosestPhotoToViewportPoint(nx: number, ny: number): number | null {
    if (this.photoNodes.length === 0) return null;
    // Convert [0..1] viewport coords to NDC [-1..1]
    const ndcX = nx * 2 - 1;
    const ndcY = -(ny * 2 - 1);
    const closest = this.findClosestPhotoIndexToNdc(ndcX, ndcY);
    this.setState('PHOTO_FOCUS', closest);
    return closest;
  }

  private findClosestPhotoIndexToNdc(ndcX: number, ndcY: number): number {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.photoNodes.length; i++) {
      _vec3A.copy(this.photoNodes[i].group.position).project(this.camera);
      // Ignore photos behind the camera if possible
      const behindPenalty = _vec3A.z > 1 ? 10 : 0;
      const dx = _vec3A.x - ndcX;
      const dy = _vec3A.y - ndcY;
      const dist = dx * dx + dy * dy + behindPenalty;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  /**
   * Called by MediaPipe hand movement to smoothly rotate the 3D scene camera orbit.
   */
  public applyHandRotation(deltaX: number, deltaY: number): void {
    this.targetAzimuth -= deltaX * 3.8;
    this.targetPolar = THREE.MathUtils.clamp(
      this.targetPolar - deltaY * 2.2,
      0.55,
      1.76,
    );
  }

  public resetCamera(): void {
    this.targetAzimuth = 0.25;
    this.targetPolar = 1.42;
    this.targetRadius = 17.5;
  }

  public sendWish(): void {
    this.starTopper.getWorldPosition(_vec3A);
    this.wishOrbManager.spawnWish(this.camera.position, _vec3A);
  }

  private updateCameraFromRig(): void {
    const sinP = Math.sin(this.currentPolar);
    this.camera.position.set(
      this.currentRadius * sinP * Math.sin(this.currentAzimuth),
      _camTarget.y + this.currentRadius * Math.cos(this.currentPolar),
      this.currentRadius * sinP * Math.cos(this.currentAzimuth),
    );
    this.camera.lookAt(_camTarget);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.elapsedTime += delta;

    // 1. Target morph & focus values
    const targetMorph = this.state === 'CONVERGED' ? 0 : 1;
    const targetFocus = this.state === 'PHOTO_FOCUS' ? 1 : 0;

    this.morphProgress = THREE.MathUtils.damp(this.morphProgress, targetMorph, 3.6, delta);
    this.focusProgress = THREE.MathUtils.damp(this.focusProgress, targetFocus, 4.5, delta);

    // 2. Smooth camera damping (tree spins via autoSpinAngle so right-side cabin stays framed)
    if (!this.isDragging && this.state === 'SCATTERED') {
      this.targetAzimuth += delta * 0.025;
    }

    this.currentAzimuth = THREE.MathUtils.damp(this.currentAzimuth, this.targetAzimuth, 5.2, delta);
    this.currentPolar = THREE.MathUtils.damp(this.currentPolar, this.targetPolar, 5.2, delta);
    this.currentRadius = THREE.MathUtils.damp(this.currentRadius, this.targetRadius, 5.2, delta);
    this.updateCameraFromRig();

    // 3. Smooth transition curve for instanced objects
    const m = this.morphProgress;
    const smoothM = m * m * (3 - 2 * m);
    const swirlPeak = Math.sin(m * Math.PI) * 1.45;

    // Gentle tree/nebula spin
    this.autoSpinAngle += delta * THREE.MathUtils.lerp(0.11, 0.04, smoothM);
    this.rootGroup.rotation.y = this.autoSpinAngle;
    this.photoGroup.rotation.y = this.autoSpinAngle * (1 - this.focusProgress);

    // 4. Update Star Topper & 1-second wish energy absorption boost
    if (this.wishBoostTimer > 0) {
      this.wishBoostTimer = Math.max(0, this.wishBoostTimer - delta);
    }
    const boostRaw = this.wishBoostTimer / 1.15;
    // Smooth 1-second bell/decay envelope so brightness surges and settles organically
    const wishBoost = boostRaw > 0 ? Math.sin(Math.min(1, (1 - boostRaw) * 4.5) * (Math.PI * 0.5)) * boostRaw : 0;

    const topperY = THREE.MathUtils.lerp(7.25, 10.6, smoothM);
    this.starTopper.position.y = topperY + Math.sin(this.elapsedTime * 1.5) * 0.06;
    this.starTopper.rotation.y = 0;
    this.starTopper.scale.setScalar(
      THREE.MathUtils.lerp(1.0, 0.85, this.focusProgress) * (1.0 + wishBoost * 0.16),
    );

    // Update lights, fairy bulbs, and bloom during 1-second tree energy boost
    this.coreLight.intensity = 8.0 + wishBoost * 24;
    this.topperLight.intensity = 5.5 + wishBoost * 22;
    this.topperLight.position.y = this.starTopper.position.y + 0.15;
    if (this.fairyMaterial) {
      this.fairyMaterial.emissiveIntensity = 1.25 + wishBoost * 2.4;
    }
    if (this.bloomPass) {
      this.bloomPass.strength = 0.26 + wishBoost * 0.34;
    }

    // Update Make-a-Wish flying orbs & glowbursts
    this.starTopper.getWorldPosition(_vec3A);
    this.wishOrbManager.update(delta, this.elapsedTime, _vec3A);

    // Update winter snowfall, ground gifts lockstep spin, Santa, Reindeer & 3D skaters
    this.winterScenery.update(
      delta,
      this.elapsedTime,
      wishBoost,
      this.autoSpinAngle,
      smoothM,
      this.focusProgress,
    );

    // Update spiral text ribbon visibility across converged / scattered / focus states
    this.textRibbon.update(smoothM, this.focusProgress, wishBoost);

    // 5. Update Ground glow
    this.groundGlowMesh.material.opacity =
      (1 - smoothM * 0.65) * (1 - this.focusProgress * 0.5) * (0.42 + wishBoost * 0.45);

    // 6. Update GLSL Stardust Particle Shader Uniforms
    const uniforms = this.particleSystem.material.uniforms;
    uniforms.uTime.value = this.elapsedTime;
    uniforms.uMorph.value = this.morphProgress;
    uniforms.uFocusDim.value = THREE.MathUtils.lerp(1.0, 0.42, this.focusProgress);
    uniforms.uWishBoost.value = wishBoost;

    // 7. Update InstancedMesh ornament transforms (Zero GC)
    for (let g = 0; g < this.instancedMeshes.length; g++) {
      const group = this.instancedMeshes[g];
      const items = group.items;
      const mesh = group.mesh;
      const isFairy = group.isFairy;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];

        // Position blend + helical transition swirl
        _vec3A.lerpVectors(item.convergedPos, item.scatteredPos, smoothM);
        if (swirlPeak > 0.001) {
          const ang = swirlPeak * (1.0 + item.phase * 0.15);
          const cosA = Math.cos(ang);
          const sinA = Math.sin(ang);
          const nx = _vec3A.x * cosA - _vec3A.z * sinA;
          const nz = _vec3A.x * sinA + _vec3A.z * cosA;
          _vec3A.x = nx;
          _vec3A.z = nz;
        }

        // Ambient float when scattered
        if (smoothM > 0.01) {
          const floatAmp = smoothM * 0.28;
          _vec3A.x += Math.sin(this.elapsedTime * 0.8 + item.phase) * floatAmp;
          _vec3A.y += Math.cos(this.elapsedTime * 0.65 + item.phase * 1.3) * floatAmp;
        }

        // Rotation blend
        _quatA.setFromEuler(item.convergedRot);
        _eulerA.set(
          item.scatteredRot.x + this.elapsedTime * item.spinSpeed.x * smoothM,
          item.scatteredRot.y + this.elapsedTime * item.spinSpeed.y * smoothM,
          item.scatteredRot.z + this.elapsedTime * item.spinSpeed.z * smoothM,
        );
        _quatB.setFromEuler(_eulerA);
        _quatA.slerp(_quatB, smoothM);

        // Scale blend (fairy lights twinkle; background scales gently down during photo focus)
        let s = THREE.MathUtils.lerp(item.convergedScale, item.scatteredScale, smoothM);
        if (isFairy) {
          s *= 0.68 + 0.45 * Math.sin(this.elapsedTime * 3.2 + item.phase * 2.0);
        }
        s *= THREE.MathUtils.lerp(1.0, 0.78, this.focusProgress);
        _scaleVec.setScalar(s);

        _mat4A.compose(_vec3A, _quatA, _scaleVec);
        mesh.setMatrixAt(i, _mat4A);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // 8. Update Photo Cloud frames
    this.camera.getWorldDirection(_forward);
    // Target world position right in front of the camera for focused photo
    _vec3B.copy(this.camera.position).addScaledVector(_forward, 5.2);
    // Convert world focus pos into photoGroup local space
    this.photoGroup.worldToLocal(_vec3B);

    // Camera-facing quaternion in photoGroup local space
    _quatB.copy(this.camera.quaternion);
    this.photoGroup.getWorldQuaternion(_quatA);
    _quatA.invert().multiply(_quatB);

    for (let i = 0; i < this.photoNodes.length; i++) {
      const node = this.photoNodes[i];
      const isFocused = this.state === 'PHOTO_FOCUS' && this.focusedPhotoIndex === i;

      // Base position between converged & scattered
      _vec3C.lerpVectors(node.convergedPos, node.scatteredPos, smoothM);
      if (smoothM > 0.01 && !isFocused) {
        _vec3C.y += Math.sin(this.elapsedTime * 0.9 + node.phase) * 0.25 * smoothM;
      }

      // Base orientation
      _quatB.copy(node.convergedQuat).slerp(node.scatteredQuat, smoothM);

      if (isFocused) {
        // Glide focused photo smoothly to center stage in front of camera
        node.group.position.x = THREE.MathUtils.damp(node.group.position.x, _vec3B.x, 6.2, delta);
        node.group.position.y = THREE.MathUtils.damp(node.group.position.y, _vec3B.y, 6.2, delta);
        node.group.position.z = THREE.MathUtils.damp(node.group.position.z, _vec3B.z, 6.2, delta);
        node.group.quaternion.slerp(_quatA, 1 - Math.exp(-7.0 * delta));
        const targetS = 2.05;
        const currS = THREE.MathUtils.damp(node.group.scale.x, targetS, 6.2, delta);
        node.group.scale.setScalar(currS);
        node.photoMesh.material.emissiveIntensity = THREE.MathUtils.damp(
          node.photoMesh.material.emissiveIntensity,
          0.26,
          5.0,
          delta,
        );
      } else {
        // Push non-focused photos slightly back during focus mode
        if (this.focusProgress > 0.01) {
          _vec3C.multiplyScalar(1.0 + this.focusProgress * 0.22);
        }
        node.group.position.x = THREE.MathUtils.damp(node.group.position.x, _vec3C.x, 4.8, delta);
        node.group.position.y = THREE.MathUtils.damp(node.group.position.y, _vec3C.y, 4.8, delta);
        node.group.position.z = THREE.MathUtils.damp(node.group.position.z, _vec3C.z, 4.8, delta);
        node.group.quaternion.slerp(_quatB, 1 - Math.exp(-4.8 * delta));
        const targetS = THREE.MathUtils.lerp(0.86, 1.05, smoothM) * THREE.MathUtils.lerp(1.0, 0.72, this.focusProgress);
        const currS = THREE.MathUtils.damp(node.group.scale.x, targetS, 4.8, delta);
        node.group.scale.setScalar(currS);
        node.photoMesh.material.emissiveIntensity = THREE.MathUtils.damp(
          node.photoMesh.material.emissiveIntensity,
          0.14,
          5.0,
          delta,
        );
      }
    }

    // 9. Render frame (composer on GPU, direct renderer + afterDraw pacing on Software WebGL)
    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      this.afterDraw(this.tick);
    } else {
      this.composer.render();
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.onResize);
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragDistance = 0;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.dragDistance += Math.hypot(dx, dy);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.targetAzimuth -= dx * 0.0065;
    this.targetPolar = THREE.MathUtils.clamp(this.targetPolar - dy * 0.0055, 0.48, 1.76);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;

    // Click (minimal drag) -> raycast against photo cloud
    if (this.dragDistance < 6) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.ndcPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.ndcPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.ndcPointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.photoGroup.children, true);

      if (hits.length > 0) {
        const idx = hits[0].object.userData.photoIndex;
        if (typeof idx === 'number') {
          if (this.state === 'PHOTO_FOCUS' && this.focusedPhotoIndex === idx) {
            this.setState('SCATTERED');
          } else {
            this.setState('PHOTO_FOCUS', idx);
          }
          return;
        }
      }

      if (this.state === 'PHOTO_FOCUS') {
        this.setState('SCATTERED');
      }
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.targetRadius = THREE.MathUtils.clamp(
      this.targetRadius + e.deltaY * 0.012,
      8.5,
      28.0,
    );
  };

  private onResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width, height);
    }
    this.particleSystem.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
    this.wishOrbManager.setPixelRatio(this.renderer.getPixelRatio());
    this.winterScenery.setPixelRatio(this.renderer.getPixelRatio());
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.callbacks.onWebGLContextError?.('WebGL 渲染上下文已暂停，正在等待恢复…');
  };

  private handleContextRestored = (): void => {
    this.callbacks.onWebGLContextError?.('');
    this.tick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.onResize);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.winterScenery.dispose();
    this.wishOrbManager.dispose();
    this.particleSystem.dispose();
    for (const node of this.photoNodes) {
      node.texture.dispose();
      node.photoMesh.geometry.dispose();
      node.photoMesh.material.dispose();
      node.frameMat.dispose();
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.composer?.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
