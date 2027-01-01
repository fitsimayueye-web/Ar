import { describe, expect, it } from 'vitest';
import { createDeterministicPhysicsEngine, FIXED_TIMESTEP } from '../../shared/physics/physics-engine.js';

async function makeRun() {
  const engine = await createDeterministicPhysicsEngine();
  await engine.addBall('white', { x: 0, y: 0.806, z: 0.5 });
  await engine.addBall('red-1', { x: 0, y: 0.806, z: -0.5 });
  engine.applyShot('white', { direction: { x: 0, z: -1 }, speed: 3.0, spinX: 0.2, spinY: -0.3 });
  for (let index = 0; index < 360; index += 1) {
    engine.step(FIXED_TIMESTEP);
  }
  return engine;
}

describe('deterministic physics engine', () => {
  it('uses a fixed 1/120 second step', () => {
    expect(FIXED_TIMESTEP).toBe(1 / 120);
  });

  it('produces matching snapshots and checksums for identical shots', async () => {
    const first = await makeRun();
    const second = await makeRun();
    expect(second.checksum()).toBe(first.checksum());
    expect(second.snapshot()).toEqual(first.snapshot());
  });

  it('prevents a fast ball from crossing a close object ball with CCD', async () => {
    const engine = await createDeterministicPhysicsEngine();
    await engine.addBall('white', { x: 0, y: 0.806, z: 0.5 });
    await engine.addBall('red-1', { x: 0, y: 0.806, z: -0.4 });
    engine.applyShot('white', { direction: { x: 0, z: -1 }, speed: 18 });
    for (let index = 0; index < 30; index += 1) engine.step(FIXED_TIMESTEP);
    const cue = engine.getBall('white');
    const red = engine.getBall('red-1');
    expect(Math.hypot(cue.x - red.x, cue.z - red.z)).toBeGreaterThanOrEqual(0.050);
  });
});
