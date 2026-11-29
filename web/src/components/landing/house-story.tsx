"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type * as T from "three";
import { MarkTag } from "@/components/mark-tag";
import { PlanElevation } from "./plan-elevation";
import { StartForm } from "./start-form";

/*
 * The landing page's one big moment (impeccable overdrive, owner's pick "House builds itself").
 * A real-time 3D house on deep navy that tells the product's story as you scroll:
 *   load      walls rise, roof settles (entrance, plays once)
 *   scroll 1  the windows and door slide into their openings, each with its plan-sheet tag
 *   scroll 2  an indigo scan beam sweeps the facade; each opening lights up pass or fail
 *   scroll 3  the camera closes in on W2: "Rated −70 psf, needs −72"
 *   scroll 4  W2 gets a row rated −80 psf and passes; every opening is green
 * The same facts as the sample job on the rest of the page. Three.js loads only here, lazily.
 * Fallbacks: no WebGL → the ink plan-sheet drawing; reduced motion → one still frame, no scrolling story.
 */

type Result = "pass" | "fail";
interface Opening { mark: string; kind: "hung" | "roller" | "door"; x: number; w: number; h: number; sill: number; result: Result }
const OPENINGS: Opening[] = [
  { mark: "W1", kind: "hung", x: -10.2, w: 3.1, h: 5.2, sill: 3, result: "pass" },
  { mark: "W2", kind: "hung", x: -5.8, w: 3.1, h: 5.2, sill: 3, result: "fail" },
  { mark: "D1", kind: "door", x: 0.8, w: 6, h: 6.9, sill: 0.06, result: "pass" },
  { mark: "W3", kind: "roller", x: 9, w: 6.2, h: 3.6, sill: 4.4, result: "pass" },
];
const W2 = OPENINGS[1];
const FRONT = 9; // z of the facade's outer face
/** The house's outer corners (roof eaves and slab), for keeping it clear of the hero copy. */
const HOUSE_CORNERS = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [[16.4 * sx, 10.3, 10.4 * sz], [15.75 * sx, 0, 9.75 * sz]]));

const NAVY = 0x0b1422;
// Brighter cousins of the app's verdict colours (they have to glow on navy), same hues.
const PASS = 0x22b37e;
const FAIL = 0xe5483a;
const WARM = 0xffb469; // interior light behind the glass, before anything is checked
const SCAN = 0x8b85f0;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 → 1 → 0 across [a, d], fading over [a, b] and [c, d]. */
const window4 = (p: number, a: number, b: number, c: number, d: number) => Math.min(seg(p, a, b), 1 - seg(p, c, d));

// Scroll stages (0..1 across the tall wrapper).
const PLACE = [0.06, 0.3] as const;
const SCAN_AT = [0.34, 0.56] as const;
const FOCUS = [0.58, 0.74] as const;
const FIX = [0.78, 0.9] as const;
const REDUCED_P = 0.57; // the still frame: every opening checked, W2 failing

