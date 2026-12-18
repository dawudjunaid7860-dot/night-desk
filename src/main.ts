import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import './style.css';

/* Night Desk — Phase 3: first-person grand hotel, harder nights, upgrades.
   Guests ring the bell, one is a monster in disguise; question them, check
   ID + security cameras, give keys or turn them away, do jobs, survive
   10 PM -> 6 AM. */

const $ = (id: string) => document.getElementById(id)!;
const homeEl = $('home'), howEl = $('how'), loadingEl = $('loading'), hudEl = $('hud');
const loadBar = $('loadBar'), loadText = $('loadText'), lookHint = $('lookHint');
const promptEl = $('prompt');

const canvas = $('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // mostly-static hotel: refresh shadows a few times a second
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x100c28);
scene.fog = new THREE.Fog(0x181136, 26, 60);
/* soft studio reflections so brass/gold/bell actually shine */
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;
const camera = new THREE.PerspectiveCamera(72, 1, 0.05, 90);
const secCam = new THREE.PerspectiveCamera(78, 1, 0.05, 90); // security-camera feed view

/* game clock: starts 10:00 PM, 1 game minute per 2 real seconds.
   Phase 2 will read gameMinutes for the night deadline. */
let gameMinutes = 22 * 60;
const GAME_MIN_PER_SEC = 0.45;

/* ---------------- procedural textures ---------------- */
function makeTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = maxAniso; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const woodFloorTex = makeTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5d3a1c'; g.fillRect(0, 0, w, h);
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = (r * h) / rows, tone = 0.88 + rnd() * 0.3;
    const grad = g.createLinearGradient(0, y, 0, y + h / rows);
    grad.addColorStop(0, `rgb(${Math.round(138 * tone)},${Math.round(88 * tone)},${Math.round(48 * tone)})`);
    grad.addColorStop(1, `rgb(${Math.round(108 * tone)},${Math.round(64 * tone)},${Math.round(34 * tone)})`);
    g.fillStyle = grad; g.fillRect(0, y, w, h / rows - 3);
    for (let i = 0; i < 30; i++) {
      g.strokeStyle = `rgba(70,40,14,${0.08 + rnd() * 0.16})`; g.lineWidth = 1 + rnd() * 1.4;
      g.beginPath(); const gy = y + 3 + rnd() * (h / rows - 8);
      g.moveTo(0, gy); g.bezierCurveTo(w * .3, gy + 3, w * .7, gy - 3, w, gy + 2); g.stroke();
    }
    if (rnd() > .45) { // knot
      const kx = rnd() * w, ky = y + h / rows / 2;
      g.strokeStyle = 'rgba(60,32,10,.55)';
      for (let k = 2; k < 9; k += 2) { g.beginPath(); g.ellipse(kx, ky, k * 1.7, k, 0, 0, 7); g.stroke(); }
    }
    g.fillStyle = 'rgba(35,18,5,.9)'; g.fillRect(0, y + h / rows - 3, w, 3);
    g.fillRect(rnd() * w, y, 3, h / rows - 3);
  }
}, 8, 8);
const marbleFloorTex = makeTex(1024, 1024, (g, w, h) => {
  const tile = (x: number, y: number, s: number, dark: boolean) => {
    g.fillStyle = dark ? '#232a4a' : '#ece1cb'; g.fillRect(x, y, s, s);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = dark ? `rgba(190,200,235,${0.05 + rnd() * 0.13})` : `rgba(150,128,96,${0.1 + rnd() * 0.22})`;
      g.lineWidth = 0.8 + rnd() * 2.2; g.beginPath();
      let px = x + rnd() * s, py = y; g.moveTo(px, py);
      while (py < y + s) { py += 26 + rnd() * 30; px += (rnd() - .5) * 70; g.lineTo(px, py); }
      g.stroke();
    }
    const sheen = g.createLinearGradient(x, y, x + s, y + s);
    sheen.addColorStop(0, 'rgba(255,255,255,.13)'); sheen.addColorStop(.5, 'rgba(255,255,255,0)');
    g.fillStyle = sheen; g.fillRect(x, y, s, s);
  };
  const s = w / 2;
  tile(0, 0, s, false); tile(s, 0, s, true); tile(0, s, s, true); tile(s, s, s, false);
  g.strokeStyle = '#8a6f3e'; g.lineWidth = 7;
  g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(s, 0); g.lineTo(s, h); g.moveTo(0, s); g.lineTo(w, s); g.stroke();
  g.fillStyle = '#c9973f';
  for (const [cx, cy] of [[s, s], [0, 0], [w, 0], [0, h], [w, h]]) {
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-17, -17, 34, 34); g.restore();
  }
}, 10, 4.5);
function wallpaperTex(base: string, motif: string, stripe: string) {
  return makeTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = stripe;
    for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 30, h);
    g.fillStyle = motif; g.strokeStyle = motif;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const cx = x * 64 + (y % 2 ? 48 : 16), cy = y * 64 + 32;
      g.save(); g.translate(cx, cy);
      g.beginPath(); g.moveTo(0, -15); g.quadraticCurveTo(10, 0, 0, 15); g.quadraticCurveTo(-10, 0, 0, -15); g.fill();
      g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.fill();
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(0, -21); g.lineTo(0, -17); g.moveTo(0, 17); g.lineTo(0, 21);
      g.moveTo(-13, 0); g.lineTo(-9, 0); g.moveTo(9, 0); g.lineTo(13, 0); g.stroke();
      g.restore();
    }
  }, 6, 2);
}
const carpetTex = (base: string, border: string, accent: string) => makeTex(512, 512, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .14})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  g.strokeStyle = accent; g.lineWidth = 9; g.strokeRect(20, 20, w - 40, h - 40);
  g.strokeStyle = border; g.lineWidth = 34; g.strokeRect(52, 52, w - 104, h - 104);
  g.strokeStyle = accent; g.lineWidth = 5; g.strokeRect(76, 76, w - 152, h - 152);
  g.fillStyle = accent;
  const diamond = (cx: number, cy: number, s: number) => {
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-s, -s, s * 2, s * 2); g.restore();
    g.beginPath(); g.arc(cx, cy, s * .42, 0, 7); g.fillStyle = base; g.fill(); g.fillStyle = accent;
  };
  for (let x = 0; x < 8; x++) { diamond(52 + x * 58, 52, 10); diamond(52 + x * 58, h - 52, 10); }
  for (let y = 1; y < 7; y++) { diamond(52, 52 + y * 58, 10); diamond(w - 52, 52 + y * 58, 10); }
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++)
    diamond(116 + gx * 70, 116 + gy * 70, 11);
  diamond(w / 2, h / 2, 54); diamond(w / 2, h / 2, 30);
  for (const [cx, cy] of [[150, 150], [362, 150], [150, 362], [362, 362], [256, 140], [256, 372], [140, 256], [372, 256]]) diamond(cx, cy, 17);
});
const runnerTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#7e1c2e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * .15})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  g.fillStyle = '#3d1d63'; g.fillRect(0, 0, 34, h); g.fillRect(w - 34, 0, 34, h);
  g.fillStyle = '#d9a441'; g.fillRect(40, 0, 5, h); g.fillRect(w - 45, 0, 5, h);
  g.fillRect(8, 0, 3, h); g.fillRect(w - 11, 0, 3, h);
  for (let y = 0; y < 2; y++) {
    const cy = 64 + y * 128;
    g.save(); g.translate(w / 2, cy); g.rotate(Math.PI / 4);
    g.fillStyle = '#d9a441'; g.fillRect(-26, -26, 52, 52);
    g.fillStyle = '#7e1c2e'; g.fillRect(-16, -16, 32, 32);
    g.fillStyle = '#d9a441'; g.fillRect(-7, -7, 14, 14); g.restore();
  }
}, 1, 9);
const woodPanelTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5d3a1c'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 4) {
    g.fillStyle = `rgba(${40 + rnd() * 60},${22 + rnd() * 34},8,${.25 + rnd() * .3})`;
    g.fillRect(x, 0, 2 + rnd() * 3, h);
  }
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = `rgba(30,16,4,${.15 + rnd() * .2})`; g.lineWidth = 1 + rnd() * 1.6;
    g.beginPath(); const gx = rnd() * w;
    g.moveTo(gx, 0); g.bezierCurveTo(gx + 6, h * .3, gx - 6, h * .7, gx + 3, h); g.stroke();
  }
}, 2, 1);
const marbleTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#f0e7d6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 22; i++) {
    g.strokeStyle = `rgba(130,105,75,${.3 + rnd() * .35})`; g.lineWidth = .8 + rnd() * 2;
    g.beginPath(); let x = rnd() * w, y = 0; g.moveTo(x, y);
    while (y < h) { y += 22; x += (rnd() - .5) * 50; g.lineTo(x, y); }
    g.stroke();
  }
}, 3, 1);
const ceilingTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4a3d75'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#c9973f'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28);
  g.strokeStyle = 'rgba(232,182,76,.55)'; g.lineWidth = 3; g.strokeRect(34, 34, w - 68, h - 68);
  g.fillStyle = 'rgba(255,240,200,.16)';
  g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-26, -26, 52, 52); g.restore();
  g.beginPath(); g.arc(w / 2, h / 2, 13, 0, 7); g.fillStyle = 'rgba(232,182,76,.5)'; g.fill();
}, 10, 5);
const curtainTex = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#7e1c2e'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x++) {
    const s = Math.sin((x / w) * Math.PI * 10);
    g.fillStyle = s > 0 ? `rgba(255,170,150,${s * .16})` : `rgba(20,0,10,${-s * .3})`;
    g.fillRect(x, 0, 1, h);
  }
  g.fillStyle = 'rgba(232,182,76,.14)';
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const cx = x * 64 + (y % 2 ? 48 : 16), cy = y * 64 + 32;
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); g.fillRect(-6, -6, 12, 12); g.restore();
  }
}, 2, 2);
function nightTex() {
  return makeTex(256, 384, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0d1848'); grad.addColorStop(.65, '#24306e'); grad.addColorStop(1, '#3d2a63');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff6cf';
    for (let i = 0; i < 110; i++) { g.globalAlpha = .3 + rnd() * .7; g.fillRect(rnd() * w, rnd() * h * .8, 2.4, 2.4); }
    g.globalAlpha = 1;
    g.beginPath(); g.arc(w * .72, h * .2, 30, 0, 7); g.fillStyle = '#ffeeb0'; g.fill();
    g.beginPath(); g.arc(w * .72 - 13, h * .2 - 6, 26, 0, 7); g.fillStyle = '#14205a'; g.fill();
    g.fillStyle = '#0a1130';
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .84); g.lineTo(w * .35, h * .73); g.lineTo(w * .62, h * .85); g.lineTo(w, h * .77); g.lineTo(w, h); g.closePath(); g.fill();
    g.fillStyle = '#ffca5f';
    for (let i = 0; i < 14; i++) g.fillRect(14 + rnd() * (w - 28), h * .8 + rnd() * h * .14, 5, 7);
  });
}
function paintingTex(kind: number) {
  return makeTex(256, 320, (g, w, h) => {
    const skies = ['#1d2a6e', '#3a1d5e', '#0f3a4a', '#5e1d2e', '#173a2e', '#2a1650'];
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, skies[kind % 6]); grad.addColorStop(1, '#0b0f2a');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,246,207,.9)';
    for (let i = 0; i < 46; i++) g.fillRect(rnd() * w, rnd() * h * .6, 2.5, 2.5);
    g.fillStyle = '#ffeeb0'; g.beginPath(); g.arc(w * .72, h * .22, 27, 0, 7); g.fill();
    g.fillStyle = skies[kind % 6]; g.beginPath(); g.arc(w * .72 - 12, h * .22 - 5, 23, 0, 7); g.fill();
    g.fillStyle = '#0b0f2a';
    if (kind % 3 === 0) { // haunted house
      g.fillRect(w * .32, h * .46, w * .36, h * .4);
      g.beginPath(); g.moveTo(w * .28, h * .46); g.lineTo(w * .5, h * .31); g.lineTo(w * .72, h * .46); g.closePath(); g.fill();
      g.fillRect(w * .63, h * .36, w * .1, h * .5);
      g.beginPath(); g.moveTo(w * .61, h * .36); g.lineTo(w * .68, h * .24); g.lineTo(w * .75, h * .36); g.closePath(); g.fill();
      g.fillStyle = '#ffca5f';
      [[.42, .57], [.55, .57], [.42, .71], [.65, .49]].forEach(([x, y]) => g.fillRect(w * x, h * y, 13, 17));
    } else if (kind % 3 === 1) { // pine forest + owl eyes
      for (let i = 0; i < 7; i++) {
        const tx = 14 + i * 36, th = h * (.34 + (i % 3) * .09);
        g.beginPath(); g.moveTo(tx, h * .88); g.lineTo(tx + 17, h * .88 - th); g.lineTo(tx + 34, h * .88); g.closePath(); g.fill();
        g.fillRect(tx + 14, h * .86, 6, h * .08);
      }
      g.fillStyle = '#ffca5f';
      g.beginPath(); g.arc(w * .46, h * .55, 5, 0, 7); g.arc(w * .54, h * .55, 5, 0, 7); g.fill();
    } else { // ship
      g.beginPath(); g.moveTo(w * .18, h * .74); g.lineTo(w * .82, h * .74); g.lineTo(w * .7, h * .86); g.lineTo(w * .3, h * .86); g.closePath(); g.fill();
      g.fillRect(w * .48, h * .34, 6, h * .4);
      g.fillStyle = '#e8dcc0';
      g.beginPath(); g.moveTo(w * .52, h * .36); g.lineTo(w * .52, h * .68); g.lineTo(w * .76, h * .68); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(w * .45, h * .42); g.lineTo(w * .45, h * .68); g.lineTo(w * .26, h * .68); g.closePath(); g.fill();
      g.fillStyle = '#9e2438'; g.fillRect(w * .5, h * .3, 26, 13);
    }
    g.fillStyle = '#070a20'; g.fillRect(0, h * .88, w, h * .12);
  });
}
function textTex(text: string, fg = '#ffd23f', bg = '#2a1650', font = '900 92px Trebuchet MS, sans-serif') {
  return makeTex(512, 160, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20);
    g.lineWidth = 2; g.strokeRect(22, 22, w - 44, h - 44);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}
const clockFaceTex = makeTex(512, 512, (g, w, h) => {
  g.fillStyle = '#f7efdb'; g.beginPath(); g.arc(256, 256, 252, 0, 7); g.fill();
  g.strokeStyle = '#8a6f3e'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 238, 0, 7); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(256, 256, 196, 0, 7); g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    g.strokeStyle = '#34234d'; g.lineWidth = big ? 7 : 2.5;
    g.beginPath();
    g.moveTo(256 + Math.sin(a) * (big ? 205 : 218), 256 - Math.cos(a) * (big ? 205 : 218));
    g.lineTo(256 + Math.sin(a) * 232, 256 - Math.cos(a) * 232);
    g.stroke();
  }
  g.fillStyle = '#34234d'; g.font = '900 58px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2;
    g.fillText(String(n), 256 + Math.sin(a) * 168, 256 - Math.cos(a) * 168 + 2);
  }
  g.font = '700 30px Georgia, serif'; g.fillStyle = '#8a6f3e';
  g.fillText('NIGHT DESK', 256, 336);
});

/* ---------------- materials ---------------- */
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const M = {
  woodFloor: std({ map: woodFloorTex, roughness: .5, metalness: .04, bumpMap: woodFloorTex, bumpScale: .6 }),
  marbleFloor: std({ map: marbleFloorTex, roughness: .16, metalness: .06 }),
  lobbyWall: std({ map: wallpaperTex('#2a4a75', 'rgba(232,182,76,.20)', 'rgba(255,255,255,.05)'), roughness: .92 }),
  hallWall: std({ map: wallpaperTex('#4e2a72', 'rgba(255,190,90,.18)', 'rgba(255,255,255,.045)'), roughness: .92 }),
  roomWallA: std({ map: wallpaperTex('#2e5e5a', 'rgba(255,230,170,.15)', 'rgba(255,255,255,.04)'), roughness: .92 }),
  roomWallB: std({ map: wallpaperTex('#6e2a3e', 'rgba(255,200,140,.15)', 'rgba(255,255,255,.04)'), roughness: .92 }),
  roomWallC: std({ map: wallpaperTex('#33507e', 'rgba(190,220,255,.15)', 'rgba(255,255,255,.04)'), roughness: .92 }),
  ceiling: std({ map: ceilingTex, roughness: .95 }),
  ceilingPlain: std({ color: 0x8a7fc0, roughness: .95 }),
  trim: std({ map: woodPanelTex, roughness: .5, metalness: .08 }),
  wainscot: std({ map: woodPanelTex, color: 0x9a7048, roughness: .58 }),
  gold: std({ color: 0xe8b64c, roughness: .24, metalness: .92 }),
  brass: std({ color: 0xc9973f, roughness: .3, metalness: .9 }),
  brassDark: std({ color: 0x9a742f, roughness: .38, metalness: .85 }),
  chrome: std({ color: 0xdfe6ee, roughness: .14, metalness: .95 }),
  woodDark: std({ map: woodPanelTex, color: 0x9a6b42, roughness: .55 }),
  woodMid: std({ map: woodPanelTex, color: 0xc08a54, roughness: .6 }),
  marble: std({ map: marbleTex, roughness: .18, metalness: .05 }),
  redFabric: std({ color: 0x9e2438, roughness: .96 }),
  curtain: std({ map: curtainTex, roughness: .98, side: THREE.DoubleSide }),
  doorMat: std({ map: woodPanelTex, color: 0x8a5aa8, roughness: .48, metalness: .05 }),
  doorPanel: std({ map: woodPanelTex, color: 0xa878c4, roughness: .5 }),
  elevatorMetal: std({ color: 0xd8b25e, roughness: .26, metalness: .92 }),
  white: std({ color: 0xf6f1e6, roughness: .85 }),
  cream: std({ color: 0xf0e2c4, roughness: .9 }),
  black: std({ color: 0x17141f, roughness: .4, metalness: .3 }),
  leafA: std({ color: 0x2e7e4a, roughness: .8 }),
  leafB: std({ color: 0x3f9e5a, roughness: .8 }),
  pot: std({ color: 0x8a4a2e, roughness: .7 }),
  lampGlow: std({ color: 0xffe2a0, emissive: 0xffb84d, emissiveIntensity: 2.8, roughness: .4 }),
  shadeGlow: std({ color: 0xf5c078, emissive: 0xff9a2e, emissiveIntensity: 1.05, roughness: .6, side: THREE.DoubleSide }),
  crystal: std({ color: 0xfff2d0, emissive: 0xffd98a, emissiveIntensity: 1.6, roughness: .1, metalness: .2 }),
  nightGlow: std({ map: nightTex(), emissive: 0x8fa8ff, emissiveMap: nightTex(), emissiveIntensity: .5, roughness: .4 }),
  blueGlow: std({ color: 0x2a3a7e, emissive: 0x4a6aff, emissiveIntensity: .9, roughness: .6 }),
};

/* ---------------- registries: colliders + interactables ---------------- */
interface Collider { minX: number; maxX: number; minZ: number; maxZ: number; enabled: boolean }
const colliders: Collider[] = [];
function addCollider(cx: number, cz: number, w: number, d: number): Collider {
  const c: Collider = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, enabled: true };
  colliders.push(c); return c;
}
interface Interactable { x: number; z: number; radius: number; label: () => string; action: () => void; priority?: number }
const interactables: Interactable[] = [];

const world = new THREE.Group(); scene.add(world);
function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number,
  collide = false, parent: THREE.Object3D = world) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  if (collide) addCollider(x, z, w, d);
  return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number,
  parent: THREE.Object3D = world, seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
function ball(r: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = world) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}
function plane(w: number, h: number, mat: THREE.Material, x: number, y: number, z: number,
  rx = 0, ry = 0, parent: THREE.Object3D = world) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true;
  parent.add(m); return m;
}
function sign(text: string, w: number, h: number, x: number, y: number, z: number, ry = 0,
  fg = '#ffd23f', bg = '#2a1650', font?: string) {
  const t = textTex(text, fg, bg, font);
  return plane(w, h, std({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .32, roughness: .6 }), x, y, z, 0, ry);
}

/* soft blob shadows under props (cheap, cartoon-friendly) */
const blobTex = makeTex(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(8,4,20,.5)'); grad.addColorStop(.7, 'rgba(8,4,20,.32)');
  grad.addColorStop(1, 'rgba(8,4,20,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
const blobQuads: [number, number, number, number, number][] = [];
function blob(x: number, z: number, w: number, d: number, ry = 0) {
  blobQuads.push([x, z, w, d, ry]);
}
function buildBlobs() {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  blobQuads.forEach(([x, z, w, d, ry], i) => {
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const [lx, lz, u, v] of [[-w/2,-d/2,0,0],[w/2,-d/2,1,0],[w/2,d/2,1,1],[-w/2,d/2,0,1]] as const) {
      pos.push(x + c * lx + sn * lz, .021, z - sn * lx + c * lz);
      uv.push(u, v);
    }
    const b = i * 4;
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, blobMat);
  m.renderOrder = 1; world.add(m);
}
/* instanced small parts (books, plant leaves) — one draw call each */
interface Inst { pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3; color: number }
const bookInst: Inst[] = [], leafInst: Inst[] = [], panelInst: Inst[] = [],
  balusterInst: Inst[] = [], scallopInst: Inst[] = [], keyRingInst: Inst[] = [],
  keyInst: Inst[] = [], candleInst: Inst[] = [], flameInst: Inst[] = [], dropInst: Inst[] = [];
const IDENT_Q = new THREE.Quaternion();
const iBoxWoodDark: Inst[] = [], iBoxWoodMid: Inst[] = [], iBoxGold: Inst[] = [],
  iCylBrass: Inst[] = [], iCylGold: Inst[] = [], iCylBrassDark: Inst[] = [],
  iCylShade: Inst[] = [], iCylPot: Inst[] = [], iCylWoodDark: Inst[] = [],
  iSphereGold: Inst[] = [], iSphereLamp: Inst[] = [], iTorusGold: Inst[] = [];
/* push an instanced part given in a rotated group's local space */
function instAt(list: Inst[], gx: number, gy: number, gz: number, ry: number,
  lx: number, ly: number, lz: number, sx: number, sy: number, sz: number,
  euler?: [number, number, number]) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
  if (euler) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)));
  list.push({
    pos: new THREE.Vector3(
      gx + Math.cos(ry) * lx + Math.sin(ry) * lz, gy + ly,
      gz - Math.sin(ry) * lx + Math.cos(ry) * lz),
    quat: q, scale: new THREE.Vector3(sx, sy, sz), color: 0xffffff,
  });
}
function pushInst(list: Inst[], x: number, y: number, z: number,
  sx: number, sy: number, sz: number, color = 0xffffff) {
  list.push({ pos: new THREE.Vector3(x, y, z), quat: IDENT_Q,
    scale: new THREE.Vector3(sx, sy, sz), color });
}
function buildInstanced() {
  const mk = (list: Inst[], geo: THREE.BufferGeometry, mat: THREE.Material) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4();
    list.forEach((it, i) => {
      m4.compose(it.pos, it.quat, it.scale);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, new THREE.Color(it.color));
    });
    im.castShadow = true; im.receiveShadow = true;
    world.add(im);
  };
  mk(bookInst, new THREE.BoxGeometry(1, 1, 1), std({ roughness: .85 }));
  mk(leafInst, new THREE.SphereGeometry(1, 10, 8), std({ roughness: .8 }));
  mk(panelInst, new THREE.BoxGeometry(1, 1, 1), M.woodDark);
  mk(balusterInst, new THREE.CylinderGeometry(1, 1.25, 1, 10), M.brass);
  mk(scallopInst, new THREE.SphereGeometry(1, 12, 8), M.gold);
  mk(keyRingInst, new THREE.TorusGeometry(.055, .014, 8, 18), M.gold);
  mk(keyInst, new THREE.BoxGeometry(1, 1, 1), M.gold);
  mk(candleInst, new THREE.CylinderGeometry(1, 1, 1, 10), M.cream);
  mk(flameInst, new THREE.SphereGeometry(1, 12, 10), M.lampGlow);
  mk(dropInst, new THREE.OctahedronGeometry(1), M.crystal);
  mk(iBoxWoodDark, new THREE.BoxGeometry(1, 1, 1), M.woodDark);
  mk(iBoxWoodMid, new THREE.BoxGeometry(1, 1, 1), M.woodMid);
  mk(iBoxGold, new THREE.BoxGeometry(1, 1, 1), M.gold);
  mk(iCylBrass, new THREE.CylinderGeometry(1, 1, 1, 12), M.brass);
  mk(iCylGold, new THREE.CylinderGeometry(1, 1, 1, 14), M.gold);
  mk(iCylBrassDark, new THREE.CylinderGeometry(1, 1, 1, 12), M.brassDark);
  mk(iCylShade, new THREE.CylinderGeometry(.62, 1, 1, 18, 1, true), M.shadeGlow);
  mk(iCylPot, new THREE.CylinderGeometry(1, .74, 1, 18), M.pot);
  mk(iCylWoodDark, new THREE.CylinderGeometry(1, 1, 1, 12), M.woodDark);
  mk(iSphereGold, new THREE.SphereGeometry(1, 14, 10), M.gold);
  mk(iSphereLamp, new THREE.SphereGeometry(1, 12, 10), M.lampGlow);
  mk(iTorusGold, new THREE.TorusGeometry(1, .13, 10, 28), M.gold);
}

/* ---------------- hotel shell ----------------
   Lobby:  x -14..14, z 2..14, ceiling 5.2 (GRAND)
   Hall:   x -2.4..2.4, z -16..2, ceiling 3.3
   Rooms:  x 2.4..10.4 each side, centres z -13 / -7 / -1, ceiling 3.3 */
