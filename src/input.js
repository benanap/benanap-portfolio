// Keyboard and mouse input for playing the violin.
//
// Left hand: hold a note key. Right hand: move the mouse across the strings
// to bow. A stroke starts when the bow moves while a key is held, and the
// pitch locks at that moment. Before a stroke, a left click lowers the next
// note by a semitone and a right click raises it. Keyboard-only bowing:
// hold Space and press the left or right arrow.

import { KEY_MAP, CODE_MAP, keyToMidi } from './notes.js';

const START_SPEED = 0.12; // bow lengths per second needed to start a stroke
const STOP_AFTER_MS = 170; // stroke ends when the bow stops this long
const MIN_STROKE_MS = 120; // ignore direction flips faster than this
const KEYBOARD_BOW_SPEED = 0.85; // bow lengths per second for Space + arrows

function isTypingTarget(el) {
  return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function isControl(el) {
  return el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'SUMMARY' || el.getAttribute?.('role') === 'button');
}

/** True when a click lands on a real control (button, link...), not the room. */
function onControl(e) {
  return !!e.target?.closest?.('button, a, summary, input, select, textarea, [role="button"]');
}

export class Input {
  /**
   * @param {object} o
   * @param {HTMLElement} o.surface element that receives clicks (the room; controls inside are ignored)
   * @param {() => string} o.getKey current key signature name
   * @param {() => boolean} o.isActive false while a panel or the menu is open
   * @param {(s: object) => void} o.onStrokeStart called with { key, midi, string }
   * @param {() => void} o.onStrokeEnd
   * @param {(pos: number, speed: number) => void} o.onBow bow position 0-1 and speed 0-1
   * @param {(mod: number) => void} o.onModifier pending click modifier changed
   * @param {(key: string|null) => void} o.onHeld most recent held note key changed
   * @param {(delta: number) => void} o.onKeyStep [ or ] pressed
   * @param {() => void} o.onGesture any user gesture (used to unlock audio)
   */
  constructor(o) {
    this.o = o;
    this.held = [];
    this.modifier = 0;
    this.stroke = null;
    this.bowPos = 0.5;
    this.speed = 0;
    this.lastMove = 0;
    this.lastX = null;
    this.spaceHeld = false;
    this.arrows = new Set();
    this.moving = false;

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onContextMenu = (e) => { if (!onControl(e)) e.preventDefault(); };
    this.onBlur = () => this.reset();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('blur', this.onBlur);
    o.surface.addEventListener('pointerdown', this.onPointerDown);
    o.surface.addEventListener('contextmenu', this.onContextMenu);
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('blur', this.onBlur);
    this.o.surface.removeEventListener('pointerdown', this.onPointerDown);
    this.o.surface.removeEventListener('contextmenu', this.onContextMenu);
  }

  get heldKey() {
    return this.held.length ? this.held[this.held.length - 1] : null;
  }

  /** Stop everything, for example when a panel opens. */
  reset() {
    this.endStroke();
    this.held = [];
    this.spaceHeld = false;
    this.arrows.clear();
    this.setModifier(0);
    this.o.onHeld(null);
  }

  setModifier(m) {
    if (m === this.modifier) return;
    this.modifier = m;
    this.o.onModifier(m);
  }

  noteKeyFrom(e) {
    const byKey = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if (KEY_MAP[byKey]) return byKey;
    return CODE_MAP[e.code] || null;
  }