const captions = [
  { range: [0.06, 0.1, 0.29, 0.33], title: "Add the NOA and the openings", body: "Enter the row of the NOA's table your product uses, then each window and door from your plans with the pressures from your wind calc" },
  { range: [0.33, 0.37, 0.55, 0.59], title: "Run checks", body: "Every opening is checked against its NOA: size, positive and negative pressure, mullions, expiry and HVHZ approval" },
  { range: [0.59, 0.63, 0.75, 0.79], title: "See exactly what to fix", body: "W2's rating row is rated −70 psf. Your wind calc needs −72. PermitDo tells you, and what to do about it." },
  { range: [0.79, 0.83, 1.1, 1.2], title: "Fix it before you file", body: "Pick a row rated for −72 psf and run checks again. Every window and door passes." },
] as const;

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export function HouseStory() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroScrimRef = useRef<HTMLDivElement>(null);
  const capRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);
  const failRef = useRef<HTMLDivElement>(null);
  const passRef = useRef<HTMLDivElement>(null);
  const [noGl, setNoGl] = useState(false);
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCE_QUERY).matches, () => false);
  // No scroll story without motion or without WebGL: one still frame plus the steps as a list.
  const still = reduced || noGl;

  useEffect(() => {
    const isReduced = window.matchMedia(REDUCE_QUERY).matches;
    let disposed = false;
    let raf = 0;
    let cleanup = () => {};

    (async () => {
      // If the 3D code can't load (flaky connection), fall back to the still drawing instead of an empty stage.
      let THREE: typeof import("three");
      let RoomEnvironment: typeof import("three/addons/environments/RoomEnvironment.js").RoomEnvironment;
      try {
        THREE = await import("three");
        ({ RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js"));
      } catch {
        if (!disposed) setNoGl(true);
        return;
      }
      if (disposed || !canvasHostRef.current || !stageRef.current || !wrapRef.current) return;
      const host = canvasHostRef.current;
      const stage = stageRef.current;
      const wrap = wrapRef.current;

      let renderer: T.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      } catch {
        setNoGl(true);
        return;
      }
      const small = window.innerWidth < 768;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !small;
      renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft was removed in this three.js version
      renderer.setClearColor(NAVY);
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.className = "block h-full w-full";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const fog = new THREE.Fog(NAVY, 75, 170);
      scene.fog = fog;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.45;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);

      // ------------------------------------------------------------ light
      scene.add(new THREE.HemisphereLight(0xc9d3e6, 0x0b1220, 0.7));
      const sun = new THREE.DirectionalLight(0xffe2c4, 2.4);
      sun.position.set(18, 26, 22);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 90 });
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.04; // no shadow acne shimmering on the frames as the camera moves
      sun.shadow.radius = 4;
      scene.add(sun);
      const rim = new THREE.DirectionalLight(0x9fb2d4, 0.9);
      rim.position.set(-26, 14, -20);
      scene.add(rim);

      // ------------------------------------------------------------ textures drawn in code
      const canvasTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        draw(c.getContext("2d")!);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      };
      const glowTex = canvasTex(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.45, "rgba(255,255,255,0.35)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      });
      const beamTex = canvasTex(64, 4, (c) => {
        const g = c.createLinearGradient(0, 0, 64, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,1)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 4);
      });

      // ------------------------------------------------------------ ground: navy stage with a blueprint grid
      const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 64), new THREE.MeshStandardMaterial({ color: 0x0e1a2c, roughness: 0.95 }));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);
      // A quiet site-plan grid in the navy ramp (unslop: no glowing coloured grid, no colour wash).
      const grid = new THREE.GridHelper(200, 100, 0x34445e, 0x223049);
      (grid.material as T.Material).transparent = true;
      (grid.material as T.Material).opacity = 0.5;
      grid.position.y = 0.02;
      scene.add(grid);

      // ------------------------------------------------------------ the house
      const stucco = new THREE.MeshStandardMaterial({ color: 0xece6db, roughness: 0.9 });
      const trim = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: 0.6 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x2c3647, roughness: 0.75, side: THREE.DoubleSide, flatShading: true });
      const slabMat = new THREE.MeshStandardMaterial({ color: 0xb9b3a8, roughness: 1 });

      const slab = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.5, 19.5), slabMat);
      slab.position.set(0, -0.2, 0);
      slab.receiveShadow = true;
      scene.add(slab);

      const walls = new THREE.Group();
      scene.add(walls);
      const facade = new THREE.Shape();
      facade.moveTo(-15, 0).lineTo(15, 0).lineTo(15, 10).lineTo(-15, 10).lineTo(-15, 0);
      for (const o of OPENINGS) {
        const hole = new THREE.Path();
        const y0 = Math.max(0.05, o.sill);
        hole.moveTo(o.x - o.w / 2, y0).lineTo(o.x - o.w / 2, o.sill + o.h).lineTo(o.x + o.w / 2, o.sill + o.h).lineTo(o.x + o.w / 2, y0).lineTo(o.x - o.w / 2, y0);
        facade.holes.push(hole);
      }
      const front = new THREE.Mesh(new THREE.ExtrudeGeometry(facade, { depth: 0.6, bevelEnabled: false }), stucco);
      front.position.z = FRONT - 0.6;
      const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material = stucco) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
      };
      walls.add(front, box(0.6, 10, 18, -14.7, 5, 0), box(0.6, 10, 18, 14.7, 5, 0), box(30, 10, 0.6, 0, 5, -8.7));
      front.castShadow = true;
      front.receiveShadow = true;
      // a base band, the way stucco houses here are finished
      walls.add(box(30.2, 0.6, 0.1, 0, 0.3, FRONT + 0.05, trim));

      const roof = new THREE.Group();
      scene.add(roof);
      const e = { x: 16.4, z: 10.4, y: 10.3 };
      const r = { x: 7.2, y: 15.6 };
      const v = (x: number, y: number, z: number) => [x, y, z];
      const faces = [
        [v(-e.x, e.y, e.z), v(e.x, e.y, e.z), v(r.x, r.y, 0), v(-e.x, e.y, e.z), v(r.x, r.y, 0), v(-r.x, r.y, 0)],
        [v(e.x, e.y, -e.z), v(-e.x, e.y, -e.z), v(-r.x, r.y, 0), v(e.x, e.y, -e.z), v(-r.x, r.y, 0), v(r.x, r.y, 0)],
        [v(-e.x, e.y, -e.z), v(-e.x, e.y, e.z), v(-r.x, r.y, 0)],
        [v(e.x, e.y, e.z), v(e.x, e.y, -e.z), v(r.x, r.y, 0)],
      ].flat(2);
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute("position", new THREE.Float32BufferAttribute(faces as number[], 3));
      roofGeo.computeVertexNormals();
      const roofMesh = new THREE.Mesh(roofGeo, roofMat);
      roofMesh.castShadow = true;
      roof.add(roofMesh);
      roof.add(box(e.x * 2, 0.55, e.z * 2, 0, e.y - 0.2, 0, trim)); // fascia and soffit
      roof.add(box(r.x * 2 + 0.4, 0.3, 0.5, 0, r.y + 0.05, 0, roofMat)); // ridge cap
      // tile courses: shadowed rows up the front slope, so the roof reads as tile, not a flat plane
      const courseMat = new THREE.MeshStandardMaterial({ color: 0x232c3b, roughness: 0.85 });
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const y = lerp(e.y, r.y, t);
        const z = lerp(e.z, 0, t);
        const halfW = lerp(e.x, r.x, t);
        const band = box(halfW * 2, 0.12, 0.14, 0, y + 0.05, z + 0.04, courseMat);
        band.castShadow = false;
        roof.add(band);
      }

      // ------------------------------------------------------------ openings
      const frameGeo = (w: number, h: number, t = 0.24, d = 0.32) => {
        const s = new THREE.Shape();
        s.moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).lineTo(-w / 2, 0);
        const hole = new THREE.Path();
        hole.moveTo(-w / 2 + t, t).lineTo(-w / 2 + t, h - t).lineTo(w / 2 - t, h - t).lineTo(w / 2 - t, t).lineTo(-w / 2 + t, t);
        s.holes.push(hole);
        return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
      };
      // Satin, not mirror: mirror glass picked up the environment's bright panels as flashes whenever the camera swung.
      const glassMat = () => new THREE.MeshStandardMaterial({ color: 0x1a2944, metalness: 0.1, roughness: 0.38, envMapIntensity: 0.45 });
      const units = OPENINGS.map((o) => {
        const g = new THREE.Group();
        const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, emissive: new THREE.Color(SCAN), emissiveIntensity: 0 });
        // A hair smaller than the wall's opening, so the frame's sides never share a plane with the reveal.
        const frame = new THREE.Mesh(frameGeo(o.w - 0.06, o.h - 0.06), frameMat);
        frame.position.y = 0.03;
        frame.castShadow = true;
        g.add(frame);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(o.w - 0.4, o.h - 0.4), glassMat());
        glass.position.set(0, o.h / 2, 0.14);
        g.add(glass);
        const bar = (w: number, h: number, x: number, y: number) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.2), frameMat);
          m.position.set(x, y, 0.2);
          return m;
        };
        if (o.kind === "hung") g.add(bar(o.w - 0.3, 0.16, 0, o.h / 2));
        else g.add(bar(0.16, o.h - 0.3, 0, o.h / 2));
        if (o.kind === "door") {
          g.add(bar(0.09, 0.7, -0.35, o.h * 0.48), bar(0.09, 0.7, 0.35, o.h * 0.48));
        } else {
          g.add(bar(o.w + 0.5, 0.14, 0, -0.04)); // sill
        }
        // the status halo: a soft coloured glow behind the frame, off until checked
        const halo = new THREE.Mesh(
          new THREE.PlaneGeometry(o.w + 3.4, o.h + 3.4),
          new THREE.MeshBasicMaterial({ map: glowTex, color: SCAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
        );
        // Held clear of the facade (z 9.0): a glow on the wall's own plane z-fights and flickers.
        halo.position.set(0, o.h / 2, 0.8);
        halo.renderOrder = 2;
        g.add(halo);
        g.position.set(o.x, o.sill, FRONT - 0.42);
        scene.add(g);
        // Lit state eases toward its target every frame, so colours never jump between frames.
        return { o, g, frameMat, halo: halo.material as T.MeshBasicMaterial, glass: glass.material as T.MeshStandardMaterial, col: new THREE.Color(SCAN), glow: 0, glassGlow: 0 };
      });

      // ------------------------------------------------------------ the scan beam
      const beam = new THREE.Group();
      const beamGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 19), new THREE.MeshBasicMaterial({ map: beamTex, color: SCAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const beamCore = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 19), new THREE.MeshBasicMaterial({ color: 0xe3e1ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.add(beamGlow, beamCore);
      beam.position.set(-18, 8.5, FRONT + 0.7);
      scene.add(beam);

      // ------------------------------------------------------------ landscape: one palm, a few shrubs
      const palm = new THREE.Group();
      const trunkCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.4, 5, 0.2), new THREE.Vector3(0.6, 10, -0.1), new THREE.Vector3(1.6, 13.5, 0)]);
      const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 24, 0.32, 8), new THREE.MeshStandardMaterial({ color: 0x8b7a60, roughness: 0.9 }));
      trunk.castShadow = true;
      palm.add(trunk);
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0).quadraticCurveTo(2.6, 0.7, 5.6, 0).quadraticCurveTo(2.6, -0.7, 0, 0);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d5c, roughness: 0.7, side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) {
        const leaf = new THREE.Mesh(new THREE.ShapeGeometry(leafShape, 6), leafMat);
        const holder = new THREE.Group();
        holder.rotation.y = (i / 9) * Math.PI * 2;
        leaf.rotation.x = -Math.PI / 2;
        leaf.rotation.y = 0.35 + (i % 3) * 0.12; // droop
        leaf.castShadow = true;
        holder.add(leaf);
        holder.position.set(1.6, 13.5, 0);
        palm.add(holder);
      }
      palm.position.set(20.5, 0, 6);
      scene.add(palm);
      // clipped hedges: a few soft rounded clumps each, instead of faceted gems
      const shrubMat = new THREE.MeshStandardMaterial({ color: 0x2f5a44, roughness: 0.95 });
      const clump = new THREE.SphereGeometry(1, 18, 12);
      for (const [x, s] of [[-13.2, 1], [-8, 0.85], [-3.4, 0.95], [5, 1], [13.4, 1.1]] as const) {
        for (const [dx, dy, k] of [[-0.55, 0, 0.8], [0.5, 0.05, 0.85], [0, 0.35, 0.95]] as const) {
          const b = new THREE.Mesh(clump, shrubMat);
          b.scale.set(s * k, s * k * 0.8, s * k);
          b.position.set(x + dx * s, s * (0.55 + dy), FRONT + 1.4);
          b.castShadow = true;
          scene.add(b);
        }
      }

      // ------------------------------------------------------------ sizing
      const size = { w: 1, h: 1, copyRight: 0 };
      const resize = () => {
        size.w = stage.clientWidth;
        size.h = stage.clientHeight;
        // where the hero copy column ends, so the house can be kept clear of it at any window width
        const hero = heroRef.current;
        size.copyRight = hero ? hero.getBoundingClientRect().right - stage.getBoundingClientRect().left : 0;
        renderer.setSize(size.w, size.h, false);
        camera.aspect = size.w / size.h;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(stage);

      // ------------------------------------------------------------ input
      let visible = true;
      const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
      io.observe(wrap);

      // ------------------------------------------------------------ frame
      const start = performance.now();
      let pSmooth = 0;
      const target = new THREE.Vector3();
      const tmp = new THREE.Vector3();
      const colPass = new THREE.Color(PASS);
      const colFail = new THREE.Color(FAIL);
      const colScan = new THREE.Color(SCAN);
      const tmpCol = new THREE.Color();
      const colWarm = new THREE.Color(WARM);

      const scrollP = () => {
        const rect = wrap.getBoundingClientRect();
        const travel = rect.height - window.innerHeight;
        return travel > 0 ? clamp(-rect.top / travel) : 0;
      };

      const frame = (now: number) => {
        // The entrance finishes the house on load (critique: the first frame must already look built):
        // walls rise, the roof settles, then the windows and door drop in, lit warm from inside.
        const intro = isReduced ? 1 : clamp((now - start) / 2600);
        const pTarget = isReduced ? REDUCED_P : scrollP();
        pSmooth += (pTarget - pSmooth) * (isReduced ? 1 : 0.1);
        const p = pSmooth;
        const narrow = size.w / size.h < 0.9;

        walls.scale.y = Math.max(0.001, ease(clamp(intro / 0.35)));
        roof.position.y = (1 - ease(clamp((intro - 0.25) / 0.35))) * 9;
        roof.visible = intro > 0.25;

        units.forEach((u, i) => {
          const shown = isReduced ? 1 : ease(clamp((intro - 0.55 - i * 0.08) / 0.22));
          u.g.visible = shown > 0.001;
          u.g.position.z = FRONT - 0.42 + (1 - shown) * 7;
          u.g.position.y = u.o.sill + (1 - shown) * 2.5;
          u.g.scale.setScalar(0.75 + 0.25 * shown);
        });

        // scan
        const s = seg(p, SCAN_AT[0], SCAN_AT[1]);
        const beamX = lerp(-18, 18, s);
        const beamOn = Math.min(seg(p, SCAN_AT[0] - 0.01, SCAN_AT[0] + 0.02), 1 - seg(p, SCAN_AT[1] - 0.02, SCAN_AT[1] + 0.01));
        beam.position.x = beamX;
        (beamGlow.material as T.MeshBasicMaterial).opacity = 0.75 * beamOn;
        (beamCore.material as T.MeshBasicMaterial).opacity = 0.95 * beamOn;
        const fixT = seg(p, FIX[0], FIX[1]);
        units.forEach((u, i) => {
          const checked = p > SCAN_AT[1] || beamX > u.o.x;
          const near = Math.max(0, 1 - Math.abs(beamX - u.o.x) / (u.o.w / 2 + 1.5)) * beamOn;
          let result: Result | null = checked && p > SCAN_AT[0] ? u.o.result : null;
          if (u.o.mark === W2.mark && fixT > 0.45) result = "pass";
          // Step 1: each opening lights indigo for a moment as it's entered (its tag appears with it).
          const a = PLACE[0] + i * 0.045 + 0.06;
          const entered = isReduced ? 0 : window4(p, a, a + 0.02, a + 0.06, a + 0.1);
          // Colour by state, blended and never switched: warm interior light (dusk) → indigo while
          // entered or scanned → the result.
          const resultCol = result === "pass" ? colPass : result === "fail" ? colFail : colWarm;
          tmpCol.copy(resultCol).lerp(colScan, clamp(Math.max(near * 1.4, entered)));
          const k = isReduced ? 1 : 0.16;
          u.col.lerp(tmpCol, k);
          u.glow += (Math.max(near, entered * 0.7, result ? 1 : 0.22) - u.glow) * k;
          u.glassGlow += (Math.max(near * 0.8, entered * 0.5, result ? 0.42 : 0.55) - u.glassGlow) * k;
          u.frameMat.emissive.copy(u.col);
          u.frameMat.emissiveIntensity = u.glow * 1.25;
          u.halo.color.copy(u.col);
          u.halo.opacity = u.glow * 0.6; // softer, so the stucco around an opening isn't washed white
          u.glass.emissive.copy(u.col);
          u.glass.emissiveIntensity = u.glassGlow;
        });

        // camera: three-quarter view, then in close on W2, then back out to admire the fixed job
        const heroShift = 1 - seg(p, 0, 0.12);
        const focus = ease(seg(p, FOCUS[0], FOCUS[0] + 0.08)) * (1 - ease(seg(p, FIX[0] + 0.04, FIX[1])));
        let az = lerp(-0.55, -0.16, ease(seg(p, 0, 0.34))) + lerp(0, 0.28, ease(seg(p, FIX[0], 1))); // moves only with scroll: no idle drift, no pointer parallax
        az = lerp(az, -0.1, focus);
        // Desktop hero: the camera sits a little further back so the house clears the copy column.
        // Narrower desktop windows (closer to square) leave less room beside the copy: pull back further.
        const squareish = narrow ? 0 : clamp((1.7 - size.w / size.h) / 0.5) * 0.5 * heroShift;
        let radius = lerp(lerp(58, 70, heroShift), 31, focus) * (narrow ? lerp(1.9, 2.5, heroShift) : 1 + squareish);
        if (narrow) radius = lerp(radius, radius * 0.72, focus);
        target.set(0, 5.5, 0);
        // Desktop: the house stays right of the copy column the whole way. Phone: low under the
        // hero copy, then up above the caption card.
        // On the hero screen the house sits wholly right of the headline (white text on white stucco
        // was unreadable); during the story it moves back toward the middle.
        if (!narrow) target.x = lerp(-6.5, -19, heroShift);
        else target.y = lerp(1.5, 22, heroShift);
        // Close-up: W2 sits right of centre on desktop (the caption is on the left), centred on phones.
        target.lerp(tmp.set(narrow ? W2.x : W2.x - 5.5, W2.sill + W2.h / 2 + (narrow ? -2.4 : 0), FRONT), focus);
        // Phones look from lower on the hero screen, so the roof reads against the night sky.
        const elevation = lerp(narrow ? lerp(0.3, 0.17, heroShift) : 0.3, 0.16, focus);
        camera.position.set(target.x + Math.sin(az) * radius, target.y + radius * elevation, target.z + Math.cos(az) * radius);
        camera.lookAt(target);
        // Phone hero: slide the whole picture down into the empty band under the copy (the camera
        // moving would also move what it looks at, so shift the image instead), easing out on scroll.
        const drop = narrow ? Math.round(size.h * 0.14 * heroShift) : 0;
        // Desktop hero: measure where the house's left edge lands and slide the picture right until it
        // clears the copy column, whatever the window width (light copy over white stucco is unreadable).
        let shiftX = 0;
        if (!narrow && heroShift > 0 && size.copyRight > 0) {
          camera.clearViewOffset();
          camera.updateMatrixWorld();
          let left = Infinity;
          for (const [x, y, z] of HOUSE_CORNERS) {
            tmp.set(x, y, z).project(camera);
            left = Math.min(left, ((tmp.x + 1) / 2) * size.w);
          }
          shiftX = Math.max(0, size.copyRight + 56 - left) * heroShift;
        }
        if (drop > 0 || shiftX > 0.5) camera.setViewOffset(size.w, size.h, -shiftX, -drop, size.w, size.h);
        else camera.clearViewOffset();
        // Fog fades only the ground beyond the house. Tied to the camera's distance, because on phones
        // the camera sits far enough back that a fixed fog swallowed the house itself (the "dim grey box").
        fog.near = radius + 25;
        fog.far = radius + 110;

        renderer.render(scene, camera);

        // DOM overlays follow the 3D points
        units.forEach((u, i) => {
          const el = tagRefs.current[i];
          if (!el) return;
          tmp.set(u.o.x, u.o.sill + u.o.h + 0.95, FRONT + 0.3);
          tmp.y += u.g.position.y - u.o.sill;
          tmp.z += u.g.position.z - (FRONT - 0.42);
          tmp.project(camera);
          const shown = isReduced ? 1 : seg(p, PLACE[0] + i * 0.045 + 0.06, PLACE[0] + i * 0.045 + 0.1);
          el.style.transform = `translate(${((tmp.x + 1) / 2) * size.w}px, ${((1 - tmp.y) / 2) * size.h}px) translate(-50%, -50%)`;
          el.style.opacity = String(shown);
        });
        // Callouts pinned to W2, kept fully on screen. "side": right of W2 (desktop) or below it (phone);
        // "above": over W2's tag, so it never covers another opening.
        const anchor = (el: HTMLDivElement | null, o: number, place: "side" | "above") => {
          if (!el) return;
          el.style.opacity = String(o);
          el.style.visibility = o > 0.01 ? "visible" : "hidden";
          if (o <= 0.01) return;
          const cw = el.offsetWidth;
          const ch = el.offsetHeight;
          if (place === "above") tmp.set(W2.x, W2.sill + W2.h + 2.2, FRONT + 0.3);
          else if (narrow) tmp.set(W2.x, W2.sill - 0.4, FRONT + 0.3);
          else tmp.set(W2.x + W2.w / 2 + 0.4, W2.sill + W2.h / 2, FRONT + 0.3);
          tmp.project(camera);
          const x = ((tmp.x + 1) / 2) * size.w;
          const y = ((1 - tmp.y) / 2) * size.h;
          let left = place === "side" && !narrow ? x + 14 : x - cw / 2;
          let top = place === "above" ? y - ch - 8 : narrow ? y + 12 : y - ch / 2;
          left = clamp(left, 16, size.w - cw - 16);
          top = clamp(top, 16, size.h - ch - 16);
          el.style.transform = `translate(${left}px, ${top}px)`;
        };
        // Each callout is fully gone before the camera moves and appears only once it has settled,
        // so no half-faded card ever slides across the moving windows.
        anchor(failRef.current, isReduced ? 1 : window4(p, FOCUS[0] + 0.04, FOCUS[0] + 0.07, FIX[0] - 0.01, FIX[0] + 0.01), "side");
        anchor(passRef.current, isReduced ? 0 : seg(p, FIX[1], FIX[1] + 0.03), "above");

        // hero copy and step captions
        if (heroRef.current) {
          const o = isReduced ? 1 : 1 - seg(p, 0.03, 0.08);
          heroRef.current.style.opacity = String(o);
          if (heroScrimRef.current) heroScrimRef.current.style.opacity = String(o);
          heroRef.current.style.transform = `translateY(${(1 - o) * -24}px)`;
          heroRef.current.style.pointerEvents = o > 0.5 ? "auto" : "none";
          heroRef.current.style.visibility = o > 0.01 ? "visible" : "hidden";
        }
        captions.forEach((c, i) => {
          const el = capRefs.current[i];
          if (!el) return;
          const o = isReduced ? 0 : window4(p, c.range[0], c.range[1], c.range[2], c.range[3]);
          el.style.opacity = String(o);
          el.style.transform = `translateY(${(1 - o) * 16}px)`;
          el.style.visibility = o > 0.01 ? "visible" : "hidden";
        });
      };

      const loop = (now: number) => {
        if (visible || now - start < 2000) frame(now);
        raf = requestAnimationFrame(loop);
      };
      if (isReduced) {
        frame(performance.now());
        ro.disconnect();
        const ro2 = new ResizeObserver(() => {
          resize();
          frame(performance.now());
        });
        ro2.observe(stage);
        cleanup = () => ro2.disconnect();
      } else {
        raf = requestAnimationFrame(loop);
      }

      const prevCleanup = cleanup;
      cleanup = () => {
        prevCleanup();
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        scene.traverse((obj) => {
          const m = obj as T.Mesh;
          if (m.geometry) m.geometry.dispose();
          const mat = m.material as T.Material | T.Material[] | undefined;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        });
        glowTex.dispose();
        beamTex.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, []);

  return (
    <>
      <div ref={wrapRef} id="how" className={still ? "relative" : "relative h-[380vh]"}>
        {/* "How it works" lands on step 1, not on the hero (p ≈ 0.08 of the scroll) */}
        <span id="how-steps" aria-hidden="true" className={still ? "absolute top-full" : "absolute top-[6%]"} />
        <div ref={stageRef} className={still ? "relative h-[100svh] min-h-[620px] overflow-hidden" : "sticky top-0 h-[100svh] min-h-[560px] overflow-hidden"}>
          {/* 3D canvas, or the ink drawing when WebGL isn't available */}
          <div ref={canvasHostRef} className="absolute inset-0">
            {noGl ? (
              <div className="absolute inset-x-0 bottom-0 px-4 sm:left-[38%] sm:px-8" style={{ ["--ink" as string]: "#e6ebf2", ["--ink-3" as string]: "#8b97a8", ["--surface" as string]: "#0b1422" }}>
                <PlanElevation />
              </div>
            ) : null}
          </div>
          {/* legibility: navy behind the text, fading into the scene */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(11_20_34_/_0.9)_0%,rgb(11_20_34_/_0.5)_30%,rgb(11_20_34_/_0)_48%)] md:bg-[linear-gradient(90deg,rgb(11_20_34_/_0.96)_0%,rgb(11_20_34_/_0.92)_36%,rgb(11_20_34_/_0.6)_48%,rgb(11_20_34_/_0)_62%)]" />

          {/* hero only (fades with the copy): solid navy behind the copy column, ending at its edge */}
          <div ref={heroScrimRef} aria-hidden="true" className="hero-scrim pointer-events-none absolute inset-0 hidden md:block" />

          {/* plan-sheet tags and the W2 callouts, pinned to the 3D openings */}
          {noGl ? null : (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              {OPENINGS.map((o, i) => (
                <div key={o.mark} ref={(el) => { tagRefs.current[i] = el; }} className="absolute top-0 left-0 opacity-0 will-change-transform">
                  <MarkTag mark={o.mark} type={o.kind === "door" ? "door" : ""} />
                </div>
              ))}
              <div ref={failRef} className="invisible absolute top-0 left-0 w-[240px] rounded-xl bg-surface p-3 text-left opacity-0 shadow-[0_18px_40px_-12px_rgb(0_0_0_/_0.6)]">
                <div className="flex items-center gap-2">
                  <MarkTag mark="W2" />
                  <span className="text-sm font-semibold text-fail-ink">Rated −70 psf, needs −72</span>
                </div>
                <p className="mt-1.5 text-xs leading-snug text-ink-2">Pick a rating row rated at least −72 psf, or add one from the NOA&apos;s table</p>
              </div>
              <div ref={passRef} className="invisible absolute top-0 left-0 w-[240px] rounded-xl bg-surface p-3 text-left opacity-0 shadow-[0_18px_40px_-12px_rgb(0_0_0_/_0.6)]">
                <div className="flex items-center gap-2">
                  <MarkTag mark="W2" />
                  <span className="text-sm font-semibold text-pass-ink">Rated −80 psf, needs −72</span>
                </div>
                <p className="mt-1.5 text-xs leading-snug text-ink-2">Every window and door passes</p>
              </div>
            </div>
          )}

          {/* hero copy */}
          <div className="relative mx-auto flex h-full max-w-[1200px] px-4 sm:px-8">
            <div ref={heroRef} className="flex w-full flex-col pt-[10vh] text-center md:max-w-[560px] md:justify-center md:pt-0 md:pb-[6vh] md:text-left">
              <h1 data-enter className="display text-[40px] leading-[1.04] tracking-[-0.02em] text-balance text-white sm:text-[60px] sm:tracking-[-0.03em]">
                Check every window against its NOA before the city does
              </h1>
              <p data-enter style={{ animationDelay: "90ms" }} className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pretty text-rail-ink sm:text-lg md:mx-0">
                PermitDo checks each window and door against its product approval and tells you what to fix before you file. For licensed contractors in Miami-Dade and Broward.
              </p>
              <div data-enter style={{ animationDelay: "180ms" }} className="mt-8 md:[&>div]:mx-0">
                <StartForm />
              </div>
              {/* say there's a story below, and give a way past it */}
              {still ? null : (
                <div data-enter style={{ animationDelay: "270ms" }} className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm md:justify-start">
                  <span className="inline-flex items-center gap-2 text-rail-ink">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
                    Scroll to watch it check a house
                  </span>
                  <a href="#answer-title" className="inline-flex min-h-11 items-center text-white underline underline-offset-4 hover:text-brand-light">Skip to the result</a>
                </div>
              )}
            </div>
          </div>

          {/* step captions */}
          {/* The steps for screen readers, always: the animated captions below only appear with scrolling. */}
          {still ? null : (
            <ol className="sr-only">
              {captions.map((c) => <li key={c.title}>{c.title}. {c.body}</li>)}
            </ol>
          )}
          {still ? null : (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="relative mx-auto h-full max-w-[1200px] px-4 sm:px-8">
                {captions.map((c, i) => (
                  <div
                    key={c.title}
                    ref={(el) => { capRefs.current[i] = el; }}
                    className="invisible absolute inset-x-4 bottom-[max(24px,4vh)] opacity-0 sm:inset-x-8 md:top-1/2 md:right-auto md:bottom-auto md:max-w-[420px] md:-translate-y-1/2"
                  >
                    <div className="rounded-2xl border border-white/10 bg-[#111c2e] p-5 md:border-0 md:bg-transparent md:p-0">
                      <span className="num text-sm font-medium text-rail-ink">Step {i + 1} of 4</span>
                      <h2 className="display mt-2 text-[30px] leading-[1.05] tracking-[-0.01em] text-white sm:text-[40px] sm:tracking-[-0.02em]">{c.title}</h2>
                      <p className="mt-3 text-[16px] leading-relaxed text-pretty text-rail-ink sm:text-[17px]">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* reduced motion: the story as a plain list instead of a scroll sequence */}
      {still ? (
        <ol className="mx-auto grid max-w-[1200px] gap-8 px-4 py-16 sm:px-8 md:grid-cols-2 lg:grid-cols-4">
          {captions.map((c, i) => (
            <li key={c.title}>
              <span className="num text-sm font-medium text-rail-ink">Step {i + 1} of 4</span>
              <h2 className="display mt-2 text-[26px] text-white">{c.title}</h2>
              <p className="mt-2 text-pretty text-rail-ink">{c.body}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}