const LOBBY_H = 5.2, HALL_H = 3.3;
const doorZ = [-13, -7, -1];

function wallMat(base: THREE.MeshStandardMaterial, len: number, h: number) {
  const m = base.clone();
  const t = (base.map as THREE.Texture).clone();
  t.needsUpdate = true; t.repeat.set(Math.max(1, len / 2.6), Math.max(.6, h / 2.6));
  m.map = t; return m;
}
/* wall along X at fixed z, or along Z at fixed x. Includes baseboard,
   wainscot panels + chair rail, and crown moulding on both faces. */
function wallRun(axis: 'x' | 'z', from: number, to: number, fixed: number, h: number,
  mat: THREE.MeshStandardMaterial, wainscot = true) {
  const len = Math.abs(to - from), mid = (from + to) / 2, m = wallMat(mat, len, h);
  const B = (along: number, hh: number, thick: number, y: number, mm: THREE.Material, off = 0) => {
    if (axis === 'x') return box(along, hh, thick, mm, mid, y, fixed + off);
    return box(thick, hh, along, mm, fixed + off, y, mid);
  };
  const main = B(len, h, .24, h / 2, m);
  if (axis === 'x') addCollider(mid, fixed, len, .24); else addCollider(fixed, mid, .24, len);
  B(len, .18, .32, .09, M.trim);                       // baseboard
  B(len, .16, .34, h - .1, M.gold);                    // crown
  if (wainscot && h > 2.6) {
    B(len, 1.02, .27, .51, M.wainscot);
    B(len, .07, .31, 1.05, M.trim);                    // chair rail
    const panels = Math.max(1, Math.floor(len / 1.7));
    for (let i = 0; i < panels; i++) {
      const c = Math.min(from, to) + (len / panels) * (i + .5), pw = Math.min(1.25, len / panels - .45);
      for (const s of [-1, 1]) {
        const off = s * .15;
        if (axis === 'x') pushInst(panelInst, c, .52, fixed + off, pw, .68, .03);
        else pushInst(panelInst, fixed + off, .52, c, .03, .68, pw);
      }
    }
  }
  return main;
}
/* header panel above an opening (no collider — it's overhead) */
function header(axis: 'x' | 'z', from: number, to: number, fixed: number, yBot: number, yTop: number,
  mat: THREE.MeshStandardMaterial) {
  const len = Math.abs(to - from), mid = (from + to) / 2, h = yTop - yBot;
  if (axis === 'x') box(len, h, .24, wallMat(mat, len, h), mid, yBot + h / 2, fixed);
  else box(.24, h, len, wallMat(mat, len, h), fixed, yBot + h / 2, mid);
}

// floors
plane(28.4, 12.4, M.marbleFloor, 0, 0, 8, -Math.PI / 2);                 // lobby marble
plane(21.2, 18.4, M.woodFloor, 0, -0.005, -7, -Math.PI / 2);             // hall + rooms wood
// ceilings
plane(28.4, 12.4, M.ceiling, 0, LOBBY_H, 8, Math.PI / 2);
{
  const hallCeilTex = ceilingTex.clone(); hallCeilTex.needsUpdate = true;
  hallCeilTex.repeat.set(9, 8);
  plane(21.2, 18.4, std({ map: hallCeilTex, color: 0xb8a8e8, roughness: .95 }), 0, HALL_H, -7, Math.PI / 2);
}

// lobby outer walls
wallRun('x', -14, 14, 14, LOBBY_H, M.lobbyWall);
wallRun('z', 2, 14, -14, LOBBY_H, M.lobbyWall);
wallRun('z', 2, 14, 14, LOBBY_H, M.lobbyWall);
// divider (lobby | hall+rooms) with grand arch opening x -2.1..2.1
wallRun('x', -14, -2.1, 2, LOBBY_H, M.lobbyWall);
wallRun('x', 2.1, 14, 2, LOBBY_H, M.lobbyWall);
header('x', -2.1, 2.1, 2, 3.35, LOBBY_H, M.lobbyWall);
// hall end wall + room outer walls
wallRun('x', -10.4, 10.4, -16, HALL_H, M.hallWall, false);
wallRun('z', -16, 2, -10.4, HALL_H, M.roomWallA);
wallRun('z', -16, 2, 10.4, HALL_H, M.roomWallB);
// hall side walls with door gaps (1.16 wide, 2.28 high)
for (const sx of [-2.4, 2.4]) {
  const edges = [-16];
  for (const dz of doorZ) edges.push(dz - .58, dz + .58);
  edges.push(2);
  for (let i = 0; i < edges.length; i += 2) wallRun('z', edges[i], edges[i + 1], sx, HALL_H, M.hallWall, false);
  for (const dz of doorZ) header('z', dz - .58, dz + .58, sx, 2.28, HALL_H, M.hallWall);
}
const roomMats = [M.roomWallA, M.roomWallB, M.roomWallC];
/* room-side wall liners so rooms aren't hallway-purple inside */
for (const sx of [-1, 1]) doorZ.forEach((cz, i) => {
  const mat = wallMat(roomMats[i], 6, HALL_H);
  const ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
  for (const [z0, z1] of [[cz - 3, cz - .58], [cz + .58, cz + 3]] as const) {
    plane(z1 - z0, HALL_H, mat, sx * 2.535, HALL_H / 2, (z0 + z1) / 2, 0, ry);
    box(.05, 1.02, z1 - z0, M.wainscot, sx * 2.56, .51, (z0 + z1) / 2);
    box(.08, .07, z1 - z0, M.trim, sx * 2.57, 1.05, (z0 + z1) / 2);
  }
  plane(1.16, HALL_H - 2.28, mat, sx * 2.535, (HALL_H + 2.28) / 2, cz, 0, ry);
});
// room divider walls
for (const sx of [-1, 1]) {
  wallRun('x', sx * 2.4, sx * 10.4, -10, HALL_H, roomMats[1]);
  wallRun('x', sx * 2.4, sx * 10.4, -4, HALL_H, roomMats[2]);
}

/* grand arch trim + pilasters at the hallway opening */
{
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.1, .17, 12, 40, Math.PI), M.gold);
  arch.position.set(0, 3.35, 2.18); arch.scale.y = .78; arch.castShadow = true; world.add(arch);
  const arch2 = new THREE.Mesh(new THREE.TorusGeometry(1.86, .09, 10, 40, Math.PI), M.trim);
  arch2.position.set(0, 3.35, 2.2); arch2.scale.y = .78; world.add(arch2);
  for (const sx of [-1, 1]) {
    box(.55, 3.35, .5, M.marble, sx * 2.32, 1.675, 2.1, true);
    box(.72, .3, .62, M.gold, sx * 2.32, 3.28, 2.1);
    box(.72, .42, .62, M.trim, sx * 2.32, .21, 2.1);
    ball(.13, M.gold, sx * 2.32, 3.62, 2.22);
  }
  // hanging RECEPTION sign under the arch
  box(2.75, .8, .09, M.woodDark, 0, 3.02, 2.72);
  sign('RECEPTION', 2.6, .68, 0, 3.02, 2.78);
  sign('RECEPTION', 2.6, .68, 0, 3.02, 2.66, Math.PI);
  for (const sx of [-1, 1]) cyl(.018, .018, .62, M.brassDark, sx * 1.05, 3.72, 2.72, world, 8);
}
/* mezzanine balconies flanking the arch (decorative, railed) */
for (const sx of [-1, 1]) {
  const x0 = sx * 2.9, x1 = sx * 13.7, cx = (x0 + x1) / 2, len = Math.abs(x1 - x0);
  box(len, .22, 1.5, M.woodDark, cx, 3.42, 2.95);
  box(len, .1, .14, M.gold, cx, 3.3, 3.68);
  box(len, .09, .12, M.trim, cx, 4.32, 3.62);                    // handrail
  const n = Math.floor(len / .42);
  for (let i = 0; i <= n; i++) {
    const bx = x0 + (x1 - x0) * (i / n);
    pushInst(balusterInst, bx, 3.92, 3.62, .04, .78, .04);
  }
  // fake upstairs doors on the balcony wall
  for (let i = 0; i < 4; i++) {
    const dx = sx * (4.6 + i * 2.7);
    box(1.05, 1.62, .1, M.doorMat, dx, 4.34, 2.18);
    box(.78, 1.3, .06, M.doorPanel, dx, 4.34, 2.25);
    ball(.05, M.gold, dx + sx * .36, 4.3, 2.32);
  }
}
/* marble columns framing the central aisle */
function column(x: number, z: number) {
  cyl(.5, .56, .34, M.trim, x, .17, z, world, 24);
  cyl(.42, .46, 4.3, M.marble, x, 2.49, z, world, 24);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(.45, .05, 10, 28), M.gold);
  ring1.rotation.x = Math.PI / 2; ring1.position.set(x, .52, z); world.add(ring1);
  const ring2 = ring1.clone(); ring2.position.y = 4.5; world.add(ring2);
  cyl(.56, .46, .34, M.gold, x, 4.81, z, world, 24);
  box(1.15, .24, 1.15, M.trim, x, 5.08, z);
  addCollider(x, z, 1.05, 1.05);
  blob(x, z, 1.7, 1.7);
}
column(-6.6, 4.1); column(6.6, 4.1); column(-6.6, 11.7); column(6.6, 11.7);

/* rugs (slightly raised, no z-fighting) */
function rug(w: number, d: number, x: number, z: number, tex: THREE.Texture) {
  const m = plane(w, d, std({ map: tex, roughness: .97 }), x, .016, z, -Math.PI / 2);
  m.receiveShadow = true; return m;
}
rug(10.5, 7.4, 0, 9.9, carpetTex('#5c1120', '#2e1548', '#d9a441'));       // grand lobby rug
plane(3.1, 17.4, std({ map: runnerTex, roughness: .97 }), 0, .016, -7, -Math.PI / 2);
for (const sx of [-1, 1]) for (const cz of doorZ)
  rug(5.2, 3.9, sx * 6.4, cz, carpetTex('#274b73', '#5e2a3e', '#d9a441'));

/* ---------------- windows: curtains CLOSED everywhere ---------------- */
function foldedCurtain(w: number, h: number, mat: THREE.Material) {
  const geo = new THREE.PlaneGeometry(w, h, 96, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const fold = Math.sin((x / w) * Math.PI * 14) * .075 + Math.sin((x / w) * Math.PI * 5 + 1.3) * .04;
    const flare = 1 + (0.5 - (y / h + .5)) * .05;             // gentle flare, clean hem
    pos.setZ(i, fold * flare);
    pos.setX(i, x * flare);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function windowUnit(x: number, z: number, ry: number, w = 2.0, h = 2.5, sillY = .85) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  const cy = sillY + h / 2;
  // night-blue glow rim behind the closed curtains (edges + centre seam)
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w + .24, h + .18), M.blueGlow);
  glow.position.set(0, cy, .015); g.add(glow);
  const night = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.nightGlow);
  night.position.set(0, cy, .03); g.add(night);
  /* solid velvet backing so no dark gaps show through the folds/hem */
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(w + .3, h + .42),
    std({ map: curtainTex, color: 0x8a5a68, roughness: .98 }));
  backing.position.set(0, cy + .04, .09); g.add(backing);
  // frame + mullions (mostly hidden behind curtains, edges show)
  const fr = (fw: number, fh: number, fx: number, fy: number) => {
    instAt(iBoxWoodDark, x, 0, z, ry, fx, fy, .05, fw, fh, .1);
  };
  fr(w + .24, .14, 0, sillY + h + .05); fr(w + .34, .12, 0, sillY - .04);
  fr(.14, h + .2, -w / 2 - .05, cy); fr(.14, h + .2, w / 2 + .05, cy);
  // two closed curtain panels meeting in the middle
  for (const s of [-1, 1]) {
    const panel = foldedCurtain(w / 2 + .16, h + .34, M.curtain);
    panel.position.set(s * (w / 4 - .015), cy + .06, .17);
    g.add(panel);
    instAt(iBoxGold, x, 0, z, ry, s * (w / 4), sillY - .16, .2, w / 2 + .1, .07, .05);
  }
  // pelmet / valance with scalloped gold trim
  const pelmet = foldedCurtain(w + .5, .52, M.curtain);
  pelmet.position.set(0, sillY + h + .22, .24); g.add(pelmet);
  const n = Math.floor((w + .4) / .3);
  for (let i = 0; i <= n; i++) {
    const lx = -(w + .4) / 2 + i * .3, lz = .3;
    pushInst(scallopInst,
      x + Math.cos(ry) * lx + Math.sin(ry) * lz, sillY + h - .05,
      z - Math.sin(ry) * lx + Math.cos(ry) * lz, .075, .049, .075);
  }
  // rod + finials
  instAt(iCylGold, x, 0, z, ry, 0, sillY + h + .52, .22, .035, w + .8, .035, [0, 0, Math.PI / 2]);
  for (const s of [-1, 1])
    instAt(iSphereGold, x, 0, z, ry, s * (w / 2 + .44), sillY + h + .52, .22, .085, .085, .085);
  return g;
}
// lobby south wall (facing -z into lobby => ry PI), tall grand windows
windowUnit(-10.6, 13.86, Math.PI, 2.3, 3.1, .8);
windowUnit(-5.4, 13.86, Math.PI, 2.3, 3.1, .8);
windowUnit(5.4, 13.86, Math.PI, 2.3, 3.1, .8);
windowUnit(10.6, 13.86, Math.PI, 2.3, 3.1, .8);
// one closed-curtain window per guest room (outer wall)
for (const cz of doorZ) {
  windowUnit(-10.26, cz, Math.PI / 2, 2.0, 2.2, .8);
  windowUnit(10.26, cz, -Math.PI / 2, 2.0, 2.2, .8);
}

/* ---------------- paintings & sconces (never overlapping) ---------------- */
function painting(x: number, y: number, z: number, ry: number, kind: number, w = .95, h = 1.2) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  instAt(iBoxGold, x, y, z, ry, 0, 0, 0, w + .18, h + .18, .08);
  instAt(iBoxWoodDark, x, y, z, ry, 0, 0, 0, w + .07, h + .07, .09);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    std({ map: paintingTex(kind), roughness: .75 }));
  art.position.z = .052; g.add(art);
  for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
    instAt(iSphereGold, x, y, z, ry, cx * (w / 2 + .07), cy * (h / 2 + .07), .05, .055, .055, .055);
  // picture light bar above the frame
  instAt(iCylBrass, x, y, z, ry, 0, h / 2 + .2, .16, .03, w * .8, .03, [0, 0, Math.PI / 2]);
  instAt(iSphereLamp, x, y, z, ry, 0, h / 2 + .15, .16, w * .36, .022, .022);
}
function sconce(x: number, y: number, z: number, ry: number) {
  instAt(iBoxGold, x, y, z, ry, 0, 0, .03, .17, .4, .05);
  instAt(iSphereGold, x, y, z, ry, 0, .14, .06, .06, .06, .06);
  instAt(iCylBrass, x, y, z, ry, 0, -.02, .17, .025, .34, .025, [Math.PI / 2 - .35, 0, 0]);
  instAt(iCylShade, x, y, z, ry, 0, .12, .32, .19, .24, .19);
  instAt(iSphereLamp, x, y, z, ry, 0, .05, .32, .06, .06, .06);
}
/* Hallway: paintings and sconces alternate on opposite walls, midway
   between doors — metres away from each other and from the plaques. */
painting(-2.24, 2.02, -10, Math.PI / 2, 0, .85, 1.08);
sconce(2.26, 2.3, -10, -Math.PI / 2);
sconce(-2.26, 2.3, -4, Math.PI / 2);
painting(2.24, 2.02, -4, -Math.PI / 2, 1, .85, 1.08);
sconce(-2.26, 2.3, 1.1, Math.PI / 2);
sconce(2.26, 2.3, 1.1, -Math.PI / 2);
// lobby side walls: big paintings + sconces well apart
painting(-13.84, 2.9, 5.2, Math.PI / 2, 2, 1.5, 1.9);
painting(13.84, 2.9, 5.2, -Math.PI / 2, 3, 1.5, 1.9);
sconce(-13.86, 3.1, 10.9, Math.PI / 2); sconce(13.86, 3.1, 10.9, -Math.PI / 2);
sconce(-13.86, 3.1, 2.9, Math.PI / 2); sconce(13.86, 3.1, 2.9, -Math.PI / 2);
// room paintings on divider walls, sconce offset sideways — no overlap
for (const sx of [-1, 1]) doorZ.forEach((cz, i) => {
  painting(sx * 5.1, 2.05, cz - 2.84, 0, i + (sx > 0 ? 3 : 0), .9, 1.12);
  sconce(sx * 3.55, 2.32, cz - 2.86, 0);
});

/* ---------------- chandeliers & ceiling lights ---------------- */
function chandelier(x: number, z: number, dropY: number, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); world.add(g);
  const topY = LOBBY_H, ringY = dropY;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, topY - ringY, 10), M.brassDark);
  rod.position.y = (topY + ringY) / 2; g.add(rod);
  ball(.11 * scale, M.gold, 0, topY - .16, 0, g);
  for (const [r, ry, candles] of [[.95, 0, 8], [.62, .42, 6]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * scale, .045 * scale, 10, 44), M.gold);
    ring.rotation.x = Math.PI / 2; ring.position.y = ringY + ry * scale; ring.castShadow = true; g.add(ring);
    for (let i = 0; i < candles; i++) {
      const a = (i / candles) * Math.PI * 2;
      const cx = Math.cos(a) * r * scale, cz = Math.sin(a) * r * scale;
      pushInst(candleInst, x + cx, ringY + ry * scale + .16 * scale, z + cz,
        .028 * scale, .2 * scale, .028 * scale);
      pushInst(flameInst, x + cx, ringY + ry * scale + .32 * scale, z + cz,
        .045 * scale, .068 * scale, .045 * scale);
      pushInst(dropInst, x + cx, ringY + ry * scale - .17 * scale, z + cz,
        .05 * scale, .085 * scale, .05 * scale);
    }
  }
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(.13 * scale), M.crystal);
  finial.scale.y = 1.8; finial.position.y = ringY - .34 * scale; g.add(finial);
}
chandelier(0, 10.3, 3.85, 1.25);        // grand centre chandelier
chandelier(0, 6.0, 4.32, .82);          // over the desk
chandelier(-10.4, 9.6, 4.0, .8);
chandelier(10.4, 9.6, 4.0, .8);
/* flush ceiling lights (hall + rooms) */
function ceilingLight(x: number, z: number, y = HALL_H) {
  pushInst(iCylShade, x, y - .05, z, .42, .09, .42);
  instAt(iTorusGold, x, y - .09, z, 0, 0, 0, 0, .4, .4, .4, [Math.PI / 2, 0, 0]);
  pushInst(iSphereGold, x, y - .13, z, .07, .07, .07);
}
for (const z of [-13, -7, -1]) ceilingLight(0, z);
for (const sx of [-6.4, 6.4]) for (const z of doorZ) ceilingLight(sx, z);
/* hallway ceiling beams */
for (const z of [-10, -4, 1.6]) box(4.8, .2, .3, M.woodDark, 0, HALL_H - .1, z);

/* ---------------- built props ---------------- */
function plant(x: number, z: number, h = 1.45, potR = .3) {
  pushInst(iCylPot, x, .25, z, potR, .5, potR);
  instAt(iTorusGold, x, .5, z, 0, 0, 0, 0, potR, potR, potR, [Math.PI / 2, 0, 0]);
  pushInst(iCylWoodDark, x, .5, z, potR * .92, .05, potR * .92);
  pushInst(iCylWoodDark, x, .5 + (h - .55) / 2, z, .045, h - .55, .045);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + rnd() * .5;
    const tilt = .4 + rnd() * .6, len = .38 + rnd() * .24;
    const baseY = h - .42 + rnd() * .3;
    leafInst.push({
      pos: new THREE.Vector3(
        x + Math.cos(a) * Math.sin(tilt) * len * .8,
        baseY + Math.cos(tilt) * len * .55,
        z + Math.sin(a) * Math.sin(tilt) * len * .8),
      quat: new THREE.Quaternion().setFromEuler(
        new THREE.Euler(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt)),
      scale: new THREE.Vector3(.085, len, .028),
      color: i % 2 ? 0x2e7e4a : 0x3f9e5a,
    });
  }
  addCollider(x, z, potR * 2 + .18, potR * 2 + .18);
  blob(x, z, potR * 2 + .55, potR * 2 + .55);
}
function suitcase(x: number, y: number, z: number, ry: number, color: number, w = .72, h = .5, d = .24) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; world.add(g);
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std({ color, roughness: .65 }));
  body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(.07, h + .015, d + .015), M.woodDark);
    strap.position.set(s * w * .3, h / 2, 0); g.add(strap);
  }
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 8, 18, Math.PI), M.woodDark);
  handle.position.y = h + .01; g.add(handle);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(.12, .08, .015), M.cream);
  tag.position.set(w * .3, h - .1, d / 2 + .02); tag.rotation.z = .3; g.add(tag);
  return g;
}
function luggageCart(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, .09, .68), M.redFabric);
  base.position.y = .3; base.castShadow = true; g.add(base);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.24, .05, .76), M.brass);
  deck.position.y = .24; g.add(deck);
  for (const [px, pz] of [[-.54, -.3], [.54, -.3], [-.54, .3], [.54, .3]] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, 1.5, 12), M.brass);
    post.position.set(px, 1.05, pz); post.castShadow = true; g.add(post);
    ball(.055, M.gold, px, 1.83, pz, g);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(.13, .045, 10, 20), M.black);
    wheel.position.set(px, .14, pz); g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .06, 12), M.gold);
    hub.rotation.x = Math.PI / 2; hub.position.set(px, .14, pz); g.add(hub);
  }
  for (const pz of [-.3, .3]) {
    const archTop = new THREE.Mesh(new THREE.TorusGeometry(.54, .035, 10, 26, Math.PI), M.brass);
    archTop.position.set(0, 1.8, pz); g.add(archTop);
  }
  const cross = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .62, 10), M.brass);
  cross.rotation.x = Math.PI / 2; cross.position.set(0, 2.34, 0); g.add(cross);
  ball(.07, M.gold, 0, 2.4, 0, g);
  const cw = Math.abs(Math.cos(ry)) * 1.3 + Math.abs(Math.sin(ry)) * .85;
  const cd = Math.abs(Math.sin(ry)) * 1.3 + Math.abs(Math.cos(ry)) * .85;
  addCollider(x, z, cw, cd);
  blob(x, z, cw + .45, cd + .45);
  return g;
}
function bookshelf(x: number, z: number, ry: number) {
  const add = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number) => {
    const list = mat === M.woodDark ? iBoxWoodDark : mat === M.gold ? iBoxGold : iBoxWoodMid;
    instAt(list, x, 0, z, ry, px, py, pz, w, h, d);
  };
  add(1.56, 2.2, .07, M.woodDark, 0, 1.1, -.21);
  add(.09, 2.2, .46, M.woodMid, -.735, 1.1, 0); add(.09, 2.2, .46, M.woodMid, .735, 1.1, 0);
  add(1.62, .12, .52, M.woodMid, 0, 2.24, 0); add(1.62, .14, .52, M.woodMid, 0, .07, 0);
  add(1.4, .08, .4, M.gold, 0, 2.33, 0);
  const cols = [0x9e2438, 0x2e7e8e, 0xe8b64c, 0x5b2a86, 0x2e7e5a, 0xb06a28, 0x33507e, 0xd86a8a];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = .16 + shelf * .52;
    if (shelf > 0) add(1.38, .055, .42, M.woodMid, 0, sy - .028, 0);
    let bx = -.64;
    while (bx < .56) {
      const bw = .06 + rnd() * .055, bh = .3 + rnd() * .14;
      const lx = bx + bw / 2, ly = sy + bh / 2, lz = .02;
      const lean = rnd() > .88 ? .14 : 0;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0))
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, lean)));
      bookInst.push({
        pos: new THREE.Vector3(
          x + Math.cos(ry) * lx + Math.sin(ry) * lz, ly,
          z - Math.sin(ry) * lx + Math.cos(ry) * lz),
        quat: q, scale: new THREE.Vector3(bw, bh, .27),
        color: cols[Math.floor(rnd() * 8)],
      });
      bx += bw + .014;
    }
  }
  const cw = Math.abs(Math.cos(ry)) * 1.66 + Math.abs(Math.sin(ry)) * .56;
  const cd = Math.abs(Math.sin(ry)) * 1.66 + Math.abs(Math.cos(ry)) * .56;
  addCollider(x, z, cw, cd);
  blob(x, z, cw + .5, cd + .5);
}
function fireplace(x: number, z: number, ry: number) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; world.add(g);
  const add = (w: number, h: number, d: number, mat: THREE.Material, px: number, py: number, pz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, py, pz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  add(2.3, 2.5, .55, M.marble, 0, 1.25, 0);
  add(1.25, 1.05, .3, M.black, 0, .62, .2);
  add(2.6, .14, .78, M.woodDark, 0, 1.52, .05);                 // mantel shelf
  add(2.6, .1, .9, M.marble, 0, .05, .18);                      // hearth
  for (const s of [-1, 1]) add(.3, 1.5, .66, M.marble, s * .98, .75, .03);
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(.66, .11, 10, 26, Math.PI), M.gold);
  archTop.position.set(0, 1.14, .32); g.add(archTop);
  // logs + flames
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .8, 10), M.woodDark);
    log.rotation.z = Math.PI / 2; log.rotation.y = (i - 1) * .35;
    log.position.set(0, .2 + (i === 1 ? .11 : 0), .3); g.add(log);
  }
  const flameMats = [std({ color: 0xff7a2e, emissive: 0xff5a00, emissiveIntensity: 2.4 }),
    std({ color: 0xffc94d, emissive: 0xffa63d, emissiveIntensity: 2.6 })];
  for (let i = 0; i < 7; i++) {
    const fl = new THREE.Mesh(new THREE.ConeGeometry(.09 + rnd() * .06, .42 + rnd() * .3, 10), flameMats[i % 2]);
    fl.position.set(-.36 + i * .12, .48, .3); fl.rotation.z = (rnd() - .5) * .3; g.add(fl);
  }
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .9),
    std({ color: 0xff8a3d, emissive: 0xff6a00, emissiveIntensity: 1.1, transparent: true, opacity: .35 }));
  glowPlane.position.set(0, .62, .38); g.add(glowPlane);
  // mantel dressing: candlesticks + tiny clock
  for (const s of [-1, 1]) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(.03, .06, .3, 12), M.gold);
    stick.position.set(s * .95, 1.74, .05); g.add(stick);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(.04, 10, 8), M.lampGlow);
    fl.scale.y = 1.6; fl.position.set(s * .95, 1.98, .05); g.add(fl);
  }
  const cw = Math.abs(Math.cos(ry)) * 2.7 + Math.abs(Math.sin(ry)) * 1.0;
  const cd = Math.abs(Math.sin(ry)) * 2.7 + Math.abs(Math.cos(ry)) * 1.0;
  addCollider(x, z, cw, cd);
  blob(x, z, cw + .4, cd + .7);
}

