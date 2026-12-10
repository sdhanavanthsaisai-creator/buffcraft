import * as THREE from 'three';
import { World, WX, WY, WZ } from './world.js';
import { BLOCKS, createAtlasTexture, blockIconURL } from './blocks.js';
import { Player } from './player.js';
import { RECIPES } from './crafting.js';

const SAVE_KEY = 'buffcraft-save-v1';
const HOTBAR = [1, 2, 3, 4, 5, 6, 8, 9, 10];
const REACH = 6;

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const SKY = 0x9ed4ff;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 52, 112);

const camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.1, 500);
camera.rotation.order = 'YXZ';

scene.add(new THREE.HemisphereLight(0xd8eeff, 0x6b5a3e, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(60, 120, 35);
scene.add(sun);

const atlas = createAtlasTexture();
const world = new World(atlas);
scene.add(world.group);

const player = new Player(world);

const outline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0x101010, transparent: true, opacity: 0.5 })
);
outline.visible = false;
scene.add(outline);

const state = {
  inv: {},
  buffs: { speed: 0, jump: 0, strength: 0 },
  selected: 0,
  ready: false,
  started: false,
  crafting: false,
  locked: false,
};

for (const id of HOTBAR) state.inv[id] = 0;
state.inv[3] = 8;
state.inv[8] = 16;

const keys = new Set();

// ---------- UI ----------
const startEl = document.getElementById('start');
const pauseEl = document.getElementById('pause');
const craftEl = document.getElementById('crafting');
const hotbarEl = document.getElementById('hotbar');
const crosshairEl = document.getElementById('crosshair');
const underwaterEl = document.getElementById('underwater');
const loadingEl = document.getElementById('loading');
const playBtn = document.getElementById('play');
const continueBtn = document.getElementById('continue');
const newBtn = document.getElementById('new-world');
const toastEl = document.getElementById('toast');

let toastTimer = 0;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
}

function showLoading(text) {
  loadingEl.textContent = text;
  loadingEl.classList.remove('hidden');
}
function hideLoading() {
  loadingEl.classList.add('hidden');
}

HOTBAR.forEach((id, index) => {
  const slot = document.createElement('div');
  slot.className = 'slot';
  const img = document.createElement('img');
  img.src = blockIconURL(id);
  img.alt = BLOCKS[id].name;
  const count = document.createElement('span');
  count.className = 'count';
  const key = document.createElement('span');
  key.className = 'key';
  key.textContent = String(index + 1);
  slot.append(img, count, key);
  slot.title = BLOCKS[id].name;
  slot.addEventListener('click', () => {
    state.selected = index;
    updateHotbar();
  });
  hotbarEl.append(slot);
});

function updateHotbar() {
  [...hotbarEl.children].forEach((slot, index) => {
    slot.classList.toggle('active', index === state.selected);
    const id = HOTBAR[index];
    const amount = state.inv[id] || 0;
    slot.querySelector('.count').textContent = amount > 0 ? String(amount) : '';
  });
}

const buffEls = {};
for (const [key, label] of [['speed', 'SPEED'], ['jump', 'JUMP'], ['strength', 'POWER']]) {
  const chip = document.createElement('div');
  chip.className = 'buff hidden';
  chip.innerHTML = `<span>${label}</span><b>0s</b>`;
  document.getElementById('buffs').append(chip);
  buffEls[key] = chip;
}

function updateBuffs() {
  for (const key of Object.keys(buffEls)) {
    const time = state.buffs[key];
    buffEls[key].classList.toggle('hidden', time <= 0);
    if (time > 0) buffEls[key].querySelector('b').textContent = `${Math.ceil(time)}s`;
  }
}

function canAfford(recipe) {
  return Object.entries(recipe.cost).every(([id, amount]) => (state.inv[id] || 0) >= amount);
}

