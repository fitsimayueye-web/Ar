import { describe, expect, it } from 'vitest';
import { createPocketGeometry, isPointInPocket } from '../../shared/physics/pocket-geometry.js';

describe('pocket geometry', () => {
  it('creates 6 pocket mouths and 12 angled jaw segments', () => {
    const geometry = createPocketGeometry({
      halfWidth: 1.778 / 2,
      halfLength: 3.569 / 2,
      ballRadius: 0.02625
    });

    expect(geometry.pockets).toHaveLength(6);
    expect(geometry.jaws).toHaveLength(12);
    expect(geometry.catcherWalls).toHaveLength(6);
  });

  it('detects corner and center pocket entry', () => {
    const geometry = createPocketGeometry({
      halfWidth: 1.778 / 2,
      halfLength: 3.569 / 2,
      ballRadius: 0.02625
    });

    expect(isPointInPocket(-0.889, -1.7845, geometry)?.type).toBe('corner');
    expect(isPointInPocket(0, -1.7845, geometry)?.type).toBe('center');
  });
});
