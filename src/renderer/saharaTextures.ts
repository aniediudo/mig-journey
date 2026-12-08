import * as THREE from 'three';

export interface SaharaMaterialSet {
  ergSand: THREE.MeshStandardMaterial;
  dirtTrack: THREE.MeshStandardMaterial;
  bancoAdobe: THREE.MeshStandardMaterial;
  corrugatedZinc: THREE.MeshStandardMaterial;
  kaouarSandstone: THREE.MeshStandardMaterial;
  palmBark: THREE.MeshStandardMaterial;
  sandbagCanvas: THREE.MeshStandardMaterial;
  concreteBlock: THREE.MeshStandardMaterial;
  colonialStone: THREE.MeshStandardMaterial;
  medSeaWater: THREE.MeshStandardMaterial;
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function toTiledTexture(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function buildErgSandTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const { canvas, ctx } = makeCanvas(512, 512);
  const { canvas: bCan, ctx: bCtx } = makeCanvas(512, 512);

  ctx.fillStyle = '#c5945b';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Wind-blown Sahara erg ripples
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 4) {
      const ripple = Math.sin(y * 0.19 + Math.sin(x * 0.03) * 2.4) * 0.5 + 0.5;
      const grain = (Math.random() - 0.5) * 18;
      const r = Math.min(255, Math.max(0, 178 + ripple * 36 + grain));
      const g = Math.min(255, Math.max(0, 130 + ripple * 28 + grain * 0.8));
      const b = Math.min(255, Math.max(0, 76 + ripple * 18 + grain * 0.6));
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(x, y, 4, 2);

      const bv = Math.min(255, Math.max(0, 90 + ripple * 110 + grain));
      bCtx.fillStyle = `rgb(${bv | 0},${bv | 0},${bv | 0})`;
      bCtx.fillRect(x, y, 4, 2);
    }
  }

  return {
    map: toTiledTexture(canvas, 18, 24, true),
    bump: toTiledTexture(bCan, 18, 24, false),
  };
}

function buildDirtTrackTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 512);
  ctx.fillStyle = '#8b6540';
  ctx.fillRect(0, 0, 256, 512);

  // Dual packed tyre ruts along RN21 desert track
  const gradL = ctx.createLinearGradient(56, 0, 102, 0);
  gradL.addColorStop(0, 'rgba(58,38,22,0)');
  gradL.addColorStop(0.5, 'rgba(58,38,22,0.55)');
  gradL.addColorStop(1, 'rgba(58,38,22,0)');
  ctx.fillStyle = gradL;
  ctx.fillRect(56, 0, 46, 512);

  const gradR = ctx.createLinearGradient(154, 0, 200, 0);
  gradR.addColorStop(0, 'rgba(58,38,22,0)');
  gradR.addColorStop(0.5, 'rgba(58,38,22,0.55)');
  gradR.addColorStop(1, 'rgba(58,38,22,0)');
  ctx.fillStyle = gradR;
  ctx.fillRect(154, 0, 46, 512);

  // Laterite gravel speckles
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 512;
    const dark = Math.random() > 0.5;
    ctx.fillStyle = dark ? 'rgba(65,44,26,0.32)' : 'rgba(218,178,128,0.28)';
    ctx.fillRect(x, y, 2, 2);
  }

  return toTiledTexture(canvas, 1, 16, true);
}

function buildBancoAdobeTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const { canvas, ctx } = makeCanvas(512, 512);
  const { canvas: bCan, ctx: bCtx } = makeCanvas(512, 512);

  ctx.fillStyle = '#a8764b';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, 512, 512);

  // Hand-plastered Sudano-Sahelian banco streaks & rain erosion
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 8 + Math.random() * 28;
    const h = 4 + Math.random() * 14;
    const shade = (Math.random() - 0.5) * 32;
    ctx.fillStyle = `rgba(${164 + shade},${112 + shade * 0.8},${68 + shade * 0.6},0.28)`;
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = `rgba(${128 + shade * 2},${128 + shade * 2},${128 + shade * 2},0.35)`;
    bCtx.fillRect(x, y, w, h);
  }

  // Subtle vertical rain-runoff channels characteristic of Agadez mud walls
  for (let i = 0; i < 45; i++) {
    const x = Math.random() * 512;
    ctx.fillStyle = 'rgba(72,44,24,0.16)';
    ctx.fillRect(x, 0, 2 + Math.random() * 3, 512);
  }

  return {
    map: toTiledTexture(canvas, 2, 1.5, true),
    bump: toTiledTexture(bCan, 2, 1.5, false),
  };
}

function buildCorrugatedZincTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const rib = Math.sin((x / 256) * Math.PI * 32) * 0.5 + 0.5;
    const base = 74 + rib * 56;
    ctx.fillStyle = `rgb(${base | 0},${(base * 0.92) | 0},${(base * 0.85) | 0})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  // Rust patina patches
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(138,68,34,${0.12 + Math.random() * 0.25})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 26, 6 + Math.random() * 18);
  }
  return toTiledTexture(canvas, 2, 2, true);
}

function buildKaouarSandstoneTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#5c4330';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal sedimentary rock strata of the 100m Kaouar Escarpment
  for (let y = 0; y < 512; y += 6) {
    const tone = (Math.sin(y * 0.08) * 0.5 + 0.5) * 38 + (Math.random() - 0.5) * 20;
    ctx.fillStyle = `rgb(${(88 + tone) | 0},${(63 + tone * 0.78) | 0},${(45 + tone * 0.62) | 0})`;
    ctx.fillRect(0, y, 512, 6);
  }
  return toTiledTexture(canvas, 3, 2, true);
}

function buildLibyanConcreteTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#b4aa9a';
  ctx.fillRect(0, 0, 256, 256);
  // Sand-blasted concrete block grid & weathered stucco patches
  ctx.strokeStyle = 'rgba(72,64,54,0.22)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92,82,70,0.18)' : 'rgba(225,214,196,0.22)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 16, 4 + Math.random() * 12);
  }
  return toTiledTexture(canvas, 2, 2, true);
}

export function createSaharaMaterialSet(): SaharaMaterialSet {
  const sand = buildErgSandTextures();
  const adobe = buildBancoAdobeTextures();

  return {
    ergSand: new THREE.MeshStandardMaterial({
      map: sand.map,
      bumpMap: sand.bump,
      bumpScale: 0.35,
      roughness: 0.94,
      metalness: 0.02,
    }),
    dirtTrack: new THREE.MeshStandardMaterial({
      map: buildDirtTrackTexture(),
      roughness: 0.96,
      metalness: 0.02,
    }),
    bancoAdobe: new THREE.MeshStandardMaterial({
      map: adobe.map,
      bumpMap: adobe.bump,
      bumpScale: 0.28,
      roughness: 0.92,
      metalness: 0.02,
    }),
    corrugatedZinc: new THREE.MeshStandardMaterial({
      map: buildCorrugatedZincTexture(),
      roughness: 0.68,
      metalness: 0.45,
    }),
    kaouarSandstone: new THREE.MeshStandardMaterial({
      map: buildKaouarSandstoneTexture(),
      roughness: 0.95,
      metalness: 0.04,
    }),
    palmBark: new THREE.MeshStandardMaterial({
      color: 0x5c432e,
      roughness: 0.96,
    }),
    sandbagCanvas: new THREE.MeshStandardMaterial({
      color: 0xa18b6a,
      roughness: 0.95,
    }),
    concreteBlock: new THREE.MeshStandardMaterial({
      map: buildLibyanConcreteTexture(),
      roughness: 0.9,
      metalness: 0.04,
    }),
    colonialStone: new THREE.MeshStandardMaterial({
      color: 0x9c886d,
      bumpMap: adobe.bump,
      bumpScale: 0.22,
      roughness: 0.92,
    }),
    medSeaWater: new THREE.MeshStandardMaterial({
      color: 0x103c5c,
      roughness: 0.22,
      metalness: 0.35,
    }),
  };
}
