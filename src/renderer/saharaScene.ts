import * as THREE from 'three';
import type { SceneId } from '../sim/types';

export interface SceneVisualState {
  scene: SceneId;
  ducking: boolean;
  speedFactor: number; // 0 to 1
  wakefulness: number; // 0 to 100
  thermalStress: number; // 0 to 100
  sandstormIntensity: number; // 0 to 1
  thornProgress: number | null; // 0 (far) to 1 (at camera)
  searchlightSweep: boolean;
  searchlightX?: number;
  playerX?: number;
  playerZ?: number;
  crouching?: boolean;
}

interface ProtagonistRig {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  clothTail: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  skinMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  dustShoulderMat: THREE.MeshStandardMaterial;
  headwrapMat: THREE.MeshStandardMaterial;
}

/**
 * Three.js 3D Sahara, Hub & Mediterranean Viewport ("GTA 6 Fidelity" WebGL Parity).
 * Implements:
 *  - Procedural Sky Atmosphere dome with Rayleigh gradient & Mie scattering sun/moon halo
 *  - PCF soft shadows + Hemisphere GI bounce light
 *  - Articulated Over-the-Shoulder protagonist rig with dynamic Sweat (roughness),
 *    Sahara Dust (upward-facing Z-mask proxy), Sea Wetness, and cloth wind sway
 *  - Sculpted Gaea-inspired Sahara dunes with procedural wind-rippled sand bump/albedo & tire ruts
 *  - PCG-style roadside debris, boulders, scrub acacia, and distant mesa/dune ridges
 *  - Animated multi-octave Gerstner/FFT-inspired Mediterranean ocean shader with SSS crest tint
 */
