// Draws the sheet music on a canvas that becomes a texture on the music
// stand. Notation comes from the note data; no scanned images are used.

import { parsePitch, pitchToKey, staffStep } from './notes.js';
import { signature, accidentalFor, prettyKey } from './keysig.js';

export const SHEET_W = 2048;
export const SHEET_H = 1400;

const INK = '#1d1a16';
const PENCIL = '#2f4a86';
const PLAYED = '#b0561c';
const PAPER = '#efe6d0';
const SYMBOL_FONT = '"Segoe UI Symbol", "Apple Symbols", "Noto Sans Symbols 2", "Noto Music", "DejaVu Sans", serif';
const HAND_FONT = 'Caveat, "Segoe Print", "Bradley Hand", cursive';

// Staff steps (E4 = 0) for key-signature accidentals on a treble staff.
const SHARP_STEPS = { F: 8, C: 5, G: 9, D: 6, A: 3, E: 7, B: 4 };
const FLAT_STEPS = { B: 4, E: 7, A: 3, D: 6, G: 2, C: 5, F: 1 };

const MAX_PER_SYSTEM = 14;

/** Smooth curve through points (Catmull-Rom converted to Bezier). */
function smoothPath(ctx, pts) {
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1],
    );
  }
}

/** A drawn treble clef. (x, gY) is the G line; s is the staff spacing. */
function drawTrebleClef(ctx, x, gY, s) {
  const pts = [
    [0.18, 0.1], [-0.05, -0.45], [-0.62, -0.05], [-0.35, 0.68], [0.35, 0.78],
    [0.82, 0.05], [0.45, -0.95], [-0.2, -1.9], [-0.4, -3.1], [0.1, -4.25],
    [0.48, -3.75], [0.25, -2.6], [0.02, -1.0], [0.1, 1.0], [0.2, 2.45],
    [-0.1, 3.0], [-0.55, 2.7],
  ].map(([px, py]) => [x + px * s, gY + py * s]);
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.19;
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(x - 0.42 * s, gY + 2.5 * s, s * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAccidental(ctx, type, x, y, s, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${Math.round(s * 1.9)}px ${SYMBOL_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyph = type > 0 ? '♯' : type < 0 ? '♭' : '♮';
  ctx.fillText(glyph, x, y + (type < 0 ? -s * 0.35 : 0));
  ctx.restore();
}

function drawArrow(ctx, x, y, up, s, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.12;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const h = s * 0.75;
  const tip = up ? y - h : y + h;
  const tail = up ? y + h : y - h;
  ctx.beginPath();
  ctx.moveTo(x, tail);
  ctx.lineTo(x, tip);
  ctx.moveTo(x - s * 0.32, tip + (up ? s * 0.35 : -s * 0.35));
  ctx.lineTo(x, tip);
  ctx.lineTo(x + s * 0.32, tip + (up ? s * 0.35 : -s * 0.35));
  ctx.stroke();
  ctx.restore();
}

function paper(ctx) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);
  // Soft vignette so the page reads as paper under lamp light.
  const g = ctx.createRadialGradient(SHEET_W * 0.5, SHEET_H * 0.45, SHEET_H * 0.3, SHEET_W * 0.5, SHEET_H * 0.5, SHEET_W * 0.75);
  g.addColorStop(0, 'rgba(255,250,235,0)');
  g.addColorStop(1, 'rgba(120,95,60,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SHEET_W, SHEET_H);
}

function cornerLabel(ctx, melody, keyName) {
  ctx.save();
  ctx.fillStyle = '#4c4337';
  ctx.textBaseline = 'top';
  ctx.font = 'italic 44px Georgia, "Times New Roman", serif';
  const title = melody ? melody.title : 'Free play';
  ctx.fillText(title, 90, 70, SHEET_W - 180);
  ctx.font = '34px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#6d6252';
  const parts = [];
  if (melody?.key) parts.push(`written in ${prettyKey(melody.key)}`);
  parts.push(`stand key: ${prettyKey(keyName)}`);
  ctx.fillText(parts.join('   ·   '), 90, 128);
  ctx.restore();
}

/**
 * Draw one staff system with notes.
 * notes: [{ name, index }], y: top line, left/right: x bounds.
 */
function drawSystem(ctx, { notes, top, left, right, s, keyName, showLetters, progress, allCount }) {
  const bottom = top + 4 * s;
  const yForStep = (step) => bottom - step * (s / 2);

  // Staff lines.
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(left, top + i * s);
    ctx.lineTo(right, top + i * s);
    ctx.stroke();
  }
  // Barlines at both ends.
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.moveTo(right, top);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  drawTrebleClef(ctx, left + s * 1.3, yForStep(2), s);

  // Key signature.
  const sig = signature(keyName);
  let x = left + s * 2.9;
  for (const L of sig.sharps) { drawAccidental(ctx, 1, x, yForStep(SHARP_STEPS[L]), s, INK); x += s * 0.95; }
  for (const L of sig.flats) { drawAccidental(ctx, -1, x, yForStep(FLAT_STEPS[L]), s, INK); x += s * 0.9; }

  const start = x + s * 1.6;
  const avail = right - start - s * 1.4;
  const gap = notes.length > 1 ? Math.min(s * 5, avail / (notes.length - 1)) : 0;
  const letterY = top - s * 2.9;

  notes.forEach((n, i) => {
    const p = parsePitch(n.name);
    const step = staffStep(n.name);
    const nx = notes.length > 1 ? start + i * gap : start + avail / 2;
    const ny = yForStep(step);
    const played = n.index < progress;
    const next = n.index === progress && progress < allCount && progress > 0;
    const color = played ? PLAYED : INK;

    if (next) {
      ctx.save();
      const glow = ctx.createRadialGradient(nx, ny, 0, nx, ny, s * 1.6);
      glow.addColorStop(0, 'rgba(255,190,90,0.55)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(nx - s * 2, ny - s * 2, s * 4, s * 4);
      ctx.restore();
    }

    // Ledger lines.
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, s * 0.07);
    for (let l = 10; l <= step; l += 2) {
      ctx.beginPath(); ctx.moveTo(nx - s * 0.95, yForStep(l)); ctx.lineTo(nx + s * 0.95, yForStep(l)); ctx.stroke();
    }
    for (let l = -2; l >= step; l -= 2) {
      ctx.beginPath(); ctx.moveTo(nx - s * 0.95, yForStep(l)); ctx.lineTo(nx + s * 0.95, yForStep(l)); ctx.stroke();
    }

    // Accidental when the written pitch differs from the key signature.
    if (p.accidental !== accidentalFor(p.letter, keyName)) {
      drawAccidental(ctx, p.accidental, nx - s * 1.45, ny, s, color);
    }

    // Notehead.
    ctx.save();
    ctx.fillStyle = color;
    ctx.translate(nx, ny);
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.62, s * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Stem: up below the middle line, down from it.
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.beginPath();
    if (step < 4) { ctx.moveTo(nx + s * 0.56, ny - s * 0.1); ctx.lineTo(nx + s * 0.56, ny - s * 3.4); }
    else { ctx.moveTo(nx - s * 0.56, ny + s * 0.1); ctx.lineTo(nx - s * 0.56, ny + s * 3.4); }
    ctx.stroke();

    // Handwritten key letter above the note.
    if (showLetters) {
      const how = pitchToKey(n.name, keyName);
      ctx.save();
      ctx.fillStyle = played ? PLAYED : PENCIL;
      ctx.font = `700 ${Math.round(s * 1.55)}px ${HAND_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const ly = Math.min(letterY, ny - s * 3.9);
      ctx.fillText(how ? how.key.toUpperCase() : '?', nx, ly);
      if (how && how.click) drawArrow(ctx, nx + s * 0.95, ly - s * 0.45, how.click > 0, s * 0.8, played ? PLAYED : PENCIL);
      ctx.restore();
    }
  });
}

function emptyMessage(ctx, s, keyName) {
  const top = SHEET_H * 0.52;
  ctx.save();
  ctx.globalAlpha = 0.35;
  drawSystem(ctx, {
    notes: [], top, left: 110, right: SHEET_W - 110, s, keyName, showLetters: false, progress: 0, allCount: 0,
  });
  ctx.restore();
  ctx.save();
  ctx.fillStyle = PENCIL;
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.round(s * 2.4)}px ${HAND_FONT}`;
  ctx.fillText('Melody not yet added', SHEET_W / 2, top - s * 2.2);
  ctx.restore();
}

/**
 * Create the sheet canvas.
 * draw({ melody, keyName, showLetters, progress }) repaints it.
 */
export function createSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = SHEET_W;
  canvas.height = SHEET_H;
  const ctx = canvas.getContext('2d');

  function draw({ melody, keyName, showLetters, progress = 0 }) {
    paper(ctx);
    cornerLabel(ctx, melody, keyName);

    const notes = (melody?.notes || []).map((name, index) => ({ name, index }));
    if (!notes.length) {
      emptyMessage(ctx, 48, keyName);
      return;
    }

    const systems = [];
    const per = Math.min(MAX_PER_SYSTEM, Math.ceil(notes.length / Math.ceil(notes.length / MAX_PER_SYSTEM)));
    for (let i = 0; i < notes.length; i += per) systems.push(notes.slice(i, i + per));

    // Staff spacing shrinks a little when there are several systems.
    const s = systems.length === 1 ? 50 : systems.length === 2 ? 40 : Math.max(24, 34 - systems.length * 2);
    const blockH = s * 12;
    const firstTop = systems.length === 1 ? SHEET_H * 0.5 : 200 + s * 4.5;
    const stride = systems.length === 1 ? 0 : Math.min(blockH, (SHEET_H - firstTop - s * 6) / (systems.length - 1));

    systems.forEach((sys, i) => drawSystem(ctx, {
      notes: sys,
      top: firstTop + i * stride,
      left: 100,
      right: SHEET_W - 100,
      s,
      keyName,
      showLetters,
      progress,
      allCount: notes.length,
    }));
  }

  return { canvas, draw };
}
