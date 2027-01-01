export const MAX_SPIN = 0.72;

export function clampSpinPoint(spinX = 0, spinY = 0) {
  let x = Number.isFinite(spinX) ? spinX : 0;
  let y = Number.isFinite(spinY) ? spinY : 0;
  const magnitude = Math.hypot(x, y);
  if (magnitude > MAX_SPIN) {
    const scale = MAX_SPIN / magnitude;
    x *= scale;
    y *= scale;
  }
  return { spinX: x, spinY: y };
}

export function applySpinToVelocity({ velocityX, velocityZ, spinX, spinY, dt }) {
  const spin = clampSpinPoint(spinX, spinY);
  const speed = Math.hypot(velocityX, velocityZ);
  if (speed < 1e-8) return { vx: velocityX, vz: velocityZ };

  const fx = velocityX / speed;
  const fz = velocityZ / speed;
  const tx = -fz;
  const tz = fx;
  const rollingSpinWeight = Math.min(1, speed * 0.12);
  const side = spin.spinX * rollingSpinWeight;
  const longitudinal = spin.spinY * rollingSpinWeight;

  return {
    vx: velocityX + (tx * side + fx * longitudinal) * dt,
    vz: velocityZ + (tz * side + fz * longitudinal) * dt
  };
}

export function slidingToRolling({ slidingSpeed, ballRadius, angularSpeed = 0 }) {
  if (slidingSpeed <= 1e-5) {
    return { mode: 'rolling', linearSpeed: 0, angularSpeed: 0 };
  }
  const threshold = ballRadius * 0.8;
  const mode = slidingSpeed < threshold ? 'rolling' : 'sliding';
  return {
    mode,
    linearSpeed: slidingSpeed,
    angularSpeed: mode === 'rolling'
      ? slidingSpeed / Math.max(ballRadius, 1e-6)
      : angularSpeed
  };
}