/* ---------------- entrance (fixed glass double doors) ---------------- */
{
  box(3.7, 3.6, .2, M.woodDark, 0, 1.8, 13.9, true);
  for (const sx of [-1, 1]) {
    box(1.42, 3.25, .14, M.trim, sx * .76, 1.625, 13.82);
    plane(1.08, 2.2, M.nightGlow, sx * .76, 2.05, 13.74, 0, Math.PI);
    box(1.08, .62, .05, M.woodDark, sx * .76, .48, 13.74);
    box(.07, 2.2, .06, M.gold, sx * .76, 2.05, 13.73);
    box(1.08, .07, .06, M.gold, sx * .76, 2.05, 13.73);
    const handle = cyl(.03, .03, .85, M.gold, sx * .18, 1.35, 13.66);
    ball(.05, M.gold, sx * .18, 1.8, 13.66); ball(.05, M.gold, sx * .18, .9, 13.66);
    void handle;
  }
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1.28, 32, 0, Math.PI), M.nightGlow);
  fan.position.set(0, 3.58, 13.8); fan.rotation.y = Math.PI; world.add(fan);
  const fanRim = new THREE.Mesh(new THREE.TorusGeometry(1.28, .08, 10, 36, Math.PI), M.gold);
  fanRim.position.set(0, 3.58, 13.78); world.add(fanRim);
  sign('HOTEL', 2.0, .54, 0, 4.95, 13.8, Math.PI);
  // red carpet + rope barriers either side of the entrance
  plane(3.4, 2.6, std({ map: runnerTex, roughness: .97 }), 0, .02, 12.4, -Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const pz of [11.4, 13.0]) {
      cyl(.16, .2, .06, M.gold, sx * 2.3, .03, pz);
      cyl(.035, .035, .92, M.brass, sx * 2.3, .5, pz);
      ball(.07, M.gold, sx * 2.3, 1.0, pz);
      addCollider(sx * 2.3, pz, .4, .4);
    }
    addCollider(sx * 2.3, 12.2, .36, 1.95);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(.8, .045, 8, 24, Math.PI), M.redFabric);
    rope.position.set(sx * 2.3, .98, 12.2); rope.rotation.y = Math.PI / 2; rope.rotation.z = Math.PI;
    rope.scale.y = .42; world.add(rope);
  }
}

/* ---------------- front desk, bell, clock, key rack ---------------- */
let bellRings = 0;
const bellGroup = new THREE.Group();
let bellAnim = 0;
{
  const DZ = 6.0;
  box(8.0, 1.06, 1.25, M.woodDark, 0, .53, DZ, true);
  blob(0, DZ + .25, 9.2, 2.6);
  box(8.4, .11, 1.55, M.marble, 0, 1.115, DZ);
  box(8.0, .13, .07, M.gold, 0, .94, DZ + .65);
  box(8.0, .1, .07, M.gold, 0, .1, DZ + .65);
  for (let i = 0; i < 5; i++) {
    const px = -3.2 + i * 1.6;
    box(1.3, .66, .05, M.woodMid, px, .52, DZ + .64);
    box(1.08, .48, .04, M.woodDark, px, .52, DZ + .67);
    const boss = ball(.055, M.gold, px, .52, DZ + .7); boss.scale.z = .55;
  }
  for (const sx of [-1, 1]) {  // desk end pillars
    box(.42, 1.3, 1.45, M.trim, sx * 4.05, .65, DZ, true);
    ball(.14, M.gold, sx * 4.05, 1.44, DZ);
  }
  /* THE BELL — polished brass dome, wooden base, button on top */
  bellGroup.position.set(-.95, 1.17, DZ + .42); world.add(bellGroup);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.17, .19, .045, 26), M.woodDark);
  base.position.y = .022; base.castShadow = true; bellGroup.add(base);
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(.165, .018, 10, 30), M.gold);
  baseRing.rotation.x = Math.PI / 2; baseRing.position.y = .05; bellGroup.add(baseRing);
  const domePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, a = t * Math.PI * .52;
    domePts.push(new THREE.Vector2(Math.max(.012, Math.cos(a) * .145), Math.sin(a) * .125));
  }
  const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 36),
    std({ color: 0xf2c14e, roughness: .12, metalness: 1 }));
  dome.position.y = .045; dome.castShadow = true; bellGroup.add(dome);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .07, 10), M.brassDark);
  stem.position.y = .2; bellGroup.add(stem);
  const button = new THREE.Mesh(new THREE.SphereGeometry(.038, 16, 12), M.black);
  button.position.y = .245; button.scale.y = .75; bellGroup.add(button);
  interactables.push({
    x: -.95, z: DZ + .42, radius: 2.3, priority: 1.2,
    label: () => '🛎️ Tap / E — ring the bell',
    action: () => ringBell(),
  });
  /* guest ledger + quill, rotary phone, desk lamps, papers */
  const ledger = box(.62, .055, .46, M.redFabric, .45, 1.2, DZ + .3); ledger.rotation.y = .28;
  const pages = box(.56, .02, .4, M.white, .45, 1.235, DZ + .3); pages.rotation.y = .28;
  box(.5, .012, .34, M.cream, 1.35, 1.18, DZ + .42).rotation.y = -.18;
  {
    const px = 2.35, pz = DZ + .18;
    box(.42, .16, .34, M.black, px, 1.25, pz);
    const dial = cyl(.11, .11, .03, M.cream, px, 1.35, pz + .1, world, 22);
    dial.rotation.x = .7;
    const handset = box(.44, .07, .11, M.black, px, 1.4, pz - .06);
    handset.rotation.z = .04;
    ball(.065, M.black, px - .2, 1.4, pz - .06); ball(.065, M.black, px + .2, 1.4, pz - .06);
  }
  for (const sx of [-1, 1]) {
    const lx = sx * 3.45, lz = DZ - .25;
    cyl(.13, .16, .04, M.brassDark, lx, 1.19, lz);
    const stem2 = cyl(.022, .022, .46, M.brass, lx, 1.44, lz);
    stem2.rotation.z = sx * .16;
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.15, .23, .24, 22, 1, true), M.shadeGlow);
    shade.position.set(lx - sx * .08, 1.72, lz); world.add(shade);
    ball(.05, M.lampGlow, lx - sx * .08, 1.65, lz);
  }
  /* key rack (left of arch) */
  box(2.5, 1.7, .1, M.woodDark, -4.9, 1.95, 2.2);
  box(2.3, 1.5, .06, M.redFabric, -4.9, 1.95, 2.26);
  sign('KEYS', 1.15, .36, -4.9, 3.06, 2.22, 0, '#ffe9a8', '#3a1d5e', '900 84px Trebuchet MS, sans-serif');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const kx = -5.85 + c * .38, ky = 2.52 - r * .5;
    cyl(.02, .02, .12, M.gold, kx, ky, 2.34).rotation.x = Math.PI / 2;
    if ((r * 6 + c) % 4 !== 3) {  // most hooks hold a key
      pushInst(keyRingInst, kx, ky - .1, 2.4, 1, 1, 1);
      pushInst(keyInst, kx, ky - .24, 2.4, .045, .17, .025);
      pushInst(keyInst, kx + .05, ky - .16, 2.4, .09, .05, .03, 0x9e2438);
    }
  }
}
/* THE CLOCK — big detailed wall clock right of the arch, hands move */
const clockHands = { hour: new THREE.Group(), minute: new THREE.Group() };
{
  const cx = 4.9, cy = 2.48, cz = 2.24;
  const caseMesh = cyl(.78, .78, .14, M.woodDark, cx, cy, cz, world, 40);
  caseMesh.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.78, .07, 14, 48), M.gold);
  rim.position.set(cx, cy, cz + .07); rim.castShadow = true; world.add(rim);
  const face = new THREE.Mesh(new THREE.CircleGeometry(.74, 44),
    std({ map: clockFaceTex, roughness: .5 }));
  face.position.set(cx, cy, cz + .075); world.add(face);
  const handMat = std({ color: 0x241538, roughness: .4, metalness: .4 });
  const mkHand = (len: number, wid: number, tail: number) => {
    const g = new THREE.Group(); g.position.set(cx, cy, cz + .1);
    const shape = new THREE.Shape();
    shape.moveTo(-wid, -tail); shape.lineTo(0, len); shape.lineTo(wid, -tail); shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .015, bevelEnabled: false }), handMat);
    g.add(mesh); world.add(g); return g;
  };
  clockHands.hour = mkHand(.42, .055, .12);
  clockHands.minute = mkHand(.62, .04, .15);
  clockHands.minute.position.z = cz + .12;
  ball(.055, M.gold, cx, cy, cz + .14);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(.74, 44),
    std({ color: 0xcfe0ff, transparent: true, opacity: .1, roughness: .05, metalness: .4 }));
  glass.position.set(cx, cy, cz + .16); world.add(glass);
  // pendulum cabinet below the clock
  box(.62, .95, .16, M.woodDark, cx, 1.08, 2.2);
  box(.46, .8, .05, std({ color: 0x1a2440, emissive: 0x2a3a7e, emissiveIntensity: .35, roughness: .2 }), cx, 1.08, 2.29);
}
const pendulum = new THREE.Group();
{
  pendulum.position.set(4.9, 1.46, 2.33); world.add(pendulum);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .5, 8), M.brass);
  rod.position.y = -.25; pendulum.add(rod);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .035, 24), M.gold);
  bob.rotation.x = Math.PI / 2; bob.position.y = -.54; pendulum.add(bob);
}
function updateClock() {
  const mins = gameMinutes % (12 * 60);
  clockHands.minute.rotation.z = -((gameMinutes % 60) / 60) * Math.PI * 2;
  clockHands.hour.rotation.z = -(mins / (12 * 60)) * Math.PI * 2;
}
updateClock();

/* ---------------- elevator (doors closed; weird events may open them) ---------------- */
const elevatorDoors: { group: THREE.Group; sx: number; openAmt: number }[] = [];
let elevatorOpenT = 0;  // >0 while the empty elevator stands open
{
  box(3.0, 3.05, .22, M.woodDark, 0, 1.525, -15.88, true);
  box(2.7, .28, .3, M.gold, 0, 2.92, -15.84);
  for (const sx of [-1, 1]) {
    const dg = new THREE.Group(); dg.position.set(sx * .55, 0, -15.74); world.add(dg);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.62, .12), M.elevatorMetal);
    slab.position.y = 1.31; slab.castShadow = true; slab.receiveShadow = true; dg.add(slab);
    for (const [w, h, y, mat] of [[.82, 1.05, 1.95, M.brass], [.82, .85, .68, M.brass],
        [.6, .8, 1.95, M.elevatorMetal], [.6, .6, .68, M.elevatorMetal]] as const) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, .05), mat);
      panel.position.set(0, y, .08 + (w === .6 ? .03 : 0)); dg.add(panel);
    }
    elevatorDoors.push({ group: dg, sx, openAmt: 0 });
    addCollider(sx * .55, -15.74, 1.08, .3);
  }
  /* dark shaft revealed when the elevator opens by itself */
  box(2.2, 2.62, .1, std({ color: 0x07040f, roughness: 1 }), 0, 1.31, -15.86);
  box(.06, 2.62, .14, M.brassDark, 0, 1.31, -15.72);
  sign('▲ 1', 1.05, .34, 0, 2.68, -15.66, 0, '#ffe9a8', '#1c1440', '900 96px Trebuchet MS, sans-serif');
  box(.2, .44, .08, M.brassDark, 1.78, 1.3, -15.86);
  const btn = cyl(.05, .05, .05, M.lampGlow, 1.78, 1.4, -15.8); btn.rotation.x = Math.PI / 2;
  const btn2 = cyl(.05, .05, .05, M.brass, 1.78, 1.2, -15.8); btn2.rotation.x = Math.PI / 2;
  sconce(-1.95, 2.35, -15.86, 0); sconce(1.95, 2.35, -15.86, 0);
  sign('ELEVATOR', 1.5, .34, 0, 3.13, -15.6, 0, '#ffe9a8', '#3a1d5e', '900 72px Trebuchet MS, sans-serif');
}

/* ---------------- room doors: CLOSED, tap/E to swing ---------------- */
interface Door {
  num: number; hinge: THREE.Group; open: boolean; angle: number; target: number;
  sx: number; dz: number; blocker: Collider; leafCollider: Collider;
}
const doors: Door[] = [];
const roomNums: Record<string, number> = {};
doorZ.forEach((dz, i) => { roomNums[`-1,${dz}`] = 101 + i * 2; roomNums[`1,${dz}`] = 102 + i * 2; });
for (const sx of [-1, 1]) for (const dz of doorZ) {
  const num = roomNums[`${sx},${dz}`];
  const wx = sx * 2.4;
  // frame jambs + lintel (hall side and room side trim)
  box(.36, 2.34, .16, M.trim, wx, 1.17, dz - .66);
  box(.36, 2.34, .16, M.trim, wx, 1.17, dz + .66);
  box(.36, .18, 1.48, M.trim, wx, 2.36, dz);
  box(.4, .07, 1.2, M.brassDark, wx, .035, dz);          // threshold plate
  // number plaque on hallway wall beside the door (clear of sconces)
  sign(String(num), .56, .34, sx * 2.24, 1.78, dz + .98, sx > 0 ? -Math.PI / 2 : Math.PI / 2,
    '#ffe9a8', '#3a1d5e', '900 110px Trebuchet MS, sans-serif');
  const plaqueBack = box(.05, .44, .66, M.gold, sx * 2.27, 1.78, dz + .98);
  void plaqueBack;
  // hinge at the dz-.58 jamb; leaf swings INTO the room
  const hinge = new THREE.Group();
  hinge.position.set(wx, 0, dz - .56);
  world.add(hinge);
  const leaf = new THREE.Group(); hinge.add(leaf);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(.08, 2.24, 1.12), M.doorMat);
  slab.position.set(0, 1.12, .56); slab.castShadow = true; slab.receiveShadow = true; leaf.add(slab);
  for (const face of [-1, 1]) {
    for (const [py, ph] of [[1.52, .7], [.6, .9]] as const) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(.035, ph, .78), M.doorPanel);
      panel.position.set(face * .055, py, .56); panel.castShadow = true; leaf.add(panel);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(.02, ph - .18, .6), M.doorMat);
      inset.position.set(face * .075, py, .56); leaf.add(inset);
    }
    const kick = new THREE.Mesh(new THREE.BoxGeometry(.025, .24, 1.0), M.brass);
    kick.position.set(face * .055, .14, .56); leaf.add(kick);
    const knobBase = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .04, 14), M.gold);
    knobBase.rotation.z = Math.PI / 2; knobBase.position.set(face * .07, 1.05, 1.0); leaf.add(knobBase);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(.062, 16, 12), M.gold);
    knob.position.set(face * .13, 1.05, 1.0); knob.castShadow = true; leaf.add(knob);
  }
  const peep = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .12, 12), M.gold);
  peep.rotation.z = Math.PI / 2; peep.position.set(0, 1.62, .56); leaf.add(peep);
  // number on the door itself (hall face)
  const numTex = textTex(String(num), '#ffe9a8', '#3a1d5e', '900 110px Trebuchet MS, sans-serif');
  const numPlane = new THREE.Mesh(new THREE.PlaneGeometry(.42, .24),
    std({ map: numTex, emissive: 0xffffff, emissiveMap: numTex, emissiveIntensity: .3 }));
  numPlane.position.set(-sx * .085, 2.05, .56);
  numPlane.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
  leaf.add(numPlane);
  const blocker = addCollider(wx, dz, .5, 1.24);            // doorway, active unless wide open
  const leafCollider = addCollider(wx, dz, .3, 1.2);        // follows the swung leaf
  leafCollider.enabled = false;
  const door: Door = { num, hinge, open: false, angle: 0, target: 0, sx, dz, blocker, leafCollider };
  doors.push(door);
  interactables.push({
    x: wx, z: dz, radius: 2.1,
    label: () => door.open ? `🚪 Tap / E — close door ${num}` : `🚪 Tap / E — open door ${num}`,
    action: () => toggleDoor(door),
  });
}
function toggleDoor(door: Door) {
  if (door.open) {
    // don't slam it on the player standing in the doorway
    if (Math.abs(player.x - door.sx * 2.4) < .85 && Math.abs(player.z - door.dz) < .95) return;
    door.open = false; door.target = 0;
  } else {
    door.open = true; door.target = door.sx * 1.92;   // swing into the room, ~110°
  }
  creak();
}
function updateDoors(dt: number) {
  for (const door of doors) {
    const diff = door.target - door.angle;
    if (Math.abs(diff) > .0005) {
      door.angle += diff * Math.min(1, dt * 5.2);
      door.hinge.rotation.y = door.angle;
    }
    const a = Math.abs(door.angle);
    door.blocker.enabled = a < 1.05;                  // passable once swung wide
    door.leafCollider.enabled = a >= .35;
    if (door.leafCollider.enabled) {
      // leaf centre after rotation about the hinge
      const lx = door.sx * 2.4 + Math.sin(door.angle) * .56;
      const lz = door.dz - .56 + Math.cos(door.angle) * .56;
      const w = Math.abs(Math.cos(door.angle)) * .3 + Math.abs(Math.sin(door.angle)) * 1.2;
      const d = Math.abs(Math.sin(door.angle)) * .3 + Math.abs(Math.cos(door.angle)) * 1.2;
      door.leafCollider.minX = lx - w / 2; door.leafCollider.maxX = lx + w / 2;
      door.leafCollider.minZ = lz - d / 2; door.leafCollider.maxZ = lz + d / 2;
    }
  }
}

/* ---------------- furniture placement ----------------
   Every Kenney model is scaled to REAL-WORLD dimensions (metres):
   sofa 2.25×0.95, armchair 0.95×0.95, bench 1.8×0.55, bed 2.15 long,
   desk chair 0.95 tall, coffee table 0.45, floor lamp 1.7, etc.
   dims = [width, height, depth] in the model's local axes. */
interface Place {
  file: string; x: number; z: number; ry?: number;
  dims: [number, number, number]; y?: number;
  collide?: boolean; carpet?: number;
}
const placements: Place[] = [];
const tvMats: THREE.MeshStandardMaterial[] = [];
const P = (p: Place) => placements.push(p);

/* lobby seating groups (left / right), facing the fireplaces' side walls */
for (const sx of [-1, 1]) {
  const gx = sx * 10.6;
  // sofa against side wall facing centre, two armchairs facing it
  P({ file: 'loungeSofa', carpet: 0x701c2e, x: sx * 12.9, z: 8.0, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, dims: [2.25, .95, .95], collide: true });
  P({ file: 'loungeChair', carpet: 0x701c2e, x: sx * 10.7, z: 6.95, ry: sx > 0 ? Math.PI / 2 + .35 : -Math.PI / 2 - .35, dims: [.95, .95, .9], collide: true });
  P({ file: 'loungeChair', carpet: 0x701c2e, x: sx * 10.7, z: 9.05, ry: sx > 0 ? Math.PI / 2 - .35 : -Math.PI / 2 + .35, dims: [.95, .95, .9], collide: true });
  P({ file: 'tableCoffee', x: sx * 11.85, z: 8.0, ry: Math.PI / 2, dims: [1.25, .45, .7], collide: true });
  /* throw pillows + draped blanket so sofa/chair backs aren't plain boxes */
  for (const [px, pz, col] of [[sx * 12.72, 7.35, 0xd9a441], [sx * 12.72, 8.65, 0x2e7e8e],
      [sx * 10.86, 6.95, 0xff8fab], [sx * 10.86, 9.05, 0x7be382]] as const) {
    const pil = new THREE.Mesh(new THREE.SphereGeometry(.24, 16, 12), std({ color: col, roughness: .97 }));
    pil.scale.set(.55, 1.05, 1.05); pil.position.set(px, .78, pz);
    pil.rotation.z = sx * .16; pil.castShadow = true; world.add(pil);
  }
  box(.5, .07, 1.15, std({ color: 0xd9a441, roughness: .97 }), sx * 13.18, .99, 8.0);
  P({ file: 'books', x: sx * 11.85, z: 7.75, ry: .5, dims: [.32, .16, .24], y: .45 });
  P({ file: 'plantSmall1', x: sx * 11.85, z: 8.35, dims: [.3, .34, .3], y: .45 });
  P({ file: 'lampRoundFloor', x: sx * 13.35, z: 6.35, dims: [.46, 1.7, .46], collide: true });
  P({ file: 'lampRoundFloor', x: sx * 13.35, z: 9.65, dims: [.46, 1.7, .46], collide: true });
  fireplace(sx * 13.62, 12.1, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  P({ file: 'loungeChair', carpet: 0x2e6e52, x: sx * 11.9, z: 12.1, ry: sx > 0 ? Math.PI / 2 : -Math.PI / 2, dims: [.95, .95, .9], collide: true });
  P({ file: 'sideTableDrawers', x: sx * 11.9, z: 10.95, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2, dims: [1.0, .55, .45], collide: true });
  bookshelf(sx * 12.6, 2.62, 0);
  bookshelf(sx * 10.85, 2.62, 0);
  plant(sx * 8.9, 3.05, 1.6, .34);
  plant(sx * 13.1, 3.5, 1.5, .32);
  P({ file: 'benchCushion', x: sx * 8.2, z: 13.35, dims: [1.8, .55, .55], collide: true });
  P({ file: 'trashcan', x: sx * 6.9, z: 13.45, dims: [.42, .68, .42], collide: true });
  void gx;
}
/* entrance luggage: cart + suitcase stack (clear of rope barriers) */
luggageCart(4.5, 12.3, -.42);
suitcase(4.5, .35, 12.3, -.42, 0x2e7e8e, .78, .52, .26);
suitcase(4.43, .87, 12.37, -.3, 0x9e2438, .66, .44, .22);
suitcase(-4.3, 0, 12.5, .25, 0xb06a28, .8, .54, .27);
suitcase(-4.22, .54, 12.44, .12, 0x33507e, .68, .46, .24);
suitcase(-5.35, 0, 12.75, -.15, 0x5b2a86, .74, .5, .25);
addCollider(-4.3, 12.5, 1.0, .7); addCollider(-5.35, 12.75, .85, .6);
P({ file: 'coatRackStanding', x: -6.35, z: 13.35, dims: [.62, 1.85, .62], collide: true });
plant(-3.4, 13.1, 1.5, .32); plant(3.4, 13.1, 1.5, .32);
/* behind the desk: worker chair, cabinet, safe */
P({ file: 'chairDesk', x: -1.6, z: 4.55, ry: Math.PI, dims: [.64, .98, .64], collide: true });
P({ file: 'cabinetBedDrawerTable', x: 3.3, z: 4.5, dims: [.62, .68, .48], collide: true });
{
  box(.85, .95, .7, std({ color: 0x2c3444, roughness: .35, metalness: .7 }), -3.6, .475, 4.45, true);
  const dial = cyl(.13, .13, .06, M.gold, -3.6, .62, 4.83, world, 22); dial.rotation.x = Math.PI / 2;
  box(.6, .06, .04, M.gold, -3.6, .86, 4.82);
}
/* hallway: OPEN and clean (Dawud: no big wooden panels). Only two low
   upholstered benches hugging the walls between doors + plants by the
   elevator. Nothing blocks the walkway or the view. */
function hallBench(sx: number, cz: number) {
  const x = sx * 2.02;
  const g = new THREE.Group(); g.position.set(x, 0, cz); world.add(g);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.52, .16, 1.7), std({ color: 0x7e1c2e, roughness: .95 }));
  seat.position.y = .46; seat.castShadow = true; seat.receiveShadow = true; g.add(seat);
  const seatTop = new THREE.Mesh(new THREE.SphereGeometry(.5, 18, 12), std({ color: 0x9e2438, roughness: .97 }));
  seatTop.scale.set(.52, .16, 1.72); seatTop.position.y = .54; seatTop.castShadow = true; g.add(seatTop);
  const base = new THREE.Mesh(new THREE.BoxGeometry(.44, .34, 1.56), M.woodDark);
  base.position.y = .2; base.castShadow = true; g.add(base);
  for (const dz of [-.72, .72]) for (const dx of [-.17, .17]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .14, 10), M.brassDark);
    leg.position.set(dx, .07, dz); g.add(leg);
  }
  for (const dz of [-.48, .48]) {  // little throw pillows against the wall
    const pil = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12),
      std({ color: dz < 0 ? 0xd9a441 : 0x2e7e8e, roughness: .97 }));
    pil.scale.set(.55, 1.05, 1.05); pil.position.set(sx * .17, .68, dz);
    pil.rotation.z = sx * .18; pil.castShadow = true; g.add(pil);
  }
  addCollider(x, cz, .62, 1.8);
  blob(x, cz, 1.05, 2.15);
}
hallBench(-1, -10);
hallBench(1, -4);
plant(-1.8, -15.05, 1.3, .28); plant(1.8, -15.05, 1.3, .28);

