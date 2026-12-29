(() => {
  'use strict';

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

  // Pure Catmull-Rom spline evaluator (zero reliance on THREE.CatmullRomCurve3)
  function evalCatmullRom(pts, u, out) {
    const n = pts.length - 1;
    const f = Math.max(0, Math.min(n - 1e-6, u * n));
    const i1 = Math.floor(f);
    const t = f - i1;
    const p0 = pts[Math.max(0, i1 - 1)];
    const p1 = pts[i1];
    const p2 = pts[Math.min(n, i1 + 1)];
    const p3 = pts[Math.min(n, i1 + 2)];
    const t2 = t * t, t3 = t2 * t;
    out.set(
      0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
      0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3)
    );
    return out;
  }

  // Pure Z-UP open truncated cone geometry for Lumos Solem sunlight shafts
  function buildOpenConeGeo(THREE, topR, botR, height, radialSegs) {
    const pos = [], norm = [], uv = [], idx = [];
    const slope = (botR - topR) / height;
    for (let yIdx = 0; yIdx <= 1; yIdx++) {
      const v = yIdx; // 0 = bottom (soil), 1 = top (dome)
      const z = v * height;
      const r = botR + (topR - botR) * v;
      for (let i = 0; i <= radialSegs; i++) {
        const u = i / radialSegs;
        const a = u * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(ca * r, sa * r, z);
        const nl = Math.hypot(ca, sa, slope) || 1;
        norm.push(ca / nl, sa / nl, slope / nl);
        uv.push(u, v);
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < radialSegs; i++) {
      const a = i, b = i + 1, c = stride + i, d = stride + i + 1;
      idx.push(a, b, d, a, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(norm), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    return geo;
  }

  // ---------------------------------------------------------------------------
  // 棕榈厅 · 魔鬼网与太阳强光咒 (Palm House · Devil's Snare & Lumos Solem)
  // Coordinates surveyed from world.gz (Z-UP):
  //   Camera: (6.47, 117.95, 52.95), yaw=345, pitch=14
  //   Central octagonal planter center: (3.70, 128.40), rim R≈5.6m
  //   Walkway floor Z=51.66, soil Z≈52.28, rim top Z≈52.58, glass dome peak Z≈74.9
  // ---------------------------------------------------------------------------
  function createPalmHouseEasterEgg(THREE, scene, shader) {
    const CX = 3.70;
    const CY = 128.40;
    const FLOOR_Z = 51.66;
    const SOIL_Z = 52.28;

    // 8 real palm tree trunk positions surveyed from world.gz (kind=98, Z=53..56)
    const REAL_PALMS = [
      { x: 7.09, y: 130.46, r: 0.24, h: 6.8 },
      { x: 3.95, y: 132.33, r: 0.23, h: 7.2 },
      { x: 3.26, y: 128.39, r: 0.26, h: 8.4 },
      { x: 0.54, y: 128.19, r: 0.22, h: 6.5 },
      { x: 0.30, y: 131.30, r: 0.22, h: 6.9 },
      { x: 5.06, y: 124.61, r: 0.23, h: 6.6 },
      { x: 7.40, y: 127.02, r: 0.22, h: 6.2 },
      { x: 1.27, y: 125.10, r: 0.23, h: 6.7 },
    ];

    const group = new THREE.Object3D();
    group.name = 'EasterEgg_PalmHouse';
    group.visible = false;
    scene.add(group);

    const uniforms = {
      uTime: { value: 0 },
      uLight: { value: 0 },
      uRecoil: { value: 0 },
      uFlinch: { value: 0 },
      uBloom: { value: 0 },
    };

    // Extinguish Palm House planter lanterns & baked rim glow in dark state;
    // re-ignite them + cast warm golden Lumos Solem sunlight when L is pressed!
    if (shader && shader.uniforms && typeof shader.fragmentShader === 'string') {
      shader.uniforms.uPalmLight = uniforms.uLight;
      shader.fragmentShader =
        'uniform float uPalmLight;\n' +
        shader.fragmentShader.replace(
          /gl_FragColor\s*=\s*vec4\(([^;]+)\);(?!.*gl_FragColor)/s,
          `if (p.x > -11.5 && p.x < 19.0 && p.y > 113.0 && p.y < 144.0 && p.z > 50.2 && p.z < 76.5) {
            float _rPH = length(p.xy - vec2(3.70, 128.40));
            if (_rPH < 14.5) {
              float _edgePH = 1.0 - smoothstep(11.8, 14.5, _rPH);
              // Extinguish bright glowing planter lanterns & warm baked curb highlights when dark
              float _lumPH = max(col.r, max(col.g, col.b));
              float _lampMask = smoothstep(0.42, 0.92, _lumPH);
              vec3 _coldBase = col * vec3(0.24, 0.30, 0.42);
              vec3 _unlitLamp = vec3(0.06, 0.09, 0.13);
              vec3 _darkPH = mix(_coldBase, _unlitLamp, _lampMask * 0.88);
              // Warm Lumos Solem sunlight pool & restored lantern glow when lit
              float _sunPool = exp(-_rPH * _rPH * 0.022) * uPalmLight;
              vec3 _litBase = col + vec3(0.24, 0.18, 0.07) * _sunPool;
              vec3 _litPH = _litBase / (1.0 + max(vec3(0.0), _litBase - 0.86) * 0.55);
              col = mix(col, mix(_darkPH, _litPH, uPalmLight), _edgePH);
            }
          }
          gl_FragColor = vec4($1);`
        );
      shader.needsUpdate = true;
    }

    let built = false;
    let isSunlight = false;
    let lightVal = 0, recoilVal = 0, bloomVal = 0, flinchVal = 0;
    let lastClock = 0;

    function buildGeometry() {
      if (built) return;
      built = true;

      const rand = mulberry32(19910604);
      const vPos = [], vNorm = [], vUV = [], vSeed = [], vAnchor = [], vDir = [], vIdx = [];
      const lPos = [], lNorm = [], lUV = [], lSeed = [], lAnchor = [], lDir = [], lIdx = [];

      function addLeaf(origin, tangent, normal, sideDir, scale, t, seed, anchor, dir) {
        const baseIdx = lPos.length / 3;
        const verts = [
          [0.0, 0.0, 0.0],
          [-0.36, 0.28, 0.05],
          [0.0, 0.34, -0.04],
          [0.36, 0.28, 0.05],
          [-0.24, 0.70, 0.02],
          [0.0, 0.74, -0.05],
          [0.24, 0.70, 0.02],
          [0.0, 1.05, -0.14],
        ];
        const uvs = [
          [0.5, 0.0], [0.0, 0.3], [0.5, 0.32], [1.0, 0.3],
          [0.12, 0.7], [0.5, 0.72], [0.88, 0.7], [0.5, 1.0],
        ];
        const fwd = sideDir.clone().multiplyScalar(0.82).addScaledVector(tangent, 0.45).addScaledVector(normal, 0.22).normalize();
        const up = normal.clone().cross(fwd).cross(fwd).negate();
        if (up.lengthSq() < 0.01) up.set(0, 0, 1);
        else up.normalize();
        const right = new THREE.Vector3().crossVectors(fwd, up).normalize();

        for (let i = 0; i < verts.length; i++) {
          const lx = verts[i][0] * scale;
          const ly = verts[i][1] * scale;
          const lz = verts[i][2] * scale;
          const p = origin.clone()
            .addScaledVector(right, lx)
            .addScaledVector(fwd, ly)
            .addScaledVector(up, lz);
          lPos.push(p.x, p.y, p.z);
          const n = up.clone().addScaledVector(right, lx > 0 ? -0.35 : (lx < 0 ? 0.35 : 0)).normalize();
          lNorm.push(n.x, n.y, n.z);
          lUV.push(uvs[i][0], uvs[i][1], t);
          lSeed.push(seed);
          lAnchor.push(anchor.x, anchor.y, anchor.z);
          lDir.push(dir.x, dir.y, dir.z);
        }
        const tris = [
          0, 1, 2, 0, 2, 3,
          1, 4, 5, 1, 5, 2,
          2, 5, 6, 2, 6, 3,
          4, 7, 5, 5, 7, 6,
        ];
        for (let i = 0; i < tris.length; i++) lIdx.push(baseIdx + tris[i]);
      }

      function addVine(points, rBase, rTip, radialSegs, seed, leafDensity) {
        const segs = Math.max(40, Math.floor(points.length * 6.0));
        const sampled = [];
        for (let i = 0; i <= segs; i++) {
          sampled.push(evalCatmullRom(points, i / segs, new THREE.Vector3()));
        }
        const anchor = sampled[0].clone();
        const tipDir = sampled[segs].clone().sub(anchor);
        if (tipDir.lengthSq() < 0.001) tipDir.set(1, 0, 0);
        else tipDir.normalize();

        const tangents = [];
        for (let i = 0; i <= segs; i++) {
          const prev = sampled[Math.max(0, i - 1)];
          const next = sampled[Math.min(segs, i + 1)];
          tangents.push(next.clone().sub(prev).normalize());
        }
        // Bishop parallel-transport frame in Z-UP
        let N = new THREE.Vector3(0, 0, 1);
        if (Math.abs(tangents[0].dot(N)) > 0.92) N.set(1, 0, 0);
        N.sub(tangents[0].clone().multiplyScalar(tangents[0].dot(N))).normalize();
        let B = new THREE.Vector3().crossVectors(tangents[0], N).normalize();

        const baseVert = vPos.length / 3;
        const ringStride = radialSegs + 1;
        const axis = new THREE.Vector3();

        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          if (i > 0) {
            axis.crossVectors(tangents[i - 1], tangents[i]);
            const sinA = axis.length();
            if (sinA > 1e-5) {
              axis.divideScalar(sinA);
              const ang = Math.asin(Math.min(1, sinA));
              // Rodrigues rotation of N around axis by ang
              const ca = Math.cos(ang), sa = Math.sin(ang);
              const dotAN = axis.dot(N);
              const crossAN = new THREE.Vector3().crossVectors(axis, N);
              N.set(
                N.x * ca + crossAN.x * sa + axis.x * dotAN * (1 - ca),
                N.y * ca + crossAN.y * sa + axis.y * dotAN * (1 - ca),
                N.z * ca + crossAN.z * sa + axis.z * dotAN * (1 - ca)
              ).normalize();
              B.crossVectors(tangents[i], N).normalize();
            }
          }
          const taper = Math.pow(1.0 - t, 0.72);
          const knot = 1.0 + 0.14 * Math.sin(t * 28.0 + seed * 7.0) * (1.0 - t * 0.5);
          const rad = (rTip + (rBase - rTip) * taper) * knot;
          const p = sampled[i];

          for (let j = 0; j <= radialSegs; j++) {
            const u = j / radialSegs;
            const phi = u * Math.PI * 2 + t * 5.0;
            const c = Math.cos(phi), s = Math.sin(phi);
            const rib = 1.0 + 0.08 * Math.sin(phi * 5.0 + seed);
            const nx = N.x * c + B.x * s;
            const ny = N.y * c + B.y * s;
            const nz = N.z * c + B.z * s;

            vPos.push(p.x + nx * rad * rib, p.y + ny * rad * rib, p.z + nz * rad * rib);
            vNorm.push(nx, ny, nz);
            vUV.push(u, t);
            vSeed.push(seed);
            vAnchor.push(anchor.x, anchor.y, anchor.z);
            vDir.push(tipDir.x, tipDir.y, tipDir.z);
          }

          if (leafDensity > 0 && t > 0.12 && t < 0.88 && (i % leafDensity === 0)) {
            const leafPhi = i * 2.39996 + seed * 11.0;
            const side = N.clone().multiplyScalar(Math.cos(leafPhi)).addScaledVector(B, Math.sin(leafPhi)).normalize();
            const up = tangents[i].clone().cross(side).normalize();
            const origin = p.clone().addScaledVector(side, rad * 0.85);
            const leafScale = (0.16 + 0.18 * (1.0 - t * 0.55)) * Math.min(1.4, rBase / 0.055);
            addLeaf(origin, tangents[i], up, side, leafScale, t, seed, anchor, tipDir);
          }
        }

        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < radialSegs; j++) {
            const a = baseVert + i * ringStride + j;
            const b = baseVert + (i + 1) * ringStride + j;
            const c = baseVert + (i + 1) * ringStride + (j + 1);
            const d = baseVert + i * ringStride + (j + 1);
            vIdx.push(a, b, d, b, c, d);
          }
        }
      }

      // --- Layer A: 14 Thick Predatory Stalks cresting the planter rim & rearing outward ---
      for (let i = 0; i < 14; i++) {
        const baseAng = (i / 14) * Math.PI * 2 + (rand() - 0.5) * 0.25;
        const rootR = 3.2 + rand() * 1.45;
        const archH = 1.75 + rand() * 1.75;
        const reachR = 6.0 + rand() * 1.35;
        const sway = (rand() - 0.5) * 0.42;
        const pts = [];
        for (let k = 0; k <= 8; k++) {
          const u = k / 8;
          const a = baseAng + sway * Math.sin(u * Math.PI * 1.2);
          let r, z;
          if (u < 0.35) {
            const lu = u / 0.35;
            r = rootR + (5.45 - rootR) * lu;
            z = SOIL_Z + Math.sin(lu * Math.PI * 0.7) * 0.58 + lu * 0.38;
          } else if (u < 0.75) {
            const lu = (u - 0.35) / 0.4;
            r = 5.45 + (reachR - 5.45) * Math.sin(lu * Math.PI * 0.65);
            z = SOIL_Z + 0.38 + Math.sin(lu * Math.PI * 0.85) * archH;
          } else {
            const lu = (u - 0.75) / 0.25;
            const curlAng = lu * Math.PI * 1.95;
            const curlR = 0.36 * (1.0 - lu * 0.55);
            r = reachR - 0.22 + Math.cos(curlAng) * curlR;
            z = SOIL_Z + 0.38 + archH * 0.48 + Math.sin(curlAng) * curlR - lu * 0.22;
          }
          pts.push(new THREE.Vector3(CX + Math.cos(a) * r, CY + Math.sin(a) * r, z));
        }
        addVine(pts, 0.090 + rand() * 0.022, 0.013, 9, rand() * 100.0, 5);
      }

      // --- Layer B: 24 Climbing Coils wrapping the 8 REAL palm tree trunks in world.gz ---
      for (let i = 0; i < 24; i++) {
        const palm = REAL_PALMS[i % REAL_PALMS.length];
        const startAng = rand() * Math.PI * 2;
        const turns = 1.6 + rand() * 1.8;
        const climbH = 3.2 + rand() * (palm.h - 2.6);
        const dirSign = rand() > 0.5 ? 1 : -1;
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          const u = k / 10;
          const ang = startAng + dirSign * u * turns * Math.PI * 2;
          const peelOut = u > 0.68 ? Math.pow((u - 0.68) / 0.32, 1.45) * (0.95 + rand() * 0.65) : 0.0;
          const rad = palm.r + 0.08 + peelOut;
          const droop = peelOut * 0.45;
          pts.push(new THREE.Vector3(
            palm.x + Math.cos(ang) * rad,
            palm.y + Math.sin(ang) * rad,
            SOIL_Z + u * climbH - droop
          ));
        }
        addVine(pts, 0.060 + rand() * 0.016, 0.010, 8, rand() * 100.0, 6);
      }

      // --- Layer C: 36 Slender Rim-Creeping Whip-Tendrils & Floor Runners ---
      for (let i = 0; i < 36; i++) {
        const baseAng = (i / 36) * Math.PI * 2 + (rand() - 0.5) * 0.22;
        const rootR = 4.0 + rand() * 1.15;
        const drapeDown = rand() > 0.40;
        const pts = [];
        for (let k = 0; k <= 7; k++) {
          const u = k / 7;
          const a = baseAng + Math.sin(u * Math.PI * 1.6 + i) * 0.16;
          let r, z;
          if (drapeDown) {
            r = rootR + u * (2.65 + rand() * 0.65);
            if (u < 0.35) {
              z = SOIL_Z + 0.05 + Math.sin((u / 0.35) * Math.PI * 0.5) * 0.32;
            } else {
              const lu = (u - 0.35) / 0.65;
              z = Math.max(FLOOR_Z + 0.07, SOIL_Z + 0.36 - lu * 1.05 + Math.sin(lu * Math.PI * 2.0) * 0.12);
            }
          } else {
            r = rootR + u * 1.5 + Math.sin(u * Math.PI * 2.5) * 0.25;
            z = SOIL_Z + 0.12 + Math.sin(u * Math.PI * 1.3) * (0.8 + rand() * 0.55);
          }
          pts.push(new THREE.Vector3(CX + Math.cos(a) * r, CY + Math.sin(a) * r, z));
        }
        addVine(pts, 0.030 + rand() * 0.011, 0.005, 6, rand() * 100.0, 7);
      }

      // Shared Z-UP GLSL agile serpentine displacement (Vines + Leaves 100% lockstep)
      const snareDisplaceGLSL = `
        vec3 displaceSnare(vec3 pos, float t, float seed, vec3 anchor, vec3 dir) {
          vec3 p = pos;
          float tipW = pow(clamp(t, 0.0, 1.0), 1.12);
          float agileTip = smoothstep(0.38, 1.0, t);

          // 1. Agile, multi-harmonic serpentine writhing & probing tentacles in darkness
          float darkAmp = mix(1.0, 0.16, uRecoil);
          vec3 side = normalize(vec3(-dir.y, dir.x, 0.0) + vec3(0.001, 0.0, 0.0));
          vec3 radOut = normalize(vec3(dir.x, dir.y, 0.0) + vec3(0.001, 0.0, 0.0));

          // Muscular traveling S-wave + nimble secondary darting/coiling tip motion
          float ph1 = uTime * 2.05 - t * 5.2 + seed;
          float ph2 = uTime * 3.45 - t * 8.4 + seed * 2.3;
          float swayS = sin(ph1) * 0.62 + sin(ph2) * 0.28 * agileTip;
          float swayZ = cos(ph1 * 0.88 + 0.6) * 0.42 + cos(ph2 * 0.92) * 0.22 * agileTip;
          float lunge = sin(uTime * 1.35 - t * 3.1 + seed * 1.3) * 0.48
                      + sin(uTime * 2.75 - t * 6.0 + seed * 0.8) * 0.18 * agileTip;

          p += side * swayS * tipW * darkAmp;
          p.z += swayZ * tipW * darkAmp;
          p += radOut * lunge * tipW * darkAmp;

          // 2. Dramatic photophobic whiplash & shudder when Lumos Solem strikes!
          if (uFlinch > 0.005) {
            float whip = sin(uTime * 42.0 + t * 14.0 + seed * 3.1) * uFlinch * tipW;
            float joltUp = sin(uFlinch * 3.14159) * tipW * 0.52;
            p += side * whip * 0.40 - radOut * uFlinch * tipW * 0.48 + vec3(0.0, 0.0, joltUp + abs(whip) * 0.18);
          }

          // 3. Deep agile spiral retraction into planter soil shadow
          if (uRecoil > 0.001) {
            vec3 rel = p - anchor;
            float rEase = uRecoil * uRecoil * (3.0 - 2.0 * uRecoil);
            float curlAngle = rEase * t * 3.55 + sin(uTime * 3.8 + seed) * 0.12 * rEase * agileTip;
            float ca = cos(curlAngle), sa = sin(curlAngle);
            vec3 curled = rel;
            curled.xy = rel.xy * (1.0 - 0.83 * rEase * pow(t, 0.80));
            curled.z = mix(rel.z, min(rel.z * 0.16, 0.15), rEase * pow(t, 0.72));
            vec2 twisted = vec2(
              curled.x * ca - curled.y * sa * 0.58,
              curled.x * sa * 0.58 + curled.y * ca
            );
            curled.xy = mix(curled.xy, twisted, rEase * tipW * 0.84);
            p = anchor + curled;
            p.z = max(p.z, ${(FLOOR_Z + 0.05).toFixed(2)});
          }
          return p;
        }
      `;

      // --- Vine Mesh ---
      const vineGeo = new THREE.BufferGeometry();
      vineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vPos), 3));
      vineGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vNorm), 3));
      vineGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vUV), 2));
      vineGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(vSeed), 1));
      vineGeo.setAttribute('aAnchor', new THREE.BufferAttribute(new Float32Array(vAnchor), 3));
      vineGeo.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(vDir), 3));
      vineGeo.setIndex(vIdx);

      const vineMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: uniforms.uTime,
          uLight: uniforms.uLight,
          uRecoil: uniforms.uRecoil,
          uFlinch: uniforms.uFlinch,
        },
        vertexShader: `
          attribute float aSeed;
          attribute vec3 aAnchor;
          attribute vec3 aDir;
          uniform float uTime, uLight, uRecoil, uFlinch;
          varying vec3 vN, vW;
          varying vec2 vUV;
          varying float vSeed;
          ${snareDisplaceGLSL}
          void main() {
            vec3 p = displaceSnare(position, uv.y, aSeed, aAnchor, aDir);
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            vUV = uv;
            vSeed = aSeed;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime, uLight, uRecoil;
          varying vec3 vN, vW;
          varying vec2 vUV;
          varying float vSeed;
          void main() {
            float fiber1 = sin(vUV.x * 56.0 + vUV.y * 22.0 + vSeed) * 0.5 + 0.5;
            float fiber2 = sin(vUV.x * 112.0 - vUV.y * 36.0 + vSeed * 2.3) * 0.5 + 0.5;
            float fiber = fiber1 * 0.65 + fiber2 * 0.35;
            float nodes = smoothstep(0.84, 1.0, sin(vUV.y * 42.0 + vSeed * 2.0));
            vec3 N = normalize(vN + vec3(fiber1 - 0.5, fiber2 - 0.5, fiber - 0.5) * 0.22);
            vec3 V = normalize(cameraPosition - vW);
            vec3 Lmoon = normalize(vec3(0.32, -0.42, 0.85));
            vec3 Lsun = normalize(vec3(0.0, 0.05, 1.0));

            vec3 rootCol = vec3(0.018, 0.052, 0.034);
            vec3 midCol  = vec3(0.036, 0.128, 0.066);
            vec3 tipCol  = vec3(0.072, 0.178, 0.076);
            vec3 baseCol = mix(rootCol, midCol, smoothstep(0.0, 0.58, vUV.y));
            baseCol = mix(baseCol, tipCol, smoothstep(0.62, 1.0, vUV.y));
            baseCol *= (0.68 + 0.52 * fiber);
            baseCol = mix(baseCol, vec3(0.06, 0.034, 0.07), nodes * 0.52);

            float ndl = max(dot(N, Lmoon), 0.0);
            vec3 H = normalize(Lmoon + V);
            float spec = pow(max(dot(N, H), 0.0), 40.0) * (0.45 + 0.35 * fiber);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);

            float ao = smoothstep(0.0, 0.25, vUV.y) * 0.60 + 0.40;
            vec3 shadowTint = vec3(0.016, 0.014, 0.030);
            vec3 col = mix(shadowTint, baseCol, 0.28 + 0.72 * ndl) * ao;
            col += vec3(0.24, 0.44, 0.32) * spec;
            col += vec3(0.06, 0.16, 0.13) * fres * 0.45;

            // Warm bounce from Palm House rim lanterns (only when lanterns are lit by Lumos Solem!)
            float rimDist = abs(length(vW.xy - vec2(${CX.toFixed(2)}, ${CY.toFixed(2)})) - 5.1);
            float rimNear = exp(-rimDist * 0.95) * (1.0 - smoothstep(${(SOIL_Z - 0.1).toFixed(2)}, ${(SOIL_Z + 2.2).toFixed(2)}, vW.z));
            col += vec3(0.22, 0.13, 0.05) * rimNear * 0.48 * uLight;

            // Lumos Solem photophobic scorching golden rim light
            float sunHit = max(dot(N, Lsun), 0.0) * 0.5 + fres * 1.15;
            col += vec3(0.64, 0.52, 0.20) * sunHit * uLight * (0.3 + 0.7 * vUV.y);

            col = 1.0 - exp(-col * 1.25);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const vineMesh = new THREE.Mesh(vineGeo, vineMat);
      vineMesh.frustumCulled = false;
      group.add(vineMesh);

      // --- Snare Leaves Mesh ---
      const leafGeo = new THREE.BufferGeometry();
      leafGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lPos), 3));
      leafGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(lNorm), 3));
      leafGeo.setAttribute('aLeafUV', new THREE.BufferAttribute(new Float32Array(lUV), 3));
      leafGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(lSeed), 1));
      leafGeo.setAttribute('aAnchor', new THREE.BufferAttribute(new Float32Array(lAnchor), 3));
      leafGeo.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(lDir), 3));
      leafGeo.setIndex(lIdx);

      const leafMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: uniforms.uTime,
          uLight: uniforms.uLight,
          uRecoil: uniforms.uRecoil,
          uFlinch: uniforms.uFlinch,
        },
        side: THREE.DoubleSide,
        vertexShader: `
          attribute vec3 aLeafUV;
          attribute float aSeed;
          attribute vec3 aAnchor;
          attribute vec3 aDir;
          uniform float uTime, uLight, uRecoil, uFlinch;
          varying vec3 vN, vW, vLUV;
          ${snareDisplaceGLSL}
          void main() {
            vec3 p = displaceSnare(position, aLeafUV.z, aSeed, aAnchor, aDir);
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            vLUV = aLeafUV;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uLight;
          varying vec3 vN, vW, vLUV;
          void main() {
            float dx = abs(vLUV.x - 0.5) * 2.0;
            float maxW = sin(pow(vLUV.y, 0.72) * 3.14159) * (1.0 - 0.18 * vLUV.y);
            if (dx > maxW) discard;

            vec3 N = normalize(gl_FrontFacing ? vN : -vN);
            vec3 V = normalize(cameraPosition - vW);
            vec3 Lmoon = normalize(vec3(0.32, -0.42, 0.85));
            float midrib = exp(-dx * 14.0);
            float sideVeins = exp(-abs(fract((vLUV.y * 5.0 - dx * 1.8)) - 0.5) * 16.0) * 0.45;
            vec3 darkLeaf = vec3(0.025, 0.095, 0.052);
            vec3 veinCol  = vec3(0.10, 0.24, 0.11);
            vec3 base = mix(darkLeaf, veinCol, clamp(midrib * 0.65 + sideVeins * 0.45 + vLUV.y * 0.18, 0.0, 1.0));
            float ndl = max(dot(N, Lmoon), 0.0);
            float spec = pow(max(dot(N, normalize(Lmoon + V)), 0.0), 34.0) * 0.45;
            vec3 col = base * (0.30 + 0.70 * ndl) + vec3(0.22, 0.42, 0.28) * spec;
            col += vec3(0.32, 0.44, 0.14) * uLight * (0.25 + 0.75 * (1.0 - dx));
            col = 1.0 - exp(-col * 1.25);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const leafMesh = new THREE.Mesh(leafGeo, leafMat);
      leafMesh.frustumCulled = false;
      group.add(leafMesh);

      // --- Awakened Luminous Night-Blooms (14 3D Cupped Lotus Blooms, Z-UP) ---
      const bPos = [], bNorm = [], bMeta = [], bCenter = [], bIdx = [];
      function addFlower(fx, fy, fz, scale, seed) {
        const tiers = [
          { count: 6, len: 0.70 * scale, wid: 0.18 * scale, tier: 0.0, angOff: seed },
          { count: 6, len: 0.52 * scale, wid: 0.135 * scale, tier: 1.0, angOff: seed + Math.PI / 6 },
        ];
        for (let ti = 0; ti < tiers.length; ti++) {
          const tr = tiers[ti];
          for (let k = 0; k < tr.count; k++) {
            const ang = tr.angOff + (k / tr.count) * Math.PI * 2;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const baseIdx = bPos.length / 3;
            const rows = 5;
            for (let r = 0; r <= rows; r++) {
              const v = r / rows;
              const wProfile = Math.sin(Math.pow(v, 0.78) * Math.PI) * tr.wid;
              for (let c = -1; c <= 1; c++) {
                const u = c * 0.5 + 0.5;
                const radOut = (0.03 + Math.sin(v * Math.PI * 0.68) * 0.14 * scale) * (1.0 - tr.tier * 0.32);
                const h = v * tr.len;
                const side = c * wProfile;
                const cup = (1.0 - c * c) * 0.055 * scale;
                const lx = ca * (radOut + cup) - sa * side;
                const ly = sa * (radOut + cup) + ca * side;
                bPos.push(fx + lx, fy + ly, fz + h);
                bNorm.push(ca, sa, 0.4);
                bMeta.push(u, v, tr.tier, seed + k * 0.37);
                bCenter.push(fx, fy, fz);
              }
            }
            for (let r = 0; r < rows; r++) {
              for (let c = 0; c < 2; c++) {
                const a = baseIdx + r * 3 + c;
                const b = baseIdx + (r + 1) * 3 + c;
                const d = baseIdx + (r + 1) * 3 + (c + 1);
                const e = baseIdx + r * 3 + (c + 1);
                bIdx.push(a, b, e, b, d, e);
              }
            }
          }
        }
      }

      const flowerPositions = [];
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.22;
        const r = (i % 2 === 0 ? 3.45 : 4.55) + (rand() - 0.5) * 0.30;
        const fx = CX + Math.cos(a) * r;
        const fy = CY + Math.sin(a) * r;
        const fz = SOIL_Z + 0.32 + rand() * 0.16;
        flowerPositions.push(new THREE.Vector3(fx, fy, fz));
        addFlower(fx, fy, fz, 1.05 + rand() * 0.35, rand() * 10.0);
      }

      const bloomGeo = new THREE.BufferGeometry();
      bloomGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bPos), 3));
      bloomGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bNorm), 3));
      bloomGeo.setAttribute('aMeta', new THREE.BufferAttribute(new Float32Array(bMeta), 4));
      bloomGeo.setAttribute('aCenter', new THREE.BufferAttribute(new Float32Array(bCenter), 3));
      bloomGeo.setIndex(bIdx);

      const bloomMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.uTime, uBloom: uniforms.uBloom },
        side: THREE.DoubleSide,
        transparent: true,
        vertexShader: `
          attribute vec4 aMeta;
          attribute vec3 aCenter;
          uniform float uTime, uBloom;
          varying vec4 vMeta;
          varying float vOpen;
          void main() {
            vec3 rel = position - aCenter;
            float v = aMeta.y;
            float tier = aMeta.z;
            float seed = aMeta.w;
            float open = clamp((uBloom - fract(seed) * 0.25) / 0.75, 0.0, 1.0);
            open = open * open * (3.0 - 2.0 * open);
            vOpen = open;
            vMeta = aMeta;

            vec2 horiz = rel.xy;
            float hl = max(length(horiz), 0.001);
            vec2 outDir = horiz / hl;
            float spreadAngle = open * mix(0.82, 0.42, tier) * pow(v, 1.15);
            float breath = sin(uTime * 1.9 + seed) * 0.04 * open * v;
            float ang = spreadAngle + breath;
            float ca = cos(ang), sa = sin(ang);
            float newH = rel.z * ca + 0.08 * open * v;
            float newR = hl + rel.z * sa * 0.85;
            float lift = open * 0.68;
            vec3 p = aCenter + vec3(outDir.x * newR, outDir.y * newR, max(0.0, newH) + lift);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec4 vMeta;
          varying float vOpen;
          void main() {
            float u = vMeta.x;
            float v = vMeta.y;
            float tier = vMeta.z;
            float dx = abs(u - 0.5) * 2.0;
            float edgeSoft = 1.0 - smoothstep(0.72, 1.0, dx);
            float vein = exp(-dx * 12.0) + 0.42 * exp(-abs(dx - 0.45) * 14.0);
            vec3 closedCol = vec3(0.03, 0.10, 0.09);
            vec3 outerPetal = mix(vec3(0.08, 0.48, 0.38), vec3(0.88, 0.76, 0.40), pow(v, 1.15));
            vec3 innerPetal = mix(vec3(0.86, 0.62, 0.20), vec3(0.96, 0.90, 0.68), v);
            vec3 openCol = mix(outerPetal, innerPetal, tier * 0.78);
            openCol += vec3(0.92, 0.84, 0.48) * vein * 0.45 * vOpen;
            vec3 col = mix(closedCol, openCol, vOpen);
            float pulse = 0.92 + 0.08 * sin(uTime * 2.4 + vMeta.w);
            col *= pulse * (0.72 + 0.28 * edgeSoft);
            // Soft bloom-safe rolloff
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, mix(0.85, 0.95, vOpen) * (0.35 + 0.65 * edgeSoft));
          }
        `,
      });
      const bloomMesh = new THREE.Mesh(bloomGeo, bloomMat);
      bloomMesh.frustumCulled = false;
      group.add(bloomMesh);

      // --- Glowing Golden Stamen Cores ---
      const corePos = new Float32Array(flowerPositions.length * 3);
      for (let i = 0; i < flowerPositions.length; i++) {
        corePos[i * 3] = flowerPositions[i].x;
        corePos[i * 3 + 1] = flowerPositions[i].y;
        corePos[i * 3 + 2] = flowerPositions[i].z + 0.42;
      }
      const coreGeo = new THREE.BufferGeometry();
      coreGeo.setAttribute('position', new THREE.BufferAttribute(corePos, 3));
      const coreMat = new THREE.ShaderMaterial({
        uniforms: { uBloom: uniforms.uBloom, uTime: uniforms.uTime },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float uBloom;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((230.0 / max(-mv.z, 1.0)) * (0.12 + 0.88 * uBloom), 2.0, 56.0);
          }
        `,
        fragmentShader: `
          uniform float uBloom, uTime;
          void main(){
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float g = pow(1.0 - d, 2.2);
            vec3 col = mix(vec3(0.38, 0.86, 0.56), vec3(0.92, 0.78, 0.42), 1.0 - d) * g * uBloom * 0.72;
            gl_FragColor = vec4(1.0 - exp(-col), g * uBloom);
          }
        `,
      });
      const corePts = new THREE.Points(coreGeo, coreMat);
      corePts.frustumCulled = false;
      group.add(corePts);

      // --- Lumos Solem Volumetric Sunlight Shafts (Z-UP, pouring from glass dome) ---
      const shaftMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.uTime, uLight: uniforms.uLight },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUV; varying vec3 vN, vV;
          void main(){
            vUV = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime, uLight;
          varying vec2 vUV; varying vec3 vN, vV;
          void main(){
            if (uLight < 0.005) discard;
            float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.15);
            float vFade = smoothstep(0.0, 0.20, vUV.y) * (1.0 - smoothstep(0.35, 1.0, vUV.y));
            float rays = 0.58 + 0.42 * sin(vUV.x * 31.4159 + uTime * 0.35) * cos(vUV.x * 18.85 - uTime * 0.22);
            float a = edge * vFade * rays * uLight * 0.62;
            vec3 col = mix(vec3(0.98, 0.78, 0.30), vec3(1.0, 0.96, 0.78), vUV.y) * a;
            gl_FragColor = vec4(1.0 - exp(-col * 1.45), a);
          }
        `,
      });
      const shaftSpecs = [
        { topR: 2.1, botR: 5.5, h: 19.5, dx: 0.0, dy: 0.0, tiltX: 0.0 },
        { topR: 1.0, botR: 3.3, h: 18.5, dx: -1.0, dy: 0.6, tiltX: 0.06 },
        { topR: 0.9, botR: 3.1, h: 18.5, dx: 1.1, dy: -0.5, tiltX: -0.05 },
      ];
      for (let i = 0; i < shaftSpecs.length; i++) {
        const s = shaftSpecs[i];
        const geo = buildOpenConeGeo(THREE, s.topR, s.botR, s.h, 28);
        const m = new THREE.Mesh(geo, shaftMat);
        m.position.set(CX + s.dx, CY + s.dy, SOIL_Z - 0.1);
        m.rotation.y = s.tiltX;
        m.frustumCulled = false;
        group.add(m);
      }

      // --- Rising Magical Pollen & Damp Spores (Z-UP Points) ---
      const PCOUNT = 260;
      const pBase = new Float32Array(PCOUNT * 3);
      const pSeed = new Float32Array(PCOUNT * 3);
      for (let i = 0; i < PCOUNT; i++) {
        const a = rand() * Math.PI * 2;
        const r = 0.8 + Math.pow(rand(), 0.7) * 5.8;
        pBase[i * 3] = Math.cos(a) * r;
        pBase[i * 3 + 1] = Math.sin(a) * r;
        pBase[i * 3 + 2] = rand() * 14.0;
        pSeed[i * 3] = rand() * Math.PI * 2;
        pSeed[i * 3 + 1] = 0.45 + rand() * 0.85;
        pSeed[i * 3 + 2] = 0.55 + rand() * 0.95;
      }
      const pollenGeo = new THREE.BufferGeometry();
      pollenGeo.setAttribute('position', new THREE.BufferAttribute(pBase, 3));
      pollenGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 3));
      const pollenMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.uTime, uLight: uniforms.uLight },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aSeed;
          uniform float uTime, uLight;
          varying float vAlpha, vGold;
          void main() {
            float ph = aSeed.x;
            float sp = aSeed.y;
            float riseSpeed = mix(0.20, 1.15, uLight) * sp;
            float maxH = mix(4.6, 15.5, uLight);
            float zOff = mod(position.z + uTime * riseSpeed, maxH);
            float swirl = uTime * mix(0.14, 0.45, uLight) * sp + ph;
            float rad = length(position.xy) * mix(1.0, 0.82 + 0.25 * sin(zOff * 0.35 + ph), uLight);
            float ang = atan(position.y, position.x) + swirl * 0.35;
            vec3 p = vec3(
              ${CX.toFixed(2)} + cos(ang) * rad,
              ${CY.toFixed(2)} + sin(ang) * rad,
              ${(SOIL_Z + 0.15).toFixed(2)} + zOff
            );
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float fadeZ = smoothstep(0.0, 1.4, zOff) * (1.0 - smoothstep(maxH - 2.4, maxH, zOff));
            vAlpha = fadeZ * mix(0.42, 0.98, uLight) * (0.68 + 0.32 * sin(uTime * 2.5 + ph));
            vGold = fract(ph * 3.17);
            gl_PointSize = clamp((mix(64.0, 175.0, uLight) * aSeed.z) / max(-mv.z, 1.0), 3.0, 28.0);
          }
        `,
        fragmentShader: `
          uniform float uLight;
          varying float vAlpha, vGold;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float g = pow(1.0 - d, 1.75);
            vec3 sporeCol = vec3(0.28, 0.86, 0.54);
            vec3 pollenCol = mix(vec3(0.45, 0.96, 0.68), vec3(1.0, 0.88, 0.42), smoothstep(0.2, 0.75, vGold));
            vec3 col = mix(sporeCol, pollenCol, uLight) * g * vAlpha * 1.65;
            gl_FragColor = vec4(1.0 - exp(-col), g * vAlpha);
          }
        `,
      });
      const pollenPts = new THREE.Points(pollenGeo, pollenMat);
      pollenPts.frustumCulled = false;
      group.add(pollenPts);
    }

    function isNear(camPos) {
      if (!camPos) return false;
      const dx = camPos.x - CX;
      const dy = camPos.y - CY;
      return (dx * dx + dy * dy) < (16.5 * 16.5) && camPos.z > 49.0 && camPos.z < 76.0;
    }

    function triggerLumos(clock, isOn) {
      if (!built) buildGeometry();
      isSunlight = Boolean(isOn);
      if (isSunlight) {
        flinchVal = 1.0;
      }
      return isSunlight;
    }

    function update(clock, camPos, reflecting, enabled) {
      const dx = camPos ? (camPos.x - CX) : 999;
      const dy = camPos ? (camPos.y - CY) : 999;
      const d2 = dx * dx + dy * dy;
      const near = isNear(camPos);

      if (enabled && !reflecting && d2 < 32 * 32) {
        if (!built) buildGeometry();
      }
      group.visible = Boolean(enabled && built && !reflecting && d2 < 36 * 36);
      if (!group.visible) {
        lastClock = clock;
        return near;
      }

      const dt = lastClock > 0 ? Math.min(0.05, Math.max(0.001, clock - lastClock)) : 0.016;
      lastClock = clock;
      uniforms.uTime.value = clock;

      const target = isSunlight ? 1.0 : 0.0;
      lightVal += (target - lightVal) * (1.0 - Math.exp(-dt * (isSunlight ? 3.0 : 1.5)));
      recoilVal += (target - recoilVal) * (1.0 - Math.exp(-dt * (isSunlight ? 2.25 : 0.95)));
      const bloomTarget = isSunlight ? Math.max(0, (recoilVal - 0.16) / 0.84) : 0.0;
      bloomVal += (bloomTarget - bloomVal) * (1.0 - Math.exp(-dt * (isSunlight ? 1.45 : 1.65)));
      flinchVal *= Math.exp(-dt * 1.85);

      uniforms.uLight.value = lightVal;
      uniforms.uRecoil.value = recoilVal;
      uniforms.uBloom.value = bloomVal;
      uniforms.uFlinch.value = flinchVal;

      return near;
    }

    return { isNear, triggerLumos, update };
  }

  window.HogwartsEggModules = window.HogwartsEggModules || {};
  window.HogwartsEggModules.createPalmHouseEasterEgg = createPalmHouseEasterEgg;
})();
