export const POCKET_NAMES = Object.freeze([
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
]);

export function createPocketGeometry({ halfWidth, halfLength, ballRadius }) {
  const mouthRadius = ballRadius * 1.82;
  const catcherDepth = ballRadius * 3.2;
  const jawAngle = Math.PI * 0.22;

  const pockets = [
    { id: POCKET_NAMES[0], x: -halfWidth, z: -halfLength, type: 'corner' },
    { id: POCKET_NAMES[1], x: 0, z: -halfLength, type: 'center' },
    { id: POCKET_NAMES[2], x: halfWidth, z: -halfLength, type: 'corner' },
    { id: POCKET_NAMES[3], x: -halfWidth, z: halfLength, type: 'corner' },
    { id: POCKET_NAMES[4], x: 0, z: halfLength, type: 'center' },
    { id: POCKET_NAMES[5], x: halfWidth, z: halfLength, type: 'corner' }
  ].map((pocket) => ({
    ...pocket,
    mouthRadius,
    catcherDepth,
    jawAngle
  }));

  const jaws = [];
  for (const pocket of pockets) {
    const sideSign = pocket.x === 0 ? 0 : Math.sign(pocket.x);
    const endSign = pocket.z === 0 ? 0 : Math.sign(pocket.z);

    if (pocket.type === 'corner') {
      jaws.push({
        pocketId: pocket.id,
        segment: 'horizontal',
        p1: { x: pocket.x - sideSign * mouthRadius * 0.8, z: pocket.z },
        p2: { x: pocket.x - sideSign * mouthRadius * 2.2, z: pocket.z - endSign * mouthRadius * 0.2 }
      });
      jaws.push({
        pocketId: pocket.id,
        segment: 'vertical',
        p1: { x: pocket.x, z: pocket.z - endSign * mouthRadius * 0.8 },
        p2: { x: pocket.x - sideSign * mouthRadius * 0.2, z: pocket.z - endSign * mouthRadius * 2.2 }
      });
    } else {
      jaws.push({
        pocketId: pocket.id,
        segment: 'left',
        p1: { x: pocket.x - mouthRadius * 1.15, z: pocket.z },
        p2: { x: pocket.x - mouthRadius * 2.25, z: pocket.z - endSign * mouthRadius * 0.25 }
      });
      jaws.push({
        pocketId: pocket.id,
        segment: 'right',
        p1: { x: pocket.x + mouthRadius * 1.15, z: pocket.z },
        p2: { x: pocket.x + mouthRadius * 2.25, z: pocket.z - endSign * mouthRadius * 0.25 }
      });
    }
  }

  return { pockets, jaws, catcherWalls: pockets.map((pocket) => ({
    pocketId: pocket.id,
    center: { x: pocket.x, z: pocket.z },
    radius: mouthRadius * 0.82,
    depth: catcherDepth
  })) };
}

export function isPointInPocket(x, z, geometry) {
  return geometry.pockets.find((pocket) => (
    Math.hypot(x - pocket.x, z - pocket.z) <= pocket.mouthRadius
  )) ?? null;
}
