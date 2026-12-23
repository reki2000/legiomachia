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
  // Ground point under screen position (sx, sy), relative to the point the camera looks at.
  // Taken from the rig's own angles, not the smoothed camera, so it depends on no lag; near and
  // above the horizon it stops at a few view distances, where a pixel would mean a kilometre.
  const under = (sx, sy) => {
    const W = dom.clientWidth, H = dom.clientHeight, t = Math.tan(rig.baseFov * Math.PI / 360);
    const u = (sx / W * 2 - 1) * t * W / H, v = (1 - sy / H * 2) * t;
    const cp = Math.cos(rig.pitch), sp = Math.sin(rig.pitch), h = sp * rig.dist + 1.5;
    const down = Math.max(sp - v * cp, h / (rig.dist * 4)), k = h / down;
    const ahead = k * (cp + v * sp) - cp * rig.dist, side = k * u; // from the look-at point, along the view and to the right
    const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw);
    return [fx * ahead - fz * side, fz * ahead + fx * side];
  };
  // shift the view so the ground that was at `from` now lies at `to`
  const drag = (from, to) => {
    rig.target.x = clamp(rig.target.x + from[0] - to[0], -450, 450);
    rig.target.z = clamp(rig.target.z + from[1] - to[1], -450, 450);
  };
  // touch: the ground sticks to the fingers. One finger drags it; two also pinch-zoom and
  // twist about the point between them. Touches are tracked by identifier; a drag hands
  // control to free mode.
  rig.touches = new Map();
  rig.pinch = null; // { d, a, x, y } last pinch distance / angle / midpoint
  const onTouch = e => {
    if (e.type === 'touchstart') for (const t of e.changedTouches) rig.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
    if (rig.touches.size) e.preventDefault();
    if (e.type === 'touchmove') {
      for (const t of e.changedTouches) {
        const p = rig.touches.get(t.identifier);
        if (!p) continue;
        if (rig.touches.size === 1) {
          if (rig.mode !== 'free') rig.setMode('free');
          drag(under(p.x, p.y), under(t.clientX, t.clientY));
        }
        p.x = t.clientX; p.y = t.clientY;
      }
      if (rig.touches.size === 2) {
        if (rig.mode !== 'free') rig.setMode('free');
        const [p, q] = [...rig.touches.values()];
        const d = Math.hypot(p.x - q.x, p.y - q.y) || 1;
        const a = Math.atan2(p.y - q.y, p.x - q.x), x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
        if (rig.pinch) {
          const held = under(rig.pinch.x, rig.pinch.y);
          rig.dist = clamp(rig.dist * rig.pinch.d / d, 4, Math.max(450, rig.overviewDist || 0));
          let da = a - rig.pinch.a;
          if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
          rig.yaw += da;
          drag(held, under(x, y));
        }
        rig.pinch = { d, a, x, y };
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