/* guest rooms */
const blanketCols = [0x2e7e8e, 0x9e2438, 0x5b2a86, 0x2e7e5a, 0xb06a28, 0x33507e];
let roomIdx = 0;
for (const sx of [-1, 1]) for (const cz of doorZ) {
  const i = roomIdx++;
  const dbl = i % 2 === 0;
  const bedW = dbl ? 1.8 : 1.15;
  const bedX = sx * 8.55, bedZ = cz - 1.7;               // headboard to divider wall
  P({ file: dbl ? 'bedDouble' : 'bedSingle', x: bedX, z: bedZ, ry: Math.PI, dims: [bedW, 1.02, 2.15], collide: true });
  // blanket + pillows (mattress top ~0.56)
  box(bedW - .06, .13, 1.45, std({ color: blanketCols[i], roughness: .96 }), bedX, .6, bedZ + .28);
  box(bedW - .06, .05, .34, M.white, bedX, .68, bedZ - .32);
  for (const off of dbl ? [-.44, .44] : [0]) {
    const pil = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 14),
      std({ color: 0xf7efdb, roughness: .97 }));
    pil.scale.set(.68, .2, .46); pil.position.set(bedX + off, .71, bedZ - .78);
    pil.rotation.x = -.16; pil.castShadow = true; pil.receiveShadow = true; world.add(pil);
    const pip = new THREE.Mesh(new THREE.TorusGeometry(.5, .016, 8, 36),
      std({ color: blanketCols[i], roughness: .9 }));
    pip.scale.set(.68, .46, 1); pip.position.copy(pil.position);
    pip.rotation.x = Math.PI / 2 - .16; world.add(pip);
  }
  /* folded throw across the foot of the bed */
  box(bedW - .1, .06, .42, std({ color: 0xf0e2c4, roughness: .97 }), bedX, .69, bedZ + .82);
  // nightstands + lamps either side of the bed
  for (const s2 of [-1, 1]) {
    const nx = bedX + s2 * (bedW / 2 + .38);
    if (Math.abs(nx) > 9.95) continue;
    P({ file: 'cabinetBedDrawerTable', x: nx, z: cz - 2.55, dims: [.56, .6, .46], collide: true });
    P({ file: 'lampRoundTable', x: nx, z: cz - 2.55, dims: [.34, .52, .34], y: .6 });
  }
  // desk + chair against the far divider wall
  P({ file: 'desk', x: sx * 8.55, z: cz + 2.5, ry: Math.PI, dims: [1.5, .76, .72], collide: true });
  P({ file: 'chairDesk', x: sx * 8.55, z: cz + 1.72, ry: 0, dims: [.64, .98, .64], collide: true });
  P({ file: 'books', x: sx * 8.15, z: cz + 2.5, ry: -.3, dims: [.32, .16, .24], y: .76 });
  // TV on stand against hallway wall (clear of door swing)
  P({ file: 'sideTableDrawers', x: sx * 2.88, z: cz - 1.75, ry: Math.PI / 2, dims: [1.55, .52, .46], collide: true });
  {
    const tx = sx * 2.88, tz = cz - 1.75;
    box(.09, .84, 1.42, M.black, tx, 1.02, tz, true);
    const staticTex = makeTex(256, 160, (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#16245e'); grad.addColorStop(.7, '#2a3a7e'); grad.addColorStop(1, '#101838');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff6cf';
      for (let n = 0; n < 70; n++) g.fillRect(rnd() * w, rnd() * h * .62, 2, 2);
      g.beginPath(); g.arc(w * .78, h * .26, 17, 0, 7); g.fillStyle = '#ffeeb0'; g.fill();
      g.beginPath(); g.arc(w * .78 - 8, h * .26 - 4, 14, 0, 7); g.fillStyle = '#1c2a66'; g.fill();
      g.fillStyle = '#0b1230';
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .78); g.lineTo(w * .3, h * .6);
      g.lineTo(w * .55, h * .8); g.lineTo(w * .8, h * .66); g.lineTo(w, h * .8); g.lineTo(w, h);
      g.closePath(); g.fill();
      g.fillStyle = '#ffca5f';
      for (let n = 0; n < 12; n++) g.fillRect(10 + rnd() * (w - 20), h * .8 + rnd() * h * .14, 4, 5);
      g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '900 17px Trebuchet MS, sans-serif';
      g.textAlign = 'left'; g.fillText('NIGHT NEWS', 10, 24);
      g.fillStyle = '#ff5a5a'; g.beginPath(); g.arc(w - 16, 18, 6, 0, 7); g.fill();
      for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, y, w, 1.6); }
      for (let n = 0; n < 500; n++) {
        g.fillStyle = `rgba(190,215,255,${rnd() * .22})`;
        g.fillRect(rnd() * w, rnd() * h, 2, 1.4);
      }
    });
    const tvMat = std({ map: staticTex, emissive: 0xaac4ff, emissiveMap: staticTex, emissiveIntensity: .75 });
    tvMats.push(tvMat);
    plane(1.3, .72, tvMat,
      tx + sx * .055, 1.02, tz, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  bookshelf(sx * 2.92, cz + 1.95, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
  // armchair + floor lamp reading corner by the window
  P({ file: 'loungeChair', carpet: 0x2e6e52, x: sx * 9.35, z: cz + .72, ry: sx > 0 ? Math.PI / 2 + .5 : -Math.PI / 2 - .5, dims: [.95, .95, .9], collide: true });
  P({ file: 'lampRoundFloor', x: sx * 9.75, z: cz + 1.95, dims: [.46, 1.7, .46], collide: true });
  plant(sx * 4.35, cz + 1.95, 1.22, .27);
  suitcase(sx * 4.6, 0, cz - 2.45, .2, blanketCols[(i + 2) % 6], .74, .5, .25);
  addCollider(sx * 4.6, cz - 2.45, .9, .6);
  P({ file: 'trashcan', x: sx * 3.85, z: cz - 2.6, dims: [.42, .68, .42], collide: true });
}

buildInstanced();

/* ---------------- lighting: warm pools, soft shadows ---------------- */
scene.add(new THREE.HemisphereLight(0x8fa8ff, 0x3a2415, .5));
scene.add(new THREE.AmbientLight(0xffe0b8, .26));
function warmLight(x: number, y: number, z: number, intensity: number, dist: number, shadow = 0) {
  const l = new THREE.PointLight(0xffc98a, intensity, dist, 1.55);
  l.position.set(x, y, z);
  if (shadow) {
    l.castShadow = true; l.shadow.mapSize.set(shadow, shadow);
    l.shadow.bias = -0.004; l.shadow.camera.near = .3; l.shadow.camera.far = dist;
  }
  scene.add(l); return l;
}
warmLight(0, 3.9, 10.3, 82, 26);              // grand chandelier
warmLight(0, 3.9, 6.0, 85, 19);                // desk chandelier
warmLight(-10.4, 3.8, 9.6, 60, 17);
warmLight(10.4, 3.8, 9.6, 60, 17);
warmLight(0, 2.75, -13, 46, 15);               // hallway
warmLight(0, 2.75, -7, 46, 15);
warmLight(0, 2.75, -1, 46, 15);
/* one soft shadow-casting spot over the lobby centre */
const lobbySpot = new THREE.SpotLight(0xffd9a0, 78, 30, 1.05, .65, 1.4);
lobbySpot.position.set(0, 5.0, 10.3);
lobbySpot.target.position.set(0, 0, 9.6);
lobbySpot.castShadow = true;
lobbySpot.shadow.mapSize.set(1024, 1024);
lobbySpot.shadow.bias = -0.0004;
scene.add(lobbySpot, lobbySpot.target);
for (const sx of [-6.4, 6.4]) for (const z of doorZ) warmLight(sx, 2.65, z, 30, 12);
const moon = new THREE.DirectionalLight(0x9db8ff, .45);
moon.position.set(-8, 10, 20); scene.add(moon);

/* ---------------- Kenney model loading ---------------- */
const F = 'assets/kenney/furniture-kit/';
const loader = new GLTFLoader();
const modelCache = new Map<string, THREE.Object3D>();
let loadFailed = 0;
async function loadModels(onProgress: (p: number) => void) {
  const files = [...new Set(placements.map(p => p.file))];
  let done = 0;
  await Promise.all(files.map(async f => {
    try {
      const gltf = await loader.loadAsync(F + f + '.glb');
      gltf.scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true; mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach(m => {
            const sm = m as THREE.MeshStandardMaterial;
            if (sm.map) sm.map.anisotropy = maxAniso;
            sm.roughness = Math.max(sm.roughness ?? .8, .55);
          });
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
    obj.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const srcMat = mesh.material as THREE.MeshStandardMaterial;
      const m = srcMat.clone();
      switch (srcMat.name) {
        case 'carpet': m.color.set(p.carpet ?? 0x9e2a3a); m.roughness = .95; break;
        case 'carpetWhite': m.color.set(0xf2ead8); m.roughness = .92; break;
        case 'wood': m.color.set(0x7c4f28); m.roughness = .58; break;
        case 'metal': m.color.set(0xc8b088); m.metalness = .82; m.roughness = .34; break;
        case 'metalDark': m.color.set(0x3a4048); m.metalness = .6; break;
        case 'lamp':
          m.color.set(0xffe0b0); m.emissive.set(0xffa63d); m.emissiveIntensity = 1.35; m.roughness = .55; break;
        case '_defaultMat': m.color.set(0xe8dcc4); break;
      }
      mesh.material = m;
    });
    const bb = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3(); bb.getSize(size);
    obj.scale.set(
      p.dims[0] / Math.max(size.x, .001),
      p.dims[1] / Math.max(size.y, .001),
      p.dims[2] / Math.max(size.z, .001));
    const bb2 = new THREE.Box3().setFromObject(obj);
    const c = new THREE.Vector3(); bb2.getCenter(c);
    obj.position.set(-c.x, (p.y ?? 0) - bb2.min.y, -c.z);
    const wrap = new THREE.Group();
    wrap.position.set(p.x, 0, p.z); wrap.rotation.y = p.ry ?? 0;
    wrap.add(obj); world.add(wrap);
    if (p.collide) {
      const ry = p.ry ?? 0;
      const cw = Math.abs(Math.cos(ry)) * p.dims[0] + Math.abs(Math.sin(ry)) * p.dims[2];
      const cd = Math.abs(Math.sin(ry)) * p.dims[0] + Math.abs(Math.cos(ry)) * p.dims[2];
      addCollider(p.x, p.z, cw, cd);
      blob(p.x, p.z, cw + .42, cd + .42);
    }
  }
  buildBlobs();
}

/* ---------------- sound (WebAudio, no assets) ---------------- */
let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let muted = false;
function audio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.9;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}
function audioOut(): AudioNode { audio(); return masterGain!; }
function ringBell() {
  bellRings++; bellAnim = 1;
  try {
    const ctx = audio(), t = ctx.currentTime;
    for (const [freq, gain, dur] of [[2093, .22, 1.1], [2637, .12, .8], [3520, .06, .5]] as const) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(g).connect(audioOut());
      osc.start(t); osc.stop(t + dur);
    }
  } catch { /* audio unavailable — bell still bounces */ }
}
function creak() {
  try {
    const ctx = audio(), t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + .45);
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    g.gain.setValueAtTime(.035, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + .5);
    osc.connect(filt).connect(g).connect(audioOut());
    osc.start(t); osc.stop(t + .5);
  } catch { /* silent door */ }
}

/* ---------------- player / controls ---------------- */
const player = { x: 0, z: 12.7, yaw: 0, pitch: -0.03, vx: 0, vz: 0, bob: 0 };
const EYE = 1.62, RADIUS = .34;
const keys = new Set<string>();
let joyVec = { x: 0, y: 0 };
let playing = false, built = false;
let nearest: Interactable | null = null;

function collide(nx: number, nz: number) {
  for (const b of colliders) {
    if (!b.enabled) continue;
    if (nx > b.minX - RADIUS && nx < b.maxX + RADIUS && nz > b.minZ - RADIUS && nz < b.maxZ + RADIUS) return true;
  }
  return false;
}
function step(dt: number) {
  if (uiBlocked()) { player.vx = 0; player.vz = 0; camera.position.set(player.x, EYE, player.z); camera.rotation.order = 'YXZ'; camera.rotation.y = player.yaw; camera.rotation.x = player.pitch; return; }
  let fwd = 0, strafe = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
  fwd += -joyVec.y; strafe += joyVec.x;
  const len = Math.hypot(fwd, strafe);
  if (len > 1) { fwd /= len; strafe /= len; }
  const speed = 3.6 + save.upgrades.shoes * .38;  // comfy-shoes upgrade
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
  const bobY = Math.sin(player.bob) * .026 * Math.min(1, moving / 2);
  camera.position.set(player.x, EYE + bobY, player.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
}
function updateInteract() {
  nearest = null;
  if (playing && !uiBlocked()) {
    let best = Infinity;
    for (const it of interactables) {
      const d = Math.hypot(player.x - it.x, player.z - it.z);
      const score = d - (it.priority ?? 0) * 0.7;
      if (d < it.radius && score < best) { best = score; nearest = it; }
    }
  }
  if (nearest) {
    promptEl.textContent = nearest.label();
    promptEl.classList.remove('hidden');
  } else promptEl.classList.add('hidden');
}
function tryInteract() { updateInteract(); if (playing && !uiBlocked() && nearest) nearest.action(); }

/* look-drag + tap-to-interact (tap = short press, barely moved) */
let lookId: number | null = null, lastLX = 0, lastLY = 0, hintHidden = false;
let downX = 0, downY = 0, downT = 0, dragDist = 0;
canvas.addEventListener('pointerdown', e => {
  if (!playing || lookId !== null || uiBlocked()) return;
  lookId = e.pointerId; lastLX = e.clientX; lastLY = e.clientY;
  downX = e.clientX; downY = e.clientY; downT = performance.now(); dragDist = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== lookId || !playing) return;
  const dx = e.clientX - lastLX, dy = e.clientY - lastLY;
  lastLX = e.clientX; lastLY = e.clientY;
  dragDist += Math.abs(dx) + Math.abs(dy);
  player.yaw -= dx * .0042;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * .0038, -1.15, 1.15);
  if (!hintHidden && dragDist > 6) { hintHidden = true; lookHint.style.opacity = '0'; }
});
canvas.addEventListener('pointerup', e => {
  if (e.pointerId !== lookId) return;
  lookId = null;
  const quick = performance.now() - downT < 450;
  const still = Math.hypot(e.clientX - downX, e.clientY - downY) < 9 && dragDist < 14;
  if (playing && quick && still) tryInteract();
});
canvas.addEventListener('pointercancel', e => { if (e.pointerId === lookId) lookId = null; });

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

window.addEventListener('keydown', e => {
  if (playing && e.code === 'KeyE' && !e.repeat && !uiBlocked()) { tryInteract(); return; }
  if (uiBlocked()) return;
  keys.add(e.code);
  if (playing && e.code.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', e => keys.delete(e.code));

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = camera.aspect < 1 ? 88 : 72; camera.updateProjectionMatrix();
  secCam.aspect = w / h; secCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

let last = performance.now();
let lastShadow = 0;
function loop(now: number) {
  if (now - lastShadow > 140) { lastShadow = now; renderer.shadowMap.needsUpdate = true; }
  requestAnimationFrame(loop);
  const dt = Math.min(.12, (now - last) / 1000); last = now;
  if (playing) {
    const gdt = dt * timeMul;
    const n = Math.max(1, Math.ceil(dt / .033));
    for (let i = 0; i < n; i++) step(dt / n);
    if (nightActive && !nightEnded) gameMinutes = Math.min(1799, gameMinutes + gdt * GAME_MIN_PER_SEC * (uiBlocked() ? .07 : 1));
    updateClock();
    updateGame(gdt, now / 1000);
    pendulum.rotation.z = Math.sin(now / 1000 * Math.PI) * .32;
    updateDoors(dt);
    updateInteract();
    if (bellAnim > 0) {
      bellAnim = Math.max(0, bellAnim - dt * 2.6);
      const s = Math.sin(bellAnim * Math.PI);
      bellGroup.scale.set(1 + s * .16, 1 - s * .3, 1 + s * .16);
      bellGroup.rotation.z = Math.sin(bellAnim * Math.PI * 4) * .06 * bellAnim;
    }
    updateHudClock();
  } else {
    camera.position.set(player.x, EYE, player.z);
    camera.rotation.order = 'YXZ'; camera.rotation.y = player.yaw; camera.rotation.x = player.pitch;
  }
  if (camOpen) renderCamFeed(now / 1000); else renderer.render(scene, camera);
}
requestAnimationFrame(loop);
setTimeout(() => { if (!hintHidden) lookHint.style.opacity = '0'; }, 10000);

/* ---------------- screen flow ---------------- */
function show(el: HTMLElement | null) {
  for (const s of [homeEl, howEl, loadingEl]) s.classList.toggle('hidden', s !== el);
  hudEl.classList.toggle('hidden', el !== null);
}
$('howBtn').addEventListener('click', () => howEl.classList.remove('hidden'));
$('howClose').addEventListener('click', () => howEl.classList.add('hidden'));
$('menuBtn').addEventListener('click', () => {
  playing = false; keys.clear(); player.vx = 0; player.vz = 0; joyVec = { x: 0, y: 0 };
  promptEl.classList.add('hidden'); resetNight(); show(homeEl);
});
$('playBtn').addEventListener('click', async () => {
  if (built) { bankAtNightStart = save.money; money = save.money; playing = true; show(null); startNight(save.nextNight); return; }
  show(loadingEl);
  const loadStart = performance.now();
  loadBar.style.width = '0%'; loadText.textContent = 'Loading the hotel… 0%';
  await loadModels(p => {
    const pct = Math.round(p * 100);
    loadBar.style.width = pct + '%';
    loadText.textContent = pct < 100 ? `Loading the hotel… ${pct}%` : 'Ringing the bell… 🔔';
  });
  built = true;
  bankAtNightStart = save.money; money = save.money;
  resetNight();
  renderer.render(scene, camera);
  await new Promise(r => setTimeout(r, Math.max(300, 1150 - (performance.now() - loadStart))));
  playing = true; show(null); startNight(save.nextNight);
});

/* ================================================================
   PHASE 2 GAMEPLAY — Night 1
   Guests arrive one at a time and ring the bell. Exactly one of the
   six is a monster in disguise. Question them, check their ID, watch
   them on the security cameras, then give a key or turn them away.
   Jobs between guests earn tips. Survive 10 PM -> 6 AM.
   ================================================================ */
const objectiveEl = $('objective'), toastEl = $('toast'), carryEl = $('carry');
const clockHudEl = $('clockHud'), moneyHudEl = $('moneyHud');
const dialogueEl = $('dialogue'), dlgNameEl = $('dlgName'), dlgLineEl = $('dlgLine');
const idCardEl = $('idCard'), camUIEl = $('camUI'), endEl = $('endScreen'), fadeEl = $('fadeFx');
const progressWrapEl = $('progressWrap'), progressLabelEl = $('progressLabel'), progressFillEl = $('progressFill');

let nightActive = false, nightEnded = false, camOpen = false;
let timeMul = 1;
/* ---- persistent progress + upgrades (localStorage) ---- */
type UpgradeId = 'cam' | 'flash' | 'shoes' | 'tipjar';
interface SaveData { bestNight: number; nextNight: number; money: number; upgrades: Record<UpgradeId, number> }
const SAVE_KEY = 'nightDeskSaveV1';
function loadSave(): SaveData {
  const fresh: SaveData = { bestNight: 0, nextNight: 1, money: 0, upgrades: { cam: 0, flash: 0, shoes: 0, tipjar: 0 } };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fresh;
    const d = JSON.parse(raw) as Partial<SaveData>;
    return {
      bestNight: Math.max(0, d.bestNight ?? 0),
      nextNight: Math.max(1, d.nextNight ?? 1),
      money: Math.max(0, d.money ?? 0),
      upgrades: { ...fresh.upgrades, ...(d.upgrades ?? {}) },
    };
  } catch { return fresh; }
}
const save = loadSave();
function saveGame() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } }
let currentNight = save.nextNight;
let pendingNextNight = currentNight + 1;
let bankAtNightStart = save.money;
let money = save.money, tipsEarned = 0, guestsServed = 0, guestsTurnedAway = 0, jobsDone = 0;
let monstersExpected = 1, monstersCaught = 0, bossCaught = false, monsterCheckedIn = false;
let carrying: string | null = null;
let roster: GuestDef[] = [], rosterProfiles: Profile[] = [], monsterIndices = new Set<number>();
let monsterIdx = 0, guestCounter = 0;
let eventQueue: string[] = [], jobQueue: string[] = [];
const occupiedRooms = new Set<number>();
let timers: { t: number; fn: () => void }[] = [];
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let winT = -1, loseT = -1, flickerT = 0;
let lastHudMinute = -1, lastStepIdx = 0;

