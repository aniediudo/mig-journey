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

/**
 * Three.js 3D Sahara Convoy & Checkpoint Viewport.
 * Renders procedural desert terrain, the overloaded black Toyota Tundra cargo bed,
 * starlit night / blistering midday / checkpoint atmospheres, oncoming thorn branches,
 * dust plumes, and military searchlight beams.
 */
export class SaharaRenderer {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private ambientLight: THREE.AmbientLight;
  private dirLight: THREE.DirectionalLight;
  private checkpointSpot: THREE.SpotLight;
  private searchlightBeam: THREE.Mesh;
  private groundMesh: THREE.Mesh;
  private groundGeo: THREE.PlaneGeometry;
  private truckGroup: THREE.Group;
  private dustPoints: THREE.Points;
  private starPoints: THREE.Points;
  private thornBranch: THREE.Group;
  private checkpointGroup: THREE.Group;
  private time = 0;
  private currentScene: SceneId = 'title';
  private baseCamPos = new THREE.Vector3(0, 2.35, 1.35);
  private baseBgColor = new THREE.Color(0x13100e);
  private baseFogDensity = 0.028;
  private readonly sandstormColorNight = new THREE.Color(0x7c5730);
  private readonly sandstormColorDay = new THREE.Color(0xc78f4e);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x13100e);
    this.scene.fog = new THREE.FogExp2(0x13100e, 0.028);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.copy(this.baseCamPos);

    this.ambientLight = new THREE.AmbientLight(0xd9b38c, 0.55);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xffcf96, 1.2);
    this.dirLight.position.set(18, 28, -22);
    this.scene.add(this.dirLight);

    // Checkpoint searchlight from guard shack (5.4, 5.2, -12.5)
    this.checkpointSpot = new THREE.SpotLight(0xfff1cc, 0, 70, Math.PI / 7, 0.45, 1.1);
    this.checkpointSpot.position.set(5.4, 5.2, -12.5);
    this.checkpointSpot.target.position.set(0, 0.2, -3.5);
    this.scene.add(this.checkpointSpot);
    this.scene.add(this.checkpointSpot.target);

    // Translucent volumetric searchlight cone so players clearly read the danger sweep
    const beamGeo = new THREE.ConeGeometry(2.8, 16, 20, 1, true);
    beamGeo.translate(0, -8, 0);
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

    // Procedural undulating Sahara desert ground
    this.groundGeo = new THREE.PlaneGeometry(180, 220, 48, 56);
    this.groundGeo.rotateX(-Math.PI / 2);
    const pos = this.groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dune = Math.sin(x * 0.08) * Math.cos(z * 0.06) * 0.85 + Math.sin(x * 0.22 + z * 0.15) * 0.22;
      // Flatten central tire track
      const trackFlatten = Math.min(1, Math.abs(x) / 6.5);
      pos.setY(i, dune * trackFlatten);
    }
    this.groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x8f6b47,
      roughness: 0.96,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(this.groundGeo, groundMat);
    this.scene.add(this.groundMesh);

    // Overloaded Toyota Tundra cargo bed (seen from first-person seated in spare tyre)
    this.truckGroup = this.buildTundraBed();
    this.scene.add(this.truckGroup);

    // Stars (visible during night convoy & checkpoint)
    this.starPoints = this.buildStarfield();
    this.scene.add(this.starPoints);

    // Swirling desert dust particles
    this.dustPoints = this.buildDustParticles();
    this.scene.add(this.dustPoints);

    // Encroaching acacia thorn branch for ducking mechanic
    this.thornBranch = this.buildThornBranch();
    this.thornBranch.visible = false;
    this.scene.add(this.thornBranch);

    // Séguédine checkpoint barrier + watchtower silhouettes + stealth landmarks
    this.checkpointGroup = this.buildCheckpointProps();
    this.checkpointGroup.visible = false;
    this.scene.add(this.checkpointGroup);

    window.addEventListener('resize', this.handleResize);
  }

  private buildTundraBed(): THREE.Group {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.65, metalness: 0.35 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x7b6548, roughness: 0.95 });
    const sackMatDark = new THREE.MeshStandardMaterial({ color: 0x564734, roughness: 0.95 });
    const kegMat = new THREE.MeshStandardMaterial({ color: 0xc28a2c, roughness: 0.55 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa68b5b, roughness: 0.9 });

    // Truck cab silhouette ahead
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.35, 1.8), bodyMat);
    cab.position.set(0, 1.45, -2.6);
    group.add(cab);

    // Truck bed walls
    const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 3.2), bodyMat);
    bedFloor.position.set(0, 0.92, -0.1);
    group.add(bedFloor);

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
      group.add(sack);
    });

    // Yellow 5L / 20L water & petrol kegs strapped to side
    const keg1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), kegMat);
    keg1.position.set(-0.98, 1.55, -0.6);
    group.add(keg1);

    const keg2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.22), kegMat);
    keg2.position.set(0.98, 1.55, -0.35);
    group.add(keg2);

    // Spare tyre rim (player's precarious seat)
    const tyre = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.14, 10, 22),
      new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 })
    );
    tyre.rotation.x = Math.PI / 2;
    tyre.position.set(0, 1.66, 1.15);
    group.add(tyre);

    // Binding cargo rope stretching across foreground
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.25, 6), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, 1.78, 0.35);
    group.add(rope);

    // Companion silhouettes hunched on sacks ahead
    const silhouetteMat = new THREE.MeshStandardMaterial({ color: 0x26211d, roughness: 0.9 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x3a2e25, roughness: 0.85 });
    const companionOffsets: [number, number, number][] = [
      [-0.58, 1.88, -0.55],
      [0.56, 1.85, -0.45],
    ];
    companionOffsets.forEach(([x, y, z]) => {
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 8), silhouetteMat);
      torso.position.set(x, y, z);
      group.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), headMat);
      head.position.set(x, y + 0.38, z);
      group.add(head);
    });

    return group;
  }

  private buildStarfield(): THREE.Points {
    const count = 650;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const r = 110;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) + 8;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xe8dfd1, size: 0.45, transparent: true, opacity: 0.85 });
    return new THREE.Points(geo, mat);
  }

  private buildDustParticles(): THREE.Points {
    const count = 680;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 38;
      positions[i * 3 + 1] = Math.random() * 6.0 + 0.15;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60 - 10;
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
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x4b4640, roughness: 0.85 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x9b3728, roughness: 0.7 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x5c4a35, roughness: 0.95 });
    const duneMat = new THREE.MeshStandardMaterial({ color: 0x5d4c3b, roughness: 0.96 });

    // Barrier pole
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, 0.3), metalMat);
    post.position.set(-3.2, 0.75, -9);
    group.add(post);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.14), stripeMat);
    bar.position.set(0, 1.25, -9);
    group.add(bar);

    // Watchtower / guard shack silhouette
    const shack = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 2.6), metalMat);
    shack.position.set(5.4, 1.4, -12.5);
    group.add(shack);

    // Soldier silhouettes at barrier
    const soldierMat = new THREE.MeshStandardMaterial({ color: 0x2f3330, roughness: 0.9 });
    for (const sx of [-1.4, 1.8]) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.35, 8), soldierMat);
      body.position.set(sx, 0.9, -7.2);
      group.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), soldierMat);
      head.position.set(sx, 1.72, -7.2);
      group.add(head);
    }

    // Officer standing at negotiation zone (0, -4.5) with dim lantern
    const officerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.27, 1.38, 8), soldierMat);
    officerBody.position.set(0, 0.9, -5.1);
    group.add(officerBody);
    const officerHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), soldierMat);
    officerHead.position.set(0, 1.74, -5.1);
    group.add(officerHead);
    const officerLamp = new THREE.PointLight(0xffb45c, 2.4, 7.5);
    officerLamp.position.set(0.35, 1.4, -4.7);
    group.add(officerLamp);

    // Back-of-line cover zone (-5.2, -2.4): stacked cargo crates & garri sacks in shadow
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.2), crateMat);
    crate1.position.set(-5.6, 0.52, -2.7);
    group.add(crate1);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 1.0), crateMat);
    crate2.position.set(-4.5, 0.39, -2.0);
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

  private applyAtmosphere(sceneId: SceneId): void {
    this.currentScene = sceneId;
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;

    if (sceneId === 'title' || sceneId === 'agadez_prep') {
      // Scorched Agadez dusk (amber-ochre fading to night)
      this.baseBgColor.setHex(0x281a12);
      this.baseFogDensity = 0.022;
      this.ambientLight.color.setHex(0xd69b66);
      this.ambientLight.intensity = 0.7;
      this.dirLight.color.setHex(0xff9b54);
      this.dirLight.intensity = 1.35;
      groundMat.color.setHex(0x8a613c);
      this.starPoints.visible = true;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'convoy_night' || sceneId === 'quicksand') {
      // Pitch-black Sahara night, headlamps switched off
      this.baseBgColor.setHex(0x090b10);
      this.baseFogDensity = 0.03;
      this.ambientLight.color.setHex(0x5b6b84);
      this.ambientLight.intensity = 0.45;
      this.dirLight.color.setHex(0x9fb5d6);
      this.dirLight.intensity = 0.55;
      groundMat.color.setHex(0x4b3f33);
      this.starPoints.visible = true;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'breakdown_midday' || sceneId === 'al_gatrun_park') {
      // Blinding white-sand 47-50°C Sahara midday (open breakdown / Al Gatrun sun park)
      this.baseBgColor.setHex(sceneId === 'al_gatrun_park' ? 0xd8b482 : 0xdcc29b);
      this.baseFogDensity = 0.018;
      this.ambientLight.color.setHex(0xfff0d4);
      this.ambientLight.intensity = 1.25;
      this.dirLight.color.setHex(0xfff6e0);
      this.dirLight.intensity = 2.4;
      groundMat.color.setHex(0xcfb184);
      this.starPoints.visible = false;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'konza_trek' || sceneId === 'bags_no_triage') {
      // Pitch-black Libyan desert night trek & pre-dawn highway car scramble
      this.baseBgColor.setHex(0x07090d);
      this.baseFogDensity = 0.036;
      this.ambientLight.color.setHex(0x4b5870);
      this.ambientLight.intensity = 0.38;
      this.dirLight.color.setHex(0x8ea4c9);
      this.dirLight.intensity = 0.42;
      groundMat.color.setHex(0x3f362d);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = sceneId === 'konza_trek' ? 12 : 4;
      this.searchlightBeam.visible = sceneId === 'konza_trek';
    } else if (sceneId === 'sabha_lodge' || sceneId === 'debrief_ch2' || sceneId === 'braq_farm' || sceneId === 'debrief_ch3') {
      // Pre-dawn Sabha compound / hot Braq farm dust / final dawn horizon
      this.baseBgColor.setHex(sceneId === 'braq_farm' ? 0x3b2a1c : 0x1b1512);
      this.baseFogDensity = 0.025;
      this.ambientLight.color.setHex(0xb88b62);
      this.ambientLight.intensity = sceneId === 'braq_farm' ? 0.85 : 0.55;
      this.dirLight.color.setHex(0xe59c63);
      this.dirLight.intensity = sceneId === 'braq_farm' ? 1.5 : 0.9;
      groundMat.color.setHex(0x6e533b);
      this.starPoints.visible = sceneId !== 'braq_farm';
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 0;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'tripoli_disguise') {
      // Claustrophobic night urban commercial-truck smuggling through Tripoli
      this.baseBgColor.setHex(0x0c0e12);
      this.baseFogDensity = 0.04;
      this.ambientLight.color.setHex(0x6c7482);
      this.ambientLight.intensity = 0.35;
      this.dirLight.color.setHex(0xffc987);
      this.dirLight.intensity = 0.45;
      groundMat.color.setHex(0x2c2e33);
      this.starPoints.visible = false;
      this.truckGroup.visible = true;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 8;
      this.searchlightBeam.visible = false;
    } else if (sceneId === 'mediterranean_launch') {
      // Dark Mediterranean open-sea swells with Coast Guard spotlight
      this.baseBgColor.setHex(0x050b14);
      this.baseFogDensity = 0.032;
      this.ambientLight.color.setHex(0x3a5270);
      this.ambientLight.intensity = 0.48;
      this.dirLight.color.setHex(0x88b0d8);
      this.dirLight.intensity = 0.55;
      groundMat.color.setHex(0x0b1f33);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = false;
      this.checkpointSpot.intensity = 15;
      this.searchlightBeam.visible = true;
    } else {
      // Séguédine checkpoint & debrief (harsh spotlight in dark night)
      this.baseBgColor.setHex(0x0a0b0d);
      this.baseFogDensity = 0.032;
      this.ambientLight.color.setHex(0x515863);
      this.ambientLight.intensity = 0.35;
      this.dirLight.color.setHex(0x8899b0);
      this.dirLight.intensity = 0.35;
      groundMat.color.setHex(0x473e35);
      this.starPoints.visible = true;
      this.truckGroup.visible = false;
      this.checkpointGroup.visible = true;
      this.checkpointSpot.intensity = 16;
      this.searchlightBeam.visible = true;
    }

    this.scene.background = this.baseBgColor.clone();
    this.scene.fog = new THREE.FogExp2(this.baseBgColor.getHex(), this.baseFogDensity);
  }

  public render(dt: number, visual: SceneVisualState): void {
    this.time += dt;

    if (visual.scene !== this.currentScene) {
      this.applyAtmosphere(visual.scene);
    }

    const storm = Math.max(0, Math.min(1, visual.sandstormIntensity ?? 0));

    // Dynamic Sahara Sandstorm atmosphere: choking ochre fog density & color shift
    const stormTargetColor =
      visual.scene === 'breakdown_midday' ? this.sandstormColorDay : this.sandstormColorNight;
    const blendedColor = this.baseBgColor.clone().lerp(stormTargetColor, storm * 0.88);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(blendedColor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(blendedColor);
      // Drastic visibility drop during peak sandstorm
      this.scene.fog.density = this.baseFogDensity + storm * 0.115;
    }

    // Animate swirling dust particles (accelerates & gusts laterally during sandstorm)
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
      if (x > 19) x = -19;
      if (y < 0.15 || y > 6.2) y = Math.random() * 5.2 + 0.2;
      dustPos.setXYZ(i, x, y, z);
    }
    dustPos.needsUpdate = true;

    // Subtle ground movement illusion via z-wrap
    if (visual.speedFactor > 0.05) {
      this.groundMesh.position.z = (this.groundMesh.position.z + visual.speedFactor * 28 * dt) % 16;
    } else {
      this.groundMesh.position.z = 0;
    }

    // Truck rattle & suspension jolts at 140-180 km/h
    if (this.truckGroup.visible) {
      const shake = visual.speedFactor * 0.055 + storm * 0.03;
      this.truckGroup.position.y = Math.sin(this.time * 24) * shake;
      this.truckGroup.rotation.z = Math.sin(this.time * 9.5) * shake * 0.55;
    }

    // Camera positioning: spatial stealth exploration at checkpoint vs. truck ride
    const drowsySway = Math.max(0, (50 - visual.wakefulness) / 50) * 0.14;
    const heatSway = (visual.thermalStress / 100) * 0.06;
    const stormSway = storm * 0.16;

    if (visual.scene === 'checkpoint_seguedine') {
      const targetX = visual.playerX ?? 0;
      const targetZ = visual.playerZ ?? 1.8;
      const targetY = visual.crouching ? 1.12 : 1.65;
      this.camera.position.x += (targetX - this.camera.position.x) * Math.min(1, dt * 10);
      this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 10);
      this.camera.position.z += (targetZ - this.camera.position.z) * Math.min(1, dt * 10);
      this.camera.lookAt(
        targetX * 0.45,
        visual.crouching ? 1.0 : 1.45,
        targetZ - 14
      );
    } else {
      let targetY = this.baseCamPos.y;
      if (visual.ducking) {
        targetY -= 0.72;
      }
      if (visual.scene === 'breakdown_midday') {
        targetY = 1.45; // crouched beside scorching truck
      }

      this.camera.position.y += (targetY - this.camera.position.y) * Math.min(1, dt * 10);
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

    // Sweeping military searchlight + volumetric beam alignment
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
