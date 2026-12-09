import * as THREE from 'three';
import { BLOCKS, COLS, ROWS, TILE } from './blocks.js';

export const WX = 112;
export const WY = 64;
export const WZ = 112;
export const CHUNK = 16;
export const WATER_LEVEL = 13;

const FACES = [
  {
    dir: [-1, 0, 0],
    corners: [
      { pos: [0, 1, 0], uv: [0, 1] },
      { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [0, 1, 1], uv: [1, 1] },
      { pos: [0, 0, 1], uv: [1, 0] },
    ],
  },
  {
    dir: [1, 0, 0],
    corners: [
      { pos: [1, 1, 1], uv: [0, 1] },
      { pos: [1, 0, 1], uv: [0, 0] },
      { pos: [1, 1, 0], uv: [1, 1] },
      { pos: [1, 0, 0], uv: [1, 0] },
    ],
  },
  {
    dir: [0, -1, 0],
    corners: [
      { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 1] },
      { pos: [0, 0, 0], uv: [0, 1] },
    ],
  },
  {
    dir: [0, 1, 0],
    corners: [
      { pos: [0, 1, 1], uv: [1, 1] },
      { pos: [1, 1, 1], uv: [0, 1] },
      { pos: [0, 1, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [0, 0] },
    ],
  },
  {
    dir: [0, 0, -1],
    corners: [
      { pos: [1, 0, 0], uv: [0, 0] },
      { pos: [0, 0, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [0, 1] },
      { pos: [0, 1, 0], uv: [1, 1] },
    ],
  },
  {
    dir: [0, 0, 1],
    corners: [
      { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [0, 1, 1], uv: [0, 1] },
      { pos: [1, 1, 1], uv: [1, 1] },
    ],
  },
];

function hash2(x, z, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function valueNoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  const u = smooth(xf);
  const v = smooth(zf);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, z, seed) {
  let total = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 3; i++) {
    total += valueNoise(x * freq, z * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.1;
  }
  return total / norm;
}

function makeGeometry(buff) {
  if (buff.idx.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buff.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buff.norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buff.uv, 2));
  geo.setIndex(buff.idx);
  geo.computeBoundingSphere();
  return geo;
}

