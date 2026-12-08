import * as THREE from 'three';
import { createSaharaMaterialSet, type SaharaMaterialSet } from './saharaTextures';

export interface WorldNPC {
  id: string;
  name: string;
  role: 'broker' | 'companion' | 'ambient' | 'soldier' | 'officer';
  mesh: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  patrolStart?: THREE.Vector2;
  patrolEnd?: THREE.Vector2;
  patrolSpeed?: number;
  patrolPhase: number;
  interactPrompt?: string;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
}

export interface WorldInteractable {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  type: 'npc' | 'vehicle' | 'stash' | 'checkpoint_exit';
}

export interface GTAWorldSnapshot {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inVehicle: boolean;
  vehicleX: number;
  vehicleZ: number;
  vehicleSpeed: number;
  crouching: boolean;
  sprinting: boolean;
  detection: number;
  inSpotlight: boolean;
  searchlightX: number;
  sandstormIntensity: number;
  nearestInteractable: WorldInteractable | null;
  zoneName: string;
  gpsLabel: string;
  npcs: Array<{ id: string; x: number; z: number; role: WorldNPC['role'] }>;
}

/**
 * Full Third-Person Over-the-Shoulder GTA-Style 3D World Engine for Project "47 Days".
 * Connected walkable & drivable corridor:
 *   - Agadez Ghetto & Market Hub (z: +8 to +42)
 *   - Open Sahara Track with dunes, acacia thorns & sandstorms (z: -52 to +8)
 *   - Séguédine Military Checkpoint with patrolling soldiers & searchlight (z: -92 to -52)
 */
