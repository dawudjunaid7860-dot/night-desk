import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import './style.css';

/* Night Desk — Phase 1: home + loading + walkable first-person hotel. */

const $ = (id: string) => document.getElementById(id)!;
const homeEl = $('home'), howEl = $('how'), loadingEl = $('loading'), hudEl = $('hud');
const loadBar = $('loadBar'), loadText = $('loadText'), lookHint = $('lookHint');

const canvas = $('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14102e);
scene.fog = new THREE.Fog(0x1a1440, 18, 46);
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 80);

/* ---------------- procedural textures ---------------- */
function makeTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = maxAniso; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const woodFloorTex = makeTex(512, 512, (g, w, h) => {
  g.fillStyle = '#7a4a26'; g.fillRect(0, 0, w, h);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = (r * h) / rows, tone = 0.86 + ((r * 37) % 10) / 34;
    g.fillStyle = `rgb(${Math.round(120 * tone)},${Math.round(74 * tone)},${Math.round(42 * tone)})`;
    g.fillRect(0, y, w, h / rows - 3);
    g.strokeStyle = 'rgba(60,32,12,.16)'; g.lineWidth = 1;
    for (let i = 0; i < 22; i++) {
      g.beginPath(); const gy = y + 4 + Math.random() * (h / rows - 10);
      g.moveTo(0, gy); g.bezierCurveTo(w * .3, gy + 3, w * .7, gy - 3, w, gy + 2); g.stroke();
    }
    g.fillStyle = 'rgba(40,20,6,.8)'; g.fillRect(((r * 197) % w), y, 3, h / rows - 3);
  }
}, 6, 6);
function wallpaperTex(base: string, motif: string) {
  return makeTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = motif;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + (y % 2 ? 48 : 16), cy = y * 64 + 32;
      g.beginPath(); g.arc(cx, cy, 3.2, 0, 7); g.fill();
      g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-1.6, -8, 3.2, 16); g.fillRect(-8, -1.6, 16, 3.2); g.restore();
    }
    g.fillStyle = 'rgba(255,255,255,.045)';
    for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 14, h);
  }, 7, 1.7);
}
const rugTex = makeTex(512, 384, (g, w, h) => {
  g.fillStyle = '#8e1f2f'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8b64c'; g.lineWidth = 10; g.strokeRect(18, 18, w - 36, h - 36);
  g.strokeStyle = '#5b2a86'; g.lineWidth = 20; g.strokeRect(42, 42, w - 84, h - 84);
  g.fillStyle = 'rgba(232,182,76,.75)';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
    const cx = 80 + x * 72, cy = 72 + y * 80;
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore();
    g.beginPath(); g.arc(cx, cy, 4, 0, 7); g.fill();
  }
});
rugTex.repeat.set(2, 1);
const marbleTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#efe6d4'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(150,130,100,.45)';
  for (let i = 0; i < 16; i++) {
    g.lineWidth = 1 + Math.random() * 2; g.beginPath();
    let x = Math.random() * w, y = 0; g.moveTo(x, y);
    while (y < h) { y += 24; x += (Math.random() - .5) * 46; g.lineTo(x, y); }
    g.stroke();
  }
}, 2, 1);
function nightWindowTex() {
  return makeTex(256, 384, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#101c52'); grad.addColorStop(.7, '#27306e'); grad.addColorStop(1, '#3a2a63');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6cf';
    for (let i = 0; i < 90; i++) { g.globalAlpha = .35 + Math.random() * .65; g.fillRect(Math.random() * w, Math.random() * h * .8, 2.4, 2.4); }
    g.globalAlpha = 1;
    g.beginPath(); g.arc(w * .72, h * .2, 30, 0, 7); g.fillStyle = '#ffeeb0'; g.fill();
    g.beginPath(); g.arc(w * .72 - 13, h * .2 - 6, 26, 0, 7); g.fillStyle = '#16215c'; g.fill();
    g.fillStyle = '#0c1233';
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .82); g.lineTo(w * .35, h * .72); g.lineTo(w * .62, h * .84); g.lineTo(w, h * .76); g.lineTo(w, h); g.closePath(); g.fill();
  });
}
function paintingTex(kind: number) {
  return makeTex(256, 320, (g, w, h) => {
    const skies = ['#1d2a6e', '#3a1d5e', '#0f3a4a', '#5e1d2e'];
    g.fillStyle = skies[kind % 4]; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffeeb0'; g.beginPath(); g.arc(w * .7, h * .24, 30, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,246,207,.9)';
    for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w, Math.random() * h * .6, 2.5, 2.5);
    g.fillStyle = '#0b0f2a';
    g.fillRect(w * .34, h * .44, w * .32, h * .42);
    g.beginPath(); g.moveTo(w * .3, h * .44); g.lineTo(w * .5, h * .3); g.lineTo(w * .7, h * .44); g.closePath(); g.fill();
    g.fillRect(w * .62, h * .34, w * .1, h * .52);
    g.beginPath(); g.moveTo(w * .6, h * .34); g.lineTo(w * .67, h * .22); g.lineTo(w * .74, h * .34); g.closePath(); g.fill();
    g.fillStyle = '#ffca5f';
    [[.44, .56], [.55, .56], [.44, .7], [.65, .48]].forEach(([x, y]) => g.fillRect(w * x, h * y, 13, 17));
    g.fillStyle = '#070a20'; g.fillRect(0, h * .86, w, h * .14);
  });
}
function textTex(text: string, fg = '#ffd23f', bg = '#2a1650', font = '900 92px Trebuchet MS, sans-serif') {
  return makeTex(512, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

/* ---------------- materials / helpers ---------------- */
const M = {
  floor: new THREE.MeshStandardMaterial({ map: woodFloorTex, roughness: .55, metalness: .05 }),
  lobbyWall: new THREE.MeshStandardMaterial({ map: wallpaperTex('#274b73', 'rgba(232,182,76,.14)'), roughness: .92 }),
  hallWall: new THREE.MeshStandardMaterial({ map: wallpaperTex('#4a2a6e', 'rgba(255,190,90,.13)'), roughness: .92 }),
  roomWallA: new THREE.MeshStandardMaterial({ map: wallpaperTex('#2e5e5a', 'rgba(255,230,170,.11)'), roughness: .92 }),
  roomWallB: new THREE.MeshStandardMaterial({ map: wallpaperTex('#6e2a3e', 'rgba(255,200,140,.11)'), roughness: .92 }),
  roomWallC: new THREE.MeshStandardMaterial({ map: wallpaperTex('#33507e', 'rgba(190,220,255,.11)'), roughness: .92 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0x3d3268, roughness: .95 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: .5, metalness: .15 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xe8b64c, roughness: .28, metalness: .85 }),
  brassDark: new THREE.MeshStandardMaterial({ color: 0xb07f2e, roughness: .35, metalness: .8 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x5d3a1c, roughness: .55 }),
  woodMid: new THREE.MeshStandardMaterial({ color: 0x7c4f24, roughness: .6 }),
  marble: new THREE.MeshStandardMaterial({ map: marbleTex, roughness: .22, metalness: .05 }),
  redFabric: new THREE.MeshStandardMaterial({ color: 0x9e2438, roughness: .95 }),
  doorPurple: new THREE.MeshStandardMaterial({ color: 0x5e2a7e, roughness: .55 }),
  elevatorMetal: new THREE.MeshStandardMaterial({ color: 0xc9a24d, roughness: .3, metalness: .9 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: .85 }),
  lampGlow: new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb84d, emissiveIntensity: 2.6, roughness: .4 }),
  shadeGlow: new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa63d, emissiveIntensity: 1.05, roughness: .6, side: THREE.DoubleSide }),
  windowGlow: new THREE.MeshStandardMaterial({ map: nightWindowTex(), emissive: 0x8fa8ff, emissiveMap: nightWindowTex(), emissiveIntensity: .55, roughness: .4 }),
};