export class World {
  constructor(atlas) {
    this.data = new Uint8Array(WX * WY * WZ);
    this.seed = 1;
    this.group = new THREE.Group();
    this.meshes = new Map();
    this.dirty = new Set();
    this.solidMat = new THREE.MeshLambertMaterial({ map: atlas });
    this.waterMat = new THREE.MeshBasicMaterial({
      map: atlas,
      color: 0xa9d8ff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  index(x, y, z) {
    return (y * WZ + z) * WX + x;
  }

  get(x, y, z) {
    if (y < 0) return 3;
    if (y >= WY) return 0;
    if (x < 0 || z < 0 || x >= WX || z >= WZ) return 0;
    return this.data[this.index(x, y, z)];
  }

  setBlock(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ) return false;
    const i = this.index(x, y, z);
    if (this.data[i] === id) return false;
    this.data[i] = id;
    this.markDirty(x, z);
    return true;
  }

  markDirty(x, z) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const cxs = WX / CHUNK;
    const czs = WZ / CHUNK;
    const add = (a, b) => {
      if (a >= 0 && b >= 0 && a < cxs && b < czs) this.dirty.add(`${a},${b}`);
    };
    add(cx, cz);
    if (x % CHUNK === 0) add(cx - 1, cz);
    if (x % CHUNK === CHUNK - 1) add(cx + 1, cz);
    if (z % CHUNK === 0) add(cx, cz - 1);
    if (z % CHUNK === CHUNK - 1) add(cx, cz + 1);
  }

  flushDirty() {
    if (this.dirty.size === 0) return;
    for (const key of this.dirty) {
      const [cx, cz] = key.split(',').map(Number);
      this.buildChunk(cx, cz);
    }
    this.dirty.clear();
  }

  addFace(buff, x, y, z, face, tile) {
    const start = buff.pos.length / 3;
    const col = tile % COLS;
    const row = Math.floor(tile / COLS);
    const u0 = (col * TILE + 0.4) / (COLS * TILE);
    const u1 = ((col + 1) * TILE - 0.4) / (COLS * TILE);
    const vTop = 1 - (row * TILE + 0.4) / (ROWS * TILE);
    const vBottom = 1 - ((row + 1) * TILE - 0.4) / (ROWS * TILE);
    for (const corner of face.corners) {
      buff.pos.push(x + corner.pos[0], y + corner.pos[1], z + corner.pos[2]);
      buff.norm.push(face.dir[0], face.dir[1], face.dir[2]);
      buff.uv.push(u0 + corner.uv[0] * (u1 - u0), vBottom + corner.uv[1] * (vTop - vBottom));
    }
    buff.idx.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
  }

  buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const old = this.meshes.get(key);
    if (old) {
      for (const mesh of old) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
      this.meshes.delete(key);
    }

    const solid = { pos: [], norm: [], uv: [], idx: [] };
    const water = { pos: [], norm: [], uv: [], idx: [] };
    const x0 = cx * CHUNK;
    const z0 = cz * CHUNK;

    for (let y = 0; y < WY; y++) {
      for (let z = z0; z < z0 + CHUNK; z++) {
        for (let x = x0; x < x0 + CHUNK; x++) {
          const id = this.get(x, y, z);
          if (id === 0) continue;
          const def = BLOCKS[id];
          if (!def) continue;
          const target = def.water ? water : solid;

          for (const face of FACES) {
            const nx = x + face.dir[0];
            const ny = y + face.dir[1];
            const nz = z + face.dir[2];
            const nid = this.get(nx, ny, nz);

            if (def.water) {
              if (nid !== 0) continue;
            } else if (nid !== 0) {
              const neighbor = BLOCKS[nid];
              if (!neighbor || !neighbor.transparent || nid === id) continue;
            }

            let tile;
            if (face.dir[1] === 1) tile = def.tiles.top;
            else if (face.dir[1] === -1) tile = def.tiles.bottom;
            else tile = def.tiles.side;
            this.addFace(target, x, y, z, face, tile);
          }
        }
      }
    }

    const meshes = [];
    const solidGeo = makeGeometry(solid);
    if (solidGeo) {
      const mesh = new THREE.Mesh(solidGeo, this.solidMat);
      mesh.castShadow = false;
      this.group.add(mesh);
      meshes.push(mesh);
    }
    const waterGeo = makeGeometry(water);
    if (waterGeo) {
      const mesh = new THREE.Mesh(waterGeo, this.waterMat);
      mesh.renderOrder = 1;
      this.group.add(mesh);
      meshes.push(mesh);
    }
    this.meshes.set(key, meshes);
  }

