import { describe, expect, it } from 'vitest';
import { clampSpinPoint, slidingToRolling, applySpinToVelocity } from '../../shared/physics/spin-model.js';

describe('spin model', () => {
  it('clamps combined spin inside the 0.72 miscue circle', () => {
    const clamped = clampSpinPoint(0.72, 0.72);
    expect(Math.hypot(clamped.spinX, clamped.spinY)).toBeLessThanOrEqual(0.72);
  });

  it('applies follow and draw biases longitudinally', () => {
    const vx = 2;
    const vz = 0;
    const follow = applySpinToVelocity({ velocityX: vx, velocityZ: vz, spinX: 0, spinY: 0.72, dt: 1 / 120 });
    const draw = applySpinToVelocity({ velocityX: vx, velocityZ: vz, spinX: 0, spinY: -0.72, dt: 1 / 120 });
    expect(follow.vx).toBeGreaterThan(vx);
    expect(draw.vx).toBeLessThan(vx);
  });

  it('transitions from sliding to rolling', () => {
    expect(slidingToRolling({ slidingSpeed: 0.001, ballRadius: 0.02625 }).mode).toBe('rolling');
    expect(slidingToRolling({ slidingSpeed: 1, ballRadius: 0.02625 }).mode).toBe('sliding');
  });
});