export class SaharaRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private checkpointSpot: THREE.SpotLight;
  private searchlightBeam: THREE.Mesh;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private groundMesh: THREE.Mesh;
  private groundGeo: THREE.PlaneGeometry;
  private oceanMesh: THREE.Mesh;
  private oceanMat: THREE.ShaderMaterial;
  private dinghyGroup: THREE.Group;
  private truckGroup: THREE.Group;
  private protagonist: ProtagonistRig;
  private scatterGroup: THREE.Group;
  private dustPoints: THREE.Points;
  private starPoints: THREE.Points;
  private thornBranch: THREE.Group;
  private checkpointGroup: THREE.Group;
  private time = 0;
  private currentScene: SceneId = 'title';
  private baseCamPos = new THREE.Vector3(0, 2.35, 1.35);
  private baseBgColor = new THREE.Color(0x1a120d);
  private baseFogDensity = 0.022;
  private prevPlayerX = 0;
  private prevPlayerZ = 1.8;
  private stridePhase = 0;

  private readonly sandstormColorNight = new THREE.Color(0x7c5730);
  private readonly sandstormColorDay = new THREE.Color(0xc78f4e);
  private readonly baseTunicColor = new THREE.Color(0x4a5562);
  private readonly dustyOchreColor = new THREE.Color(0xb88b5a);
  private readonly wetDarkColor = new THREE.Color(0x1f2832);
  private readonly baseHeadwrapColor = new THREE.Color(0x9b7e5c);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a120d);
    this.scene.fog = new THREE.FogExp2(0x1a120d, 0.022);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 260);
    this.camera.position.copy(this.baseCamPos);

    // Sky-to-sand Hemisphere GI bounce approximation (Lumen-style warm desert fill)
    this.hemiLight = new THREE.HemisphereLight(0xffd4a6, 0x6e4a2e, 0.75);
    this.scene.add(this.hemiLight);

    // Key sun/moon directional light with soft shadow frustum
    this.dirLight = new THREE.DirectionalLight(0xffcf96, 1.65);
    this.dirLight.position.set(22, 32, -24);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 90;
    this.dirLight.shadow.camera.left = -22;
    this.dirLight.shadow.camera.right = 22;
    this.dirLight.shadow.camera.top = 22;
    this.dirLight.shadow.camera.bottom = -22;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    // Procedural Atmospheric Sky Dome (Rayleigh gradient + Mie forward-scattering halo)
    const skyBuilt = this.buildSkyDome();
    this.skyMesh = skyBuilt.mesh;
    this.skyMat = skyBuilt.mat;
    this.scene.add(this.skyMesh);

    // Checkpoint / Coast Guard volumetric searchlight
    this.checkpointSpot = new THREE.SpotLight(0xfff1cc, 0, 75, Math.PI / 7, 0.45, 1.1);
    this.checkpointSpot.position.set(5.4, 5.4, -12.5);
    this.checkpointSpot.target.position.set(0, 0.2, -3.5);
    this.checkpointSpot.castShadow = true;
    this.scene.add(this.checkpointSpot);
    this.scene.add(this.checkpointSpot.target);

    const beamGeo = new THREE.ConeGeometry(2.9, 17, 24, 1, true);
    beamGeo.translate(0, -8.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8b0,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.searchlightBeam = new THREE.Mesh(beamGeo, beamMat);
    this.searchlightBeam.position.copy(this.checkpointSpot.position);
    this.searchlightBeam.visible = false;
    this.scene.add(this.searchlightBeam);

    // Sculpted Gaea-inspired Sahara dunes + carved tire ruts + procedural sand-ripple PBR map
    const sandTex = this.createSandRippleTextures();
    this.groundGeo = new THREE.PlaneGeometry(210, 250, 76, 84);
    this.groundGeo.rotateX(-Math.PI / 2);
    const pos = this.groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const macroDune =
        Math.sin(x * 0.065) * Math.cos(z * 0.048) * 1.45 +
        Math.sin(x * 0.16 + z * 0.11) * 0.36 +
        Math.cos(x * 0.34 - z * 0.22) * 0.09;
      // Carve dual tire ruts along central corridor track
      const rutLeft = Math.exp(-Math.pow((x + 1.05) / 0.55, 2)) * 0.16;
      const rutRight = Math.exp(-Math.pow((x - 1.05) / 0.55, 2)) * 0.16;
      const trackFlatten = Math.min(1, Math.pow(Math.abs(x) / 6.2, 1.3));
      // Distant horizon dune ridges for dramatic silhouette
      const ridgeBoost = Math.max(0, (Math.abs(x) - 24) * 0.09);
      pos.setY(i, macroDune * trackFlatten + ridgeBoost - (rutLeft + rutRight));
    }
    this.groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x9c744c,
      map: sandTex.albedo,
      bumpMap: sandTex.bump,
      bumpScale: 0.24,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(this.groundGeo, groundMat);
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Animated FFT-inspired Mediterranean Ocean Shader (Chapter 3)
    const oceanBuilt = this.buildMediterraneanOcean();
    this.oceanMesh = oceanBuilt.mesh;
    this.oceanMat = oceanBuilt.mat;
    this.oceanMesh.visible = false;
    this.scene.add(this.oceanMesh);

    this.dinghyGroup = this.buildDinghyBow();
    this.dinghyGroup.visible = false;
    this.scene.add(this.dinghyGroup);

    // PCG-style roadside boulders, acacia scrub, fuel drums & desert debris
    this.scatterGroup = this.buildRoadsideScatter();
    this.scene.add(this.scatterGroup);

    // Upgraded Toyota Tundra cargo bed + companions
    this.truckGroup = this.buildTundraBed();
    this.scene.add(this.truckGroup);

    // Articulated Protagonist Character Rig (MetaHuman-inspired proportions + dynamic weathering)
    this.protagonist = this.buildProtagonistRig();
    this.protagonist.root.visible = false;
    this.scene.add(this.protagonist.root);

    // Starfield & swirling dust
    this.starPoints = this.buildStarfield();
    this.scene.add(this.starPoints);

    this.dustPoints = this.buildDustParticles();
    this.scene.add(this.dustPoints);

    this.thornBranch = this.buildThornBranch();
    this.thornBranch.visible = false;
    this.scene.add(this.thornBranch);

    this.checkpointGroup = this.buildCheckpointProps();
    this.checkpointGroup.visible = false;
    this.scene.add(this.checkpointGroup);

    window.addEventListener('resize', this.handleResize);
  }

  private createSandRippleTextures(): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
    const size = 256;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const cctx = colCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d')!;

    const cImg = cctx.createImageData(size, size);
    const bImg = bctx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        // Wind-carved sand ripples + fine grit grain
        const ripple =
          Math.sin(v * 14 + Math.sin(u * 3) * 1.6) * 0.5 +
          Math.sin(v * 28 - u * 4) * 0.25;
        const grit = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const h = Math.max(0, Math.min(1, 0.5 + ripple * 0.34 + grit * 0.14));

        // Warm ochre-sand variation
        cImg.data[idx] = Math.round(176 + h * 46);
        cImg.data[idx + 1] = Math.round(142 + h * 40);
        cImg.data[idx + 2] = Math.round(104 + h * 34);
        cImg.data[idx + 3] = 255;

        const bv = Math.round(h * 255);
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }
    cctx.putImageData(cImg, 0, 0);
    bctx.putImageData(bImg, 0, 0);

    const albedo = new THREE.CanvasTexture(colCanvas);
    albedo.wrapS = THREE.RepeatWrapping;
    albedo.wrapT = THREE.RepeatWrapping;
    albedo.repeat.set(22, 26);

    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(22, 26);

    return { albedo, bump };
  }

  private buildSkyDome(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x1a120d) },
        uHorizonColor: { value: new THREE.Color(0x8a512a) },
        uSunColor: { value: new THREE.Color(0xffbe76) },
        uSunDir: { value: new THREE.Vector3(0.32, 0.22, -0.92).normalize() },
        uMieStrength: { value: 0.7 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uMieStrength;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uZenithColor, pow(h, 0.55));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float mieHalo = pow(sunDot, 10.0) * 0.42 * uMieStrength;
          float sunDisc = smoothstep(0.996, 0.9994, sunDot) * 1.45 * uMieStrength;
          sky += uSunColor * (mieHalo + sunDisc);
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(210, 28, 18), mat);
    return { mesh, mat };
  }

  private buildMediterraneanOcean(): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
    const geo = new THREE.PlaneGeometry(240, 240, 88, 88);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x040d18) },
        uSSSColor: { value: new THREE.Color(0x164a5e) },
        uMoonDir: { value: new THREE.Vector3(0.25, 0.42, -0.87).normalize() },
      },
      vertexShader: `
        uniform float uTime;
        varying float vCrest;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 p = position;
          float w1 = sin(p.x * 0.19 + uTime * 1.65) * 0.48;
          float w2 = cos(p.z * 0.26 - uTime * 1.32) * 0.38;
          float w3 = sin((p.x + p.z) * 0.42 + uTime * 2.4) * 0.18;
          p.y += w1 + w2 + w3;
          vCrest = clamp((w1 + w2 + w3 + 0.6) * 0.55, 0.0, 1.0);
          float dx = cos(p.x * 0.19 + uTime * 1.65) * 0.09 + cos((p.x + p.z) * 0.42 + uTime * 2.4) * 0.07;
          float dz = -sin(p.z * 0.26 - uTime * 1.32) * 0.10 + cos((p.x + p.z) * 0.42 + uTime * 2.4) * 0.07;
          vNormalW = normalize(vec3(-dx, 1.0, -dz));
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uDeepColor;
        uniform vec3 uSSSColor;
        uniform vec3 uMoonDir;
        varying float vCrest;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uMoonDir);
          vec3 H = normalize(L + V);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
          float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.85;
          vec3 col = mix(uDeepColor, uSSSColor, vCrest * 0.65 + fresnel * 0.35);
          col += vec3(0.62, 0.78, 0.94) * spec;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.05;
    return { mesh, mat };
  }

  private buildDinghyBow(): THREE.Group {
    const group = new THREE.Group();
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.28, metalness: 0.08 });
    const leftTube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.2, 12), rubberMat);
    leftTube.rotation.x = Math.PI / 2;
    leftTube.position.set(-1.05, 0.75, -0.8);
    group.add(leftTube);

    const rightTube = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.2, 12), rubberMat);
    rightTube.rotation.x = Math.PI / 2;
    rightTube.position.set(1.05, 0.75, -0.8);
    group.add(rightTube);

    const bowTube = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.28, 10, 20, Math.PI), rubberMat);
    bowTube.rotation.x = Math.PI / 2;
    bowTube.rotation.z = Math.PI;
    bowTube.position.set(0, 0.75, -2.85);
    group.add(bowTube);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.12, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.22 })
    );
    floor.position.set(0, 0.42, -0.9);
    group.add(floor);
    return group;
  }

  private buildProtagonistRig(): ProtagonistRig {
    const root = new THREE.Group();

    // West African melanin-accurate skin PBR material (roughness dynamically driven by sweat)
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a24,
      roughness: 0.54,
      metalness: 0.04,
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: this.baseTunicColor.clone(),
      roughness: 0.88,
      metalness: 0.02,
    });
    // Upward-facing shoulder mantle simulating World-Aligned Z-Mask Sahara Dust accumulation
    const dustShoulderMat = new THREE.MeshStandardMaterial({
      color: this.baseTunicColor.clone().lerp(this.dustyOchreColor, 0.35),
      roughness: 0.94,
    });
    const headwrapMat = new THREE.MeshStandardMaterial({
      color: this.baseHeadwrapColor.clone(),
      roughness: 0.9,
    });
    const trouserMat = new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.92 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.88 });
    const slingMat = new THREE.MeshStandardMaterial({ color: 0x7c6345, roughness: 0.92 });

    const torso = new THREE.Group();
    torso.position.y = 0.94;
    root.add(torso);

    // Main chest & lower tunic
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.36, 8, 14), tunicMat);
    chest.position.y = 0.26;
    chest.scale.set(1.18, 1.0, 0.78);
    chest.castShadow = true;
    torso.add(chest);

    // World-aligned Z-mask dusty shoulder cape/yoke
    const shoulderDust = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.14, 14), dustShoulderMat);
    shoulderDust.position.y = 0.44;
    shoulderDust.scale.set(1.16, 1.0, 0.76);
    shoulderDust.castShadow = true;
    torso.add(shoulderDust);

    // Cross-body strap & weathered satchel
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 6, 18), slingMat);
    strap.rotation.y = Math.PI / 2;
    strap.rotation.x = 0.58;
    strap.position.set(0, 0.25, 0);
    torso.add(strap);

    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.18), slingMat);
    satchel.position.set(-0.24, 0.05, 0.08);
    satchel.castShadow = true;
    torso.add(satchel);

    // Head + Saharan headwrap + Chaos-Cloth-inspired flowing scarf tail
    const head = new THREE.Group();
    head.position.y = 0.62;
    torso.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 10), skinMat);
    neck.position.y = -0.05;
    head.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), skinMat);
    skull.scale.set(0.92, 1.08, 0.96);
    skull.position.y = 0.06;
    skull.castShadow = true;
    head.add(skull);

    const wrapCrown = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.048, 8, 18), headwrapMat);
    wrapCrown.rotation.x = Math.PI / 2;
    wrapCrown.position.y = 0.12;
    wrapCrown.castShadow = true;
    head.add(wrapCrown);

    const wrapTop = new THREE.Mesh(new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), headwrapMat);
    wrapTop.position.y = 0.09;
    head.add(wrapTop);

    const clothTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.025), headwrapMat);
    clothTail.position.set(0.06, -0.08, 0.13);
    clothTail.rotation.x = 0.24;
    clothTail.castShadow = true;
    head.add(clothTail);

    // Articulated arms (with bare forearms showing dynamic sweat sheen)
    const makeArm = (side: number): THREE.Group => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.27, 0.44, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 6, 10), tunicMat);
      upper.position.y = -0.15;
      upper.castShadow = true;
      arm.add(upper);
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.22, 6, 10), skinMat);
      forearm.position.y = -0.41;
      forearm.castShadow = true;
      arm.add(forearm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    torso.add(leftArm, rightArm);

    // Articulated legs + dust-caked boots
    const makeLeg = (side: number): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(side * 0.11, 0.94, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 6, 10), trouserMat);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      leg.add(thigh);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 6, 10), trouserMat);
      shin.position.y = -0.6;
      shin.castShadow = true;
      leg.add(shin);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), bootMat);
      boot.position.set(0, -0.86, -0.04);
      boot.castShadow = true;
      leg.add(boot);
      return leg;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    root.add(leftLeg, rightLeg);

    return {
      root,
      torso,
      head,
      clothTail,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      skinMat,
      tunicMat,
      dustShoulderMat,
      headwrapMat,
    };
  }

  private buildRoadsideScatter(): THREE.Group {
    const group = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6e553e, roughness: 0.95 });
    const scrubMat = new THREE.MeshStandardMaterial({ color: 0x454328, roughness: 0.94 });
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x5c3626, roughness: 0.72, metalness: 0.35 });

    // Deterministic PCG-like placement along both sides of the Sahara track
    for (let i = 0; i < 42; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hash1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      const hash2 = Math.abs(Math.sin(i * 78.233 + 1.7) * 24634.6345) % 1;
      const x = side * (6.8 + hash1 * 28.0);
      const z = -95 + i * 3.2 + (hash2 - 0.5) * 4.0;

      if (i % 3 === 0) {
        // Eroded desert boulder
        const r = 0.45 + hash2 * 1.15;
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
        rock.scale.set(1.3, 0.65, 1.1);
        rock.position.set(x, r * 0.25, z);
        rock.rotation.set(hash1 * 2, hash2 * 3, 0);
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      } else if (i % 3 === 1) {
        // Gnarled Saharan acacia scrub
        const bush = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.95, 6), rockMat);
        trunk.position.y = 0.45;
        bush.add(trunk);
        const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68 + hash1 * 0.55, 1), scrubMat);
        canopy.scale.set(1.5, 0.55, 1.3);
        canopy.position.y = 1.05;
        canopy.castShadow = true;
        bush.add(canopy);
        bush.position.set(x, 0, z);
        group.add(bush);
      } else if (i % 6 === 2) {
        // Discarded rusted fuel drum roadside debris
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 12), drumMat);
        drum.position.set(side * (5.2 + hash1 * 4.5), 0.32, z);
        drum.rotation.z = hash2 > 0.5 ? Math.PI / 2 : 0.15;
        drum.castShadow = true;
        group.add(drum);
      }
    }
    return group;
  }

  private buildTundraBed(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.48, metalness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x121b24, roughness: 0.12, metalness: 0.85 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x856d4f, roughness: 0.95 });
    const sackMatDark = new THREE.MeshStandardMaterial({ color: 0x5c4b37, roughness: 0.95 });
    const kegMat = new THREE.MeshStandardMaterial({ color: 0xc98f2a, roughness: 0.45 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa68b5b, roughness: 0.9 });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0x8a1c12,
      emissive: 0x5c0e08,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    });

    // Truck cab + angled rear windshield + roll bar
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.38, 1.85), bodyMat);
    cab.position.set(0, 1.48, -2.6);
    cab.castShadow = true;
    group.add(cab);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.08), glassMat);
    rearGlass.position.set(0, 1.78, -1.66);
    group.add(rearGlass);

    // Bed floor + raised side walls
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.25, 3.25), bodyMat);
    bedFloor.position.set(0, 0.92, -0.1);
    bedFloor.receiveShadow = true;
    group.add(bedFloor);

    for (const sx of [-1.05, 1.05]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 3.25), bodyMat);
      wall.position.set(sx, 1.28, -0.1);
      wall.castShadow = true;
      group.add(wall);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.08), taillightMat);
      lamp.position.set(sx * 0.95, 1.24, 1.54);
      group.add(lamp);
    }

    // Heaped heavy cargo sacks (garri, goods)
    const sackPositions: [number, number, number, number][] = [
      [-0.55, 1.35, -0.9, 0.45],
      [0.52, 1.38, -0.85, 0.48],
      [0.0, 1.42, -0.15, 0.52],
      [-0.6, 1.32, 0.55, 0.44],
      [0.58, 1.35, 0.6, 0.44],
    ];
    sackPositions.forEach(([x, y, z, r], idx) => {
      const sack = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        idx % 2 === 0 ? sackMat : sackMatDark
      );
      sack.scale.set(1.25, 0.72, 1.4);
      sack.position.set(x, y, z);
      sack.castShadow = true;
      sack.receiveShadow = true;
      group.add(sack);
    });

    // Yellow 5L / 20L water & petrol kegs strapped to side
    const keg1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), kegMat);
    keg1.position.set(-0.98, 1.55, -0.6);
    keg1.castShadow = true;
    group.add(keg1);

    const keg2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), kegMat);
    keg2.position.set(0.98, 1.55, -0.35);
    keg2.castShadow = true;
    group.add(keg2);

    // Spare tyre rim (player's precarious seat)
    const tyre = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.14, 12, 24),
      new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 })
    );
    tyre.rotation.x = Math.PI / 2;
    tyre.position.set(0, 1.66, 1.15);
    group.add(tyre);

    // Binding cargo ropes stretching across foreground
    for (const rz of [-0.35, 0.35]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.25, 6), ropeMat);
      rope.rotation.z = Math.PI / 2;
      rope.position.set(0, 1.78, rz);
      group.add(rope);
    }

    // Articulated companion silhouettes with desert headwraps hunched on sacks ahead
    const clothMatA = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.92 });
    const clothMatB = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.92 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0x8f7455, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x4f3220, roughness: 0.65 });
    const companionOffsets: [number, number, number][] = [
      [-0.58, 1.88, -0.55],
      [0.56, 1.85, -0.45],
    ];
    companionOffsets.forEach(([x, y, z], idx) => {
      const torso = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.19, 0.34, 6, 10),
        idx === 0 ? clothMatA : clothMatB
      );
      torso.position.set(x, y, z);
      torso.rotation.x = 0.22;
      torso.castShadow = true;
      group.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 12), skinMat);
      head.position.set(x, y + 0.35, z - 0.06);
      group.add(head);
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.045, 8, 14), wrapMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(x, y + 0.41, z - 0.06);
      group.add(wrap);
    });

    return group;
  }

  private buildStarfield(): THREE.Points {
    const count = 800;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46;
      const r = 135;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xefe7d8, size: 0.45, transparent: true, opacity: 0.85 });
    return new THREE.Points(geo, mat);
  }

  private buildDustParticles(): THREE.Points {
    const count = 820;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 42;
      positions[i * 3 + 1] = Math.random() * 6.5 + 0.15;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 65 - 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xc9a374, size: 0.18, transparent: true, opacity: 0.42 });
    return new THREE.Points(geo, mat);
  }

  private buildThornBranch(): THREE.Group {
    const group = new THREE.Group();
    const branchMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1d, roughness: 0.95 });
    const mainLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.11, 5.2, 7), branchMat);
    mainLimb.rotation.z = Math.PI / 2 - 0.12;
    group.add(mainLimb);

    for (let i = -2; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.48, 5), branchMat);
      spike.position.set(i * 0.7, -0.18, 0.1);
      spike.rotation.x = Math.PI;
      group.add(spike);
    }
    group.position.set(0.6, 2.55, -24);
    return group;
  }

  private buildCheckpointProps(): THREE.Group {
    const group = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x595248, roughness: 0.92 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x9b3728, roughness: 0.65 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x5c4a35, roughness: 0.95 });
    const sandbagMat = new THREE.MeshStandardMaterial({ color: 0x7d6b52, roughness: 0.96 });
    const duneMat = new THREE.MeshStandardMaterial({ color: 0x5d4c3b, roughness: 0.96 });

    // Barrier pole + red/white weighted drop-bar
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 0.32), concreteMat);
    post.position.set(-3.2, 0.78, -9);
    post.castShadow = true;
    group.add(post);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.14), stripeMat);
    bar.position.set(0, 1.25, -9);
    bar.castShadow = true;
    group.add(bar);

    // Concrete guardhouse + roof floodlight housing
    const shack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.0, 2.8), concreteMat);
    shack.position.set(5.4, 1.5, -12.5);
    shack.castShadow = true;
    shack.receiveShadow = true;
    group.add(shack);

    // Sandbag defensive wall
    for (let s = 0; s < 4; s++) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.32, 0.38), sandbagMat);
      bag.position.set(2.4 + s * 0.62, 0.25, -8.5);
      bag.castShadow = true;
      group.add(bag);
    }

    // Soldier silhouettes at barrier
    const soldierMat = new THREE.MeshStandardMaterial({ color: 0x2f3530, roughness: 0.88 });
    for (const sx of [-1.4, 1.8]) {
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.05, 6, 10), soldierMat);
      body.position.set(sx, 0.92, -7.2);
      body.castShadow = true;
      group.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), soldierMat);
      head.position.set(sx, 1.72, -7.2);
      group.add(head);
    }

    // Officer standing at negotiation zone (0, -4.5) with warm kerosene lantern
    const officerBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 1.08, 6, 10), soldierMat);
    officerBody.position.set(0, 0.92, -5.1);
    officerBody.castShadow = true;
    group.add(officerBody);
    const officerHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), soldierMat);
    officerHead.position.set(0, 1.74, -5.1);
    group.add(officerHead);
    const officerLamp = new THREE.PointLight(0xffb45c, 3.2, 9.0);
    officerLamp.position.set(0.35, 1.4, -4.7);
    group.add(officerLamp);

    // Back-of-line cover zone (-5.2, -2.4): stacked cargo crates & garri sacks in shadow
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.2), crateMat);
    crate1.position.set(-5.6, 0.52, -2.7);
    crate1.castShadow = true;
    group.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 1.0), crateMat);
    crate2.position.set(-4.5, 0.39, -2.0);
    crate2.castShadow = true;
    group.add(crate2);
    const coverRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: 0xc88b4b, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    coverRing.rotation.x = -Math.PI / 2;
    coverRing.position.set(-5.2, 0.08, -2.4);
    group.add(coverRing);

    // Perimeter dune bypass flank (7.0, -10.2)
    const duneMound = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), duneMat);
    duneMound.scale.set(1.5, 0.55, 1.3);
    duneMound.position.set(8.8, 0.45, -8.8);
    duneMound.castShadow = true;
    group.add(duneMound);
    const bypassRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: 0x6d856b, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    bypassRing.rotation.x = -Math.PI / 2;
    bypassRing.position.set(7.0, 0.08, -10.2);
    group.add(bypassRing);

    return group;
  }

  private setSkyColors(zenith: number, horizon: number, sun: number, mie: number, sunDir: [number, number, number]): void {
    this.skyMat.uniforms.uZenithColor.value.setHex(zenith);
    this.skyMat.uniforms.uHorizonColor.value.setHex(horizon);
    this.skyMat.uniforms.uSunColor.value.setHex(sun);
    this.skyMat.uniforms.uMieStrength.value = mie;
    this.skyMat.uniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
  }

  private applyAtmosphere(sceneId: SceneId): void {
    this.currentScene = sceneId;
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;

    const isOcean = sceneId === 'mediterranean_launch';
    this.oceanMesh.visible = isOcean;
    this.dinghyGroup.visible = isOcean;
    this.groundMesh.visible = !isOcean;
    this.scatterGroup.visible = !isOcean && sceneId !== 'tripoli_disguise';

    if (sceneId === 'title' || sceneId === 'agadez_prep') {
      // Golden-hour Agadez dusk with rich Mie horizon scattering
      this.baseBgColor.setHex(0x301d13);
      this.baseFogDensity = 0.018;
      this.hemiLight.color.setHex(0xffc996);
      this.hemiLight.groundColor.setHex(0x5c3c24);
      this.hemiLight.intensity = 0.85;
      this.dirLight.color.setHex(0xff9b54);
      this.dirLight.intensity = 1.95;
      this.dirLight.position.set(20, 14, -30);
      groundMat.color.setHex(0x9a6d43);
      this.setSkyColors(0x1b1d2e, 0xc76e38, 0xffd088, 1.0, [0.35, 0.16, -0.92]);
      this.starPoints.visible = true;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'convoy_night' || sceneId === 'quicksand') {
      // Crisp starlit Sahara night, headlamps switched off
      this.baseBgColor.setHex(0x090c14);
      this.baseFogDensity = 0.025;
      this.hemiLight.color.setHex(0x5a7294);
      this.hemiLight.groundColor.setHex(0x28211b);
      this.hemiLight.intensity = 0.55;
      this.dirLight.color.setHex(0xa8c2e6);
      this.dirLight.intensity = 0.72;
      this.dirLight.position.set(-16, 26, -22);
      groundMat.color.setHex(0x524538);
      this.setSkyColors(0x050810, 0x162030, 0xc5daf5, 0.45, [-0.28, 0.36, -0.88]);
      this.starPoints.visible = true;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'breakdown_midday' || sceneId === 'al_gatrun_park') {
      // Blinding 47-50°C Sahara midday with intense Mie heat haze
      this.baseBgColor.setHex(sceneId === 'al_gatrun_park' ? 0xdcb989 : 0xe3cba5);
      this.baseFogDensity = 0.015;
      this.hemiLight.color.setHex(0xfff5e0);
      this.hemiLight.groundColor.setHex(0xb88f5c);
      this.hemiLight.intensity = 1.35;
      this.dirLight.color.setHex(0xfff7e6);
      this.dirLight.intensity = 2.65;
      this.dirLight.position.set(12, 42, -16);
      groundMat.color.setHex(0xd6b88c);
      this.setSkyColors(0x4b77a8, 0xecd5ad, 0xfff8e6, 1.15, [0.18, 0.68, -0.7]);
      this.starPoints.visible = false;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'konza_trek' || sceneId === 'bags_no_triage') {
      this.baseBgColor.setHex(0x070a10);
      this.baseFogDensity = 0.03;
      this.hemiLight.color.setHex(0x4b5c78);
      this.hemiLight.groundColor.setHex(0x211c17);
      this.hemiLight.intensity = 0.48;
      this.dirLight.color.setHex(0x8ea8cf);
      this.dirLight.intensity = 0.58;
      groundMat.color.setHex(0x453b31);
      this.setSkyColors(0x04070e, 0x131b29, 0xb8d0ee, 0.35, [0.2, 0.32, -0.92]);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = sceneId === 'konza_trek' ? 14 : 5;
      this.searchlightBeam.visible = sceneId === 'konza_trek';
    } else if (sceneId === 'sabha_lodge' || sceneId === 'debrief_ch2' || sceneId === 'braq_farm' || sceneId === 'debrief_ch3') {
      this.baseBgColor.setHex(sceneId === 'braq_farm' ? 0x453020 : 0x1e1713);
      this.baseFogDensity = 0.022;
      this.hemiLight.color.setHex(0xd6a678);
      this.hemiLight.groundColor.setHex(0x4f3a28);
      this.hemiLight.intensity = sceneId === 'braq_farm' ? 0.95 : 0.65;
      this.dirLight.color.setHex(0xf2a86b);
      this.dirLight.intensity = sceneId === 'braq_farm' ? 1.75 : 1.1;
      groundMat.color.setHex(0x7c5f43);
      this.setSkyColors(0x221b20, 0x996038, 0xffc785, 0.8, [0.4, 0.24, -0.88]);
      this.starPoints.visible = sceneId !== 'braq_farm';
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'tripoli_disguise') {
      this.baseBgColor.setHex(0x0c0f15);
      this.baseFogDensity = 0.036;
      this.hemiLight.color.setHex(0x6c7788);
      this.hemiLight.groundColor.setHex(0x212022);
      this.hemiLight.intensity = 0.45;
      this.dirLight.color.setHex(0xffc987);
      this.dirLight.intensity = 0.6;
      groundMat.color.setHex(0x2c2e33);
      this.setSkyColors(0x090c12, 0x262220, 0xffbe73, 0.3, [0.3, 0.2, -0.9]);
      this.starPoints.visible = false;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 9;
      this.searchlightBeam.visible = false;
    } else if (isOcean) {
      this.baseBgColor.setHex(0x040b15);
      this.baseFogDensity = 0.026;
      this.hemiLight.color.setHex(0x45658a);
      this.hemiLight.groundColor.setHex(0x091a26);
      this.hemiLight.intensity = 0.62;
      this.dirLight.color.setHex(0x9ac0e8);
      this.dirLight.intensity = 0.85;
      this.setSkyColors(0x030710, 0x0f2238, 0xc7e0ff, 0.55, [0.25, 0.35, -0.9]);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 16;
      this.searchlightBeam.visible = true;
    } else {
      // Séguédine checkpoint & debrief
      this.baseBgColor.setHex(0x0a0c10);
      this.baseFogDensity = 0.026;
      this.hemiLight.color.setHex(0x566170);
      this.hemiLight.groundColor.setHex(0x29241e);
      this.hemiLight.intensity = 0.45;
      this.dirLight.color.setHex(0x8fa3bd);
      this.dirLight.intensity = 0.5;
      groundMat.color.setHex(0x4d4339);
      this.setSkyColors(0x05070c, 0x181c24, 0xbfd4ed, 0.35, [-0.25, 0.35, -0.9]);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = true;
      this.checkpointSpot.intensity = 18;
      this.searchlightBeam.visible = true;
    }

    this.scene.background = this.baseBgColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseBgColor.getHex(), this.baseFogDensity);
  }

  private updateProtagonistVisuals(dt: number, visual: SceneVisualState, storm: number): void {
    const showOTS =
      visual.scene === 'checkpoint_seguedine' ||
      visual.scene === 'konza_trek' ||
      visual.scene === 'bags_no_triage' ||
      visual.scene === 'sabha_lodge' ||
      visual.scene === 'braq_farm';

    this.protagonist.root.visible = showOTS;
    if (!showOTS) return;

    // 1. Dynamic Weathering PBR (mirrors UE5 MPC_CharacterWeathering)
    const heatNorm = Math.max(0, Math.min(1, (visual.thermalStress - 10) / 85));
    const isOcean = visual.scene === 'mediterranean_launch';
    const dustMask = Math.max(0, Math.min(1, (isOcean ? 0.05 : 0.32) + storm * 0.68));
    const seaWetness = isOcean ? 0.78 : 0.0;

    // Sweat lowers skin roughness (0.56 -> 0.16)
    this.protagonist.skinMat.roughness = THREE.MathUtils.lerp(0.56, 0.16, heatNorm);

    // World-aligned Z-mask Sahara Dust on shoulders & tunic vs Sea Wetness darkening
    this.protagonist.tunicMat.color
      .copy(this.baseTunicColor)
      .lerp(this.dustyOchreColor, dustMask * 0.38)
      .lerp(this.wetDarkColor, seaWetness * 0.55);
    this.protagonist.tunicMat.roughness = THREE.MathUtils.lerp(0.9, 0.18, seaWetness);

    this.protagonist.dustShoulderMat.color
      .copy(this.baseTunicColor)
      .lerp(this.dustyOchreColor, Math.min(1, 0.35 + dustMask * 0.65));

    this.protagonist.headwrapMat.color
      .copy(this.baseHeadwrapColor)
      .lerp(this.dustyOchreColor, dustMask * 0.45);

    // 2. Grounded Procedural Locomotion (Motion Matching proxy)
    const px = visual.playerX ?? 0;
    const pz = visual.playerZ ?? 1.8;
    const dx = px - this.prevPlayerX;
    const dz = pz - this.prevPlayerZ;
    const moveSpeed = Math.hypot(dx, dz) / Math.max(0.001, dt);
    this.prevPlayerX = px;
    this.prevPlayerZ = pz;

    this.protagonist.root.position.set(px, 0, pz);
    if (moveSpeed > 0.15) {
      this.stridePhase += dt * Math.min(11, 5.5 + moveSpeed * 1.4);
      const targetYaw = Math.atan2(-dx, -dz);
      this.protagonist.root.rotation.y += (targetYaw - this.protagonist.root.rotation.y) * Math.min(1, dt * 8);
    } else {
      this.stridePhase += dt * 1.8;
    }

    const crouch = Boolean(visual.crouching || visual.ducking);
    const swing = moveSpeed > 0.15 ? Math.sin(this.stridePhase) * 0.52 : 0;
    const breath = Math.sin(this.time * 2.4) * 0.02;

    this.protagonist.torso.position.y = (crouch ? 0.68 : 0.94) + breath;
    this.protagonist.torso.rotation.x = crouch ? 0.36 : 0.08 + (moveSpeed > 0.15 ? 0.08 : 0);
    this.protagonist.leftLeg.rotation.x = swing;
    this.protagonist.rightLeg.rotation.x = -swing;
    this.protagonist.leftArm.rotation.x = -swing * 0.7;
    this.protagonist.rightArm.rotation.x = swing * 0.7;

    // 3. Chaos-Cloth-inspired headwrap tail wind flutter
    const windAlpha = Math.max(storm, visual.speedFactor * 0.85, 0.12);
    this.protagonist.clothTail.rotation.x = 0.22 + windAlpha * 0.55 + Math.sin(this.time * (5 + windAlpha * 10)) * 0.16 * windAlpha;
    this.protagonist.clothTail.rotation.z = Math.cos(this.time * (4 + windAlpha * 8)) * 0.14 * windAlpha;
  }

  public render(dt: number, visual: SceneVisualState): void {
    this.time += dt;

    if (visual.scene !== this.currentScene) {
      this.applyAtmosphere(visual.scene);
    }

    const storm = Math.max(0, Math.min(1, visual.sandstormIntensity ?? 0));

    // Dynamic Sahara Sandstorm atmosphere: choking ochre fog density & Mie sky shift
    const stormTargetColor =
      visual.scene === 'breakdown_midday' ? this.sandstormColorDay : this.sandstormColorNight;
    const blendedColor = this.baseBgColor.clone().lerp(stormTargetColor, storm * 0.88);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(blendedColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(blendedColor);
      this.scene.fog.density = this.baseFogDensity + storm * 0.115;
    }

    // Update FFT-style ocean shader time & buoyant dinghy pitch/roll
    if (this.oceanMesh.visible) {
      this.oceanMat.uniforms.uTime.value = this.time;
      this.dinghyGroup.position.y = Math.sin(this.time * 1.85) * 0.22;
      this.dinghyGroup.rotation.x = Math.sin(this.time * 1.85) * 0.08;
      this.dinghyGroup.rotation.z = Math.cos(this.time * 1.35) * 0.1;
    }

    // Animate swirling dust particles
    const dustPos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
    const dustMat = this.dustPoints.material as THREE.PointsMaterial;
    dustMat.opacity = 0.42 + storm * 0.48;
    dustMat.size = 0.18 + storm * 0.24;
    dustMat.color.setHex(storm > 0.25 ? 0xd9a15b : 0xc9a374);

    const streamSpeed = 2.5 + visual.speedFactor * 36 + storm * 26;
    const lateralWind = storm * 19;
    for (let i = 0; i < dustPos.count; i++) {
      let x = dustPos.getX(i) + lateralWind * dt;
      let y = dustPos.getY(i) + Math.sin(this.time * 4.5 + i) * storm * 1.4 * dt;
      let z = dustPos.getZ(i) + streamSpeed * dt;
      if (z > 14) z = -46;
      if (x > 21) x = -21;
      if (y < 0.15 || y > 6.5) y = Math.random() * 5.2 + 0.2;
      dustPos.setXYZ(i, x, y, z);
    }
    dustPos.needsUpdate = true;

    // Ground & roadside scatter forward motion illusion during 160 km/h convoy
    if (visual.speedFactor > 0.05) {
      this.groundMesh.position.z = (this.groundMesh.position.z + visual.speedFactor * 28 * dt) % 16;
      this.scatterGroup.position.z = (this.scatterGroup.position.z + visual.speedFactor * 28 * dt) % 32;
    } else {
      this.groundMesh.position.z = 0;
      this.scatterGroup.position.z = 0;
    }

    // Truck rattle & suspension jolts at 140-180 km/h
    if (this.truckGroup.visible) {
      const shake = visual.speedFactor * 0.055 + storm * 0.03;
      this.truckGroup.position.y = Math.sin(this.time * 24) * shake;
      this.truckGroup.rotation.z = Math.sin(this.time * 9.5) * shake * 0.55;
    }

    // Update articulated protagonist rig & dynamic Sweat/Dust/Wetness PBR
    this.updateProtagonistVisuals(dt, visual, storm);

    // Camera framing: Over-the-Shoulder (GTA 6 / TLOU) in spatial checkpoint vs. First-Person vehicle/sea
    const drowsySway = Math.max(0, (50 - visual.wakefulness) / 50) * 0.14;
    const heatSway = (visual.thermalStress / 100) * 0.06;
    const stormSway = storm * 0.16;

    if (visual.scene === 'checkpoint_seguedine') {
      const targetX = (visual.playerX ?? 0) + 0.62; // Over-the-right-shoulder cinematic framing
      const targetZ = (visual.playerZ ?? 1.8) + 2.35;
      const targetY = visual.crouching ? 1.38 : 1.78;
      this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 8);
      this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 8);
      this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 8);
      this.camera.lookAt(
        (visual.playerX ?? 0) * 0.55,
        visual.crouching ? 1.05 : 1.42,
        (visual.playerZ ?? 1.8) - 10
      );
    } else if (this.protagonist.root.visible) {
      // Over-the-shoulder framing for desert trek & hubs
      const targetY = visual.ducking ? 1.35 : 1.82;
      this.camera.position.set(0.68 + Math.sin(this.time * 1.1) * 0.04, targetY, 4.15);
      this.camera.lookAt(0, visual.ducking ? 1.0 : 1.4, -12);
    } else {
      let targetY = this.baseCamPos.y;
      if (visual.ducking) {
        targetY -= 0.72;
      }
      if (visual.scene === 'breakdown_midday') {
        targetY = 1.45;
      }
      const seaSwell = this.oceanMesh.visible ? Math.sin(this.time * 1.85) * 0.24 : 0;

      this.camera.position.y += (targetY + seaSwell - this.camera.position.y) * Math.min(1, dt * 10);
      this.camera.position.x =
        Math.sin(this.time * 1.4) * (drowsySway + heatSway) +
        Math.sin(this.time * 6.2) * stormSway;
      this.camera.position.z = this.baseCamPos.z;
      this.camera.lookAt(
        Math.sin(this.time * 0.7) * (0.35 + storm * 0.45),
        visual.ducking ? 1.35 : 1.75 - drowsySway * 1.6,
        -18
      );
    }

    // Thorn branch rush
    if (visual.thornProgress !== null) {
      this.thornBranch.visible = true;
      this.thornBranch.position.z = THREE.MathUtils.lerp(-28, 2.2, visual.thornProgress);
    } else {
      this.thornBranch.visible = false;
    }

    // Sweeping military / Coast Guard searchlight + volumetric beam alignment
    if (visual.searchlightSweep) {
      const sweepX =
        visual.searchlightX !== undefined ? visual.searchlightX : Math.sin(this.time * 0.78) * 6.4;
      this.checkpointSpot.target.position.set(sweepX, 0.2, -3.5);
      this.checkpointSpot.target.updateMatrixWorld();
      this.searchlightBeam.visible = true;
      this.searchlightBeam.lookAt(this.checkpointSpot.target.position);
    } else {
      this.searchlightBeam.visible = false;
    }

    this.renderer.render(this.scene, this.camera);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
