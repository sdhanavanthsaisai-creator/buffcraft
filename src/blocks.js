import * as THREE from 'three';

export const TILE = 16;
export const COLS = 4;
export const ROWS = 4;
export const ATLAS_W = COLS * TILE;
export const ATLAS_H = ROWS * TILE;

// Tile index -> position in the atlas (row 0 is the top row).
export const TILES = [
  'grass_top', 'grass_side', 'dirt', 'stone',
  'log_side', 'log_top', 'leaves', 'sand',
  'water', 'planks', 'glass', 'ore',
];

export const BLOCKS = [
  { id: 0, name: 'Air', solid: false, transparent: true, tiles: { top: 0, side: 0, bottom: 0 }, ui: '#000000' },
  { id: 1, name: 'Grass', solid: true, transparent: false, tiles: { top: 0, side: 1, bottom: 2 }, ui: '#6faa4a' },
  { id: 2, name: 'Dirt', solid: true, transparent: false, tiles: { top: 2, side: 2, bottom: 2 }, ui: '#8b5e3c' },
  { id: 3, name: 'Stone', solid: true, transparent: false, tiles: { top: 3, side: 3, bottom: 3 }, ui: '#8d8d8d' },
  { id: 4, name: 'Log', solid: true, transparent: false, tiles: { top: 5, side: 4, bottom: 5 }, ui: '#6f4a2a' },
  { id: 5, name: 'Leaves', solid: true, transparent: true, tiles: { top: 6, side: 6, bottom: 6 }, ui: '#3f7a2f' },
  { id: 6, name: 'Sand', solid: true, transparent: false, tiles: { top: 7, side: 7, bottom: 7 }, ui: '#ded39a' },
  { id: 7, name: 'Water', solid: false, transparent: true, water: true, tiles: { top: 8, side: 8, bottom: 8 }, ui: '#3f7fd4' },
  { id: 8, name: 'Planks', solid: true, transparent: false, tiles: { top: 9, side: 9, bottom: 9 }, ui: '#b9834a' },
  { id: 9, name: 'Glass', solid: true, transparent: true, tiles: { top: 10, side: 10, bottom: 10 }, ui: '#bfe6f2' },
  { id: 10, name: 'Buff Crystal', solid: true, transparent: false, tiles: { top: 11, side: 11, bottom: 11 }, ui: '#8a6be0' },
];

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `rgb(${r},${g},${b})`;
}

function noiseFill(ctx, base, variance, rand) {
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      ctx.fillStyle = shade(base, (rand() - 0.5) * variance);
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawTile(index) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(7000 + index * 131);

  switch (TILES[index]) {
    case 'grass_top':
      noiseFill(ctx, '#5f9e3f', 46, rand);
      break;
    case 'grass_side': {
      noiseFill(ctx, '#8b5e3c', 34, rand);
      for (let x = 0; x < TILE; x++) {
        const depth = 3 + Math.floor(rand() * 3);
        for (let y = 0; y < depth; y++) {
          ctx.fillStyle = shade('#5f9e3f', (rand() - 0.5) * 46);
          ctx.fillRect(x, y, 1, 1);
        }
      }
      break;
    }
    case 'dirt':
      noiseFill(ctx, '#8b5e3c', 36, rand);
      break;
    case 'stone':
      noiseFill(ctx, '#8d8d8d', 28, rand);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = shade('#8d8d8d', -30);
        ctx.fillRect(Math.floor(rand() * 15), Math.floor(rand() * 15), 2, 1 + Math.floor(rand() * 2));
      }
      break;
    case 'log_side':
      noiseFill(ctx, '#6f4a2a', 22, rand);
      for (const x of [1, 5, 9, 13]) {
        ctx.fillStyle = shade('#6f4a2a', -34);
        ctx.fillRect(x, 0, 1, TILE);
      }
      break;
    case 'log_top': {
      noiseFill(ctx, '#8a6038', 18, rand);
      for (let r = 6; r >= 2; r -= 2) {
        ctx.strokeStyle = shade('#8a6038', -34);
        ctx.beginPath();
        ctx.arc(7.5, 7.5, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'leaves':
      noiseFill(ctx, '#3d7a2c', 52, rand);
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = shade('#3d7a2c', -40);
        ctx.fillRect(Math.floor(rand() * TILE), Math.floor(rand() * TILE), 1, 1);
      }
      break;
    case 'sand':
      noiseFill(ctx, '#ded39a', 20, rand);
      break;
    case 'water':
      noiseFill(ctx, '#3f7fd4', 14, rand);
      for (let x = 0; x < TILE; x++) {
        ctx.fillStyle = 'rgba(180, 220, 255, 0.35)';
        ctx.fillRect(x, 4 + Math.floor(Math.sin(x) * 1.5), 1, 1);
        ctx.fillRect(x, 11 + Math.floor(Math.cos(x) * 1.5), 1, 1);
      }
      break;
    case 'planks':
      noiseFill(ctx, '#b9834a', 18, rand);
      for (const y of [3, 7, 11, 15]) {
        ctx.fillStyle = shade('#b9834a', -46);
        ctx.fillRect(0, y, TILE, 1);
      }
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = shade('#b9834a', -30);
        ctx.fillRect(Math.floor(rand() * TILE), Math.floor(rand() * 3) + 1, 1, 1);
      }
      break;
    case 'glass':
      ctx.fillStyle = 'rgba(206, 238, 250, 0.55)';
      ctx.fillRect(0, 0, TILE, TILE);
      ctx.strokeStyle = '#dff6ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.moveTo(3, 12);
      ctx.lineTo(11, 4);
      ctx.moveTo(8, 13);
      ctx.lineTo(13, 8);
      ctx.stroke();
      break;
    case 'ore': {
      noiseFill(ctx, '#8d8d8d', 24, rand);
      const spots = [[3, 4], [9, 3], [5, 9], [11, 10], [7, 6]];
      for (const [cx, cy] of spots) {
        ctx.fillStyle = '#8a6be0';
        ctx.fillRect(cx, cy + 1, 3, 2);
        ctx.fillRect(cx + 1, cy, 1, 4);
        ctx.fillStyle = '#cbb4ff';
        ctx.fillRect(cx + 1, cy + 1, 1, 1);
      }
      break;
    }
    default:
      noiseFill(ctx, '#ff00ff', 60, rand);
  }
  return canvas;
}

export function createAtlasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < TILES.length; i++) {
    const tile = drawTile(i);
    ctx.drawImage(tile, (i % COLS) * TILE, Math.floor(i / COLS) * TILE);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const iconCache = new Map();

export function blockIconURL(id) {
  if (iconCache.has(id)) return iconCache.get(id);
  const def = BLOCKS[id];
  const tile = drawTile(def.tiles.side);
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tile, 0, 0, 48, 48);
  const url = canvas.toDataURL('image/png');
  iconCache.set(id, url);
  return url;
}
