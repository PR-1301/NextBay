/**
 * CityEngine — imperative three.js scene for the Junction / NextBay city view.
 *
 * Geography: ward plates and boundaries are schematic areas generated around the
 * company's own location. Unit beacons sit at the coordinates stored in the app's data.
 * Streets, buildings, parks, traffic and the elevated corridor are generated
 * procedurally (seeded) inside those wards — they are illustrative massing,
 * not surveyed buildings.
 *
 * Kept outside React so the scene is built once and survives re-renders/route changes.
 */
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { WARDS, WORLD_BOUNDS, wardAt } from "../lib/geo";
import { detectQuality, forcedQuality } from "../lib/webgl";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** planar (x east, y north) → world Vector3 (x, h, -y) */
const toWorld = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

const THEMES = {
  light: {
    background: "#E9ECF2",
    fogNear: 760,
    fogFar: 2300,
    ground: "#DEDAD1",
    plot: "#ECE8E1",
    park: "#BFE0C3",
    roadLocal: "#CDD2DA",
    roadArterial: "#BCC3CE",
    deck: "#F4F5F8",
    rail: "#2864C5",
    pillar: "#DADDE4",
    hemiSky: "#FFFFFF",
    hemiGround: "#B9B2A6",
    hemiIntensity: 1.55,
    sun: "#FFF1DE",
    sunIntensity: 2.3,
    plateOpacity: 0.14,
    plateOpacityZones: 0.34,
    boundaryOpacity: 0.9,
    night: 0,
    hoverBuilding: "#F28C28",
    tree: ["#51BD83", "#3FA56E", "#6CC994"],
    cars: ["#FFFFFF", "#F28C28", "#2864C5", "#9AA4B5", "#E5E7EB", "#23B8A4"],
    buildings: {
      res: ["#EFE5D6", "#E8D9C3", "#F3ECE0", "#DECDB5", "#EADFCF", "#DCC6A9", "#F2E8DB", "#E8CDB9"],
      ind: ["#D7DDE5", "#CBD5E0", "#E3E7EC", "#A9BEDB", "#C4CEDA"],
      com: ["#C2D5E8", "#D8E4EF", "#B5CAE0"],
    },
  },
  dark: {
    background: "#0A1326",
    fogNear: 700,
    fogFar: 2100,
    ground: "#0D1730",
    plot: "#111D38",
    park: "#123331",
    roadLocal: "#1A2847",
    roadArterial: "#22355C",
    deck: "#24365A",
    rail: "#55B9EF",
    pillar: "#1E2D4C",
    hemiSky: "#7D97D6",
    hemiGround: "#16213D",
    hemiIntensity: 1.5,
    sun: "#A9C2FF",
    sunIntensity: 1.05,
    plateOpacity: 0.16,
    plateOpacityZones: 0.36,
    boundaryOpacity: 1,
    night: 1,
    hoverBuilding: "#55B9EF",
    tree: ["#1F5E4A", "#1A5142", "#24705A"],
    cars: ["#FFE7B3", "#FFD08A", "#F28C28", "#FFFFFF", "#55B9EF"],
    buildings: {
      res: ["#34466F", "#3A4D78", "#2F4068", "#3F5380", "#364A73"],
      ind: ["#2E3A55", "#343F5C", "#2A3550", "#3A4664"],
      com: ["#3A5288", "#425A92", "#35507F"],
    },
  },
};

const STATUS_ARC_COLORS = {
  Sent: "#55B9EF",
  Seen: "#A69AE8",
  Yes: "#51BD83",
  Partial: "#F28C28",
  No: "#8A96AD",
  default: "#55B9EF",
};

// Kinds for the facade shader
const KIND_RES = 0;
const KIND_IND = 1;
const KIND_COM = 2;

// ---------------------------------------------------------------------------
// engine
// ---------------------------------------------------------------------------
export class CityEngine {
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this.themeName = opts.theme === "dark" ? "dark" : "light";
    this.theme = THEMES[this.themeName];
    this.quality = opts.quality || detectQuality();
    this.qualityForced = Boolean(forcedQuality()); // ?city=high|low pins the tier (useful for QA)
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.mode = opts.mode || "interactive";
    this.layer = "zones";
    this.labelsText = { ward: "Ward", zone: "Zone", ...(opts.labels || {}) };

    this.units = [];
    this.unitMeshes = new Map();
    this.wardMeshes = new Map();
    this.hover = null;
    this.selected = null;
    this.hoverWardId = null;
    this.hoverBuildingId = -1;
    this.pointer = new THREE.Vector2();
    this.pointerPx = { x: 0, y: 0 };
    this.pointerDirty = false;
    this.pointerInside = false;
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.uNight = { value: this.theme.night };
    this.uTime = { value: 0 };
    this.tween = null;
    this.frameTimes = [];
    this.disposed = false;
    this.lastFrame = 0;
    this.arcs = [];

    this._initRenderer();
    this._initScene();
    this._buildGround();
    this._buildWards();
    this._buildCity();
    this._buildViaduct();
    this._buildTraffic();
    this._initLabels();
    this._bindEvents();
    this.applyTheme(this.themeName, true);
    this.setQuality(this.quality, true);

    this._resize();
    this._introPending = true;
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  // -------------------------------------------------------------------------
  _initRenderer() {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = "city-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;

    renderer.domElement.addEventListener("webglcontextlost", this._onContextLost = (e) => {
      e.preventDefault();
      this.opts.onError?.(new Error("WebGL context lost"));
    });
  }

