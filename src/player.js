import { BLOCKS } from './blocks.js';
import { WX, WY, WZ, WATER_LEVEL } from './world.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = { x: WX / 2, y: 30, z: WZ / 2 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.r = 0.3;
    this.h = 1.75;
    this.eye = 1.62;
    this.onGround = false;
  }

  isSolid(id) {
    const def = BLOCKS[id];
    return Boolean(def && def.solid);
  }

  spawn() {
    const cx = Math.floor(WX / 2);
    const cz = Math.floor(WZ / 2);
    let best = null;
    for (let r = 0; r <= 10 && !best; r++) {
      for (let dz = -r; dz <= r && !best; dz++) {
        for (let dx = -r; dx <= r && !best; dx++) {
          const x = cx + dx;
          const z = cz + dz;
          if (x < 1 || z < 1 || x >= WX - 1 || z >= WZ - 1) continue;
          let y = WY - 1;
          while (y > 0 && !this.isSolid(this.world.get(x, y, z))) y--;
          if (y > WATER_LEVEL) best = { x: x + 0.5, y: y + 1.2, z: z + 0.5 };
        }
      }
    }
    this.pos = best || { x: cx + 0.5, y: 40, z: cz + 0.5 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.onGround = false;
  }

  boxesAt(pos) {
    const eps = 1e-4;
    const hits = [];
    const x0 = Math.floor(pos.x - this.r + eps);
    const x1 = Math.floor(pos.x + this.r - eps);
    const y0 = Math.floor(pos.y + eps);
    const y1 = Math.floor(pos.y + this.h - eps);
    const z0 = Math.floor(pos.z - this.r + eps);
    const z1 = Math.floor(pos.z + this.r - eps);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.isSolid(this.world.get(x, y, z))) hits.push({ x, y, z });
        }
      }
    }
    return hits;
  }

  moveAxis(axis, delta) {
    if (delta === 0) return;
    this.pos[axis] += delta;
    const hits = this.boxesAt(this.pos);
    if (hits.length === 0) return;

    // Step up one block instead of getting stuck on a small ledge.
    if (axis !== 'y' && this.groundedLast && delta !== 0) {
      const moved = this.pos[axis];
      this.pos.y += 1.02;
      if (this.boxesAt(this.pos).length === 0) {
        this.pos[axis] = moved;
        this.pos.y -= 0.02;
        return;
      }
      this.pos.y -= 1.02;
    }

    if (axis === 'y') {
      if (delta > 0) {
        let lowest = Infinity;
        for (const b of hits) lowest = Math.min(lowest, b.y);
        this.pos.y = lowest - this.h - 1e-4;
      } else {
        let highest = -Infinity;
        for (const b of hits) highest = Math.max(highest, b.y + 1);
        this.pos.y = highest + 1e-4;
        this.onGround = true;
      }
      this.vel.y = 0;
      return;
    }

    if (delta > 0) {
      let edge = Infinity;
      for (const b of hits) edge = Math.min(edge, b[axis]);
      this.pos[axis] = edge - this.r - 1e-4;
    } else {
      let edge = -Infinity;
      for (const b of hits) edge = Math.max(edge, b[axis] + 1);
      this.pos[axis] = edge + this.r + 1e-4;
    }
    this.vel[axis] = 0;
  }

  inWater() {
    const head = this.world.get(
      Math.floor(this.pos.x),
      Math.floor(this.pos.y + 0.9),
      Math.floor(this.pos.z)
    );
    const feet = this.world.get(
      Math.floor(this.pos.x),
      Math.floor(this.pos.y + 0.1),
      Math.floor(this.pos.z)
    );
    return head === 7 || feet === 7;
  }

  update(dt, input, buffs) {
    const water = this.inWater();
    const speedMul = buffs && buffs.speed > 0 ? 1.45 : 1;
    let speed = water ? 3.4 : input.sprint ? 7.4 : 4.7;
    speed *= speedMul;

    const forward = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
    const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let vx = 0;
    let vz = 0;
    if (forward !== 0 || strafe !== 0) {
      const len = Math.hypot(forward, strafe);
      const f = forward / len;
      const s = strafe / len;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      vx = (-sin * f + cos * s) * speed;
      vz = (-cos * f - sin * s) * speed;
    }
    this.vel.x = vx;
    this.vel.z = vz;

    const jumpMul = buffs && buffs.jump > 0 ? 1.35 : 1;
    if (water) {
      this.vel.y += (input.jump ? 8 : -6) * dt;
      this.vel.y *= 0.9;
      this.vel.y = Math.max(-6, Math.min(5, this.vel.y));
    } else {
      if (input.jump && this.onGround) {
        this.vel.y = 8.6 * Math.sqrt(jumpMul);
        this.onGround = false;
      }
      this.vel.y -= 26 * dt;
      if (this.vel.y < -55) this.vel.y = -55;
    }

    const maxStep = Math.max(Math.abs(this.vel.x), Math.abs(this.vel.y), Math.abs(this.vel.z)) * dt;
    const steps = Math.max(1, Math.ceil(maxStep / 0.3));
    const sdt = dt / steps;
    this.groundedLast = this.onGround;
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      this.moveAxis('x', this.vel.x * sdt);
      this.moveAxis('z', this.vel.z * sdt);
      this.moveAxis('y', this.vel.y * sdt);
    }

    this.groundedLast = this.onGround;
    if (this.pos.y < -20) this.spawn();
  }
}
