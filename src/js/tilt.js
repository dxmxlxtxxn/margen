// Phone tilt → background parallax (the gyroscope plays the role of the mouse on desktop).
// iOS 13+ only gives orientation data after the visitor allows it, and the request must come
// from a tap — so we ask on the first tap anywhere (e.g. the tap that skips the intro).
export const tilt = { x: 0, y: 0, active: false };

const RANGE = 25; // degrees of tilt for a full -1…1 swing

export function initTilt() {
  if (!('DeviceOrientationEvent' in window)) return;

  let base = null; // the first reading becomes "neutral", however the phone is held

  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    // Map to the screen's axes in landscape too.
    const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let x = e.gamma;
    let y = e.beta;
    if (angle === 90) { x = e.beta; y = -e.gamma; }
    else if (angle === -90 || angle === 270) { x = -e.beta; y = e.gamma; }

    if (!base) base = { x, y };
    // Let the neutral point drift slowly, so a new holding position recenters itself.
    base.x += (x - base.x) * 0.002;
    base.y += (y - base.y) * 0.002;

    tilt.x = Math.max(-1, Math.min(1, (x - base.x) / RANGE));
    tilt.y = Math.max(-1, Math.min(1, (y - base.y) / RANGE));
    tilt.active = true;
  }

  const start = () => window.addEventListener('deviceorientation', onOrientation, { passive: true });

  const DOE = window.DeviceOrientationEvent;
  if (typeof DOE.requestPermission === 'function') {
    // iPhone / iPad: ask once, on the first tap.
    const ask = () => {
      DOE.requestPermission()
        .then((state) => { if (state === 'granted') start(); })
        .catch(() => {});
    };
    document.addEventListener('click', ask, { once: true, capture: true });
  } else {
    start();
  }
}
