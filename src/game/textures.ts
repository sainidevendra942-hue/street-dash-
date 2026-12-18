import * as THREE from 'three';

function configureColorTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich asphalt base
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain streaks
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 1 + Math.random() * 2.5;
    const h = 4 + Math.random() * 14;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.12)';
    ctx.fillRect(x, y, w, h);
  }

  // Soft tire-wear track shading inside each of the 3 lanes
  const laneCenters = [512 * (1 / 6), 512 * (3 / 6), 512 * (5 / 6)];
  for (const cx of laneCenters) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(cx - 42, 0, 22, 512);
    ctx.fillRect(cx + 20, 0, 22, 512);
  }

  // Outer edge white shoulder lines
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(10, 0, 10, 512);
  ctx.fillRect(492, 0, 10, 512);

  // Bold yellow/white dashed lane dividers separating the 3 lanes
  const dividers = [512 * (1 / 3), 512 * (2 / 3)];
  ctx.fillStyle = '#FACC15';
  for (const dx of dividers) {
    for (let y = 16; y < 512; y += 128) {
      ctx.fillRect(dx - 6, y, 12, 74);
    }
  }

  return configureColorTexture(canvas, maxAniso, 1, 1);
}

export function createSidewalkTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stone tile variation
  const tile = 64;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const shade = (r + c) % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(148,163,184,0.12)';
      ctx.fillStyle = shade;
      ctx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
    }
  }

  // Crisp grout lines
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += tile) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  return configureColorTexture(canvas, maxAniso, 1, 2);
}

export function createCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#F8FAFC' : '#EF4444';
    ctx.fillRect(0, y, 64, 64);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(0, 0, 64, 8);

  return configureColorTexture(canvas, maxAniso, 1, 1);
}

export function createBuildingFacadeTexture(
  baseColor: string,
  trimColor: string,
  awningColor: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base wall
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle horizontal floor cornices & shading
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(0, y, 256, 5);
  }

  // Top parapet trim
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, 256, 18);

  // Upper floor windows
  const cols = 4;
  const winW = 36;
  const winH = 44;
  for (let row = 0; row < 5; row++) {
    const wy = 40 + row * 72;
    for (let col = 0; col < cols; col++) {
      const wx = 20 + col * 60;
      // Frame
      ctx.fillStyle = trimColor;
      ctx.fillRect(wx - 3, wy - 3, winW + 6, winH + 6);
      // Glass
      const lit = (row * 5 + col * 3 + baseColor.charCodeAt(1)) % 6 === 0;
      const g = ctx.createLinearGradient(wx, wy, wx + winW, wy + winH);
      if (lit) {
        g.addColorStop(0, '#FEF9C3');
        g.addColorStop(1, '#FDE047');
      } else {
        g.addColorStop(0, '#BAE6FD');
        g.addColorStop(0.5, '#38BDF8');
        g.addColorStop(1, '#0284C7');
      }
      ctx.fillStyle = g;
      ctx.fillRect(wx, wy, winW, winH);
      // Diagonal glare highlight
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.moveTo(wx + 4, wy + winH);
      ctx.lineTo(wx + 16, wy);
      ctx.lineTo(wx + 24, wy);
      ctx.lineTo(wx + 12, wy + winH);
      ctx.closePath();
      ctx.fill();
      // Window sill
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(wx - 4, wy + winH + 1, winW + 8, 5);
    }
  }

  // Ground-floor shopfront
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(14, 424, 228, 88);
  ctx.fillStyle = '#FEF08A';
  ctx.globalAlpha = 0.78;
  ctx.fillRect(24, 434, 134, 66);
  ctx.fillStyle = '#7DD3FC';
  ctx.fillRect(172, 434, 60, 74);
  ctx.globalAlpha = 1;

  // Striped cafe awning
  const stripeW = 32;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? awningColor : '#FFFFFF';
    ctx.fillRect(x, 404, stripeW, 24);
  }

  const tex = configureColorTexture(canvas, maxAniso, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createBarrierStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F97316';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#FFFFFF';
  for (let x = -128; x < 384; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 32, 128);
    ctx.lineTo(x + 96, 0);
    ctx.lineTo(x + 64, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  const tex = configureColorTexture(canvas, maxAniso, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createOverheadSignTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  // High-visibility amber-yellow sign board
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(0, 0, 512, 192);

  // Black chevron hazard band along bottom
  ctx.fillStyle = '#0F172A';
  for (let x = -64; x < 576; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 192);
    ctx.lineTo(x + 32, 192);
    ctx.lineTo(x + 62, 146);
    ctx.lineTo(x + 30, 146);
    ctx.closePath();
    ctx.fill();
  }

  // Border
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 182);

  // Bold downward arrows indicating SLIDE UNDER
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const ax of [120, 256, 392]) {
    ctx.beginPath();
    ctx.moveTo(ax - 32, 54);
    ctx.lineTo(ax, 92);
    ctx.lineTo(ax + 32, 54);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(ax - 26, 94);
    ctx.lineTo(ax, 124);
    ctx.lineTo(ax + 26, 94);
    ctx.stroke();
  }

  const tex = configureColorTexture(canvas, maxAniso, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createShadowBlobTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.24)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
