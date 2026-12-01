// Stylised violin and bow built from simple geometry.
//
// Local frame: strings run along z with the scroll toward -z, the top plate
// faces +y, and the G string is on the -x side. Units are metres.

import * as THREE from 'three';

const BODY_DEPTH = 0.03;
const BEVEL = 0.005;
export const TOP_Y = BODY_DEPTH + BEVEL; // top plate surface
const BRIDGE_Z = 0.03;
const BRIDGE_H = 0.033;
const NUT_Z = -0.305;
const FB_END_Z = -0.04;
const ARC = 12; // bridge arch: drop = ARC * x^2
const STRING_X_BRIDGE = [-0.0168, -0.0056, 0.0056, 0.0168];
const STRING_X_NUT = [-0.0084, -0.0028, 0.0028, 0.0084];
const STRING_RADIUS = [0.00085, 0.0007, 0.0006, 0.0005];
const STRING_COLOR = [0xc9b48a, 0xd6cdb8, 0xdcdcdc, 0xeeeeee];

/** Height of string i at the bridge. */
function bridgeY(i) {
  const x = STRING_X_BRIDGE[i];
  return TOP_Y + BRIDGE_H - ARC * x * x;
}

/** Bow tilt (rotation about z) that rests the bow on string i. */
export function bowAngle(i) {
  return Math.atan(-2 * ARC * STRING_X_BRIDGE[i]);
}

// Half outline of the body (right side), x and z in metres.
const OUTLINE = [
  [0, -0.178], [0.045, -0.173], [0.074, -0.156], [0.084, -0.127], [0.079, -0.094],
  [0.064, -0.068], [0.056, -0.042], [0.054, -0.016], [0.058, 0.012], [0.072, 0.036],
  [0.093, 0.064], [0.103, 0.099], [0.099, 0.139], [0.078, 0.166], [0.042, 0.178], [0, 0.181],
];

function outlinePoints(segments = 180) {
  const right = OUTLINE.map(([x, z]) => new THREE.Vector2(x, z));
  const left = OUTLINE.slice(1, -1).reverse().map(([x, z]) => new THREE.Vector2(-x, z));
  const curve = new THREE.SplineCurve([...right, ...left, right[0].clone()]);
  return curve.getPoints(segments);
}

