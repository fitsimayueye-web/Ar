import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const indexHtml = await readFile(new URL('../../index.html', import.meta.url), 'utf8');

describe('world-locked AR source invariants', () => {
  it('updates the table from hit-test or anchors only, never from camera-forward placement', () => {
    expect(indexHtml).not.toContain('tableRoot.position.copy(this.camera.position)');
    expect(indexHtml).not.toContain('camera.position.add(camera.getWorldDirection');
    expect(indexHtml).toContain('tableRoot.position.set(p.x + this.arNudgeX');
    expect(indexHtml).toContain("this.tableRoot.position.copy(this.arLockedTransform.position)");
  });

  it('preserves and restores the locked transform while tracking is lost', () => {
    expect(indexHtml).toContain("this._setARTrackingState('LOST')");
    expect(indexHtml).toContain('this.arLockedTransform =');
    expect(indexHtml).toContain('this.tableRoot.rotation.copy(this.arLockedTransform.rotation)');
  });

  it('keeps cue aiming independent and applies the shot through the physics engine', () => {
    expect(indexHtml).toContain('const dirX = Math.sin(this.aimYaw)');
    expect(indexHtml).toContain('this.physics.applyCueShot(s)');
  });

  it('labels manual camera placement separately from real world-locked AR', () => {
    expect(indexHtml).toContain('โหมดกล้องกำหนดเอง — ไม่ใช่การล็อกโลกจริง');
    expect(indexHtml).toContain('อุปกรณ์นี้ยังไม่รองรับ WebXR AR จริง');
  });

  it('stops manual camera tracks and preserves tracking state cleanup', () => {
    expect(indexHtml).toContain('_stopManualCamera()');
    expect(indexHtml).toContain('track.stop()');
    expect(indexHtml).toContain('arLastPoseAt');
  });

  it('captures a locked transform at confirmation and does not use hit-test nudges while locked', () => {
    expect(indexHtml).toContain('this.arLockedTransform = {');
    expect(indexHtml).toContain('this.arNudgeX = 0');
    expect(indexHtml).toContain('this.arNudgeZ = 0');
    expect(indexHtml).toContain("this._setARTrackingState('SESSION_LOCK')");
  });

  it('uses device-camera ray aiming in AR and disables swipe cue aiming while locked', () => {
    expect(indexHtml).toContain('_updateARCameraAim()');
    expect(indexHtml).toContain('raycaster.setFromCamera(new THREE.Vector2(0, 0)');
    expect(indexHtml).toContain('if (this.screen === \'ar_playing\')');
  });
});
