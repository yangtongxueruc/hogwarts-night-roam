(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  // =========================================================================
  // 18. 塔内环廊 · 飞天钥匙群 (Tower Gallery — The Winged Keys)
  //     Surveyed world.gz coordinates (Z-UP):
  //       Camera spawn: (42.0, -68.0, 71.1), yaw = 90 deg (facing +X East)
  //       Open wooden double doors & pointed stone archway: x = 44.5 .. 45.8,
  //         clear Y = -68 ± 1.09m, floor Z = 69.55m, arch apex Z = 73.17m
  //       Curved stone ring gallery behind arch: x = 46.2 .. 50.21m (far wall
  //         with glowing lantern at x = 50.21m), floor Z = 69.53m, ceil Z = 74.55m,
  //         clear tangential sweep Y = -68 ± 6..9m
  //     Placement:
  //       - Dormant: 34 ornate winged keys (33 antique bronze/brass/iron + 1 large
  //         canon old-fashioned silver Hero Key with bright-blue crumpled right wing)
  //         soaring inside the lantern-lit stone gallery (x = 46.6..49.5, y = -70.6..-65.4,
  //         z = 70.3..73.8) — clearly visible through the open doorway & archway,
  //         zero wall/door/floor clipping.
  //       - J (Accio) / K (Revelio): Hero Key dives gracefully into the heart of the
  //         pointed stone archway (45.05, -68.0, 71.22), hovering upright with its
  //         bright-blue broken wing unmistakable against the warm lantern, while
  //         golden lock-runes shimmer on the threshold floor (Z = 69.57m) and the
  //         33 swarm keys wheel in a luminous vortex inside the chamber behind it.
  //       - T (Arresto Momentum): Freezes all 34 keys & fairy dust mid-flight.
  // =========================================================================
  window.HogwartsEggModules.createWingedKeysEasterEgg = function createWingedKeysEasterEgg(THREE, scene) {
    const CHAMBER_X = 48.05;
    const CHAMBER_Y = -68.0;
    const CHAMBER_Z = 71.85;
    const FLOOR_Z = 69.56;
    const HERO_ACCIO_X = 43.95;
    const HERO_ACCIO_Y = -68.0;
    const HERO_ACCIO_Z = 71.18;

    const BUILD_R = 34.0;
    const TOTAL_KEYS = 34;

    let built = false;
    let rootGroup = null;
    let keys = [];
    let accioActive = false;
    let freezeActive = false;
    let accioBlend = 0;
    let freezeBlend = 0;
    let flightTime = 0;
    let lastClock = -1;
    let audioCtx = null;

    const sharedUniforms = {
      uTime: { value: 0 },
      uFlightTime: { value: 0 },
      uAccio: { value: 0 },
      uFreeze: { value: 0 },
      uLanternPos: { value: new THREE.Vector3(50.0, -68.0, 71.7) }
    };

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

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

    function playSpellSound(type) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const notes = type === 'accio'
          ? [587.33, 880.0, 1174.66, 1396.91]
          : [659.25, 493.88, 392.0];
        for (let i = 0; i < notes.length; i++) {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = type === 'accio' ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(notes[i], now + i * 0.065);
          gain.gain.setValueAtTime(0.0001, now + i * 0.065);
          gain.gain.exponentialRampToValueAtTime(0.04, now + i * 0.065 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.85);
          osc.connect(gain).connect(audioCtx.destination);
          osc.start(now + i * 0.065);
          osc.stop(now + i * 0.065 + 0.9);
        }
      } catch (_) {}
    }

    // -----------------------------------------------------------------------
    // Procedural Watertight Geometry Builders (Local Y-Up, mapped to Z-UP)
    // -----------------------------------------------------------------------
    function createAcc() {
      return { pos: [], nor: [], uv: [], idx: [] };
    }

    function finalizeGeo(acc) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(acc.pos), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(acc.nor), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(acc.uv), 2));
      geo.setIndex(acc.idx);
      return geo;
    }

    function addLathe(acc, profile, segs) {
      const base = acc.pos.length / 3;
      const rows = profile.length;
      const stride = segs + 1;
      for (let i = 0; i < rows; i++) {
        const r = profile[i][0], y = profile[i][1];
        const p0 = profile[Math.max(0, i - 1)];
        const p1 = profile[Math.min(rows - 1, i + 1)];
        let nr = p1[1] - p0[1];
        let ny = -(p1[0] - p0[0]);
        const len = Math.hypot(nr, ny) || 1;
        nr /= len; ny /= len;
        const v = i / (rows - 1);
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          acc.pos.push(ca * r, y, sa * r);
          acc.nor.push(ca * nr, ny, sa * nr);
          acc.uv.push(s / segs, v);
        }
      }
      for (let i = 0; i < rows - 1; i++) {
        for (let s = 0; s < segs; s++) {
          const a = base + i * stride + s;
          acc.idx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
        }
      }
    }

    function addTube(acc, points, radius, radialSegs, closed) {
      const n = points.length;
      if (n < 2) return;
      const base = acc.pos.length / 3;
      const stride = radialSegs + 1;
      const tangents = [];
      for (let i = 0; i < n; i++) {
        const pPrev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
        const pNext = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        tangents.push(new THREE.Vector3().subVectors(pNext, pPrev).normalize());
      }
      const normals = [];
      const binormals = [];
      let n0 = new THREE.Vector3(0, 0, 1);
      if (Math.abs(tangents[0].dot(n0)) > 0.9) n0.set(1, 0, 0);
      const b0 = new THREE.Vector3().crossVectors(tangents[0], n0).normalize();
      n0 = new THREE.Vector3().crossVectors(b0, tangents[0]).normalize();
      normals.push(n0);
      binormals.push(b0);
      for (let i = 1; i < n; i++) {
        const prevN = normals[i - 1].clone();
        const t = tangents[i];
        prevN.addScaledVector(t, -prevN.dot(t));
        if (prevN.lengthSq() < 1e-6) prevN.set(0, 0, 1);
        prevN.normalize();
        const b = new THREE.Vector3().crossVectors(t, prevN).normalize();
        normals.push(prevN);
        binormals.push(b);
      }
      const ringCount = closed ? n + 1 : n;
      for (let ri = 0; ri < ringCount; ri++) {
        const i = ri % n;
        const p = points[i];
        const u = ri / (ringCount - 1);
        const N = normals[i], B = binormals[i];
        for (let s = 0; s <= radialSegs; s++) {
          const ang = (s / radialSegs) * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const nx = N.x * ca + B.x * sa;
          const ny = N.y * ca + B.y * sa;
          const nz = N.z * ca + B.z * sa;
          acc.pos.push(p.x + nx * radius, p.y + ny * radius, p.z + nz * radius);
          acc.nor.push(nx, ny, nz);
          acc.uv.push(s / radialSegs, u);
        }
      }
      for (let ri = 0; ri < ringCount - 1; ri++) {
        for (let s = 0; s < radialSegs; s++) {
          const a = base + ri * stride + s;
          acc.idx.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
        }
      }
    }

    function addSolidBox(acc, cx, cy, cz, wx, wy, wz) {
      const hx = wx * 0.5, hy = wy * 0.5, hz = wz * 0.5;
      const faces = [
        [[ 1,0,0], [[hx,-hy,-hz],[hx,hy,-hz],[hx,hy,hz],[hx,-hy,hz]]],
        [[-1,0,0], [[-hx,-hy,hz],[-hx,hy,hz],[-hx,hy,-hz],[-hx,-hy,-hz]]],
        [[0, 1,0], [[-hx,hy,-hz],[-hx,hy,hz],[hx,hy,hz],[hx,hy,-hz]]],
        [[0,-1,0], [[-hx,-hy,hz],[-hx,-hy,-hz],[hx,-hy,-hz],[hx,-hy,hz]]],
        [[0,0, 1], [[-hx,-hy,hz],[hx,-hy,hz],[hx,hy,hz],[-hx,hy,hz]]],
        [[0,0,-1], [[hx,-hy,-hz],[-hx,-hy,-hz],[-hx,hy,-hz],[hx,hy,-hz]]]
      ];
      const uvs = [[0,0],[1,0],[1,1],[0,1]];
      for (let f = 0; f < faces.length; f++) {
        const n = faces[f][0], verts = faces[f][1];
        const b = acc.pos.length / 3;
        for (let i = 0; i < 4; i++) {
          acc.pos.push(cx + verts[i][0], cy + verts[i][1], cz + verts[i][2]);
          acc.nor.push(n[0], n[1], n[2]);
          acc.uv.push(uvs[i][0], uvs[i][1]);
        }
        acc.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
    }

    function buildKeyMetalGeometry(variant, isHero) {
      const acc = createAcc();
      const shaftProfile = [
        [0.001, -0.52], [0.020, -0.52], [0.026, -0.50], [0.020, -0.47],
        [0.021, -0.22], [0.032, -0.20], [0.022, -0.18], [0.022,  0.06],
        [0.036,  0.085], [0.026,  0.11], [0.042,  0.145], [0.030,  0.175],
        [0.048,  0.205], [0.034,  0.235], [0.001,  0.245]
      ];
      addLathe(acc, shaftProfile, isHero ? 18 : 12);

      for (const side of [-1, 1]) {
        addSolidBox(acc, side * 0.042, 0.145, -0.006, 0.032, 0.036, 0.028);
      }

      const tubeR = isHero ? 0.020 : 0.017;
      if (isHero) {
        const outerPts = [];
        for (let i = 0; i <= 26; i++) {
          const a = (i / 26) * Math.PI * 2;
          const rx = 0.165 * Math.sin(a);
          const ry = 0.195 * (1 - Math.cos(a)) * 0.5 + 0.02 * Math.sin(a * 2);
          const apex = Math.pow(Math.max(0, -Math.cos(a)), 3.0) * 0.055;
          outerPts.push(new THREE.Vector3(rx, 0.225 + ry + apex, 0));
        }
        addTube(acc, outerPts, tubeR * 1.05, 9, true);

        const lobes = [[0, 0.455, 0.072], [-0.078, 0.345, 0.068], [0.078, 0.345, 0.068]];
        for (let l = 0; l < lobes.length; l++) {
          const [lx, ly, lr] = lobes[l];
          const pts = [];
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            pts.push(new THREE.Vector3(lx + Math.cos(a) * lr, ly + Math.sin(a) * lr, 0));
          }
          addTube(acc, pts, tubeR * 0.72, 7, true);
        }
        // Solidly seated top gothic spire finial (zero floating gap)
        addLathe(acc, [
          [0.001, 0.452], [0.026, 0.472], [0.015, 0.498], [0.024, 0.525], [0.001, 0.585]
        ], 10);
      } else if (variant === 0) {
        const lobes = [[0, 0.44, 0.088], [-0.082, 0.33, 0.082], [0.082, 0.33, 0.082]];
        for (let l = 0; l < lobes.length; l++) {
          const [lx, ly, lr] = lobes[l];
          const pts = [];
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            pts.push(new THREE.Vector3(lx + Math.cos(a) * lr, ly + Math.sin(a) * lr, 0));
          }
          addTube(acc, pts, tubeR, 7, true);
        }
        addLathe(acc, [[0.001, 0.51], [0.022, 0.535], [0.001, 0.595]], 8);
      } else if (variant === 1) {
        for (const side of [-1, 1]) {
          const pts = [];
          for (let i = 0; i <= 16; i++) {
            const a = (i / 16) * Math.PI;
            const x = side * (0.135 * Math.pow(Math.sin(a), 0.85) + 0.025 * Math.sin(a * 2.0));
            const y = 0.235 + 0.25 * (1 - Math.cos(a)) * 0.5 + 0.04 * Math.sin(a);
            pts.push(new THREE.Vector3(x, y, 0));
          }
          addTube(acc, pts, tubeR, 7, false);
        }
        addLathe(acc, [[0.001, 0.47], [0.024, 0.50], [0.001, 0.57]], 8);
      } else {
        const outer = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          outer.push(new THREE.Vector3(Math.cos(a) * 0.145, 0.375 + Math.sin(a) * 0.145, 0));
        }
        addTube(acc, outer, tubeR, 7, true);
        const quat = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          const r = 0.088 + 0.032 * Math.cos(a * 4.0);
          quat.push(new THREE.Vector3(Math.cos(a) * r, 0.375 + Math.sin(a) * r, 0));
        }
        addTube(acc, quat, tubeR * 0.72, 6, true);
        addLathe(acc, [[0.001, 0.50], [0.020, 0.525], [0.001, 0.58]], 8);
      }

      const bitZ = 0.022;
      addSolidBox(acc, 0.068, -0.34, 0, 0.105, 0.028, bitZ);
      addSolidBox(acc, 0.074, -0.455, 0, 0.118, 0.030, bitZ);
      addSolidBox(acc, 0.116, -0.398, 0, 0.028, 0.135, bitZ);
      addSolidBox(acc, 0.066, -0.398, 0, 0.024, 0.062, bitZ * 0.85);
      addSolidBox(acc, 0.142, -0.352, 0, 0.026, 0.044, bitZ * 0.9);
      addSolidBox(acc, 0.142, -0.444, 0, 0.026, 0.046, bitZ * 0.9);
      if (isHero) {
        addSolidBox(acc, -0.064, -0.345, 0, 0.095, 0.026, bitZ);
        addSolidBox(acc, -0.068, -0.452, 0, 0.105, 0.028, bitZ);
        addSolidBox(acc, -0.108, -0.398, 0, 0.026, 0.125, bitZ);
        addSolidBox(acc, -0.060, -0.398, 0, 0.022, 0.056, bitZ * 0.85);
      }
      return finalizeGeo(acc);
    }

    function buildWingGeometry(isBentRight) {
      const pos = [], nor = [], uv = [], meta = [], idx = [];

      function addSingleWing(side, isHind, bendRight) {
        const segU = 16, segV = 7;
        const base = pos.length / 3;
        const len = isHind ? 0.35 : 0.56;
        const maxW = isHind ? 0.135 : 0.195;
        const yOffset = isHind ? 0.115 : 0.155;
        const sweepBack = isHind ? -0.14 : -0.06;
        const sweepUp = isHind ? -0.05 : 0.11;

        for (let iu = 0; iu <= segU; iu++) {
          const u = iu / segU;
          const leadCurve = Math.sin(Math.pow(u, 0.62) * Math.PI) * (1.0 - 0.16 * u);
          const width = maxW * (0.14 + 0.86 * leadCurve);
          let notch = 1.0;
          if (bendRight) {
            if (u > 0.36 && u < 0.54) notch -= 0.42 * Math.sin(((u - 0.36) / 0.18) * Math.PI);
            if (u > 0.66 && u < 0.84) notch -= 0.38 * Math.sin(((u - 0.66) / 0.18) * Math.PI);
          }

          let spanX = side * (0.04 + u * len);
          let spanY = yOffset + u * sweepUp + Math.sin(u * Math.PI) * (isHind ? 0.015 : 0.055);
          let spanZ = -0.01 + u * sweepBack - Math.pow(u, 1.8) * 0.05;

          let crumpleZ = 0.0, crumpleY = 0.0;
          if (bendRight && u > 0.35) {
            const bu = (u - 0.35) / 0.65;
            const bendAngle = 1.18;
            const dx = (u - 0.35) * len;
            spanX = side * (0.04 + 0.35 * len + dx * Math.cos(bendAngle));
            spanY = (yOffset + 0.35 * sweepUp + Math.sin(0.35 * Math.PI) * 0.055) - dx * Math.sin(bendAngle) * 1.05;
            spanZ += bu * 0.11;
            crumpleZ = Math.sin(bu * Math.PI * 3.5) * 0.042 * bu;
            crumpleY = Math.cos(bu * Math.PI * 4.0) * 0.024 * bu;
          } else if (isBentRight && side > 0 && isHind && u > 0.25) {
            const bu = (u - 0.25) / 0.75;
            spanY -= bu * 0.10;
            spanZ += bu * 0.04;
          }

          for (let iv = 0; iv <= segV; iv++) {
            const v = iv / segV;
            const chord = (v - 0.28) * width * notch;
            const camber = Math.sin(v * Math.PI) * 0.022 * Math.sin(u * Math.PI);
            const foldTwist = (bendRight && u > 0.35) ? Math.sin((u - 0.35) * 14.0 + v * 5.0) * 0.026 * v : 0.0;
            pos.push(spanX, spanY - chord * 0.78 + camber + crumpleY, spanZ - chord * 0.58 + crumpleZ + foldTwist);
            nor.push(0, 0.55, 0.835);
            uv.push(u, v);
            meta.push(side, isHind ? 1.0 : 0.0, bendRight ? 1.0 : 0.0);
          }
        }
        const stride = segV + 1;
        for (let iu = 0; iu < segU; iu++) {
          for (let iv = 0; iv < segV; iv++) {
            const a = base + iu * stride + iv;
            idx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
          }
        }
      }

      addSingleWing(-1, false, false);
      addSingleWing( 1, false, isBentRight);
      addSingleWing(-1, true,  false);
      addSingleWing( 1, true,  false);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setAttribute('aWingMeta', new THREE.BufferAttribute(new Float32Array(meta), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    // -----------------------------------------------------------------------
    // Shaders (Z-UP world lighting anchored to Tower Gallery wall lantern)
    // -----------------------------------------------------------------------
    function createKeyMetalMaterial(palette) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime,
          uAccio: sharedUniforms.uAccio,
          uLanternPos: sharedUniforms.uLanternPos,
          uBaseColor: { value: new THREE.Color(palette.base) },
          uSpecColor: { value: new THREE.Color(palette.spec) },
          uRimColor: { value: new THREE.Color(palette.rim) },
          uIsHero: { value: palette.isHero ? 1.0 : 0.0 }
        },
        vertexShader: `
          varying vec3 vWPos;
          varying vec3 vWNor;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz;
            vWNor = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uAccio;
          uniform vec3 uLanternPos;
          uniform vec3 uBaseColor;
          uniform vec3 uSpecColor;
          uniform vec3 uRimColor;
          uniform float uIsHero;
          varying vec3 vWPos;
          varying vec3 vWNor;

          float hash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          float noise3(vec3 p) {
            vec3 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                  mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                  mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          void main() {
            vec3 N = normalize(vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            float pat = noise3(vWPos * 14.0) * 0.65 + noise3(vWPos * 32.0) * 0.35;
            vec3 albedo = uBaseColor * (0.68 + 0.44 * pat);

            // Warm wall-lantern key light inside chamber + doorway candle fill + top vault fill
            vec3 L1 = normalize(uLanternPos - vWPos);
            vec3 L2 = normalize(vec3(41.5, -66.8, 72.4) - vWPos);
            vec3 L3 = normalize(vec3(-0.3, 0.2, 1.0));

            float d1 = max(dot(N, L1), 0.0);
            float d2 = max(dot(N, L2), 0.0);
            float d3 = max(dot(N, L3), 0.0);

            vec3 H1 = normalize(L1 + V);
            vec3 H2 = normalize(L2 + V);
            float s1 = pow(max(dot(N, H1), 0.0), 40.0);
            float s2 = pow(max(dot(N, H2), 0.0), 54.0);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

            vec3 col = albedo * (0.34 + d1 * vec3(1.20, 0.94, 0.64) * 0.88 + d2 * vec3(0.95, 0.84, 0.72) * 0.56 + d3 * vec3(0.70, 0.84, 1.05) * 0.35);
            col += uSpecColor * (s1 * 1.12 + s2 * 0.92) * (0.75 + 0.4 * pat);
            col += uRimColor * fres * (0.45 + 0.45 * uIsHero + 0.42 * uAccio * uIsHero);

            if (uIsHero > 0.5) {
              float pulse = 0.5 + 0.5 * sin(uTime * 3.2 + vWPos.z * 5.0);
              col += vec3(0.26, 0.58, 1.0) * fres * (0.35 + 0.55 * uAccio) * (0.7 + 0.3 * pulse);
            }
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function createWingMaterial(isHero, flapFreq, flapPhase) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uFlightTime: sharedUniforms.uFlightTime,
          uTime: sharedUniforms.uTime,
          uAccio: sharedUniforms.uAccio,
          uFreeze: sharedUniforms.uFreeze,
          uIsHero: { value: isHero ? 1.0 : 0.0 },
          uFlapFreq: { value: flapFreq },
          uFlapPhase: { value: flapPhase }
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        vertexShader: `
          attribute vec3 aWingMeta;
          uniform float uFlightTime;
          uniform float uTime;
          uniform float uFreeze;
          uniform float uIsHero;
          uniform float uFlapFreq;
          uniform float uFlapPhase;
          varying vec2 vUv;
          varying vec3 vWPos;
          varying vec3 vWNor;
          varying vec3 vMeta;

          void main() {
            vUv = uv;
            vMeta = aWingMeta;
            float side = aWingMeta.x;
            float isHind = aWingMeta.y;
            float isBent = aWingMeta.z;

            float u = uv.x;
            float lag = u * 0.52 + isHind * 0.65;
            float rawFlap = sin(uFlightTime * uFlapFreq + uFlapPhase - lag);
            float tremor = sin(uTime * 19.0 + uFlapPhase) * 0.045 * uFreeze;
            float amp = (isHind > 0.5 ? 0.52 : 0.68);
            float baseLift = 0.0;
            if (isBent > 0.5) {
              amp = 0.22;
              baseLift = -0.26;
              rawFlap = rawFlap * 0.75 + sin(uFlightTime * uFlapFreq * 2.1 + uFlapPhase) * 0.25;
            } else if (uIsHero > 0.5 && side < 0.0 && isHind < 0.5) {
              baseLift = 0.16;
            }
            float angle = (baseLift + rawFlap * amp + tremor) * (0.20 + 0.80 * u);

            vec3 p = position;
            float pivotX = side * 0.038;
            float pivotY = isHind > 0.5 ? 0.115 : 0.155;
            float dx = p.x - pivotX;
            float dy = p.y - pivotY;
            float ca = cos(angle * side);
            float sa = sin(angle * side);
            p.x = pivotX + dx * ca - dy * sa;
            p.y = pivotY + dx * sa + dy * ca;
            p.z += cos(uFlightTime * uFlapFreq + uFlapPhase) * (uv.y - 0.3) * 0.06 * u;

            vec4 wp = modelMatrix * vec4(p, 1.0);
            vWPos = wp.xyz;
            vWNor = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uAccio;
          uniform float uIsHero;
          varying vec2 vUv;
          varying vec3 vWPos;
          varying vec3 vWNor;
          varying vec3 vMeta;

          void main() {
            float u = vUv.x;
            float v = vUv.y;

            float edgeU = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.86, 1.0, u));
            float edgeV = smoothstep(0.0, 0.10, v) * (1.0 - smoothstep(0.84, 1.0, v));
            float silhouette = edgeU * edgeV;
            if (silhouette < 0.01) discard;

            float costal = 1.0 - smoothstep(0.02, 0.13, v);
            float fanCoord = (v - 0.08) * 7.2 - pow(u, 1.35) * 3.8;
            float veinLine = 1.0 - smoothstep(0.04, 0.16, abs(fract(fanCoord) - 0.5) * 2.0);
            veinLine *= smoothstep(0.08, 0.25, u) * (1.0 - smoothstep(0.75, 0.98, u));
            float microBarb = 1.0 - smoothstep(0.05, 0.22, abs(fract(u * 22.0 + v * 5.0) - 0.5) * 2.0);
            float veins = clamp(costal * 0.85 + veinLine * 0.52 + microBarb * 0.16, 0.0, 1.0);

            vec3 N = normalize(gl_FrontFacing ? vWNor : -vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            float ndv = abs(dot(N, V));
            float fres = pow(1.0 - ndv, 2.2);

            vec3 pearl = vec3(0.88, 0.92, 0.97);
            vec3 goldTint = vec3(0.98, 0.88, 0.68);
            vec3 iceBlue = vec3(0.58, 0.82, 1.00);
            float iridWave = 0.5 + 0.5 * sin(ndv * 9.0 + u * 5.5 - uTime * 1.4);
            vec3 wingCol = mix(pearl, goldTint, iridWave * 0.45);
            wingCol = mix(wingCol, iceBlue, fres * 0.65);

            if (uIsHero > 0.5) {
              vec3 brightBlue = mix(vec3(0.14, 0.52, 1.00), vec3(0.46, 0.82, 1.00), fres * 0.65 + veins * 0.35);
              wingCol = mix(wingCol, brightBlue, 0.80 + 0.15 * uAccio);
              if (vMeta.z > 0.5) {
                float crease = 1.0 - smoothstep(0.0, 0.055, abs(u - 0.35));
                float crumpleShade = 0.78 + 0.22 * sin((u - 0.35) * 26.0 + v * 6.0);
                if (u > 0.35) wingCol *= crumpleShade;
                wingCol += vec3(0.68, 0.90, 1.0) * crease * 0.85;
              }
            }

            wingCol += vec3(0.24, 0.28, 0.34) * veins;
            wingCol = 1.0 - exp(-wingCol * 1.15);

            float alpha = silhouette * (0.34 + 0.36 * veins + 0.30 * fres);
            alpha = clamp(alpha * (uIsHero > 0.5 ? 1.18 : 0.92), 0.0, 0.92);
            gl_FragColor = vec4(wingCol, alpha);
          }
        `
      });
    }

    function ensureBuilt() {
      if (built) return;
      built = true;

      const rand = mulberry32(19911031);
      rootGroup = new THREE.Object3D();
      rootGroup.name = 'EasterEgg_WingedKeys';

      const keyGeos = [
        buildKeyMetalGeometry(0, false),
        buildKeyMetalGeometry(1, false),
        buildKeyMetalGeometry(2, false)
      ];
      const heroKeyGeo = buildKeyMetalGeometry(0, true);
      const normalWingGeo = buildWingGeometry(false);
      const bentWingGeo = buildWingGeometry(true);

      const palettes = [
        { base: 0xa48554, spec: 0xffe4b0, rim: 0xdcb472, isHero: false },
        { base: 0x867965, spec: 0xe6d6b8, rim: 0xbba480, isHero: false },
        { base: 0x7b818c, spec: 0xd4dce6, rim: 0x8ea6c2, isHero: false }
      ];
      const heroPalette = { base: 0xd4dee9, spec: 0xffffff, rim: 0x6ec0ff, isHero: true };

      const keyMats = palettes.map(createKeyMetalMaterial);
      const heroMat = createKeyMetalMaterial(heroPalette);

      keys = [];
      for (let i = 0; i < TOTAL_KEYS; i++) {
        const isHero = (i === 0);
        const keyRoot = new THREE.Object3D();

        // Inner visual wrapper maps local Y-up -> Z-up facing -X (toward doorway player)
        const visual = new THREE.Object3D();
        visual.rotation.order = 'ZYX';
        visual.rotation.x = Math.PI * 0.5;
        visual.rotation.z = -Math.PI * 0.5;

        const body = new THREE.Mesh(
          isHero ? heroKeyGeo : keyGeos[i % 3],
          isHero ? heroMat : keyMats[i % 3]
        );
        const flapFreq = isHero ? 20.0 : (22.5 + rand() * 8.5);
        const flapPhase = rand() * Math.PI * 2;
        const wings = new THREE.Mesh(
          isHero ? bentWingGeo : normalWingGeo,
          createWingMaterial(isHero, flapFreq, flapPhase)
        );
        wings.frustumCulled = false;

        visual.add(body);
        visual.add(wings);

        // Soft sapphire-silver aura sprite on the Hero Key
        if (isHero) {
          const haloGeo = new THREE.BufferGeometry();
          haloGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.14, 0]), 3));
          const haloMat = new THREE.ShaderMaterial({
            uniforms: { uTime: sharedUniforms.uTime, uAccio: sharedUniforms.uAccio },
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `
              uniform float uAccio;
              void main() {
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = clamp((95.0 + 145.0 * uAccio) / max(-mv.z, 0.4), 10.0, 210.0);
                gl_Position = projectionMatrix * mv;
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform float uAccio;
              void main() {
                float d = length(gl_PointCoord - 0.5) * 2.0;
                if (d > 1.0) discard;
                float pulse = 0.88 + 0.12 * sin(uTime * 3.4);
                float edgeFade = 1.0 - smoothstep(0.55, 1.0, d);
                float g = exp(-d * d * 4.5) * edgeFade * (0.20 + 0.40 * uAccio) * pulse;
                vec3 col = mix(vec3(0.32, 0.72, 1.0), vec3(1.0, 0.88, 0.62), smoothstep(0.0, 0.55, 1.0 - d));
                gl_FragColor = vec4(col, g);
              }
            `
          });
          visual.add(new THREE.Points(haloGeo, haloMat));
        }

        // Proportioned to the 3.6m archway & 5.0m stone chamber
        const scale = isHero ? 0.56 : (0.30 + rand() * 0.12);
        keyRoot.scale.setScalar(scale);
        keyRoot.add(visual);
        rootGroup.add(keyRoot);

        // Constrain all flight paths cleanly inside the surveyed stone chamber:
        // x in [46.6, 49.45], y in [-70.5, -65.5], z in [70.35, 73.75]
        // First 14 keys stay closer to y = -68 ± 1.6m so the doorway view is lush!
        const ySpan = isHero ? 0.85 : (i < 15 ? (0.45 + rand() * 1.15) : (1.1 + rand() * 1.55));
        const xSpan = isHero ? 0.65 : (0.40 + rand() * 0.85);
        keys.push({
          root: keyRoot,
          isHero,
          xCenter: isHero ? 47.7 : (47.35 + rand() * 1.45),
          xAmp: xSpan,
          yAmp: ySpan,
          zCenter: isHero ? 71.75 : (70.65 + rand() * 2.55),
          zAmp: isHero ? 0.28 : (0.18 + rand() * 0.36),
          speed: isHero ? 0.65 : (0.50 + rand() * 0.58) * (rand() > 0.5 ? 1 : -1),
          phase: rand() * Math.PI * 2,
          bobFreq: 1.1 + rand() * 1.4,
          vortexAngle: (i / TOTAL_KEYS) * Math.PI * 2,
          vortexR: 1.05 + (i % 4) * 0.35,
          vortexZ: 70.55 + ((i * 7) % 13) * 0.22,
          pos: new THREE.Vector3(CHAMBER_X, CHAMBER_Y, CHAMBER_Z),
          prevPos: new THREE.Vector3(CHAMBER_X, CHAMBER_Y, CHAMBER_Z),
          vel: new THREE.Vector3(0, 1, 0)
        });
      }

      // Shimmering silver-gold fairy dust drifting inside the stone chamber
      const DUST_COUNT = 190;
      const dustPos = new Float32Array(DUST_COUNT * 3);
      const dustMeta = new Float32Array(DUST_COUNT * 3);
      for (let i = 0; i < DUST_COUNT; i++) {
        dustPos[i * 3] = 45.2 + rand() * 4.4;
        dustPos[i * 3 + 1] = CHAMBER_Y + (rand() - 0.5) * 5.2;
        dustPos[i * 3 + 2] = 70.0 + rand() * 3.8;
        dustMeta[i * 3] = rand() * Math.PI * 2;
        dustMeta[i * 3 + 1] = 0.55 + rand() * 1.15;
        dustMeta[i * 3 + 2] = rand() > 0.68 ? 1.0 : 0.0;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      dustGeo.setAttribute('aMeta', new THREE.BufferAttribute(dustMeta, 3));
      const dustMat = new THREE.ShaderMaterial({
        uniforms: { uFlightTime: sharedUniforms.uFlightTime, uAccio: sharedUniforms.uAccio },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aMeta;
          uniform float uFlightTime;
          uniform float uAccio;
          varying float vTwinkle;
          varying float vType;
          void main() {
            vec3 p = position;
            float ph = aMeta.x;
            float sp = aMeta.y;
            p.x += sin(uFlightTime * sp * 0.5 + ph) * 0.22;
            p.y += cos(uFlightTime * sp * 0.55 + ph * 1.2) * 0.28;
            p.z += sin(uFlightTime * sp * 0.45 + ph * 0.8) * 0.20;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = clamp((20.0 + 14.0 * uAccio) * aMeta.y / max(-mv.z, 0.5), 2.0, 12.0);
            vTwinkle = 0.45 + 0.55 * sin(uFlightTime * 3.8 * sp + ph);
            vType = aMeta.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uAccio;
          varying float vTwinkle;
          varying float vType;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float g = exp(-d * d * 5.2);
            vec3 col = mix(vec3(1.0, 0.88, 0.62), vec3(0.42, 0.78, 1.0), vType);
            gl_FragColor = vec4(col * (0.55 + 0.55 * uAccio), g * vTwinkle * (0.52 + 0.35 * uAccio));
          }
        `
      });
      const dustPoints = new THREE.Points(dustGeo, dustMat);
      dustPoints.frustumCulled = false;
      rootGroup.add(dustPoints);

      // Explicit XY golden Accio lock-rune ring on the archway stone threshold (Z = 69.575m)
      const rQuad = 1.08;
      const runeGeo = new THREE.BufferGeometry();
      runeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        HERO_ACCIO_X - rQuad, HERO_ACCIO_Y - rQuad, FLOOR_Z + 0.025,
        HERO_ACCIO_X + rQuad, HERO_ACCIO_Y - rQuad, FLOOR_Z + 0.025,
        HERO_ACCIO_X + rQuad, HERO_ACCIO_Y + rQuad, FLOOR_Z + 0.025,
        HERO_ACCIO_X - rQuad, HERO_ACCIO_Y + rQuad, FLOOR_Z + 0.025
      ]), 3));
      runeGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0,0, 1,0, 1,1, 0,1]), 2));
      runeGeo.setIndex([0, 1, 2, 0, 2, 3]);
      const runeMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime, uAccio: sharedUniforms.uAccio },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uAccio;
          varying vec2 vUv;
          void main() {
            if (uAccio < 0.01) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;
            float ang = atan(p.y, p.x);
            float ring1 = 1.0 - smoothstep(0.015, 0.055, abs(r - 0.72));
            float ring2 = 1.0 - smoothstep(0.012, 0.045, abs(r - 0.88));
            float ticks = smoothstep(0.25, 0.8, sin(ang * 24.0 + uTime * 1.4));
            float softCore = exp(-r * r * 3.8) * 0.25;
            vec3 col = vec3(0.96, 0.80, 0.44) * (ring1 * 0.65 + ring2 * ticks * 0.42)
                     + vec3(0.38, 0.74, 1.0) * softCore;
            float alpha = clamp((ring1 * 0.75 + ring2 * ticks * 0.5 + softCore) * uAccio, 0.0, 0.92);
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
      rootGroup.add(new THREE.Mesh(runeGeo, runeMat));

      scene.add(rootGroup);
    }

    function isNear(camPos, camForward) {
      if (!camPos) return false;
      if (camPos.z <= 68.2 || camPos.z >= 76.2) return false;
      // Physically inside the eastern stone turret chamber -> always Winged Keys regardless of look direction
      if (camPos.x > 44.6 && camPos.x < 53.0 && Math.abs(camPos.y - CHAMBER_Y) < 7.5) {
        return true;
      }
      // Standing in the wooden doorway vestibule (40.2..44.6): disambiguate by camera facing!
      // Facing East (+X, toward the doorway/arch) -> Winged Keys; turning West (-X, toward Grand Staircase) -> Grand Staircase
      if (camPos.x > 40.2 && camPos.x <= 44.6 && Math.abs(camPos.y - CHAMBER_Y) < 4.5) {
        return !camForward || camForward.x > 0.12;
      }
      return false;
    }

    function triggerAccio() {
      ensureBuilt();
      accioActive = !accioActive;
      playSpellSound('accio');
      return accioActive;
    }

    function triggerFreeze() {
      ensureBuilt();
      freezeActive = !freezeActive;
      playSpellSound('freeze');
      return freezeActive;
    }

    const tmpDiff = new THREE.Vector3();

    function update(clock, camPos, camForward, reflecting, enabled) {
      const dist = camPos
        ? Math.hypot(camPos.x - CHAMBER_X, camPos.y - CHAMBER_Y, camPos.z - CHAMBER_Z)
        : 999;

      if (!enabled) {
        if (rootGroup) rootGroup.visible = false;
        return false;
      }

      if (dist < BUILD_R) ensureBuilt();
      if (!rootGroup) return false;

      const visible = !reflecting && dist < BUILD_R + 4.0;
      rootGroup.visible = visible;
      if (!visible) return false;

      const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
      lastClock = clock;

      sharedUniforms.uTime.value = clock;
      const targetAccio = accioActive ? 1.0 : 0.0;
      const targetFreeze = freezeActive ? 1.0 : 0.0;
      accioBlend += (targetAccio - accioBlend) * Math.min(1, dt * 3.8);
      freezeBlend += (targetFreeze - freezeBlend) * Math.min(1, dt * 6.5);
      sharedUniforms.uAccio.value = accioBlend;
      sharedUniforms.uFreeze.value = freezeBlend;

      const timeScale = 1.0 - freezeBlend * 0.985;
      flightTime += dt * timeScale;
      sharedUniforms.uFlightTime.value = flightTime;

      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        k.prevPos.copy(k.pos);

        const t = flightTime * k.speed + k.phase;
        // Dormant flight strictly bounded inside the surveyed stone chamber
        const dormX = k.xCenter + Math.sin(t * 0.85) * k.xAmp;
        const dormY = CHAMBER_Y + Math.cos(t) * k.yAmp;
        const dormZ = k.zCenter + Math.sin(flightTime * k.bobFreq + k.phase) * k.zAmp;

        if (k.isHero) {
          // On Accio: Hero Key dives gracefully to the center of the pointed archway
          const accX = HERO_ACCIO_X + Math.sin(flightTime * 1.1) * 0.04;
          const accY = HERO_ACCIO_Y + Math.sin(flightTime * 0.9) * 0.05;
          const accZ = HERO_ACCIO_Z + Math.sin(flightTime * 2.2) * 0.05;
          k.pos.set(
            lerp(dormX, accX, accioBlend),
            lerp(dormY, accY, accioBlend),
            lerp(dormZ, accZ, accioBlend)
          );
          k.root.position.copy(k.pos);

          tmpDiff.subVectors(k.pos, k.prevPos);
          if (tmpDiff.lengthSq() > 1e-8 && accioBlend < 0.75) {
            k.vel.lerp(tmpDiff.normalize(), 0.14);
          }
          const flyYaw = Math.atan2(k.vel.y, k.vel.x) + Math.PI;
          const dispYaw = Math.sin(flightTime * 0.65) * 0.30;
          // Z-UP rotation: z = yaw, y = forward tilt, x = banking roll
          k.root.rotation.order = 'ZYX';
          k.root.rotation.set(
            lerp(-0.12, -0.09 + 0.03 * Math.sin(flightTime * 1.8), accioBlend),
            lerp(0.24, 0.06, accioBlend),
            lerp(flyYaw, dispYaw, accioBlend)
          );
        } else {
          // On Accio: Swarm forms a swirling vortex framing the chamber behind the archway
          const va = k.vortexAngle + flightTime * 0.85 * (i % 2 === 0 ? 1 : -0.75);
          const accX = 48.15 + Math.sin(va) * 0.95;
          const accY = CHAMBER_Y + Math.cos(va) * (1.25 + (i % 4) * 0.42);
          const accZ = k.vortexZ + Math.sin(flightTime * 2.0 + k.phase) * 0.14;

          k.pos.set(
            lerp(dormX, accX, accioBlend),
            lerp(dormY, accY, accioBlend),
            lerp(dormZ, accZ, accioBlend)
          );
          k.root.position.copy(k.pos);

          tmpDiff.subVectors(k.pos, k.prevPos);
          if (tmpDiff.lengthSq() > 1e-8) {
            k.vel.lerp(tmpDiff.normalize(), 0.16);
          }
          const yaw = Math.atan2(k.vel.y, k.vel.x) + Math.PI;
          const tilt = 0.22 + Math.max(-0.3, Math.min(0.3, -k.vel.z * 0.7));
          const roll = Math.max(-0.45, Math.min(0.45, k.vel.y * 0.35));
          k.root.rotation.order = 'ZYX';
          k.root.rotation.set(roll, tilt, yaw);
        }
      }

      return isNear(camPos, camForward);
    }

    return {
      isNear,
      triggerAccio,
      triggerFreeze,
      update
    };
  };
})();