function topTexture(points) {
  const W = 1024;
  const H = 1760;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const toPx = (p) => [((p.x + 0.105) / 0.21) * W, ((p.y + 0.182) / 0.364) * H];

  // Varnish: warm amber centre, darker edges.
  const grad = g.createRadialGradient(W / 2, H * 0.55, W * 0.1, W / 2, H * 0.5, W * 0.85);
  grad.addColorStop(0, '#b4672b');
  grad.addColorStop(0.55, '#8a4216');
  grad.addColorStop(1, '#4a1f0a');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // Spruce grain running the length of the top.
  for (let x = 0; x < W; x += 6 + Math.random() * 10) {
    g.strokeStyle = `rgba(60,25,8,${0.08 + Math.random() * 0.12})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + 6, H * 0.3, x - 6, H * 0.7, x + 3, H);
    g.stroke();
  }

  // Purfling: a dark line inset from the edge.
  g.save();
  g.strokeStyle = 'rgba(25,10,4,0.85)';
  g.lineWidth = 7;
  g.beginPath();
  points.forEach((p, i) => {
    const q = p.clone().multiplyScalar(0.94);
    q.y += 0.002;
    const [x, y] = toPx(q);
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  });
  g.closePath();
  g.stroke();
  g.restore();

  // f-holes.
  const fHole = (side) => {
    const s = side; // -1 left, +1 right
    const cx = W / 2 + s * W * 0.205;
    const top = H * 0.43;
    const bot = H * 0.66;
    g.save();
    g.strokeStyle = '#120703';
    g.fillStyle = '#120703';
    g.lineCap = 'round';
    g.lineWidth = 16;
    g.beginPath();
    g.moveTo(cx - s * 34, top);
    g.bezierCurveTo(cx + s * 30, top + 70, cx - s * 40, bot - 140, cx + s * 22, bot);
    g.stroke();
    g.beginPath(); g.arc(cx - s * 38, top - 6, 17, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(cx + s * 26, bot + 6, 19, 0, Math.PI * 2); g.fill();
    // Wings.
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(cx - s * 20, top + 90); g.lineTo(cx + s * 16, top + 80); g.stroke();
    g.beginPath(); g.moveTo(cx - s * 16, bot - 70); g.lineTo(cx + s * 20, bot - 78); g.stroke();
    g.restore();
  };
  fHole(-1);
  fHole(1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function scrollCurve(turns = 1.6, r0 = 0.019, r1 = 0.004) {
  const pts = [];
  const n = 60;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    const r = r0 + (r1 - r0) * t;
    pts.push(new THREE.Vector3(0, Math.sin(a) * r, -Math.cos(a) * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}

export function createViolin() {
  const group = new THREE.Group();
  group.name = 'violin';

  const varnish = new THREE.MeshStandardMaterial({ color: 0x5a2410, roughness: 0.38, metalness: 0.05 });
  // Lambert: ebony fittings stay dark instead of catching the lamp as a bright highlight.
  const ebony = new THREE.MeshLambertMaterial({ color: 0x15110f });
  const maple = new THREE.MeshStandardMaterial({ color: 0xd9b77e, roughness: 0.6 });

  // Body.
  const pts = outlinePoints();
  const shape = new THREE.Shape(pts);
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: BODY_DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.004, bevelSegments: 3, curveSegments: 1,
  });
  bodyGeo.rotateX(Math.PI / 2);
  bodyGeo.translate(0, BODY_DEPTH, 0);
  const body = new THREE.Mesh(bodyGeo, varnish);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Top plate with grain, purfling and f-holes painted on.
  const topGeo = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => p.clone().multiplyScalar(0.985))));
  const pos = topGeo.attributes.position;
  const uv = topGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + 0.105) / 0.21, 1 - (pos.getY(i) + 0.182) / 0.364);
  }
  topGeo.rotateX(Math.PI / 2);
  const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({
    map: topTexture(pts), roughness: 0.32, metalness: 0.04, side: THREE.DoubleSide,
  }));
  top.position.y = TOP_Y + 0.0006;
  top.receiveShadow = true;
  group.add(top);

  // Neck under the fingerboard.
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.135), varnish);
  neck.position.set(0, TOP_Y + 0.004, -0.178 - 0.06);
  group.add(neck);

  // Fingerboard: tapered ebony slab, wider toward the body.
  const fbLen = FB_END_Z - NUT_Z;
  const fbGeo = new THREE.BoxGeometry(1, 0.006, fbLen, 1, 1, 1);
  const fp = fbGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const z = fp.getZ(i); // -fbLen/2 (nut) .. +fbLen/2 (body end)
    const t = (z + fbLen / 2) / fbLen;
    fp.setX(i, Math.sign(fp.getX(i)) * (0.0122 + t * 0.009));
  }
  fbGeo.computeVertexNormals();
  const fingerboard = new THREE.Mesh(fbGeo, ebony);
  const fbMidZ = (FB_END_Z + NUT_Z) / 2;
  fingerboard.position.set(0, TOP_Y + 0.017, fbMidZ);
  fingerboard.rotation.x = -0.012;
  fingerboard.castShadow = true;
  group.add(fingerboard);
  const fbTopAt = (z) => TOP_Y + 0.02 + (z - fbMidZ) * 0.012;

  // Nut.
  const nut = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.004, 0.004), maple);
  nut.position.set(0, fbTopAt(NUT_Z) + 0.001, NUT_Z);
  group.add(nut);

  // Pegbox and pegs.
  const pegbox = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.075), varnish);
  pegbox.position.set(0, TOP_Y + 0.006, NUT_Z - 0.04);
  pegbox.rotation.x = -0.25;
  pegbox.castShadow = true;
  group.add(pegbox);
  const pegGeo = new THREE.CylinderGeometry(0.0032, 0.0042, 0.055, 10);
  pegGeo.rotateZ(Math.PI / 2);
  const headGeo = new THREE.BoxGeometry(0.004, 0.018, 0.014);
  [[-1, -0.022], [1, -0.034], [-1, -0.046], [1, -0.058]].forEach(([side, dz]) => {
    const peg = new THREE.Mesh(pegGeo, ebony);
    peg.position.set(side * 0.022, TOP_Y + 0.006 + dz * 0.25, NUT_Z + dz);
    group.add(peg);
    const head = new THREE.Mesh(headGeo, ebony);
    head.position.set(side * 0.049, peg.position.y, peg.position.z);
    group.add(head);
  });

  // Scroll: two spiral tubes side by side.
  const scrollGeo = new THREE.TubeGeometry(scrollCurve(), 80, 0.0055, 8, false);
  for (const sx of [-0.006, 0.006]) {
    const s = new THREE.Mesh(scrollGeo, varnish);
    s.position.set(sx, TOP_Y + 0.004, NUT_Z - 0.092);
    s.castShadow = true;
    group.add(s);
  }
  const scrollCore = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 16), varnish);
  scrollCore.rotation.z = Math.PI / 2;
  scrollCore.position.set(0, TOP_Y + 0.004, NUT_Z - 0.092);
  group.add(scrollCore);

  // Bridge with an arched top.
  const bShape = new THREE.Shape();
  bShape.moveTo(-0.021, 0);
  bShape.lineTo(-0.013, 0);
  bShape.lineTo(-0.009, 0.006);
  bShape.lineTo(0.009, 0.006);
  bShape.lineTo(0.013, 0);
  bShape.lineTo(0.021, 0);
  bShape.lineTo(0.0195, BRIDGE_H - ARC * 0.0195 * 0.0195);
  for (let x = 0.0195; x >= -0.0195; x -= 0.003) bShape.lineTo(x, BRIDGE_H - ARC * x * x);
  bShape.lineTo(-0.0195, BRIDGE_H - ARC * 0.0195 * 0.0195);
  bShape.closePath();
  const bridgeGeo = new THREE.ExtrudeGeometry(bShape, { depth: 0.0035, bevelEnabled: false });
  const bridge = new THREE.Mesh(bridgeGeo, maple);
  bridge.position.set(0, TOP_Y, BRIDGE_Z - 0.0018);
  bridge.castShadow = true;
  group.add(bridge);

  // Tailpiece.
  const tShape = new THREE.Shape();
  tShape.moveTo(-0.021, 0);
  tShape.lineTo(0.021, 0);
  tShape.quadraticCurveTo(0.017, 0.07, 0.009, 0.108);
  tShape.lineTo(-0.009, 0.108);
  tShape.quadraticCurveTo(-0.017, 0.07, -0.021, 0);
  const tailGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 });
  tailGeo.rotateX(Math.PI / 2);
  const tail = new THREE.Mesh(tailGeo, ebony);
  tail.position.set(0, TOP_Y + 0.016, 0.068);
  tail.castShadow = true;
  group.add(tail);

  // Chinrest on the lower bout, left of the tailpiece.
  const chin = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.012, 24), ebony);
  chin.scale.set(1, 1, 0.75);
  chin.position.set(-0.045, TOP_Y + 0.012, 0.148);
  group.add(chin);

  // End button.
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.005, 10, 8), ebony);
  button.position.set(0, BODY_DEPTH / 2, 0.184);
  group.add(button);

  // Strings: a vibrating segment (bridge to nut) and a short static segment
  // (bridge to tailpiece).
  const strings = [];
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: STRING_COLOR[i], roughness: 0.3, metalness: 0.8, emissive: 0x000000,
    });
    const a = new THREE.Vector3(STRING_X_BRIDGE[i], bridgeY(i) + STRING_RADIUS[i], BRIDGE_Z);
    const b = new THREE.Vector3(STRING_X_NUT[i], fbTopAt(NUT_Z) + 0.0035, NUT_Z);
    const len = a.distanceTo(b);
    const geo = new THREE.CylinderGeometry(STRING_RADIUS[i], STRING_RADIUS[i], len, 6, 24, true);
    const base = geo.attributes.position.array.slice();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(mesh);

    const c = new THREE.Vector3(STRING_X_BRIDGE[i] * 0.75, TOP_Y + 0.02, 0.07);
    const len2 = a.distanceTo(c);
    const geo2 = new THREE.CylinderGeometry(STRING_RADIUS[i], STRING_RADIUS[i], len2, 6, 1, true);
    const tailSeg = new THREE.Mesh(geo2, mat);
    tailSeg.position.copy(a).add(c).multiplyScalar(0.5);
    tailSeg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.clone().sub(a).normalize());
    group.add(tailSeg);

    strings.push({ mesh, geo, base, len, amp: 0, phase: Math.random() * 6 });
  }

  // Bow ---------------------------------------------------------------
  const BOW_LEN = 0.74;
  const bowPivot = new THREE.Group(); // sits at the contact point, tilted per string
  const bow = new THREE.Group(); // frog at x = 0, tip at x = -BOW_LEN
  bowPivot.add(bow);
  group.add(bowPivot);

  const stickMat = new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.4 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 1, side: THREE.DoubleSide });
  const stickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.01, 0.022, 0),
    new THREE.Vector3(-BOW_LEN * 0.3, 0.014, 0),
    new THREE.Vector3(-BOW_LEN * 0.65, 0.011, 0),
    new THREE.Vector3(-BOW_LEN + 0.01, 0.019, 0),
  ]);
  const stick = new THREE.Mesh(new THREE.TubeGeometry(stickCurve, 60, 0.0042, 8, false), stickMat);
  stick.castShadow = true;
  bow.add(stick);
  // Hair: a flat ribbon just below the stick.
  const hair = new THREE.Mesh(new THREE.PlaneGeometry(BOW_LEN - 0.03, 0.009), hairMat);
  hair.rotation.x = Math.PI / 2;
  hair.position.set(-(BOW_LEN - 0.03) / 2 - 0.005, 0.0012, 0);
  hair.castShadow = true;
  bow.add(hair);
  const frog = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.012), ebony);
  frog.position.set(0.01, 0.011, 0);
  bow.add(frog);
  const frogDot = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.013, 12), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.2 }));
  frogDot.rotation.x = Math.PI / 2;
  frogDot.position.set(0.012, 0.012, 0);
  bow.add(frogDot);
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0xb8a070, metalness: 0.8, roughness: 0.3 }));
  screw.rotation.z = Math.PI / 2;
  screw.position.set(0.042, 0.021, 0);
  bow.add(screw);
  const tipHead = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.008), new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.3 }));
  tipHead.position.set(-BOW_LEN + 0.004, 0.011, 0);
  bow.add(tipHead);

  const CONTACT_Z = BRIDGE_Z - 0.028; // between bridge and fingerboard
  const state = { string: 2, angle: bowAngle(2), pos: 0.5, active: null, lastBowed: 2 };

  function contactHeight(i) {
    // String height where the bow touches, slightly toward the fingerboard.
    const t = (BRIDGE_Z - CONTACT_Z) / (BRIDGE_Z - NUT_Z);
    const yb = bridgeY(i);
    const yn = fbTopAt(NUT_Z) + 0.0035;
    return yb + (yn - yb) * t + STRING_RADIUS[i];
  }

  function placeBow() {
    const i = state.string;
    const t = (BRIDGE_Z - CONTACT_Z) / (BRIDGE_Z - NUT_Z);
    const x = STRING_X_BRIDGE[i] + (STRING_X_NUT[i] - STRING_X_BRIDGE[i]) * t;
    bowPivot.position.set(x, contactHeight(i), CONTACT_Z);
    bowPivot.rotation.set(0, 0, state.angle);
    // pos 0 = frog at the string, 1 = tip at the string.
    bow.position.x = 0.06 + state.pos * (BOW_LEN - 0.12);
  }
  placeBow();

  return {
    group,
    /** Move the bow: pos 0..1 along the bow, string index the bow rests on. */
    setBow(pos, stringIndex) {
      state.pos = pos;
      if (stringIndex !== null && stringIndex !== undefined) state.string = stringIndex;
    },
    /** Start or stop a string vibrating. */
    setActiveString(i) {
      state.active = i;
    },
    update(dt, time, { reducedMotion = false, speed = 0 } = {}) {
      // Ease the bow tilt toward the target string.
      const target = bowAngle(state.string);
      state.angle += (target - state.angle) * Math.min(1, dt * 14);
      placeBow();

      strings.forEach((s, i) => {
        const goal = state.active === i ? (reducedMotion ? 0.00035 : 0.0005 + speed * 0.0009) : 0;
        s.amp += (goal - s.amp) * Math.min(1, dt * (goal > s.amp ? 30 : 6));
        const p = s.geo.attributes.position;
        if (s.amp < 0.00002 && !s.dirty) return;
        s.dirty = s.amp >= 0.00002;
        const w = Math.sin(time * 95 + s.phase) * s.amp;
        for (let k = 0; k < p.count; k++) {
          const y = s.base[k * 3 + 1];
          const u = y / s.len + 0.5; // 0..1 along the string
          p.setX(k, s.base[k * 3] + Math.sin(Math.PI * u) * w);
          p.setZ(k, s.base[k * 3 + 2] + Math.sin(Math.PI * u) * w * 0.4);
        }
        p.needsUpdate = true;
        s.mesh.material.emissive.setHex(state.active === i ? 0x2a1c08 : 0x000000);
      });
    },
  };
}
