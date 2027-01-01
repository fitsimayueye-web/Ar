import { describe, expect, it } from 'vitest';
import { predictDualArrowShot } from '../../shared/physics/trajectory-predictor.js';

const options = {
  cuePos: { x: 0, z: 0.5 },
  dir: { x: 0, z: -1 },
  balls: [{ id: 'red-1', x: 0, z: -0.5, active: true }],
  ballRadius: 0.02625,
  halfWidth: 1.778 / 2,
  halfLength: 3.569 / 2
};

describe('smart dual-arrow trajectory', () => {
  it('returns exact ball and cue deflection arrows on a full-ball hit', () => {
    const result = predictDualArrowShot(options);
    expect(result.hitType).toBe('ball');
    expect(result.objectBallId).toBe('red-1');
    expect(result.objectArrowDir.z).toBeLessThan(0);
  });

  it('changes cue deflection with follow and draw spin', () => {
    const follow = predictDualArrowShot({ ...options, spinY: 0.72 });
    const draw = predictDualArrowShot({ ...options, spinY: -0.72 });
    expect(follow.cueDeflectArrowDir.z).not.toBe(draw.cueDeflectArrowDir.z);
  });

  it('returns cushion reflection for a rail-first shot', () => {
    const result = predictDualArrowShot({
      ...options,
      cuePos: { x: 0, z: 1.0 },
      dir: { x: 0, z: 1 },
      balls: []
    });
    expect(result.hitType).toBe('cushion');
    expect(result.cueDeflectArrowDir.z).toBeLessThan(0);
  });
});