interface Box { minX: number; maxX: number; minZ: number; maxZ: number }
const colliders: Box[] = [];
const world = new THREE.Group(); scene.add(world);

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, collide = false, parent: THREE.Object3D = world) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  if (collide) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
  return m;
}
function plane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true;
  world.add(m); return m;
}

/* ---------------- hotel shell ----------------
   x: -10..10, z: -14..10. Lobby z 2..10, hallway |x|<2.2 z -14..2,
   3 rooms each side of the hallway. Wall height 3.4. */
const WH = 3.4;
function wallX(x1: number, x2: number, z: number, mat: THREE.Material) { // wall along x at fixed z
  const w = Math.abs(x2 - x1);
  box(w, WH, .24, mat, (x1 + x2) / 2, WH / 2, z, true);
  box(w, .16, .3, M.trim, (x1 + x2) / 2, .08, z);           // baseboard
  box(w, .14, .3, M.gold, (x1 + x2) / 2, WH - .12, z);      // crown trim
}
function wallZ(z1: number, z2: number, x: number, mat: THREE.Material) {
  const d = Math.abs(z2 - z1);
  box(.24, WH, d, mat, x, WH / 2, (z1 + z2) / 2, true);
  box(.3, .16, d, M.trim, x, .08, (z1 + z2) / 2);
  box(.3, .14, d, M.gold, x, WH - .12, (z1 + z2) / 2);
}
// floors + ceiling
plane(20.4, 24.4, M.floor, 0, 0, -2, -Math.PI / 2);
plane(20.4, 24.4, M.ceiling, 0, WH, -2, Math.PI / 2);
// outer walls
wallX(-10, 10, 10, M.lobbyWall);
wallX(-10, 10, -14, M.hallWall);
wallZ(-14, 2, -10, M.roomWallA); wallZ(2, 10, -10, M.lobbyWall);
wallZ(-14, 2, 10, M.roomWallB); wallZ(2, 10, 10, M.lobbyWall);
// lobby / hallway divider with centre opening
wallX(-10, -2.2, 2, M.lobbyWall); wallX(2.2, 10, 2, M.lobbyWall);
box(4.4, .7, .24, M.lobbyWall, 0, WH - .35, 2); // header over opening
// hallway side walls with door gaps (door centres z=-11.35,-6.05,-0.7, gap 1.3)
const doorZ = [-11.35, -6.05, -0.7];
for (const sx of [-2.2, 2.2]) {
  let edges = [-14];
  for (const dz of doorZ) { edges.push(dz - .65, dz + .65); }
  edges.push(2);
  for (let i = 0; i < edges.length; i += 2) wallZ(edges[i], edges[i + 1], sx, M.hallWall);
  for (const dz of doorZ) box(.24, .9, 1.3, M.hallWall, sx, WH - .45, dz); // door headers
}
// room divider walls
const roomMats = [M.roomWallA, M.roomWallB, M.roomWallC];
for (const sx of [-1, 1]) {
  wallX(sx * 2.2, sx * 10, -8.7, roomMats[0]);
  wallX(sx * 2.2, sx * 10, -3.4, roomMats[1]);
}

