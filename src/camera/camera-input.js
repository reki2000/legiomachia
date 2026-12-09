import { clamp } from '../util.js';

export function installCameraInput(rig, dom) {
  rig.rotating = false;
  window.addEventListener('keydown', e => { if (!e.target.closest || !e.target.closest('input,select')) rig.keys.add(e.code); });
  window.addEventListener('keyup', e => rig.keys.delete(e.code));
  window.addEventListener('blur', () => rig.keys.clear());
  dom.addEventListener('wheel', e => {
    e.preventDefault();
    if (rig.mode !== 'free') rig.setMode('free');
    rig.dist = clamp(rig.dist * Math.pow(1.0015, e.deltaY), 4, Math.max(450, rig.overviewDist || 0));
  }, { passive: false });
  dom.addEventListener('mousedown', e => {
    if (e.button === 1 || (e.button === 0 && e.altKey)) { rig.rotating = true; e.preventDefault(); }
  });
  window.addEventListener('mouseup', () => { rig.rotating = false; });
  window.addEventListener('mousemove', e => {
    if (!rig.rotating) return;
    if (rig.mode !== 'free') rig.setMode('free');
    rig.yaw -= e.movementX * 0.005;
    rig.pitch = clamp(rig.pitch + e.movementY * 0.004, 0.03, 1.45);
  });
  // touch: one finger pans along the camera's ground axes, two fingers pinch-zoom and
  // twist to yaw. Touches are tracked by identifier; a drag hands control to free mode.
  rig.touches = new Map();
  rig.pinch = null; // { d, a } last pinch distance / angle
  const onTouch = e => {
    if (e.type === 'touchstart') for (const t of e.changedTouches) rig.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
    if (rig.touches.size) e.preventDefault();
    if (e.type === 'touchmove') {
      for (const t of e.changedTouches) {
        const p = rig.touches.get(t.identifier);
        if (!p) continue;
        if (rig.touches.size === 1) {
          if (rig.mode !== 'free') rig.setMode('free');
          const dx = t.clientX - p.x, dy = t.clientY - p.y;
          const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw);
          const rx = -fz, rz = fx;
          const s = rig.dist * 0.0016;
          rig.target.x -= (rx * dx + fx * dy) * s;
          rig.target.z -= (rz * dx + fz * dy) * s;
          rig.target.x = clamp(rig.target.x, -450, 450); rig.target.z = clamp(rig.target.z, -450, 450);
        }
        p.x = t.clientX; p.y = t.clientY;
      }
      if (rig.touches.size === 2) {
        if (rig.mode !== 'free') rig.setMode('free');
        const [p, q] = [...rig.touches.values()];
        const d = Math.hypot(p.x - q.x, p.y - q.y) || 1;
        const a = Math.atan2(p.y - q.y, p.x - q.x);
        if (rig.pinch) {
          rig.dist = clamp(rig.dist * rig.pinch.d / d, 4, Math.max(450, rig.overviewDist || 0));
          let da = a - rig.pinch.a;
          if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
          rig.yaw += da;
        }
        rig.pinch = { d, a };
      }
    }
    if (e.type === 'touchend' || e.type === 'touchcancel') {
      for (const t of e.changedTouches) rig.touches.delete(t.identifier);
      if (rig.touches.size < 2) rig.pinch = null;
    }
  };
  dom.addEventListener('touchstart', onTouch, { passive: false });
  dom.addEventListener('touchmove', onTouch, { passive: false });
  dom.addEventListener('touchend', onTouch, { passive: false });
  dom.addEventListener('touchcancel', onTouch, { passive: false });
}
