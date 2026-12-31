// ---------------------------------------------------------------------------
// 打人柳 · 韦斯莱先生的 1962 浅蓝色飞天福特安格利亚 105E (车牌 7990 TD)
// Real Whomping Willow in world.gz: center (-201.5, 55.3), ground Z=55.8m,
// trunk waist Z=60..64m (r~2.5m), V-fork crown split Z=64..66m, limbs to Z=78m.
// Unobstructed player viewpoint: (-179.0, 42.3, 58.6), yaw=300° (looking WNW).
// Spell: Z · 定身咒 Immobulus (freezes rooted whipping willow tendrils ->
//        Ford Anglia revs, shakes free of the real tree fork, & soars in orbit!)
// ---------------------------------------------------------------------------
(function () {
  window.__HOGWARTS_EGGS__ = window.__HOGWARTS_EGGS__ || {};

  function createWhompingWillowAnglia(THREE, scene, uniforms) {
    const WILLOW_X = -201.5;
    const WILLOW_Y = 55.3;
    const WILLOW_Z = 55.8;

    const root = new THREE.Object3D();
    root.position.set(WILLOW_X, WILLOW_Y, WILLOW_Z);
    scene.add(root);

    // --- Pure BufferGeometry Helpers (strictly game.js THREE whitelist) ---
    function mergeBufferGeos(geos) {
      let totalV = 0, totalI = 0;
      for (const g of geos) {
        totalV += g.attributes.position.count;
        totalI += g.index ? g.index.count : g.attributes.position.count;
      }
      const pos = new Float32Array(totalV * 3);
      const norm = new Float32Array(totalV * 3);
      const uv = new Float32Array(totalV * 2);
      const idx = new Uint32Array(totalI);
      let vOff = 0, iOff = 0;
      for (const g of geos) {
        const p = g.attributes.position.array;
        const n = g.attributes.normal.array;
        const u = g.attributes.uv ? g.attributes.uv.array : null;
        const vc = g.attributes.position.count;
        pos.set(p, vOff * 3);
        norm.set(n, vOff * 3);
        if (u) uv.set(u, vOff * 2);
        if (g.index) {
          const gi = g.index.array;
          for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
          iOff += gi.length;
        } else {
          for (let k = 0; k < vc; k++) idx[iOff + k] = k + vOff;
          iOff += vc;
        }
        vOff += vc;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.setIndex(new THREE.BufferAttribute(idx, 1));
      return out;
    }

    function makeBoxGeo(sx, sy, sz, cx = 0, cy = 0, cz = 0) {
      const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
      const faces = [
        { n: [1,0,0],  v: [[hx,-hy,-hz],[hx,hy,-hz],[hx,hy,hz],[hx,-hy,hz]] },
        { n: [-1,0,0], v: [[-hx,hy,-hz],[-hx,-hy,-hz],[-hx,-hy,hz],[-hx,hy,hz]] },
        { n: [0,1,0],  v: [[hx,hy,-hz],[-hx,hy,-hz],[-hx,hy,hz],[hx,hy,hz]] },
        { n: [0,-1,0], v: [[-hx,-hy,-hz],[hx,-hy,-hz],[hx,-hy,hz],[-hx,-hy,hz]] },
        { n: [0,0,1],  v: [[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]] },
        { n: [0,0,-1], v: [[-hx,hy,-hz],[hx,hy,-hz],[hx,-hy,-hz],[-hx,-hy,-hz]] },
      ];
      const p = [], n = [], u = [], idx = [];
      let base = 0;
      for (const f of faces) {
        for (let i = 0; i < 4; i++) {
          p.push(f.v[i][0] + cx, f.v[i][1] + cy, f.v[i][2] + cz);
          n.push(f.n[0], f.n[1], f.n[2]);
        }
        u.push(0,0, 1,0, 1,1, 0,1);
        idx.push(base, base+1, base+2, base, base+2, base+3);
        base += 4;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      return g;
    }

    function makeQuad(p0, p1, p2, p3) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1], 2));
      g.setIndex([0,1,2, 0,2,3]);
      g.computeVertexNormals();
      return g;
    }

    function makeLoftedShell(stations, ringSegs = 28) {
      const nS = stations.length;
      const ringPts = stations.map(st => st(ringSegs));
      const p = [], u = [], idx = [];
      for (let i = 0; i < nS; i++) {
        const vCoord = i / (nS - 1);
        for (let j = 0; j <= ringSegs; j++) {
          const pt = ringPts[i][j % ringSegs];
          p.push(pt[0], pt[1], pt[2]);
          u.push(j / ringSegs, vCoord);
        }
      }
      const stride = ringSegs + 1;
      for (let i = 0; i < nS - 1; i++) {
        for (let j = 0; j < ringSegs; j++) {
          const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      const capRing = (ring, flip) => {
        let cx = 0, cy = 0, cz = 0;
        for (const pt of ring) { cx += pt[0]; cy += pt[1]; cz += pt[2]; }
        cx /= ring.length; cy /= ring.length; cz /= ring.length;
        const centerIdx = p.length / 3;
        p.push(cx, cy, cz); u.push(0.5, 0.5);
        const startIdx = p.length / 3;
        for (let j = 0; j < ring.length; j++) {
          p.push(ring[j][0], ring[j][1], ring[j][2]); u.push(0.5, 0.5);
        }
        for (let j = 0; j < ring.length; j++) {
          const jNext = (j + 1) % ring.length;
          if (flip) idx.push(centerIdx, startIdx + jNext, startIdx + j);
          else idx.push(centerIdx, startIdx + j, startIdx + jNext);
        }
      };
      capRing(ringPts[0], true);
      capRing(ringPts[nS - 1], false);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    function makeCylGeo(rTop, rBot, len, segs = 20, axis = 'x', cx = 0, cy = 0, cz = 0, cap = true) {
      const p = [], n = [], u = [], idx = [];
      const half = len * 0.5;
      const toXYZ = (a, b, l) => axis === 'x' ? [l+cx, a+cy, b+cz] : axis === 'y' ? [a+cx, l+cy, b+cz] : [a+cx, b+cy, l+cz];
      const toN   = (a, b, l) => axis === 'x' ? [l, a, b] : axis === 'y' ? [a, l, b] : [a, b, l];
      const slope = (rBot - rTop) / Math.max(0.0001, len);
      const nLen = Math.hypot(1, slope);
      for (let row = 0; row <= 1; row++) {
        const r = row === 0 ? rBot : rTop;
        const l = row === 0 ? -half : half;
        for (let j = 0; j <= segs; j++) {
          const th = (j / segs) * Math.PI * 2;
          const ca = Math.cos(th), sa = Math.sin(th);
          const v = toXYZ(ca * r, sa * r, l);
          const nv = toN(ca / nLen, sa / nLen, slope / nLen);
          p.push(v[0], v[1], v[2]); n.push(nv[0], nv[1], nv[2]); u.push(j / segs, row);
        }
      }
      const stride = segs + 1;
      for (let j = 0; j < segs; j++) {
        const a = j, b = j + 1, c = stride + j, d = stride + j + 1;
        idx.push(a, b, c, b, d, c);
      }
      if (cap) {
        for (const end of [-1, 1]) {
          const r = end < 0 ? rBot : rTop;
          if (r < 1e-4) continue;
          const l = end * half;
          const cIdx = p.length / 3;
          const cv = toXYZ(0, 0, l);
          const cn = toN(0, 0, end);
          p.push(cv[0], cv[1], cv[2]); n.push(cn[0], cn[1], cn[2]); u.push(0.5, 0.5);
          const sIdx = p.length / 3;
          for (let j = 0; j <= segs; j++) {
            const th = (j / segs) * Math.PI * 2;
            const v = toXYZ(Math.cos(th) * r, Math.sin(th) * r, l);
            p.push(v[0], v[1], v[2]); n.push(cn[0], cn[1], cn[2]);
            u.push(0.5 + 0.5 * Math.cos(th), 0.5 + 0.5 * Math.sin(th));
          }
          for (let j = 0; j < segs; j++) {
            if (end > 0) idx.push(cIdx, sIdx + j, sIdx + j + 1);
            else idx.push(cIdx, sIdx + j + 1, sIdx + j);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      return g;
    }

    // Parallel-transport tube along curve (zero twist/pinch!)
    function makeTubeAlongCurve(pts, radFn, radialSegs = 10) {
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
          p.push(
            pt.x + side.x * ca + up.x * sa,
            pt.y + side.y * ca + up.y * sa,
            pt.z + side.z * ca + up.z * sa
          );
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
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    // --- Moonlit Automotive Shaders (Bloom-safe, no THREE.Light) ---
    function makeCarPaintMat(baseHex, rimHex, clearcoat = 1.0, metallic = 0.25) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uBase: { value: new THREE.Color(baseHex) },
          uRim: { value: new THREE.Color(rimHex) },
          uClear: { value: clearcoat },
          uMetal: { value: metallic },
          uFrost: { value: 0.0 },
        },
        vertexShader: `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uBase;
          uniform vec3 uRim;
          uniform float uClear;
          uniform float uMetal;
          uniform float uFrost;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 N = normalize(vN);
            vec3 V = normalize(vV);
            vec3 Lmoon = normalize(vec3(0.45, -0.52, 0.72));
            vec3 Lwarm = normalize(vec3(-0.62, 0.40, 0.35));
            float ndm = max(0.0, dot(N, Lmoon));
            float ndw = max(0.0, dot(N, Lwarm));
            float hemi = N.z * 0.5 + 0.5;
            vec3 amb = mix(vec3(0.11, 0.14, 0.21), vec3(0.28, 0.37, 0.52), hemi);
            vec3 diff = amb + vec3(0.68, 0.80, 0.96) * ndm * 0.72 + vec3(0.48, 0.36, 0.22) * ndw * 0.24;
            vec3 H1 = normalize(Lmoon + V);
            vec3 H2 = normalize(Lwarm + V);
            float spec1 = pow(max(0.0, dot(N, H1)), mix(24.0, 96.0, uClear));
            float spec2 = pow(max(0.0, dot(N, H2)), 32.0);
            float fres = pow(1.0 - max(0.0, dot(N, V)), 3.2);
            vec3 R = reflect(-V, N);
            float skyBand = smoothstep(-0.15, 0.45, R.z);
            vec3 envRefl = mix(vec3(0.08, 0.11, 0.16), vec3(0.52, 0.68, 0.88), skyBand);
            vec3 col = uBase * diff * (1.0 - uMetal * 0.35)
                     + mix(uBase, envRefl, 0.65) * uMetal * (0.45 + 0.55 * fres)
                     + envRefl * fres * 0.48 * uClear
                     + vec3(0.92, 0.96, 1.02) * spec1 * (0.42 + 0.52 * uClear)
                     + vec3(1.0, 0.86, 0.62) * spec2 * 0.16 * uClear
                     + uRim * fres * 0.20;
            col = mix(col, vec3(0.56, 0.86, 1.05), uFrost * (0.25 + 0.55 * fres));
            col = 1.0 - exp(-col * 1.15);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
    }

    function makeGlassMat() {
      return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vec3 N = normalize(vN);
            vec3 V = normalize(vV);
            float fres = pow(1.0 - abs(dot(N, V)), 2.4);
            vec3 Lmoon = normalize(vec3(0.45, -0.52, 0.72));
            float spec = pow(max(0.0, dot(N, normalize(Lmoon + V))), 90.0);
            vec3 col = mix(vec3(0.07, 0.12, 0.19), vec3(0.58, 0.74, 0.92), fres * 0.82)
                     + vec3(0.92, 0.96, 1.02) * spec * 0.78;
            float alpha = clamp(0.50 + fres * 0.40 + spec * 0.30, 0.0, 0.90);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
    }

    function makePlateTexture(text = '7990 TD') {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 64;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#111317';
      ctx.fillRect(0, 0, 256, 64);
      ctx.strokeStyle = '#c8cdd4';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, 248, 56);
      ctx.fillStyle = '#e8edf2';
      ctx.font = 'bold 40px "Arial Narrow", "Impact", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 34);
      const tex = new THREE.CanvasTexture(cv);
      tex.anisotropy = 4;
      return tex;
    }

    // --- Build 1962 Ford Anglia 105E (100% identical to approved demo model!) ---
    function buildFordAnglia105E() {
      const carRoot = new THREE.Object3D();
      const matBlue     = makeCarPaintMat(0x5fa9cb, 0x9ad8f2, 1.0, 0.24);
      const matWhite    = makeCarPaintMat(0xe6e5dc, 0xffffff, 0.92, 0.14);
      const matChrome   = makeCarPaintMat(0xd4dce4, 0xffffff, 1.0, 0.88);
      const matDark     = makeCarPaintMat(0x161920, 0x3a4658, 0.25, 0.08);
      const matRubber   = makeCarPaintMat(0x14161a, 0x2a303a, 0.12, 0.04);
      const matInterior = makeCarPaintMat(0x5c4a3a, 0x8a725a, 0.15, 0.05);
      const matGlass    = makeGlassMat();

      const uHeadPower = { value: 0.65 };
      const uTailPower = { value: 0.55 };

      const matHeadLamp = new THREE.ShaderMaterial({
        uniforms: { uPower: uHeadPower },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uPower;
          varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float core = exp(-r * r * 2.8);
            vec3 col = mix(vec3(0.42, 0.40, 0.36), vec3(1.12, 1.00, 0.76), clamp(uPower * (0.55 + 0.60 * core), 0.0, 1.15));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const matTailLamp = new THREE.ShaderMaterial({
        uniforms: { uPower: uTailPower },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uPower;
          varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float core = exp(-r * r * 2.2);
            vec3 col = mix(vec3(0.35, 0.04, 0.04), vec3(1.18, 0.16, 0.08), clamp(uPower * (0.65 + 0.50 * core), 0.0, 1.15));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      function carStation(y, hw, z0, zB, zC, zF = 0.0, roundness = 0.22) {
        return (segs) => {
          const pts = [];
          for (let j = 0; j < segs; j++) {
            const th = (j / segs) * Math.PI * 2;
            const ca = Math.cos(th), sa = Math.sin(th);
            const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72);
            const x = sx * hw;
            let z;
            if (sa >= 0) {
              const shoulder = Math.pow(Math.sin(Math.min(Math.PI, Math.abs(ca) * Math.PI)), 2.0) * zF;
              const crown = Math.pow(sa, 0.65) * (zC - zB);
              z = zB + crown + shoulder;
            } else {
              z = zB - Math.pow(-sa, 0.62) * (zB - z0);
            }
            const rockerTuck = sa < -0.35 ? (1.0 - (-sa - 0.35) * roundness) : 1.0;
            pts.push([x * rockerTuck, y, z]);
          }
          return pts;
        };
      }

      const lowerStations = [
        carStation(-1.92, 0.64, 0.36, 0.70, 0.72, 0.09, 0.16),
        carStation(-1.82, 0.70, 0.30, 0.78, 0.81, 0.11, 0.14),
        carStation(-1.52, 0.73, 0.25, 0.81, 0.85, 0.09, 0.12),
        carStation(-1.12, 0.74, 0.24, 0.82, 0.86, 0.06, 0.12),
        carStation(-0.68, 0.74, 0.23, 0.83, 0.87, 0.03, 0.11),
        carStation(-0.10, 0.74, 0.23, 0.83, 0.87, 0.02, 0.11),
        carStation( 0.52, 0.74, 0.23, 0.83, 0.88, 0.03, 0.11),
        carStation( 0.95, 0.73, 0.24, 0.81, 0.87, 0.05, 0.12),
        carStation( 1.38, 0.72, 0.25, 0.78, 0.84, 0.07, 0.13),
        carStation( 1.74, 0.69, 0.28, 0.73, 0.77, 0.09, 0.15),
        carStation( 1.90, 0.63, 0.34, 0.65, 0.66, 0.07, 0.18),
      ];
      carRoot.add(new THREE.Mesh(makeLoftedShell(lowerStations, 32), matBlue));

      const roofStations = [
        carStation(-0.79, 0.52, 1.33, 1.37, 1.40, 0.0, 0.05),
        carStation(-0.62, 0.58, 1.34, 1.39, 1.44, 0.0, 0.04),
        carStation(-0.18, 0.60, 1.35, 1.40, 1.46, 0.0, 0.04),
        carStation( 0.24, 0.58, 1.34, 1.39, 1.43, 0.0, 0.04),
        carStation( 0.36, 0.53, 1.32, 1.36, 1.39, 0.0, 0.05),
      ];
      carRoot.add(new THREE.Mesh(makeLoftedShell(roofStations, 24), matWhite));

      const pillarGeos = [];
      for (const s of [-1, 1]) {
        pillarGeos.push(makeTubeAlongCurve([new THREE.Vector3(s * 0.65, 0.52, 0.84), new THREE.Vector3(s * 0.57, 0.32, 1.35)], () => 0.028, 8));
        pillarGeos.push(makeTubeAlongCurve([new THREE.Vector3(s * 0.66, -0.14, 0.84), new THREE.Vector3(s * 0.59, -0.14, 1.36)], () => 0.026, 8));
        pillarGeos.push(makeTubeAlongCurve([new THREE.Vector3(s * 0.64, -0.58, 0.84), new THREE.Vector3(s * 0.55, -0.76, 1.35)], () => 0.042, 8));
        pillarGeos.push(makeTubeAlongCurve([new THREE.Vector3(s * 0.57, 0.34, 1.35), new THREE.Vector3(s * 0.60, -0.18, 1.37), new THREE.Vector3(s * 0.55, -0.77, 1.35)], () => 0.016, 6));
      }
      carRoot.add(new THREE.Mesh(mergeBufferGeos(pillarGeos), matWhite));

      const glassGeos = [
        makeQuad([-0.63, 0.51, 0.86], [0.63, 0.51, 0.86], [0.55, 0.31, 1.35], [-0.55, 0.31, 1.35]),
        makeQuad([0.61, -0.58, 0.86], [-0.61, -0.58, 0.86], [-0.53, -0.75, 1.35], [0.53, -0.75, 1.35]),
        makeQuad([0.64, -0.56, 0.86], [0.64, 0.50, 0.86], [0.57, 0.31, 1.35], [0.55, -0.74, 1.35]),
        makeQuad([-0.64, 0.50, 0.86], [-0.64, -0.56, 0.86], [-0.55, -0.74, 1.35], [-0.57, 0.31, 1.35]),
      ];
      const glassMesh = new THREE.Mesh(mergeBufferGeos(glassGeos), matGlass);
      glassMesh.renderOrder = 3;
      carRoot.add(glassMesh);

      const interiorGeos = [
        makeBoxGeo(1.12, 0.96, 0.44, 0, -0.08, 0.94),
        makeBoxGeo(0.42, 0.14, 0.42, -0.28, -0.18, 1.02),
        makeBoxGeo(0.42, 0.14, 0.42,  0.28, -0.18, 1.02),
        makeCylGeo(0.14, 0.14, 0.03, 14, 'y', 0.28, 0.26, 1.04, true),
      ];
      carRoot.add(new THREE.Mesh(mergeBufferGeos(interiorGeos), matInterior));

      const chromeGeos = [];
      for (const s of [-1, 1]) {
        chromeGeos.push(makeTubeAlongCurve([
          new THREE.Vector3(s * 0.72, -1.86, 0.73),
          new THREE.Vector3(s * 0.75, -0.60, 0.75),
          new THREE.Vector3(s * 0.75,  0.65, 0.74),
          new THREE.Vector3(s * 0.71,  1.80, 0.70),
        ], () => 0.015, 6));
        chromeGeos.push(makeBoxGeo(0.035, 0.13, 0.025, s * 0.75, -0.05, 0.79));
        chromeGeos.push(makeCylGeo(0.012, 0.014, 0.10, 8, 'z', s * 0.68, 0.76, 0.90, true));
        chromeGeos.push(makeCylGeo(0.052, 0.048, 0.022, 14, 'y', s * 0.71, 0.76, 0.95, true));
        chromeGeos.push(makeCylGeo(0.125, 0.135, 0.16, 20, 'y', s * 0.54, 1.84, 0.69, false));
        chromeGeos.push(makeCylGeo(0.068, 0.074, 0.14, 16, 'y', s * 0.59, -1.89, 0.74, false));
      }
      for (let gz = 0; gz < 4; gz++) chromeGeos.push(makeBoxGeo(1.06, 0.025, 0.016, 0, 1.90, 0.42 + gz * 0.06));
      for (let gi = -4; gi <= 4; gi++) chromeGeos.push(makeBoxGeo(0.016, 0.028, 0.21, gi * 0.115, 1.90, 0.51));
      chromeGeos.push(makeBoxGeo(0.022, 0.032, 0.22, -0.53, 1.90, 0.51));
      chromeGeos.push(makeBoxGeo(0.022, 0.032, 0.22,  0.53, 1.90, 0.51));
      chromeGeos.push(makeTubeAlongCurve([
        new THREE.Vector3(-0.74, 1.80, 0.35), new THREE.Vector3(-0.62, 1.98, 0.35),
        new THREE.Vector3( 0.00, 2.02, 0.35), new THREE.Vector3( 0.62, 1.98, 0.35), new THREE.Vector3(0.74, 1.80, 0.35),
      ], () => 0.044, 10));
      chromeGeos.push(makeTubeAlongCurve([
        new THREE.Vector3(-0.73, -1.78, 0.36), new THREE.Vector3(-0.60, -1.98, 0.36),
        new THREE.Vector3( 0.00, -2.01, 0.36), new THREE.Vector3( 0.60, -1.98, 0.36), new THREE.Vector3(0.73, -1.78, 0.36),
      ], () => 0.044, 10));
      for (const s of [-1, 1]) {
        chromeGeos.push(makeBoxGeo(0.05, 0.07, 0.17, s * 0.38,  2.01, 0.37));
        chromeGeos.push(makeBoxGeo(0.05, 0.07, 0.17, s * 0.38, -2.00, 0.38));
      }
      chromeGeos.push(makeCylGeo(0.028, 0.028, 0.26, 10, 'y', -0.44, -1.92, 0.23, false));
      carRoot.add(new THREE.Mesh(mergeBufferGeos(chromeGeos), matChrome));

      const darkGeos = [
        makeBoxGeo(1.06, 0.04, 0.22, 0, 1.875, 0.51),
        makeBoxGeo(1.22, 3.30, 0.06, 0, 0.0, 0.23),
      ];
      for (const wy of [1.18, -1.12]) {
        for (const s of [-1, 1]) darkGeos.push(makeCylGeo(0.32, 0.32, 0.18, 16, 'x', s * 0.63, wy, 0.30, true));
      }
      carRoot.add(new THREE.Mesh(mergeBufferGeos(darkGeos), matDark));

      const beamMat = new THREE.ShaderMaterial({
        uniforms: { uPower: uHeadPower },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uPower;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vV;
          void main() {
            float distFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.65);
            float nearSoft = smoothstep(0.0, 0.06, vUv.y);
            float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.25);
            float a = distFade * nearSoft * edge * uPower * 0.34;
            if (a < 0.004) discard;
            vec3 col = mix(vec3(0.84, 0.90, 1.0), vec3(1.04, 0.92, 0.68), 1.0 - vUv.y * 0.5);
            gl_FragColor = vec4(col * a, a);
          }
        `,
      });
      for (const s of [-1, 1]) {
        carRoot.add(new THREE.Mesh(makeCylGeo(0.112, 0.112, 0.03, 20, 'y', s * 0.54, 1.91, 0.69, true), matHeadLamp));
        carRoot.add(new THREE.Mesh(makeCylGeo(0.056, 0.056, 0.04, 16, 'y', s * 0.59, -1.94, 0.74, true), matTailLamp));
        const cone = new THREE.Mesh(makeCylGeo(1.15, 0.10, 8.2, 18, 'y', s * 0.54, 1.92 + 4.1, 0.69, false), beamMat);
        cone.renderOrder = 6;
        carRoot.add(cone);
      }

      const plateTex = makePlateTexture('7990 TD');
      const plateMat = new THREE.ShaderMaterial({
        uniforms: { uMap: { value: plateTex } },
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(uMap, vUv).rgb * 0.95, 1.0); }`,
      });
      carRoot.add(
        new THREE.Mesh(makeQuad([0.24, 2.055, 0.24], [-0.24, 2.055, 0.24], [-0.24, 2.055, 0.37], [0.24, 2.055, 0.37]), plateMat),
        new THREE.Mesh(makeQuad([-0.24, -1.965, 0.49], [0.24, -1.965, 0.49], [0.24, -1.965, 0.62], [-0.24, -1.965, 0.62]), plateMat)
      );

      const wheels = [];
      for (const [wx, wy, wz, s] of [[-0.68, 1.18, 0.29, -1], [0.68, 1.18, 0.29, 1], [-0.68, -1.12, 0.29, -1], [0.68, -1.12, 0.29, 1]]) {
        const wPivot = new THREE.Object3D();
        wPivot.add(new THREE.Mesh(makeCylGeo(0.29, 0.29, 0.165, 22, 'x', 0, 0, 0, true), matRubber));
        wPivot.add(new THREE.Mesh(makeCylGeo(0.225, 0.225, 0.014, 20, 'x', s * 0.082, 0, 0, true), matWhite));
        wPivot.add(new THREE.Mesh(makeCylGeo(0.165, 0.165, 0.018, 18, 'x', s * 0.086, 0, 0, true), matBlue));
        wPivot.add(new THREE.Mesh(makeCylGeo(0.095, 0.115, 0.028, 16, 'x', s * 0.095, 0, 0, true), matChrome));
        wPivot.position.set(wx, wy, wz);
        carRoot.add(wPivot);
        wheels.push(wPivot);
      }

      // Scale 1.55x so the Ford Anglia reads heroically & proportionally inside the 22m-tall Whomping Willow!
      carRoot.scale.setScalar(1.55);

      return {
        root: carRoot,
        wheels,
        uHeadPower,
        uTailPower,
        setFrost(v) {
          matBlue.uniforms.uFrost.value = v * 0.35;
          matWhite.uniforms.uFrost.value = v * 0.35;
        },
      };
    }

    // --- 6 ROOTED Dynamic Whipping Willow Boughs (deeply anchored INSIDE real world.gz trunk at Z=63.2..64.5m -> ZERO floating!) ---
    const uWhipTime = { value: 0.0 };
    const uFreeze = { value: 0.0 };
    const whipMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uWhipTime, uFreeze },
      vertexShader: `
        uniform float uTime;
        uniform float uFreeze;
        attribute float aFlex;
        attribute float aPhase;
        varying vec3 vN;
        varying vec3 vV;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float whipAmt = 1.0 - uFreeze;
          // Quadratic flex starting strictly at 0.0 inside real trunk -> base NEVER moves or detaches!
          float bend = aFlex * aFlex * whipAmt;
          float w1 = sin(uTime * 3.4 + aPhase + aFlex * 2.2);
          float w2 = cos(uTime * 4.8 + aPhase * 1.6 - aFlex * 2.8);
          p.x += (w1 * 1.55 + w2 * 0.55) * bend;
          p.y += (w2 * 1.35 - w1 * 0.45) * bend;
          p.z += (sin(uTime * 3.9 + aPhase * 2.0) * 1.15 - 0.30) * bend;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uFreeze;
        varying vec3 vN;
        varying vec3 vV;
        varying vec2 vUv;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(vV);
          vec3 L = normalize(vec3(0.45, -0.5, 0.72));
          float ndl = max(0.0, dot(N, L));
          float ridge = 0.78 + 0.22 * sin(vUv.x * 34.0 + sin(vUv.y * 16.0) * 2.4);
          vec3 base = vec3(0.11, 0.088, 0.075) * ridge;
          float fres = pow(1.0 - max(0.0, dot(N, V)), 2.8);
          vec3 col = base * (vec3(0.32, 0.40, 0.56) + vec3(0.58, 0.68, 0.85) * ndl) + vec3(0.12, 0.16, 0.24) * fres;
          col += vec3(0.34, 0.74, 1.02) * uFreeze * (0.12 + 0.60 * fres);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    // Local coordinates relative to WILLOW_X=-201.5, WILLOW_Y=55.3, WILLOW_Z=55.8
    // Real trunk core at Z_local = 7.4..9.0 (world Z = 63.2..64.8m, radius ~2.5m).
    // All 6 whipping tendrils start DEEP INSIDE (r <= 1.2m) and curve out naturally past the trapped car at Z_local = 11.8m!
    const whipConfigs = [
      { pts: [[ 0.2,  0.1, 7.6], [ 2.8, -1.2, 10.6], [ 5.8, -3.2, 13.8], [ 7.6, -5.2, 16.5]], r0: 0.34, ph: 0.2 },
      { pts: [[-0.3, -0.2, 7.8], [-2.5, -2.2, 11.0], [-5.2, -4.6, 14.2], [-6.8, -6.4, 16.8]], r0: 0.32, ph: 1.5 },
      { pts: [[ 0.4,  0.3, 8.0], [ 3.2,  2.2, 11.2], [ 6.2,  4.5, 14.6], [ 8.0,  6.2, 17.4]], r0: 0.34, ph: 2.8 },
      { pts: [[-0.4,  0.4, 7.9], [-2.8,  2.6, 11.2], [-5.6,  5.0, 14.8], [-7.4,  6.8, 17.2]], r0: 0.32, ph: 4.1 },
      { pts: [[ 0.6, -0.3, 8.2], [ 3.4, -0.6, 11.8], [ 4.8, -2.6, 15.2], [ 3.6, -4.4, 17.6]], r0: 0.26, ph: 5.2 },
      { pts: [[-0.2,  0.5, 8.3], [-1.8, -1.2, 12.2], [-1.2, -3.8, 15.6], [ 0.6, -5.4, 17.8]], r0: 0.25, ph: 0.9 },
    ];
    function sampleCatmullRom(pts, steps) {
      const out = [];
      const n = pts.length;
      const cr = (p0, p1, p2, p3, t) => {
        const t2 = t * t, t3 = t2 * t;
        return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
      };
      for (let i = 0; i <= steps; i++) {
        const f = (i / steps) * (n - 1);
        const s = Math.min(n - 2, Math.floor(f));
        const u = f - s;
        const a = pts[Math.max(0, s - 1)], b = pts[s], c = pts[s + 1], d = pts[Math.min(n - 1, s + 2)];
        out.push(new THREE.Vector3(cr(a[0], b[0], c[0], d[0], u), cr(a[1], b[1], c[1], d[1], u), cr(a[2], b[2], c[2], d[2], u)));
      }
      return out;
    }
    {
      const wGeos = [];
      for (const wc of whipConfigs) {
        const g = makeTubeAlongCurve(sampleCatmullRom(wc.pts, 16), t => wc.r0 * (1.0 - 0.85 * t), 7);
        const vc = g.attributes.position.count;
        const flex = new Float32Array(vc), phase = new Float32Array(vc);
        const uvs = g.attributes.uv.array;
        for (let i = 0; i < vc; i++) {
          // Root segment (t < 0.25) completely immobile inside real trunk
          flex[i] = Math.max(0.0, (uvs[i * 2 + 1] - 0.20) / 0.80);
          phase[i] = wc.ph;
        }
        g.setAttribute('aFlex', new THREE.BufferAttribute(flex, 1));
        g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
        wGeos.push(g);
      }
      let tv = 0, ti = 0;
      for (const g of wGeos) { tv += g.attributes.position.count; ti += g.index.count; }
      const pos = new Float32Array(tv*3), norm = new Float32Array(tv*3), uv = new Float32Array(tv*2);
      const flex = new Float32Array(tv), phase = new Float32Array(tv), idx = new Uint32Array(ti);
      let vo = 0, io = 0;
      for (const g of wGeos) {
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vo*3);
        norm.set(g.attributes.normal.array, vo*3);
        uv.set(g.attributes.uv.array, vo*2);
        flex.set(g.attributes.aFlex.array, vo);
        phase.set(g.attributes.aPhase.array, vo);
        const gi = g.index.array;
        for (let k = 0; k < gi.length; k++) idx[io+k] = gi[k] + vo;
        vo += vc; io += gi.length;
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      mg.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mg.setAttribute('aFlex', new THREE.BufferAttribute(flex, 1));
      mg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
      mg.setIndex(new THREE.BufferAttribute(idx, 1));
      root.add(new THREE.Mesh(mg, whipMat));
    }

    // --- Immobulus Frost-Blue Stasis Ring around the Whomping Willow ---
    const uRingProg = { value: 1.0 };
    const ringMat = new THREE.ShaderMaterial({
      uniforms: { uProg: uRingProg },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uProg;
        varying vec2 vUv;
        void main() {
          if (uProg >= 0.99 || uProg <= 0.001) discard;
          float r = length(vUv - 0.5) * 2.0;
          float band = exp(-pow((r - uProg) * 14.0, 2.0));
          float fade = (1.0 - uProg) * smoothstep(0.0, 0.08, uProg);
          float a = band * fade * 0.78;
          if (a < 0.005) discard;
          gl_FragColor = vec4(vec3(0.42, 0.86, 1.15) * a, a);
        }
      `,
    });
    const stasisRing = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), ringMat);
    stasisRing.position.set(0, 0, 12.2);
    stasisRing.renderOrder = 8;
    root.add(stasisRing);

    // --- Particle System: Fallen Willow Leaves, Snow Spray & Exhaust Sparks ---
    const PART_N = 140;
    const pPos = new Float32Array(PART_N * 3);
    const pVel = new Float32Array(PART_N * 3);
    const pAge = new Float32Array(PART_N);
    const pLife = new Float32Array(PART_N);
    const pKind = new Float32Array(PART_N);
    for (let i = 0; i < PART_N; i++) pAge[i] = 1.0;
    let pCur = 0;
    const pGeo = new THREE.BufferGeometry();
    const pPosAttr = new THREE.BufferAttribute(pPos, 3);
    const pAgeAttr = new THREE.BufferAttribute(pAge, 1);
    const pKindAttr = new THREE.BufferAttribute(pKind, 1);
    pGeo.setAttribute('position', pPosAttr);
    pGeo.setAttribute('aAge', pAgeAttr);
    pGeo.setAttribute('aKind', pKindAttr);
    const pMat = new THREE.ShaderMaterial({
      uniforms: { pixels: uniforms.pixels },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAge;
        attribute float aKind;
        uniform float pixels;
        varying float vAge;
        varying float vKind;
        void main() {
          vAge = aAge; vKind = aKind;
          if (aAge >= 0.995) { gl_Position = vec4(2.0,2.0,2.0,1.0); gl_PointSize = 1.0; return; }
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = aKind > 0.5 ? (1.0 - aAge * 0.4) * 0.32 : (0.7 + aAge * 0.5) * 0.24;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * sz / max(1.0, -mv.z), 2.0, 20.0);
        }
      `,
      fragmentShader: `
        varying float vAge;
        varying float vKind;
        void main() {
          if (vAge >= 0.995) discard;
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float soft = exp(-r2 * (vKind > 0.5 ? 14.0 : 10.0));
          float fade = sin(vAge * 3.14159) * (1.0 - vAge * 0.4);
          vec3 col = vKind > 0.5
            ? mix(vec3(1.05, 0.68, 0.24), vec3(0.58, 0.74, 0.95), vAge)
            : mix(vec3(0.38, 0.60, 0.30), vec3(0.72, 0.86, 1.0), 0.42);
          float a = soft * fade * (vKind > 0.5 ? 0.76 : 0.60);
          if (a < 0.006) discard;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    const partPoints = new THREE.Points(pGeo, pMat);
    partPoints.frustumCulled = false;
    partPoints.renderOrder = 9;
    root.add(partPoints);

    function spawnParticle(x, y, z, vx, vy, vz, life, kind) {
      const i = pCur; pCur = (pCur + 1) % PART_N;
      pPos[i*3] = x; pPos[i*3+1] = y; pPos[i*3+2] = z;
      pVel[i*3] = vx; pVel[i*3+1] = vy; pVel[i*3+2] = vz;
      pAge[i] = 0.0; pLife[i] = life; pKind[i] = kind;
    }

    // --- Assemble Ford Anglia inside Real Whomping Willow V-Cradle ---
    const car = buildFordAnglia105E();
    root.add(car.root);

    // Local cradle nestled on the dramatic front-left V-fork shelf of the real Whomping Willow:
    // world (-199.1, 52.1, Z=65.4m) — right in the golden-ratio upper-center of the unobstructed clearing view!
    // Heroic 3/4 side-front angle showing turquoise body, white roof, reverse-raked window, chrome grille & headlights!
    const TRAP_POS = new THREE.Vector3(2.4, -3.2, 9.6);
    const TRAP_ROT = { x: -0.18, y: 0.24, z: -1.35 };

    let state = 'trapped'; // 'trapped' | 'escaping'
    let escapeStart = -100;
    let lastClock = 0;
    let prevClock = -1;

    function isNear(camPos) {
      if (!camPos) return false;
      return Math.hypot(camPos.x - WILLOW_X, camPos.y - WILLOW_Y) < 62 && Math.abs(camPos.z - WILLOW_Z) < 35;
    }

    function triggerImmobulus(clock) {
      if (state === 'trapped') {
        state = 'escaping';
        escapeStart = clock !== undefined ? clock : lastClock;
        return true; // freed!
      } else {
        state = 'trapped';
        uRingProg.value = 1.0;
        return false; // reset back to trapped
      }
    }

    const tmpStart = new THREE.Vector3();
    const tmpOrb0 = new THREE.Vector3(8.5, -7.5, 16.2);
    const tmpNxt = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpP0 = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();

    function update(clock, camPos, reflecting, enabled) {
      lastClock = clock;
      const near = enabled && isNear(camPos);
      // Visible from Bell Tower Passage / Quidditch approach (~140m) too!
      const vis = enabled && !reflecting && camPos && Math.hypot(camPos.x - WILLOW_X, camPos.y - WILLOW_Y) < 155;
      root.visible = !!vis;
      if (!vis) return false;

      const dt = prevClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.002, clock - prevClock));
      prevClock = clock;
      uWhipTime.value = clock;

      if (state === 'trapped') {
        uFreeze.value += (0.0 - uFreeze.value) * Math.min(1, dt * 4.0);
        car.setFrost(0.0);
        const thump = Math.pow(Math.max(0, Math.sin(clock * 3.4 + 0.4)), 6.0);
        car.root.position.set(
          TRAP_POS.x + Math.sin(clock * 17.0) * 0.05 * thump,
          TRAP_POS.y + Math.cos(clock * 14.0) * 0.04 * thump,
          TRAP_POS.z - thump * 0.07
        );
        car.root.rotation.set(
          TRAP_ROT.x + thump * 0.045,
          TRAP_ROT.y + Math.sin(clock * 5.2) * 0.035,
          TRAP_ROT.z,
          'ZYX'
        );
        car.uHeadPower.value = 0.62 + 0.30 * Math.max(0, Math.sin(clock * 7.2) * Math.sin(clock * 2.1));
        car.uTailPower.value = 0.48 + 0.25 * thump;

        if (near && Math.random() < dt * 7.0) {
          spawnParticle(
            TRAP_POS.x + (Math.random() - 0.5) * 5.5,
            TRAP_POS.y + (Math.random() - 0.5) * 5.5,
            TRAP_POS.z + 1.5 + Math.random() * 2.5,
            (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, -1.2 - Math.random() * 1.2,
            1.5 + Math.random() * 0.8, 0
          );
        }
      } else {
        const e = clock - escapeStart;
        uRingProg.value = Math.min(1.0, Math.max(0.0, e / 0.85));
        const freezeTarget = e < 16.0 ? 1.0 : 0.0;
        uFreeze.value += (freezeTarget - uFreeze.value) * Math.min(1, dt * 6.0);
        car.setFrost(e < 0.9 ? Math.sin(Math.max(0, e / 0.9) * Math.PI) : 0.0);

        if (e < 1.65) {
          const u = Math.max(0, (e - 0.35) / 1.30);
          car.uHeadPower.value = 0.65 + 0.60 * u;
          car.uTailPower.value = 0.85 + 0.30 * Math.sin(clock * 26.0);
          const shake = Math.sin(u * Math.PI) * 0.18;
          car.root.position.set(
            TRAP_POS.x + Math.sin(clock * 28.0) * shake + u * 0.45,
            TRAP_POS.y + Math.cos(clock * 24.0) * shake - u * 0.35,
            TRAP_POS.z + u * 0.95
          );
          car.root.rotation.set(
            TRAP_ROT.x + Math.sin(clock * 22.0) * shake * 0.7,
            TRAP_ROT.y + Math.cos(clock * 19.0) * shake * 1.0,
            TRAP_ROT.z,
            'ZYX'
          );
          for (const w of car.wheels) w.rotation.x -= dt * 18.0 * u;
          if (u > 0.1 && Math.random() < dt * 42.0) {
            spawnParticle(
              car.root.position.x + (Math.random() - 0.5) * 4.2,
              car.root.position.y + (Math.random() - 0.5) * 4.2,
              car.root.position.z + (Math.random() - 0.5) * 1.6,
              (Math.random() - 0.5) * 4.8, (Math.random() - 0.5) * 4.8, 1.5 + Math.random() * 2.5,
              1.1 + Math.random() * 0.7, Math.random() < 0.45 ? 1 : 0
            );
          }
        } else if (e < 3.25) {
          const u = (e - 1.65) / 1.60;
          const ease = u * u * (3 - 2 * u);
          car.uHeadPower.value = 1.15;
          car.uTailPower.value = 1.0;
          tmpStart.set(TRAP_POS.x + 0.45, TRAP_POS.y - 0.35, TRAP_POS.z + 0.95);
          car.root.position.lerpVectors(tmpStart, tmpOrb0, ease);
          car.root.position.z += Math.sin(ease * Math.PI) * 3.6;
          tmpNxt.lerpVectors(tmpStart, tmpOrb0, Math.min(1, ease + 0.04));
          tmpNxt.z += Math.sin(Math.min(1, ease + 0.04) * Math.PI) * 3.6;
          tmpDir.subVectors(tmpNxt, car.root.position).normalize();
          const yaw = Math.atan2(tmpDir.y, tmpDir.x) - Math.PI * 0.5;
          const pitch = Math.asin(Math.max(-0.8, Math.min(0.8, tmpDir.z)));
          car.root.rotation.set(pitch, -0.26 * Math.sin(ease * Math.PI), yaw, 'ZYX');
          for (const w of car.wheels) w.rotation.x -= dt * 22.0;
          if (Math.random() < dt * 36.0) {
            spawnParticle(
              car.root.position.x - tmpDir.x * 2.6, car.root.position.y - tmpDir.y * 2.6, car.root.position.z - tmpDir.z * 2.6,
              -tmpDir.x * 2.5 + (Math.random()-0.5)*1.2, -tmpDir.y * 2.5 + (Math.random()-0.5)*1.2, -0.4,
              0.95, 1
            );
          }
        } else {
          const ft = e - 3.25;
          const ang = -0.72 + ft * 0.50;
          const rx = 14.0, ry = 12.5;
          tmpP0.set(1.5 + Math.cos(ang) * rx, -1.5 + Math.sin(ang) * ry, 16.8 + Math.sin(ang * 2.0) * 1.8);
          tmpP1.set(1.5 + Math.cos(ang + 0.05) * rx, -1.5 + Math.sin(ang + 0.05) * ry, 16.8 + Math.sin((ang + 0.05) * 2.0) * 1.8);
          tmpDir.subVectors(tmpP1, tmpP0).normalize();
          car.root.position.copy(tmpP0);
          const yaw = Math.atan2(tmpDir.y, tmpDir.x) - Math.PI * 0.5;
          const pitch = Math.asin(Math.max(-0.5, Math.min(0.5, tmpDir.z)));
          car.root.rotation.set(pitch, -0.34, yaw, 'ZYX');
          car.uHeadPower.value = 1.05;
          car.uTailPower.value = 0.95;
          for (const w of car.wheels) w.rotation.x -= dt * 12.0;
          if (Math.random() < dt * 26.0) {
            spawnParticle(
              tmpP0.x - tmpDir.x * 2.8, tmpP0.y - tmpDir.y * 2.8, tmpP0.z - tmpDir.z * 2.8,
              -tmpDir.x * 1.5 + (Math.random()-0.5)*0.6, -tmpDir.y * 1.5 + (Math.random()-0.5)*0.6, 0.2,
              0.85, 1
            );
          }
        }
      }

      let anyP = false;
      for (let i = 0; i < PART_N; i++) {
        if (pAge[i] < 1.0) {
          pAge[i] = Math.min(1.0, pAge[i] + dt / pLife[i]);
          pPos[i*3]   += pVel[i*3] * dt;
          pPos[i*3+1] += pVel[i*3+1] * dt;
          pPos[i*3+2] += pVel[i*3+2] * dt;
          if (pKind[i] < 0.5) pVel[i*3+2] -= 1.8 * dt;
          if (pAge[i] < 1.0) anyP = true;
        }
      }
      partPoints.visible = anyP;
      if (anyP) {
        pPosAttr.needsUpdate = true;
        pAgeAttr.needsUpdate = true;
        pKindAttr.needsUpdate = true;
      }

      return near;
    }

    return { update, isNear, triggerImmobulus };
  }

  window.__HOGWARTS_EGGS__.createWhompingWillowAnglia = createWhompingWillowAnglia;
})();
