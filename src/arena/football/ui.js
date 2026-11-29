// The football HUD: the power bar (low, driven and lofted zones), name tags, the replay tag, the
// dots of the aiming line, the ring and arrow under the kid you run, and the touch button labels.
import * as THREE from 'three';
import * as K from '../riding/kit.js';
import { LOW_END, HIGH_START } from './kicks.js';

const CSS = `${K.BASE_CSS}
.fb-power { position: absolute; bottom: calc(max(16px, env(safe-area-inset-bottom)) + 46px); left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; background: rgba(255,250,244,.94); border-radius: 999px; padding: 5px 12px 5px 14px; box-shadow: 0 6px 18px rgba(60,30,40,.15); font-weight: 700; font-size: .8rem; opacity: 0; transition: opacity .12s; }
body.touch .fb-power { bottom: calc(max(12px, env(safe-area-inset-bottom)) + 6px); }
.fb-power.on { opacity: 1; }
.fb-power .fb-zone { min-width: 5.4em; text-align: right; }
.fb-power i { position: relative; display: block; width: clamp(130px, 22vw, 210px); height: 12px; border-radius: 99px; background: linear-gradient(90deg, #7fd3a7 0 ${LOW_END * 100}%, #ffd166 ${LOW_END * 100}% ${HIGH_START * 100}%, #ef5b6f ${HIGH_START * 100}%); overflow: hidden; }
.fb-power i b { position: absolute; top: 0; bottom: 0; right: 0; width: 100%; background: #f0e2d8; }
.fb-power i u { position: absolute; top: 0; bottom: 0; width: 2px; background: rgba(255,255,255,.9); }
.fb-bar { position: relative; display: block; }
.fb-power .fb-keys { display: flex; position: absolute; left: 0; right: 0; bottom: 100%; margin-bottom: 4px; font-size: .6rem; color: #fffaf4; text-shadow: 0 1px 2px rgba(0,0,0,.5); }
.fb-power .fb-keys span { text-align: center; }
.fb-tag { position: absolute; transform: translate(-50%, -100%); color: #fff; border-radius: 999px; padding: 1px 8px; font-weight: 700; font-size: .72rem; box-shadow: 0 3px 8px rgba(60,30,40,.2); white-space: nowrap; display: none; }
body.touch .fb-tag { font-size: .62rem; padding: 0 6px; }
.fb-score small { font-weight: 600; color: #7a6470; margin-left: 6px; }
.fb-replay { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 56px); left: max(14px, env(safe-area-inset-left)); background: rgba(40,24,40,.72); color: #fff; border-radius: 999px; padding: 4px 12px 4px 10px; font-weight: 700; font-size: .85rem; letter-spacing: .08em; display: none; align-items: center; gap: 7px; }
.fb-replay.on { display: flex; }
.fb-replay i { width: 10px; height: 10px; border-radius: 50%; background: #ef5b6f; animation: fb-blink 1s steps(2) infinite; }
.fb-replay small { font-weight: 500; letter-spacing: 0; opacity: .8; margin-left: 4px; }
@keyframes fb-blink { 50% { opacity: .2; } }
body.touch .fb-replay small { display: none; }
#arena .a-btn[data-b="sprint"] { width: 58px; height: 58px; font-size: .72rem; background: #fff1dc; }
#arena .a-btn[data-b="jump"] { width: 70px; height: 70px; background: #6fc7c0; color: #fff; }
#arena .a-btn[data-b="action"] { width: 92px; height: 92px; }
@media (max-height: 430px) { .fb-replay { top: calc(max(8px, env(safe-area-inset-top)) + 48px); } }
`;