function refreshCrafting() {
  const list = document.getElementById('recipe-list');
  list.innerHTML = '';
  for (const recipe of RECIPES) {
    const row = document.createElement('div');
    row.className = 'recipe';

    let icon;
    if (recipe.icon) {
      icon = document.createElement('img');
      icon.src = blockIconURL(recipe.icon);
      icon.alt = recipe.name;
    } else {
      icon = document.createElement('div');
      icon.className = 'buff-icon';
      icon.textContent = recipe.tag.slice(0, 1);
    }
    icon.classList.add('recipe-icon');

    const body = document.createElement('div');
    body.className = 'recipe-body';
    const title = document.createElement('h3');
    title.textContent = recipe.name;
    const desc = document.createElement('p');
    desc.textContent = recipe.desc;
    const cost = document.createElement('p');
    cost.className = 'cost';
    cost.textContent = Object.entries(recipe.cost)
      .map(([id, amount]) => `${BLOCKS[id].name} ${state.inv[id] || 0}/${amount}`)
      .join('   ');
    body.append(title, desc, cost);

    const button = document.createElement('button');
    button.textContent = recipe.buff ? 'Brew' : 'Craft';
    button.disabled = !canAfford(recipe);
    button.addEventListener('click', () => craft(recipe));

    row.append(icon, body, button);
    list.append(row);
  }
}

function craft(recipe) {
  if (!canAfford(recipe)) {
    toast('Not enough materials');
    return;
  }
  for (const [id, amount] of Object.entries(recipe.cost)) {
    state.inv[id] = (state.inv[id] || 0) - amount;
  }
  if (recipe.give) {
    for (const [id, amount] of Object.entries(recipe.give)) {
      state.inv[id] = (state.inv[id] || 0) + amount;
    }
  }
  if (recipe.buff) {
    state.buffs[recipe.buff] += recipe.duration;
    toast(`${recipe.name} active for ${recipe.duration}s`);
  } else {
    toast(`${recipe.name} crafted`);
  }
  updateHotbar();
  updateBuffs();
  refreshCrafting();
}

function openCrafting() {
  if (!state.started) return;
  state.crafting = true;
  craftEl.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  refreshCrafting();
  updateOverlays();
}

function closeCrafting() {
  state.crafting = false;
  craftEl.classList.add('hidden');
  updateOverlays();
}

function updateOverlays() {
  startEl.classList.toggle('hidden', state.started);
  pauseEl.classList.toggle(
    'hidden',
    !state.started || state.locked || state.crafting || !state.ready
  );
  crosshairEl.classList.toggle('hidden', !(state.started && state.locked));
  hotbarEl.classList.toggle('hidden', !state.started);
}

// ---------- Save / load ----------
function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(text) {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function saveGame(notify = true) {
  if (!state.ready) return;
  try {
    const data = {
      v: 1,
      seed: world.seed,
      world: bytesToBase64(world.data),
      inv: state.inv,
      selected: state.selected,
      player: { pos: player.pos, yaw: player.yaw, pitch: player.pitch },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    if (notify) toast('World saved');
  } catch (error) {
    console.error(error);
    if (notify) toast('Save failed');
  }
}

function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 1 || typeof data.world !== 'string') return null;
    return data;
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function startGame(save) {
  state.ready = false;
  playBtn.disabled = true;
  continueBtn.disabled = true;
  newBtn.disabled = true;
  if (save) {
    showLoading('Loading saved world…');
    await world.loadData(base64ToBytes(save.world), (p) => {
      loadingEl.textContent = `Building chunks… ${Math.round(p * 100)}%`;
    });
    state.inv = { ...state.inv, ...save.inv };
    state.selected = save.selected || 0;
    player.pos = { ...save.player.pos };
    player.yaw = save.player.yaw || 0;
    player.pitch = save.player.pitch || 0;
  } else {
    showLoading('Generating terrain…');
    await world.generate((Math.random() * 1e9) | 0, (p) => {
      loadingEl.textContent = `Building chunks… ${Math.round(p * 100)}%`;
    });
    player.spawn();
  }
  hideLoading();
  playBtn.disabled = false;
  continueBtn.disabled = false;
  newBtn.disabled = false;
  startedSetup();
  state.ready = true;
  updateHotbar();
  updateBuffs();
  updateCamera();
  updateOverlays();
  if (!save) saveGame(false);
}

function startedSetup() {
  state.started = true;
  startEl.classList.add('hidden');
  document.body.classList.add('playing');
}

// ---------- Input ----------
canvas.addEventListener('mousedown', (event) => {
  if (!state.started) return;
  if (!state.locked) {
    canvas.requestPointerLock();
    return;
  }
  if (event.button === 0) {
    mining = true;
    mineTimer = 0;
  }
  if (event.button === 2) placeBlock();
});

window.addEventListener('mouseup', (event) => {
  if (event.button === 0) mining = false;
});

window.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('pointerlockchange', () => {
  state.locked = document.pointerLockElement === canvas;
  if (!state.locked) mining = false;
  updateOverlays();
});

document.addEventListener('mousemove', (event) => {
  if (!state.locked) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyE') {
    event.preventDefault();
    if (state.crafting) closeCrafting();
    else openCrafting();
    return;
  }
  if (event.code === 'Escape' && state.crafting) {
    closeCrafting();
    return;
  }
  if (event.code === 'Space') event.preventDefault();
  if (!state.started) return;
  keys.add(event.code);
  const n = Number(event.key);
  if (Number.isInteger(n) && n >= 1 && n <= 9) {
    state.selected = n - 1;
    updateHotbar();
  }
});

