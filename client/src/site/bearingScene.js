/**
 * BearingScene — a 6205-2RS deep-groove ball bearing modelled to its catalogue
 * dimensions (bore 25 mm, OD 52 mm, width 15 mm, 9 balls Ø7.938 mm), rendered with
 * physically based metal. Units are millimetres.
 *
 * Imperative and framework-free; the React wrapper owns visibility and disposal.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const PITCH_R = 19.25; // pitch radius (mm)
const BALL_R = 3.969;
const GROOVE_R = 4.1;
const BALLS = 9;

const v2 = (x, y) => new THREE.Vector2(x, y);

function outerProfile() {
  const pts = [v2(21.9, 7.5), v2(25.4, 7.5), v2(26, 6.9), v2(26, -6.9), v2(25.4, -7.5), v2(21.9, -7.5), v2(21.9, -3.0)];
  for (let i = 0; i <= 24; i++) {
    const y = -3.0 + (6.0 * i) / 24;
    pts.push(v2(PITCH_R + Math.sqrt(GROOVE_R * GROOVE_R - y * y), y));
  }
  pts.push(v2(21.9, 3.0), v2(21.9, 7.5));
  return pts;
}

function innerProfile() {
  const pts = [v2(12.5, -6.9), v2(13.1, -7.5), v2(16.6, -7.5), v2(16.6, -2.9)];
  for (let i = 0; i <= 24; i++) {
    const y = -2.9 + (5.8 * i) / 24;
    pts.push(v2(PITCH_R - Math.sqrt(GROOVE_R * GROOVE_R - y * y), y));
  }
  pts.push(v2(16.6, 2.9), v2(16.6, 7.5), v2(13.1, 7.5), v2(12.5, 6.9), v2(12.5, -6.9));
  return pts;
}

const sealProfile = () => [v2(16.9, 0.35), v2(21.7, 0.35), v2(21.7, -0.35), v2(16.9, -0.35), v2(16.9, 0.35)];
const cageProfile = () => [v2(18.5, 0.45), v2(20.0, 0.45), v2(20.0, -0.45), v2(18.5, -0.45), v2(18.5, 0.45)];

const THEMES = {
  dark: { env: 0.5, key: "#ffffff", keyI: 2.2, rim: "#38BDF8", rimI: 3.4, fill: "#F59E0B", fillI: 0.8, exposure: 0.95 },
  light: { env: 0.8, key: "#fff4e6", keyI: 2.2, rim: "#93c5fd", rimI: 1.2, fill: "#ffffff", fillI: 0.5, exposure: 1.0 },
};

export class BearingScene {
  constructor(container, { theme = "dark", callouts = [] } = {}) {
    this.container = container;
    this.callouts = callouts; // [{ el, part, at: [x,y,z] }]
    this.explode = 0;
    this.targetExplode = 0;
    this.pointer = { x: 0, y: 0 };
    this.smooth = { x: 0, y: 0 };
    this.running = false;
    this.disposed = false;
    this.reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "bearing-canvas";
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 1000);
    this.camera.position.set(0, 18, 150);
    this.camera.lookAt(0, 0, 0);

    this.key = new THREE.DirectionalLight("#fff", 2);
    this.key.position.set(60, 90, 80);
    this.rim = new THREE.DirectionalLight("#38BDF8", 3);
    this.rim.position.set(-90, -20, -60);
    this.fill = new THREE.DirectionalLight("#F59E0B", 1);
    this.fill.position.set(-60, 40, 90);
    scene.add(this.key, this.rim, this.fill);

    // ---- materials
    const steel = new THREE.MeshStandardMaterial({ color: "#9aa4b1", metalness: 1, roughness: 0.3 });
    const steelGround = new THREE.MeshStandardMaterial({ color: "#b4bcc7", metalness: 1, roughness: 0.18 });
    const ballMat = new THREE.MeshStandardMaterial({ color: "#d5dbe3", metalness: 1, roughness: 0.06 });
    const sealMat = new THREE.MeshStandardMaterial({ color: "#d97706", metalness: 0, roughness: 0.62 });
    const cageMat = new THREE.MeshStandardMaterial({ color: "#b8883c", metalness: 0.9, roughness: 0.35 });
    this.materials = [steel, steelGround, ballMat, sealMat, cageMat];

    // ---- parts (bearing axis = local Y)
    const bearing = new THREE.Group();
    this.bearing = bearing;
    this.outer = new THREE.Mesh(new THREE.LatheGeometry(outerProfile(), 128), steel);
    this.inner = new THREE.Mesh(new THREE.LatheGeometry(innerProfile(), 128), steelGround);
    this.sealF = new THREE.Mesh(new THREE.LatheGeometry(sealProfile(), 128), sealMat);
    this.sealB = new THREE.Mesh(new THREE.LatheGeometry(sealProfile(), 128), sealMat);
    this.sealF.position.y = 6.6;
    this.sealB.position.y = -6.6;
    [this.outer, this.inner, this.sealF, this.sealB].forEach((m) => (m.material.side = THREE.DoubleSide));

    this.ballRing = new THREE.Group();
    const ballGeo = new THREE.SphereGeometry(BALL_R, 48, 32);
    this.balls = [];
    for (let i = 0; i < BALLS; i++) {
      const a = (i / BALLS) * Math.PI * 2;
      const b = new THREE.Mesh(ballGeo, ballMat);
      b.position.set(Math.cos(a) * PITCH_R, 0, Math.sin(a) * PITCH_R);
      this.ballRing.add(b);
      this.balls.push(b);
    }
    this.cage = new THREE.Group();
    const cageRing = new THREE.LatheGeometry(cageProfile(), 128);
    const c1 = new THREE.Mesh(cageRing, cageMat);
    const c2 = new THREE.Mesh(cageRing, cageMat);
    c1.position.y = 2.7;
    c2.position.y = -2.7;
    this.cage.add(c1, c2);
    const rivetGeo = new THREE.CylinderGeometry(0.55, 0.55, 6.2, 12);
    for (let i = 0; i < BALLS; i++) {
      const a = ((i + 0.5) / BALLS) * Math.PI * 2;
      const r = new THREE.Mesh(rivetGeo, cageMat);
      r.position.set(Math.cos(a) * PITCH_R, 0, Math.sin(a) * PITCH_R);
      this.cage.add(r);
    }
    bearing.add(this.outer, this.inner, this.sealF, this.sealB, this.ballRing, this.cage);

    // Callout anchors live on the (non-spinning) bearing group; _render keeps them on their parts.
    this.anchors = {};
    ["outer", "bore", "seal", "ball", "cage"].forEach((k) => {
      const o = new THREE.Object3D();
      bearing.add(o);
      this.anchors[k] = o;
    });
    this.pivot = new THREE.Group();
    this.pivot.add(bearing);
    bearing.rotation.x = Math.PI / 3.1; // tilt the axis towards the viewer
    scene.add(this.pivot);

    this.setTheme(theme);
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(container);
    this._onPointer = (e) => {
      const r = container.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      this.pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    window.addEventListener("pointermove", this._onPointer, { passive: true });
    this.last = performance.now();
    this._loop = this._loop.bind(this);
  }

  _anchor(parent, at) {
    const o = new THREE.Object3D();
    o.position.set(...at);
    parent.add(o);
    return o;
  }

  setTheme(theme) {
    const t = THEMES[theme] || THEMES.dark;
    this.scene.environmentIntensity = t.env;
    this.key.color.set(t.key);
    this.key.intensity = t.keyI;
    this.rim.color.set(t.rim);
    this.rim.intensity = t.rimI;
    this.fill.color.set(t.fill);
    this.fill.intensity = t.fillI;
    this.renderer.toneMappingExposure = t.exposure;
    if (!this.running) this._render(0);
  }

  /** 0 = assembled, 1 = fully exploded along the axis. */
  setExplode(p) {
    this.targetExplode = Math.max(0, Math.min(1, p));
    if (!this.running) this._render(0);
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  _resize() {
    const r = this.container.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.camera.position.z = w < 520 ? 185 : 150;
    this.camera.updateProjectionMatrix();
    if (!this.running) this._render(0);
  }

  _loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this._render(dt);
  }

  _render(dt) {
    const e = this.explode + (this.targetExplode - this.explode) * Math.min(1, dt * 6 || 1);
    this.explode = e;
    const k = e * e * (3 - 2 * e); // smoothstep

    // exploded view along the bearing axis
    this.sealF.position.y = 6.6 + 20 * k;
    this.sealB.position.y = -6.6 - 20 * k;
    this.cage.position.y = 11 * k;
    this.ballRing.position.y = 2.5 * k;
    this.inner.position.y = -10 * k;
    this.outer.position.y = -1.5 * k;
    this.anchors.seal.position.set(0, this.sealF.position.y, -21.7);
    this.anchors.outer.position.set(26, this.outer.position.y, 0);
    this.anchors.bore.position.set(-12.5, this.inner.position.y, 0);
    this.anchors.ball.position.set(-PITCH_R, this.ballRing.position.y, 0);
    this.anchors.cage.position.set(0, this.cage.position.y + 3, PITCH_R);

    if (!this.reduced) {
      const w = 1.4; // inner race angular speed (rad/s)
      this.inner.rotation.y += w * dt;
      this.ballRing.rotation.y += w * 0.4 * dt;
      this.cage.rotation.y = this.ballRing.rotation.y;
      this.balls.forEach((b) => (b.rotation.x += w * 2.2 * dt));
      this.pivot.rotation.y += 0.12 * dt;
    }
    this.smooth.x += (this.pointer.x - this.smooth.x) * Math.min(1, dt * 3 || 1);
    this.smooth.y += (this.pointer.y - this.smooth.y) * Math.min(1, dt * 3 || 1);
    this.bearing.rotation.z = this.smooth.x * 0.25;
    this.bearing.rotation.x = Math.PI / 3.1 + this.smooth.y * 0.18 - k * 0.25;

    this.renderer.render(this.scene, this.camera);
    this._placeCallouts(k);
  }

  _placeCallouts(k) {
    const v = new THREE.Vector3();
    const placed = { left: [], right: [] };
    this.callouts.forEach((c) => {
      const a = this.anchors[c.part];
      if (!c.el || !a) return;
      a.getWorldPosition(v);
      v.project(this.camera);
      const x = ((v.x + 1) / 2) * this.width;
      const y = ((1 - v.y) / 2) * this.height;
      const vis = Math.max(0, Math.min(1, (k - (c.minExplode || 0)) / 0.2));
      placed[c.side === "left" ? "left" : "right"].push({ c, x, y, vis });
    });
    // keep labels on the same side at least GAP px apart vertically
    const GAP = 30;
    Object.values(placed).forEach((list) => {
      list.sort((p, q) => p.y - q.y);
      for (let i = 1; i < list.length; i++) {
        if (list[i].y - list[i - 1].y < GAP) list[i].y = list[i - 1].y + GAP;
      }
      list.forEach(({ c, x, y, vis }) => {
        // flip a label to the other side of its leader when it would run off the stage
        const w = c.el.offsetWidth || 0;
        const wantLeft = c.side === "left";
        const left = wantLeft ? x - w > 4 : x + w > this.width - 4;
        c.el.classList.toggle("is-left", left);
        c.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        c.el.style.opacity = String(vis);
      });
    });
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this._ro?.disconnect();
    window.removeEventListener("pointermove", this._onPointer);
    this.scene.traverse((o) => o.geometry?.dispose());
    this.materials.forEach((m) => m.dispose());
    this.envTex?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
