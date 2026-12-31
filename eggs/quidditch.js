// ---------------------------------------------------------------------------
// 魁地奇球场 · 精雕金色飞贼 × 6 把 74 枝飞天扫帚 × 16 塔顶四院战旗 × 4 主看台院徽挂旗与 3D 体积彩烟
// Real Quidditch Pitch in world.gz: center (-244, 246), pitch floor Z ~ 56m,
// 16 surveyed spectator towers (z_top 89.6..94.4m) in oval ring around (-244, 246).
// Spells:
//   J · 飞来咒 Accio -> Snitch swoops right in front of YOUR CURRENT CAMERA VIEW + triggers 4-House smoke celebration!
//   T · 减震止速 Arresto Momentum -> Freezes Snitch & all 6 racing broomsticks mid-air!
// ---------------------------------------------------------------------------
(function () {
  window.__HOGWARTS_EGGS__ = window.__HOGWARTS_EGGS__ || {};

  function createQuidditchPitchEasterEgg(THREE, scene, uniforms) {
    const PITCH_X = -244.0;
    const PITCH_Y = 246.0;
    const PITCH_Z = 56.0;

    const root = new THREE.Object3D();
    scene.add(root);

    // 16 Real Surveyed Spectator Towers from world.gz (grouped into 4 House quadrants!)
    // House index: 0=Gryffindor (Crimson/Gold), 1=Slytherin (Emerald/Silver), 2=Ravenclaw (Sapphire/Bronze), 3=Hufflepuff (Canary/Black)
    const TOWERS = [
      // North quadrant (Ravenclaw) — exact spire-tip vertex coords & measured square face rotation from world.gz!
      { x: -235.92, y: 316.11, z: 94.44, h: 2, main: true,  rot: 0.3229 },
      { x: -215.58, y: 317.89, z: 94.13, h: 2, main: false },
      { x: -257.83, y: 303.78, z: 93.82, h: 2, main: false },
      { x: -277.96, y: 282.77, z: 94.13, h: 2, main: false },
      // West quadrant (Slytherin)
      { x: -301.39, y: 228.33, z: 91.93, h: 1, main: true,  rot: 1.4243 },
      { x: -293.26, y: 256.27, z: 92.55, h: 1, main: false },
      { x: -301.12, y: 203.19, z: 92.23, h: 1, main: false },
      { x: -292.48, y: 184.69, z: 92.55, h: 1, main: false },
      // South quadrant (Gryffindor)
      { x: -234.55, y: 189.74, z: 90.25, h: 0, main: true,  rot: 0.6968 },
      { x: -256.46, y: 177.41, z: 89.93, h: 0, main: false },
      { x: -276.80, y: 175.63, z: 89.62, h: 0, main: false },
      { x: -214.42, y: 210.75, z: 89.62, h: 0, main: false },
      // East quadrant (Hufflepuff)
      { x: -190.99, y: 265.19, z: 91.43, h: 3, main: true,  rot: 1.4566 },
      { x: -191.26, y: 290.33, z: 91.75, h: 3, main: false },
      { x: -199.12, y: 237.25, z: 91.12, h: 3, main: false },
      { x: -199.90, y: 308.83, z: 91.12, h: 3, main: false },
    ];

    // Separate banner colors (c1/c2) from PURE vivid smoke colors (s1/s2) so Red & Blue smoke NEVER turn yellow!
    const HOUSE_META = [
      { id: 'gryffindor', c1: [0.92, 0.16, 0.14], c2: [0.98, 0.76, 0.22], s1: [1.00, 0.08, 0.08], s2: [1.00, 0.26, 0.16], tex: 'assets/crest_gryffindor.jpg' },
      { id: 'slytherin',  c1: [0.12, 0.78, 0.40], c2: [0.76, 0.88, 0.96], s1: [0.06, 0.88, 0.36], s2: [0.32, 0.96, 0.64], tex: 'assets/crest_slytherin.jpg'  },
      { id: 'ravenclaw',  c1: [0.16, 0.48, 0.98], c2: [0.88, 0.64, 0.34], s1: [0.08, 0.38, 1.00], s2: [0.30, 0.72, 1.00], tex: 'assets/crest_ravenclaw.jpg'  },
      { id: 'hufflepuff', c1: [0.98, 0.78, 0.16], c2: [0.92, 0.54, 0.12], s1: [1.00, 0.80, 0.08], s2: [1.00, 0.62, 0.08], tex: 'assets/crest_hufflepuff.jpg' },
    ];

    // --- Pure BufferGeometry Helpers (strictly game.js THREE whitelist) ---
    function mergeBufferGeos(geos) {
      let tv = 0, ti = 0;
      for (const g of geos) {
        tv += g.attributes.position.count;
        ti += g.index ? g.index.count : g.attributes.position.count;
      }
      const pos = new Float32Array(tv * 3), norm = new Float32Array(tv * 3), uv = new Float32Array(tv * 2);
      const idx = new Uint32Array(ti);
      let vo = 0, io = 0;
      for (const g of geos) {
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vo * 3);
        norm.set(g.attributes.normal.array, vo * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
        if (g.index) {
          const gi = g.index.array;
          for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo;
          io += gi.length;
        } else {
          for (let k = 0; k < vc; k++) idx[io + k] = k + vo;
          io += vc;
        }
        vo += vc;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.setIndex(new THREE.BufferAttribute(idx, 1));
      return out;
    }

    function makeTubeAlongCurve(pts, radFn, radialSegs = 10, capEnds = true) {
      const n = pts.length;
      const p = [], u = [], idx = [];
      let prevSide = null;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const pt = pts[i];
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(n - 1, i + 1)];
        const tang = new THREE.Vector3().subVectors(next, prev).normalize();
        let side;
        if (!prevSide) {
          const ref = Math.abs(tang.z) < 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
          side = new THREE.Vector3().crossVectors(tang, ref).normalize();
        } else {
          side = prevSide.clone().addScaledVector(tang, -prevSide.dot(tang));
          if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
          side.normalize();
        }
        prevSide = side;
        const up = new THREE.Vector3().crossVectors(side, tang).normalize();
        const r = radFn(t);
        for (let j = 0; j <= radialSegs; j++) {
          const th = (j / radialSegs) * Math.PI * 2;
          const ca = Math.cos(th) * r, sa = Math.sin(th) * r;
          p.push(pt.x + side.x * ca + up.x * sa, pt.y + side.y * ca + up.y * sa, pt.z + side.z * ca + up.z * sa);
          u.push(j / radialSegs, t);
        }
      }
      const stride = radialSegs + 1;
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      if (capEnds) {
        for (const endIdx of [0, n - 1]) {
          const pt = pts[endIdx];
          const cIdx = p.length / 3;
          p.push(pt.x, pt.y, pt.z); u.push(0.5, endIdx === 0 ? 0 : 1);
          const ringStart = endIdx * stride;
          for (let j = 0; j < radialSegs; j++) {
            if (endIdx === 0) idx.push(cIdx, ringStart + j, ringStart + j + 1);
            else idx.push(cIdx, ringStart + j + 1, ringStart + j);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    function makeTorusRing(R, r, segs = 28, tubeSegs = 8, axis = 'y') {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        if (axis === 'y') pts.push(new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R));
        else pts.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0));
      }
      return makeTubeAlongCurve(pts, () => r, tubeSegs, false);
    }

    // --- 1. HERO GOLDEN SNITCH (Bloom-Safe Etched Antique Gold + High-Speed Silver Filigree Wings) ---
    const uSnitchTime = { value: 0 };
    const uFreeze = { value: 0 };

    function buildHeroGoldenSnitch() {
      const snitchRoot = new THREE.Object3D();
      const bodyGeo = new THREE.SphereGeometry(0.42, 32, 24);
      const goldMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uSnitchTime, uFreeze },
        vertexShader: `
          varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main() {
            vP = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uFreeze;
          varying vec3 vN; varying vec3 vV; varying vec3 vP;
          void main() {
            vec3 N = normalize(vN); vec3 V = normalize(vV);
            vec3 pn = normalize(vP);
            float lat = asin(clamp(pn.z, -1.0, 1.0));
            float lon = atan(pn.y, pn.x);
            float eqSeam = exp(-abs(lat) * 24.0);
            float swirl1 = abs(sin(lon * 3.0 + sin(lat * 4.5) * 2.2));
            float swirl2 = abs(cos(lon * 6.0 - lat * 5.0));
            float groove = smoothstep(0.06, 0.24, min(swirl1, swirl2)) * (1.0 - eqSeam * 0.55);

            vec3 L1 = normalize(vec3(0.55, -0.45, 0.70));
            vec3 L2 = normalize(vec3(-0.60, 0.50, 0.40));
            float nd1 = max(0.0, dot(N, L1));
            float nd2 = max(0.0, dot(N, L2));
            float sp1 = pow(max(0.0, dot(N, normalize(L1 + V))), 64.0);
            float fres = pow(1.0 - max(0.0, dot(N, V)), 2.8);

            vec3 base = mix(vec3(0.40, 0.25, 0.05), vec3(0.95, 0.74, 0.24), 0.35 + 0.65 * groove);
            vec3 col = base * (vec3(0.32, 0.28, 0.24) + vec3(0.95, 0.84, 0.60) * nd1 * 0.90 + vec3(0.48, 0.60, 0.86) * nd2 * 0.32)
                     + vec3(1.08, 0.96, 0.62) * sp1 * 0.88
                     + vec3(0.96, 0.78, 0.32) * fres * 0.42;
            col = mix(col, vec3(0.62, 0.86, 1.08), uFreeze * (0.20 + 0.50 * fres));
            // Bloom-safe soft shoulder (never blows out into a yellow lightbulb!)
            col = 1.0 - exp(-col * 1.05);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      snitchRoot.add(new THREE.Mesh(bodyGeo, goldMat));
      snitchRoot.add(new THREE.Mesh(makeTorusRing(0.425, 0.024, 28, 7, 'z'), goldMat));

      function buildSnitchWing(side) {
        const pivot = new THREE.Object3D();
        pivot.position.set(side * 0.36, -0.05, 0.08);
        const p = [], u = [], idx = [];
        const segs = 12;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const x = side * (t * 1.85);
          const sweepY = -Math.pow(t, 1.4) * 0.42 + Math.sin(t * Math.PI) * 0.14;
          const archZ  = Math.sin(t * Math.PI * 0.85) * 0.16;
          const chord  = Math.sin(Math.pow(t, 0.65) * Math.PI) * 0.44 + (1.0 - t) * 0.08;
          p.push(x, sweepY + chord * 0.32, archZ + chord * 0.18); u.push(t, 1.0);
          p.push(x, sweepY - chord * 0.68, archZ - chord * 0.14); u.push(t, 0.0);
        }
        for (let i = 0; i < segs; i++) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, b, c, b, d, c);
        }
        const wg = new THREE.BufferGeometry();
        wg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        wg.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
        wg.setIndex(idx);
        wg.computeVertexNormals();
        const wingMat = new THREE.ShaderMaterial({
          uniforms: { uTime: uSnitchTime, uFreeze },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
          fragmentShader: `
            uniform float uTime; uniform float uFreeze;
            varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main() {
              float spine = exp(-pow((vUv.y - 0.82) * 14.0, 2.0));
              float barbs = 0.55 + 0.45 * sin((vUv.x * 26.0 - vUv.y * 8.0) * 3.14159);
              float notch = smoothstep(0.02, 0.22, vUv.y + sin(vUv.x * 24.0) * 0.08);
              float tipFade = 1.0 - smoothstep(0.92, 1.0, vUv.x);
              float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
              float shimmer = 0.86 + 0.14 * sin(uTime * 18.0 + vUv.x * 10.0);
              vec3 col = mix(vec3(0.72, 0.80, 0.94), vec3(1.02, 0.94, 0.72), spine * 0.72 + fres * 0.40) * shimmer;
              col = mix(col, vec3(0.62, 0.88, 1.08), uFreeze * 0.45);
              float a = clamp((spine * 0.92 + barbs * 0.56 * notch) * tipFade * (0.72 + 0.28 * fres), 0.0, 0.92);
              if (a < 0.05) discard;
              gl_FragColor = vec4(col, a);
            }
          `,
        });
        pivot.add(new THREE.Mesh(wg, wingMat));
        pivot.add(new THREE.Mesh(makeTubeAlongCurve([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(side * 0.85, 0.06, 0.18),
          new THREE.Vector3(side * 1.78, -0.34, 0.06),
        ], t => 0.026 * (1.0 - 0.75 * t), 6), goldMat));
        return pivot;
      }

      const wingL = buildSnitchWing(-1);
      const wingR = buildSnitchWing(1);
      snitchRoot.add(wingL, wingR);

      // Delicate, Bloom-safe golden glint halo (crisp sparkle, never a blinding lightbulb!)
      const haloGeo = new THREE.BufferGeometry();
      haloGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const haloMat = new THREE.ShaderMaterial({
        uniforms: { pixels: uniforms.pixels },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `uniform float pixels; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(projectionMatrix[1][1]*pixels*1.85/max(1.5,-mv.z), 10.0, 56.0); }`,
        fragmentShader: `void main(){ vec2 q=gl_PointCoord-0.5; float r2=dot(q,q); float g=exp(-r2*26.0)*0.36+exp(-r2*8.0)*0.12; if(g<0.004) discard; gl_FragColor=vec4(vec3(0.95,0.78,0.34)*g, g); }`,
      });
      snitchRoot.add(new THREE.Points(haloGeo, haloMat));

      return { root: snitchRoot, wingL, wingR };
    }

    // --- 2. 6 RACING BROOMSTICKS (74-Twig Multi-Layered Firebolt & Nimbus 2000) ---
    function buildRacingBroomstick(style = 'firebolt') {
      const broom = new THREE.Object3D();
      const isFirebolt = style === 'firebolt';
      function makeWoodMat(hexA, hexB, specPow) {
        return new THREE.ShaderMaterial({
          uniforms: { uA: { value: new THREE.Color(hexA) }, uB: { value: new THREE.Color(hexB) }, uSp: { value: specPow } },
          vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-wp.xyz); gl_Position=projectionMatrix*viewMatrix*wp; }`,
          fragmentShader: `
            uniform vec3 uA; uniform vec3 uB; uniform float uSp;
            varying vec3 vN; varying vec3 vV; varying vec2 vUv;
            void main() {
              vec3 N = normalize(vN); vec3 V = normalize(vV);
              vec3 L = normalize(vec3(0.45, -0.5, 0.72));
              float grain = 0.5 + 0.5 * sin(vUv.x * 28.0 + sin(vUv.y * 22.0) * 1.4);
              vec3 base = mix(uA, uB, grain);
              float ndl = max(0.0, dot(N, L));
              float spec = pow(max(0.0, dot(N, normalize(L + V))), uSp);
              float fres = pow(1.0 - max(0.0, dot(N, V)), 2.8);
              vec3 col = base * (vec3(0.32, 0.38, 0.52) + vec3(0.75, 0.78, 0.88) * ndl) + vec3(0.95, 0.86, 0.65) * spec * 0.42 + vec3(0.35, 0.45, 0.62) * fres * 0.22;
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
      }
      const handleMat    = makeWoodMat(isFirebolt ? 0x4a2412 : 0x623418, isFirebolt ? 0x804422 : 0x9e5c2c, 64.0);
      const twigDarkMat  = makeWoodMat(isFirebolt ? 0x4a3118 : 0x5c3e1e, isFirebolt ? 0x734f28 : 0x8c6232, 14.0);
      const twigLightMat = makeWoodMat(isFirebolt ? 0x6b4b24 : 0x825d2d, isFirebolt ? 0xa87c40 : 0xc49652, 16.0);
      const brassMat     = makeWoodMat(0xba8e2e, 0xffe084, 76.0);

      const ctrl = [[0, -0.70, -0.02], [0, -0.05, 0.05], [0, 0.72, -0.03], [0, 1.52, 0.06], [0, 2.28, 0.14]];
      const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };
      const handlePts = [];
      for (let i = 0; i <= 16; i++) {
        const f = (i / 16) * (ctrl.length - 1), s = Math.min(ctrl.length - 2, Math.floor(f)), u = f - s;
        const a = ctrl[Math.max(0, s - 1)], b = ctrl[s], c = ctrl[s + 1], d = ctrl[Math.min(ctrl.length - 1, s + 2)];
        handlePts.push(new THREE.Vector3(cr(a[0], b[0], c[0], d[0], u), cr(a[1], b[1], c[1], d[1], u), cr(a[2], b[2], c[2], d[2], u)));
      }
      broom.add(new THREE.Mesh(makeTubeAlongCurve(handlePts, t => 0.052 * (1.0 - 0.42 * t) + Math.sin(t * Math.PI) * 0.010, 10), handleMat));

      // 74 Individual Layered Birch Twigs
      const innerTwigs = [], outerTwigs = [];
      const layers = [
        { count: 16, rBase: 0.035, rMid: 0.095, rTip: 0.048, lenMin: 1.55, lenMax: 1.72, rTwig: 0.019, target: innerTwigs },
        { count: 26, rBase: 0.048, rMid: 0.145, rTip: 0.088, lenMin: 1.48, lenMax: 1.68, rTwig: 0.016, target: innerTwigs },
        { count: 32, rBase: 0.058, rMid: 0.185, rTip: 0.125, lenMin: 1.38, lenMax: 1.64, rTwig: 0.013, target: outerTwigs },
      ];
      let seed = isFirebolt ? 1337 : 4242;
      const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      for (const ly of layers) {
        for (let i = 0; i < ly.count; i++) {
          const a0 = (i / ly.count) * Math.PI * 2 + (rng() - 0.5) * 0.18;
          const aMid = a0 + (rng() - 0.5) * 0.14, aTip = aMid + (rng() - 0.5) * 0.16;
          const len = ly.lenMin + rng() * (ly.lenMax - ly.lenMin), y0 = -0.58 - rng() * 0.06;
          const rB = ly.rBase * (0.9 + rng() * 0.2), rM = ly.rMid * (0.88 + rng() * 0.24), rT = ly.rTip * (0.82 + rng() * 0.36);
          const pts = [
            new THREE.Vector3(Math.cos(a0) * rB, y0, -0.02 + Math.sin(a0) * rB),
            new THREE.Vector3(Math.cos(a0) * (rB * 0.55 + rM * 0.45), y0 - len * 0.22, -0.025 + Math.sin(a0) * (rB * 0.55 + rM * 0.45)),
            new THREE.Vector3(Math.cos(aMid) * rM, y0 - len * 0.52, -0.035 + Math.sin(aMid) * rM),
            new THREE.Vector3(Math.cos(aTip) * (rM * 0.45 + rT * 0.55), y0 - len * 0.80, -0.045 + Math.sin(aTip) * (rM * 0.45 + rT * 0.55)),
            new THREE.Vector3(Math.cos(aTip) * rT, y0 - len, -0.05 + Math.sin(aTip) * rT),
          ];
          ly.target.push(makeTubeAlongCurve(pts, t => ly.rTwig * (1.0 - 0.58 * t), 5, true));
        }
      }
      broom.add(new THREE.Mesh(mergeBufferGeos(innerTwigs), twigDarkMat));
      broom.add(new THREE.Mesh(mergeBufferGeos(outerTwigs), twigLightMat));

      const brassGeos = [
        makeTorusRing(0.072, 0.017, 18, 6, 'y').translate(0, -0.65, -0.02),
        makeTorusRing(0.118, 0.016, 18, 6, 'y').translate(0, -0.88, -0.026),
        makeTubeAlongCurve([
          new THREE.Vector3(0, -0.58, -0.04), new THREE.Vector3(0.13, -0.55, -0.25),
          new THREE.Vector3(0, -0.52, -0.33), new THREE.Vector3(-0.13, -0.55, -0.25), new THREE.Vector3(0, -0.58, -0.04),
        ], () => 0.011, 5, false),
      ];
      broom.add(new THREE.Mesh(mergeBufferGeos(brassGeos), brassMat));
      return broom;
    }

    // --- 3. 4 GRAND 4-SIDED BILLOWING HOUSE CREST TOWER WRAPS + ROOF-BASE 3D VOLUMETRIC COLORED SMOKE ---
    // Exact world.gz tower profile measured across all 4 cardinal towers:
    //   dz = -8.4m  : pyramidal roof peak (where roof meets flagpole -> smoke cauldron emitter sits cleanly here!)
    //   dz = -14.4m : roof eaves / balcony top
    //   dz = -18.4m : balcony floor / top of tapered 4-sided tower shaft (r_corner ~ 4.50m -> face dist ~ 3.18m)
    //   dz = -28.6m : bleacher top / bottom of tower shaft (r_corner ~ 4.95m -> face dist ~ 3.50m)
    const uBannerTime = { value: 0 };

    // Tapered 4-sided full-shaft cloth wrap geometry (10.6m tall, wraps cleanly 0.45m OUTSIDE all 4 tower faces -> ZERO clipping!)
    function makeFourSidedTowerWrapGeo() {
      const segsH = 12, segsW = 6;
      const topHalf = 3.65, botHalf = 3.95, hLen = 10.6;
      const p = [], u = [], idx = [];
      // 4 faces: Front (+Y), Right (+X), Back (-Y), Left (-X)
      const faceAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      let vOff = 0;
      for (const ang of faceAngles) {
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let iz = 0; iz <= segsH; iz++) {
          const tz = iz / segsH; // 0 = top under balcony, 1 = bottom hem above bleachers
          const z = -tz * hLen;
          const hw = topHalf + (botHalf - topHalf) * tz;
          for (let ix = 0; ix <= segsW; ix++) {
            const tx = ix / segsW;
            const lx = (tx - 0.5) * 2.0 * hw;
            const ly = hw;
            // Rotate (lx, ly) by ang around Z
            const rx = lx * ca - ly * sa;
            const ry = lx * sa + ly * ca;
            p.push(rx, ry, z);
            u.push(tx, 1.0 - tz);
          }
        }
        const stride = segsW + 1;
        for (let iz = 0; iz < segsH; iz++) {
          for (let ix = 0; ix < segsW; ix++) {
            const a = vOff + iz * stride + ix, b = a + 1, c = vOff + (iz + 1) * stride + ix, d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }
        vOff += (segsH + 1) * stride;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }
    const towerWrapGeo = makeFourSidedTowerWrapGeo();

    // Load 4 high-res House crest textures via whitelist-safe CanvasTexture + Image
    const crestTextures = HOUSE_META.map(hm => {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = `rgb(${Math.round(hm.c1[0]*120)},${Math.round(hm.c1[1]*120)},${Math.round(hm.c1[2]*120)})`;
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(cv);
      tex.anisotropy = 4;
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 256, 256);
        tex.needsUpdate = true;
      };
      img.src = hm.tex;
      return tex;
    });

    // 3D Volumetric FBM Smoke Plume Geometry (28m tall billowing stadium smoke rising cleanly from roof peak!)
    const uPlumeBoost = { value: 0 };
    const plumeGeo = makeTubeAlongCurve([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 5.5),
      new THREE.Vector3(0, 0, 12.5),
      new THREE.Vector3(0, 0, 21.0),
      new THREE.Vector3(0, 0, 30.0),
    ], t => 1.35 + Math.pow(t, 0.85) * 5.2, 20, false);

    for (let ti = 0; ti < TOWERS.length; ti++) {
      const tw = TOWERS[ti];
      if (!tw.main) continue;
      const hm = HOUSE_META[tw.h];

      // A. Grand 4-Sided Billowing House Crest Tapestry aligned 100% PARALLEL to the real square tower shaft!
      const wrapMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: uBannerTime,
          uMap: { value: crestTextures[tw.h] },
          uC1: { value: new THREE.Color(...hm.c1) },
          uC2: { value: new THREE.Color(...hm.c2) },
          uSeed: { value: tw.h * 2.3 },
        },
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime; uniform float uSeed;
          varying vec2 vUv;
          varying vec3 vN;
          void main() {
            vUv = uv;
            vec3 p = position;
            float hang = 1.0 - uv.y; // 0 locked under balcony eaves, 1 gentle billow at bottom hem
            float wave = sin(uTime * 2.2 - hang * 3.8 + (p.x + p.y) * 0.45 + uSeed) * 0.24 * hang * hang;
            vec2 outDir = normalize(p.xy + vec2(0.0001));
            p.xy += outDir * (0.04 + wave);
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform vec3 uC1; uniform vec3 uC2;
          varying vec2 vUv;
          varying vec3 vN;
          void main() {
            // Classic Hogwarts Quidditch house drape: rich house color + vertical gold trim + centered high-res Crest!
            float bX = smoothstep(0.05, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 0.95, vUv.x));
            float bY = smoothstep(0.04, 0.07, vUv.y) * (1.0 - smoothstep(0.94, 0.97, vUv.y));
            float stripe = step(0.14, vUv.x) * (1.0 - step(0.86, vUv.x));
            vec3 baseField = mix(uC2 * 0.72, uC1 * 0.46, stripe);
            vec3 cloth = mix(uC2 * 0.88, baseField, bX * bY);

            // Centered House Crest on the upper-middle of each face
            vec2 cUv = vec2((vUv.x - 0.16) / 0.68, (vUv.y - 0.28) / 0.50);
            if (cUv.x >= 0.0 && cUv.x <= 1.0 && cUv.y >= 0.0 && cUv.y <= 1.0) {
              vec3 tex = texture2D(uMap, cUv).rgb;
              float vig = smoothstep(0.0, 0.08, cUv.x) * (1.0 - smoothstep(0.92, 1.0, cUv.x))
                        * smoothstep(0.0, 0.08, cUv.y) * (1.0 - smoothstep(0.92, 1.0, cUv.y));
              cloth = mix(cloth, tex * 0.86, vig);
            }
            float ndl = 0.58 + 0.42 * max(0.0, dot(normalize(vN), normalize(vec3(0.45, -0.5, 0.7))));
            float fold = 0.86 + 0.14 * sin(vUv.y * 12.0 + vUv.x * 6.0);
            vec3 col = 1.0 - exp(-cloth * ndl * fold * 1.05);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const wrap = new THREE.Mesh(towerWrapGeo, wrapMat);
      wrap.position.set(tw.x, tw.y, tw.z - 18.4);
      // Exact measured face normal angle from world.gz corner posts (0° offset from real tower walls!)
      wrap.rotation.z = tw.rot;
      root.add(wrap);

      // B. 3D Volumetric FBM Pure-House-Color Smoke Plumes rising cleanly from the Tower Roof Peak!
      for (let layer = 0; layer < 2; layer++) {
        const pMat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: uBannerTime,
            uBoost: uPlumeBoost,
            uCol1: { value: new THREE.Color(...hm.s1) },
            uCol2: { value: new THREE.Color(...hm.s2) },
            uSeed: { value: tw.h * 3.7 + layer * 1.9 },
            uLayer: { value: layer },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: layer === 0 ? THREE.NormalBlending : THREE.AdditiveBlending,
          vertexShader: `
            uniform float uTime; uniform float uBoost; uniform float uSeed; uniform float uLayer;
            varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main() {
              vUv = uv;
              vec3 p = position;
              float h = uv.y;
              p.z *= (1.0 + uBoost * 0.50);
              p.xy *= (1.0 + uLayer * 0.22 + uBoost * 0.22 * h);
              float sway = h * h * (2.2 + uBoost * 1.2);
              p.x += sin(uTime * 1.1 + h * 3.0 + uSeed) * sway;
              p.y += cos(uTime * 0.9 + h * 2.6 + uSeed * 1.3) * sway;
              vec4 wp = modelMatrix * vec4(p, 1.0);
              vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - wp.xyz);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform float uTime; uniform float uBoost; uniform vec3 uCol1; uniform vec3 uCol2; uniform float uSeed; uniform float uLayer;
            varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            float hash2(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.5); return fract(p.x*p.y); }
            float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
            float fbm(vec2 p){ float v=0.0,a=0.52; for(int k=0;k<4;k++){ v+=a*noise2(p); p*=2.06; a*=0.5; } return v; }
            void main() {
              float h = vUv.y;
              float ang = vUv.x * 6.28318;
              vec2 flow = vec2(cos(ang) * 1.35 + sin(ang) * 0.65, h * 3.8 - uTime * (0.95 + uBoost * 0.55));
              float n1 = fbm(flow * 1.4 + uSeed);
              float n2 = fbm(flow * 2.8 - vec2(uTime * 0.35, uTime * 1.45) + uSeed * 2.1);
              float billow = smoothstep(0.24, 0.78, n1 * 0.62 + n2 * 0.38);
              float baseIn = smoothstep(0.0, 0.14, h);
              float topOut = pow(clamp(1.0 - h, 0.0, 1.0), 1.35);
              float edgeSoft = pow(abs(dot(normalize(vN), normalize(vV))), 1.15);
              vec3 col = mix(uCol1, uCol2, clamp(n2 * 0.72 + (1.0 - h) * 0.30, 0.0, 1.0));
              float intensity = (0.58 + uBoost * 0.45) * (uLayer > 0.5 ? 0.65 : 0.92);
              float a = billow * baseIn * topOut * edgeSoft * (uLayer > 0.5 ? 0.45 : 0.62) * (0.85 + uBoost * 0.35);
              if (a < 0.008) discard;
              gl_FragColor = vec4(col * intensity, clamp(a, 0.0, 0.80));
            }
          `,
        });
        const plume = new THREE.Mesh(plumeGeo, pMat);
        plume.position.set(tw.x, tw.y, tw.z - 8.5);
        plume.renderOrder = 4 + layer;
        root.add(plume);
      }
    }

    // --- 4. GOLDEN SNITCH STARLIGHT TRAIL + CELEBRATION SPARKS ---
    const TRAIL_N = 90;
    const tPos = new Float32Array(TRAIL_N * 3), tAge = new Float32Array(TRAIL_N);
    for (let i = 0; i < TRAIL_N; i++) tAge[i] = 1.0;
    let tCur = 0;
    const tGeo = new THREE.BufferGeometry();
    const tPosAttr = new THREE.BufferAttribute(tPos, 3);
    const tAgeAttr = new THREE.BufferAttribute(tAge, 1);
    tGeo.setAttribute('position', tPosAttr);
    tGeo.setAttribute('aAge', tAgeAttr);
    const tMat = new THREE.ShaderMaterial({
      uniforms: { pixels: uniforms.pixels },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAge; uniform float pixels; varying float vAge;
        void main() {
          vAge = aAge;
          if (aAge >= 0.995) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 1.0; return; }
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.36 * (1.0 - aAge * 0.65) / max(1.0, -mv.z), 2.0, 18.0);
        }
      `,
      fragmentShader: `
        varying float vAge;
        void main() {
          if (vAge >= 0.995) discard;
          vec2 q = gl_PointCoord - 0.5;
          float g = exp(-dot(q, q) * 18.0);
          float a = g * pow(clamp(1.0 - vAge, 0.0, 1.0), 1.4) * 0.72;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vec3(1.02, 0.82, 0.34) * a, a);
        }
      `,
    });
    const trailPoints = new THREE.Points(tGeo, tMat);
    trailPoints.frustumCulled = false;
    trailPoints.renderOrder = 7;
    root.add(trailPoints);

    // Assemble Hero Snitch & 6 Racing Broomsticks
    const snitch = buildHeroGoldenSnitch();
    root.add(snitch.root);

    const brooms = [];
    // 6 Racing Broomsticks with randomized multi-harmonic Lissajous + diving/banking flight trajectories!
    const BROOM_CFG = [
      { style: 'firebolt', rx: 30, ry: 44, z0: 76.0, ampZ: 7.0, spd: 0.44, ph: 0.2,  dir:  1, hx: 1.7, hy: 1.3, hz: 2.3, r2x: 8.5, r2y: 9.0, sMod: 0.28 },
      { style: 'nimbus',   rx: 24, ry: 38, z0: 82.0, ampZ: 8.0, spd: 0.52, ph: 1.9,  dir: -1, hx: 2.1, hy: 1.6, hz: 1.9, r2x: 7.0, r2y: 8.0, sMod: 0.32 },
      { style: 'firebolt', rx: 33, ry: 48, z0: 73.0, ampZ: 6.5, spd: 0.40, ph: 3.1,  dir:  1, hx: 1.5, hy: 2.2, hz: 2.7, r2x: 9.0, r2y: 7.5, sMod: 0.24 },
      { style: 'nimbus',   rx: 20, ry: 32, z0: 86.0, ampZ: 7.5, spd: 0.58, ph: 4.4,  dir:  1, hx: 2.4, hy: 1.4, hz: 2.1, r2x: 6.5, r2y: 8.5, sMod: 0.35 },
      { style: 'firebolt', rx: 27, ry: 41, z0: 79.0, ampZ: 6.8, spd: 0.49, ph: 5.5,  dir: -1, hx: 1.8, hy: 2.5, hz: 1.7, r2x: 8.0, r2y: 7.0, sMod: 0.30 },
      { style: 'nimbus',   rx: 31, ry: 45, z0: 84.0, ampZ: 7.2, spd: 0.43, ph: 0.95, dir: -1, hx: 2.2, hy: 1.8, hz: 2.5, r2x: 7.5, r2y: 9.5, sMod: 0.26 },
    ];
    for (const bc of BROOM_CFG) {
      const b = buildRacingBroomstick(bc.style);
      // Larger 2.85x scale so the racing Firebolts read boldly against the giant 120m Quidditch Pitch & dwarfed Snitch!
      b.scale.setScalar(2.85);
      root.add(b);
      brooms.push({ obj: b, cfg: bc });
    }

    // --- State Machine ---
    let summoned = false;
    let frozen = false;
    let simTime = 0;
    let prevClock = -1;
    let celebrationEnd = -10;
    let lastCamPos = new THREE.Vector3(PITCH_X, PITCH_Y, 94);
    let lastCamFwd = new THREE.Vector3(0, -1, 0);

    function isNear(camPos) {
      if (!camPos) return false;
      // Covers both the Quidditch Pitch spawn (-287.85, 459.6, 156) (~218m from pitch center!) and flying inside the stadium!
      return Math.hypot(camPos.x - PITCH_X, camPos.y - PITCH_Y) < 260 && camPos.z > 48;
    }

    function triggerAccio() {
      summoned = !summoned;
      if (summoned) {
        frozen = false;
        celebrationEnd = simTime + 9.0;
        return true;
      }
      return false;
    }

    function triggerFreeze() {
      frozen = !frozen;
      return frozen;
    }

    function evalSnitchRoam(t) {
      return new THREE.Vector3(
        PITCH_X + Math.sin(t * 0.85) * 24.0 + Math.cos(t * 1.95) * 6.5,
        PITCH_Y + Math.cos(t * 0.68) * 36.0 + Math.sin(t * 1.65) * 7.0,
        79.0 + Math.sin(t * 1.45) * 6.5 + Math.cos(t * 2.8) * 2.2
      );
    }
    snitch.root.position.copy(evalSnitchRoam(0));

    const tmpTarget = new THREE.Vector3();
    const tmpPrev = new THREE.Vector3();
    const tmpB0 = new THREE.Vector3();
    const tmpB1 = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();

    function update(clock, camPos, camForward, reflecting, enabled) {
      const near = enabled && isNear(camPos);
      const vis = enabled && !reflecting && camPos && Math.hypot(camPos.x - PITCH_X, camPos.y - PITCH_Y) < 340;
      root.visible = !!vis;
      if (!vis) return false;

      if (camPos) lastCamPos.copy(camPos);
      if (camForward) lastCamFwd.copy(camForward).normalize();

      const dt = prevClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.002, clock - prevClock));
      prevClock = clock;

      const targetFreeze = frozen ? 1.0 : 0.0;
      uFreeze.value += (targetFreeze - uFreeze.value) * Math.min(1, dt * 7.0);
      const timeScale = 1.0 - uFreeze.value;
      simTime += dt * timeScale;
      uSnitchTime.value = simTime;
      uBannerTime.value = clock; // flags & smoke keep flowing gently in the wind

      const celeb = simTime < celebrationEnd ? 1.0 : 0.0;
      uPlumeBoost.value += (celeb - uPlumeBoost.value) * Math.min(1, dt * 3.0);

      // 1. Hero Golden Snitch: dynamic Accio swoop right in front of YOUR CURRENT CAMERA VIEW!
      if (summoned) {
        tmpTarget.copy(lastCamPos).addScaledVector(lastCamFwd, 3.8);
        tmpTarget.x += Math.sin(simTime * 2.4) * 0.22;
        tmpTarget.y += Math.cos(simTime * 1.9) * 0.20;
        tmpTarget.z += Math.sin(simTime * 3.1) * 0.18;
      } else {
        tmpTarget.copy(evalSnitchRoam(simTime));
      }
      tmpPrev.copy(snitch.root.position);
      const lerpRate = Math.min(1, dt * (summoned ? 5.2 : 6.0) * (0.15 + 0.85 * timeScale));
      snitch.root.position.lerp(tmpTarget, lerpRate);
      // Delicate jewel-like Golden Snitch scale (0.56x up close on Accio, 1.05x roaming -> true Snitch vs Broom proportion!)
      const desiredScale = summoned ? 0.56 : 1.05;
      const curScale = snitch.root.scale.x + (desiredScale - snitch.root.scale.x) * Math.min(1, dt * 5.0);
      snitch.root.scale.setScalar(curScale);

      if (summoned) {
        const yawToCam = Math.atan2(lastCamPos.y - snitch.root.position.y, lastCamPos.x - snitch.root.position.x) - Math.PI * 0.5;
        snitch.root.rotation.set(0.08, Math.sin(simTime * 2.2) * 0.14, yawToCam + Math.sin(simTime * 1.4) * 0.22);
      } else {
        tmpDir.subVectors(snitch.root.position, tmpPrev);
        if (tmpDir.lengthSq() > 1e-6) {
          tmpDir.normalize();
          snitch.root.rotation.set(Math.asin(Math.max(-0.6, Math.min(0.6, tmpDir.z))), 0, Math.atan2(tmpDir.y, tmpDir.x) - Math.PI * 0.5);
        }
      }

      const flap = Math.sin(simTime * (summoned ? 34.0 : 46.0)) * 0.88;
      snitch.wingL.rotation.set(0, -flap, 0.18 + flap * 0.15);
      snitch.wingR.rotation.set(0,  flap, -0.18 - flap * 0.15);

      if (!frozen && Math.random() < dt * 38.0) {
        const i = tCur; tCur = (tCur + 1) % TRAIL_N;
        tPos[i*3] = snitch.root.position.x + (Math.random() - 0.5) * 0.14;
        tPos[i*3+1] = snitch.root.position.y + (Math.random() - 0.5) * 0.14;
        tPos[i*3+2] = snitch.root.position.z + (Math.random() - 0.5) * 0.14;
        tAge[i] = 0.0;
      }
      let anyT = false;
      for (let i = 0; i < TRAIL_N; i++) {
        if (tAge[i] < 1.0) {
          tAge[i] = Math.min(1.0, tAge[i] + dt * 0.85 * timeScale);
          if (tAge[i] < 1.0) anyT = true;
        }
      }
      trailPoints.visible = anyT;
      if (anyT) { tPosAttr.needsUpdate = true; tAgeAttr.needsUpdate = true; }

      // 2. Update 6 Racing Broomsticks with organic multi-harmonic weaving, diving & banking!
      const evalBroomPos = (c, t, out) => {
        const phase = t * c.spd * c.dir + Math.sin(t * 0.42 + c.ph) * c.sMod + c.ph;
        const x = PITCH_X + Math.cos(phase) * c.rx + Math.sin(phase * c.hx + c.ph * 1.7) * c.r2x;
        const y = PITCH_Y + Math.sin(phase) * c.ry + Math.cos(phase * c.hy - c.ph * 1.3) * c.r2y;
        const z = c.z0 + Math.sin(phase * c.hz + c.ph) * c.ampZ + Math.cos(phase * 1.35 - c.ph) * 2.8;
        return out.set(x, y, z);
      };
      for (const b of brooms) {
        const c = b.cfg;
        evalBroomPos(c, simTime, tmpB0);
        evalBroomPos(c, simTime + 0.08, tmpB1);
        tmpDir.subVectors(tmpB1, tmpB0);
        if (tmpDir.lengthSq() > 1e-6) tmpDir.normalize();
        b.obj.position.copy(tmpB0);
        const yaw = Math.atan2(tmpDir.y, tmpDir.x) - Math.PI * 0.5;
        const pitch = Math.asin(Math.max(-0.62, Math.min(0.62, tmpDir.z)));
        // Dynamic aerodynamic bank angle reacting to lateral turn rate
        const bank = (-0.42 * c.dir) + Math.sin(simTime * 1.2 + c.ph) * 0.24;
        b.obj.rotation.set(pitch, bank, yaw, 'ZYX');
      }

      return near;
    }

    return { update, isNear, triggerAccio, triggerFreeze };
  }

  window.__HOGWARTS_EGGS__.createQuidditchPitchEasterEgg = createQuidditchPitchEasterEgg;
})();