window.addEventListener('keyup', (event) => keys.delete(event.code));

window.addEventListener(
  'wheel',
  (event) => {
    if (!state.started || state.crafting) return;
    state.selected = (state.selected + (event.deltaY > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;
    updateHotbar();
  },
  { passive: true }
);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- World interaction ----------
function raycast(origin, dir, maxDist) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = Math.sign(dir.x);
  const stepY = Math.sign(dir.y);
  const stepZ = Math.sign(dir.z);
  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
  const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
  let tMaxX = stepX === 0 ? Infinity : ((stepX > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX);
  let tMaxY = stepY === 0 ? Infinity : ((stepY > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY);
  let tMaxZ = stepZ === 0 ? Infinity : ((stepZ > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ);
  let normal = { x: 0, y: 0, z: 0 };
  let distance = 0;

  while (distance <= maxDist) {
    const id = world.get(x, y, z);
    if (id !== 0 && BLOCKS[id] && BLOCKS[id].solid) {
      return { x, y, z, id, normal };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      distance = tMaxX;
      tMaxX += tDeltaX;
      normal = { x: -stepX, y: 0, z: 0 };
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      distance = tMaxY;
      tMaxY += tDeltaY;
      normal = { x: 0, y: -stepY, z: 0 };
    } else {
      z += stepZ;
      distance = tMaxZ;
      tMaxZ += tDeltaZ;
      normal = { x: 0, y: 0, z: -stepZ };
    }
  }
  return null;
}

function cameraRay() {
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  return { origin: camera.position.clone(), dir };
}

function breakBlock() {
  const { origin, dir } = cameraRay();
  const hit = raycast(origin, dir, REACH);
  if (!hit) return;
  if (hit.y <= 0) {
    toast('Bedrock is unbreakable');
    return;
  }

  const remove = [{ x: hit.x, y: hit.y, z: hit.z }];
  if (state.buffs.strength > 0) {
    const axes = [];
    if (hit.normal.y !== 0) {
      axes.push(['x', 'z']);
      axes.push(['z', 'x']);
    } else if (hit.normal.x !== 0) {
      axes.push(['y', 'z']);
      axes.push(['z', 'y']);
    } else {
      axes.push(['x', 'y']);
      axes.push(['y', 'x']);
    }
    const [first, second] = axes[0];
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        if (a === 0 && b === 0) continue;
        const target = { x: hit.x, y: hit.y, z: hit.z };
        target[first] += a;
        target[second] += b;
        if (target.y <= 0) continue;
        remove.push(target);
      }
    }
  }

  for (const block of remove) {
    const id = world.get(block.x, block.y, block.z);
    if (id === 0 || !BLOCKS[id] || !BLOCKS[id].solid) continue;
    if (world.setBlock(block.x, block.y, block.z, 0)) {
      state.inv[id] = (state.inv[id] || 0) + 1;
    }
  }
  updateHotbar();
}

function placeBlock() {
  const id = HOTBAR[state.selected];
  if ((state.inv[id] || 0) <= 0) {
    toast(`No ${BLOCKS[id].name} left. Mine or craft some.`);
    return;
  }
  const { origin, dir } = cameraRay();
  const hit = raycast(origin, dir, REACH);
  if (!hit) return;
  const x = hit.x + hit.normal.x;
  const y = hit.y + hit.normal.y;
  const z = hit.z + hit.normal.z;
  if (y < 0 || y >= WY) return;
  if (world.get(x, y, z) !== 0) return;

  const p = player.pos;
  const r = player.r;
  const overlaps =
    x + 1 > p.x - r && x < p.x + r && z + 1 > p.z - r && z < p.z + r && y + 1 > p.y && y < p.y + player.h;
  if (overlaps) return;

  if (world.setBlock(x, y, z, id)) {
    state.inv[id] -= 1;
    updateHotbar();
  }
}

function updateCamera() {
  camera.position.set(player.pos.x, player.pos.y + player.eye, player.pos.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
}

// ---------- Underwater view ----------
let submerged = false;

function setUnderwater(active) {
  if (active === submerged) return;
  submerged = active;
  underwaterEl.classList.toggle('hidden', !active);
  if (active) {
    scene.fog.color.set(0x3d84c2);
    scene.fog.near = 0.1;
    scene.fog.far = 30;
    scene.background.set(0x3d84c2);
  } else {
    scene.fog.color.set(SKY);
    scene.fog.near = 52;
    scene.fog.far = 112;
    scene.background.set(SKY);
  }
}

function updateUnderwater() {
  const eye = camera.position;
  const block = world.get(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
  setUnderwater(block === 7);
}

function updateOutline(hit) {
  if (!hit) {
    outline.visible = false;
    return;
  }
  outline.visible = true;
  outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
}

// ---------- Loop ----------
let mining = false;
let mineTimer = 0;
let last = performance.now();
let fps = 0;
let fpsTime = 0;
let fpsFrames = 0;
let hudTimer = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  const input = {
    forward: keys.has('KeyW') || keys.has('ArrowUp'),
    back: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    jump: keys.has('Space'),
    sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };

  if (state.ready) {
    player.update(dt, state.locked && !state.crafting ? input : { forward: false, back: false, left: false, right: false, jump: false, sprint: false }, state.buffs);

    for (const key of Object.keys(state.buffs)) {
      state.buffs[key] = Math.max(0, state.buffs[key] - dt);
    }

    updateCamera();
    updateUnderwater();
    world.flushDirty();

    if (state.locked && !state.crafting) {
      const { origin, dir } = cameraRay();
      const hit = raycast(origin, dir, REACH);
      updateOutline(hit);
      if (mining) {
        mineTimer -= dt;
        if (mineTimer <= 0) {
          breakBlock();
          mineTimer = state.buffs.strength > 0 ? 0.07 : 0.16;
        }
      }
    } else {
      outline.visible = false;
    }

    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fps = Math.round(fpsFrames / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }

    hudTimer += dt;
    if (hudTimer >= 0.2) {
      hudTimer = 0;
      document.getElementById('coords').textContent =
        `X ${Math.floor(player.pos.x)}  Y ${Math.floor(player.pos.y)}  Z ${Math.floor(player.pos.z)}`;
      document.getElementById('fps').textContent = `${fps} fps`;
      updateBuffs();
    }
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// ---------- Buttons ----------
playBtn.addEventListener('click', () => {
  startGame(null);
});

if (readSave()) {
  continueBtn.classList.remove('hidden');
  continueBtn.addEventListener('click', () => {
    const save = readSave();
    if (save) startGame(save);
  });
}

newBtn.addEventListener('click', () => {
  const save = readSave();
  if (save && !confirm('Start a new world? Your saved world is replaced.')) return;
  startGame(null);
});

document.getElementById('save-now').addEventListener('click', () => saveGame());
document.getElementById('close-crafting').addEventListener('click', () => closeCrafting());

window.addEventListener('beforeunload', () => saveGame(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame(false);
});
setInterval(() => {
  if (state.ready && !state.crafting) saveGame(false);
}, 20000);

updateHotbar();
updateBuffs();
updateOverlays();
hideLoading();

// Small debug handle, handy when the browser tab is not focused.
window.__buffcraft = { renderer, scene, camera, world, player, state, startGame, saveGame, updateCamera, updateUnderwater, breakBlock, placeBlock, openCrafting, closeCrafting };