/* rugs */
function rug(w: number, d: number, x: number, z: number) {
  const m = plane(w, d, new THREE.MeshStandardMaterial({ map: rugTex, roughness: .96 }), x, .012, z, -Math.PI / 2);
  m.receiveShadow = true;
}
const runnerTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8e1f2f'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5b2a86'; g.fillRect(0, 0, 26, h); g.fillRect(w - 26, 0, 26, h);
  g.fillStyle = '#e8b64c'; g.fillRect(30, 0, 5, h); g.fillRect(w - 35, 0, 5, h);
  g.fillStyle = 'rgba(232,182,76,.8)';
  for (let y = 0; y < 3; y++) { const cy = 42 + y * 86;
    g.save(); g.translate(w / 2, cy); g.rotate(Math.PI / 4); g.fillRect(-11, -11, 22, 22); g.restore(); }
}, 1, 7);
rug(11, 5.6, 0, 7.6);
plane(3.2, 14.6, new THREE.MeshStandardMaterial({ map: runnerTex, roughness: .96 }), 0, .012, -6, -Math.PI / 2);
rug(4.6, 3.4, -6.1, -11.2); rug(4.6, 3.4, 6.1, -6); rug(4.6, 3.4, -6.1, -0.7); rug(4.6, 3.4, 6.1, -11.35);

