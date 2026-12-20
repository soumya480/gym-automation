import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Plate colour for each role (matches the CSS accent colours)
const ROLE_COLORS = { admin: 0x2858d6, trainer: 0x12875a, member: 0xe5452b };

/* ---------- procedural textures ---------- */
// Diagonal knurling for bar grips and dumbbell handles
function knurlTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#d8d8d8';
  g.lineWidth = 3;
  for (let i = -64; i < 128; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke();
    g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- geometry builders ---------- */
// A bumper plate lying with its axis along X. Lathe profile gives bevelled edges and a hub.
function plateGeometry(radius, thickness) {
  const h = thickness / 2;
  const hole = 0.07;
  const pts = [
    [hole, -h], [0.26, -h], [0.3, -h + 0.025], [radius - 0.05, -h + 0.025], [radius - 0.02, -h + 0.05],
    [radius, -h + 0.09], [radius, h - 0.09], [radius - 0.02, h - 0.05], [radius - 0.05, h - 0.025],
    [0.3, h - 0.025], [0.26, h], [hole, h],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

// Thin printed ring on a plate face (the white lettering band on real plates)
function ringGeometry(rIn, rOut, y) {
  const pts = [[rIn, y], [rIn, y + 0.006], [rOut, y + 0.006], [rOut, y]].map(([x, z]) => new THREE.Vector2(x, z));
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

function hexGeometry(radius, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 4, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2); // axis along X
  return geo;
}

export default function GymScene({ role, onReady, onFail }) {
  const host = useRef(null);
  const roleRef = useRef(role);
  roleRef.current = role;

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      if (onFail) onFail();
      return undefined;
    }
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    if ('environmentIntensity' in scene) scene.environmentIntensity = 0.85;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 0, 15);

    const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
    key.position.set(-5, 7, 8);
    scene.add(key);
    const rim = new THREE.PointLight(ROLE_COLORS[role], 90, 40, 1.6);
    rim.position.set(6, 2, -4);
    scene.add(rim);
    scene.add(new THREE.AmbientLight(0xffffff, 0.15));

    /* ---------- materials ---------- */
    const knurl = knurlTexture();
    const mats = {
      chrome: new THREE.MeshStandardMaterial({ color: 0xeef1f5, metalness: 1, roughness: 0.12 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xbfc5cd, metalness: 1, roughness: 0.3 }),
      grip: new THREE.MeshStandardMaterial({ color: 0xa9afb8, metalness: 1, roughness: 0.42, bumpMap: knurl, bumpScale: 1.6 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x23262c, metalness: 0.75, roughness: 0.48 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0, roughness: 0.88 }),
      print: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0, roughness: 0.6 }),
      roleSteel: new THREE.MeshPhysicalMaterial({ color: ROLE_COLORS[role], metalness: 0.2, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
      yellow: new THREE.MeshPhysicalMaterial({ color: 0xf2b705, metalness: 0.2, roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.35 }),
      white: new THREE.MeshPhysicalMaterial({ color: 0xe9ecef, metalness: 0.15, roughness: 0.45, clearcoat: 0.3 }),
    };
    knurl.repeat.set(10, 2);

    const toDispose = [knurl];
    const track = (o) => { toDispose.push(o); return o; };
    const mesh = (geo, mat) => new THREE.Mesh(track(geo), mat);

    /* ---------- barbell ---------- */
    const barbell = new THREE.Group();
    const bar = new THREE.Group();
    barbell.add(bar);
    const rot = (m, z) => { m.rotation.z = z; return m; }; // cylinders are Y-up; turn onto the X axis
    const shaft = rot(mesh(new THREE.CylinderGeometry(0.065, 0.065, 3.4, 40), mats.steel), Math.PI / 2);
    bar.add(shaft);
    const gripSection = rot(mesh(new THREE.CylinderGeometry(0.068, 0.068, 2.5, 48, 1), mats.grip), Math.PI / 2);
    bar.add(gripSection);
    [-1, 1].forEach((s) => {
      const shoulder = rot(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 40), mats.chrome), Math.PI / 2);
      shoulder.position.x = s * 1.7;
      bar.add(shoulder);
      const sleeve = rot(mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.1, 40), mats.chrome), Math.PI / 2);
      sleeve.position.x = s * 2.75;
      bar.add(sleeve);
      const cap = rot(mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.06, 40), mats.steel), s * -Math.PI / 2);
      cap.position.x = s * 3.8;
      bar.add(cap);

      // plate stack, innermost first (the role-coloured plate sits on the outside)
      const stack = [
        { t: 0.14, m: mats.white, r: 1 },
        { t: 0.2, m: mats.yellow, r: 1 },
        { t: 0.27, m: mats.roleSteel, r: 1 },
      ];
      let x = 1.85;
      stack.forEach((p) => {
        const plate = new THREE.Group();
        const body = mesh(plateGeometry(p.r, p.t), p.m);
        plate.add(body);
        [-1, 1].forEach((side) => {
          const ring = mesh(ringGeometry(p.r - 0.2, p.r - 0.14, (p.t / 2 - 0.025) * side), mats.print);
          if (side < 0) ring.rotation.z = Math.PI;
          plate.add(ring);
        });
        const hub = rot(mesh(new THREE.CylinderGeometry(0.12, 0.12, p.t + 0.03, 32), mats.iron), Math.PI / 2);
        plate.add(hub);
        plate.position.x = s * (x + p.t / 2);
        x += p.t + 0.012;
        bar.add(plate);
      });
      const collar = rot(mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 40), mats.iron), Math.PI / 2);
      collar.position.x = s * (x + 0.09);
      bar.add(collar);
      const collarCap = rot(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 32), mats.chrome), Math.PI / 2);
      collarCap.position.x = s * (x + 0.18);
      bar.add(collarCap);
    });
    scene.add(barbell);

    /* ---------- dumbbell builder ---------- */
    const makeDumbbell = (scale) => {
      const g = new THREE.Group();
      const handle = rot(mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.3, 32), mats.grip), Math.PI / 2);
      g.add(handle);
      [-1, 1].forEach((s) => {
        const head = mesh(hexGeometry(0.5, 0.6), mats.iron);
        head.position.x = s * 0.88;
        g.add(head);
        const collar = rot(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 32), mats.chrome), Math.PI / 2);
        collar.position.x = s * 0.55;
        g.add(collar);
        const endCap = rot(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 32), mats.chrome), Math.PI / 2);
        endCap.position.x = s * 1.22;
        g.add(endCap);
      });
      g.scale.setScalar(scale);
      return g;
    };
    const dumbbellA = makeDumbbell(0.9);
    const dumbbellB = makeDumbbell(0.62);
    scene.add(dumbbellA, dumbbellB);

    /* ---------- kettlebell ---------- */
    const kettlebell = new THREE.Group();
    const kbPivot = new THREE.Group(); // swings from the handle
    kbPivot.add(kettlebell);
    const body = mesh(new THREE.SphereGeometry(0.68, 64, 48), mats.iron);
    body.scale.set(1, 0.92, 1);
    kettlebell.add(body);
    const flat = mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.12, 40), mats.iron);
    flat.position.y = -0.6;
    kettlebell.add(flat);
    const handle = mesh(new THREE.TorusGeometry(0.4, 0.095, 24, 48, Math.PI * 1.08), mats.iron);
    handle.rotation.z = Math.PI / 2 - (Math.PI * 1.08) / 2 + 0.0;
    handle.position.y = 0.62;
    kettlebell.add(handle);
    const badge = mesh(new THREE.CircleGeometry(0.2, 32), mats.print);
    badge.position.set(0, -0.02, 0.66);
    kettlebell.add(badge);
    kettlebell.position.y = -1.05; // pivot sits near the top of the handle
    scene.add(kbPivot);

    /* ---------- loose plate ---------- */
    const loose = new THREE.Group();
    const lp = mesh(plateGeometry(1, 0.26), mats.roleSteel);
    loose.add(lp);
    [-1, 1].forEach((side) => {
      const ring = mesh(ringGeometry(0.8, 0.86, (0.13 - 0.025) * side), mats.print);
      if (side < 0) ring.rotation.z = Math.PI;
      loose.add(ring);
    });
    scene.add(loose);

    /* ---------- layout (depends on the hero's shape) ---------- */
    const base = {
      barbell: new THREE.Vector3(), dA: new THREE.Vector3(), dB: new THREE.Vector3(), kb: new THREE.Vector3(), loose: new THREE.Vector3(),
    };
    let barbellScale = 0.6; let aScale = 1; let bScale = 1; let kbScale = 1; let looseScale = 0.7;
    const layout = (w, h) => {
      const aspect = w / h;
      camera.aspect = aspect;
      if (aspect < 1.05) {
        // tall hero (desktop): equipment in the lower two thirds, text sits above
        camera.position.z = 15 / Math.min(1, aspect / 0.82);
        base.barbell.set(0.3, -1.45, 0); barbellScale = 0.72;
        base.dA.set(2.6, 1.3, -1.5); aScale = 0.9;
        base.dB.set(0.2, -4.0, -2); bScale = 0.9;
        base.kb.set(-2.3, -3.7, 1.2); kbScale = 1;
        base.loose.set(2.65, -3.9, 0.8); looseScale = 0.72;
      } else {
        // short wide hero (phones): a compact still life on the right, clear of the headline
        camera.position.z = 15;
        base.barbell.set(6.1, -0.9, 0); barbellScale = 0.7;
        base.dA.set(8.6, 2.9, -1); aScale = 0.6;
        base.dB.set(0, 0, -50); bScale = 0.001;
        base.kb.set(3.9, 2.4, 1); kbScale = 0.6;
        base.loose.set(8.7, -3.0, 0); looseScale = 0.55;
      }
      camera.updateProjectionMatrix();
    };
    const resize = () => {
      const w = el.clientWidth || 1;
      const h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      layout(w, h);
      if (reduceMotion) renderer.render(scene, camera);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    /* ---------- interaction & animation ---------- */
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const target = new THREE.Color(ROLE_COLORS[role]);
    const t0 = performance.now();
    let pausedFor = 0;
    let pausedAt = 0;
    const elapsed = () => (performance.now() - t0 - pausedFor) / 1000;
    const ease = (p) => 1 - (1 - p) ** 3;
    let raf = 0;
    let announced = false;

    const update = (t) => {
      const intro = reduceMotion ? 1 : ease(Math.min(1, t / 1.5));
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;

      target.setHex(ROLE_COLORS[roleRef.current]);
      mats.roleSteel.color.lerp(target, 0.08);
      rim.color.lerp(target, 0.08);

      const drift = reduceMotion ? 0 : 1;
      // barbell: a slow press, with a gentle turn so the light travels over the plates
      barbell.position.copy(base.barbell);
      barbell.position.y += Math.sin(t * 0.9) * 0.28 * drift - (1 - intro) * 4;
      barbell.rotation.set(0.12 + pointer.y * 0.05, -0.42 + Math.sin(t * 0.35) * 0.22 * drift + pointer.x * 0.18, 0.2);
      bar.rotation.x = t * 0.25 * drift;
      barbell.scale.setScalar(barbellScale * intro);

      dumbbellA.position.copy(base.dA);
      dumbbellA.position.y += Math.sin(t * 0.7 + 1) * 0.18 * drift - (1 - intro) * 5;
      dumbbellA.rotation.set(0.5 + Math.sin(t * 0.4) * 0.1 * drift, t * 0.35 * drift + 0.6 + pointer.x * 0.2, 0.35);
      dumbbellA.scale.setScalar(aScale * 0.9 * intro);

      dumbbellB.position.copy(base.dB);
      dumbbellB.position.y += Math.sin(t * 0.8 + 2) * 0.15 * drift - (1 - intro) * 5;
      dumbbellB.rotation.set(-0.4, -t * 0.3 * drift + 2.2, -0.5 + Math.sin(t * 0.5) * 0.08 * drift);
      dumbbellB.scale.setScalar(bScale * 0.62 * intro);

      kbPivot.position.copy(base.kb);
      kbPivot.position.y += 1.05 * kbScale - (1 - intro) * 6;
      kbPivot.rotation.z = Math.sin(t * 1.25) * 0.26 * drift;
      kbPivot.rotation.y = -0.5 + pointer.x * 0.25;
      kbPivot.scale.setScalar(kbScale * intro);

      loose.position.copy(base.loose);
      loose.position.y += Math.sin(t * 0.6 + 3) * 0.12 * drift - (1 - intro) * 6;
      loose.rotation.set(t * 0.18 * drift + 0.2, 0.6 + pointer.x * 0.15, -0.15);
      loose.scale.setScalar(looseScale * intro);

      camera.position.x = pointer.x * 0.35;
      camera.position.y = -pointer.y * 0.25;
      camera.lookAt(0, 0, 0);
    };

    const tick = () => {
      raf = requestAnimationFrame(tick);
      update(elapsed());
      renderer.render(scene, camera);
      if (!announced) {
        announced = true;
        if (onReady) onReady();
      }
    };

    if (reduceMotion) {
      update(0);
      renderer.render(scene, camera);
      if (onReady) onReady();
    } else {
      tick();
    }

    const onVisibility = () => {
      if (reduceMotion) return;
      if (document.hidden) {
        cancelAnimationFrame(raf);
        pausedAt = performance.now();
      } else {
        pausedFor += performance.now() - pausedAt;
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onMove);
      ro.disconnect();
      toDispose.forEach((o) => o.dispose && o.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
    // The scene is built once; the role colour is read from roleRef each frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={host} className="gym-scene" aria-hidden="true" />;
}