  _initScene() {
    const scene = new THREE.Scene();
    this.scene = scene;
    const b = WORLD_BOUNDS;
    this.center = new THREE.Vector3((b.minX + b.maxX) / 2, 0, -(b.minY + b.maxY) / 2);
    this.extent = Math.max(b.maxX - b.minX, b.maxY - b.minY);

    const camera = new THREE.PerspectiveCamera(34, 1, 1, 5000);
    camera.position.set(this.center.x - 300, 380, this.center.z + 420);
    this.camera = camera;

    const controls = new MapControls(camera, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false; // page wheel scrolls; Ctrl/⌘ + wheel zooms (see _onWheel)
    controls.minDistance = 45;
    controls.maxDistance = 1300;
    controls.maxPolarAngle = 1.3;
    controls.minPolarAngle = 0.0;
    controls.screenSpacePanning = false;
    controls.rotateSpeed = 0.6;
    controls.panSpeed = 1.0;
    controls.autoRotateSpeed = 0.18;
    // Touch: one finger scrolls the page; two fingers move the map.
    controls.touches.ONE = null;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    controls.target.copy(this.center);
    this.renderer.domElement.style.touchAction = "pan-y";
    controls.addEventListener("start", () => {
      this.tween = null;
      this.userInteracted = true;
    });
    this.controls = controls;

    this.hemi = new THREE.HemisphereLight("#fff", "#999", 1.4);
    scene.add(this.hemi);

    const sun = new THREE.DirectionalLight("#fff", 2.2);
    sun.position.set(this.center.x - 260, 420, this.center.z - 180);
    sun.target.position.copy(this.center);
    const s = this.extent * 0.62;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 50, far: 1400 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.4;
    scene.add(sun, sun.target);
    this.sun = sun;
  }

  // -------------------------------------------------------------------------
  _buildGround() {
    const geo = new THREE.PlaneGeometry(6000, 6000);
    geo.rotateX(-Math.PI / 2);
    this.groundMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    const ground = new THREE.Mesh(geo, this.groundMat);
    ground.position.copy(this.center);
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  _ribbon(points, width, y) {
    // closed ring → flat ribbon (triangle strip) of given width
    const n = points.length;
    const pos = [];
    const idx = [];
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      let d1x = p1[0] - p0[0];
      let d1y = p1[1] - p0[1];
      let d2x = p2[0] - p1[0];
      let d2y = p2[1] - p1[1];
      const l1 = Math.hypot(d1x, d1y) || 1;
      const l2 = Math.hypot(d2x, d2y) || 1;
      d1x /= l1; d1y /= l1; d2x /= l2; d2y /= l2;
      let nx = -(d1y + d2y);
      let ny = d1x + d2x;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      const miter = Math.min(2.5, 1 / Math.max(0.3, nx * -d2y + ny * d2x));
      const w = (width / 2) * miter;
      pos.push(p1[0] + nx * w, y, -(p1[1] + ny * w));
      pos.push(p1[0] - nx * w, y, -(p1[1] - ny * w));
    }
    for (let i = 0; i < n; i++) {
      const a = i * 2;
      const b = ((i + 1) % n) * 2;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  _buildWards() {
    this.wardGroup = new THREE.Group();
    this.scene.add(this.wardGroup);
    WARDS.forEach((w) => {
      const shape = new THREE.Shape(w.projected.map(([x, y]) => new THREE.Vector2(x, y)));
      const plateGeo = new THREE.ShapeGeometry(shape);
      plateGeo.rotateX(-Math.PI / 2);
      const plateMat = new THREE.MeshBasicMaterial({
        color: w.color,
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.08;
      plate.renderOrder = 1;

      const lineGeo = this._ribbon(w.projected, 1.1, 0.35);
      const lineMat = new THREE.MeshBasicMaterial({
        color: w.zoneColor,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const line = new THREE.Mesh(lineGeo, lineMat);
      line.renderOrder = 3;

      this.wardGroup.add(plate, line);
      this.wardMeshes.set(w.id, { ward: w, plate, line, base: new THREE.Color(w.color) });
    });
  }

  // -------------------------------------------------------------------------
  _buildCity() {
    const rnd = mulberry32(20261212);
    const b = WORLD_BOUNDS;
    const theta = 0.21; // grid rotation (rad) — keeps the street grid from looking axis-aligned
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const R = Math.hypot(b.maxX - b.minX, b.maxY - b.minY) / 2 + 20;
    // uv (grid space) → planar xy
    const uvToXY = (u, v) => [cx + u * cos - v * sin, cy + u * sin + v * cos];

    const makeLines = () => {
      const lines = [];
      let p = -R;
      let k = 0;
      while (p < R) {
        const arterial = k % 5 === 2;
        lines.push({ p, w: arterial ? 3.2 : 1.5, arterial });
        p += 20 + rnd() * 16;
        k++;
      }
      return lines;
    };
    const uLines = makeLines();
    const vLines = makeLines();
    this.grid = { uLines, vLines, uvToXY, theta };

    // network unit wards → industrial character
    const industrialWards = new Set(["w29", "w30", "w33", "w34", "w35", "w36", "w37", "w38"]);

    // Active cells (inside a real ward)
    const cells = [];
    const active = new Map();
    for (let i = 0; i < uLines.length - 1; i++) {
      for (let j = 0; j < vLines.length - 1; j++) {
        const u0 = uLines[i].p + uLines[i].w / 2;
        const u1 = uLines[i + 1].p - uLines[i + 1].w / 2;
        const v0 = vLines[j].p + vLines[j].w / 2;
        const v1 = vLines[j + 1].p - vLines[j + 1].w / 2;
        const [x, y] = uvToXY((u0 + u1) / 2, (v0 + v1) / 2);
        const ward = wardAt(x, y);
        if (!ward) continue;
        const cell = { i, j, u0, u1, v0, v1, ward };
        cells.push(cell);
        active.set(`${i},${j}`, cell);
      }
    }
    this.cellCount = cells.length;

    // ---- roads (merged quads)
    const roadPos = [];
    const roadCol = [];
    const arterialSegs = [];
    const pushQuad = (u0, v0, u1, v1, arterial) => {
      const corners = [uvToXY(u0, v0), uvToXY(u1, v0), uvToXY(u1, v1), uvToXY(u0, v1)];
      const y = arterial ? 0.06 : 0.05;
      const [a, bq, c, d] = corners.map(([x, yy]) => [x, y, -yy]);
      roadPos.push(...a, ...bq, ...c, ...a, ...c, ...d);
      const col = arterial ? 1 : 0;
      for (let q = 0; q < 6; q++) roadCol.push(col);
    };
    uLines.forEach((L, i) => {
      for (let j = 0; j < vLines.length - 1; j++) {
        if (!active.has(`${i - 1},${j}`) && !active.has(`${i},${j}`)) continue;
        const v0 = vLines[j].p - vLines[j].w / 2;
        const v1 = vLines[j + 1].p + vLines[j + 1].w / 2;
        pushQuad(L.p - L.w / 2, v0, L.p + L.w / 2, v1, L.arterial);
        if (L.arterial) arterialSegs.push({ axis: "u", p: L.p, a: v0, b: v1 });
      }
    });
    vLines.forEach((L, j) => {
      for (let i = 0; i < uLines.length - 1; i++) {
        if (!active.has(`${i},${j - 1}`) && !active.has(`${i},${j}`)) continue;
        const u0 = uLines[i].p - uLines[i].w / 2;
        const u1 = uLines[i + 1].p + uLines[i + 1].w / 2;
        pushQuad(u0, L.p - L.w / 2, u1, L.p + L.w / 2, L.arterial);
        if (L.arterial) arterialSegs.push({ axis: "v", p: L.p, a: u0, b: u1 });
      }
    });
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(roadPos, 3));
    roadGeo.setAttribute("aArterial", new THREE.Float32BufferAttribute(roadCol, 1));
    roadGeo.computeVertexNormals();
    this.roadMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    this.roadUniforms = { uLocal: { value: new THREE.Color() }, uArterial: { value: new THREE.Color() } };
    this.roadMat.onBeforeCompile = (shader) => {
      shader.uniforms.uLocal = this.roadUniforms.uLocal;
      shader.uniforms.uArterial = this.roadUniforms.uArterial;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aArterial;\nvarying float vArt;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvArt = aArterial;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uLocal;\nuniform vec3 uArterial;\nvarying float vArt;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = mix(uLocal, uArterial, vArt);");
    };
    const roads = new THREE.Mesh(roadGeo, this.roadMat);
    roads.receiveShadow = true;
    roads.renderOrder = 2;
    this.scene.add(roads);
    this.arterialSegs = arterialSegs;

    // ---- plots, parks, buildings
    const plotPos = [];
    const parkPos = [];
    const buildings = []; // {x,y,w,d,h,kind,color,rot,wardId}
    const trees = [];
    const quadInto = (arr, u0, v0, u1, v1, y) => {
      const [a, bq, c, d] = [uvToXY(u0, v0), uvToXY(u1, v0), uvToXY(u1, v1), uvToXY(u0, v1)].map(
        ([x, yy]) => [x, y, -yy]
      );
      arr.push(...a, ...bq, ...c, ...a, ...c, ...d);
    };

    // reserve corridor for the viaduct so no tall buildings pierce it
    this.viaductPath = this._viaductCurvePoints();
    const nearViaduct = (x, y) => {
      for (let k = 0; k < this.viaductPath.length; k += 3) {
        const p = this.viaductPath[k];
        if (Math.abs(p[0] - x) < 9 && Math.abs(p[1] - y) < 9) return true;
      }
      return false;
    };

    cells.forEach((cell) => {
      const inset = 0.7;
      const u0 = cell.u0 + inset;
      const u1 = cell.u1 - inset;
      const v0 = cell.v0 + inset;
      const v1 = cell.v1 - inset;
      const w = u1 - u0;
      const d = v1 - v0;
      const r = rnd();
      const indWard = industrialWards.has(cell.ward.id);
      let type = "res";
      if (r < 0.075) type = "park";
      else if (r < (indWard ? 0.72 : 0.16)) type = "ind";
      else if (r > 0.965) type = "com";

      if (type === "park") {
        quadInto(parkPos, u0, v0, u1, v1, 0.07);
        const count = Math.floor((w * d) / 14);
        for (let t = 0; t < count; t++) {
          const [x, y] = uvToXY(u0 + rnd() * w, v0 + rnd() * d);
          trees.push({ x, y, s: 0.9 + rnd() * 1.1 });
        }
        return;
      }
      quadInto(plotPos, u0, v0, u1, v1, 0.03);

      const lot = type === "ind" ? 13 + rnd() * 5 : type === "com" ? 14 : 5.5 + rnd() * 2;
      const nu = Math.max(1, Math.round(w / lot));
      const nv = Math.max(1, Math.round(d / lot));
      const lw = w / nu;
      const ld = d / nv;
      for (let a = 0; a < nu; a++) {
        for (let c = 0; c < nv; c++) {
          if (type === "res" && rnd() < 0.08) {
            // courtyard / open lot with a tree
            const [x, y] = uvToXY(u0 + (a + 0.5) * lw, v0 + (c + 0.5) * ld);
            trees.push({ x, y, s: 0.8 + rnd() * 0.6 });
            continue;
          }
          const fw = lw * (type === "ind" ? 0.78 + rnd() * 0.14 : 0.62 + rnd() * 0.24);
          const fd = ld * (type === "ind" ? 0.74 + rnd() * 0.16 : 0.62 + rnd() * 0.24);
          const ju = (lw - fw) * (rnd() - 0.5) * 0.6;
          const jv = (ld - fd) * (rnd() - 0.5) * 0.6;
          const [x, y] = uvToXY(u0 + (a + 0.5) * lw + ju, v0 + (c + 0.5) * ld + jv);
          let h;
          if (type === "ind") h = 1.1 + rnd() * 1.1;
          else if (type === "com") h = 9 + rnd() * 9;
          else h = rnd() < 0.07 ? 6 + rnd() * 4 : 1.6 + Math.pow(rnd(), 1.6) * 3.6;
          if (nearViaduct(x, y)) h = Math.min(h, 3.2);
          buildings.push({
            x, y, w: fw, d: fd, h,
            kind: type === "ind" ? KIND_IND : type === "com" ? KIND_COM : KIND_RES,
            pal: Math.floor(rnd() * 8),
            wardId: cell.ward.id,
          });
        }
      }
    });

    const mkFlat = (arr) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
      g.computeVertexNormals();
      return g;
    };
    this.plotMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    this.parkMat = new THREE.MeshStandardMaterial({ roughness: 1 });
    const plots = new THREE.Mesh(mkFlat(plotPos), this.plotMat);
    const parks = new THREE.Mesh(mkFlat(parkPos), this.parkMat);
    plots.receiveShadow = parks.receiveShadow = true;
    this.scene.add(plots, parks);

    // ---- instanced buildings
    this.buildingData = buildings;
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0);
    const kindAttr = new Float32Array(buildings.length);
    this.buildingMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02 });
    this._patchFacadeShader(this.buildingMat);
    const mesh = new THREE.InstancedMesh(boxGeo, this.buildingMat, buildings.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), theta);
    buildings.forEach((bd, i) => {
      m.compose(new THREE.Vector3(bd.x, 0, -bd.y), q, new THREE.Vector3(bd.w, bd.h, bd.d));
      mesh.setMatrixAt(i, m);
      kindAttr[i] = bd.kind;
    });
    boxGeo.setAttribute("aKind", new THREE.InstancedBufferAttribute(kindAttr, 1));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.buildings = mesh;
    this.scene.add(mesh);

    // ---- trees
    this.treeData = trees;
    const treeGeo = new THREE.IcosahedronGeometry(1, 0);
    treeGeo.translate(0, 1.2, 0);
    this.treeMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    const treeMesh = new THREE.InstancedMesh(treeGeo, this.treeMat, trees.length);
    trees.forEach((t, i) => {
      const s = t.s;
      m.compose(new THREE.Vector3(t.x, 0, -t.y), new THREE.Quaternion(), new THREE.Vector3(s, s * 1.15, s));
      treeMesh.setMatrixAt(i, m);
    });
    treeMesh.castShadow = true;
    this.trees = treeMesh;
    this.scene.add(treeMesh);
  }

  _patchFacadeShader(material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uNight = this.uNight;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute float aKind;
          varying vec3 vLocal;
          varying vec3 vScale;
          varying vec3 vONormal;
          varying float vKind;
          varying vec2 vOrigin;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vLocal = position;
          vONormal = normal;
          vKind = aKind;
          #ifdef USE_INSTANCING
            vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vOrigin = instanceMatrix[3].xz;
          #else
            vScale = vec3(1.0);
            vOrigin = vec2(0.0);
          #endif`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform float uNight;
          varying vec3 vLocal;
          varying vec3 vScale;
          varying vec3 vONormal;
          varying float vKind;
          varying vec2 vOrigin;
          float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 winGlow = vec3(0.0);
          {
            float roof = step(0.5, vONormal.y);
            float side = 1.0 - roof - step(0.5, -vONormal.y);
            float h = abs(vONormal.x) > 0.5 ? (vLocal.z + 0.5) * vScale.z : (vLocal.x + 0.5) * vScale.x;
            float y = vLocal.y * vScale.y;
            // ground-contact occlusion
            diffuseColor.rgb *= mix(1.0, mix(0.7, 1.0, smoothstep(0.0, 1.3, y)), side);
            if (vKind < 0.5) {
              // residential: punched windows, one storey ≈ 0.34 units
              float sx = 0.46; float sy = 0.34;
              vec2 cell = vec2(h / sx, y / sy);
              vec2 f = fract(cell);
              float aa = clamp(1.0 - fwidth(cell.x) * 2.2, 0.0, 1.0);
              float facade = side * step(0.32, y) * step(y, vScale.y - 0.12);
              float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.28, f.y) * step(f.y, 0.8) * facade;
              // far away the window grid is replaced by its average so it never aliases into noise
              float cover = mix(0.31 * facade, win, aa);
              vec3 glass = mix(vec3(0.36, 0.45, 0.58), vec3(0.16, 0.22, 0.36), uNight);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, cover * 0.6);
              float lit = step(0.62, hash13(vec3(floor(cell), vOrigin.x * 3.7 + vOrigin.y)));
              float glow = mix(0.38 * 0.31 * facade, win * lit, aa);
              winGlow = glow * uNight * vec3(1.0, 0.72, 0.38) * 0.85;
              diffuseColor.rgb *= mix(1.0, 1.07, roof);
            } else if (vKind < 1.5) {
              // industrial shed: clerestory band + corrugated roof
              float band = step(vScale.y - 0.42, y) * step(y, vScale.y - 0.18) * side;
              vec3 glass = mix(vec3(0.42, 0.52, 0.64), vec3(0.12, 0.17, 0.28), uNight);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, band * 0.55);
              winGlow = band * uNight * vec3(0.55, 0.75, 1.0) * 0.35;
              float corr = 0.5 + 0.5 * sin(((vONormal.y > 0.5) ? (vLocal.x + 0.5) * vScale.x : 0.0) * 9.0);
              float aa = clamp(1.0 - fwidth((vLocal.x + 0.5) * vScale.x * 9.0) * 0.6, 0.0, 1.0);
              diffuseColor.rgb *= mix(1.0, mix(0.94, 1.04, corr), roof * aa);
            } else {
              // commercial tower: glass curtain wall with mullions
              float sx = 0.6; float sy = 0.4;
              vec2 cell = vec2(h / sx, y / sy);
              vec2 f = fract(cell);
              float aa = clamp(1.0 - fwidth(cell.x) * 2.0, 0.0, 1.0);
              float mull = (1.0 - step(0.08, f.x) * step(f.y, 0.9)) * aa;
              vec3 glass = mix(vec3(0.45, 0.62, 0.82), vec3(0.16, 0.26, 0.44), uNight);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, side * (0.75 - 0.35 * mull));
              float lit = step(0.55, hash13(vec3(floor(cell), vOrigin.x + vOrigin.y * 2.1)));
              float glow = mix(0.45 * 0.8, lit * (1.0 - mull), aa);
              winGlow = side * glow * uNight * vec3(0.75, 0.88, 1.0) * 0.6;
            }
          }`
        )
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance += winGlow;"
        );
    };
    material.customProgramCacheKey = () => "junction-facade-v1";
  }

  // -------------------------------------------------------------------------
  _viaductCurvePoints() {
    const b = WORLD_BOUNDS;
    const W = b.maxX - b.minX;
    const H = b.maxY - b.minY;
    const at = (fx, fy) => new THREE.Vector2(b.minX + fx * W, b.minY + fy * H);
    // An illustrative elevated corridor sweeping through the cluster (not a surveyed alignment).
    const curve = new THREE.SplineCurve([
      at(0.04, 0.78),
      at(0.24, 0.66),
      at(0.42, 0.6),
      at(0.55, 0.52),
      at(0.66, 0.36),
      at(0.82, 0.24),
      at(0.98, 0.18),
    ]);
    this.viaductCurve = curve;
    return curve.getSpacedPoints(260).map((p) => [p.x, p.y]);
  }

  _buildViaduct() {
    const pts = this.viaductPath;
    const height = 6.5;
    const half = 3.0;
    const thick = 0.8;
    const pos = [];
    const railL = [];
    const railR = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[Math.min(pts.length - 1, i + 1)];
      const o = pts[Math.max(0, i - 1)];
      let dx = q[0] - o[0];
      let dy = q[1] - o[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      const nx = -dy;
      const ny = dx;
      const L = [p[0] + nx * half, p[1] + ny * half];
      const R = [p[0] - nx * half, p[1] - ny * half];
      pos.push([L, R]);
      railL.push([p[0] + nx * (half - 0.1), p[1] + ny * (half - 0.1)]);
      railR.push([p[0] - nx * (half - 0.1), p[1] - ny * (half - 0.1)]);
    }
    const verts = [];
    const pushTri = (a, b2, c) => verts.push(...a, ...b2, ...c);
    for (let i = 0; i < pos.length - 1; i++) {
      const [L0, R0] = pos[i];
      const [L1, R1] = pos[i + 1];
      const top = (P) => [P[0], height, -P[1]];
      const bot = (P) => [P[0], height - thick, -P[1]];
      pushTri(top(L0), top(R0), top(L1));
      pushTri(top(R0), top(R1), top(L1));
      pushTri(bot(L0), bot(L1), bot(R0));
      pushTri(bot(R0), bot(L1), bot(R1));
      pushTri(top(L0), top(L1), bot(L0));
      pushTri(bot(L0), top(L1), bot(L1));
      pushTri(top(R0), bot(R0), top(R1));
      pushTri(bot(R0), bot(R1), top(R1));
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    deckGeo.computeVertexNormals();
    this.deckMat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
    const deck = new THREE.Mesh(deckGeo, this.deckMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // parapet rails (thin raised strips)
    const railGeoFor = (line) => {
      const v = [];
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i];
        const c = line[i + 1];
        const h0 = height;
        const h1 = height + 0.55;
        v.push(a[0], h0, -a[1], c[0], h0, -c[1], a[0], h1, -a[1]);
        v.push(a[0], h1, -a[1], c[0], h0, -c[1], c[0], h1, -c[1]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    };
    this.railMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5, emissiveIntensity: 0.6 });
    this.scene.add(new THREE.Mesh(railGeoFor(railL), this.railMat), new THREE.Mesh(railGeoFor(railR), this.railMat));

    // piers
    const pierGeo = new THREE.CylinderGeometry(0.75, 0.9, height - thick, 10);
    pierGeo.translate(0, (height - thick) / 2, 0);
    this.pillarMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const step = 6;
    const count = Math.floor(pts.length / step);
    const piers = new THREE.InstancedMesh(pierGeo, this.pillarMat, count);
    const m = new THREE.Matrix4();
    for (let k = 0; k < count; k++) {
      const p = pts[k * step];
      m.makeTranslation(p[0], 0, -p[1]);
      piers.setMatrixAt(k, m);
    }
    piers.castShadow = true;
    this.scene.add(piers);
    this.viaductHeight = height;
  }

  // -------------------------------------------------------------------------
  _buildTraffic() {
    const rnd = mulberry32(77);
    const { uvToXY, theta } = this.grid;
    const cars = [];
    const segs = this.arterialSegs;
    const N = Math.min(220, segs.length * 2);
    for (let i = 0; i < N; i++) {
      const s = segs[Math.floor(rnd() * segs.length)];
      cars.push({
        kind: "road",
        seg: s,
        t: rnd(),
        speed: (0.04 + rnd() * 0.05) * (rnd() < 0.5 ? 1 : -1),
        lane: rnd() < 0.5 ? -0.75 : 0.75,
      });
    }
    const vN = 46;
    for (let i = 0; i < vN; i++) {
      cars.push({ kind: "viaduct", t: rnd(), speed: (0.008 + rnd() * 0.01) * (i % 2 ? 1 : -1), lane: i % 2 ? 1.2 : -1.2 });
    }
    const geo = new THREE.BoxGeometry(1.5, 0.6, 0.75);
    geo.translate(0, 0.35, 0);
    this.carMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 });
    const mesh = new THREE.InstancedMesh(geo, this.carMat, cars.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.carData = cars;
    this.cars = mesh;
    this.carTmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), up: new THREE.Vector3(0, 1, 0) };
    this._uvToXY = uvToXY;
    this._theta = theta;
    this.scene.add(mesh);
    this._updateCars(0);
  }

  _updateCars(dt) {
    const { m, q, p, s, up } = this.carTmp;
    const curve = this.viaductCurve;
    const len = curve.getLength();
    this.carData.forEach((c, i) => {
      if (c.kind === "road") {
        const segLen = Math.abs(c.seg.b - c.seg.a) || 1;
        c.t += (c.speed * dt * 60) / segLen * 6;
        if (c.t > 1) c.t -= 1;
        if (c.t < 0) c.t += 1;
        const along = c.seg.a + (c.seg.b - c.seg.a) * c.t;
        const [x, y] = c.seg.axis === "u" ? this._uvToXY(c.seg.p + c.lane, along) : this._uvToXY(along, c.seg.p + c.lane);
        p.set(x, 0.06, -y);
        const ang = this._theta + (c.seg.axis === "u" ? Math.PI / 2 : 0);
        q.setFromAxisAngle(up, ang);
      } else {
        c.t += (c.speed * dt * 60 * 40) / len;
        if (c.t > 1) c.t -= 1;
        if (c.t < 0) c.t += 1;
        const pt = curve.getPointAt(c.t);
        const tan = curve.getTangentAt(c.t);
        const nx = -tan.y;
        const ny = tan.x;
        p.set(pt.x + nx * c.lane, this.viaductHeight, -(pt.y + ny * c.lane));
        q.setFromAxisAngle(up, Math.atan2(tan.y, tan.x));
      }
      m.compose(p, q, s);
      this.cars.setMatrixAt(i, m);
    });
    this.cars.instanceMatrix.needsUpdate = true;
  }

  // -------------------------------------------------------------------------
  // units / markers
  // -------------------------------------------------------------------------
  setUnits(units) {
    // remove old
    this.unitMeshes.forEach((u) => {
      this.scene.remove(u.group);
      u.group.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
      u.label?.remove();
    });
    this.unitMeshes.clear();
    this.units = units;
    if (this._introPending) {
      this._introPending = false;
      if (this.mode === "ambient") this.focusHome();
      else this._introFlight();
    }

    units.forEach((unit) => {
      const isSelf = unit.kind === "self";
      const H = isSelf ? 26 : 18;
      const color = new THREE.Color(unit.color);
      const group = new THREE.Group();
      group.position.set(unit.x, 0, -unit.y);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, H, 8).translate(0, H / 2, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(isSelf ? 2.4 : 1.8, 20, 14).translate(0, H + 1.2, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.3 })
      );
      const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.0, 48).rotateX(-Math.PI / 2).translate(0, 0.5, 0), ringMat);
      const pulseMat = ringMat.clone();
      const pulse = new THREE.Mesh(new THREE.RingGeometry(3.6, 4.2, 48).rotateX(-Math.PI / 2).translate(0, 0.45, 0), pulseMat);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 40).rotateX(-Math.PI / 2).translate(0, 0.42, 0),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false })
      );
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(5, 5, H + 6, 8).translate(0, (H + 6) / 2, 0),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.userData.unitId = unit.id;
      pole.castShadow = true;
      head.castShadow = true;
      group.add(pole, head, ring, pulse, disc, hit);
      this.scene.add(group);

      const label = document.createElement("button");
      label.type = "button";
      label.className = `city-label city-label--unit${isSelf ? " is-self" : ""}`;
      label.style.setProperty("--c", unit.color);
      const dot = document.createElement("span");
      dot.className = "city-label__dot";
      const name = document.createElement("span");
      name.className = "city-label__name";
      name.textContent = unit.name;
      label.append(dot, name);
      label.setAttribute("aria-label", unit.name);
      label.addEventListener("click", () => this.opts.onSelect?.({ type: "unit", id: unit.id }));
      label.addEventListener("pointerenter", () => this._setHover({ type: "unit", id: unit.id }, true));
      label.addEventListener("pointerleave", () => this._setHover(null, true));
      this.labelLayer.appendChild(label);

      this.unitMeshes.set(unit.id, { unit, group, pole, head, ring, pulse, pulseMat, hit, label, H, phase: Math.random() * 6 });
    });
    this._refreshSelectionVisuals();
  }

  /** Animated dispatch arcs from the requesting unit to holders. statuses: {holderId: status} */
  setDispatch(fromId, targets) {
    this.arcs.forEach((a) => {
      this.scene.remove(a.mesh);
      a.mesh.geometry.dispose();
      a.mesh.material.dispose();
    });
    this.arcs = [];
    const from = this.unitMeshes.get(fromId);
    if (!from || !targets?.length) return;
    const start = from.group.position.clone();
    start.y = from.H + 1;
    targets.forEach(({ id, status }) => {
      const to = this.unitMeshes.get(id);
      if (!to) return;
      const end = to.group.position.clone();
      end.y = to.H + 1;
      const mid = start.clone().lerp(end, 0.5);
      mid.y += start.distanceTo(end) * 0.35 + 14;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const geo = new THREE.TubeGeometry(curve, 64, status === "Yes" ? 0.6 : 0.42, 8, false);
      const color = new THREE.Color(STATUS_ARC_COLORS[status] || STATUS_ARC_COLORS.default);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: this.uTime, uColor: { value: color }, uSolid: { value: status === "Yes" ? 1 : 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uSolid; varying vec2 vUv;
          void main(){
            float dash = smoothstep(0.35, 0.5, fract(vUv.x * 14.0 - uTime * 0.9));
            float a = mix(0.25 + 0.75 * dash, 0.95, uSolid);
            float ends = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
            gl_FragColor = vec4(uColor * (1.0 + 0.4 * dash), a * ends);
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this.arcs.push({ id, mesh });
    });
  }

  // -------------------------------------------------------------------------
  // labels
  // -------------------------------------------------------------------------
  _initLabels() {
    const layer = document.createElement("div");
    layer.className = "city-label-layer";
    this.container.appendChild(layer);
    this.labelLayer = layer;

    this.wardLabels = WARDS.map((w) => {
      const el = document.createElement("div");
      el.className = "city-label city-label--ward";
      el.style.setProperty("--c", w.zoneColor);
      el.innerHTML = `<b></b><small></small>`;
      el.querySelector("b").textContent = `${this.labelsText.ward} ${w.num}`;
      el.querySelector("small").textContent = `${this.labelsText.zone} ${w.zone}`;
      layer.appendChild(el);
      return { el, w, pos: toWorld(w.centroid[0], w.centroid[1], 1) };
    });
  }

  setLabelsText(labels) {
    this.labelsText = { ...this.labelsText, ...labels };
    this.wardLabels?.forEach(({ el, w }) => {
      el.querySelector("b").textContent = `${this.labelsText.ward} ${w.num}`;
      el.querySelector("small").textContent = `${this.labelsText.zone} ${w.zone}`;
    });
  }

  _updateLabels() {
    const cam = this.camera;
    const w = this.width;
    const h = this.height;
    const dist = cam.position.distanceTo(this.controls.target);
    const v = new THREE.Vector3();
    const wardOpacity = THREE.MathUtils.clamp((820 - dist) / 260, 0, 1);
    const showWards = this.mode !== "ambient" && wardOpacity > 0.02;
    this.wardLabels.forEach(({ el, pos, w: ward }) => {
      if (!showWards) {
        el.style.opacity = "0";
        return;
      }
      v.copy(pos).project(cam);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const emph = this.hoverWardId === ward.id || this.selected?.wardId === ward.id;
      el.style.opacity = visible ? String(emph ? 1 : wardOpacity * 0.85) : "0";
      el.classList.toggle("is-active", emph);
      el.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0) translate(-50%, -50%)`;
    });

    const unitCompact = dist > 520;
    this.unitMeshes.forEach((u) => {
      v.copy(u.group.position);
      v.y = u.H + 4.5;
      v.project(cam);
      const visible = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15 && this.mode !== "ambient";
      const active = this.selected?.type === "unit" && this.selected.id === u.unit.id;
      const hovered = this.hover?.type === "unit" && this.hover.id === u.unit.id;
      u.label.style.opacity = visible ? "1" : "0";
      u.label.style.pointerEvents = visible && this.mode === "interactive" ? "auto" : "none";
      u.label.tabIndex = visible && this.mode === "interactive" ? 0 : -1;
      u.label.classList.toggle("is-compact", unitCompact && !active && !hovered && u.unit.kind !== "self");
      u.label.classList.toggle("is-active", active || hovered);
      u.label.style.transform = `translate3d(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px, 0) translate(-50%, -100%)`;
    });
  }

  // -------------------------------------------------------------------------
  // interaction
  // -------------------------------------------------------------------------
  _bindEvents() {
    const el = this.renderer.domElement;
    this._onPointerMove = (e) => {
      const r = el.getBoundingClientRect();
      this.pointerPx = { x: e.clientX - r.left, y: e.clientY - r.top };
      this.pointer.set((this.pointerPx.x / r.width) * 2 - 1, -(this.pointerPx.y / r.height) * 2 + 1);
      this.pointerDirty = true;
      this.pointerInside = true;
      const tip = document.getElementById("city-tooltip");
      if (tip) tip.style.transform = `translate3d(${e.clientX + 16}px, ${e.clientY + 14}px, 0)`;
    };
    this._onPointerLeave = () => {
      this.pointerInside = false;
      this._setHover(null);
    };
    this._onPointerDown = (e) => {
      this.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    this._onPointerUp = (e) => {
      if (!this.downAt || this.mode !== "interactive") return;
      const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
      if (moved < 6 && performance.now() - this.downAt.t < 500) {
        this._onPointerMove(e);
        const hit = this._pick();
        if (hit) {
          if (hit.type === "building") this.opts.onSelect?.({ type: "ward", id: hit.wardId });
          else this.opts.onSelect?.(hit);
        } else {
          this.opts.onSelect?.(null);
        }
      }
      this.downAt = null;
    };
    this._onWheel = (e) => {
      if (this.mode !== "interactive") return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        this.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12);
      } else {
        this.opts.onZoomHint?.();
      }
    };
    el.addEventListener("pointermove", this._onPointerMove);
    el.addEventListener("pointerleave", this._onPointerLeave);
    el.addEventListener("pointerdown", this._onPointerDown);
    el.addEventListener("pointerup", this._onPointerUp);
    el.addEventListener("wheel", this._onWheel, { passive: false });

    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this.container);
    this._onVisibility = () => {
      this.hidden = document.hidden;
    };
    document.addEventListener("visibilitychange", this._onVisibility);
  }

  _pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = [];
    this.unitMeshes.forEach((u) => hits.push(u.hit));
    const uh = this.raycaster.intersectObjects(hits, false)[0];
    if (uh) return { type: "unit", id: uh.object.userData.unitId };
    const bh = this.raycaster.intersectObject(this.buildings, false)[0];
    if (bh && bh.instanceId != null) {
      const bd = this.buildingData[bh.instanceId];
      return { type: "building", index: bh.instanceId, wardId: bd.wardId, kind: bd.kind, height: bd.h };
    }
    const p = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, p)) {
      const ward = wardAt(p.x, -p.z);
      if (ward) return { type: "ward", id: ward.id };
    }
    return null;
  }

  _sameHover(a, b) {
    if (!a || !b) return a === b;
    return a.type === b.type && a.id === b.id && a.index === b.index;
  }

  _setHover(hit, fromLabel = false, notify = true) {
    if (this._sameHover(hit, this.hover)) return;
    this.hover = hit;
    // building highlight
    if (this.hoverBuildingId >= 0) {
      this.buildings.setColorAt(this.hoverBuildingId, this._buildingColor(this.hoverBuildingId));
      this.hoverBuildingId = -1;
      this.buildings.instanceColor.needsUpdate = true;
    }
    if (hit?.type === "building") {
      this.hoverBuildingId = hit.index;
      this.buildings.setColorAt(hit.index, new THREE.Color(this.theme.hoverBuilding));
      this.buildings.instanceColor.needsUpdate = true;
    }
    const wardId = hit?.type === "ward" ? hit.id : hit?.type === "building" ? hit.wardId : hit?.type === "unit" ? this.unitMeshes.get(hit.id)?.unit.ward?.id : null;
    this.hoverWardId = wardId || null;
    this._refreshWardVisuals();
    this.renderer.domElement.style.cursor = hit && hit.type !== "ward" ? "pointer" : hit ? "crosshair" : "";
    if (notify) this.opts.onHover?.(hit ? { ...hit, wardId, fromLabel } : null);
  }

  /** Emphasise a unit's marker from outside the canvas (e.g. hovering it in a list). */
  highlightUnit(id) {
    this._setHover(id && this.unitMeshes.has(id) ? { type: "unit", id } : null, true, false);
  }

  setSelection(sel) {
    // sel: {type:'unit'|'ward', id} | null
    if (!sel) {
      this.selected = null;
    } else if (sel.type === "unit") {
      const u = this.unitMeshes.get(sel.id);
      this.selected = { ...sel, wardId: u?.unit.ward?.id || null };
    } else {
      this.selected = { ...sel, wardId: sel.id };
    }
    this._refreshSelectionVisuals();
  }

  _refreshSelectionVisuals() {
    this.unitMeshes.forEach((u) => {
      const active = this.selected?.type === "unit" && this.selected.id === u.unit.id;
      u.head.scale.setScalar(active ? 1.35 : 1);
    });
    this._refreshWardVisuals();
  }

  _refreshWardVisuals() {
    const base = this.layer === "zones" ? this.theme.plateOpacityZones : this.theme.plateOpacity;
    this.wardMeshes.forEach(({ ward, plate, line }) => {
      const sel = this.selected?.wardId === ward.id;
      const hov = this.hoverWardId === ward.id;
      plate.material.opacity = sel ? Math.min(0.72, base + 0.32) : hov ? Math.min(0.6, base + 0.2) : base;
      line.material.opacity = sel || hov ? 1 : this.theme.boundaryOpacity * 0.75;
      line.scale.y = 1;
      line.position.y = sel ? 0.25 : 0;
    });
  }

  setLayer(layer) {
    this.layer = layer;
    this._refreshWardVisuals();
  }

  // -------------------------------------------------------------------------
  // camera
  // -------------------------------------------------------------------------
  flyTo({ target, distance, polar, azimuth, duration = 1400, shift = 0 }) {
    const t = target ? target.clone() : this.controls.target.clone();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    if (distance != null) sph.radius = distance;
    if (polar != null) sph.phi = polar;
    if (azimuth != null) sph.theta = azimuth;
    sph.makeSafe();
    let endPos = t.clone().add(new THREE.Vector3().setFromSpherical(sph));
    if (shift) {
      // slide the framing sideways so the subject sits beside (not under) the page copy
      const fwd = t.clone().sub(endPos).setY(0).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const d = right.multiplyScalar(-shift * sph.radius);
      t.add(d);
      endPos = endPos.add(d);
    }
    if (this.reducedMotion || duration <= 0) {
      this.controls.target.copy(t);
      this.camera.position.copy(endPos);
      this.tween = null;
      return;
    }
    this.tween = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: endPos,
      toTarget: t,
      start: performance.now(),
      duration,
    };
  }

  _networkFrame() {
    if (!this.units.length) return { center: this.center.clone(), size: this.extent * 0.4 };
    const box = new THREE.Box3();
    this.units.forEach((u) => box.expandByPoint(toWorld(u.x, u.y)));
    return { center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()).length() };
  }

  /** Wide layouts keep the copy on the left, so framing slides the city to the right. */
  _shift() {
    if (this.width > 1250) return 0.2;
    if (this.width > 900) return 0.1;
    return 0;
  }

  preset(name) {
    const net = this._networkFrame();
    if (name === "overview") {
      return this.flyTo({ target: net.center, distance: Math.max(520, net.size * 2.3), polar: 0.9, azimuth: -0.55, shift: this._shift() });
    }
    if (name === "plan") return this.flyTo({ target: net.center, distance: Math.max(700, net.size * 2.6), polar: 0.02, azimuth: 0, shift: this._shift() * 0.6 });
    if (name === "network") {
      return this.flyTo({ target: net.center, distance: Math.max(200, net.size * 1.25), polar: 0.86, azimuth: -0.3, shift: this._shift() * 0.8 });
    }
    if (name === "street") {
      const self = this.units.find((u) => u.kind === "self") || this.units[0];
      if (!self) return;
      return this.flyTo({ target: toWorld(self.x, self.y), distance: 95, polar: 1.12, azimuth: 0.4 });
    }
  }

  /** Close-up used behind the non-overview pages: the user's own pin, else another pin, else the network. */
  focusHome() {
    const usable = this.units.filter((u) => Number.isFinite(u.x) && Number.isFinite(u.y));
    const home = usable.find((u) => u.kind === "self") || usable[0];
    const target = home ? toWorld(home.x, home.y) : this._networkFrame().center;
    this.flyTo({ target, distance: home ? 190 : 420, polar: 0.95, duration: 1800 });
  }

  /** Remember exactly where the user left the overview map. */
  _saveView() {
    this.savedView = this.tween
      ? { pos: this.tween.toPos.clone(), target: this.tween.toTarget.clone() }
      : { pos: this.camera.position.clone(), target: this.controls.target.clone() };
  }

  _restoreView() {
    const v = this.savedView;
    if (!v) return this.preset("overview");
    this.savedView = null;
    if (this.reducedMotion) {
      this.camera.position.copy(v.pos);
      this.controls.target.copy(v.target);
      this.tween = null;
      return;
    }
    this.tween = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: v.pos.clone(),
      toTarget: v.target.clone(),
      start: performance.now(),
      duration: 1800,
    };
  }

  focusUnit(id) {
    const u = this.unitMeshes.get(id);
    if (!u) return;
    this.flyTo({ target: u.group.position.clone(), distance: 150, polar: 0.9, shift: this._shift() * 0.6 });
  }

  focusWard(id) {
    const w = this.wardMeshes.get(id)?.ward;
    if (!w) return;
    const xs = w.projected.map((p) => p[0]);
    const ys = w.projected.map((p) => p[1]);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    this.flyTo({ target: toWorld(w.centroid[0], w.centroid[1]), distance: Math.max(160, size * 2.1), polar: 0.85, shift: this._shift() * 0.6 });
  }

  zoomBy(factor) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    offset.setLength(len);
    if (this.tween) this.tween = null;
    this.flyTo({ target: this.controls.target.clone(), distance: len, duration: 320 });
  }

  _introFlight() {
    this.controls.target.copy(this.center);
    if (this.reducedMotion) {
      this.preset("overview");
      return;
    }
    const net = this._networkFrame();
    this.controls.target.copy(net.center);
    this.camera.position.set(net.center.x + 520, 1200, net.center.z + 1100);
    this.camera.lookAt(net.center);
    this.preset("overview");
    if (this.tween) this.tween.duration = 2600;
  }

  // -------------------------------------------------------------------------
  // theme & quality
  // -------------------------------------------------------------------------
  _buildingColor(i) {
    const bd = this.buildingData[i];
    const pal = this.theme.buildings[bd.kind === KIND_IND ? "ind" : bd.kind === KIND_COM ? "com" : "res"];
    return new THREE.Color(pal[bd.pal % pal.length]);
  }

  applyTheme(name, initial = false) {
    this.themeName = name === "dark" ? "dark" : "light";
    const th = (this.theme = THEMES[this.themeName]);
    this.scene.background = new THREE.Color(th.background);
    this.scene.fog = new THREE.Fog(th.background, th.fogNear, th.fogFar);
    this.groundMat.color.set(th.ground);
    this.plotMat.color.set(th.plot);
    this.parkMat.color.set(th.park);
    this.roadUniforms.uLocal.value.set(th.roadLocal);
    this.roadUniforms.uArterial.value.set(th.roadArterial);
    this.deckMat.color.set(th.deck);
    this.railMat.color.set(th.rail);
    this.railMat.emissive.set(this.themeName === "dark" ? th.rail : "#000000");
    this.pillarMat.color.set(th.pillar);
    this.hemi.color.set(th.hemiSky);
    this.hemi.groundColor.set(th.hemiGround);
    this.hemi.intensity = th.hemiIntensity;
    this.sun.color.set(th.sun);
    this.sun.intensity = th.sunIntensity;
    this.uNight.value = th.night;
    this.renderer.toneMappingExposure = this.themeName === "dark" ? 1.15 : 1.0;

    for (let i = 0; i < this.buildingData.length; i++) this.buildings.setColorAt(i, this._buildingColor(i));
    this.buildings.instanceColor.needsUpdate = true;
    this.hoverBuildingId = -1;

    const rnd = mulberry32(5);
    const tc = new THREE.Color();
    for (let i = 0; i < this.treeData.length; i++) {
      this.trees.setColorAt(i, tc.set(th.tree[Math.floor(rnd() * th.tree.length)]));
    }
    this.trees.instanceColor.needsUpdate = true;
    for (let i = 0; i < this.carData.length; i++) {
      this.cars.setColorAt(i, tc.set(th.cars[Math.floor(rnd() * th.cars.length)]));
    }
    this.cars.instanceColor.needsUpdate = true;
    this.carMat.emissive.set(this.themeName === "dark" ? "#FFC37A" : "#000000");
    this.carMat.emissiveIntensity = this.themeName === "dark" ? 0.55 : 0;

    this.wardMeshes.forEach(({ plate }) => {
      plate.material.blending = this.themeName === "dark" ? THREE.AdditiveBlending : THREE.NormalBlending;
      plate.material.needsUpdate = true;
    });
    this.container.dataset.theme = this.themeName;
    if (!initial) this._refreshWardVisuals();
    else this._refreshWardVisuals();
  }

  setQuality(q, initial = false) {
    this.quality = q;
    const high = q === "high";
    const dpr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1.25);
    this.renderer.setPixelRatio(dpr);
    const shadows = high;
    if (this.renderer.shadowMap.enabled !== shadows || initial) {
      this.renderer.shadowMap.enabled = shadows;
      this.sun.castShadow = shadows;
      this.scene.traverse((o) => {
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true));
        }
      });
    }
    this.cars.count = high ? this.carData.length : Math.floor(this.carData.length * 0.35);
    this._resize();
    if (!initial) this.opts.onQualityChange?.(q);
  }

  setMode(mode) {
    const prev = this.mode;
    this.mode = mode;
    if (prev === "interactive" && mode === "ambient") {
      this._saveView();
      this.focusHome();
    } else if (prev === "ambient" && mode === "interactive") {
      this._restoreView();
    }
    const interactive = mode === "interactive";
    this.controls.enabled = interactive;
    this.controls.autoRotate = mode === "ambient" && !this.reducedMotion;
    if (!interactive) this._setHover(null);
    this.renderer.domElement.style.pointerEvents = interactive ? "auto" : "none";
    this.labelLayer.style.display = interactive ? "" : "none";
  }

  // -------------------------------------------------------------------------
  _resize() {
    const r = this.container.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    const ratio = this.renderer.getPixelRatio();
    if (w === this.width && h === this.height && ratio === this._ratio) return;
    this._ratio = ratio;
    this.width = w;
    this.height = h;
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    // Resizing wipes the WebGL canvas. Redraw now, or it stays blank until the next throttled frame.
    if (this.readyFired && !this.disposed) this.renderer.render(this.scene, this.camera);
  }

  _loop(now) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this._loop);
    if (this.hidden || this.mode === "paused") {
      this.lastFrame = now;
      return;
    }
    const minDt = this.mode === "ambient" ? 1000 / 24 : this.quality === "low" ? 1000 / 31 : 0;
    if (now - this.lastFrame < minDt) return;
    const dt = Math.min(0.1, (now - (this.lastFrame || now)) / 1000);
    this.lastFrame = now;

    // adaptive quality — sample early interactive frames
    if (this.mode === "interactive" && this.quality === "high" && !this.qualityForced && this.frameTimes.length < 150) {
      this.frameTimes.push(dt);
      if (this.frameTimes.length === 150) {
        const avg = this.frameTimes.slice(30).reduce((a, b) => a + b, 0) / 120;
        if (avg > 0.034) this.setQuality("low");
      }
    }

    this.uTime.value += dt;
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.start) / this.tween.duration);
      const e = easeInOutCubic(k);
      this.camera.position.lerpVectors(this.tween.fromPos, this.tween.toPos, e);
      this.controls.target.lerpVectors(this.tween.fromTarget, this.tween.toTarget, e);
      if (k >= 1) this.tween = null;
    }
    this.controls.update(dt);

    if (!this.reducedMotion) {
      this._updateCars(dt);
      const t = this.uTime.value;
      this.unitMeshes.forEach((u) => {
        const k = ((t * 0.55 + u.phase) % 1.6) / 1.6;
        u.pulse.scale.setScalar(1 + k * 2.4);
        u.pulseMat.opacity = 0.55 * (1 - k);
        u.head.position.y = Math.sin(t * 2 + u.phase) * 0.35;
      });
    }

    if (this.pointerDirty && this.pointerInside && this.mode === "interactive") {
      this.pointerDirty = false;
      this._setHover(this._pick());
    }
    this._updateLabels();
    this.renderer.render(this.scene, this.camera);
    if (!this.readyFired) {
      this.readyFired = true;
      this.opts.onReady?.({ buildings: this.buildingData.length, cells: this.cellCount, quality: this.quality });
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const el = this.renderer.domElement;
    el.removeEventListener("pointermove", this._onPointerMove);
    el.removeEventListener("pointerleave", this._onPointerLeave);
    el.removeEventListener("pointerdown", this._onPointerDown);
    el.removeEventListener("pointerup", this._onPointerUp);
    el.removeEventListener("wheel", this._onWheel);
    el.removeEventListener("webglcontextlost", this._onContextLost);
    document.removeEventListener("visibilitychange", this._onVisibility);
    this._ro?.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => {
        Object.values(m).forEach((v) => v?.isTexture && v.dispose());
        m.dispose();
      });
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
    this.labelLayer?.remove();
  }
}