  async rebuildAll(onProgress) {
    for (const meshList of this.meshes.values()) {
      for (const mesh of meshList) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
      }
    }
    this.meshes.clear();
    const cxs = WX / CHUNK;
    const czs = WZ / CHUNK;
    let done = 0;
    const total = cxs * czs;
    for (let cx = 0; cx < cxs; cx++) {
      for (let cz = 0; cz < czs; cz++) {
        this.buildChunk(cx, cz);
        done++;
        if (done % 4 === 0) {
          if (onProgress) onProgress(done / total);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    }
    this.dirty.clear();
  }

  async generate(seed, onProgress) {
    this.seed = seed >>> 0;
    this.data.fill(0);
    const rand = mulberryLocal(this.seed ^ 0x9e3779b9);
    const heights = new Int16Array(WX * WZ);

    // Base height map.
    for (let z = 0; z < WZ; z++) {
      for (let x = 0; x < WX; x++) {
        const base = fbm(x * 0.032, z * 0.032, this.seed);
        const hills = fbm(x * 0.009 + 40, z * 0.009 + 40, this.seed + 17);
        let h = Math.floor(10 + base * 12 + Math.pow(hills, 2.2) * 22);
        heights[z * WX + x] = Math.max(4, Math.min(WY - 18, h));
      }
    }

    // Lakes: bowls on lower ground, so every world has still water.
    const lakeSpots = [];
    for (let i = 0; i < 6; i++) {
      for (let tries = 0; tries < 40; tries++) {
        const cx = 14 + rand() * (WX - 28);
        const cz = 14 + rand() * (WZ - 28);
        const ground = heights[Math.floor(cz) * WX + Math.floor(cx)];
        if (ground > WATER_LEVEL + 6) continue;
        const r = 6 + rand() * 5;
        const clear = lakeSpots.every((s) => Math.hypot(cx - s.cx, cz - s.cz) > s.r + r + 4);
        if (!clear) continue;
        lakeSpots.push({ cx, cz, r, depth: 3 + rand() * 4 });
        break;
      }
    }

    // One river that crosses the map from north to south.
    const riverZ = (x) =>
      56 + Math.sin(x * 0.052) * 20 + (fbm(x * 0.045, 3.5, this.seed + 91) - 0.5) * 24;

    for (let z = 0; z < WZ; z++) {
      for (let x = 0; x < WX; x++) {
        let h = heights[z * WX + x];

        // Carve the lake bowls.
        for (const lake of lakeSpots) {
          const d = Math.hypot(x - lake.cx, z - lake.cz);
          if (d >= lake.r) continue;
          const t = 1 - smoothstep(lake.r * 0.45, lake.r, d);
          const bottom = WATER_LEVEL - 1 - lake.depth;
          h = Math.round(h + (bottom - h) * t);
        }

        // Carve the river channel.
        const dRiver = Math.abs(z - riverZ(x));
        if (dRiver < 9) {
          const t = 1 - smoothstep(3.5, 9, dRiver);
          h = Math.round(h + (WATER_LEVEL - 2 - h) * t);
        }

        h = Math.max(3, Math.min(WY - 18, h));
        heights[z * WX + x] = h;

        for (let y = 0; y <= h; y++) {
          let id = 3;
          if (y === h) id = h <= WATER_LEVEL + 1 ? 6 : 1;
          else if (y > h - 4) id = h <= WATER_LEVEL + 1 ? 6 : 2;
          if (y < 2) id = 3;
          this.data[this.index(x, y, z)] = id;
        }
        for (let y = h + 1; y <= WATER_LEVEL; y++) {
          this.data[this.index(x, y, z)] = 7;
        }
        for (let y = 3; y < h - 4; y++) {
          if (rand() < 0.013) this.data[this.index(x, y, z)] = 10;
        }
      }
    }

    // Trees
    for (let i = 0; i < 260; i++) {
      const x = 4 + Math.floor(rand() * (WX - 8));
      const z = 4 + Math.floor(rand() * (WZ - 8));
      const h = heights[z * WX + x];
      if (h <= WATER_LEVEL + 2) continue;
      if (this.get(x, h, z) !== 1) continue;
      const trunk = 4 + Math.floor(rand() * 2);
      const top = h + trunk;
      if (top + 2 >= WY) continue;

      for (let y = h + 1; y <= top; y++) this.setRaw(x, y, z, 4);

      const radius = 2;
      for (let dy = -1; dy <= 2; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const dist = Math.hypot(dx, dy * 0.9, dz);
            if (dist > 2.6) continue;
            if (dx === 0 && dz === 0 && dy < 2) continue;
            const bx = x + dx;
            const by = top + dy;
            const bz = z + dz;
            if (bx < 0 || bz < 0 || bx >= WX || bz >= WZ || by >= WY) continue;
            if (this.get(bx, by, bz) === 0) this.setRaw(bx, by, bz, 5);
          }
        }
      }
      this.setRaw(x, top + 1, z, 5);
    }

    this.dirty.clear();
    await this.rebuildAll(onProgress);
  }

  setRaw(x, y, z, id) {
    if (x < 0 || y < 0 || z < 0 || x >= WX || y >= WY || z >= WZ) return;
    this.data[this.index(x, y, z)] = id;
  }

  async loadData(bytes, onProgress) {
    this.data = new Uint8Array(bytes);
    this.dirty.clear();
    await this.rebuildAll(onProgress);
  }
}

function mulberryLocal(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
