// The reveal overlay: soft glowing particles, slow coloured light rings that
// travel around the screen edge (one per melody note, tinted by pitch), and
// a fade-in. With reduced motion it is a plain fade. The panel inside is a
// modal dialog with a focus trap; Escape or the Close button closes it.

const COUNTS = { subtle: 30, normal: 70, strong: 130 };
const RING_ALPHA = { subtle: 0.45, normal: 0.75, strong: 1 };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function glowSprite(hue, size, ring) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  if (ring) {
    grad.addColorStop(0, `hsla(${hue},90%,70%,0)`);
    grad.addColorStop(0.55, `hsla(${hue},90%,70%,0.05)`);
    grad.addColorStop(0.72, `hsla(${hue},95%,75%,0.85)`);
    grad.addColorStop(0.8, `hsla(${hue},95%,70%,0.35)`);
    grad.addColorStop(1, `hsla(${hue},90%,60%,0)`);
  } else {
    grad.addColorStop(0, `hsla(${hue},100%,92%,1)`);
    grad.addColorStop(0.25, `hsla(${hue},90%,70%,0.55)`);
    grad.addColorStop(1, `hsla(${hue},90%,60%,0)`);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

/** Point at distance d along the screen-edge loop, inset by `m`. */
function edgePoint(d, w, h, m) {
  const iw = w - 2 * m;
  const ih = h - 2 * m;
  const p = 2 * (iw + ih);
  let s = ((d % p) + p) % p;
  if (s < iw) return [m + s, m];
  s -= iw;
  if (s < ih) return [w - m, m + s];
  s -= ih;
  if (s < iw) return [w - m - s, h - m];
  s -= iw;
  return [m, h - m - s];
}

export function createReveal({ appRoot, isReducedMotion, intensity = 'normal' }) {
  const overlay = document.createElement('div');
  overlay.className = 'reveal';
  overlay.hidden = true;

  const fx = document.createElement('canvas');
  fx.className = 'reveal-fx';
  fx.setAttribute('aria-hidden', 'true');
  const scrim = document.createElement('div');
  scrim.className = 'reveal-scrim';

  const dialog = document.createElement('div');
  dialog.className = 'reveal-dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'reveal-close';
  close.textContent = 'Close';
  close.setAttribute('aria-label', 'Close panel');

  const body = document.createElement('div');
  body.className = 'reveal-body';

  dialog.append(close, body);
  overlay.append(fx, scrim, dialog);
  document.body.appendChild(overlay);

  let open = false;
  let returnFocus = null;
  let raf = 0;
  let particles = [];
  let rings = [];
  let sprites = new Map();
  let onCloseCb = null;
  let start = 0;

  function sprite(hue, size, ring) {
    const k = `${hue}-${size}-${ring}`;
    if (!sprites.has(k)) sprites.set(k, glowSprite(hue, size, ring));
    return sprites.get(k);
  }

  function setupFx(hues) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.width = Math.floor(window.innerWidth * dpr);
    fx.height = Math.floor(window.innerHeight * dpr);
    const n = COUNTS[intensity] ?? COUNTS.normal;
    const palette = hues.length ? hues : [35, 200, 285];
    particles = Array.from({ length: n }, () => ({
      x: Math.random() * fx.width,
      y: Math.random() * fx.height,
      r: (3 + Math.random() * 9) * dpr,
      vy: -(6 + Math.random() * 18) * dpr,
      vx: (Math.random() - 0.5) * 8 * dpr,
      phase: Math.random() * Math.PI * 2,
      hue: palette[Math.floor(Math.random() * palette.length)] + (Math.random() - 0.5) * 20,
    }));
    const ringHues = hues.length ? hues.slice(0, 12) : palette;
    rings = ringHues.map((hue, i) => ({ hue: Math.round(hue), offset: i / ringHues.length }));
  }

  function frame(now) {
    if (!open) return;
    const g = fx.getContext('2d');
    const t = (now - start) / 1000;
    const w = fx.width;
    const h = fx.height;
    const dpr = w / window.innerWidth;
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const ease = Math.min(1, t / 1.6);

    for (const p of particles) {
      p.x += p.vx / 60;
      p.y += p.vy / 60;
      if (p.y < -20) { p.y = h + 20; p.x = Math.random() * w; }
      const tw = 0.45 + 0.55 * Math.sin(t * 1.3 + p.phase);
      g.globalAlpha = ease * tw * 0.8;
      const s = sprite(Math.round(p.hue / 10) * 10, 64, false);
      g.drawImage(s, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4);
    }

    const margin = 26 * dpr;
    const perimeter = 2 * (w + h - 4 * margin);
    const ringA = RING_ALPHA[intensity] ?? RING_ALPHA.normal;
    for (const r of rings) {
      const d = (r.offset + t / 22) * perimeter;
      const [x, y] = edgePoint(d, w, h, margin);
      const size = (90 + 30 * Math.sin(t * 0.8 + r.offset * 6)) * dpr;
      g.globalAlpha = ease * ringA;
      g.drawImage(sprite(r.hue, 128, true), x - size / 2, y - size / 2, size, size);
      g.globalAlpha = ease * ringA * 0.5;
      g.drawImage(sprite(r.hue, 64, false), x - size / 3, y - size / 3, size / 1.5, size / 1.5);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    raf = requestAnimationFrame(frame);
  }

  function focusables() {
    return [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => !el.hidden && el.offsetParent !== null);
  }

  function onKey(e) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      hide();
      return;
    }
    if (e.key === 'Tab') {
      const items = focusables();
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function show(content, { labelId, hues = [] } = {}) {
    body.replaceChildren(content);
    if (labelId) dialog.setAttribute('aria-labelledby', labelId);
    else dialog.removeAttribute('aria-labelledby');
    returnFocus = document.activeElement;
    open = true;
    overlay.hidden = false;
    appRoot.inert = true;
    document.body.classList.add('reveal-open');
    const reduced = isReducedMotion();
    overlay.classList.toggle('reduced', reduced);
    // Force a frame so the fade-in transition runs.
    requestAnimationFrame(() => overlay.classList.add('shown'));
    if (!reduced) {
      setupFx(hues);
      start = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    } else {
      fx.getContext('2d').clearRect(0, 0, fx.width, fx.height);
    }
    body.scrollTop = 0;
    const heading = body.querySelector('h2');
    (heading || close).focus({ preventScroll: true });
  }

  function hide() {
    if (!open) return;
    open = false;
    cancelAnimationFrame(raf);
    overlay.classList.remove('shown');
    const done = () => {
      if (open) return;
      overlay.hidden = true;
      body.replaceChildren();
    };
    if (isReducedMotion()) done(); else setTimeout(done, 350);
    appRoot.inert = false;
    document.body.classList.remove('reveal-open');
    if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
    if (onCloseCb) onCloseCb();
  }

  close.addEventListener('click', hide);
  scrim.addEventListener('click', hide);
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => {
    if (open && !isReducedMotion()) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      fx.width = Math.floor(window.innerWidth * dpr);
      fx.height = Math.floor(window.innerHeight * dpr);
    }
  });

  return {
    show,
    hide,
    isOpen: () => open,
    onClose(cb) { onCloseCb = cb; },
    setIntensity(v) { intensity = v; },
  };
}
