// The practice room: floor, walls, a window onto a simplified Boston skyline,
// a desk lamp, a music stand with the sheet music, and the violin.

import * as THREE from 'three';
import { createViolin } from './violin.js';

const CAMERA_POS = new THREE.Vector3(0.0, 1.5, 0.46);
const CAMERA_TARGET = new THREE.Vector3(0.06, 1.06, -0.62);
const STAND_TARGET = new THREE.Vector3(0.15, 1.15, -0.8);

function canvasTexture(w, h, paint, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 8;
  return t;
}

// Seeded random so the room looks the same on every visit.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function woodFloorTexture() {
  const rand = rng(7);
  return canvasTexture(1024, 1024, (g, w, h) => {
    const planks = 6;
    const pw = w / planks;
    for (let i = 0; i < planks; i++) {
      let y = -rand() * h;
      while (y < h) {
        const len = h * (0.45 + rand() * 0.5);
        const l = 18 + rand() * 9;
        g.fillStyle = `hsl(${22 + rand() * 6}, ${38 + rand() * 10}%, ${l}%)`;
        g.fillRect(i * pw, y, pw, len);
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(20,10,4,${0.12 + rand() * 0.18})`;
          g.lineWidth = 1 + rand() * 2;
          const x = i * pw + rand() * pw;
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(x + 6, y + len * 0.3, x - 6, y + len * 0.6, x + 2, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(8,4,2,0.85)';
        g.fillRect(i * pw, y + len - 2, pw, 3);
        y += len;
      }
      g.fillStyle = 'rgba(8,4,2,0.9)';
      g.fillRect(i * pw, 0, 3, h);
    }
  }, { repeat: [2.5, 2.5] });
}

function wallTexture() {
  const rand = rng(11);
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#3b3f4a';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.035})`;
      g.fillRect(rand() * w, rand() * h, 2, 2);
    }
  }, { repeat: [4, 2] });
}

