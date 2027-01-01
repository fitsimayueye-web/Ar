import * as RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { createPocketGeometry, isPointInPocket } from './pocket-geometry.js';
import { clampSpinPoint, applySpinToVelocity } from './spin-model.js';

export const FIXED_TIMESTEP = 1 / 120;

function roundSix(value) {
  return Math.round(value * 1e6) / 1e6;
}

function stableHash(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function createDeterministicPhysicsEngine({
  halfWidth = 1.778 / 2,
  halfLength = 3.569 / 2,
  ballRadius = 0.02625
} = {}) {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const pocketGeometry = createPocketGeometry({ halfWidth, halfLength, ballRadius });
  const balls = new Map();
  const sleepers = new Map();

  addCushionColliders(world, halfWidth, halfLength);

  async function addBall(id, { x = 0, y = 0.806, z = 0, active = true } = {}) {
    const rigidBodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setCanSleep(true)
      .setCcdEnabled(true);
    const rigidBody = world.createRigidBody(rigidBodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.ball(ballRadius)
      .setRestitution(0.88)
      .setFriction(0.075)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Multiply);
    world.createCollider(colliderDesc, rigidBody);
    balls.set(id, { rigidBody, active, initial: { x, y, z } });
    return rigidBody;
  }

  function setBallActive(id, active) {
    const entry = balls.get(id);
    if (entry) entry.active = active;
  }

  function applyShot(id, { direction, speed = 2.5, spinX = 0, spinY = 0 }) {
    const entry = balls.get(id);
    if (!entry?.active) return false;
    const spin = clampSpinPoint(spinX, spinY);
    const dirLength = Math.hypot(direction.x, direction.z);
    if (dirLength < 1e-8) return false;
    const nx = direction.x / dirLength;
    const nz = direction.z / dirLength;
    const velocity = applySpinToVelocity({
      velocityX: nx * speed,
      velocityZ: nz * speed,
      spinX: spin.spinX,
      spinY: spin.spinY,
      dt: FIXED_TIMESTEP
    });
    entry.rigidBody.setLinvel({ x: velocity.vx, y: 0, z: velocity.vz }, true);
    entry.rigidBody.wakeUp();
    return true;
  }

  function step(deltaSeconds = FIXED_TIMESTEP) {
    const elapsed = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : FIXED_TIMESTEP;
    const accumulator = elapsed;
    const steps = Math.max(1, Math.round(accumulator / FIXED_TIMESTEP));
    for (let index = 0; index < steps; index += 1) {
      world.timestep = FIXED_TIMESTEP;
      world.step();
      for (const [id, entry] of balls) {
        if (!entry.active) continue;
        const translation = entry.rigidBody.translation();
        const pocket = isPointInPocket(translation.x, translation.z, pocketGeometry);
        if (pocket) {
          entry.active = false;
          entry.rigidBody.setLinvel({ x: 0, y: -2.5, z: 0 }, true);
          entry.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
    }
  }

  function snapshot() {
    const snapshot = {};
    for (const [id, entry] of [...balls].sort(([a], [b]) => a.localeCompare(b))) {
      const translation = entry.rigidBody.translation();
      const velocity = entry.rigidBody.linvel();
      snapshot[id] = {
        active: entry.active,
        x: roundSix(translation.x),
        y: roundSix(translation.y),
        z: roundSix(translation.z),
        vx: roundSix(velocity.x),
        vy: roundSix(velocity.y),
        vz: roundSix(velocity.z)
      };
    }
    return snapshot;
  }

  function checksum() {
    return stableHash(JSON.stringify(snapshot()));
  }

  function restore(snapshot) {
    for (const [id, bodyState] of Object.entries(snapshot)) {
      const entry = balls.get(id);
      if (!entry) continue;
      entry.active = Boolean(bodyState.active);
      entry.rigidBody.setTranslation({ x: bodyState.x, y: bodyState.y, z: bodyState.z }, true);
      entry.rigidBody.setLinvel({ x: bodyState.vx, y: bodyState.vy, z: bodyState.vz }, true);
      entry.rigidBody.wakeUp();
      sleepers.set(id, !entry.rigidBody.isSleeping());
    }
  }

  function getBall(id) {
    const entry = balls.get(id);
    if (!entry) return null;
    const translation = entry.rigidBody.translation();
    const velocity = entry.rigidBody.linvel();
    return {
      id,
      active: entry.active,
      x: translation.x,
      y: translation.y,
      z: translation.z,
      vx: velocity.x,
      vy: velocity.y,
      vz: velocity.z
    };
  }

  function settle(maxSteps = 3600) {
    for (let index = 0; index < maxSteps; index += 1) {
      step(FIXED_TIMESTEP);
      if (areAllBallsSleeping()) return index + 1;
    }
    return maxSteps;
  }

  function areAllBallsSleeping() {
    for (const entry of balls.values()) {
      if (!entry.active) continue;
      const velocity = entry.rigidBody.linvel();
      if (Math.hypot(velocity.x, velocity.z) > 0.02 || !entry.rigidBody.isSleeping()) {
        return false;
      }
    }
    return true;
  }

  return {
    world,
    pocketGeometry,
    addBall,
    setBallActive,
    applyShot,
    step,
    snapshot,
    restore,
    checksum,
    getBall,
    settle,
    areAllBallsSleeping
  };
}

function addCushionColliders(world, halfWidth, halfLength) {
  const railHeight = 0.806;
  const railThickness = 0.045;
  const verticalRailLength = halfLength - 0.16;

  const rails = [
    { hx: halfWidth - 0.08, hy: 0.07, hz: railThickness, x: 0, z: -halfLength },
    { hx: halfWidth - 0.08, hy: 0.07, hz: railThickness, x: 0, z: halfLength },
    { hx: railThickness, hy: 0.07, hz: verticalRailLength, x: -halfWidth, z: 0 },
    { hx: railThickness, hy: 0.07, hz: verticalRailLength, x: halfWidth, z: 0 }
  ];

  for (const rail of rails) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()
      .setTranslation(rail.x, railHeight, rail.z));
    world.createCollider(RAPIER.ColliderDesc.cuboid(rail.hx, rail.hy, rail.hz)
      .setRestitution(0.78)
      .setFriction(0.04), body);
  }
}