function uiBlocked() {
  return !dialogueEl.classList.contains('hidden') || camOpen ||
    !idCardEl.classList.contains('hidden') || nightEnded;
}
function schedule(sec: number, fn: () => void) { timers.push({ t: sec, fn }); }
function fmtClock(mins: number) {
  const m = ((Math.floor(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60), mm = m % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(mm).padStart(2, '0')} ${ap}`;
}
function updateHudClock() {
  const m = Math.floor(gameMinutes);
  if (m === lastHudMinute) return;
  lastHudMinute = m;
  const h = Math.floor(m / 60) % 24;
  const emoji = h >= 22 || h < 1 ? '🕙' : h < 4 ? '🌙' : h < 6 ? '🌌' : '🌅';
  clockHudEl.textContent = `${emoji} ${fmtClock(gameMinutes)}`;
  $('camTime').textContent = fmtClock(gameMinutes);
}
function updateMoney() {
  moneyHudEl.textContent = `💵 $${money}`;
  $('nightHud').textContent = `🌙 Night ${currentNight}`;
  const sm = document.getElementById('shopMoney');
  if (sm) sm.textContent = `💵 $${money}`;
}
function toast(msg: string, bad = false, ms = 2600) {
  toastEl.textContent = msg;
  toastEl.classList.toggle('bad', bad);
  toastEl.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), ms);
}
function addMinutes(m: number) { gameMinutes = Math.min(1799, gameMinutes + m); updateClock(); updateHudClock(); }
function earn(amount: number, why: string) {
  if (amount > 0) amount = Math.round(amount * (1 + save.upgrades.tipjar * .25));  // tip-jar upgrade
  money = Math.max(0, money + amount); tipsEarned += Math.max(0, amount); updateMoney();
  toast(amount >= 0 ? `💵 +$${amount} — ${why}` : `💸 $${amount} — ${why}`, amount < 0);
}
function setObjective(text: string) {
  objectiveEl.textContent = text;
  objectiveEl.classList.toggle('hidden', !text);
}
function addInteract(x: number, z: number, radius: number, label: () => string,
  action: () => void, priority = 0): Interactable {
  const it: Interactable = { x, z, radius, label, action, priority };
  interactables.push(it); return it;
}
function removeInteract(it: Interactable | null) {
  if (!it) return;
  const i = interactables.indexOf(it);
  if (i >= 0) interactables.splice(i, 1);
}
function doorByNum(num: number) { return doors.find(d => d.num === num)!; }
function setDoor(door: Door, open: boolean) {
  if (door.open === open) return;
  door.open = open; door.target = open ? door.sx * 1.92 : 0; creak();
}
const shuffle = <T,>(arr: T[]) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------------- extra sound effects ---------------- */
function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = .12, delay = 0, slideTo = 0) {
  try {
    const ctx = audio(), t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    osc.connect(g).connect(audioOut());
    osc.start(t); osc.stop(t + dur + .02);
  } catch { /* silent */ }
}
function noiseBurst(dur: number, gain: number, freq: number, delay = 0) {
  try {
    const ctx = audio(), t = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filt).connect(g).connect(audioOut());
    src.start(t);
  } catch { /* silent */ }
}
const sfx = {
  chime: () => { tone(1318, .5, 'sine', .1); tone(1760, .7, 'sine', .09, .14); },
  blip: () => tone(880, .09, 'triangle', .06),
  camBlip: () => { tone(1568, .07, 'square', .035); noiseBurst(.05, .02, 3000); },
  success: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .45, 'triangle', .11, i * .11)),
  jingle: () => [784, 988, 1175].forEach((f, i) => tone(f, .4, 'triangle', .1, i * .1)),
  fail: () => [392, 370, 349, 311].forEach((f, i) => tone(f, .55, 'triangle', .1, i * .17)),
  knock: () => { tone(120, .14, 'sine', .22, 0, 70); tone(120, .14, 'sine', .22, .28, 70); noiseBurst(.05, .05, 700); noiseBurst(.05, .05, 700, .28); },
  sparkle: () => [1568, 2093, 2637].forEach((f, i) => tone(f, .3, 'sine', .06, i * .07)),
  pickup: () => tone(660, .16, 'triangle', .09, 0, 990),
  spooky: () => { tone(196, 1.6, 'sawtooth', .045, 0, 185); tone(208, 1.6, 'sawtooth', .045, 0, 196); tone(98, 1.8, 'sine', .12, 0, 65); },
  step: () => noiseBurst(.07, .028, 480),
};
let ambientStarted = false;
function startAmbient() {
  if (ambientStarted) return;
  try {
    const ctx = audio();
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lastV = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; lastV = (lastV + .04 * w) / 1.04; data[i] = lastV * 2.6; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = .05;
    src.connect(filt).connect(g).connect(audioOut()); src.start();
    const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 59;
    const hg = ctx.createGain(); hg.gain.value = .004;
    hum.connect(hg).connect(audioOut()); hum.start();
    ambientStarted = true;
  } catch { /* silent hotel */ }
}
$('muteBtn').addEventListener('click', () => {
  muted = !muted;
  $('muteBtn').textContent = muted ? '🔇' : '🔊';
  if (masterGain) masterGain.gain.value = muted ? 0 : .9;
});

/* ---------------- guest definitions ---------------- */
interface Look {
  h: number; w: number; skin: number; hair: number; hairStyle: string;
  top: number; bottom: number; shoes: number; accessory: string; skirt?: boolean;
}
interface GuestDef {
  id: string; name: string; from: string; born: string; tip: number; look: Look;
  greeting: string; nameLine: string; whyLine: string; idLine: string;
  farewell: string; grumpy: string;
}
const GUEST_DEFS: GuestDef[] = [
  { id: 'milo', name: 'Milo Carter', from: 'Denver', born: '2014', tip: 14,
    look: { h: .8, w: .92, skin: 0xf2c49b, hair: 0x4a2c14, hairStyle: 'cap', top: 0x2e9e5a, bottom: 0x33507e, shoes: 0xe8e8e8, accessory: 'backpack' },
    greeting: "Hi hi hi! Is this the hotel with the big bell? I rang it twice!",
    nameLine: "I'm Milo Carter! I'm here with my grandma — she's parking the car.",
    whyLine: "We're going to the dinosaur museum tomorrow. I get my OWN room key!",
    idLine: "That's my school ID. The photo's from when I had a missing tooth.",
    farewell: "YES! Room key! I'm gonna jump on the bed. I mean… sleep. Quietly.",
    grumpy: "What?! But I packed my dinosaur pyjamas and everything…" },
  { id: 'rose', name: 'Rose Alvarez', from: 'Santa Fe', born: '1948', tip: 22,
    look: { h: .9, w: 1.05, skin: 0xd99e73, hair: 0xe8e4da, hairStyle: 'bun', top: 0x9e4a7e, bottom: 0x5b2a86, shoes: 0x34234d, accessory: 'glasses', skirt: true },
    greeting: "Good evening, dear. What a lovely old hotel this is.",
    nameLine: "Rose Alvarez, dear. I've stayed here every spring since 1975.",
    whyLine: "My sister lives nearby. We play cards and she always cheats.",
    idLine: "Here you are, dear. The photo makes me look younger, doesn't it?",
    farewell: "Thank you, dear. You're a sweetheart. Mind you get some sleep too.",
    grumpy: "Well! In fifty years I've never been turned away. Hmph!" },
  { id: 'sterling', name: 'Victor Sterling', from: 'Chicago', born: '1985', tip: 30,
    look: { h: 1.04, w: .98, skin: 0xf0c8a8, hair: 0x2a2a33, hairStyle: 'slick', top: 0x2c3444, bottom: 0x22262e, shoes: 0x17141f, accessory: 'briefcase' },
    greeting: "Evening. I need a quiet room and a 6 AM wake-up call.",
    nameLine: "Victor Sterling. Sterling and Sterling. Perhaps you've heard of us.",
    whyLine: "Business. Big meeting at dawn. The briefcase stays with me.",
    idLine: "Driving licence. Everything in order, as always.",
    farewell: "Efficient. I like that. There's a tip in it for you.",
    grumpy: "Unacceptable. My assistant will hear about this." },
  { id: 'tara', name: 'Tara Nguyen', from: 'Seattle', born: '1999', tip: 18,
    look: { h: .97, w: .9, skin: 0xe8b58a, hair: 0x1c1410, hairStyle: 'ponytail', top: 0xe86a3d, bottom: 0x2e7e8e, shoes: 0xffffff, accessory: 'camera' },
    greeting: "Oh wow, this lobby is gorgeous! Can I take a photo of the chandelier?",
    nameLine: "Tara Nguyen! Travel photographer. Well… aspiring one.",
    whyLine: "I'm photographing old hotels. Yours is number forty-one!",
    idLine: "Passport! Look at all those stamps. Okay, most are from the gift shop.",
    farewell: "Thank you! This place is going straight on my blog.",
    grumpy: "Seriously? I hiked six miles to get here…" },
  { id: 'long', name: 'Mr. Long', from: 'Portland', born: '1979', tip: 16,
    look: { h: 1.15, w: .76, skin: 0xf5d7b8, hair: 0x6b4a2a, hairStyle: 'flat', top: 0x3a5a7e, bottom: 0x4a3a2a, shoes: 0x5d3a1c, accessory: 'scarf' },
    greeting: "Good evening. Mind the doorframe — I never do, and it shows.",
    nameLine: "Long. Mr. Long. Yes, the name fits. No, I don't play basketball.",
    whyLine: "Visiting my brother. He got the short genes and the big house.",
    idLine: "Here. The photo cut my head off. Story of my life.",
    farewell: "Thank you. I hope the bed is long enough. It never is.",
    grumpy: "Turned away? That's a tall order. I'll show myself out." },
  { id: 'violet', name: 'Violet Beaumont', from: 'New Orleans', born: '1992', tip: 26,
    look: { h: 1.0, w: .92, skin: 0x8a5a3b, hair: 0x241538, hairStyle: 'widehat', top: 0x7e2a9e, bottom: 0x5b2a86, shoes: 0xd84a7e, accessory: 'handbag', skirt: true },
    greeting: "Darling, what a marvellous hotel. The purple! I simply adore purple.",
    nameLine: "Violet Beaumont, of the New Orleans Beaumonts.",
    whyLine: "A masquerade ball tomorrow, darling. My costume has feathers.",
    idLine: "My card, darling. The hat in the photo is last season, forgive me.",
    farewell: "Splendid, darling. Send up some tea if you're passing.",
    grumpy: "Turned away? ME? Darling, this is a scandal." },
  { id: 'bruno', name: 'Bruno Rossi', from: 'Naples', born: '1976', tip: 20,
    look: { h: .98, w: 1.18, skin: 0xe0a878, hair: 0x3a2415, hairStyle: 'toque', top: 0xf6f1e6, bottom: 0x34234d, shoes: 0x17141f, accessory: 'moustache' },
    greeting: "Buonasera! I am Bruno. I cook. You look hungry, no?",
    nameLine: "Bruno Rossi! Chef. My restaurant is two streets away.",
    whyLine: "Tomorrow I cook for a wedding. Tonight, Bruno must sleep like a baby.",
    idLine: "Here, here. Photo from before the moustache grew magnificent.",
    farewell: "Grazie! Tomorrow I bring you cannoli. This I promise.",
    grumpy: "No room for Bruno? Then no cannoli for you!" },
  { id: 'zoe', name: 'Zoe Park', from: 'Austin', born: '2007', tip: 15,
    look: { h: .92, w: .9, skin: 0xf2cfae, hair: 0xd84a7e, hairStyle: 'headphones', top: 0xffc94d, bottom: 0x5b2a86, shoes: 0x2a2a33, accessory: 'skateboard' },
    greeting: "Hey! Nice hotel. Does the Wi-Fi reach the rooms? Asking for me.",
    nameLine: "Zoe Park. Skater, streamer, professional snack eater.",
    whyLine: "Skate competition tomorrow. If I win, I'm buying this hotel.",
    idLine: "Student ID. Pink hair era. No regrets.",
    farewell: "Sweet! You're officially my favourite night-desk person.",
    grumpy: "Bruh. I literally just need a bed and Wi-Fi." },
];
const MONSTER_LINES = {
  greeting: "Good evening. I require a room. A quiet one. With a lock on the door.",
  nameLine: "My name? …Smith. Mr. Smith. Definitely Smith. That is a normal name.",
  whyLine: "I am very hungry. For… sleeping. Yes. I hunger for sleep. In a bed.",
  idLine: "Here. My papers are very old. Like me. Do not look at them closely.",
  farewell: "Excellent. I shall… settle in. Hee hee hee.",
  grumpy: "No room? Pity. I shall find another hotel to… visit tonight.",
};

/* ---------------- clue profiles: harder, but always fair ----------------
   Night 1 monster is obvious. Later monsters have 2-3 SUBTLE clues from
   different sources (answers / ID / behaviour / cameras); normal guests
   may have ONE odd-but-innocent trait, so one clue is never proof.
   Boss monsters (every 3rd night) have exactly 2 faint clues. */
interface Profile {
  isMonster: boolean; boss: boolean;
  clues: string[];            // monster clue sources: answers|id|behaviour|cam
  odd: string | null;         // normal guest's one innocent odd trait source
  tell: 'still' | 'tilt' | 'noblink' | 'all' | null;
  claimedName: string;
  idName: string; idFrom: string; idBorn: string; idExpires: string;
  idPhoto: 'normal' | 'shadow' | 'faint' | 'blurry';
  idNote: string;
  camClue: boolean; camFeed: number; camFlicker: boolean;  // camFeed -1 = every feed
  lines: { greeting: string; nameLine: string; whyLine: string; idLine: string; farewell: string; grumpy: string };
  serviceLine: string;
}
const SERVICE_LINES: Record<string, string> = {
  milo: "YES! Food! You're the best. Tell Grandma I said thanks!",
  rose: "Oh, thank you, dear. You're too kind to an old lady.",
  sterling: "Prompt. Efficient. I approve.",
  tara: "Ooh, perfect timing! This is going in my hotel review.",
  long: "Thank you. Mind your head on the way out — I always do.",
  violet: "Darling, you spoil me. Tea tomorrow, yes?",
  bruno: "Grazie! It smells ALMOST as good as Bruno's cooking.",
  zoe: "Sweet, thanks! Five stars for you.",
};
function misspell(name: string): string {
  const parts = name.split(' ');
  const last = parts[parts.length - 1];
  if (last.length > 3) parts[parts.length - 1] = last.slice(0, 1) + last[2] + last[1] + last.slice(3);
  return parts.join(' ');
}
function makeProfile(def: GuestDef, isMonster: boolean, boss: boolean, night: number): Profile {
  const prof: Profile = {
    isMonster, boss, clues: [], odd: null, tell: null,
    claimedName: def.name,
    idName: def.name.toUpperCase(), idFrom: def.from, idBorn: def.born, idExpires: '2029',
    idPhoto: 'normal', idNote: '',
    camClue: false, camFeed: -1, camFlicker: false,
    lines: { greeting: def.greeting, nameLine: def.nameLine, whyLine: def.whyLine,
      idLine: def.idLine, farewell: def.farewell, grumpy: def.grumpy },
    serviceLine: SERVICE_LINES[def.id] ?? 'Thank you so much!',
  };
  if (isMonster && night <= 1) {
    prof.clues = ['answers', 'id', 'behaviour', 'cam'];
    prof.tell = 'all'; prof.claimedName = 'Mr. Smith';
    prof.idName = 'COUNT NOBODY'; prof.idFrom = '???'; prof.idBorn = '1824';
    prof.idExpires = '1924 ⚠️'; prof.idPhoto = 'shadow';
    prof.idNote = '⚠️ Expired 100 years ago… and that is NOT the guest in the photo.';
    prof.camClue = true; prof.camFeed = -1;
    prof.lines = { ...MONSTER_LINES };
    return prof;
  }
  if (isMonster) {
    const sources = shuffle(['answers', 'id', 'behaviour', 'cam']);
    const count = boss ? 2 : night === 2 ? 3 : (Math.random() < .5 ? 2 : 3);
    prof.clues = sources.slice(0, count);
    prof.lines.greeting = boss
      ? `Good evening. ${def.name}. I have been… expected.`
      : def.greeting;
    for (const src of prof.clues) {
      if (src === 'answers') {
        const which = ['name', 'why', 'id'][Math.floor(Math.random() * 2)];
        if (which === 'name') prof.lines.nameLine =
          `${def.name.split(' ')[0]}… ${def.name.split(' ').slice(1).join(' ') || def.name}. Yes. That is definitely my name. I practise it.`;
        else if (which === 'why') prof.lines.whyLine =
          'I am very tired. And hungry. Mostly… hungry. For sleep. In a room with a lock.';
        else prof.lines.idLine =
          'My ID? Of course. It is very normal. Please do not stare at the photo.';
      } else if (src === 'id') {
        const variant = ['expiry', 'born', 'name', 'photo', 'from'][Math.floor(Math.random() * 5)];
        if (variant === 'expiry') { prof.idExpires = '2019 ⚠️'; prof.idNote = '⚠️ This ID expired years ago.'; }
        else if (variant === 'born') { prof.idBorn = '1824'; prof.idNote = '⚠️ Born in 1824?! That would make them 200 years old.'; }
        else if (variant === 'name') {
          prof.idName = misspell(def.name).toUpperCase();
          prof.idNote = '⚠️ The name on the ID is spelled differently…';
        } else if (variant === 'photo') {
          prof.idPhoto = 'faint';
          prof.idNote = '⚠️ The photo looks… shadowy. Are those glowing eyes?';
        } else { prof.idFrom = '???'; prof.idNote = '⚠️ "From: ???" — that is not a place.'; }
      } else if (src === 'behaviour') {
        prof.tell = (['still', 'tilt', 'noblink'] as const)[Math.floor(Math.random() * 2)];
      } else if (src === 'cam') {
        prof.camClue = true;
        prof.camFeed = boss || night >= 4 ? Math.floor(Math.random() * 2) : -1;
        prof.camFlicker = boss || night >= 5;
      }
    }
    prof.lines.farewell = boss ? 'Excellent. I shall… settle in. Hee hee hee.' : def.farewell;
    prof.lines.grumpy = 'No room? Pity. I shall find another hotel to… visit tonight.';
    return prof;
  }
  /* normal guest: maybe ONE innocent odd trait (red herring) */
  if (night >= 2 && Math.random() < .6) {
    const src = ['answers', 'id', 'behaviour', 'cam'][Math.floor(Math.random() * 4)];
    prof.odd = src;
    if (src === 'answers') {
      prof.lines.whyLine = "Oh! Um. Just… visiting. Normal visiting. Why, do I look suspicious? Sorry, I get nervous.";
    } else if (src === 'id') {
      if (Math.random() < .5) {
        prof.idPhoto = 'blurry';
        prof.idNote = 'The photo is blurry — looks like it was taken in a hurry.';
      } else {
        prof.idExpires = '2025';
        prof.idNote = 'Expired last year. Oops — they probably just forgot to renew it.';
      }
    } else if (src === 'behaviour') {
      prof.tell = (['still', 'noblink'] as const)[Math.floor(Math.random() * 2)];
    } else if (src === 'cam') {
      prof.camFeed = Math.floor(Math.random() * 2);  // lighting glitch on one feed
      prof.camFlicker = true;
    }
  }
  return prof;
}

/* ---------------- cartoon guest characters ---------------- */
const matCache = new Map<number, THREE.MeshStandardMaterial>();
function cmat(color: number, rough = .82) {
  const key = color * 1000 + Math.round(rough * 100);
  if (!matCache.has(key)) matCache.set(key, std({ color, roughness: rough }));
  return matCache.get(key)!;
}
const GEO = {
  head: new THREE.SphereGeometry(.255, 24, 18),
  nose: new THREE.SphereGeometry(.045, 12, 10),
  eyeW: new THREE.SphereGeometry(.052, 14, 12),
  pupil: new THREE.SphereGeometry(.026, 12, 10),
  ear: new THREE.SphereGeometry(.055, 12, 10),
  torso: new THREE.CapsuleGeometry(.27, .42, 6, 16),
  arm: new THREE.CapsuleGeometry(.085, .34, 5, 12),
  hand: new THREE.SphereGeometry(.085, 14, 12),
  leg: new THREE.CapsuleGeometry(.1, .4, 5, 12),
  shoe: new THREE.BoxGeometry(.15, .09, .27),
  hairCap: new THREE.SphereGeometry(.27, 24, 14, 0, Math.PI * 2, 0, Math.PI * .55),
};
interface Guest {
  def: GuestDef; isMonster: boolean; profile: Profile; group: THREE.Group; body: THREE.Group;
  head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group;
  eyeL: THREE.Mesh; eyeR: THREE.Mesh; mouth: THREE.Mesh;
  state: string; tasks: ((dt: number) => boolean)[]; moving: boolean;
  walkPhase: number; blinkT: number; idleT: number; yaw: number; targetYaw: number;
  asked: Set<string>; seenId: boolean; resolved: boolean; room: number | null;
  talk: Interactable | null; shadowOn: boolean; takingTray: number; heldTray: THREE.Group | null;
  origMats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
}
const guests: Guest[] = [];
let activeGuest: Guest | null = null;
const shadowMat = std({ color: 0x0a0618, roughness: .95, emissive: 0x1a0b33, emissiveIntensity: .55, transparent: true, opacity: 1 });
const glowEyeMat = std({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 3.2, roughness: .3 });
const bossEyeMat = std({ color: 0xff5a5a, emissive: 0xff2222, emissiveIntensity: 3.6, roughness: .3 });

function part(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number,
  parent: THREE.Object3D, shadow = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m); return m;
}
function buildGuest(def: GuestDef, profile: Profile): Guest {
  const isMonster = profile.isMonster;
  const L = def.look;
  const group = new THREE.Group();
  const body = new THREE.Group(); group.add(body);
  const skin = cmat(L.skin, .65), top = cmat(L.top, .9), bottom = cmat(L.bottom, .9);
  const hairM = cmat(L.hair, .95), shoeM = cmat(L.shoes, .6);
  /* legs + shoes (pivot at hip) */
  const mkLeg = (sx: number) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * .13, .82, 0); body.add(pivot);
    part(GEO.leg, bottom, 0, -.32, 0, pivot);
    const shoe = part(GEO.shoe, shoeM, 0, -.76, .045, pivot);
    shoe.geometry = GEO.shoe;
    return pivot;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);
  /* torso */
  const torso = part(GEO.torso, top, 0, 1.12, 0, body, true);
  torso.scale.set(1.12, 1, .88);
  if (L.skirt) {
    const skirt = part(new THREE.CylinderGeometry(.26, .46, .62, 20, 1, true), bottom, 0, .72, 0, body, true);
    skirt.material = std({ color: L.bottom, roughness: .92, side: THREE.DoubleSide });
  } else {
    part(new THREE.CylinderGeometry(.3, .32, .2, 18), bottom, 0, .8, 0, body);
  }
  /* collar / shirt detail */
  part(new THREE.TorusGeometry(.14, .045, 10, 20), cmat(0xf6f1e6, .9), 0, 1.47, .02, body)
    .rotation.x = Math.PI / 2 - .35;
  /* arms (pivot at shoulder) */
  const mkArm = (sx: number) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * .34, 1.38, 0); body.add(pivot);
    const arm = part(GEO.arm, top, sx * .05, -.26, 0, pivot);
    arm.rotation.z = sx * .14;
    part(GEO.hand, skin, sx * .12, -.56, 0, pivot);
    return pivot;
  };
  const armL = mkArm(-1), armR = mkArm(1);
  /* head */
  const head = new THREE.Group(); head.position.set(0, 1.72, 0); body.add(head);
  const skull = part(GEO.head, skin, 0, .08, 0, head, true);
  skull.scale.set(.94, 1.04, .96);
  part(GEO.nose, skin, 0, .03, .245, head);
  part(GEO.ear, skin, -.245, .06, 0, head); part(GEO.ear, skin, .245, .06, 0, head);
  const eyeMatW = cmat(0xffffff, .35), pupilM = cmat(0x241538, .3);
  const mkEye = (sx: number) => {
    const e = part(GEO.eyeW, eyeMatW, sx * .095, .13, .215, head);
    e.scale.set(1, 1.25, .55);
    const p = part(GEO.pupil, pupilM, sx * .095, .13, .252, head);
    p.scale.set(1, 1.2, .5);
    const brow = part(new THREE.BoxGeometry(.11, .025, .03), hairM, sx * .1, .245, .225, head);
    brow.rotation.z = -sx * .12;
    return e;
  };
  const eyeL = mkEye(-1), eyeR = mkEye(1);
  const mouth = part(new THREE.TorusGeometry(.07, .018, 8, 18, Math.PI), cmat(0x8a3a4a, .6), 0, -.045, .225, head);
  mouth.rotation.z = Math.PI; mouth.rotation.x = -.15;
  for (const sx of [-1, 1]) { // rosy cheeks
    const cheek = part(new THREE.SphereGeometry(.05, 12, 10),
      std({ color: 0xff9d9d, roughness: .9, transparent: true, opacity: .55 }), sx * .155, -.01, .2, head);
    cheek.scale.set(1, .7, .4);
  }
  /* hair styles */
  const hairCap = (color: number, tilt = -.18, sy = 1) => {
    const hc = part(GEO.hairCap, cmat(color, .95), 0, .13, -.02, head);
    hc.scale.set(.98, sy, .98); hc.rotation.x = tilt; return hc;
  };
  switch (L.hairStyle) {
    case 'cap': {
      hairCap(L.hair, -.3, .8);
      const capTop = part(new THREE.SphereGeometry(.275, 22, 12, 0, Math.PI * 2, 0, Math.PI * .5),
        cmat(0xd84a2e, .85), 0, .17, -.01, head, true);
      capTop.rotation.x = -.12;
      const brim = part(new THREE.CylinderGeometry(.19, .21, .03, 18), cmat(0xd84a2e, .85), 0, .24, .3, head);
      brim.scale.set(1, 1, 1.25);
      part(new THREE.SphereGeometry(.045, 10, 8), cmat(0xffd23f, .6), 0, .43, -.01, head);
      break;
    }
    case 'bun':
      hairCap(L.hair, -.22, .95);
      part(new THREE.SphereGeometry(.13, 16, 12), hairM, 0, .4, -.14, head);
      break;
    case 'slick': hairCap(L.hair, -.34, .72); break;
    case 'ponytail': {
      hairCap(L.hair, -.2, .95);
      const tail = part(new THREE.CapsuleGeometry(.075, .34, 5, 12), hairM, 0, .02, -.3, head);
      tail.rotation.x = .35;
      part(new THREE.SphereGeometry(.05, 10, 8), cmat(0xffd23f, .6), 0, .3, -.24, head);
      break;
    }
    case 'flat': hairCap(L.hair, -.28, .62); break;
    case 'widehat': {
      hairCap(L.hair, -.15, 1.05);
      for (const sx of [-1, 1]) {
        const lock = part(new THREE.CapsuleGeometry(.07, .3, 5, 12), hairM, sx * .24, -.12, -.02, head);
        lock.rotation.z = sx * .12;
      }
      const brim = part(new THREE.CylinderGeometry(.44, .46, .035, 26), cmat(0x5b2a86, .9), 0, .3, 0, head, true);
      brim.rotation.z = .1;
      const crown = part(new THREE.CylinderGeometry(.2, .24, .2, 22), cmat(0x7e2a9e, .9), 0, .4, 0, head);
      crown.rotation.z = .1;
      part(new THREE.TorusGeometry(.235, .035, 10, 24), cmat(0xffd23f, .5), 0, .32, 0, head)
        .rotation.x = Math.PI / 2;
      part(new THREE.SphereGeometry(.07, 12, 10), cmat(0xff8fab, .8), .3, .36, .12, head);
      break;
    }
    case 'toque': {
      hairCap(L.hair, -.3, .6);
      part(new THREE.CylinderGeometry(.24, .25, .16, 22), cmat(0xffffff, .95), 0, .34, 0, head);
      const puff = part(new THREE.SphereGeometry(.27, 20, 14), cmat(0xffffff, .95), 0, .52, 0, head, true);
      puff.scale.set(1, .82, 1);
      break;
    }
    case 'headphones': {
      hairCap(L.hair, -.16, 1);
      const band = part(new THREE.TorusGeometry(.27, .035, 10, 26, Math.PI), cmat(0x2a2a33, .5), 0, .12, 0, head);
      band.rotation.z = 0;
      for (const sx of [-1, 1])
        part(new THREE.CylinderGeometry(.1, .1, .07, 18), cmat(0x6ec6ff, .5), sx * .26, .1, 0, head)
          .rotation.z = Math.PI / 2;
      break;
    }
  }
  /* accessories */
  switch (L.accessory) {
    case 'backpack': {
      part(new THREE.BoxGeometry(.42, .52, .24), cmat(0xd84a7e, .9), 0, 1.14, -.36, body, true);
      part(new THREE.BoxGeometry(.34, .24, .08), cmat(0xffd23f, .9), 0, 1.02, -.5, body);
      for (const sx of [-1, 1])
        part(new THREE.TorusGeometry(.17, .035, 8, 18, Math.PI), cmat(0xd84a7e, .9), sx * .2, 1.32, -.1, body)
          .rotation.y = Math.PI / 2;
      break;
    }
    case 'glasses': {
      for (const sx of [-1, 1]) {
        part(new THREE.TorusGeometry(.085, .014, 8, 22), cmat(0x8a6f3e, .35), sx * .1, .13, .25, head);
      }
      part(new THREE.BoxGeometry(.05, .02, .02), cmat(0x8a6f3e, .35), 0, .15, .25, head);
      /* shawl */
      const shawl = part(new THREE.CylinderGeometry(.3, .48, .5, 20, 1, true),
        std({ color: 0xe8b64c, roughness: .95, side: THREE.DoubleSide }), 0, 1.22, 0, body);
      shawl.scale.z = .85;
      /* handbag on left arm */
      part(new THREE.BoxGeometry(.3, .26, .13), cmat(0x34234d, .7), -.5, .78, .06, body);
      part(new THREE.TorusGeometry(.11, .02, 8, 18, Math.PI), cmat(0x34234d, .7), -.5, .92, .06, body);
      break;
    }
    case 'briefcase': {
      part(new THREE.BoxGeometry(.13, .34, .04), cmat(0x9e2438, .8), 0, 1.24, .26, body); // tie
      part(new THREE.BoxGeometry(.09, .09, .045), cmat(0x9e2438, .8), 0, 1.44, .25, body);
      const bc = new THREE.Group(); bc.position.set(.52, .62, .05); body.add(bc);
      part(new THREE.BoxGeometry(.52, .38, .15), cmat(0x5d3a1c, .55), 0, 0, 0, bc, true);
      part(new THREE.BoxGeometry(.52, .05, .16), cmat(0xe8b64c, .4), 0, .1, 0, bc);
      part(new THREE.TorusGeometry(.1, .022, 8, 18, Math.PI), cmat(0x34234d, .6), 0, .19, 0, bc);
      break;
    }
    case 'camera': {
      part(new THREE.BoxGeometry(.3, .2, .13), cmat(0x2a2a33, .45), 0, 1.16, .3, body, true);
      const lens = part(new THREE.CylinderGeometry(.07, .08, .09, 18), cmat(0x17141f, .3), 0, 1.16, .4, body);
      lens.rotation.x = Math.PI / 2;
      const glass = part(new THREE.CylinderGeometry(.045, .045, .02, 18),
        std({ color: 0x6ec6ff, emissive: 0x2a6aff, emissiveIntensity: .7, roughness: .15 }), 0, 1.16, .45, body);
      glass.rotation.x = Math.PI / 2;
      part(new THREE.BoxGeometry(.07, .05, .03), cmat(0xffd23f, .5), .1, 1.28, .36, body);
      for (const sx of [-1, 1]) {
        const strap = part(new THREE.BoxGeometry(.035, .34, .02), cmat(0xd84a2e, .9), sx * .15, 1.36, .2, body);
        strap.rotation.z = sx * .5;
      }
      break;
    }
    case 'scarf': {
      const scarf = part(new THREE.TorusGeometry(.19, .075, 12, 24), cmat(0xd84a2e, .95), 0, 1.5, 0, body);
      scarf.rotation.x = Math.PI / 2 - .2;
      const tail = part(new THREE.BoxGeometry(.15, .42, .045), cmat(0xd84a2e, .95), .14, 1.18, .27, body);
      tail.rotation.z = .08;
      part(new THREE.BoxGeometry(.15, .07, .05), cmat(0xffd23f, .95), .15, .99, .27, body);
      break;
    }
    case 'handbag': {
      part(new THREE.BoxGeometry(.34, .3, .14), cmat(0xd84a7e, .6), .52, .8, .08, body, true);
      part(new THREE.TorusGeometry(.13, .022, 8, 18, Math.PI), cmat(0xe8b64c, .4), .52, .96, .08, body);
      part(new THREE.SphereGeometry(.05, 12, 10), cmat(0xffd23f, .35), .52, .86, .16, body);
      break;
    }
    case 'moustache': {
      const mo = part(new THREE.TorusGeometry(.11, .04, 10, 20, Math.PI), hairM, 0, -.005, .23, head);
      mo.rotation.z = Math.PI; mo.scale.set(1.25, .8, .7);
      part(new THREE.TorusGeometry(.2, .04, 10, 22), cmat(0x9e2438, .9), 0, 1.46, .03, body)
        .rotation.x = Math.PI / 2 - .3;
      break;
    }
    case 'skateboard': {
      const board = new THREE.Group(); board.position.set(-.55, .55, .1); board.rotation.z = .5; body.add(board);
      part(new THREE.BoxGeometry(.24, .78, .035), cmat(0x6ec6ff, .6), 0, 0, 0, board, true);
      part(new THREE.BoxGeometry(.24, .2, .04), cmat(0xff8fab, .6), 0, .18, 0, board);
      for (const sy of [-.28, .28]) for (const sx of [-1, 1])
        part(new THREE.SphereGeometry(.04, 10, 8), cmat(0xffffff, .5), sx * .09, sy, -.05, board);
      break;
    }
  }
  group.scale.set(L.w * 1.07, L.h * 1.07 * (profile.boss ? 1.13 : 1), L.w * 1.07);
  /* soft blob shadow */
  const blobM = new THREE.Mesh(new THREE.PlaneGeometry(.95, .95), blobMat);
  blobM.rotation.x = -Math.PI / 2; blobM.position.y = .025; blobM.renderOrder = 1;
  group.add(blobM);
  group.visible = false;
  world.add(group);
  const g: Guest = {
    def, isMonster, profile, group, body, head, armL, armR, legL, legR, eyeL, eyeR, mouth,
    state: 'new', tasks: [], moving: false, walkPhase: Math.random() * 6,
    blinkT: 1 + Math.random() * 2.5, idleT: Math.random() * 10,
    yaw: Math.PI, targetYaw: Math.PI, asked: new Set(), seenId: false,
    resolved: false, room: null, talk: null, shadowOn: false, takingTray: 0, heldTray: null, origMats: new Map(),
  };
  guests.push(g);
  return g;
}
function setShadowForm(g: Guest, on: boolean, strength = 1) {
  if (on) {
    shadowMat.opacity = .3 + .7 * strength;
    shadowMat.emissiveIntensity = .25 + .6 * strength;
  }
  if (g.shadowOn === on && !on) return;
  g.shadowOn = on;
  g.group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (on) {
      if (!g.origMats.has(mesh)) g.origMats.set(mesh, mesh.material);
      mesh.material = shadowMat;
    } else if (g.origMats.has(mesh)) {
      mesh.material = g.origMats.get(mesh)!;
    }
  });
  for (const eye of [g.eyeL, g.eyeR]) {
    if (on) {
      eye.material = g.profile.boss ? bossEyeMat : glowEyeMat;
      eye.scale.set(1 + .6 * strength, 1.25 + .75 * strength, .8);
    } else { eye.material = g.origMats.get(eye) as THREE.Material; eye.scale.set(1, 1.25, .55); }
  }
  g.body.scale.setScalar(on ? 1 + .07 * strength : 1);
}

/* flat portrait for dialogue + ID card */
function drawPortrait(cv: HTMLCanvasElement, def: GuestDef, shadow: boolean | 'faint' | 'blurry' = false) {
  const g = cv.getContext('2d')!;
  const w = cv.width, h = cv.height;
  const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
  const grad = g.createLinearGradient(0, 0, 0, h);
  if (shadow === true) { grad.addColorStop(0, '#241538'); grad.addColorStop(1, '#07040f'); }
  else { grad.addColorStop(0, '#7ec8f2'); grad.addColorStop(1, '#2a4a75'); }
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  if (shadow !== true) { // sparkle backdrop
    g.fillStyle = 'rgba(255,240,200,.8)';
    for (const [x, y, r] of [[.14, .16, 3], [.86, .12, 2.5], [.78, .34, 2], [.1, .42, 2]] as const) {
      g.beginPath(); g.arc(w * x, h * y, r, 0, 7); g.fill();
    }
  }
  const cx = w / 2, headR = w * .27, headY = h * .44;
  const skin = shadow === true ? '#0d0819' : hex(def.look.skin);
  const top = shadow === true ? '#0d0819' : hex(def.look.top);
  const hair = shadow === true ? '#0d0819' : hex(def.look.hair);
  /* shoulders */
  g.fillStyle = top;
  g.beginPath(); g.ellipse(cx, h * 1.02, w * .42, h * .34, 0, Math.PI, 0); g.fill();
  g.fillRect(cx - w * .42, h * .86, w * .84, h * .2);
  /* neck + head */
  g.fillStyle = skin;
  g.fillRect(cx - headR * .32, headY + headR * .6, headR * .64, headR * .7);
  g.beginPath(); g.ellipse(cx, headY, headR * .92, headR * 1.05, 0, 0, 7); g.fill();
  g.beginPath(); g.arc(cx - headR * .95, headY, headR * .2, 0, 7); g.arc(cx + headR * .95, headY, headR * .2, 0, 7); g.fill();
  if (shadow === true) {
    g.fillStyle = '#ffd23f';
    g.shadowColor = '#ffb800'; g.shadowBlur = 16;
    g.beginPath(); g.ellipse(cx - headR * .36, headY - headR * .08, headR * .13, headR * .2, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx + headR * .36, headY - headR * .08, headR * .13, headR * .2, 0, 0, 7); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = '#ffd23f'; g.lineWidth = 3;
    g.beginPath();
    for (let i = 0; i <= 6; i++) {
      const x = cx - headR * .42 + (i / 6) * headR * .84;
      const y = headY + headR * .42 + (i % 2 ? headR * .13 : 0);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    return;
  }
  /* hair / hats */
  g.fillStyle = hair;
  const style = def.look.hairStyle;
  if (style === 'cap') {
    g.beginPath(); g.ellipse(cx, headY - headR * .42, headR * .98, headR * .62, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#d84a2e';
    g.beginPath(); g.ellipse(cx, headY - headR * .55, headR * 1.02, headR * .66, 0, Math.PI, 0); g.fill();
    g.beginPath(); g.ellipse(cx, headY - headR * .52, headR * 1.3, headR * .22, 0, 0, 7); g.fill();
  } else if (style === 'toque') {
    g.beginPath(); g.ellipse(cx, headY - headR * .5, headR * .95, headR * .5, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(cx - headR * .85, headY - headR * 1.05, headR * 1.7, headR * .55);
    g.beginPath(); g.ellipse(cx, headY - headR * 1.15, headR * 1.05, headR * .62, 0, 0, 7); g.fill();
  } else if (style === 'widehat') {
    g.beginPath(); g.ellipse(cx, headY - headR * .3, headR * 1.02, headR * .8, 0, Math.PI, 0); g.fill();
    g.fillRect(cx - headR * 1.02, headY - headR * .35, headR * .34, headR * 1.15);
    g.fillRect(cx + headR * .68, headY - headR * .35, headR * .34, headR * 1.15);
    g.fillStyle = '#5b2a86';
    g.beginPath(); g.ellipse(cx, headY - headR * .78, headR * 1.65, headR * .3, -.06, 0, 7); g.fill();
    g.fillStyle = '#7e2a9e';
    g.beginPath(); g.ellipse(cx, headY - headR * .95, headR * .85, headR * .55, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#ff8fab';
    g.beginPath(); g.arc(cx + headR * 1.05, headY - headR * .85, headR * .22, 0, 7); g.fill();
  } else {
    g.beginPath(); g.ellipse(cx, headY - headR * .38, headR * .98, headR * .68, 0, Math.PI, 0); g.fill();
    if (style === 'bun') { g.beginPath(); g.arc(cx, headY - headR * 1.12, headR * .42, 0, 7); g.fill(); }
    if (style === 'ponytail') {
      g.beginPath(); g.ellipse(cx + headR * 1.02, headY + headR * .25, headR * .3, headR * .85, .25, 0, 7); g.fill();
    }
    if (style === 'headphones') {
      g.strokeStyle = '#2a2a33'; g.lineWidth = headR * .2;
      g.beginPath(); g.arc(cx, headY - headR * .1, headR * 1.05, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.fillStyle = '#6ec6ff';
      g.beginPath(); g.ellipse(cx - headR * 1.02, headY, headR * .26, headR * .42, 0, 0, 7); g.fill();
      g.beginPath(); g.ellipse(cx + headR * 1.02, headY, headR * .26, headR * .42, 0, 0, 7); g.fill();
    }
  }
  /* face */
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(cx - headR * .36, headY - headR * .02, headR * .17, headR * .22, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(cx + headR * .36, headY - headR * .02, headR * .17, headR * .22, 0, 0, 7); g.fill();
  g.fillStyle = '#241538';
  g.beginPath(); g.arc(cx - headR * .36, headY, headR * .09, 0, 7); g.fill();
  g.beginPath(); g.arc(cx + headR * .36, headY, headR * .09, 0, 7); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(cx - headR * .33, headY - headR * .05, headR * .035, 0, 7); g.fill();
  g.beginPath(); g.arc(cx + headR * .39, headY - headR * .05, headR * .035, 0, 7); g.fill();
  g.strokeStyle = hair; g.lineWidth = Math.max(2, headR * .07); g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - headR * .55, headY - headR * .34); g.lineTo(cx - headR * .18, headY - headR * .4); g.stroke();
  g.beginPath(); g.moveTo(cx + headR * .18, headY - headR * .4); g.lineTo(cx + headR * .55, headY - headR * .34); g.stroke();
  g.strokeStyle = '#8a3a4a'; g.lineWidth = Math.max(2.5, headR * .09);
  g.beginPath(); g.arc(cx, headY + headR * .32, headR * .34, Math.PI * .15, Math.PI * .85); g.stroke();
  g.fillStyle = 'rgba(255,140,140,.5)';
  g.beginPath(); g.ellipse(cx - headR * .62, headY + headR * .3, headR * .18, headR * .12, 0, 0, 7); g.fill();
  g.beginPath(); g.ellipse(cx + headR * .62, headY + headR * .3, headR * .18, headR * .12, 0, 0, 7); g.fill();
  if (def.look.accessory === 'glasses') {
    g.strokeStyle = '#8a6f3e'; g.lineWidth = 3;
    g.beginPath(); g.arc(cx - headR * .36, headY, headR * .3, 0, 7); g.stroke();
    g.beginPath(); g.arc(cx + headR * .36, headY, headR * .3, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(cx - headR * .06, headY - headR * .05); g.lineTo(cx + headR * .06, headY - headR * .05); g.stroke();
  }
  if (def.look.accessory === 'moustache') {
    g.fillStyle = hair;
    g.beginPath(); g.ellipse(cx, headY + headR * .3, headR * .5, headR * .17, 0, 0, 7); g.fill();
  }
  if (def.look.accessory === 'camera') {
    g.fillStyle = '#2a2a33'; g.fillRect(cx - headR * .45, h * .8, headR * .9, headR * .55);
    g.fillStyle = '#6ec6ff'; g.beginPath(); g.arc(cx, h * .8 + headR * .27, headR * .18, 0, 7); g.fill();
  }
  if (def.look.accessory === 'scarf') {
    g.fillStyle = '#d84a2e';
    g.beginPath(); g.ellipse(cx, headY + headR * 1.02, headR * .72, headR * .3, 0, 0, 7); g.fill();
  }
  if (shadow === 'faint') {
    /* mostly-normal photo, but the face is in shadow with faint glowing eyes */
    const sh = g.createRadialGradient(cx, headY, headR * .2, cx, headY, headR * 1.5);
    sh.addColorStop(0, 'rgba(10,5,26,.62)'); sh.addColorStop(1, 'rgba(10,5,26,.12)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,210,63,.85)'; g.shadowColor = '#ffb800'; g.shadowBlur = 9;
    g.beginPath(); g.ellipse(cx - headR * .36, headY - headR * .02, headR * .09, headR * .14, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx + headR * .36, headY - headR * .02, headR * .09, headR * .14, 0, 0, 7); g.fill();
    g.shadowBlur = 0;
  } else if (shadow === 'blurry') {
    g.fillStyle = 'rgba(220,230,245,.34)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(0, h * (.2 + i * .16)); g.lineTo(w, h * (.14 + i * .16)); g.stroke();
    }
  }
}

/* ---------------- desk monitor + security cameras ---------------- */
const CAM_FEEDS = [
  { label: '📹 CAM 1 — LOBBY', pos: new THREE.Vector3(-3.05, 3.35, 13.25), look: new THREE.Vector3(0.2, 1.05, 7.0) },
  { label: '📹 CAM 2 — ENTRANCE', pos: new THREE.Vector3(12.8, 3.25, 7.8), look: new THREE.Vector3(-.5, 1.1, 12.8) },
  { label: '📹 CAM 3 — HALLWAY', pos: new THREE.Vector3(0, 3.02, -15.2), look: new THREE.Vector3(0, 1.15, 1.5) },
];
let camFeedIdx = 0;
{
  /* monitor on the desk, screen facing the worker */
  const mg = new THREE.Group(); mg.position.set(-1.45, 1.17, 6.02); mg.rotation.y = Math.PI + .22; world.add(mg);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(.34, .05, .3), M.black); stand.position.y = .025; mg.add(stand);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(.09, .3, .06), M.black); neck.position.y = .19; mg.add(neck);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(.86, .56, .055), M.black);
  frame.position.y = .56; frame.castShadow = true; mg.add(frame);
  const screenTex = makeTex(256, 160, (g, w, h) => {
    g.fillStyle = '#0a2016'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(140,255,190,${Math.random() * .25})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = '#3f9e5a'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#baffd0'; g.font = '900 30px Courier New, monospace'; g.textAlign = 'center';
    g.fillText('CAM 1', w / 2, 52);
    g.font = '700 19px Courier New, monospace';
    g.fillText('● REC', w / 2, h - 34);
    g.fillStyle = '#ff5a5a'; g.beginPath(); g.arc(w / 2 - 52, h - 40, 7, 0, 7); g.fill();
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.78, .48),
    std({ map: screenTex, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: .85, roughness: .3 }));
  screen.position.set(0, .56, .032); mg.add(screen);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 8),
    std({ color: 0xff5a5a, emissive: 0xff2222, emissiveIntensity: 2 }));
  dot.position.set(.36, .31, .035); mg.add(dot);
  addInteract(-1.45, 6.02, 2.3, () => '📹 Tap / E — check security cameras', () => openCameras(), .6);
  /* little wall cameras in the corners */
  const mkCamProp = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
    const cg = new THREE.Group(); cg.position.set(x, y, z); world.add(cg);
    const mount = new THREE.Mesh(new THREE.BoxGeometry(.1, .22, .1), M.black); mount.position.y = .14; cg.add(mount);
    const bodyC = new THREE.Mesh(new THREE.CylinderGeometry(.085, .1, .34, 16), cmat(0xe8e4da, .5));
    bodyC.rotation.x = Math.PI / 2; cg.add(bodyC);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .05, 16), M.black);
    lens.rotation.x = Math.PI / 2; lens.position.z = .18; cg.add(lens);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 8),
      std({ color: 0xff5a5a, emissive: 0xff2222, emissiveIntensity: 2.4 }));
    eye.position.set(.07, .07, .15); cg.add(eye);
    cg.lookAt(tx, ty, tz);
  };
  mkCamProp(-3.05, 3.42, 13.72, 0.2, 1.05, 7.0);
  mkCamProp(13.72, 3.32, 7.8, -.5, 1.1, 12.8);
  mkCamProp(0, 3.08, -15.75, 0, 1.15, 1.5);
}
let dialogueWasOpen = false;
function openCameras() {
  if (camOpen || nightEnded) return;
  camOpen = true;
  dialogueWasOpen = !dialogueEl.classList.contains('hidden');
  dialogueEl.classList.add('hidden');
  hudEl.style.visibility = 'hidden';
  camUIEl.classList.remove('hidden');
  canvas.classList.add('camfeed');
  setCamFeed(camFeedIdx);
  applyCamForms(performance.now() / 1000);
  sfx.camBlip();
}
function closeCameras() {
  camOpen = false;
  camUIEl.classList.add('hidden');
  hudEl.style.visibility = '';
  if (dialogueWasOpen && !nightEnded && nightActive) dialogueEl.classList.remove('hidden');
  dialogueWasOpen = false;
  canvas.classList.remove('camfeed');
  for (const g of guests) setShadowForm(g, false);
  sfx.camBlip();
}
/* Who looks like a shadow on this feed? Monsters with a camera clue
   (fainter on later nights, clearer with camera upgrades, boss only
   flickers on one feed); a normal guest may glitch on ONE feed only. */
function applyCamForms(t: number) {
  for (const g of guests) {
    if (!g.group.visible) { if (g.shadowOn) setShadowForm(g, false); continue; }
    const prof = g.profile;
    let strength = 0;
    if (g.isMonster && prof.camClue && (prof.camFeed < 0 || prof.camFeed === camFeedIdx)) {
      const base = currentNight <= 1 ? 1 : prof.boss ? .5 : Math.max(.45, .85 - currentNight * .07);
      strength = Math.min(1, base + save.upgrades.cam * .24);
      if (prof.camFlicker && (t % 4.2) > 1.5) strength = 0;   // only flickers into view
    } else if (!g.isMonster && prof.odd === 'cam' && prof.camFeed === camFeedIdx) {
      strength = (t % 3.4) < 1.1 ? .34 : 0;                    // innocent lighting glitch
    }
    if (strength > 0) setShadowForm(g, true, strength);
    else if (g.shadowOn) setShadowForm(g, false);
  }
}
function setCamFeed(i: number) {
  camFeedIdx = i;
  $('camLabel').textContent = CAM_FEEDS[i].label;
  document.querySelectorAll('.cambtn').forEach((b, bi) => b.classList.toggle('on', bi === i));
  if (camOpen) applyCamForms(performance.now() / 1000);
  updateHudClock(); lastHudMinute = -1; updateHudClock();
}
function renderCamFeed(t: number) {
  applyCamForms(t);
  const feed = CAM_FEEDS[camFeedIdx];
  secCam.position.set(
    feed.pos.x + Math.sin(t * .6) * .05,
    feed.pos.y + Math.sin(t * .83) * .03,
    feed.pos.z);
  secCam.lookAt(feed.look.x + Math.sin(t * .45) * .12, feed.look.y, feed.look.z);
  renderer.render(scene, secCam);
}
document.querySelectorAll('.cambtn').forEach((b, i) =>
  b.addEventListener('click', () => { setCamFeed(i); sfx.camBlip(); }));
$('camCloseBtn').addEventListener('click', closeCameras);

/* ---------------- job props: tray, teddy, fix-lamp, markers ---------------- */
function buildTray(scale = 1) {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.3, .26, .035, 24), M.chrome);
  plate.position.y = .02; g.add(plate);
  const cloche = new THREE.Mesh(new THREE.SphereGeometry(.21, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M.chrome);
  cloche.position.y = .04; cloche.castShadow = true; g.add(cloche);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 10), M.gold);
  knob.position.y = .27; g.add(knob);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.055, .045, .09, 16), M.white);
  cup.position.set(.24, .06, .14); g.add(cup);
  const juice = new THREE.Mesh(new THREE.CylinderGeometry(.048, .048, .02, 16), cmat(0xff9a2e, .4));
  juice.position.set(.24, .1, .14); g.add(juice);
  g.scale.setScalar(scale);
  return g;
}
function buildTeddy(scale = 1) {
  const g = new THREE.Group();
  const fur = cmat(0xb07a4a, .98), cream = cmat(0xf0dcbc, .98);
  const bodyT = part(new THREE.SphereGeometry(.17, 18, 14), fur, 0, .2, 0, g, true);
  bodyT.scale.set(1, 1.15, .9);
  part(new THREE.SphereGeometry(.11, 16, 12), cream, 0, .18, .1, g).scale.set(1, 1.2, .6);
  part(new THREE.SphereGeometry(.14, 18, 14), fur, 0, .48, 0, g, true);
  for (const sx of [-1, 1]) {
    part(new THREE.SphereGeometry(.06, 12, 10), fur, sx * .11, .6, 0, g);
    part(new THREE.SphereGeometry(.032, 10, 8), cream, sx * .11, .6, .04, g);
    part(new THREE.SphereGeometry(.022, 8, 8), cmat(0x241538, .4), sx * .055, .52, .125, g);
    const arm = part(new THREE.CapsuleGeometry(.045, .12, 4, 10), fur, sx * .19, .3, .02, g);
    arm.rotation.z = sx * .7;
    const leg = part(new THREE.CapsuleGeometry(.055, .12, 4, 10), fur, sx * .11, .06, .12, g);
    leg.rotation.x = Math.PI / 2 - .3;
  }
  part(new THREE.SphereGeometry(.06, 12, 10), cream, 0, .44, .11, g).scale.set(1.2, .8, .7);
  part(new THREE.SphereGeometry(.025, 10, 8), cmat(0x5d3a1c, .5), 0, .47, .16, g);
  const bow = part(new THREE.TorusGeometry(.05, .028, 8, 14), cmat(0xd84a7e, .8), 0, .36, .14, g);
  bow.scale.set(1.6, .8, .6);
  g.scale.setScalar(scale);
  return g;
}
const trayProp = buildTray(); trayProp.position.set(2.95, 1.17, 6.32); trayProp.visible = false; world.add(trayProp);
const teddyProp = buildTeddy(1.15); teddyProp.visible = false; world.add(teddyProp);
/* carried items shown in front of the camera */
scene.add(camera);
/* flashlight upgrade: a warm beam from the player's view */
const flashlight = new THREE.SpotLight(0xffe6bb, 0, 17, .62, .55, 1.2);
flashlight.position.set(.12, -.08, .05);
flashlight.target.position.set(0, -.12, -7);
camera.add(flashlight, flashlight.target);
function refreshFlashlight() { flashlight.intensity = save.upgrades.flash * 26; }
const carryTray = buildTray(.85); carryTray.position.set(.34, -.36, -.72); carryTray.rotation.x = .18;
carryTray.visible = false; camera.add(carryTray);
const carryTeddy = buildTeddy(.8); carryTeddy.position.set(.36, -.42, -.7); carryTeddy.rotation.y = -.3;
carryTeddy.visible = false; camera.add(carryTeddy);
function setCarrying(what: string | null, label = '') {
  carrying = what;
  carryTray.visible = what === 'tray';
  carryTeddy.visible = what === 'teddy';
  carryEl.textContent = label;
  carryEl.classList.toggle('hidden', !what);
}
/* the hallway lamp that breaks during the fixing job */
const fixLampMat = std({ color: 0xffe2a0, emissive: 0xffb84d, emissiveIntensity: 1.6, roughness: .4 });
let fixLampFlicker = false;
{
  const lx = -2.26, ly = 2.32, lz = -7.95;
  box(.06, .42, .2, M.gold, lx, ly, lz);
  const armM = cyl(.025, .025, .36, M.brass, lx + .17, ly - .02, lz, world, 10);
  armM.rotation.z = Math.PI / 2 - .3;
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, .24, 20, 1, true), M.shadeGlow);
  shade.position.set(lx + .34, ly + .1, lz); world.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.065, 14, 12), fixLampMat);
  bulb.position.set(lx + .34, ly + .02, lz); world.add(bulb);
}
/* glowing objective markers */
interface Marker { group: THREE.Group; ring: THREE.Mesh; sprite: THREE.Sprite; baseY: number }
const markers: Marker[] = [];
const emojiTexCache = new Map<string, THREE.Texture>();
function emojiTex(emoji: string) {
  if (!emojiTexCache.has(emoji)) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.beginPath(); g.arc(64, 64, 56, 0, 7);
    g.fillStyle = 'rgba(46,20,84,.92)'; g.fill();
    g.lineWidth = 7; g.strokeStyle = '#ffd23f'; g.stroke();
    g.font = '62px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    emojiTexCache.set(emoji, t);
  }
  return emojiTexCache.get(emoji)!;
}
function makeMarker(x: number, y: number, z: number, emoji: string, color = 0xffd23f): Marker {
  const group = new THREE.Group(); group.position.set(x, 0, z); world.add(group);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.42, .045, 10, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .95, depthTest: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = .06; ring.renderOrder = 998; group.add(ring);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(.16, .3, 2.6, 16, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .16, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  pillar.position.y = 1.3; pillar.renderOrder = 997; group.add(pillar);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTex(emoji), depthTest: false, transparent: true }));
  sprite.scale.set(.5, .5, 1); sprite.position.y = y; sprite.renderOrder = 999; group.add(sprite);
  const m: Marker = { group, ring, sprite, baseY: y };
  markers.push(m);
  return m;
}
function removeMarker(m: Marker | null) {
  if (!m) return;
  world.remove(m.group);
  const i = markers.indexOf(m); if (i >= 0) markers.splice(i, 1);
}

/* ---------------- guest movement + animation ---------------- */
function moveTask(g: Guest, pts: [number, number][], speed = 1.5) {
  let i = 0;
  return (dt: number) => {
    if (i >= pts.length) { g.moving = false; return true; }
    const [tx, tz] = pts[i];
    const dx = tx - g.group.position.x, dz = tz - g.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < .09) { i++; if (i >= pts.length) { g.moving = false; return true; } return false; }
    /* pause if the player is standing right in the way */
    if (Math.hypot(player.x - g.group.position.x, player.z - g.group.position.z) < .6) {
      g.moving = false; return false;
    }
    g.moving = true;
    g.targetYaw = Math.atan2(dx, dz);
    const stepLen = Math.min(dist, speed * dt);
    g.group.position.x += (dx / dist) * stepLen;
    g.group.position.z += (dz / dist) * stepLen;
    g.walkPhase += dt * speed * 5.2;
    return false;
  };
}
function waitTask(sec: number) { let t = sec; return (dt: number) => { t -= dt; return t <= 0; }; }
function fnTask(fn: () => void) { return () => { fn(); return true; }; }

function spawnGuest() {
  const def = roster[guestCounter];
  const profile = rosterProfiles[guestCounter];
  guestCounter++;
  const g = buildGuest(def, profile);
  activeGuest = g;
  g.state = 'arriving';
  g.group.position.set(0, 0, 13.25);
  g.yaw = Math.PI; g.targetYaw = Math.PI;
  g.group.rotation.y = Math.PI;
  g.group.visible = true;
  sfx.chime();
  setObjective('🧳 A guest is coming in…');
  g.tasks.push(
    moveTask(g, [[0, 10.6], [0, 7.38]], 1.55),
    fnTask(() => {
      g.state = 'atDesk';
      g.targetYaw = Math.PI;
      ringBell();
      schedule(.5, () => ringBell());
      toast('🛎️ Ding ding! A guest is at the desk!');
      g.talk = addInteract(0, 7.38, 3.6, () => '💬 Tap / E — talk to the guest',
        () => openDialogue(g), 2.4);
      refreshObjective();
    }),
  );
}
function guestToRoom(g: Guest, room: number) {
  const door = doorByNum(room);
  const sx = door.sx, dz = door.dz;
  g.state = 'toRoom';
  g.tasks.push(
    moveTask(g, [[sx * 5.35, 7.38], [sx * 5.35, 4.5], [sx * 1.15, 3.3], [0, 1.1], [0, dz], [sx * 1.45, dz]], 1.6),
    fnTask(() => setDoor(door, true)),
    waitTask(.75),
    moveTask(g, [[sx * 4.7, dz]], 1.25),
    fnTask(() => {
      g.targetYaw = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      setDoor(door, false);
      g.state = 'inRoom';
      if (g.isMonster) {
        monsterCheckedIn = true;
        schedule(2.6, () => {
          if (nightEnded) return;
          flickerT = g.profile.boss ? 3.4 : 2.2; sfx.spooky();
          if (g.profile.boss) { tone(65, 2.6, 'sawtooth', .09, 0, 49); noiseBurst(.7, .1, 300); }
          setObjective(g.profile.boss ? '👹 That was the BOSS monster…' : '⚠️ Something feels very wrong…');
          schedule(g.profile.boss ? 3.2 : 2.3, () => loseNight());
        });
      }
    }),
  );
}
function guestLeaves(g: Guest) {
  g.state = 'leaving';
  if (g.isMonster) g.body.scale.y = .88; // slinks away
  g.tasks.push(
    moveTask(g, [[0, 10.6], [0, 13.3]], g.isMonster ? 1.9 : 1.55),
    fnTask(() => { g.state = 'gone'; g.group.visible = false; }),
  );
}
function updateGuest(g: Guest, dt: number, t: number) {
  if (!g.group.visible) return;
  if (g.tasks.length && g.tasks[0](dt)) g.tasks.shift();
  /* smooth facing */
  let dy = g.targetYaw - g.yaw;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  g.yaw += dy * Math.min(1, dt * 7);
  g.group.rotation.y = g.yaw;
  g.idleT += dt;
  const talking = !dialogueEl.classList.contains('hidden') && activeGuest === g && g.state === 'atDesk';
  if (g.moving) {
    const s = Math.sin(g.walkPhase);
    g.legL.rotation.x = s * .62; g.legR.rotation.x = -s * .62;
    g.armL.rotation.x = -s * .5; g.armR.rotation.x = s * .5;
    g.body.position.y = Math.abs(Math.cos(g.walkPhase)) * .055;
    g.body.rotation.z = s * .035;
    g.head.rotation.set(.06, 0, 0);
  } else if (g.state === 'atDesk' && (g.profile.tell === 'still' || g.profile.tell === 'all')) {
    /* the tell: far too still (a tired normal guest can do this too) */
    g.legL.rotation.x = g.legR.rotation.x = 0;
    g.armL.rotation.x = g.armR.rotation.x = 0;
    g.body.position.y = 0; g.body.rotation.z = 0;
    g.head.rotation.set(.1, 0, g.profile.tell === 'all' ? .17 : .05);
  } else if (g.takingTray > 0) {
    /* reaching out to take the room-service tray */
    g.takingTray -= dt;
    g.armL.rotation.x = -1.15; g.armR.rotation.x = -1.15;
    g.body.position.y = Math.sin(g.idleT * 2.1) * .014;
    g.head.rotation.set(.14, 0, 0);
  } else {
    const bob = Math.sin(g.idleT * 2.1) * .018;
    g.body.position.y = bob;
    g.body.rotation.z = Math.sin(g.idleT * 1.4) * .015;
    g.legL.rotation.x = g.legR.rotation.x = 0;
    g.armL.rotation.x = Math.sin(g.idleT * 1.7) * .07;
    g.armR.rotation.x = -Math.sin(g.idleT * 1.7) * .07;
    g.head.rotation.set(
      talking ? Math.sin(t * 9) * .045 : Math.sin(g.idleT * .8) * .05,
      talking ? 0 : Math.sin(g.idleT * .55) * .38,
      (g.profile.tell === 'tilt' && g.state === 'atDesk' ? .19 : 0) + Math.sin(g.idleT * 1.1) * .04);
  }
  /* blinking (a no-blink tell never does) + talking mouth */
  if (g.profile.tell !== 'noblink' && g.profile.tell !== 'all') {
    g.blinkT -= dt;
    const blink = g.blinkT < 0 ? (g.blinkT < -.13 ? (g.blinkT = 1.6 + Math.random() * 2.6, 1) : .12) : 1;
    if (!g.shadowOn) { g.eyeL.scale.y = 1.25 * blink; g.eyeR.scale.y = 1.25 * blink; }
  }
  g.mouth.scale.set(1, talking ? .7 + Math.abs(Math.sin(t * 11)) * .9 : 1, 1);
}

/* ---------------- dialogue + ID ---------------- */
function guestLines(g: Guest) { return g.profile.lines; }
function dlgDisplayName(g: Guest) {
  if (g.asked.has('name')) return g.profile.claimedName + (g.isMonster && currentNight <= 1 ? ' (?)' : '');
  if (g.seenId) return g.profile.idName.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return 'Guest';
}
function openDialogue(g: Guest) {
  if (g.state !== 'atDesk' || nightEnded) return;
  drawPortrait($('dlgPortrait') as HTMLCanvasElement, g.def, false);
  dlgNameEl.textContent = dlgDisplayName(g);
  dlgLineEl.textContent = `“${guestLines(g).greeting}”`;
  document.querySelectorAll('.qbtn[data-q]').forEach(b => {
    const q = (b as HTMLElement).dataset.q!;
    b.classList.toggle('asked', g.asked.has(q));
    (b as HTMLButtonElement).disabled = false;
  });
  ($('giveKeyBtn') as HTMLButtonElement).disabled = false;
  ($('turnAwayBtn') as HTMLButtonElement).disabled = false;
  ($('dlgCamBtn') as HTMLButtonElement).disabled = false;
  dialogueEl.classList.remove('hidden');
  sfx.blip();
}
function closeDialogue() { dialogueEl.classList.add('hidden'); }
function askQuestion(q: string) {
  const g = activeGuest;
  if (!g || g.state !== 'atDesk') return;
  g.asked.add(q);
  const lines = guestLines(g);
  dlgLineEl.textContent = `“${q === 'name' ? lines.nameLine : q === 'why' ? lines.whyLine : lines.idLine}”`;
  dlgNameEl.textContent = dlgDisplayName(g);
  document.querySelectorAll('.qbtn[data-q]').forEach(b =>
    b.classList.toggle('asked', g.asked.has((b as HTMLElement).dataset.q!)));
  sfx.blip();
  if (q === 'id') { g.seenId = true; dlgNameEl.textContent = dlgDisplayName(g); showIdCard(g); }
}
function showIdCard(g: Guest) {
  const prof = g.profile;
  drawPortrait($('idPhoto') as HTMLCanvasElement, g.def,
    prof.idPhoto === 'shadow' ? true : prof.idPhoto === 'normal' ? false : prof.idPhoto);
  $('idName').textContent = prof.idName;
  $('idFrom').textContent = prof.idFrom;
  $('idBorn').textContent = prof.idBorn;
  $('idExpires').textContent = prof.idExpires;
  $('idNote').textContent = prof.idNote;
  idCardEl.classList.remove('hidden');
  sfx.pickup();
}
document.querySelectorAll('.qbtn[data-q]').forEach(b =>
  b.addEventListener('click', () => askQuestion((b as HTMLElement).dataset.q!)));
$('idCloseBtn').addEventListener('click', () => { idCardEl.classList.add('hidden'); sfx.blip(); });
$('dlgCloseBtn').addEventListener('click', () => { closeDialogue(); sfx.blip(); });
$('dlgCamBtn').addEventListener('click', () => openCameras());
$('giveKeyBtn').addEventListener('click', () => decideGuest(true));
$('turnAwayBtn').addEventListener('click', () => decideGuest(false));
window.addEventListener('keydown', e => {
  if (e.code !== 'Escape') return;
  if (camOpen) closeCameras();
  else if (!idCardEl.classList.contains('hidden')) idCardEl.classList.add('hidden');
  else if (!dialogueEl.classList.contains('hidden')) closeDialogue();
});

function decideGuest(giveKey: boolean) {
  const g = activeGuest;
  if (!g || g.state !== 'atDesk' || g.resolved) return;
  g.resolved = true;
  const lines = guestLines(g);
  dlgLineEl.textContent = `“${giveKey ? lines.farewell : lines.grumpy}”`;
  for (const id of ['giveKeyBtn', 'turnAwayBtn', 'dlgCamBtn'])
    ($(id) as HTMLButtonElement).disabled = true;
  document.querySelectorAll('.qbtn[data-q]').forEach(b => (b as HTMLButtonElement).disabled = true);
  removeInteract(g.talk); g.talk = null;
  addMinutes(Math.max(16, 30 - currentNight * 2));
  if (giveKey) {
    const room = [101, 102, 103, 104, 105, 106].find(n => !occupiedRooms.has(n)) ?? 101;
    g.room = room; occupiedRooms.add(room);
    if (g.isMonster) {
      monsterCheckedIn = true;
      toast(`🔑 You gave them room ${room}…`, true);
      sfx.fail();
    } else {
      guestsServed++;
      sfx.success();
      schedule(.9, () => earn(g.def.tip, `${g.def.name.split(' ')[0]} loved room ${room}!`));
    }
    schedule(1.6, () => { closeDialogue(); guestToRoom(g, room); refreshObjective(); tryAdvance(); });
  } else {
    guestsTurnedAway++;
    if (g.isMonster) {
      monstersCaught++;
      if (g.profile.boss) bossCaught = true;
      sfx.success();
      const bonus = g.profile.boss ? 150 : 50 + (currentNight - 1) * 10;
      const left = monstersExpected - monstersCaught;
      schedule(.9, () => earn(bonus,
        g.profile.boss ? 'You turned away the BOSS MONSTER! 👹🎉'
          : left > 0 ? `Monster turned away! ${left} still to find…` : 'You turned the MONSTER away! 🎉'));
    } else {
      sfx.fail();
      schedule(.9, () => earn(-10, `${g.def.name.split(' ')[0]} was a real guest!`));
    }
    schedule(1.6, () => { closeDialogue(); guestLeaves(g); refreshObjective(); tryAdvance(); });
  }
  refreshObjective();
}

/* ---------------- jobs between guests ---------------- */
interface Job {
  type: string; stage: string; room: number; spotsLeft: number;
  marker: Marker | null; interacts: Interactable[]; objects: THREE.Object3D[];
  objective: string; fixing: boolean; fixT: number;
}
let activeJob: Job | null = null;
function newJob(type: string): Job {
  return { type, stage: '', room: 0, spotsLeft: 0, marker: null, interacts: [], objects: [], objective: '', fixing: false, fixT: 0 };
}
function jobInteract(job: Job, x: number, z: number, label: () => string, action: () => void) {
  const it = addInteract(x, z, 2.4, label, action, 1.1);
  job.interacts.push(it); return it;
}
function cleanupJob(job: Job) {
  removeMarker(job.marker); job.marker = null;
  for (const it of job.interacts) removeInteract(it);
  job.interacts = [];
  for (const m of [...markers]) if (job.objects.includes(m.group)) removeMarker(m);
  for (const o of job.objects) world.remove(o);
  job.objects = [];
  trayProp.visible = false; teddyProp.visible = false;
  fixLampFlicker = false; fixLampMat.emissiveIntensity = 1.6;
  progressWrapEl.classList.add('hidden');
  if (carrying) setCarrying(null);
}
function finishJob(job: Job, tip: number, msg: string) {
  cleanupJob(job);
  if (activeJob === job) activeJob = null;
  jobsDone++;
  addMinutes(Math.max(18, 32 - currentNight * 2));
  sfx.jingle();
  earn(tip, msg);
  refreshObjective();
  tryAdvance();
}
function startJob(type: string) {
  const job = newJob(type);
  activeJob = job;
  if (type === 'service' && occupiedRooms.size === 0) type = 'cleaning';
  if (type === 'service') {
    job.room = [...occupiedRooms][Math.floor(Math.random() * occupiedRooms.size)];
    job.stage = 'pickup';
    job.objective = '🍽️ Room service: pick up the tray at the desk';
    trayProp.visible = true;
    job.marker = makeMarker(2.95, 1.95, 6.32, '🍽️');
    jobInteract(job, 2.95, 6.32, () => '🍽️ Tap / E — pick up the tray', () => {
      if (job.stage !== 'pickup') return;
      job.stage = 'deliver';
      trayProp.visible = false;
      setCarrying('tray', '🍽️ Carrying the tray');
      sfx.pickup();
      removeMarker(job.marker);
      const door = doorByNum(job.room);
      job.marker = makeMarker(door.sx * 1.45, 1.7, door.dz, '🚪');
      job.objective = `🍽️ Deliver the tray to room ${job.room}`;
      jobInteract(job, door.sx * 1.45, door.dz, () => `🍽️ Tap / E — knock & deliver to ${job.room}`, () => {
        if (job.stage !== 'deliver') return;
        job.stage = 'handing';
        removeMarker(job.marker); job.marker = null;
        sfx.knock();
        job.objective = `🍽️ Knocking on room ${job.room}…`;
        refreshObjective();
        const knockOpen = () => {
          const guest = guests.find(x => x.room === job.room);
          /* guest still walking to their room? wait for them — never
             knock into an empty doorway */
          if (guest && guest.state === 'toRoom') { schedule(1.2, knockOpen); return; }
          /* the guest opens their own door and comes to take the tray */
          setDoor(door, true);
          if (!guest) {  // fallback: nobody home, leave it and close up
            setCarrying(null);
            toast(`🍽️ Left the tray inside room ${job.room}.`);
            schedule(1.0, () => { setDoor(door, false); finishJob(job, 16, 'Room service done!'); });
            return;
          }
          guest.state = 'takingFood';
          guest.tasks.push(
            moveTask(guest, [[door.sx * 3.3, door.dz]], 1.15),
            fnTask(() => {
              guest.targetYaw = door.sx > 0 ? -Math.PI / 2 : Math.PI / 2;  // face the player
              guest.takingTray = 1.5;
              schedule(.55, () => {
                /* tray leaves the player's hands, guest holds it */
                setCarrying(null);
                const held = buildTray(.92);
                held.position.set(0, .98, .46);
                guest.body.add(held);
                guest.heldTray = held;
                sfx.pickup();
                toast(`😋 ${guest.def.name.split(' ')[0]}: “${guest.profile.serviceLine}”`, false, 3400);
              });
            }),
            waitTask(1.7),
            moveTask(guest, [[door.sx * 4.7, door.dz]], 1.1),
            fnTask(() => {
              guest.targetYaw = door.sx > 0 ? -Math.PI / 2 : Math.PI / 2;
              guest.state = 'inRoom';
              /* guest closes their own door (unless the player is in the doorway) */
              const closeIt = () => {
                if (Math.abs(player.x - door.sx * 2.4) < .8 && Math.abs(player.z - door.dz) < .9) {
                  schedule(.7, closeIt); return;
                }
                setDoor(door, false);
                schedule(.55, () => finishJob(job, 16, 'Room service done!'));
              };
              closeIt();
            }),
          );
        };
        schedule(.8, knockOpen);
      });
      refreshObjective();
    });
  } else if (type === 'cleaning') {
    job.room = [106, 105, 104, 103, 102, 101].find(n => !occupiedRooms.has(n)) ?? 106;
    const door = doorByNum(job.room);
    const sx = door.sx, cz = door.dz;
    job.stage = 'tidy';
    job.spotsLeft = 3;
    job.objective = `🧹 Clean room ${job.room}: tidy 3 messes`;
    const spots: [number, number, string][] = [
      [sx * 5.6, cz + .4, 'towels'], [sx * 6.9, cz + 1.5, 'trash'], [sx * 4.8, cz - 1.3, 'socks'],
    ];
    for (const [mx, mz, kind] of spots) {
      const mess = new THREE.Group(); mess.position.set(mx, 0, mz); world.add(mess);
      job.objects.push(mess);
      if (kind === 'towels') {
        for (let i = 0; i < 3; i++) {
          const tw = part(new THREE.TorusGeometry(.17, .075, 10, 18), cmat([0xffffff, 0x6ec6ff, 0xffc9d9][i], .98),
            (i - 1) * .16, .07 + (i === 1 ? .09 : 0), (i % 2) * .14 - .07, mess, true);
          tw.rotation.x = Math.PI / 2; tw.rotation.z = i * .8;
        }
      } else if (kind === 'trash') {
        for (let i = 0; i < 5; i++)
          part(new THREE.IcosahedronGeometry(.075, 0), cmat([0xf0e2c4, 0xd8d2c4, 0xffe9a8][i % 3], .98),
            Math.sin(i * 2.4) * .2, .07, Math.cos(i * 2.4) * .2, mess, true);
        const can = part(new THREE.CylinderGeometry(.07, .055, .16, 14), cmat(0xd84a2e, .5), .12, .08, .05, mess);
        can.rotation.z = 1.35;
      } else {
        for (let i = 0; i < 3; i++) {
          const sock = part(new THREE.CapsuleGeometry(.05, .16, 4, 10), cmat([0xff8fab, 0x7be382, 0xffd23f][i], .98),
            (i - 1) * .17, .05, (i % 2) * .16 - .08, mess, true);
          sock.rotation.z = Math.PI / 2; sock.rotation.y = i * 1.1;
        }
      }
      const mk = makeMarker(mx, 1.05, mz, '🧹', 0x7be382);
      job.objects.push(mk.group);
      const it = jobInteract(job, mx, mz, () => '🧹 Tap / E — tidy this mess', () => {
        if (!mess.visible) return;
        mess.visible = false;
        removeMarker(mk);
        removeInteract(it);
        job.spotsLeft--;
        sfx.sparkle();
        if (job.spotsLeft <= 0) finishJob(job, 18, `Room ${job.room} is sparkling!`);
        else {
          job.objective = `🧹 Clean room ${job.room}: ${job.spotsLeft} mess${job.spotsLeft > 1 ? 'es' : ''} left`;
          toast(`✨ Tidy! ${job.spotsLeft} to go`);
          refreshObjective();
        }
      });
    }
  } else if (type === 'lost') {
    job.stage = 'find';
    const spots: [number, number][] = [[-10.9, 10.55], [1.25, -12.7], [9.8, 4.6]];
    const [tx, tz] = spots[Math.floor(Math.random() * spots.length)];
    teddyProp.position.set(tx, 0, tz);
    teddyProp.rotation.y = Math.random() * 6;
    teddyProp.visible = true;
    job.objective = '🧸 Lost & found: find the lost teddy bear';
    job.marker = makeMarker(tx, 1.25, tz, '🧸', 0xff8fab);
    jobInteract(job, tx, tz, () => '🧸 Tap / E — pick up the teddy', () => {
      if (job.stage !== 'find') return;
      job.stage = 'return';
      teddyProp.visible = false;
      setCarrying('teddy', '🧸 Carrying the teddy');
      sfx.pickup();
      removeMarker(job.marker);
      job.marker = makeMarker(2.9, 1.6, 4.85, '🧸', 0xff8fab);
      job.objective = '🧸 Return the teddy behind the desk';
      jobInteract(job, 2.9, 4.85, () => '🧸 Tap / E — put the teddy in lost & found', () => {
        if (job.stage !== 'return') return;
        job.stage = 'done';
        setCarrying(null);
        toast('🧸 Teddy is safe in lost & found!');
        finishJob(job, 14, 'Lost & found done!');
      });
      refreshObjective();
    });
  } else if (type === 'fixing') {
    job.stage = 'fix';
    fixLampFlicker = true;
    job.objective = '🔧 Fix the flickering hallway lamp';
    job.marker = makeMarker(-1.5, 2.0, -7.95, '🔧', 0x6ec6ff);
    jobInteract(job, -1.85, -7.95, () => '🔧 Tap / E — fix the lamp', () => {
      if (job.stage !== 'fix' || job.fixing) return;
      job.fixing = true; job.fixT = 0;
      progressLabelEl.textContent = '🔧 Fixing the lamp… stay close!';
      progressWrapEl.classList.remove('hidden');
      sfx.blip();
    });
  }
  refreshObjective();
  /* the next guest rings the bell while you're busy (calls you back) */
  schedule(Math.max(14, 26 - currentNight * 2), () => {
    if (nightEnded || !activeJob || activeGuest && !activeGuest.resolved) return;
    if (eventQueue[0] === 'guest') {
      eventQueue.shift();
      spawnGuest();
      toast('🛎️ The bell! A guest is waiting at the desk!', false, 3200);
    }
  });
}

/* ---------------- night scheduler ---------------- */
function refreshObjective() {
  if (nightEnded) return;
  const g = activeGuest;
  if (g && g.state === 'atDesk' && !g.resolved) {
    setObjective(activeJob ? '🛎️ Guest at the desk! Talk to them' : '🛎️ Guest at the desk! Talk to them');
  } else if (g && g.state === 'arriving') {
    setObjective('🧳 A guest is coming in…');
  } else if (activeJob) {
    setObjective(activeJob.objective);
  } else if (eventQueue.length) {
    setObjective('🌙 Quiet for now… wait for the bell');
  } else if (nightActive) {
    setObjective('🌅 Nearly morning…');
  }
}
function tryAdvance() {
  if (!nightActive || nightEnded || monsterCheckedIn) return;
  if (activeJob) return;
  if (activeGuest && !activeGuest.resolved) return;
  if (!eventQueue.length) {
    if (guestCounter >= roster.length) winSequence();
    return;
  }
  const next = eventQueue.shift()!;
  if (next === 'guest') {
    schedule(Math.max(1.2, 3 - currentNight * .3), () => { if (!nightEnded && (!activeGuest || activeGuest.resolved)) spawnGuest(); });
    setObjective('🌙 Quiet for now… wait for the bell');
  } else {
    const type = jobQueue.shift() ?? 'service';
    schedule(1.6, () => { if (!nightEnded && !activeJob) startJob(type); });
    setObjective('🌙 Quiet for now…');
  }
}
function resetNight() {
  timers = [];
  for (const g of guests) { removeInteract(g.talk); world.remove(g.group); }
  guests.length = 0;
  activeGuest = null;
  if (activeJob) { cleanupJob(activeJob); activeJob = null; }
  for (const m of [...markers]) removeMarker(m);
  occupiedRooms.clear();
  tipsEarned = 0; guestsServed = 0; guestsTurnedAway = 0; jobsDone = 0;
  monstersCaught = 0; bossCaught = false; monsterCheckedIn = false;
  guestCounter = 0; eventQueue = []; jobQueue = []; roster = []; rosterProfiles = [];
  monsterIndices = new Set();
  cleanupPhoneEvent();
  elevatorOpenT = 0;
  for (const d of elevatorDoors) { d.openAmt = 0; d.group.position.x = d.sx * .55; }
  if (paintingEyes) paintingEyes.visible = false;
  nightActive = false; nightEnded = false; winT = -1; loseT = -1; flickerT = 0;
  gameMinutes = 22 * 60; lastHudMinute = -1;
  updateClock(); updateHudClock(); updateMoney();
  setCarrying(null);
  closeDialogue();
  idCardEl.classList.add('hidden');
  if (camOpen) closeCameras();
  endEl.classList.add('hidden');
  $('shopScreen').classList.add('hidden');
  fadeEl.classList.add('hidden'); fadeEl.style.opacity = '0';
  progressWrapEl.classList.add('hidden');
  for (const door of doors) { door.open = false; door.target = 0; door.angle = 0; door.hinge.rotation.y = 0; }
  updateDoors(0);
  setObjective('');
  player.x = 0; player.z = 4.92; player.yaw = Math.PI; player.pitch = -0.04;
  player.vx = 0; player.vz = 0;
}
function startNight(night: number = currentNight) {
  currentNight = Math.max(1, night);
  money = bankAtNightStart;
  resetNight();
  money = bankAtNightStart;
  updateMoney();
  refreshFlashlight();
  nightActive = true;
  const guestCount = Math.min(8, 5 + currentNight);
  monstersExpected = currentNight >= 3 ? 2 : 1;
  const bossNight = currentNight % 3 === 0;
  roster = shuffle(GUEST_DEFS).slice(0, guestCount);
  const idxPool = shuffle(roster.map((_, i) => i));
  monsterIndices = new Set(idxPool.slice(0, monstersExpected));
  monsterIdx = [...monsterIndices][0] ?? 0;
  const bossIdx = bossNight ? [...monsterIndices].sort((a, b) => b - a)[0] : -1;
  rosterProfiles = roster.map((def, i) =>
    makeProfile(def, monsterIndices.has(i), i === bossIdx, currentNight));
  const jobTypes = shuffle(['service', 'cleaning', 'lost', 'fixing']);
  const jobCount = Math.min(4, guestCount - 2);
  jobQueue = Array.from({ length: jobCount }, (_, i) => jobTypes[i % jobTypes.length]);
  eventQueue = [];
  let jobsLeft = jobCount;
  for (let i = 0; i < guestCount; i++) {
    eventQueue.push('guest');
    if (jobsLeft > 0 && i < guestCount - 1) { eventQueue.push('job'); jobsLeft--; }
  }
  startAmbient();
  const report = monstersExpected === 1
    ? 'Reports say 1 monster is coming tonight!'
    : `Reports say ${monstersExpected} monsters are coming tonight!`;
  toast(`🌙 Night ${currentNight} — ${report}${bossNight ? ' 👹 And one is a BOSS…' : ''}`, false, 4200);
  setObjective(`🛎️ Night ${currentNight}: find ${monstersExpected} monster${monstersExpected > 1 ? 's' : ''}. Wait for the bell…`);
  /* weird events sprinkled through the night */
  const weird = shuffle(['flicker', 'elevator', 'phone', 'knock', 'eyes']);
  const weirdCount = Math.min(4, 1 + currentNight);
  for (let i = 0; i < weirdCount; i++)
    schedule(38 + i * 52 + Math.random() * 22, () => weirdEvent(weird[i % weird.length]));
  schedule(2.2, () => tryAdvance());
}
function endStatsHtml() {
  return [
    ['💵 Tips earned', `$${tipsEarned}`],
    ['🔑 Guests checked in', String(guestsServed)],
    ['🚪 Guests turned away', String(guestsTurnedAway)],
    ['🧹 Jobs done', String(jobsDone)],
    ['🌙 Night', String(currentNight)],
    ['👹 Monsters caught', `${monstersCaught} / ${monstersExpected}${bossCaught ? ' (boss!)' : ''}`],
    ['🏆 Best night', String(Math.max(save.bestNight, currentNight))],
  ].map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join('');
}
function winSequence() {
  if (nightEnded || winT >= 0) return;
  winT = 0;
  setObjective('🌅 The sun is coming up…');
  sfx.chime();
}
let lastWin = false;
function showEnd(win: boolean) {
  nightEnded = true;
  lastWin = win;
  closeDialogue();
  if (camOpen) closeCameras();
  idCardEl.classList.add('hidden');
  fadeEl.classList.add('hidden'); fadeEl.style.opacity = '0';
  $('endEmoji').textContent = win ? '🌅' : '🌑';
  $('endTitle').textContent = win ? 'You survived the night!' : 'The monster got in!';
  $('endLine').textContent = win
    ? (monstersCaught >= monstersExpected
      ? `6 AM! Night ${currentNight} survived — the real guests are sleeping happily and no monster got a room. Spend your tips, then Night ${currentNight + 1} gets trickier…`
      : '6 AM! You made it to morning.')
    : 'You gave a monster a room key… and now something is scratching behind that door. Remember: one odd thing is not proof — look for 2 clues!';
  $('endStats').innerHTML = endStatsHtml();
  $('againBtn').textContent = win ? '🛒 UPGRADES & NEXT NIGHT' : '↻ TRY AGAIN';
  if (win) {
    save.bestNight = Math.max(save.bestNight, currentNight);
    pendingNextNight = currentNight + 1;
    save.nextNight = pendingNextNight;
    save.money = money;
    bankAtNightStart = money;
  } else {
    save.nextNight = currentNight;
    save.money = bankAtNightStart;
  }
  saveGame();
  endEl.classList.remove('hidden');
  setObjective('');
  if (win) sfx.success(); else sfx.fail();
}
function loseNight() {
  if (nightEnded) return;
  loseT = 0;
  showEnd(false);
}
$('againBtn').addEventListener('click', () => {
  endEl.classList.add('hidden');
  if (lastWin) { openShop(); return; }
  money = bankAtNightStart; updateMoney();
  playing = true; show(null); startNight(currentNight);
});
$('endMenuBtn').addEventListener('click', () => {
  playing = false; keys.clear(); resetNight(); show(homeEl);
});


/* ---------------- upgrade shop (between nights) ---------------- */
const UPGRADES: { id: UpgradeId; icon: string; name: string; desc: string; prices: number[] }[] = [
  { id: 'cam', icon: '📹', name: 'Better Cameras', desc: 'Monsters show up clearer and darker on the security feeds.', prices: [80, 160, 280] },
  { id: 'flash', icon: '🔦', name: 'Flashlight', desc: 'A bright beam lights up dark corners of the hotel.', prices: [60, 130] },
  { id: 'shoes', icon: '👟', name: 'Comfy Shoes', desc: 'Walk faster between the desk, jobs and guests.', prices: [70, 150] },
  { id: 'tipjar', icon: '🫙', name: 'Tip Jar', desc: 'Guests tip 25% more for rooms, jobs and monster-catching.', prices: [90, 190] },
];
function renderShop() {
  updateMoney();
  $('shopLine').textContent =
    `Night ${currentNight} survived! Spend your tips, then face Night ${pendingNextNight}` +
    (pendingNextNight % 3 === 0 ? ' — a BOSS monster is coming…' : '.');
  $('shopNextBtn').textContent = `🌙 START NIGHT ${pendingNextNight}`;
  $('shopItems').innerHTML = UPGRADES.map(u => {
    const lvl = save.upgrades[u.id];
    const maxed = lvl >= u.prices.length;
    const price = maxed ? 0 : u.prices[lvl];
    const pips = u.prices.map((_, i) => i < lvl ? '●' : '○').join(' ');
    return `<div class="shop-item"><h3>${u.icon} ${u.name}</h3><p>${u.desc}</p>` +
      `<div class="pips">${pips}</div>` +
      `<button class="shop-buy" data-upgrade="${u.id}" ${maxed || money < price ? 'disabled' : ''}>` +
      `${maxed ? 'MAXED OUT ✨' : `BUY — $${price}`}</button></div>`;
  }).join('');
  document.querySelectorAll('.shop-buy').forEach(b =>
    b.addEventListener('click', () => buyUpgrade((b as HTMLElement).dataset.upgrade as UpgradeId)));
}
function buyUpgrade(id: UpgradeId) {
  const u = UPGRADES.find(x => x.id === id)!;
  const lvl = save.upgrades[id];
  if (lvl >= u.prices.length || money < u.prices[lvl]) { sfx.fail(); return; }
  money -= u.prices[lvl];
  save.upgrades[id]++;
  save.money = money;
  bankAtNightStart = money;
  saveGame();
  refreshFlashlight();
  sfx.success();
  toast(`${u.icon} ${u.name} level ${save.upgrades[id]}!`);
  renderShop();
}
function openShop() {
  renderShop();
  $('shopScreen').classList.remove('hidden');
}
$('shopNextBtn').addEventListener('click', () => {
  $('shopScreen').classList.add('hidden');
  bankAtNightStart = money;
  playing = true; show(null);
  startNight(pendingNextNight);
});
$('shopMenuBtn').addEventListener('click', () => {
  $('shopScreen').classList.add('hidden');
  playing = false; keys.clear(); resetNight(); show(homeEl);
});

/* ---------------- weird events (atmosphere, never unfair) ---------------- */
let paintingEyes: THREE.Group | null = null;
{
  paintingEyes = new THREE.Group();
  for (const dz of [-.13, .13]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.032, 12, 10),
      std({ color: 0xffd23f, emissive: 0xffb800, emissiveIntensity: 2.6 }));
    eye.position.set(-2.13, 2.14, -10 + dz);
    paintingEyes.add(eye);
  }
  paintingEyes.visible = false;
  world.add(paintingEyes);
}
interface PhoneEvent { room: number; marker: Marker; interact: Interactable; token: number }
let phoneEvent: PhoneEvent | null = null;
let phoneToken = 0;
function cleanupPhoneEvent() {
  if (!phoneEvent) return;
  removeMarker(phoneEvent.marker);
  removeInteract(phoneEvent.interact);
  phoneEvent = null;
}
function phoneRing() {
  tone(1244, .16, 'sine', .07); tone(1244, .16, 'sine', .07, .22);
  tone(1244, .16, 'sine', .07, .62); tone(1244, .16, 'sine', .07, .84);
}
function weirdEvent(type: string) {
  if (!nightActive || nightEnded || !playing) return;
  const busy = uiBlocked() || (activeGuest && activeGuest.state === 'atDesk' && !activeGuest.resolved);
  if (busy) { schedule(18, () => weirdEvent(type)); return; }
  if (type === 'flicker') {
    flickerT = Math.max(flickerT, 1.5);
    noiseBurst(.25, .05, 2600);
    toast('💡 The lights flicker… did something just move?', false, 3000);
  } else if (type === 'elevator') {
    tone(1568, .5, 'sine', .1); tone(1175, .7, 'sine', .09, .32);
    elevatorOpenT = 5.5;
    toast('🛎️ The elevator dinged and opened… but nobody got out.', false, 3600);
  } else if (type === 'knock') {
    sfx.knock();
    schedule(.9, () => sfx.knock());
    toast('👂 Knock knock… that came from inside the wall.', false, 3400);
  } else if (type === 'eyes') {
    if (paintingEyes) paintingEyes.visible = true;
    sfx.spooky();
    toast('👀 Did that hallway painting just blink?', false, 3400);
    schedule(13, () => { if (paintingEyes) paintingEyes.visible = false; });
  } else if (type === 'phone') {
    if (phoneEvent) return;
    const empty = [101, 102, 103, 104, 105, 106].filter(n => !occupiedRooms.has(n));
    if (!empty.length) return;
    const room = empty[Math.floor(Math.random() * empty.length)];
    const door = doorByNum(room);
    phoneRing();
    schedule(1.6, () => { if (phoneEvent) phoneRing(); });
    toast(`☎️ A phone is ringing in empty room ${room}…`, false, 3800);
    const marker = makeMarker(door.sx * 1.45, 1.8, door.dz, '☎️', 0x6ec6ff);
    const token = ++phoneToken;
    const interact = addInteract(door.sx * 1.45, door.dz, 2.4,
      () => `☎️ Tap / E — answer the phone in ${room}`, () => {
        if (!phoneEvent || phoneEvent.token !== token) return;
        cleanupPhoneEvent();
        tone(392, 1.1, 'sine', .05, 0, 330);
        const whispers = [
          '“…check the cameras twice tonight…”',
          '“…one of them never blinks…”',
          '“…the ID never lies. Well. Almost never…”',
          '“…thank you for answering. Most people do not…”',
        ];
        toast(`☎️ A whisper: ${whispers[Math.floor(Math.random() * whispers.length)]}`, false, 4200);
        schedule(1.2, () => earn(10, 'Brave phone-answering bonus!'));
      }, 1.3);
    phoneEvent = { room, marker, interact, token };
    schedule(55, () => { if (phoneEvent && phoneEvent.token === token) cleanupPhoneEvent(); });
  }
}

/* ---------------- per-frame gameplay update ---------------- */
function updateGame(dt: number, t: number) {
  /* timers */
  for (let i = timers.length - 1; i >= 0; i--) {
    timers[i].t -= dt;
    if (timers[i].t <= 0) { const fn = timers[i].fn; timers.splice(i, 1); fn(); }
  }
  for (const g of guests) updateGuest(g, dt, t);
  /* markers pulse + bob */
  for (const m of markers) {
    const s = 1 + Math.sin(t * 4.2) * .13;
    m.ring.scale.set(s, s, 1);
    m.sprite.position.y = m.baseY + Math.sin(t * 3.1) * .09;
  }
  /* flickering lamp */
  if (fixLampFlicker) {
    fixLampMat.emissiveIntensity = Math.random() > .42 ? 1.7 : .12;
    if (Math.random() > .93) noiseBurst(.03, .015, 2400);
  }
  /* fixing progress */
  const job = activeJob;
  if (job && job.type === 'fixing' && job.fixing) {
    const near = Math.hypot(player.x + 1.85, player.z + 7.95) < 2.7;
    if (!near) {
      job.fixing = false;
      progressWrapEl.classList.add('hidden');
      toast('🔧 Too far away — the lamp is still flickering!', true);
    } else {
      job.fixT += dt;
      progressFillEl.style.width = `${Math.min(100, (job.fixT / 2.6) * 100)}%`;
      if (Math.random() > .8) sfx.sparkle();
      if (job.fixT >= 2.6) {
        job.fixing = false;
        progressWrapEl.classList.add('hidden');
        toast('💡 Fixed! The hallway glows again.');
        finishJob(job, 15, 'Lamp fixed!');
      }
    }
  }
  /* empty elevator opens/closes by itself */
  if (elevatorOpenT > 0) elevatorOpenT -= dt;
  for (const d of elevatorDoors) {
    const target = elevatorOpenT > 0 ? 1 : 0;
    d.openAmt += (target - d.openAmt) * Math.min(1, dt * 2.4);
    d.group.position.x = d.sx * (.55 + d.openAmt * .94);
  }
  /* painting eyes follow the player */
  if (paintingEyes && paintingEyes.visible)
    paintingEyes.position.z = THREE.MathUtils.clamp((player.z + 10) * .03, -.16, .16);
  /* TVs glow with a gentle broadcast flicker */
  for (const m of tvMats) m.emissiveIntensity = .72 + Math.sin(t * 13.7) * .05 + Math.random() * .04;
  /* footsteps */
  const speed = Math.hypot(player.vx, player.vz);
  const stepIdx = Math.floor(player.bob / Math.PI);
  if (speed > 1 && stepIdx !== lastStepIdx) { lastStepIdx = stepIdx; sfx.step(); }
  /* hide carried item while a panel is up */
  const panelUp = uiBlocked();
  carryTray.visible = carrying === 'tray' && !panelUp;
  carryTeddy.visible = carrying === 'teddy' && !panelUp;
  /* lose flicker */
  if (flickerT > 0) {
    flickerT -= dt;
    fadeEl.classList.remove('hidden');
    fadeEl.style.background = '#000';
    fadeEl.style.opacity = String(Math.random() > .45 ? .55 + Math.random() * .4 : .05);
    if (flickerT <= 0) { fadeEl.style.opacity = '0'; fadeEl.classList.add('hidden'); }
  }
  /* win: fast-forward the clock to 6 AM under a sunrise */
  if (winT >= 0 && !nightEnded) {
    winT += dt;
    const k = Math.min(1, winT / 2.8);
    gameMinutes = gameMinutes + (1800 - gameMinutes) * Math.min(1, dt * 1.6);
    if (k >= .98) gameMinutes = 1800;
    updateClock(); lastHudMinute = -1; updateHudClock();
    fadeEl.classList.remove('hidden');
    fadeEl.style.background = 'linear-gradient(180deg, rgba(255,170,90,.85), rgba(255,220,150,.55))';
    fadeEl.style.opacity = String(Math.sin(k * Math.PI) * .8);
    if (k >= 1) { winT = -1; showEnd(true); }
  }
}

/* probe hook (harness checks; harmless in production) */
(window as unknown as { __nd: unknown }).__nd = {
  state: () => ({
    playing, built, loadFailed,
    x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch,
    colliders: colliders.filter(c => c.enabled).length,
    collidersTotal: colliders.length,
    interactables: interactables.length,
    prompt: nearest ? nearest.label() : null,
    bellRings, gameMinutes, clock: fmtClock(gameMinutes),
    nightActive, nightEnded, money, tipsEarned, guestsServed, guestsTurnedAway, jobsDone,
    currentNight, monstersExpected, monstersCaught, bossCaught, monsterCheckedIn, carrying,
    save: JSON.parse(JSON.stringify(save)), bankAtNightStart,
    shopOpen: !$('shopScreen').classList.contains('hidden'),
    elevatorOpen: elevatorDoors[0]?.openAmt ?? 0,
    phoneRoom: phoneEvent?.room ?? null,
    objective: objectiveEl.textContent,
    roster: roster.map(r => r.name), monsterIdx, monsterIndices: [...monsterIndices], guestCounter,
    profiles: rosterProfiles.map(pr => ({ monster: pr.isMonster, boss: pr.boss, clues: pr.clues, odd: pr.odd, tell: pr.tell, camClue: pr.camClue, camFeed: pr.camFeed })),
    queue: [...eventQueue],
    guest: activeGuest ? {
      name: activeGuest.def.name, isMonster: activeGuest.isMonster,
      state: activeGuest.state, resolved: activeGuest.resolved, room: activeGuest.room,
      x: +activeGuest.group.position.x.toFixed(2), z: +activeGuest.group.position.z.toFixed(2),
      asked: [...activeGuest.asked], seenId: activeGuest.seenId, shadowOn: activeGuest.shadowOn,
      clues: activeGuest.profile.clues, odd: activeGuest.profile.odd, boss: activeGuest.profile.boss, heldTray: !!activeGuest.heldTray,
    } : null,
    guestsInWorld: guests.filter(g => g.group.visible).length,
    anyHeldTray: guests.some(g => g.heldTray),
    guestStates: guests.map(g => ({ name: g.def.name, state: g.state, room: g.room, heldTray: !!g.heldTray })),
    job: activeJob ? { type: activeJob.type, stage: activeJob.stage, room: activeJob.room, spotsLeft: activeJob.spotsLeft, objective: activeJob.objective, marker: activeJob.marker ? { x: activeJob.marker.group.position.x, z: activeJob.marker.group.position.z } : null } : null,
    dialogueOpen: !dialogueEl.classList.contains('hidden'),
    dlgName: dlgNameEl.textContent, dlgLine: dlgLineEl.textContent,
    idOpen: !idCardEl.classList.contains('hidden'),
    idName: $('idName').textContent, idExpires: $('idExpires').textContent,
    camOpen, camFeed: CAM_FEEDS[camFeedIdx].label,
    endOpen: !endEl.classList.contains('hidden'),
    endTitle: $('endTitle').textContent,
    occupied: [...occupiedRooms],
    drawCalls: renderer.info.render.calls,
    meshes: (() => { let n = 0; world.traverse(o => { if ((o as THREE.Mesh).isMesh) n++; }); return n; })(),
    triangles: renderer.info.render.triangles,
    doors: doors.map(d => ({ num: d.num, open: d.open, angle: +d.angle.toFixed(3) })),
  }),
  teleport: (x: number, z: number, yaw: number, pitch = -0.03) => {
    player.x = x; player.z = z; player.yaw = yaw; player.pitch = pitch;
    player.vx = 0; player.vz = 0;
  },
  interact: () => tryInteract(),
  collideAt: (x: number, z: number) => collide(x, z),
  setTime: (mins: number) => { gameMinutes = mins; updateClock(); lastHudMinute = -1; updateHudClock(); },
  startNight: (night?: number) => { playing = true; show(null); startNight(night ?? currentNight); },
  setMonster: (idx: number) => {
    monsterIndices = new Set([idx]); monsterIdx = idx; monstersExpected = 1;
    rosterProfiles = roster.map((def, i) => makeProfile(def, i === idx, false, currentNight));
  },
  openShop: () => openShop(),
  buyUpgrade: (id: UpgradeId) => buyUpgrade(id),
  forceEvent: (type: string) => weirdEvent(type),
  setMoney: (m: number) => { money = m; bankAtNightStart = m; save.money = m; saveGame(); updateMoney(); },
  setTimeMul: (m: number) => { timeMul = m; },
  guestArriveNow: () => {
    const g = activeGuest; if (!g) return;
    g.tasks = []; g.group.position.set(0, 0, 7.38); g.state = 'atDesk'; g.targetYaw = Math.PI; g.moving = false;
    if (!g.talk) g.talk = addInteract(0, 7.38, 3.6, () => '💬 Tap / E — talk to the guest', () => openDialogue(g), 2.4);
    refreshObjective();
  },
  openDialogue: () => { if (activeGuest) openDialogue(activeGuest); },
  ask: (q: string) => askQuestion(q),
  decide: (giveKey: boolean) => decideGuest(giveKey),
  openCameras: () => openCameras(),
  closeCameras: () => closeCameras(),
  setCam: (i: number) => setCamFeed(i),
  completeJob: () => { if (activeJob) finishJob(activeJob, 15, 'Job done (probe)'); },
  forceJob: (type: string) => { if (activeJob) { cleanupJob(activeJob); activeJob = null; } startJob(type); },
  skipWalk: () => { for (const g of guests) { g.tasks = []; } },
  showEnd: (win: boolean) => showEnd(win),
  debugBoxes: () => {
    const out: unknown[] = [];
    world.updateMatrixWorld(true);
    world.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.visible) return;
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
        const im = mesh as THREE.InstancedMesh, m4 = new THREE.Matrix4(),
          pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
        for (let i = 0; i < im.count; i++) {
          im.getMatrixAt(i, m4); m4.decompose(pos, q, sc);
          const wp = pos.clone().applyMatrix4(mesh.matrixWorld);
          if (Math.abs(wp.x) < 2.3 && wp.z < .5 && wp.z > -15.5 && wp.y > .15 && wp.y < 1.6 &&
              (sc.x > .5 || sc.z > .5) && sc.y > .35) {
            const m = mesh.material as THREE.MeshStandardMaterial;
            out.push({ inst: i, c: [+wp.x.toFixed(2), +wp.y.toFixed(2), +wp.z.toFixed(2)],
              size: [+sc.x.toFixed(2), +sc.y.toFixed(2), +sc.z.toFixed(2)],
              geo: mesh.geometry.type, mat: m.name || (m.color ? '#' + m.color.getHexString() : '?') });
          }
        }
        return;
      }
      const bb = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3(); bb.getSize(size);
      const c = new THREE.Vector3(); bb.getCenter(c);
      /* anything big standing in the hallway walkway */
      if (Math.abs(c.x) < 2.3 && c.z < .5 && c.z > -15.5 && c.y > .15 && c.y < 1.6 &&
          (size.x > .8 || size.z > .8) && size.y > .4) {
        const m = mesh.material as THREE.MeshStandardMaterial;
        out.push({ c: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)],
          size: [+size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2)],
          geo: mesh.geometry.type, mat: m.name || (m.color ? '#' + m.color.getHexString() : '?'),
          instanced: !!(mesh as THREE.InstancedMesh).isInstancedMesh,
          count: (mesh as THREE.InstancedMesh).count ?? 1 });
      }
    });
    return out;
  },
};