/* ---------------- set dressing (built pieces) ---------------- */
// Front desk: wood body, marble top, gold trim, bell, ledger, lamp
{
  box(5.8, 1.08, 1.15, M.woodDark, 0, .54, 5.0, true);
  box(6.1, .1, 1.4, M.marble, 0, 1.13, 5.0);
  box(5.8, .12, .06, M.gold, 0, .92, 5.6);
  for (const px of [-1.95, 0, 1.95]) {
    box(1.55, .62, .05, M.woodMid, px, .5, 5.59);
    box(1.32, .44, .03, M.woodDark, px, .5, 5.62);
    box(.05, .62, .06, M.gold, px - .8, .5, 5.6); box(.05, .62, .06, M.gold, px + .8, .5, 5.6);
  }
  const bell = new THREE.Mesh(new THREE.SphereGeometry(.11, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.gold);
  bell.position.set(-.8, 1.18, 5.15); bell.castShadow = true; world.add(bell);
  box(.24, .03, .24, M.woodDark, -.8, 1.19, 5.15);
  const ledger = box(.55, .05, .4, M.redFabric, .5, 1.2, 5.1); ledger.rotation.y = .3;
  box(.5, .02, .35, M.white, .5, 1.235, 5.1).rotation.y = .3;
  // desk lamp
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.025, .05, .42, 12), M.brassDark);
  stem.position.set(2.6, 1.39, 4.95); world.add(stem);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.13, .19, .2, 20, 1, true), M.shadeGlow);
  shade.position.set(2.6, 1.66, 4.95); world.add(shade);
  // RECEPTION sign on divider wall behind desk (left of opening)
  plane(2.6, .8, new THREE.MeshStandardMaterial({ map: textTex('RECEPTION'), emissive: 0xffd23f, emissiveMap: textTex('RECEPTION'), emissiveIntensity: .35 }), -5.6, 2.75, 2.14);
  // key rack
  box(1.9, 1.25, .08, M.woodDark, -5.6, 1.75, 2.16, false);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
    const kx = -6.3 + c * .35, ky = 2.12 - r * .36;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.045, .012, 8, 16), M.gold);
    ring.position.set(kx, ky, 2.24); world.add(ring);
    box(.035, .13, .02, M.gold, kx, ky - .1, 2.24);
  }
  // clock on right divider wall
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .07, 32), M.white);
  clockFace.rotation.x = Math.PI / 2; clockFace.position.set(5.6, 2.6, 2.16); world.add(clockFace);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.42, .045, 10, 36), M.woodDark);
  rim.position.set(5.6, 2.6, 2.18); world.add(rim);
  const hourH = box(.05, .24, .02, M.woodDark, 5.6, 2.68, 2.21); hourH.rotation.z = -2.2;
  const minH = box(.035, .34, .02, M.woodDark, 5.68, 2.72, 2.21); minH.rotation.z = .7;
}
// Elevator at hallway end
{
  box(2.5, 2.9, .18, M.woodDark, 0, 1.45, -13.86);
  box(1.02, 2.5, .1, M.elevatorMetal, -.53, 1.25, -13.74, true);
  box(1.02, 2.5, .1, M.elevatorMetal, .53, 1.25, -13.74, true);
  box(.05, 2.5, .12, M.brassDark, 0, 1.25, -13.73);
  plane(1.1, .34, new THREE.MeshStandardMaterial({ map: textTex('▲ 1', '#ffe9a8', '#1c1440'), emissive: 0xffca5f, emissiveMap: textTex('▲ 1', '#ffe9a8', '#1c1440'), emissiveIntensity: .8 }), 0, 2.78, -13.75);
  box(.16, .34, .06, M.brassDark, 1.62, 1.25, -13.82);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .04, 16), M.lampGlow);
  btn.rotation.x = Math.PI / 2; btn.position.set(1.62, 1.32, -13.78); world.add(btn);
}
// Entrance double doors + lobby windows (south wall)
{
  for (const sx of [-.65, .65]) {
    box(1.2, 2.7, .12, M.woodDark, sx, 1.35, 9.84, true);
    plane(.86, 1.7, M.windowGlow, sx, 1.72, 9.77, 0, Math.PI);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), M.gold);
    knob.position.set(sx * .22, 1.25, 9.74); world.add(knob);
  }
  plane(2.4, .55, new THREE.MeshStandardMaterial({ map: textTex('HOTEL', '#ffd23f', '#241254'), emissive: 0xffd23f, emissiveMap: textTex('HOTEL', '#ffd23f', '#241254'), emissiveIntensity: .4 }), 0, 3.0, 9.85, 0, Math.PI);
}
function windowUnit(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.1), M.windowGlow);
  glass.position.set(0, 1.85, .02); g.add(glass);
  const frame = (w: number, h: number, fx: number, fy: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .09), M.woodDark);
    m.position.set(fx, fy, .03); m.castShadow = true; g.add(m);
  };
  frame(1.66, .1, 0, 2.94); frame(1.66, .1, 0, .76); frame(.1, 2.28, -.8, 1.85); frame(.1, 2.28, .8, 1.85);
  frame(.06, 2.1, 0, 1.85); frame(1.5, .06, 0, 1.85);
  for (const sx of [-1, 1]) { // curtains
    const cur = new THREE.Mesh(new THREE.BoxGeometry(.34, 2.5, .12), M.redFabric);
    cur.position.set(sx * .98, 1.85, .1); cur.castShadow = true; g.add(cur);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(.15, .03, 8, 18), M.gold);
    tie.position.set(sx * .98, 1.25, .12); g.add(tie);
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.5, 10), M.gold);
  rod.rotation.z = Math.PI / 2; rod.position.set(0, 3.16, .1); g.add(rod);
}
windowUnit(-5.6, 9.86, Math.PI); windowUnit(5.6, 9.86, Math.PI);
windowUnit(-9.86, -11.35, Math.PI / 2); windowUnit(9.86, -11.35, -Math.PI / 2);
windowUnit(-9.86, -6.05, Math.PI / 2); windowUnit(9.86, -0.7, -Math.PI / 2);
// Paintings
function painting(x: number, y: number, z: number, ry: number, kind: number, w = .95, h = 1.2) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  const fr = new THREE.Mesh(new THREE.BoxGeometry(w + .14, h + .14, .07), M.gold); fr.castShadow = true; g.add(fr);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paintingTex(kind), roughness: .8 }));
  art.position.z = .045; g.add(art);
}
painting(-9.84, 2.0, 6, Math.PI / 2, 0, 1.3, 1.6); painting(9.84, 2.0, 6, -Math.PI / 2, 1, 1.3, 1.6);
painting(-2.06, 2.0, -8.7, Math.PI / 2, 2, .8, 1.0); painting(2.06, 2.0, -3.4, -Math.PI / 2, 3, .8, 1.0);
painting(-6.1, 2.1, -13.84, 0, 1); painting(6.1, 2.1, 1.84, Math.PI, 2);
painting(-9.84, 2.0, -0.7, Math.PI / 2, 3); painting(9.84, 2.0, -6.05, -Math.PI / 2, 0);
// Room doors (open, angled) + number plaques
const roomNums = [101, 102, 103, 104, 105, 106];
doorZ.forEach((dz, i) => {
  for (const sx of [-1, 1]) {
    const num = roomNums[i * 2 + (sx > 0 ? 1 : 0)];
    plane(.52, .3, new THREE.MeshStandardMaterial({ map: textTex(String(num), '#ffe9a8', '#3a1d5e', '900 110px Trebuchet MS, sans-serif'), emissive: 0xffca5f, emissiveMap: textTex(String(num), '#ffe9a8', '#3a1d5e', '900 110px Trebuchet MS, sans-serif'), emissiveIntensity: .3 }),
      sx * 2.05, 2.05, dz + .95, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    // door leaf swung open into the room
    const hinge = new THREE.Group(); hinge.position.set(sx * 2.2, 0, dz - .62); hinge.rotation.y = sx * 1.95; world.add(hinge);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(.07, 2.45, 1.24), M.doorPurple);
    leaf.position.set(0, 1.225, .62); leaf.castShadow = true; leaf.receiveShadow = true; hinge.add(leaf);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(.03, 1.7, .85), new THREE.MeshStandardMaterial({ color: 0x6e3a94, roughness: .55 }));
    panel.position.set(-sx * .05, 1.35, .62); hinge.add(panel);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), M.gold);
    knob.position.set(-sx * .09, 1.2, 1.12); hinge.add(knob);
    box(.34, 2.55, .14, M.trim, sx * 2.2, 1.27, dz - .7); box(.34, 2.55, .14, M.trim, sx * 2.2, 1.27, dz + .7);
    box(.34, .16, 1.55, M.trim, sx * 2.2, 2.56, dz);
  }
});
// Wall sconces (glowing) along hallway + lobby
function sconce(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 2.35, z); g.rotation.y = ry; world.add(g);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.16, .34, .05), M.brassDark); plate.position.z = .02; g.add(plate);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .3), M.brassDark); arm.position.set(0, -.04, .16); g.add(arm);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.1, .16, .2, 16, 1, true), M.shadeGlow);
  shade.position.set(0, .08, .3); g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.055, 12, 10), M.lampGlow);
  bulb.position.set(0, .02, .3); g.add(bulb);
}
for (const z of [-12.6, -8.7, -3.4, .9]) { sconce(-2.05, z, Math.PI / 2); sconce(2.05, z, -Math.PI / 2); }
sconce(-3.4, 2.16, 0); sconce(3.4, 2.16, 0); sconce(-9.84, 8.6, Math.PI / 2); sconce(9.84, 8.6, -Math.PI / 2);
// Ceiling light discs (hallway + rooms)
for (const [lx, lz] of [[0, -11], [0, -6], [0, -1], [-6.1, -11.35], [6.1, -11.35], [-6.1, -6.05], [6.1, -6.05], [-6.1, -0.7], [6.1, -0.7]] as [number, number][]) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, .07, 24), M.shadeGlow);
  disc.position.set(lx, WH - .04, lz); world.add(disc);
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(.37, .03, 8, 28), M.gold);
  rim2.rotation.x = Math.PI / 2; rim2.position.set(lx, WH - .07, lz); world.add(rim2);
}
// Ceiling beams + chandelier-ish lobby light
for (const z of [3.4, 6, 8.6]) box(20, .15, .22, M.woodDark, 0, WH - .075, z);
for (const z of [-11, -6, -1]) box(4.4, .2, .28, M.woodDark, 0, WH - .1, z);
{
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .42, 8), M.brassDark);
  rod.position.set(0, WH - .2, 6.6); world.add(rod);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.48, .04, 10, 36), M.gold);
  ring.rotation.x = Math.PI / 2; ring.position.set(0, WH - .42, 6.6); world.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.085, 14, 10), M.lampGlow);
    bulb.position.set(Math.cos(a) * .48, WH - .32, 6.6 + Math.sin(a) * .48); world.add(bulb);
  }
}