export class GTAWorldEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mats: SaharaMaterialSet;
  private ambientLight: THREE.AmbientLight;
  private sunLight: THREE.DirectionalLight;
  private spotLight: THREE.SpotLight;
  private spotBeam: THREE.Mesh;
  private radioBeacon!: THREE.Mesh;
  private dustParticles: THREE.Points;

  // Articulated Playable Character
  private playerGroup: THREE.Group;
  private playerLeftLeg!: THREE.Mesh;
  private playerRightLeg!: THREE.Mesh;
  private playerLeftArm!: THREE.Mesh;
  private playerRightArm!: THREE.Mesh;
  private playerX = 0;
  private playerZ = 30;
  private playerYaw = Math.PI; // facing north (-Z)
  private walkAnimTime = 0;

  // Drivable Toyota Tundra
  private truckGroup: THREE.Group;
  private truckX = 6.5;
  private truckZ = 18;
  private truckYaw = Math.PI; // facing -Z (north)
  private truckSpeed = 0;
  public inVehicle = false;

  // Camera orbit
  private camYawOffset = 0;
  private isDraggingCamera = false;
  private lastMouseX = 0;

  // World entities
  private npcs: WorldNPC[] = [];
  private obstacles: Array<{ x: number; z: number; r: number }> = [];
  private searchlightX = 0;
  private detection = 0;
  private time = 0;
  public sandstormIntensity = 0;
  public sackStashed = false;

  // Base lighting
  private baseSkyColor = new THREE.Color(0x3a2518);
  private stormColor = new THREE.Color(0x9c6e3b);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;

    this.scene = new THREE.Scene();
    this.scene.background = this.baseSkyColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseSkyColor.getHex(), 0.011);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 320);
    this.mats = createSaharaMaterialSet();

    this.ambientLight = new THREE.AmbientLight(0xe0b98f, 0.78);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xffb873, 1.75);
    this.sunLight.position.set(32, 38, 22);
    this.sunLight.castShadow = true;
    this.scene.add(this.sunLight);

    // Sweeping Checkpoint Searchlight
    this.spotLight = new THREE.SpotLight(0xfff1c9, 18, 65, Math.PI / 7, 0.45, 1.1);
    this.spotLight.position.set(9, 8.5, -78);
    this.spotLight.target.position.set(0, 0.5, -66);
    this.scene.add(this.spotLight);
    this.scene.add(this.spotLight.target);

    const beamGeo = new THREE.ConeGeometry(4.2, 24, 18, 1, true);
    beamGeo.translate(0, -12, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffefc2,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.spotBeam = new THREE.Mesh(beamGeo, beamMat);
    this.spotBeam.position.copy(this.spotLight.position);
    this.scene.add(this.spotBeam);

    this.buildSkyDome();
    this.buildTerrain();
    this.buildAgadezHub();
    this.buildSaharaCorridor();
    this.buildCheckpointZone();

    this.truckGroup = this.buildDrivableTundra();
    this.truckGroup.position.set(this.truckX, 0, this.truckZ);
    this.truckGroup.rotation.y = this.truckYaw;
    this.scene.add(this.truckGroup);

    this.playerGroup = this.buildPlayableCharacter();
    this.playerGroup.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerGroup);

    this.spawnNPCs();
    this.dustParticles = this.buildDustParticles();
    this.scene.add(this.dustParticles);

    window.addEventListener('resize', this.handleResize);
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 || e.button === 2) {
        this.isDraggingCamera = true;
        this.lastMouseX = e.clientX;
      }
    });
    window.addEventListener('mouseup', () => {
      this.isDraggingCamera = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.isDraggingCamera) return;
      const dx = e.clientX - this.lastMouseX;
      this.lastMouseX = e.clientX;
      this.camYawOffset -= dx * 0.006;
    });
  }

  private buildSkyDome(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#0a101d'); // Sahel night zenith
    grad.addColorStop(0.42, '#211c26');
    grad.addColorStop(0.68, '#7a492c'); // dusty twilight horizon
    grad.addColorStop(0.84, '#cc8447'); // golden Sahelian dusk glow
    grad.addColorStop(1.0, '#6b4528');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    dome.position.set(0, -10, -25);
    this.scene.add(dome);
  }

  private buildTerrain(): void {
    const geo = new THREE.PlaneGeometry(200, 240, 56, 72);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const roadFlat = Math.min(1, Math.max(0, (Math.abs(x) - 8) / 14));
      const dune =
        Math.sin(x * 0.08) * Math.cos(z * 0.065) * 1.9 +
        Math.sin(x * 0.21 + z * 0.14) * 0.42;
      pos.setY(i, dune * roadFlat);
    }
    geo.computeVertexNormals();

    const ground = new THREE.Mesh(geo, this.mats.ergSand);
    ground.position.set(0, 0, -25);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Packed laterite Route Nationale 21 (RN21) caravan track with dual tyre ruts
    const road = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 175), this.mats.dirtTrack);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.04, -22);
    road.receiveShadow = true;
    this.scene.add(road);
  }

  private addBancoCompound(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    opts?: { zincRoof?: boolean; awningColor?: number; doorFaceEast?: boolean }
  ): void {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mats.bancoAdobe);
    wall.position.set(x, h / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.scene.add(wall);

    // Roof parapet or weathered corrugated zinc sheet
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.35, 0.22, d + 0.35),
      opts?.zincRoof ? this.mats.corrugatedZinc : this.mats.bancoAdobe
    );
    roof.position.set(x, h + 0.11, z);
    this.scene.add(roof);

    // Recessed dark doorway
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x1a120d, roughness: 0.98 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.9, 1.15), doorMat);
    const doorX = opts?.doorFaceEast ? x + w / 2 + 0.02 : x - w / 2 - 0.02;
    door.position.set(doorX, 0.95, z);
    this.scene.add(door);

    // Wooden toron drainage/scaffolding beams protruding from Agadez banco walls
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.95 });
    for (let i = -1; i <= 1; i++) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, w + 1.1, 6), beamMat);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(x, h - 0.45, z + i * (d * 0.28));
      this.scene.add(beam);
    }

    // Optional cloth market awning (Tuareg indigo / terracotta)
    if (opts?.awningColor !== undefined) {
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.08, d * 0.8),
        new THREE.MeshStandardMaterial({ color: opts.awningColor, roughness: 0.9 })
      );
      awning.position.set(opts.doorFaceEast ? x + w / 2 + 1.2 : x - w / 2 - 1.2, 2.35, z);
      awning.rotation.z = opts.doorFaceEast ? -0.18 : 0.18;
      this.scene.add(awning);
    }

    this.obstacles.push({ x, z, r: Math.max(w, d) * 0.52 });
  }

  private buildAgadezMosqueMinaret(x: number, z: number): void {
    // Grande Mosquée d'Agadez (16°58'27"N 7°59'18"E, 27m tapered banco minaret with dum-palm torons)
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(11, 4.5, 11), this.mats.bancoAdobe);
    base.position.set(0, 2.25, 0);
    group.add(base);

    const minaret = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 3.6, 23, 4), this.mats.bancoAdobe);
    minaret.rotation.y = Math.PI / 4;
    minaret.position.set(0, 15.5, 0);
    group.add(minaret);

    // Iconic protruding dum-palm wooden toron beams along all 4 faces
    const toronMat = new THREE.MeshStandardMaterial({ color: 0x3f2b1a, roughness: 0.95 });
    for (let y = 6; y <= 24; y += 2.2) {
      const span = THREE.MathUtils.lerp(7.6, 3.2, (y - 6) / 18);
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, span, 6), toronMat);
      t1.rotation.z = Math.PI / 2;
      t1.position.set(0, y, 0);
      group.add(t1);

      const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, span, 6), toronMat);
      t2.rotation.x = Math.PI / 2;
      t2.position.set(0, y + 0.5, 0);
      group.add(t2);
    }

    group.position.set(x, 0, z);
    this.scene.add(group);
  }

  private buildDatePalm(x: number, z: number, height = 6.5): void {
    const group = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, height, 7), this.mats.palmBark);
    trunk.position.set(0, height / 2, 0);
    trunk.rotation.z = 0.08;
    group.add(trunk);

    const frondMat = new THREE.MeshStandardMaterial({ color: 0x355c32, roughness: 0.88, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 4), frondMat);
      frond.position.set(Math.cos(angle) * 1.1, height - 0.1, Math.sin(angle) * 1.1);
      frond.rotation.z = -Math.PI / 2.6;
      frond.rotation.y = -angle;
      group.add(frond);
    }

    group.position.set(x, 0, z);
    this.scene.add(group);
  }

  private buildAgadezHub(): void {
    // Iconic Grande Mosquée d'Agadez rising on the west-northwest skyline
    this.buildAgadezMosqueMinaret(-32, 24);

    // Sudano-Sahelian banco compounds & market stalls
    this.addBancoCompound(-14, 32, 8.2, 3.8, 7.2, { doorFaceEast: true, awningColor: 0x26446b }); // Alhaji Buzu's compound (Tuareg indigo awning)
    this.addBancoCompound(-15, 20, 6.8, 2.9, 6.2, { zincRoof: true, doorFaceEast: true }); // Migrant ghetto shed
    this.addBancoCompound(15, 28, 7.8, 3.4, 6.8, { zincRoof: true, awningColor: 0x8f3829 }); // Market canteen (crimson awning)
    this.addBancoCompound(14, 14, 5.8, 2.7, 5.2, { zincRoof: true, awningColor: 0xb8863b }); // SIM & wee-fee kiosk
    this.addBancoCompound(-24, 38, 7.5, 3.2, 6.5, { doorFaceEast: true });
    this.addBancoCompound(24, 36, 7.0, 3.1, 6.0, { zincRoof: true });

    // Warm lanterns glowing in Agadez hub
    for (const [lx, lz] of [[-9.5, 30], [10.5, 27], [-8, 19], [5, 18]]) {
      const lamp = new THREE.PointLight(0xffa447, 5.0, 16);
      lamp.position.set(lx, 2.6, lz);
      this.scene.add(lamp);

      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6),
        new THREE.MeshStandardMaterial({ color: 0x3a2c20 })
      );
      post.position.set(lx, 1.3, lz);
      this.scene.add(post);
    }

    // Stacked garri sacks & yellow water kegs near the Tundra
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x7d684a, roughness: 0.95 });
    const kegMat = new THREE.MeshStandardMaterial({ color: 0xd69b2a, roughness: 0.55 });
    for (let i = 0; i < 4; i++) {
      const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), sackMat);
      sack.scale.set(1.2, 0.7, 1.2);
      sack.position.set(2.2 + i * 0.75, 0.35, 21.5);
      this.scene.add(sack);
    }
    const keg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.48, 0.25), kegMat);
    keg.position.set(3.2, 0.24, 22.8);
    this.scene.add(keg);
  }

  private buildSaharaCorridor(): void {
    // 100m Kaouar Sandstone Escarpment mesas framing the eastern & northern Sahara horizon
    const mesaDefs: [number, number, number, number, number][] = [
      [52, -32, 26, 24, 48],
      [48, -78, 30, 32, 42],
      [-52, -55, 24, 20, 44],
      [-10, -118, 95, 28, 22],
    ];
    for (const [mx, mz, mw, mh, md] of mesaDefs) {
      const mesa = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, md), this.mats.kaouarSandstone);
      mesa.position.set(mx, mh / 2 - 1, mz);
      this.scene.add(mesa);
    }

    // Kaouar Date Palm Oasis & stone-lined desert well at mid-corridor (east side, z = -34)
    this.buildDatePalm(14, -32, 7.2);
    this.buildDatePalm(17.5, -35, 6.2);
    this.buildDatePalm(12.5, -37.5, 5.6);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 12), this.mats.kaouarSandstone);
    well.position.set(14.5, 0.45, -35);
    this.scene.add(well);

    // Acacia thorn shrubs along RN21 desert track
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x3b311f, roughness: 0.95 });
    const shrubCoords: [number, number][] = [
      [-7.5, -2], [8.5, -8], [-6.8, -16], [7.2, -24],
      [-8.5, -32], [6.5, -38], [-7.2, -46], [8.0, -49],
    ];
    for (const [sx, sz] of shrubCoords) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), shrubMat);
      bush.scale.set(1.3, 0.8, 1.2);
      bush.position.set(sx, 0.65, sz);
      this.scene.add(bush);
    }

    // Broken-down desert truck wreck at z = -28
    const wreck = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 5.2), this.mats.corrugatedZinc);
    wreck.position.set(-10.5, 0.75, -28);
    wreck.rotation.y = 0.28;
    this.scene.add(wreck);
    this.obstacles.push({ x: -10.5, z: -28, r: 2.6 });
  }

  private buildCheckpointZone(): void {
    // Striped barrier gate at z = -72
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.8 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xb03828, roughness: 0.65 });

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 0.35), postMat);
    leftPost.position.set(-4.5, 0.8, -72);
    this.scene.add(leftPost);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.16, 0.16), stripeMat);
    bar.position.set(0, 1.3, -72);
    this.scene.add(bar);

    // Frontier watchtower, guardhouse & Hesco/sandbag revetments
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.6, 6.5, 3.6), this.mats.kaouarSandstone);
    tower.position.set(9.5, 3.25, -78);
    this.scene.add(tower);
    this.obstacles.push({ x: 9.5, z: -78, r: 2.2 });

    // Military radio mast + blinking red aviation beacon atop watchtower
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 8.5, 6), postMat);
    mast.position.set(9.5, 10.5, -78);
    this.scene.add(mast);
    this.radioBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3020 })
    );
    this.radioBeacon.position.set(9.5, 14.8, -78);
    this.scene.add(this.radioBeacon);

    this.addBancoCompound(-9.5, -74, 4.4, 2.9, 3.6, { zincRoof: true, doorFaceEast: true });

    // Hesco / sandbag bunker walls flanking the road
    for (const [bx, bz] of [[-5.8, -71], [5.8, -71], [-7.5, -64]]) {
      const bunker = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 1.5), this.mats.sandbagCanvas);
      bunker.position.set(bx, 0.62, bz);
      this.scene.add(bunker);
      this.obstacles.push({ x: bx, z: bz, r: 1.4 });
    }

    // Glowing green waypoint ring on East Dune Bypass (x = 13, z = -76)
    const bypassRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.75, 28),
      new THREE.MeshBasicMaterial({ color: 0x67a363, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
    );
    bypassRing.rotation.x = -Math.PI / 2;
    bypassRing.position.set(13, 0.08, -76);
    this.scene.add(bypassRing);

    // Glowing ochre ring at West Cover Stash (-7.5, -61.8)
    const stashRing = new THREE.Mesh(
      new THREE.RingGeometry(1.0, 1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xd99648, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    stashRing.rotation.x = -Math.PI / 2;
    stashRing.position.set(-7.5, 0.08, -61.5);
    this.scene.add(stashRing);
  }

  private buildDrivableTundra(): THREE.Group {
    const group = new THREE.Group();
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0x18191d, roughness: 0.55, metalness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x22303c, roughness: 0.25, metalness: 0.6 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.9 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x7b6548, roughness: 0.95 });

    // Lower body
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.9, 5.2), chassisMat);
    body.position.set(0, 0.9, 0);
    body.castShadow = true;
    group.add(body);

    // Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.95, 1.9), chassisMat);
    cab.position.set(0, 1.75, 0.95);
    cab.castShadow = true;
    group.add(cab);

    // Windshield
    const wind = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.68, 0.1), glassMat);
    wind.position.set(0, 1.78, 1.92);
    group.add(wind);

    // Cargo sacks in rear bed
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 2.3), sackMat);
    cargo.position.set(0, 1.65, -1.25);
    group.add(cargo);

    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.34, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.15, 1.6], [1.15, 1.6], [-1.15, -1.55], [1.15, -1.55]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.45, wz);
      group.add(w);
    }

    // Subtle glowing marker ring around truck when parked
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.85, 32),
      new THREE.MeshBasicMaterial({ color: 0xe3a554, side: THREE.DoubleSide, transparent: true, opacity: 0.42 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.06, 0);
    group.add(ring);

    return group;
  }

  private buildArticulatedHuman(colors: {
    skin: number;
    shirt: number;
    pants: number;
    headgear?: number;
    hasBackpack?: boolean;
    hasRifle?: boolean;
  }): {
    group: THREE.Group;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.85 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: colors.shirt, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: colors.pants, roughness: 0.92 });

    const legGeo = new THREE.BoxGeometry(0.2, 0.76, 0.22);
    const leftLeg = new THREE.Mesh(legGeo, pantsMat);
    leftLeg.position.set(-0.14, 0.38, 0);
    leftLeg.castShadow = true;
    group.add(leftLeg);

    const rightLeg = new THREE.Mesh(legGeo, pantsMat);
    rightLeg.position.set(0.14, 0.38, 0);
    rightLeg.castShadow = true;
    group.add(rightLeg);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.28), shirtMat);
    torso.position.set(0, 1.1, 0);
    torso.castShadow = true;
    group.add(torso);

    const armGeo = new THREE.BoxGeometry(0.16, 0.62, 0.18);
    const leftArm = new THREE.Mesh(armGeo, shirtMat);
    leftArm.position.set(-0.36, 1.08, 0);
    group.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, shirtMat);
    rightArm.position.set(0.36, 1.08, 0);
    group.add(rightArm);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), skinMat);
    head.position.set(0, 1.62, 0);
    head.castShadow = true;
    group.add(head);

    if (colors.headgear !== undefined) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.2, 0.15, 10),
        new THREE.MeshStandardMaterial({ color: colors.headgear, roughness: 0.85 })
      );
      cap.position.set(0, 1.72, 0);
      group.add(cap);
    }

    if (colors.hasBackpack) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.44, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x3d332a, roughness: 0.92 })
      );
      bag.position.set(0, 1.12, -0.22);
      group.add(bag);
    }

    if (colors.hasRifle) {
      const rifle = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.08, 0.95),
        new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.5, metalness: 0.5 })
      );
      rifle.position.set(0.28, 1.05, 0.35);
      group.add(rifle);
    }

    return { group, leftLeg, rightLeg, leftArm, rightArm };
  }

  private buildPlayableCharacter(): THREE.Group {
    const built = this.buildArticulatedHuman({
      skin: 0x4d3221,
      shirt: 0x9c6d44,
      pants: 0x263242,
      headgear: 0xc9b496, // desert turban/headwrap
      hasBackpack: true,
    });
    this.playerLeftLeg = built.leftLeg;
    this.playerRightLeg = built.rightLeg;
    this.playerLeftArm = built.leftArm;
    this.playerRightArm = built.rightArm;
    return built.group;
  }

  private spawnNPCs(): void {
    const defs: Array<{
      id: string;
      name: string;
      role: WorldNPC['role'];
      x: number;
      z: number;
      shirt: number;
      pants: number;
      headgear?: number;
      hasRifle?: boolean;
      patrolEnd?: THREE.Vector2;
      prompt?: string;
    }> = [
      {
        id: 'alhaji_buzu',
        name: 'Alhaji Buzu (Connection Man)',
        role: 'broker',
        x: -7.5,
        z: 29,
        shirt: 0xe6dfd3,
        pants: 0xd9d0c1,
        headgear: 0xf2ece1,
        prompt: '[E] Talk to Alhaji Buzu (Connection Man)',
      },
      {
        id: 'austin',
        name: 'Austin (Edo State)',
        role: 'companion',
        x: 2.5,
        z: 23.5,
        shirt: 0x3b5978,
        pants: 0x22262b,
        prompt: '[E] Talk to Austin (Fellow Migrant)',
      },
      {
        id: 'samuel',
        name: 'Samuel & Bamidele (Akure)',
        role: 'companion',
        x: -2.2,
        z: 22.0,
        shirt: 0x6b4735,
        pants: 0x2a241f,
        prompt: '[E] Talk to Samuel & Bamidele (No Water Keg)',
      },
      {
        id: 'ambient_1',
        name: 'Agadez Vendor',
        role: 'ambient',
        x: 8.5,
        z: 28,
        shirt: 0x7c5a38,
        pants: 0x362b22,
        patrolEnd: new THREE.Vector2(8.5, 16),
      },
      {
        id: 'ambient_2',
        name: 'Migrant Traveler',
        role: 'ambient',
        x: -9.5,
        z: 18,
        shirt: 0x4b5c49,
        pants: 0x292622,
        patrolEnd: new THREE.Vector2(-3.5, 14),
      },
      {
        id: 'checkpoint_officer',
        name: 'Séguédine Checkpoint Officer',
        role: 'officer',
        x: -1.2,
        z: -68.5,
        shirt: 0x4c544b,
        pants: 0x3a4039,
        headgear: 0x3a4039,
        hasRifle: true,
        prompt: '[E] Negotiate / Bribe Checkpoint Officer',
      },
      {
        id: 'patrol_soldier_1',
        name: 'Patrolling Soldier',
        role: 'soldier',
        x: -5.5,
        z: -62,
        shirt: 0x474f46,
        pants: 0x353b34,
        headgear: 0x353b34,
        hasRifle: true,
        patrolEnd: new THREE.Vector2(5.5, -62),
      },
      {
        id: 'patrol_soldier_2',
        name: 'Perimeter Guard',
        role: 'soldier',
        x: 6.0,
        z: -70,
        shirt: 0x474f46,
        pants: 0x353b34,
        headgear: 0x353b34,
        hasRifle: true,
        patrolEnd: new THREE.Vector2(-4.0, -70),
      },
    ];

    for (const d of defs) {
      const built = this.buildArticulatedHuman({
        skin: 0x523624,
        shirt: d.shirt,
        pants: d.pants,
        headgear: d.headgear,
        hasRifle: d.hasRifle,
      });
      built.group.position.set(d.x, 0, d.z);
      this.scene.add(built.group);

      this.npcs.push({
        id: d.id,
        name: d.name,
        role: d.role,
        mesh: built.group,
        x: d.x,
        z: d.z,
        yaw: 0,
        patrolStart: d.patrolEnd ? new THREE.Vector2(d.x, d.z) : undefined,
        patrolEnd: d.patrolEnd,
        patrolSpeed: d.role === 'soldier' ? 0.35 : 0.22,
        patrolPhase: Math.random() * Math.PI * 2,
        interactPrompt: d.prompt,
        leftLeg: built.leftLeg,
        rightLeg: built.rightLeg,
        leftArm: built.leftArm,
        rightArm: built.rightArm,
      });
    }
  }

  private buildDustParticles(): THREE.Points {
    const count = 650;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 8 + 0.3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140 - 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xd4aa78, size: 0.22, transparent: true, opacity: 0.4 });
    return new THREE.Points(geo, mat);
  }

  public toggleVehicle(): boolean {
    if (this.inVehicle) {
      this.inVehicle = false;
      this.truckSpeed = 0;
      this.playerX = this.truckX - 2.3;
      this.playerZ = this.truckZ;
      this.playerGroup.visible = true;
      return false;
    }
    const dist = Math.hypot(this.playerX - this.truckX, this.playerZ - this.truckZ);
    if (dist <= 4.2) {
      this.inVehicle = true;
      this.playerGroup.visible = false;
      return true;
    }
    return false;
  }

  public step(
    dt: number,
    input: { up: boolean; down: boolean; left: boolean; right: boolean; sprint: boolean; crouch: boolean }
  ): GTAWorldSnapshot {
    this.time += dt;

    // 1. Dynamic Sandstorm in Open Sahara (-50 < z < 4)
    const activeZ = this.inVehicle ? this.truckZ : this.playerZ;
    if (activeZ < 4 && activeZ > -50) {
      const wave = Math.sin(this.time * 0.25) * 0.5 + 0.5;
      this.sandstormIntensity = Math.max(0.18, wave * 0.75);
    } else {
      this.sandstormIntensity = Math.max(0, this.sandstormIntensity - dt * 0.6);
    }

    // 2. Player On-Foot OR Toyota Tundra Driving Physics
    let moving = false;
    if (this.inVehicle) {
      const accel = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);

      if (accel !== 0) {
        this.truckSpeed = THREE.MathUtils.clamp(this.truckSpeed + accel * 18 * dt, -8, 22);
      } else {
        this.truckSpeed *= Math.pow(0.18, dt);
        if (Math.abs(this.truckSpeed) < 0.15) this.truckSpeed = 0;
      }

      if (Math.abs(this.truckSpeed) > 0.3) {
        this.truckYaw += steer * 1.9 * dt * Math.sign(this.truckSpeed);
      }

      const nextX = THREE.MathUtils.clamp(this.truckX + Math.sin(this.truckYaw) * this.truckSpeed * dt, -34, 34);
      const nextZ = THREE.MathUtils.clamp(this.truckZ + Math.cos(this.truckYaw) * this.truckSpeed * dt, -60, 38);
      if (!this.collidesObstacle(nextX, nextZ, 2.0)) {
        this.truckX = nextX;
        this.truckZ = nextZ;
      } else {
        this.truckSpeed *= -0.25;
      }

      this.truckGroup.position.set(this.truckX, Math.sin(this.time * 22) * (Math.abs(this.truckSpeed) * 0.003), this.truckZ);
      this.truckGroup.rotation.y = this.truckYaw;
      this.playerX = this.truckX;
      this.playerZ = this.truckZ;
      this.playerYaw = this.truckYaw;
      moving = Math.abs(this.truckSpeed) > 0.5;
    } else {
      const forward = (input.up ? 1 : 0) - (input.down ? 1 : 0);
      const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);

      if (forward !== 0 || strafe !== 0) {
        moving = true;
        const speed = input.crouch ? 2.6 : input.sprint ? 7.8 : 4.8;
        // Camera-relative GTA movement
        const camForwardX = -Math.sin(this.camYawOffset);
        const camForwardZ = -Math.cos(this.camYawOffset);
        const camRightX = Math.cos(this.camYawOffset);
        const camRightZ = -Math.sin(this.camYawOffset);

        let mx = camForwardX * forward + camRightX * strafe;
        let mz = camForwardZ * forward + camRightZ * strafe;
        const len = Math.hypot(mx, mz) || 1;
        mx /= len;
        mz /= len;

        const nextX = THREE.MathUtils.clamp(this.playerX + mx * speed * dt, -36, 36);
        const nextZ = THREE.MathUtils.clamp(this.playerZ + mz * speed * dt, -86, 40);
        if (!this.collidesObstacle(nextX, nextZ, 0.55)) {
          this.playerX = nextX;
          this.playerZ = nextZ;
        }
        const targetYaw = Math.atan2(mx, mz);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 12);

        this.walkAnimTime += dt * (input.sprint ? 12 : 8);
      }

      const swing = moving ? Math.sin(this.walkAnimTime) * 0.65 : 0;
      this.playerLeftLeg.rotation.x = swing;
      this.playerRightLeg.rotation.x = -swing;
      this.playerLeftArm.rotation.x = -swing * 0.8;
      this.playerRightArm.rotation.x = swing * 0.8;

      this.playerGroup.position.set(this.playerX, input.crouch ? -0.35 : 0, this.playerZ);
      this.playerGroup.scale.y = input.crouch ? 0.78 : 1.0;
      this.playerGroup.rotation.y = this.playerYaw;
    }

    // 3. Animate Patrol & Ambient NPCs
    for (const npc of this.npcs) {
      if (npc.patrolStart && npc.patrolEnd && npc.patrolSpeed) {
        npc.patrolPhase += dt * npc.patrolSpeed;
        const t = Math.sin(npc.patrolPhase) * 0.5 + 0.5;
        const nx = THREE.MathUtils.lerp(npc.patrolStart.x, npc.patrolEnd.x, t);
        const nz = THREE.MathUtils.lerp(npc.patrolStart.y, npc.patrolEnd.y, t);
        const dx = nx - npc.x;
        const dz = nz - npc.z;
        if (Math.hypot(dx, dz) > 0.001) {
          npc.yaw = Math.atan2(dx, dz);
        }
        npc.x = nx;
        npc.z = nz;
        npc.mesh.position.set(npc.x, 0, npc.z);
        npc.mesh.rotation.y = npc.yaw;

        const sw = Math.sin(this.time * 6 + npc.patrolPhase) * 0.55;
        npc.leftLeg.rotation.x = sw;
        npc.rightLeg.rotation.x = -sw;
        npc.leftArm.rotation.x = -sw * 0.6;
        npc.rightArm.rotation.x = sw * 0.6;
      } else {
        // Idle NPCs face toward player when nearby
        const d = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);
        if (d < 8) {
          npc.mesh.rotation.y = Math.atan2(this.playerX - npc.x, this.playerZ - npc.z);
        }
      }
    }

    // 4. Checkpoint Searchlight Sweep & Stealth Detection
    this.searchlightX = Math.sin(this.time * 0.75) * 10.5;
    this.spotLight.target.position.set(this.searchlightX, 0.4, -66);
    this.spotLight.target.updateMatrixWorld();
    this.spotBeam.lookAt(this.spotLight.target.position);

    const inSpotlight =
      this.playerZ < -54 &&
      this.playerZ > -76 &&
      Math.abs(this.playerX - this.searchlightX) < 3.4;

    let nearSoldier = false;
    for (const npc of this.npcs) {
      if (npc.role === 'soldier' && Math.hypot(this.playerX - npc.x, this.playerZ - npc.z) < 4.2) {
        nearSoldier = true;
      }
    }

    if (inSpotlight || nearSoldier) {
      const mult = input.crouch ? 0.55 : input.sprint ? 1.5 : 1.0;
      this.detection = Math.min(100, this.detection + 42 * mult * dt);
    } else {
      this.detection = Math.max(0, this.detection - 22 * dt);
    }

    // 5. Atmosphere & Dust Particles
    const zoneNight = activeZ < -45 ? 1 : 0;
    const targetSky = zoneNight ? new THREE.Color(0x0b0e14) : this.baseSkyColor;
    const blended = targetSky.clone().lerp(this.stormColor, this.sandstormIntensity * 0.85);
    this.scene.background = blended;
    (this.scene.fog as THREE.FogExp2).color.copy(blended);
    (this.scene.fog as THREE.FogExp2).density = 0.012 + this.sandstormIntensity * 0.048;

    const dPos = this.dustParticles.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dPos.count; i++) {
      let x = dPos.getX(i) + (1.8 + this.sandstormIntensity * 18) * dt;
      if (x > 45) x = -45;
      dPos.setX(i, x);
    }
    dPos.needsUpdate = true;

    // 6. Smooth GTA Over-the-Shoulder Third-Person Follow Camera
    const camDist = this.inVehicle ? 9.5 : 5.4;
    const camHeight = this.inVehicle ? 4.2 : 2.65;
    const desiredCamX = this.playerX + Math.sin(this.camYawOffset) * camDist;
    const desiredCamZ = this.playerZ + Math.cos(this.camYawOffset) * camDist;

    this.camera.position.x += (desiredCamX - this.camera.position.x) * Math.min(1, dt * 8);
    this.camera.position.y += (camHeight - this.camera.position.y) * Math.min(1, dt * 8);
    this.camera.position.z += (desiredCamZ - this.camera.position.z) * Math.min(1, dt * 8);
    this.camera.lookAt(this.playerX, this.inVehicle ? 1.5 : 1.35, this.playerZ - 1.5);

    if (this.radioBeacon) {
      this.radioBeacon.visible = Math.sin(this.time * 4.5) > 0;
    }

    this.renderer.render(this.scene, this.camera);

    const zoneName =
      activeZ >= 8
        ? 'AGADEZ GHETTO & MARKET HUB'
        : activeZ >= -52
        ? 'OPEN SAHARA CORRIDOR (RN21 · KAOUAR)'
        : 'SÉGUÉDINE MILITARY CHECKPOINT';

    // Real OpenStreetMap coordinates: Agadez (16.9742°N, 7.9883°E, 501m) -> Séguédine (20.1919°N, 12.9675°E, 459m)
    const progress = THREE.MathUtils.clamp((34 - activeZ) / 110, 0, 1);
    const lat = THREE.MathUtils.lerp(16.9742, 20.1919, progress);
    const lon = THREE.MathUtils.lerp(7.9883, 12.9675, progress);
    const elev = Math.round(THREE.MathUtils.lerp(501, 459, progress));
    const gpsLabel = `${lat.toFixed(3)}°N ${lon.toFixed(3)}°E · ${elev}m`;

    return {
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      inVehicle: this.inVehicle,
      vehicleX: this.truckX,
      vehicleZ: this.truckZ,
      vehicleSpeed: Math.abs(this.truckSpeed),
      crouching: input.crouch,
      sprinting: input.sprint && moving,
      detection: this.detection,
      inSpotlight,
      searchlightX: this.searchlightX,
      sandstormIntensity: this.sandstormIntensity,
      nearestInteractable: this.findNearestInteractable(),
      zoneName,
      gpsLabel,
      npcs: this.npcs.map((n) => ({ id: n.id, x: n.x, z: n.z, role: n.role })),
    };
  }

  private collidesObstacle(x: number, z: number, radius: number): boolean {
    for (const ob of this.obstacles) {
      if (Math.hypot(x - ob.x, z - ob.z) < ob.r + radius) {
        return true;
      }
    }
    return false;
  }

  private findNearestInteractable(): WorldInteractable | null {
    const candidates: WorldInteractable[] = [];

    // Toyota Tundra boarding/dismounting
    if (this.inVehicle) {
      candidates.push({
        id: 'tundra_vehicle',
        label: '[E] Dismount Toyota Tundra',
        x: this.truckX,
        z: this.truckZ,
        radius: 99,
        type: 'vehicle',
      });
      return candidates[0];
    }

    candidates.push({
      id: 'tundra_vehicle',
      label: '[E] Board & Drive Black Toyota Tundra',
      x: this.truckX,
      z: this.truckZ,
      radius: 4.2,
      type: 'vehicle',
    });

    for (const npc of this.npcs) {
      if (npc.interactPrompt) {
        candidates.push({
          id: npc.id,
          label: npc.interactPrompt,
          x: npc.x,
          z: npc.z,
          radius: 3.4,
          type: 'npc',
        });
      }
    }

    if (!this.sackStashed) {
      candidates.push({
        id: 'stash_garri',
        label: '[E] Hide 12.5kg Garri Sack Behind Cover Crates',
        x: -7.5,
        z: -61.5,
        radius: 3.0,
        type: 'stash',
      });
    }

    candidates.push({
      id: 'checkpoint_bypass',
      label: '[E] Slip Past East Dunes into Libya (Stealth Bypass)',
      x: 13,
      z: -76,
      radius: 3.6,
      type: 'checkpoint_exit',
    });

    let best: WorldInteractable | null = null;
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(this.playerX - c.x, this.playerZ - c.z);
      if (d <= c.radius && d < bestDist) {
        best = c;
        bestDist = d;
      }
    }
    return best;
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };
}