function skylineTexture() {
  const rand = rng(1630);
  return canvasTexture(2048, 1024, (g, w, h) => {
    // Night sky with a warm city glow at the horizon.
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#060a1c');
    sky.addColorStop(0.55, '#141a3a');
    sky.addColorStop(0.82, '#3a2c4a');
    sky.addColorStop(1, '#6b4636');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,240,${0.2 + rand() * 0.6})`;
      const r = rand() * 1.6 + 0.4;
      g.beginPath();
      g.arc(rand() * w, rand() * h * 0.5, r, 0, Math.PI * 2);
      g.fill();
    }
    // Moon.
    const mg = g.createRadialGradient(1640, 190, 10, 1640, 190, 120);
    mg.addColorStop(0, 'rgba(255,248,225,1)');
    mg.addColorStop(0.3, 'rgba(255,240,210,0.9)');
    mg.addColorStop(0.32, 'rgba(255,240,210,0.25)');
    mg.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = mg;
    g.fillRect(1500, 50, 300, 300);

    const base = h;
    const building = (x, bw, bh, color, opts = {}) => {
      g.fillStyle = color;
      g.beginPath();
      if (opts.slant) {
        g.moveTo(x, base);
        g.lineTo(x, base - bh + opts.slant);
        g.lineTo(x + bw, base - bh);
        g.lineTo(x + bw, base);
      } else {
        g.rect(x, base - bh, bw, bh);
      }
      g.fill();
      if (opts.spire) {
        g.fillRect(x + bw / 2 - 3, base - bh - opts.spire, 6, opts.spire);
        g.fillStyle = 'rgba(255,60,50,0.9)';
        g.beginPath();
        g.arc(x + bw / 2, base - bh - opts.spire, 4, 0, Math.PI * 2);
        g.fill();
      }
      // Warm windows.
      const cols = Math.max(2, Math.floor(bw / 16));
      const rows = Math.floor((bh - 20) / 20);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rand() > (opts.lit ?? 0.35)) continue;
          const warm = rand();
          g.fillStyle = warm < 0.75 ? `rgba(255,${190 + rand() * 40},${110 + rand() * 50},${0.55 + rand() * 0.4})`
            : `rgba(200,220,255,${0.3 + rand() * 0.3})`;
          g.fillRect(x + 6 + c * (bw - 8) / cols, base - bh + 14 + r * 20, 6, 9);
        }
      }
    };

    // Far layer.
    for (let x = -20; x < w; x += 40 + rand() * 50) {
      building(x, 40 + rand() * 70, 120 + rand() * 180, '#1a1b2c', { lit: 0.22 });
    }
    // Landmarks: a tall tower with an antenna, a slim glass tower with a
    // slanted top, and the gold dome on the hill.
    building(560, 120, 600, '#1c1e30', { spire: 120, lit: 0.3 });
    building(860, 95, 640, '#22304a', { slant: 30, lit: 0.12 });
    g.fillStyle = '#9a7a3a';
    g.beginPath();
    g.arc(1360, base - 300, 46, Math.PI, 0);
    g.fill();
    g.fillRect(1354, base - 372, 12, 30);
    building(1290, 140, 300, '#2a2433', { lit: 0.5 });
    // Near layer: brownstones.
    for (let x = -10; x < w; x += 70 + rand() * 40) {
      building(x, 70 + rand() * 30, 90 + rand() * 90, '#120f16', { lit: 0.5 });
    }
  });
}

function addBox(parent, size, pos, mat, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function buildRoom(scene) {
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.7 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.6 });

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshStandardMaterial({ map: woodFloorTexture(), roughness: 0.55, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -1;
  floor.receiveShadow = true;
  scene.add(floor);

  // Rug under the stand.
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 48),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(512, 512, (g, w, h) => {
        g.fillStyle = '#3d2430';
        g.fillRect(0, 0, w, h);
        for (let r = 250; r > 0; r -= 26) {
          g.strokeStyle = r % 52 ? 'rgba(160,110,80,0.35)' : 'rgba(30,20,40,0.5)';
          g.lineWidth = 8;
          g.beginPath();
          g.arc(w / 2, h / 2, r, 0, Math.PI * 2);
          g.stroke();
        }
      }),
      roughness: 1,
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.scale.set(1.3, 1, 1);
  rug.position.set(0.1, 0.003, -1.0);
  rug.receiveShadow = true;
  scene.add(rug);

  const W = 5;
  const BACK = -3.1;
  const H = 2.8;
  // Back wall with a window opening.
  const win = { x0: -1.95, x1: -0.35, y0: 0.95, y1: 2.25 };
  const back = new THREE.Group();
  addBox(back, [win.x0 + W / 2, H, 0.1], [(-W / 2 + win.x0) / 2, H / 2, BACK], wallMat);
  addBox(back, [W / 2 - win.x1, H, 0.1], [(W / 2 + win.x1) / 2, H / 2, BACK], wallMat);
  addBox(back, [win.x1 - win.x0, win.y0, 0.1], [(win.x0 + win.x1) / 2, win.y0 / 2, BACK], wallMat);
  addBox(back, [win.x1 - win.x0, H - win.y1, 0.1], [(win.x0 + win.x1) / 2, (H + win.y1) / 2, BACK], wallMat);
  scene.add(back);

  // Window frame, mullions and sill.
  const wx = (win.x0 + win.x1) / 2;
  const wy = (win.y0 + win.y1) / 2;
  const ww = win.x1 - win.x0;
  const wh = win.y1 - win.y0;
  addBox(scene, [ww + 0.12, 0.06, 0.16], [wx, win.y0 - 0.02, BACK + 0.06], frameMat);
  addBox(scene, [ww + 0.12, 0.06, 0.12], [wx, win.y1 + 0.03, BACK + 0.02], frameMat);
  addBox(scene, [0.06, wh + 0.1, 0.12], [win.x0 - 0.03, wy, BACK + 0.02], frameMat);
  addBox(scene, [0.06, wh + 0.1, 0.12], [win.x1 + 0.03, wy, BACK + 0.02], frameMat);
  addBox(scene, [0.035, wh, 0.05], [wx, wy, BACK], frameMat, { cast: false });
  addBox(scene, [ww, 0.035, 0.05], [wx, wy + 0.12, BACK], frameMat, { cast: false });

  // Skyline seen through the window.
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 2.1),
    new THREE.MeshBasicMaterial({ map: skylineTexture(), toneMapped: false }),
  );
  sky.position.set(wx, 1.35, BACK - 0.9);
  scene.add(sky);
  // Faint glass reflection.
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(ww, wh),
    new THREE.MeshStandardMaterial({ color: 0x8090b0, transparent: true, opacity: 0.08, roughness: 0.05, metalness: 0.2 }),
  );
  glass.position.set(wx, wy, BACK + 0.01);
  scene.add(glass);

  // Side walls, ceiling and skirting.
  const left = new THREE.Mesh(new THREE.PlaneGeometry(6, H), wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(-W / 2, H / 2, 0);
  left.receiveShadow = true;
  scene.add(left);
  const right = left.clone();
  right.rotation.y = -Math.PI / 2;
  right.position.x = W / 2;
  scene.add(right);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, 6), new THREE.MeshStandardMaterial({ color: 0x24262d, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, H, 0);
  scene.add(ceiling);
  addBox(scene, [W, 0.12, 0.03], [0, 0.06, BACK + 0.06], trimMat, { cast: false });
  addBox(scene, [0.03, 0.12, 6], [-W / 2 + 0.02, 0.06, 0], trimMat, { cast: false });
  addBox(scene, [0.03, 0.12, 6], [W / 2 - 0.02, 0.06, 0], trimMat, { cast: false });

  // Bookshelf on the left wall.
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.7 });
  const shelf = new THREE.Group();
  addBox(shelf, [0.32, 1.6, 0.04], [0, 0.8, -0.45], shelfMat);
  addBox(shelf, [0.32, 1.6, 0.04], [0, 0.8, 0.45], shelfMat);
  addBox(shelf, [0.02, 1.6, 0.94], [-0.15, 0.8, 0], shelfMat);
  const rand = rng(3);
  const bookColors = [0x5b2b2b, 0x2d4a5a, 0x6b5a2c, 0x2e3d2c, 0x4a3355, 0x7a6a52];
  for (const y of [0.05, 0.45, 0.85, 1.25]) {
    addBox(shelf, [0.32, 0.03, 0.9], [0, y, 0], shelfMat);
    let z = -0.42;
    while (z < 0.38) {
      const t = 0.025 + rand() * 0.03;
      const bh = 0.22 + rand() * 0.1;
      addBox(shelf, [0.22, bh, t], [0.02, y + 0.015 + bh / 2, z + t / 2],
        new THREE.MeshStandardMaterial({ color: bookColors[Math.floor(rand() * bookColors.length)], roughness: 0.8 }));
      z += t + 0.004;
    }
  }
  shelf.position.set(-W / 2 + 0.17, 0, -1.6);
  scene.add(shelf);
}

function buildDeskAndLamp(scene) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.35, metalness: 0.7 });
  const desk = new THREE.Group();
  addBox(desk, [1.1, 0.04, 0.6], [0, 0.74, 0], wood);
  for (const [x, z] of [[-0.5, -0.26], [0.5, -0.26], [-0.5, 0.26], [0.5, 0.26]]) {
    addBox(desk, [0.05, 0.72, 0.05], [x, 0.36, z], wood);
  }
  // A few books and a mug.
  addBox(desk, [0.24, 0.05, 0.17], [0.25, 0.785, 0.05], new THREE.MeshStandardMaterial({ color: 0x5b2b2b, roughness: 0.8 }));
  addBox(desk, [0.22, 0.04, 0.16], [0.26, 0.83, 0.04], new THREE.MeshStandardMaterial({ color: 0x2d4a5a, roughness: 0.8 }));
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 20), new THREE.MeshStandardMaterial({ color: 0xb9b0a0, roughness: 0.5 }));
  mug.position.set(-0.12, 0.805, 0.12);
  mug.castShadow = true;
  desk.add(mug);

  // Lamp: base, two arm segments, shade, bulb.
  const lamp = new THREE.Group();
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.025, 24), metal);
  lampBase.position.y = 0.012;
  lamp.add(lampBase);
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 8), metal);
  arm1.position.set(0.05, 0.21, 0);
  arm1.rotation.z = -0.25;
  lamp.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), metal);
  arm2.position.set(-0.04, 0.48, 0);
  arm2.rotation.z = 1.0;
  lamp.add(arm2);
  // Shade: a cone whose open end faces the music stand.
  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(-0.18, 0.6, 0);
  lamp.add(shadeGroup);
  const shadeGeo = new THREE.ConeGeometry(0.085, 0.14, 24, 1, true);
  shadeGeo.rotateX(-Math.PI / 2); // tip toward -z, opening toward +z
  const shade = new THREE.Mesh(shadeGeo, new THREE.MeshStandardMaterial({ color: 0x4a3e2a, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
  shade.castShadow = false;
  shadeGroup.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd49a }));
  bulb.position.set(0, 0, 0.02);
  shadeGroup.add(bulb);
  lamp.position.set(0.05, 0.76, -0.1);
  desk.add(lamp);

  desk.position.set(1.25, 0, -1.45);
  desk.rotation.y = -0.35;
  scene.add(desk);
  desk.updateMatrixWorld(true);
  // Aim the shade at the music stand.
  shadeGroup.lookAt(STAND_TARGET);
  shadeGroup.updateMatrixWorld(true);
  return {
    bulbWorld: bulb.getWorldPosition(new THREE.Vector3()),
    // A point just outside the shade for the soft glow light, so the inside
    // of the shade is not blown out.
    glowWorld: shadeGroup.localToWorld(new THREE.Vector3(0, 0, 0.2)),
  };
}

function buildStand(scene, sheetTexture) {
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.45, metalness: 0.6 });
  const stand = new THREE.Group();
  // Tripod.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 8), metal);
    leg.position.set(Math.cos(a) * 0.14, 0.12, Math.sin(a) * 0.14);
    leg.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    leg.castShadow = true;
    stand.add(leg);
  }
  // The shaft stops below the desk so it never pokes through the sheet.
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.84, 10), metal);
  shaft.position.y = 0.65;
  shaft.castShadow = true;
  stand.add(shaft);

  // Desk, tilted back toward the wall.
  const desk = new THREE.Group();
  desk.position.set(0, 1.2, 0.05);
  desk.rotation.x = -0.32;
  stand.add(desk);
  // Bracket joining the shaft to the back of the desk.
  addBox(stand, [0.05, 0.05, 0.07], [0, 1.07, 0.03], metal);
  addBox(desk, [0.7, 0.48, 0.008], [0, 0, -0.006], metal);
  addBox(desk, [0.7, 0.035, 0.05], [0, -0.245, 0.02], metal); // ledge

  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.4375),
    new THREE.MeshStandardMaterial({
      map: sheetTexture, emissiveMap: sheetTexture, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.95,
    }),
  );
  sheet.position.set(0, 0.0, 0.004);
  sheet.receiveShadow = false;
  desk.add(sheet);

  // Where the key-signature dial sits: lower right corner of the ledge.
  const dialAnchor = new THREE.Object3D();
  dialAnchor.position.set(0.3, -0.245, 0.05);
  desk.add(dialAnchor);
  const sheetCenter = new THREE.Object3D();
  desk.add(sheetCenter);

  stand.position.set(0.17, 0, -0.78);
  stand.rotation.y = -0.08;
  scene.add(stand);
  return { stand, sheet, dialAnchor, sheetCenter };
}

/**
 * Build the scene inside `container`.
 * Returns an object with update/resize/dispose helpers.
 */
export function createScene(container, { sheetCanvas, isReducedMotion }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.className = 'room-canvas';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0c12);
  scene.fog = new THREE.Fog(0x0b0c12, 4, 9);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.02, 30);
  // Development only: ?cam=x,y,z,tx,ty,tz overrides the camera for inspection.
  if (import.meta.env.DEV) {
    const cam = new URLSearchParams(location.search).get('cam');
    const v = cam ? cam.split(',').map(Number) : [];
    if (v.length === 6 && v.every(Number.isFinite)) {
      CAMERA_POS.set(v[0], v[1], v[2]);
      CAMERA_TARGET.set(v[3], v[4], v[5]);
    }
  }
  camera.position.copy(CAMERA_POS);
  camera.lookAt(CAMERA_TARGET);

  buildRoom(scene);
  const { bulbWorld, glowWorld } = buildDeskAndLamp(scene);

  const sheetTexture = new THREE.CanvasTexture(sheetCanvas);
  sheetTexture.colorSpace = THREE.SRGBColorSpace;
  sheetTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const stand = buildStand(scene, sheetTexture);

  // Lights.
  scene.add(new THREE.HemisphereLight(0x3a4466, 0x1a120c, 0.9));
  const moon = new THREE.DirectionalLight(0x7f95d6, 0.55);
  moon.position.set(-1.3, 2.4, -4);
  moon.target.position.set(0.2, 0.8, -0.5);
  scene.add(moon, moon.target);

  const lamp = new THREE.SpotLight(0xffb36b, 10, 6, 0.75, 0.6, 1.6);
  lamp.position.copy(bulbWorld);
  lamp.target.position.copy(STAND_TARGET);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);
  const glow = new THREE.PointLight(0xffa860, 0.8, 2.5, 2);
  glow.position.copy(glowWorld);
  scene.add(glow);
  // Soft warm fill on the player's side so the violin reads.
  const fill = new THREE.PointLight(0xffc690, 0.9, 2.2, 2);
  fill.position.set(0.5, 1.75, 0.3);
  scene.add(fill);

  // Violin held on the left shoulder, scroll pointing forward-left.
  const violin = createViolin();
  violin.group.position.set(-0.15, 1.1, -0.14);
  violin.group.rotation.set(0.16, 0.62, -0.42, 'YXZ');
  violin.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(violin.group);

  function resize() {
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Narrow screens: widen the view so the stand still fits.
    camera.fov = camera.aspect < 1.2 ? 60 : 46;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const tmp = new THREE.Vector3();
  /** Screen position (CSS pixels) of the key-signature dial anchor. */
  function dialScreenPosition() {
    stand.dialAnchor.getWorldPosition(tmp);
    tmp.project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((tmp.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - tmp.y) / 2) * rect.height,
      visible: tmp.z < 1,
    };
  }

  let time = 0;
  function render(dt, { speed = 0 } = {}) {
    time += dt;
    const reduced = isReducedMotion();
    // A very slight breathing sway, off when motion is reduced.
    if (reduced) {
      camera.position.copy(CAMERA_POS);
    } else {
      camera.position.set(
        CAMERA_POS.x + Math.sin(time * 0.35) * 0.004,
        CAMERA_POS.y + Math.sin(time * 0.5) * 0.003,
        CAMERA_POS.z,
      );
    }
    camera.lookAt(CAMERA_TARGET);
    violin.update(dt, time, { reducedMotion: reduced, speed });
    renderer.render(scene, camera);
  }

  return {
    renderer,
    camera,
    violin,
    canvas: renderer.domElement,
    render,
    dialScreenPosition,
    sheetUpdated() { sheetTexture.needsUpdate = true; },
    dispose() {
      ro.disconnect();
      renderer.dispose();
    },
  };
}