/* ---------------- lighting ---------------- */
scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x3a2415, .55));
scene.add(new THREE.AmbientLight(0xffe0b8, .32));
function warmLight(x: number, y: number, z: number, intensity: number, dist: number, shadow = false) {
  const l = new THREE.PointLight(0xffc98a, intensity, dist, 1.6);
  l.position.set(x, y, z);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.004; }
  scene.add(l); return l;
}
warmLight(0, 2.9, 6.6, 60, 17, true);       // lobby chandelier
warmLight(0, 2.2, 4.2, 26, 12);              // desk area
warmLight(0, 2.7, -11, 30, 13);        // hallway far
warmLight(0, 2.7, -5.5, 30, 13);             // hallway mid
warmLight(0, 2.7, .5, 24, 11);               // hallway near
for (const sx of [-6.1, 6.1]) for (const z of [-11.35, -6.05, -0.7]) warmLight(sx, 2.6, z, 17, 10.5);
const moon = new THREE.DirectionalLight(0x9db8ff, .5);
moon.position.set(-6, 8, 16); scene.add(moon);

/* ---------------- Kenney furniture ---------------- */
interface Place { file: string; x: number; z: number; ry?: number; h?: number; w?: number; y?: number; collide?: boolean; cw?: number; cd?: number; tint?: number; widen?: number }
function bookshelf(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  const add = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  add(1.5, 2.05, .08, M.woodDark, 0, 1.025, -.2);
  add(.08, 2.05, .44, M.woodMid, -.71, 1.025, 0); add(.08, 2.05, .44, M.woodMid, .71, 1.025, 0);
  add(1.5, .09, .44, M.woodMid, 0, 2.02, 0); add(1.5, .12, .44, M.woodMid, 0, .06, 0);
  const bookCols = [0x9e2438, 0x2e7e8e, 0xe8b64c, 0x5b2a86, 0x2e7e5a, 0xb06a28, 0x33507e, 0xd86a8a];
  for (let shelf = 0; shelf < 3; shelf++) {
    const sy = .62 + shelf * .52;
    add(1.34, .06, .4, M.woodMid, 0, sy - .03, 0);
    let bx = -.6;
    while (bx < .52) {
      const bw = .07 + ((bx * 37 + shelf * 13) % 1 + 1) % 1 * .06;
      const bh = .3 + ((bx * 53 + shelf * 7) % 1 + 1) % 1 * .12;
      add(bw, bh, .26, new THREE.MeshStandardMaterial({ color: bookCols[Math.abs(Math.round(bx * 20 + shelf * 3)) % 8], roughness: .85 }), bx + bw / 2, sy + bh / 2, .02);
      bx += bw + .015;
    }
  }
  colliders.push({ minX: x - .45, maxX: x + .45, minZ: z - .85, maxZ: z + .85 });
}
bookshelf(-9.5, 3.6, Math.PI / 2); bookshelf(9.5, 3.6, -Math.PI / 2);
const F = 'assets/kenney/furniture-kit/';
const placements: Place[] = [
  // lobby seating
  { file: 'loungeSofa', tint: 0xc47a8a, x: -7.6, z: 6.2, ry: Math.PI / 2, h: .95, collide: true, cw: 1.1, cd: 2.6 },
  { file: 'loungeChair', tint: 0xc47a8a, x: -7.4, z: 8.9, ry: Math.PI * .78, h: .95, collide: true, cw: 1.0, cd: 1.0 },
  { file: 'tableCoffee', x: -6.2, z: 7.4, h: .45, collide: true, cw: 1.2, cd: .7 },
  { file: 'loungeSofa', tint: 0xc47a8a, x: 7.6, z: 6.2, ry: -Math.PI / 2, h: .95, collide: true, cw: 1.1, cd: 2.6 },
  { file: 'loungeChair', tint: 0xc47a8a, x: 7.4, z: 8.9, ry: -Math.PI * .78, h: .95, collide: true, cw: 1.0, cd: 1.0 },
  { file: 'tableCoffee', x: 6.2, z: 7.4, h: .45, collide: true, cw: 1.2, cd: .7 },
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: -6.4, z: 2.75, h: 1.35, collide: true, cw: .7, cd: .7 },
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: 6.4, z: 2.75, h: 1.35, collide: true, cw: .7, cd: .7 },
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: -8.9, z: 9.2, h: 1.5, collide: true, cw: .7, cd: .7 },
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: 8.9, z: 9.2, h: 1.5, collide: true, cw: .7, cd: .7 },
  { file: 'lampRoundFloor', x: -8.8, z: 4.4, h: 1.7, collide: true, cw: .5, cd: .5 },
  { file: 'lampRoundFloor', x: 8.8, z: 4.4, h: 1.7, collide: true, cw: .5, cd: .5 },
  { file: 'benchCushion', x: -5.8, z: 9.25, h: .55, collide: true, cw: 1.9, cd: .65 },
  { file: 'benchCushion', x: 5.8, z: 9.25, h: .55, collide: true, cw: 1.9, cd: .65 },
  { file: 'coatRackStanding', x: -9.35, z: 8.0, h: 1.85, collide: true, cw: .55, cd: .55 },
  { file: 'trashcan', x: -9.35, z: 9.35, h: .65, collide: true, cw: .45, cd: .45 },
  { file: 'cardboardBoxClosed', x: -8.85, z: 4.75, ry: .4, h: .6, collide: true, cw: .65, cd: .65 },
  { file: 'cardboardBoxClosed', x: -8.85, z: 4.75, ry: -.2, h: .45, y: .6 },
  { file: 'plantSmall1', x: -6.2, z: 7.4, h: .3, y: .45 },
  { file: 'books', x: 6.2, z: 7.4, h: .18, y: .45 },
  // hallway
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: -1.65, z: -13.2, h: 1.25, collide: true, cw: .65, cd: .65 },
  { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: 1.65, z: -13.2, h: 1.25, collide: true, cw: .65, cd: .65 },
  { file: 'benchCushion', x: -1.72, z: -3.4, ry: Math.PI / 2, h: .55, collide: true, cw: .6, cd: 1.8 },
  { file: 'lampRoundFloor', x: 1.72, z: -8.7, h: 1.65, collide: true, cw: .5, cd: .5 },
  { file: 'trashcan', x: 1.75, z: 1.4, h: .65, collide: true, cw: .45, cd: .45 },
];
// rooms: bed, nightstand+lamp, desk+chair, tv, plant, wardrobe-ish bookcase, bathroom corner in some
const roomCentres: [number, number][] = [];
for (const sx of [-1, 1]) for (const dz of doorZ) roomCentres.push([sx * 6.1, dz]);
roomCentres.forEach(([cx, cz], i) => {
  const sx = Math.sign(cx);
  const dbl = i % 2 === 0;
  placements.push(
    { file: dbl ? 'bedDouble' : 'bedSingle', x: sx * 8.55, z: cz - 1.15, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, h: .95, collide: true, cw: 2.3, cd: dbl ? 1.9 : 1.25 },
    { file: 'cabinetBedDrawerTable', x: sx * 9.35, z: cz + .75, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, h: .62, collide: true, cw: .6, cd: .6 },
    { file: 'lampRoundTable', x: sx * 9.35, z: cz + .75, h: .5, y: .62 },
    { file: 'desk', x: sx * 4.1, z: cz + 1.9, ry: Math.PI, h: .78, collide: true, cw: 1.5, cd: .75 },
    { file: 'chairDesk', x: sx * 4.1, z: cz + 1.15, ry: 0, h: .95, collide: true, cw: .6, cd: .6 },
    { file: 'sideTableDrawers', x: sx * 3.05, z: cz - 1.15, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, h: .55, collide: true, cw: .55, cd: 1.5 },
    { file: 'pottedPlant', widen: 2.1, tint: 0x7fae7a, x: sx * 3.0, z: cz + 2.15, h: 1.2, collide: true, cw: .65, cd: .65 },
    { file: 'loungeChair', tint: 0xc47a8a, x: sx * 6.4, z: cz + 1.85, ry: Math.PI + (sx > 0 ? -.5 : .5), h: .95, collide: true, cw: 1.0, cd: 1.0 },
  );
  // custom TV (dark screen with static) facing the bed
  {
    const tx = sx * 3.05, tz = cz - 1.15;
    box(.09, .82, 1.45, new THREE.MeshStandardMaterial({ color: 0x14141c, roughness: .35, metalness: .4 }), tx, 1.0, tz, true);
    const staticTex = makeTex(128, 96, (g, w, h) => {
      g.fillStyle = '#1a2440'; g.fillRect(0, 0, w, h);
      for (let n = 0; n < 2600; n++) { g.fillStyle = `rgba(${140 + Math.random() * 115},${170 + Math.random() * 85},255,${Math.random() * .5})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      g.fillStyle = 'rgba(255,240,200,.85)'; g.beginPath(); g.arc(w * .72, h * .3, 11, 0, 7); g.fill();
    });
    plane(1.32, .7, new THREE.MeshStandardMaterial({ map: staticTex, emissive: 0xaac4ff, emissiveMap: staticTex, emissiveIntensity: .75 }), tx + sx * .055, 1.0, tz, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // blanket + pillows over the bed
  {
    const blanketCols = [0x2e7e8e, 0x9e2438, 0x5b2a86, 0x2e7e5a, 0xb06a28, 0x33507e];
    const bw = dbl ? 1.78 : 1.15;
    box(1.55, .13, bw, new THREE.MeshStandardMaterial({ color: blanketCols[i], roughness: .95 }), sx * 8.15, .6, cz - 1.15);
    box(.42, .05, bw, M.white, sx * 8.78, .68, cz - 1.15);
    for (const off of dbl ? [-.45, .45] : [0]) {
      const pil = box(.5, .18, .68, M.white, sx * 9.18, .72, cz - 1.15 + off);
      pil.rotation.z = sx * .18;
    }
  }
  bookshelf(sx * 9.5, cz + 1.95, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  if (i % 3 === 0) {
    box(.78, .07, 1.68, new THREE.MeshStandardMaterial({ color: 0x3fa8b8, roughness: .15, emissive: 0x1a5a6e, emissiveIntensity: .35 }), sx * 8.9, .7, cz + 1.9);
    placements.push(
    { file: 'bathtub', x: sx * 8.9, z: cz + 1.9, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, h: .72, collide: true, cw: .95, cd: 1.9 },
    { file: 'bathroomSink', x: sx * 9.45, z: cz + .1, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, h: .92, collide: true, cw: .6, cd: .7 },
    );
  }
});

const manager = new THREE.LoadingManager();
const loader = new GLTFLoader(manager);
const modelCache = new Map<string, THREE.Object3D>();
let loadFailed = 0;
async function loadModels(onProgress: (p: number) => void) {
  const files = [...new Set(placements.map(p => p.file))];
  let done = 0;
  await Promise.all(files.map(async f => {
    try {
      const gltf = await loader.loadAsync(F + f + '.glb');
      gltf.scene.traverse(o => {
        if ((o as THREE.Mesh).isMesh) {
          const mesh = o as THREE.Mesh;
          mesh.castShadow = true; mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach(m => { const sm = m as THREE.MeshStandardMaterial; if (sm.map) sm.map.anisotropy = maxAniso; });
        }
      });
      modelCache.set(f, gltf.scene);
    } catch { loadFailed++; }
    done++; onProgress(done / files.length);
  }));
  for (const p of placements) {
    const src = modelCache.get(p.file);
    if (!src) { box(.7, .7, .7, M.redFabric, p.x, .35, p.z, p.collide); continue; }
    const obj = src.clone(true);
    if (p.tint) obj.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) {
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      if (m.color) m.color.multiply(new THREE.Color(p.tint)); mesh.material = m; } });
    const bb = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3(); bb.getSize(size);
    const target = p.h ?? 1;
    const s = p.w ? p.w / Math.max(size.x, .001) : target / Math.max(size.y, .001);
    obj.scale.set(s * (p.widen ?? 1), s, s * (p.widen ?? 1));
    const bb2 = new THREE.Box3().setFromObject(obj);
    const c = new THREE.Vector3(); bb2.getCenter(c);
    obj.position.set(p.x - c.x, (p.y ?? 0) - bb2.min.y, p.z - c.z);
    const wrap = new THREE.Group();
    wrap.position.set(p.x, 0, p.z); wrap.rotation.y = p.ry ?? 0;
    obj.position.sub(new THREE.Vector3(p.x, 0, p.z));
    wrap.add(obj); world.add(wrap);
    if (p.collide) {
      const cw = p.cw ?? 1, cd = p.cd ?? 1;
      colliders.push({ minX: p.x - cw / 2, maxX: p.x + cw / 2, minZ: p.z - cd / 2, maxZ: p.z + cd / 2 });
    }
  }
}

/* ---------------- player / controls ---------------- */
const player = { x: 0, z: 9.25, yaw: 0, pitch: -0.04, vx: 0, vz: 0, bob: 0 };
const EYE = 1.62, RADIUS = .34;
const keys = new Set<string>();
let joyVec = { x: 0, y: 0 };
let playing = false, built = false;

function collide(nx: number, nz: number) {
  for (const b of colliders) {
    if (nx > b.minX - RADIUS && nx < b.maxX + RADIUS && nz > b.minZ - RADIUS && nz < b.maxZ + RADIUS) return true;
  }
  return nx < -9.62 || nx > 9.62 || nz < -13.62 || nz > 9.62;
}
function step(dt: number) {
  let fwd = 0, strafe = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  fwd += -joyVec.y; strafe += joyVec.x;
  const len = Math.hypot(fwd, strafe);
  if (len > 1) { fwd /= len; strafe /= len; }
  const speed = 3.4;
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const tx = (-sin * fwd + cos * strafe) * speed;
  const tz = (-cos * fwd - sin * strafe) * speed;
  const k = Math.min(1, dt * 10);
  player.vx += (tx - player.vx) * k; player.vz += (tz - player.vz) * k;
  const nx = player.x + player.vx * dt, nz = player.z + player.vz * dt;
  if (!collide(nx, player.z)) player.x = nx; else player.vx = 0;
  if (!collide(player.x, nz)) player.z = nz; else player.vz = 0;
  const moving = Math.hypot(player.vx, player.vz);
  player.bob += dt * moving * 2.4;
  const bobY = Math.sin(player.bob) * .028 * Math.min(1, moving / 2);
  camera.position.set(player.x, EYE + bobY, player.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
}

/* look-drag (mouse + touch on right side / anywhere not joystick) */
let lookId: number | null = null, lastLX = 0, lastLY = 0, hintHidden = false;
canvas.addEventListener('pointerdown', e => {
  if (!playing || lookId !== null) return;
  lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== lookId || !playing) return;
  const dx = e.clientX - lastLX, dy = e.clientY - lastLY;
  lastLX = e.clientX; lastLY = e.clientY;
  player.yaw -= dx * .0042;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * .0038, -1.15, 1.15);
  if (!hintHidden && Math.abs(dx) + Math.abs(dy) > 6) { hintHidden = true; lookHint.style.opacity = '0'; }
});
const endLook = (e: PointerEvent) => { if (e.pointerId === lookId) lookId = null; };
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

/* joystick */
const joy = $('joy'), knob = $('joyKnob');
let joyId: number | null = null;
function joyMove(e: PointerEvent) {
  const r = joy.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joyVec = { x: dx, y: dy };
  knob.style.transform = `translate(calc(-50% + ${dx * 34}px), calc(-50% + ${dy * 34}px))`;
}
joy.addEventListener('pointerdown', e => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); e.stopPropagation(); });
joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
const joyEnd = (e: PointerEvent) => {
  if (e.pointerId !== joyId) return;
  joyId = null; joyVec = { x: 0, y: 0 };
  knob.style.transform = 'translate(-50%, -50%)';
};
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);

window.addEventListener('keydown', e => { keys.add(e.code); if (playing && e.code.startsWith('Arrow')) e.preventDefault(); });
window.addEventListener('keyup', e => keys.delete(e.code));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 88 : 72; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

let last = performance.now();
function loop(now: number) {
  requestAnimationFrame(loop);
  const dt = Math.min(.12, (now - last) / 1000); last = now;
  if (playing) { const n = Math.max(1, Math.ceil(dt / .033)); for (let i = 0; i < n; i++) step(dt / n); }
  else { camera.position.set(player.x, EYE, player.z); camera.rotation.order = 'YXZ'; camera.rotation.y = player.yaw; camera.rotation.x = player.pitch; }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
setTimeout(() => { if (!hintHidden) lookHint.style.opacity = '0'; }, 9000);

/* ---------------- screen flow ---------------- */
function show(el: HTMLElement | null) {
  for (const s of [homeEl, howEl, loadingEl]) s.classList.toggle('hidden', s !== el);
  hudEl.classList.toggle('hidden', el !== null);
}
$('howBtn').addEventListener('click', () => howEl.classList.remove('hidden'));
$('howClose').addEventListener('click', () => howEl.classList.add('hidden'));
$('menuBtn').addEventListener('click', () => { playing = false; keys.clear(); player.vx = 0; player.vz = 0; joyVec = { x: 0, y: 0 }; show(homeEl); });
$('playBtn').addEventListener('click', async () => {
  if (built) { player.x = 0; player.z = 9.25; player.yaw = 0; player.pitch = -0.04; player.vx = 0; player.vz = 0; playing = true; show(null); return; }
  show(loadingEl);
  const loadStart = performance.now();
  loadBar.style.width = '0%'; loadText.textContent = 'Loading the hotel… 0%';
  await loadModels(p => {
    const pct = Math.round(p * 100);
    loadBar.style.width = pct + '%';
    loadText.textContent = pct < 100 ? `Loading the hotel… ${pct}%` : 'Ringing the bell… 🔔';
  });
  built = true;
  renderer.render(scene, camera); // warm first frame behind loading screen
  await new Promise(r => setTimeout(r, Math.max(300, 1150 - (performance.now() - loadStart))));
  playing = true; show(null);
});

/* probe hook (harness checks) */
(window as unknown as { __nd: unknown }).__nd = {
  state: () => ({ playing, built, loadFailed, x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, colliders: colliders.length }),
  teleport: (x: number, z: number, yaw: number, pitch = -0.04) => { player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch; player.vx = 0; player.vz = 0; },
};