export function makeHud(players, colors) {
  const ui = K.overlay(
    CSS,
    `<div class="rr-pop"></div><div class="rr-chip"></div><div class="fb-replay"><i></i>REPLAY<small>tap to skip</small></div>
     <div class="fb-power"><span class="fb-zone">Low</span><span class="fb-bar"><i><b></b><u style="left:${LOW_END * 100}%"></u><u style="left:${HIGH_START * 100}%"></u></i>
     <span class="fb-keys"><span style="width:${LOW_END * 100}%">low</span><span style="width:${(HIGH_START - LOW_END) * 100}%">drive</span><span style="width:${(1 - HIGH_START) * 100}%">high</span></span></span></div>
     ${players.map(() => '<div class="fb-tag"></div>').join('')}`,
  );
  const tags = [...ui.el.querySelectorAll('.fb-tag')];
  players.forEach((p, i) => {
    p.tag = tags[i];
    p.tag.textContent = p.name;
    p.tag.style.background = colors[p.team];
  });
  const pop = K.popper(ui.$('.rr-pop'));
  const bar = ui.$('.fb-power');
  const fill = ui.$('.fb-power i b');
  const zone = ui.$('.fb-zone');
  let shown = '';
  return {
    ui,
    pop,
    power(k, label) {
      bar.classList.add('on');
      fill.style.width = `${(1 - Math.max(0.02, Math.min(1, k))) * 100}%`;
      if (label !== shown) zone.textContent = shown = label;
    },
    hidePower() {
      bar.classList.remove('on');
    },
    replay(on) {
      ui.$('.fb-replay').classList.toggle('on', !!on);
    },
  };
}

// Touch button labels and which ones show, set only when they change
export function makeButtons() {
  let last = '';
  return (spec) => {
    const key = JSON.stringify(spec);
    if (key === last) return;
    last = key;
    for (const [id, label] of Object.entries(spec)) {
      const b = document.querySelector(`#arena .a-btn[data-b="${id}"]`);
      if (!b) continue;
      b.classList.toggle('off', !label);
      if (label) b.textContent = label;
    }
  };
}

// Dots along the predicted flight of the kick being charged
export class AimDots {
  constructor(scene, n = 30) {
    const geo = new THREE.SphereGeometry(0.095, 8, 6);
    this.mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, n);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.n = n;
    this.m = new THREE.Matrix4();
    this.shadow = new THREE.InstancedMesh(new THREE.CircleGeometry(0.06, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a1a20', transparent: true, opacity: 0.22, depthWrite: false }), n);
    this.shadow.count = 0;
    this.shadow.frustumCulled = false;
    scene.add(this.mesh, this.shadow);
  }

  show(points, color) {
    const n = Math.min(this.n, points.length);
    this.mat.color.set(color);
    for (let i = 0; i < n; i++) {
      const q = points[i];
      const s = 1 - (i / this.n) * 0.5;
      this.m.makeScale(s, s, s).setPosition(q.x, q.y, q.z);
      this.mesh.setMatrixAt(i, this.m);
      this.m.makeScale(s, 1, s).setPosition(q.x, 0.03, q.z);
      this.shadow.setMatrixAt(i, this.m);
    }
    this.mesh.count = this.shadow.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.shadow.instanceMatrix.needsUpdate = true;
  }

  hide() {
    this.mesh.count = this.shadow.count = 0;
  }
}

// The ring under every player in its team's colour
export function makeRing(scene, color) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 1;
  scene.add(ring);
  return ring;
}

// The kid you run: a bright ring with a notch that points where they face, and an arrow above
export function makeControlMarker(scene, color) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 2;
  const notch = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 3).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false }));
  notch.scale.y = 0.15;
  notch.position.set(0, 0, 0.78);
  notch.renderOrder = 2;
  const facing = new THREE.Group();
  facing.add(notch);
  g.add(ring, facing);
  g.position.y = 0.03;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 4), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 }));
  arrow.rotation.x = Math.PI;
  scene.add(g, arrow);
  return {
    set(color2) {
      arrow.material.color.set(color2);
      arrow.material.emissive.set(color2);
      ring.material.color.set('#ffffff');
    },
    place(x, y, z, yaw, t, show = true) {
      g.visible = arrow.visible = show;
      g.position.set(x, 0.03, z);
      facing.rotation.y = yaw;
      arrow.position.set(x, y + 1.95 + Math.sin(t * 5) * 0.06, z);
      arrow.rotation.y = t * 2;
    },
  };
}