  onKeyDown(e) {
    if (!this.o.isActive()) return;
    if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;

    if (e.key === '[' || e.key === ']' || e.code === 'BracketLeft' || e.code === 'BracketRight') {
      e.preventDefault();
      if (!e.repeat) this.o.onKeyStep(e.key === '[' || e.code === 'BracketLeft' ? -1 : 1);
      return;
    }

    const key = this.noteKeyFrom(e);
    if (key) {
      e.preventDefault();
      this.o.onGesture();
      if (e.repeat) return;
      this.held = this.held.filter((k) => k !== key);
      this.held.push(key);
      this.o.onHeld(this.heldKey);
      return;
    }

    if (e.code === 'Space' || e.key === ' ') {
      if (isControl(e.target)) return; // let Space press focused buttons
      e.preventDefault();
      this.o.onGesture();
      this.spaceHeld = true;
      return;
    }

    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && this.spaceHeld) {
      e.preventDefault();
      this.arrows.add(e.key);
    }
  }

  onKeyUp(e) {
    const key = this.noteKeyFrom(e);
    if (key) {
      this.held = this.held.filter((k) => k !== key);
      if (this.stroke && this.stroke.key === key) this.endStroke();
      this.o.onHeld(this.heldKey);
      return;
    }
    if (e.code === 'Space' || e.key === ' ') {
      this.spaceHeld = false;
      this.arrows.clear();
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.arrows.delete(e.key);
  }

  onPointerDown(e) {
    if (!this.o.isActive() || onControl(e)) return;
    this.o.onGesture();
    if (this.stroke) return; // clicks during a stroke do nothing
    if (e.button === 0) this.setModifier(Math.max(-1, this.modifier - 1));
    else if (e.button === 2) this.setModifier(Math.min(1, this.modifier + 1));
  }

  onPointerMove(e) {
    const x = e.clientX;
    if (this.lastX === null || !this.o.isActive()) {
      this.lastX = x;
      return;
    }
    const dxPx = x - this.lastX;
    this.lastX = x;
    if (dxPx === 0) return;
    // A full bow is roughly 45% of the window width.
    const bowLength = Math.max(320, window.innerWidth * 0.45);
    this.motion(dxPx / bowLength, performance.now());
  }

  /** Move the bow by `delta` bow lengths. */
  motion(delta, now) {
    const dt = Math.max(1, now - (this.lastMoveAt || now - 16)) / 1000;
    this.lastMoveAt = now;
    this.lastMove = now;
    const instant = Math.abs(delta) / Math.min(dt, 0.1);
    this.speed = this.speed * 0.6 + instant * 0.4;
    this.bowPos = Math.max(0, Math.min(1, this.bowPos + delta));
    const dir = Math.sign(delta);

    if (this.stroke && dir !== 0 && dir !== this.stroke.dir && now - this.stroke.start > MIN_STROKE_MS) {
      // Bow change: a new stroke on whatever key is held now.
      this.endStroke();
    }
    if (!this.stroke && this.heldKey && this.speed > START_SPEED) {
      this.startStroke(dir || 1, now);
    }
    this.emitBow();
  }

  startStroke(dir, now) {
    const key = this.heldKey;
    const midi = keyToMidi(key, this.o.getKey(), this.modifier);
    if (midi === null) return;
    this.stroke = { key, midi, dir, start: now };
    this.o.onStrokeStart({ key, midi, modifier: this.modifier });
  }

  endStroke() {
    if (!this.stroke) return;
    this.stroke = null;
    this.setModifier(0); // a click applies to one stroke
    this.o.onStrokeEnd();
  }

  emitBow() {
    this.o.onBow(this.bowPos, Math.min(1, this.speed / 1.6));
  }

  /** Call once per animation frame. */
  update(now, dtSeconds) {
    if (!this.o.isActive()) return;
    if (this.spaceHeld && this.arrows.size) {
      const dir = this.arrows.has('ArrowRight') && !this.arrows.has('ArrowLeft') ? 1
        : this.arrows.has('ArrowLeft') && !this.arrows.has('ArrowRight') ? -1 : 0;
      if (dir) {
        // At the end of the bow the stroke holds (quietly) until the
        // player presses the other arrow.
        let d = dir;
        if ((dir > 0 && this.bowPos >= 1) || (dir < 0 && this.bowPos <= 0)) d = 0;
        if (d) this.motion(d * KEYBOARD_BOW_SPEED * Math.min(dtSeconds, 0.05), now);
        else this.lastMove = now;
      }
    }
    if (now - this.lastMove > 40) {
      this.speed *= Math.exp(-dtSeconds * 10);
      this.emitBow();
    }
    if (this.stroke && now - this.lastMove > STOP_AFTER_MS) this.endStroke();
  }
}
