(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  // =========================================================================
  // 14. 林边小屋 · 挪威脊背龙「诺伯」破壳与盘旋 (Forest Hut — Norbert the Ridgeback)
  //     Surveyed world.gz coordinates (Z-UP):
  //       Camera spawn: (-180.55, -290.55, 55.92), yaw = 357 deg (facing +Y North)
  //       Flat snow yard: Z = 52.51m
  //       Left yard open clearing (Candidate A, 9/9 flat 52.51m, >1.3m clear of
  //         left fence, >2.5m clear of porch stairs): (-186.8, -279.4, 52.51)
  //       Soaring flight loop above Hagrid's Hut roof & chimney:
  //         center (-181.2, -275.5, Z = 61.1 ± 0.8m), Rx = 6.4m, Ry = 4.6m
  //     Controls:
  //       - I (Incendio · 火焰熊熊): Wand traces official flame triangle + shoots
  //         blazing flame jet into the brazier -> coals roar -> obsidian dragon egg
  //         cracks open -> 46-joint GPU-animated Norbert hatches, takes wing in
  //         sweeping banking flight, and periodically breathes roaring dragon fire!
  //         Pressing I again triggers an immediate mid-flight dragon fire breath.
  //       - U (Aguamenti · 清水如泉): Billowing white steam cools the brazier;
  //         Norbert folds his wings and glides gracefully back into the warm nest.
  // =========================================================================
  window.HogwartsEggModules.createForestHutDragonEasterEgg = function createForestHutDragonEasterEgg(THREE, scene) {
    const BX = -186.8;
    const BY = -279.4;
    const BZ = 52.51;
    const ORBIT_X = -181.2;
    const ORBIT_Y = -275.5;
    const ORBIT_Z = 61.1;

    const BUILD_R = 68.0;
    const NEAR_R = 32.0;

    let built = false;
    let dragonLoading = false;
    let dragonReady = false;
    let rootGroup = null;
    let eggRoot = null;
    let eggUpper = null;
    let dragonRoot = null;

    let breathPos = null;
    let breathLife = null;
    let breathVel = [];
    let breathPosAttr = null;
    let breathLifeAttr = null;
    let breathCursor = 0;
    const BREATH_COUNT = 150;

    let hatched = false;
    let pendingHatch = false;
    let pendingDelay = 0;
    let stageTime = 0;
    let steamTimer = 0;
    let breathTimer = 0;
    let nextAutoBreath = 4.0;
    let lastClock = -1;
    let audioCtx = null;

    const sharedUniforms = {
      uTime: { value: 0 },
      uFire: { value: 0 },
      uCrackGlow: { value: 0 },
      uBreath: { value: 0 },
      uSteam: { value: 0 },
      uFlapPhase: { value: 0 },
      uFlapAmp: { value: 1.0 },
      uFlyTuck: { value: 0.0 },
      uBrazierPos: { value: new THREE.Vector3(BX, BY, BZ + 0.95) }
    };

    function lerp(a, b, t) { return a + (b - a) * t; }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

    function mulberry32(seed) {
      let a = seed >>> 0;
      return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const rand = mulberry32(19920415);

    function playAudio(type) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        if (type === 'incendio' || type === 'breath') {
          const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.9, audioCtx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.35));
          const src = audioCtx.createBufferSource(); src.buffer = buf;
          const flt = audioCtx.createBiquadFilter(); flt.type = 'bandpass';
          flt.frequency.setValueAtTime(type === 'breath' ? 420 : 280, now);
          flt.frequency.exponentialRampToValueAtTime(120, now + 0.8);
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.14, now + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
          src.connect(flt).connect(g).connect(audioCtx.destination);
          src.start(now);
        } else if (type === 'water') {
          const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 1.0, audioCtx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.42));
          const src = audioCtx.createBufferSource(); src.buffer = buf;
          const flt = audioCtx.createBiquadFilter(); flt.type = 'highpass'; flt.frequency.value = 1400;
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.08, now + 0.1);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
          src.connect(flt).connect(g).connect(audioCtx.destination);
          src.start(now);
        }
      } catch (_) {}
    }

    function createAcc() { return { pos: [], nor: [], uv: [], idx: [] }; }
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
      const rows = profile.length, stride = segs + 1;
      for (let i = 0; i < rows; i++) {
        const r = profile[i][0], y = profile[i][1];
        const p0 = profile[Math.max(0, i - 1)], p1 = profile[Math.min(rows - 1, i + 1)];
        let nr = p1[1] - p0[1], ny = -(p1[0] - p0[0]);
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

    function buildEggHalf(isUpper) {
      const segU = 32, segV = 16;
      const pos = [], nor = [], uv = [], idx = [];
      const H = 0.78, RMAX = 0.295;
      for (let iv = 0; iv <= segV; iv++) {
        const f = iv / segV;
        for (let iu = 0; iu <= segU; iu++) {
          const u = iu / segU;
          const ang = u * Math.PI * 2;
          const crackT = 0.50 + 0.065 * Math.sin(ang * 5.0) + 0.032 * Math.cos(ang * 9.0 + 0.8);
          const t = isUpper ? lerp(crackT, 1.0, f) : lerp(0.0, crackT, f);
          const r = RMAX * Math.sin(t * Math.PI) * (1.08 - 0.24 * t);
          const y = H * 0.5 * (1.0 - Math.cos(t * Math.PI));
          const scaleBump = 0.005 * Math.sin(ang * 14.0 + t * 28.0) * Math.sin(t * Math.PI);
          const rr = Math.max(0.001, r + scaleBump);
          pos.push(Math.cos(ang) * rr, y, Math.sin(ang) * rr);
          nor.push(Math.cos(ang), (t - 0.45) * 0.8, Math.sin(ang));
          uv.push(u, t);
        }
      }
      const stride = segU + 1;
      for (let iv = 0; iv < segV; iv++) {
        for (let iu = 0; iu < segU; iu++) {
          const a = iv * stride + iu;
          idx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    // Shared GPU vertex deformation for Norbert's sweeping wingbeat, tail wave, neck fire-breath & leg tuck
    const DRAGON_DEFORM_GLSL = `
      uniform float uTime;
      uniform float uBreath;
      uniform float uFlapPhase;
      uniform float uFlapAmp;
      uniform float uFlyTuck;
      uniform float uPartId;

      vec3 deformDragonPos(vec3 p) {
        if (uPartId > 0.5 && uPartId < 2.5) {
          float side = uPartId < 1.5 ? 1.0 : -1.0;
          float pivotX = side * 0.42;
          float pivotY = 3.55;
          float dx = p.x - pivotX;
          float dy = p.y - pivotY;
          float spanU = clamp(abs(dx) / 6.9, 0.0, 1.0);
          float flapWave = sin(uFlapPhase - spanU * 0.95);
          float angle = (0.12 + flapWave * 0.72 * uFlapAmp) * pow(spanU, 0.65) * side;
          float ca = cos(angle), sa = sin(angle);
          p.x = pivotX + dx * ca - dy * sa;
          p.y = pivotY + dx * sa + dy * ca;
          p.z += cos(uFlapPhase - spanU * 0.8) * 0.35 * spanU * uFlapAmp;
        } else if (uPartId > 2.5 && uPartId < 3.5) {
          float tailU = clamp((-0.43 - p.z) / 5.25, 0.0, 1.0);
          p.x += sin(uTime * 4.2 - tailU * 2.6) * 0.65 * tailU * tailU;
          p.y += cos(uTime * 3.4 - tailU * 2.2) * 0.32 * tailU * tailU;
        } else if (uPartId > 3.5 && uPartId < 4.5) {
          float neckU = clamp((p.y - 3.51) / 2.08, 0.0, 1.0);
          float pitch = (-0.18 * sin(uBreath * 3.14159) + 0.06 * sin(uTime * 2.6)) * neckU;
          float dy = p.y - 3.51, dz = p.z - 0.10;
          float cp = cos(pitch), sp = sin(pitch);
          p.y = 3.51 + dy * cp - dz * sp;
          p.z = 0.10 + dy * sp + dz * cp;
          p.x += sin(uTime * 1.4) * 0.08 * neckU;
        } else if (uPartId > 4.5) {
          float legU = clamp((2.30 - p.y) / 2.30, 0.0, 1.0);
          float tuck = (0.58 * uFlyTuck + 0.08 * sin(uFlapPhase)) * legU;
          float dy = p.y - 2.30, dz = p.z;
          float ct = cos(tuck), st = sin(tuck);
          p.y = 2.30 + dy * ct - dz * st;
          p.z = dy * st + dz * ct;
        }
        return p;
      }
    `;

    function makeDragonScaleMat(partId) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime, uFire: sharedUniforms.uFire, uBreath: sharedUniforms.uBreath,
          uFlapPhase: sharedUniforms.uFlapPhase, uFlapAmp: sharedUniforms.uFlapAmp, uFlyTuck: sharedUniforms.uFlyTuck,
          uBrazierPos: sharedUniforms.uBrazierPos,
          uPartId: { value: partId }
        },
        vertexShader: DRAGON_DEFORM_GLSL + `
          varying vec3 vWPos; varying vec3 vWNor;
          void main() {
            vec3 dp = deformDragonPos(position);
            vec4 wp = modelMatrix * vec4(dp, 1.0);
            vWPos = wp.xyz; vWNor = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime; uniform float uFire; uniform float uBreath; uniform vec3 uBrazierPos;
          varying vec3 vWPos; varying vec3 vWNor;
          float hash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          float noise3(vec3 p){
            vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
            return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
          }
          void main() {
            vec3 N = normalize(vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            float sc = noise3(vWPos * 10.0) * 0.6 + noise3(vWPos * 24.0) * 0.4;
            vec3 albedo = mix(vec3(0.09, 0.095, 0.11), vec3(0.26, 0.19, 0.12), sc);
            vec3 Lfire = normalize(uBrazierPos - vWPos);
            vec3 Lmoon = normalize(vec3(-0.35, -0.45, 0.82));
            float dFire = max(dot(N, Lfire), 0.0) * (0.55 + 1.05 * uFire + 0.85 * uBreath);
            float dMoon = max(dot(N, Lmoon), 0.0);
            vec3 H1 = normalize(Lfire + V);
            vec3 H2 = normalize(Lmoon + V);
            float spec = pow(max(dot(N, H2), 0.0), 42.0) * 0.85 + pow(max(dot(N, H1), 0.0), 30.0) * 0.65;
            float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
            vec3 col = albedo * (0.38 + dMoon * vec3(0.76, 0.88, 1.12) * 0.88 + dFire * vec3(1.0, 0.52, 0.18) * 1.0);
            col += vec3(0.86, 0.70, 0.46) * spec * (0.55 + 0.45 * sc);
            col += mix(vec3(0.56, 0.76, 1.0), vec3(1.0, 0.54, 0.18), 0.62) * fres * (0.48 + 0.35 * uBreath);
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function makeDragonWingMat(partId) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime, uFire: sharedUniforms.uFire, uBreath: sharedUniforms.uBreath,
          uFlapPhase: sharedUniforms.uFlapPhase, uFlapAmp: sharedUniforms.uFlapAmp, uFlyTuck: sharedUniforms.uFlyTuck,
          uBrazierPos: sharedUniforms.uBrazierPos,
          uPartId: { value: partId }
        },
        side: THREE.DoubleSide,
        vertexShader: DRAGON_DEFORM_GLSL + `
          varying vec3 vWPos; varying vec3 vWNor;
          void main() {
            vec3 dp = deformDragonPos(position);
            vec4 wp = modelMatrix * vec4(dp, 1.0);
            vWPos = wp.xyz; vWNor = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uFire; uniform float uBreath; uniform vec3 uBrazierPos;
          varying vec3 vWPos; varying vec3 vWNor;
          void main() {
            vec3 N = normalize(gl_FrontFacing ? vWNor : -vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            vec3 Lfire = normalize(uBrazierPos - vWPos);
            vec3 Lmoon = normalize(vec3(-0.35, -0.45, 0.82));
            float dMoon = max(dot(N, Lmoon), 0.0);
            float sss = pow(max(0.0, dot(V, -Lfire)), 1.6) * 0.65 + (0.35 + 0.65 * abs(dot(N, Lfire))) * 0.55;
            float fres = pow(1.0 - abs(dot(N, V)), 2.5);
            vec3 base = vec3(0.20, 0.10, 0.065);
            vec3 col = base * (0.42 + dMoon * 0.68)
                     + vec3(0.95, 0.36, 0.09) * sss * (0.45 + 0.72 * uFire + 0.55 * uBreath)
                     + vec3(0.98, 0.64, 0.28) * fres * 0.35;
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });
    }

    function loadDragonAsync() {
      if (dragonLoading || dragonReady) return;
      dragonLoading = true;
      fetch('assets/norbert_dragon.gz')
        .then(r => {
          if (!r.ok) throw new Error('norbert_dragon.gz ' + r.status);
          return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        })
        .then(ab => {
          const dv = new DataView(ab);
          const hLen = dv.getUint32(0, true);
          const header = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hLen)));
          const binOff = 4 + hLen;

          const scaleMats = [0, 1, 2, 3, 4, 5].map(makeDragonScaleMat);
          const wingMats  = [0, 1, 2, 3, 4, 5].map(makeDragonWingMat);
          const eyeMat = new THREE.ShaderMaterial({
            uniforms: {
              uTime: sharedUniforms.uTime, uBreath: sharedUniforms.uBreath,
              uFlapPhase: sharedUniforms.uFlapPhase, uFlapAmp: sharedUniforms.uFlapAmp, uFlyTuck: sharedUniforms.uFlyTuck,
              uPartId: { value: 4.0 }
            },
            vertexShader: DRAGON_DEFORM_GLSL + `
              void main(){
                vec3 dp = deformDragonPos(position);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(dp, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uTime; uniform float uBreath;
              void main() {
                float pulse = 0.88 + 0.12 * sin(uTime * 5.0);
                vec3 col = mix(vec3(1.0, 0.62, 0.12), vec3(1.0, 0.92, 0.45), uBreath * 0.7) * (1.25 + 0.5 * uBreath) * pulse;
                gl_FragColor = vec4(1.0 - exp(-col), 1.0);
              }
            `
          });

          function partIdFromName(name) {
            if (!name) return 0;
            if (name.startsWith('LeftWing')) return 1;
            if (name.startsWith('RightWing')) return 2;
            if (name.startsWith('Tail')) return 3;
            if (name.startsWith('Neck') || name.startsWith('Head')) return 4;
            if (name.startsWith('LeftLeg') || name.startsWith('RightLeg')) return 5;
            return 0;
          }

          const meshGeos = header.meshes.map(prims => prims.map(pr => {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ab, binOff + pr.po, pr.vc * 3), 3));
            geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(ab, binOff + pr.no, pr.vc * 3), 3));
            geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ab, binOff + pr.io, pr.ic), 1));
            return { geo, matIdx: pr.mat };
          }));

          const objs = header.nodes.map(nd => {
            const obj = new THREE.Object3D();
            if (nd.t) obj.position.set(nd.t[0], nd.t[1], nd.t[2]);
            if (nd.r) obj.quaternion.set(nd.r[0], nd.r[1], nd.r[2], nd.r[3]);
            if (nd.s) obj.scale.set(nd.s[0], nd.s[1], nd.s[2]);
            if (nd.m !== undefined) {
              const pid = partIdFromName(nd.name);
              for (const p of meshGeos[nd.m]) {
                const mat = p.matIdx === 2 ? eyeMat : (p.matIdx === 1 ? wingMats[pid] : scaleMats[pid]);
                const mesh = new THREE.Mesh(p.geo, mat);
                mesh.frustumCulled = false;
                obj.add(mesh);
              }
            }
            return obj;
          });
          header.nodes.forEach((nd, i) => {
            if (nd.c) nd.c.forEach(ci => objs[i].add(objs[ci]));
          });

          // Map local Y-up dragon -> Z-up (local +Y -> +Z up, local +Z snout -> -Y)
          const visual = new THREE.Object3D();
          visual.rotation.x = Math.PI * 0.5;
          visual.scale.setScalar(0.30); // ~4.3m wingspan — unmistakably majestic in the Forest Hut sky!
          header.roots.forEach(ri => visual.add(objs[ri]));
          dragonRoot.add(visual);
          dragonReady = true;
        })
        .catch(() => { dragonLoading = false; });
    }

    function ensureBuilt() {
      if (built) return;
      built = true;

      rootGroup = new THREE.Object3D();
      rootGroup.name = 'EasterEgg_ForestHut_Norbert';

      // Brazier & Egg wrapper (local Y-up mapped to Z-UP via rotation.x = +PI/2)
      const brazierGroup = new THREE.Object3D();
      brazierGroup.position.set(BX, BY, BZ);
      brazierGroup.rotation.x = Math.PI * 0.5;
      brazierGroup.scale.setScalar(1.08);

      const ironMat = new THREE.ShaderMaterial({
        uniforms: { uFire: sharedUniforms.uFire, uTime: sharedUniforms.uTime, uBrazierPos: sharedUniforms.uBrazierPos },
        vertexShader: `
          varying vec3 vWPos; varying vec3 vWNor;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz; vWNor = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uFire; uniform float uTime; uniform vec3 uBrazierPos;
          varying vec3 vWPos; varying vec3 vWNor;
          void main() {
            vec3 N = normalize(vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            vec3 Lfire = normalize(uBrazierPos + vec3(0.0, 0.0, 0.4) - vWPos);
            vec3 Lmoon = normalize(vec3(-0.35, -0.45, 0.82));
            float flick = 0.9 + 0.1 * sin(uTime * 12.0 + vWPos.x * 8.0);
            float dFire = max(dot(N, Lfire), 0.0) * (0.35 + 1.15 * uFire) * flick;
            float dMoon = max(dot(N, Lmoon), 0.0);
            vec3 H = normalize(Lmoon + V);
            float spec = pow(max(dot(N, H), 0.0), 28.0);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            vec3 col = vec3(0.11, 0.105, 0.115) * (0.32 + dMoon * vec3(0.7, 0.82, 1.0) * 0.68)
                     + vec3(1.0, 0.45, 0.12) * dFire * 0.55
                     + vec3(0.55, 0.58, 0.66) * spec * 0.35
                     + vec3(0.95, 0.52, 0.22) * fres * (0.18 + 0.42 * uFire);
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `
      });

      const ironAcc = createAcc();
      addLathe(ironAcc, [
        [0.001, 0.34], [0.22, 0.34], [0.30, 0.38], [0.54, 0.46],
        [0.70, 0.62], [0.76, 0.78], [0.80, 0.83], [0.74, 0.85],
        [0.68, 0.78], [0.58, 0.62], [0.36, 0.52], [0.001, 0.50]
      ], 28);
      addLathe(ironAcc, [
        [0.001, 0.0], [0.56, 0.0], [0.58, 0.05], [0.50, 0.08],
        [0.24, 0.14], [0.18, 0.26], [0.22, 0.36], [0.001, 0.36]
      ], 22);
      brazierGroup.add(new THREE.Mesh(finalizeGeo(ironAcc), ironMat));

      for (let l = 0; l < 3; l++) {
        const a = (l / 3) * Math.PI * 2 + 0.4;
        const ca = Math.cos(a), sa = Math.sin(a);
        const legAcc = createAcc();
        addLathe(legAcc, [[0.001,0],[0.048,0.02],[0.036,0.36],[0.044,0.72],[0.001,0.74]], 10);
        const leg = new THREE.Mesh(finalizeGeo(legAcc), ironMat);
        leg.position.set(ca * 0.52, 0, sa * 0.52);
        leg.rotation.z = ca * 0.18;
        leg.rotation.x = -sa * 0.18;
        brazierGroup.add(leg);
      }

      // Glowing charcoal coal bed
      const coalAcc = createAcc();
      addLathe(coalAcc, [
        [0.001, 0.52], [0.64, 0.58], [0.62, 0.72], [0.46, 0.80], [0.24, 0.84], [0.001, 0.85]
      ], 24);
      const coalMat = new THREE.ShaderMaterial({
        uniforms: { uFire: sharedUniforms.uFire, uTime: sharedUniforms.uTime },
        vertexShader: `
          varying vec3 vLPos;
          void main() { vLPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float uFire; uniform float uTime;
          varying vec3 vLPos;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
          }
          void main() {
            float n = noise(vLPos.xz * 9.5) * 0.65 + noise(vLPos.xz * 22.0) * 0.35;
            float pulse = 0.84 + 0.16 * sin(uTime * 4.5 + n * 8.0);
            float crack = smoothstep(0.46 - 0.12 * uFire, 0.80 - 0.14 * uFire, n);
            vec3 darkCoal = vec3(0.055, 0.045, 0.048);
            vec3 ember = mix(vec3(0.92, 0.18, 0.02), vec3(1.0, 0.58, 0.12), crack * (0.30 + 0.65 * uFire));
            vec3 col = mix(darkCoal, ember * (0.55 + 1.05 * uFire) * pulse, crack);
            gl_FragColor = vec4(1.0 - exp(-col * 1.15), 1.0);
          }
        `
      });
      brazierGroup.add(new THREE.Mesh(finalizeGeo(coalAcc), coalMat));

      // Smooth rounded ovoid Obsidian-Scale Dragon Egg (jagged-split lower + upper)
      eggRoot = new THREE.Object3D();
      eggRoot.position.set(0, 0.78, 0);
      const eggMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime, uFire: sharedUniforms.uFire, uCrackGlow: sharedUniforms.uCrackGlow, uBrazierPos: sharedUniforms.uBrazierPos },
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec3 vWPos; varying vec3 vWNor; varying vec2 vUv;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWPos = wp.xyz; vWNor = normalize(mat3(modelMatrix) * normal); vUv = uv;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime; uniform float uFire; uniform float uCrackGlow; uniform vec3 uBrazierPos;
          varying vec3 vWPos; varying vec3 vWNor; varying vec2 vUv;
          void main() {
            vec3 N = normalize(gl_FrontFacing ? vWNor : -vWNor);
            vec3 V = normalize(cameraPosition - vWPos);
            vec2 sc = vec2(vUv.x * 16.0, vUv.y * 12.0);
            sc.x += floor(sc.y) * 0.5;
            vec2 f = fract(sc) - 0.5;
            float ridge = 1.0 - smoothstep(0.18, 0.48, length(f * vec2(1.0, 1.35)));
            float ang = vUv.x * 6.283185;
            float crackT = 0.50 + 0.065 * sin(ang * 5.0) + 0.032 * cos(ang * 9.0 + 0.8);
            float dCrack = abs(vUv.y - crackT);
            float magma = (1.0 - smoothstep(0.0, 0.065 + 0.04 * uCrackGlow, dCrack)) * (0.14 + 1.35 * uCrackGlow);
            float vCrack = (1.0 - smoothstep(0.0, 0.035, abs(fract(vUv.x * 3.0 + sin(vUv.y * 8.0) * 0.15) - 0.5)))
                         * smoothstep(0.22, 0.48, vUv.y) * (1.0 - smoothstep(0.55, 0.82, vUv.y)) * uCrackGlow * 0.85;
            vec3 L1 = normalize(uBrazierPos - vec3(0.0, 0.0, 0.5) - vWPos);
            vec3 L2 = normalize(vec3(-0.35, -0.45, 0.82));
            float d1 = max(dot(N, L1), 0.0);
            float d2 = max(dot(N, L2), 0.0);
            vec3 H2 = normalize(L2 + V);
            float spec = pow(max(dot(N, H2), 0.0), 46.0);
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            vec3 base = mix(vec3(0.06, 0.065, 0.07), vec3(0.18, 0.14, 0.095), ridge * 0.72);
            vec3 col = base * (0.34 + d2 * vec3(0.75, 0.86, 1.05) * 0.75 + d1 * vec3(1.0, 0.45, 0.14) * (0.45 + 0.9 * uFire));
            col += vec3(0.72, 0.62, 0.44) * spec * (0.45 + 0.55 * ridge);
            col += vec3(0.95, 0.48, 0.16) * fres * (0.22 + 0.48 * uFire);
            vec3 lava = mix(vec3(1.0, 0.28, 0.04), vec3(1.0, 0.88, 0.38), clamp(magma, 0.0, 1.0));
            col += lava * (magma + vCrack);
            if (!gl_FrontFacing) col = mix(vec3(0.12, 0.06, 0.04), lava, 0.35 + 0.45 * uCrackGlow);
            gl_FragColor = vec4(1.0 - exp(-col * 1.15), 1.0);
          }
        `
      });
      eggRoot.add(new THREE.Mesh(buildEggHalf(false), eggMat));
      eggUpper = new THREE.Mesh(buildEggHalf(true), eggMat);
      eggRoot.add(eggUpper);
      brazierGroup.add(eggRoot);

      // Brazier roaring flames & rising sparks
      const EMBER_COUNT = 190;
      const ePos = new Float32Array(EMBER_COUNT * 3);
      const eMeta = new Float32Array(EMBER_COUNT * 4);
      for (let i = 0; i < EMBER_COUNT; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.55;
        ePos[i * 3] = Math.cos(a) * r;
        ePos[i * 3 + 1] = 0.72 + rand() * 0.14;
        ePos[i * 3 + 2] = Math.sin(a) * r;
        eMeta[i * 4] = rand();
        eMeta[i * 4 + 1] = 0.65 + rand() * 1.1;
        eMeta[i * 4 + 2] = i < 65 ? 1.0 : 0.0;
        eMeta[i * 4 + 3] = 0.6 + rand() * 0.9;
      }
      const emberGeo = new THREE.BufferGeometry();
      emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      emberGeo.setAttribute('aMeta', new THREE.BufferAttribute(eMeta, 4));
      const emberMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime, uFire: sharedUniforms.uFire },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec4 aMeta;
          uniform float uTime; uniform float uFire;
          varying float vLife; varying float vFlame;
          void main() {
            float life = fract(uTime * aMeta.y * (0.35 + 0.75 * uFire) + aMeta.x);
            vLife = life; vFlame = aMeta.z;
            vec3 p = position;
            p.y += life * (vFlame > 0.5 ? (0.45 + 1.15 * uFire) : (1.1 + 2.8 * uFire));
            float swirl = life * (vFlame > 0.5 ? 1.8 : 4.2) + aMeta.x * 6.28;
            float rad = (vFlame > 0.5 ? 0.18 * (1.0 - life * 0.6) : 0.25 + life * 0.55);
            p.x += cos(swirl) * rad * (0.2 + 0.8 * uFire);
            p.z += sin(swirl) * rad * (0.2 + 0.8 * uFire);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float baseSz = vFlame > 0.5 ? (95.0 + 115.0 * uFire) * (1.0 - life * 0.55) : (18.0 + 16.0 * uFire);
            gl_PointSize = clamp(baseSz * aMeta.w / max(-mv.z, 0.5), 2.0, 92.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uFire;
          varying float vLife; varying float vFlame;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float fade = smoothstep(0.0, 0.18, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
            float core = exp(-d * d * (vFlame > 0.5 ? 3.8 : 6.0));
            vec3 col = mix(vec3(1.0, 0.86, 0.36), vec3(0.98, 0.26, 0.04), smoothstep(0.0, 0.75, vLife));
            float inten = vFlame > 0.5 ? (0.14 + 0.50 * uFire) : (0.35 + 0.72 * uFire);
            gl_FragColor = vec4(col * inten, core * fade * (vFlame > 0.5 ? 0.72 : 0.92));
          }
        `
      });
      const emberPts = new THREE.Points(emberGeo, emberMat);
      emberPts.frustumCulled = false;
      brazierGroup.add(emberPts);

      // Aguamenti cooling steam plume
      const STEAM_COUNT = 75;
      const sPos = new Float32Array(STEAM_COUNT * 3);
      const sMeta = new Float32Array(STEAM_COUNT * 3);
      for (let i = 0; i < STEAM_COUNT; i++) {
        const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.55;
        sPos[i * 3] = Math.cos(a) * r;
        sPos[i * 3 + 1] = 0.85 + rand() * 0.25;
        sPos[i * 3 + 2] = Math.sin(a) * r;
        sMeta[i * 3] = rand();
        sMeta[i * 3 + 1] = 0.5 + rand() * 0.7;
        sMeta[i * 3 + 2] = 0.7 + rand() * 0.8;
      }
      const steamGeo = new THREE.BufferGeometry();
      steamGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
      steamGeo.setAttribute('aMeta', new THREE.BufferAttribute(sMeta, 3));
      const steamMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime, uSteam: sharedUniforms.uSteam },
        transparent: true, depthWrite: false, blending: THREE.NormalBlending,
        vertexShader: `
          attribute vec3 aMeta;
          uniform float uTime; uniform float uSteam;
          varying float vLife;
          void main() {
            float life = fract(uTime * aMeta.y * 0.55 + aMeta.x);
            vLife = life;
            vec3 p = position;
            p.y += life * 2.4;
            p.x += sin(life * 4.0 + aMeta.x * 6.28) * 0.45 * life;
            p.z += cos(life * 3.5 + aMeta.x * 6.28) * 0.45 * life;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = uSteam < 0.01 ? 0.0 : clamp((95.0 + 135.0 * life) * aMeta.z / max(-mv.z, 0.5), 4.0, 130.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uSteam;
          varying float vLife;
          void main() {
            if (uSteam < 0.01) discard;
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float g = exp(-d * d * 2.8) * (1.0 - smoothstep(0.55, 1.0, d));
            float fade = smoothstep(0.0, 0.22, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
            gl_FragColor = vec4(vec3(0.76, 0.86, 0.96), g * fade * uSteam * 0.42);
          }
        `
      });
      const steamPts = new THREE.Points(steamGeo, steamMat);
      steamPts.frustumCulled = false;
      brazierGroup.add(steamPts);

      // Warm snow-ground firelight pool under brazier (explicit XY quad in Z-UP)
      const gR = 2.6;
      const glowGeo = new THREE.BufferGeometry();
      glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        BX - gR, BY - gR, BZ + 0.03,
        BX + gR, BY - gR, BZ + 0.03,
        BX + gR, BY + gR, BZ + 0.03,
        BX - gR, BY + gR, BZ + 0.03
      ]), 3));
      glowGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0,0, 1,0, 1,1, 0,1]), 2));
      glowGeo.setIndex([0, 1, 2, 0, 2, 3]);
      const glowMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime, uFire: sharedUniforms.uFire },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uFire;
          varying vec2 vUv;
          void main() {
            float d = length((vUv - 0.5) * 2.0);
            if (d > 1.0) discard;
            float flick = 0.92 + 0.08 * sin(uTime * 10.5) * cos(uTime * 6.3);
            float g = exp(-d * d * 3.8) * (1.0 - smoothstep(0.6, 1.0, d)) * (0.20 + 0.52 * uFire) * flick;
            gl_FragColor = vec4(vec3(1.0, 0.44, 0.10) * g, g);
          }
        `
      });
      rootGroup.add(new THREE.Mesh(glowGeo, glowMat));
      rootGroup.add(brazierGroup);

      // Dragon container + World-space roaring dragon fire-breath particles
      dragonRoot = new THREE.Object3D();
      dragonRoot.visible = false;
      rootGroup.add(dragonRoot);

      breathPos = new Float32Array(BREATH_COUNT * 3);
      breathLife = new Float32Array(BREATH_COUNT);
      breathVel = [];
      for (let i = 0; i < BREATH_COUNT; i++) {
        breathLife[i] = 1.0;
        breathVel.push(new THREE.Vector3());
      }
      const breathGeo = new THREE.BufferGeometry();
      breathPosAttr = new THREE.BufferAttribute(breathPos, 3);
      breathLifeAttr = new THREE.BufferAttribute(breathLife, 1);
      breathGeo.setAttribute('position', breathPosAttr);
      breathGeo.setAttribute('aLife', breathLifeAttr);
      const breathMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aLife;
          varying float vLife;
          void main() {
            vLife = aLife;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float sz = mix(65.0, 210.0, aLife) * (1.0 - smoothstep(0.75, 1.0, aLife));
            gl_PointSize = aLife >= 0.99 ? 0.0 : clamp(sz / max(-mv.z, 0.5), 2.0, 128.0);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying float vLife;
          void main() {
            if (vLife >= 0.99) discard;
            float d = length(gl_PointCoord - 0.5) * 2.0;
            if (d > 1.0) discard;
            float g = exp(-d * d * 3.6) * (1.0 - smoothstep(0.55, 1.0, d));
            float alpha = smoothstep(0.0, 0.12, vLife) * (1.0 - smoothstep(0.45, 1.0, vLife));
            vec3 core = mix(vec3(1.0, 0.96, 0.68), vec3(1.0, 0.46, 0.08), smoothstep(0.0, 0.45, vLife));
            core = mix(core, vec3(0.78, 0.14, 0.02), smoothstep(0.45, 0.95, vLife));
            gl_FragColor = vec4(core * 0.95, g * alpha * 0.85);
          }
        `
      });
      const breathPts = new THREE.Points(breathGeo, breathMat);
      breathPts.frustumCulled = false;
      rootGroup.add(breathPts);

      scene.add(rootGroup);
      loadDragonAsync();
    }

    function isNear(camPos) {
      if (!camPos) return false;
      return Math.hypot(camPos.x - BX, camPos.y - BY) < NEAR_R && camPos.z > 48 && camPos.z < 75;
    }

    function triggerIncendio() {
      ensureBuilt();
      if (!hatched && !pendingHatch) {
        pendingHatch = true;
        pendingDelay = 1.05; // ignites right when the post-△ flame jet impacts the brazier!
        return 'hatch';
      } else {
        breathTimer = 1.65;
        nextAutoBreath = 5.2;
        playAudio('breath');
        return 'breath';
      }
    }

    function triggerAguamenti() {
      if (!hatched && !pendingHatch) return false;
      pendingHatch = false;
      pendingDelay = 0;
      hatched = false;
      breathTimer = 0;
      steamTimer = 2.6;
      playAudio('water');
      return true;
    }

    const snoutWorld = new THREE.Vector3();
    const snoutDir = new THREE.Vector3();

    function update(clock, camPos, reflecting, enabled) {
      const dist = camPos ? Math.hypot(camPos.x - BX, camPos.y - BY) : 999;
      if (!enabled) {
        if (rootGroup) rootGroup.visible = false;
        return false;
      }
      if (dist < BUILD_R) ensureBuilt();
      if (!rootGroup) return false;

      const visible = !reflecting && dist < BUILD_R + 6.0;
      rootGroup.visible = visible;
      if (!visible) return false;

      const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
      lastClock = clock;
      sharedUniforms.uTime.value = clock;

      if (pendingHatch) {
        pendingDelay -= dt;
        if (pendingDelay <= 0) {
          pendingHatch = false;
          hatched = true;
          stageTime = 0;
          nextAutoBreath = 3.8;
          playAudio('incendio');
        }
      }
      if (hatched) stageTime += dt;
      else stageTime = Math.max(0, stageTime - dt * 2.2);

      if (steamTimer > 0) steamTimer = Math.max(0, steamTimer - dt);
      sharedUniforms.uSteam.value = Math.min(1, steamTimer * 0.85);

      const targetFire = hatched ? 1.0 : 0.0;
      sharedUniforms.uFire.value += (targetFire - sharedUniforms.uFire.value) * Math.min(1, dt * 3.2);
      sharedUniforms.uCrackGlow.value = hatched ? Math.min(1.0, stageTime / 1.45) : Math.min(1.0, stageTime / 1.2);

      // Egg shaking / heartbeat
      if (hatched && stageTime < 1.65) {
        const shake = (stageTime / 1.65) * 0.14;
        eggRoot.rotation.z = Math.sin(clock * 38.0) * shake;
        eggRoot.rotation.x = Math.cos(clock * 31.0) * shake * 0.7;
      } else {
        const beat = !hatched ? Math.pow(Math.max(0, Math.sin(clock * 2.4)), 14.0) * 0.03 : 0;
        eggRoot.rotation.z = beat;
        eggRoot.rotation.x = 0;
      }

      // Upper cracked eggshell cap opens cleanly inside the brazier rim
      const openProg = hatched ? clamp((stageTime - 1.55) / 0.75, 0, 1) : clamp((stageTime - 0.5) / 0.8, 0, 1);
      const openEase = 1 - Math.pow(1 - openProg, 3);
      eggUpper.position.set(openEase * 0.24, -openEase * 0.03, -openEase * 0.16);
      eggUpper.rotation.set(-openEase * 0.42, 0, -openEase * 1.12);

      const emergeProg = hatched ? clamp((stageTime - 1.75) / 1.55, 0, 1) : clamp((stageTime - 0.6) / 1.1, 0, 1);
      const emergeEase = 1 - Math.pow(1 - emergeProg, 3);

      if (dragonReady) {
        dragonRoot.visible = emergeEase > 0.02;
        if (dragonRoot.visible) {
          if (hatched && stageTime > 3.5) {
            nextAutoBreath -= dt;
            if (nextAutoBreath <= 0 && breathTimer <= 0) {
              breathTimer = 1.65;
              nextAutoBreath = 5.4;
              playAudio('breath');
            }
          }
          if (breathTimer > 0) breathTimer = Math.max(0, breathTimer - dt);
          const breathEnv = breathTimer > 0 ? Math.sin(Math.min(1, breathTimer / 1.65) * Math.PI) : 0;
          sharedUniforms.uBreath.value = breathEnv;

          // Smooth transition from vertical liftoff at brazier into wide banking flight over Hagrid's Hut!
          const flyBlend = hatched ? clamp((stageTime - 2.6) / 1.6, 0, 1) : 0;
          const flyEase = flyBlend * flyBlend * (3 - 2 * flyBlend);
          const ang = (stageTime - 2.6) * 0.72;
          const rx = 6.4, ry = 4.6;
          const orbitPosX = ORBIT_X + Math.cos(ang) * rx;
          const orbitPosY = ORBIT_Y + Math.sin(ang) * ry;
          const orbitPosZ = ORBIT_Z + Math.sin(ang * 2.0) * 0.85;

          const curX = lerp(BX, orbitPosX, flyEase);
          const curY = lerp(BY, orbitPosY, flyEase);
          const curZ = lerp(lerp(BZ + 1.1, BZ + 4.8, emergeEase), orbitPosZ, flyEase);
          dragonRoot.position.set(curX, curY, curZ);
          dragonRoot.scale.setScalar(0.32 + 0.68 * emergeEase);

          // World-space tangent velocity -> Z-UP heading yaw + pitch + inward banking roll!
          const vx = -Math.sin(ang) * rx * 0.72;
          const vy =  Math.cos(ang) * ry * 0.72;
          const vz =  Math.cos(ang * 2.0) * 0.85 * 1.44;
          const flyYaw = Math.atan2(vx, -vy);
          const flyPitch = Math.atan2(vz, Math.max(0.5, Math.hypot(vx, vy))) * 0.45;

          dragonRoot.rotation.order = 'ZXY';
          dragonRoot.rotation.set(
            lerp(0.08 * Math.sin(clock * 2.8), flyPitch, flyEase),
            lerp(0.0, -0.34 * flyEase, flyEase),
            lerp(0.15, flyYaw, flyEase)
          );

          const climbing = clamp(vz * 0.5 + 0.62, 0.35, 1.0);
          sharedUniforms.uFlapPhase.value += dt * (6.8 + 2.8 * climbing);
          sharedUniforms.uFlapAmp.value = 0.55 + 0.55 * climbing;
          sharedUniforms.uFlyTuck.value = emergeEase;

          // Emit roaring fire-breath particles directly from Norbert's snout!
          if (breathTimer > 0.15) {
            dragonRoot.updateWorldMatrix(true, false);
            // Local visual has rotation.x = +PI/2, scale = 0.30 -> snout is at (0, -1.85*0.30, 4.75*0.30) in dragonRoot!
            snoutWorld.set(0, -1.85 * 0.30, 4.75 * 0.30).applyMatrix4(dragonRoot.matrixWorld);
            snoutDir.set(0, -1.0, -0.22).transformDirection(dragonRoot.matrixWorld).normalize();
            for (let k = 0; k < 5; k++) {
              const idx = breathCursor++ % BREATH_COUNT;
              breathLife[idx] = 0.01;
              breathPos[idx * 3] = snoutWorld.x + (rand() - 0.5) * 0.15;
              breathPos[idx * 3 + 1] = snoutWorld.y + (rand() - 0.5) * 0.15;
              breathPos[idx * 3 + 2] = snoutWorld.z + (rand() - 0.5) * 0.15;
              const spd = 6.2 + rand() * 3.4;
              breathVel[idx].copy(snoutDir).multiplyScalar(spd).add(
                new THREE.Vector3((rand() - 0.5) * 1.1, (rand() - 0.5) * 1.1, (rand() - 0.5) * 0.8 + 0.4)
              );
            }
          }
        }
      }

      for (let i = 0; i < BREATH_COUNT; i++) {
        if (breathLife[i] < 1.0) {
          breathLife[i] = Math.min(1.0, breathLife[i] + dt * 1.45);
          breathPos[i * 3] += breathVel[i].x * dt;
          breathPos[i * 3 + 1] += breathVel[i].y * dt;
          breathPos[i * 3 + 2] += breathVel[i].z * dt;
          breathVel[i].z += dt * 1.4;
          breathVel[i].multiplyScalar(0.975);
        }
      }
      breathPosAttr.needsUpdate = true;
      breathLifeAttr.needsUpdate = true;

      return isNear(camPos);
    }

    return {
      isNear,
      getBrazierPos: () => new THREE.Vector3(BX, BY, BZ + 1.05),
      triggerIncendio,
      triggerAguamenti,
      update
    };
  };
})();
