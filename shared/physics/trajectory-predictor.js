export function predictDualArrowShot({
  cuePos,
  dir,
  balls,
  ballRadius,
  halfWidth,
  halfLength,
  spinX = 0,
  spinY = 0,
  power01 = 0.5
}) {
  const combinedR = ballRadius * 2;
  const maxRayDist = Math.hypot(halfWidth * 2, halfLength * 2);
  const directionLength = Math.hypot(dir.x, dir.z);
  if (directionLength < 1e-8) {
    throw new Error('Trajectory direction must be non-zero');
  }
  dir = { x: dir.x / directionLength, z: dir.z / directionLength };

  let bestT = Infinity;
  let hitBall = null;
  for (const ball of balls) {
    if (!ball.active || ball.id === 'white') continue;
    const ox = cuePos.x - ball.x;
    const oz = cuePos.z - ball.z;
    const proj = ox * dir.x + oz * dir.z;
    const c = ox * ox + oz * oz - combinedR * combinedR;
    if (c > 0 && proj > 0) continue;
    const disc = proj * proj - c;
    if (disc < 0) continue;
    const t = -proj - Math.sqrt(disc);
    if (t >= 0 && t < bestT) {
      bestT = t;
      hitBall = ball;
    }
  }

  const tLeft = dir.x < -1e-6 ? (-(halfWidth - ballRadius) - cuePos.x) / dir.x : Infinity;
  const tRight = dir.x > 1e-6 ? ((halfWidth - ballRadius) - cuePos.x) / dir.x : Infinity;
  const tTop = dir.z < -1e-6 ? (-(halfLength - ballRadius) - cuePos.z) / dir.z : Infinity;
  const tBottom = dir.z > 1e-6 ? ((halfLength - ballRadius) - cuePos.z) / dir.z : Infinity;
  const cushionT = Math.min(tLeft, tRight, tTop, tBottom);

  if (!hitBall || cushionT < bestT) {
    const t = Math.min(Math.max(cushionT, 0), maxRayDist);
    const impact = { x: cuePos.x + dir.x * t, z: cuePos.z + dir.z * t };
    let nx = 0;
    let nz = 0;
    if (Math.abs(t - tLeft) < 1e-5) nx = 1;
    else if (Math.abs(t - tRight) < 1e-5) nx = -1;
    else if (Math.abs(t - tTop) < 1e-5) nz = 1;
    else nz = -1;

    const dot = dir.x * nx + dir.z * nz;
    let rx = dir.x - 2 * dot * nx;
    let rz = dir.z - 2 * dot * nz;
    const englishAngle = Math.max(-0.72, Math.min(0.72, spinX)) * 0.24 * (0.4 + 0.6 * power01);
    const cosA = Math.cos(englishAngle);
    const sinA = Math.sin(englishAngle);
    return {
      hitType: 'cushion',
      ghostCenter: impact,
      objectBallId: null,
      objectArrowDir: null,
      cueDeflectArrowDir: { x: rx * cosA - rz * sinA, z: rx * sinA + rz * cosA },
      cueDeflectLengthScale: 0.65,
      cutAngleDeg: 0
    };
  }

  const ghostCenter = { x: cuePos.x + dir.x * bestT, z: cuePos.z + dir.z * bestT };
  const ndx = hitBall.x - ghostCenter.x;
  const ndz = hitBall.z - ghostCenter.z;
  const nLen = Math.hypot(ndx, ndz) || 1;
  const objDir = { x: ndx / nLen, z: ndz / nLen };
  const dotForward = dir.x * objDir.x + dir.z * objDir.z;
  let tx = dir.x - dotForward * objDir.x;
  let tz = dir.z - dotForward * objDir.z;
  const tangentLength = Math.hypot(tx, tz);
  const tangent = tangentLength > 1e-4
    ? { x: tx / tangentLength, z: tz / tangentLength }
    : { x: 0, z: 0 };

  const safeSpinY = Math.max(-0.72, Math.min(0.72, spinY));
  const followFactor = safeSpinY * (0.65 + 0.35 * dotForward);
  const defX = tangent.x * (0.92 - Math.abs(safeSpinY) * 0.25) + objDir.x * followFactor;
  const defZ = tangent.z * (0.92 - Math.abs(safeSpinY) * 0.25) + objDir.z * followFactor;
  const defLength = Math.hypot(defX, defZ) || 1;

  return {
    hitType: 'ball',
    ghostCenter,
    objectBallId: hitBall.id,
    objectArrowDir: objDir,
    objectArrowLengthScale: Math.max(0.25, dotForward * (0.45 + 0.55 * power01)),
    cueDeflectArrowDir: { x: defX / defLength, z: defZ / defLength },
    cueDeflectLengthScale: Math.max(0.18, Math.min(1, (1 - dotForward) * 0.8 + Math.abs(safeSpinY) * 0.55)),
    cutAngleDeg: Math.acos(Math.min(1, Math.max(-1, dotForward))) * (180 / Math.PI)
  };
}
