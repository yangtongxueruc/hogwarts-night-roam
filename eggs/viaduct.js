// ============================================================================
// 高架桥庭院 · 6 尊 7.5m 霍格沃茨巨型石像骑士苏醒 + 大礼堂主塔史诗穹顶 (1 + 2)
// Strictly adheres to VFX_GUIDELINES.md:
// - Whitelist-only THREE classes (no Group/Box/Cylinder/Cone/MeshStandardMaterial)
// - Native Z-UP world coordinates; R = 96m dome centered at (76, -54, 54.02)
//   truly enclosing Great Hall, Grand Staircase Tower & Viaduct Courtyard
// - Lazy-loads hogwarts_knight.gz (276 KB) & hogwarts_knight_tex.jpg (80 KB) on proximity
// - Dynamic buffers bound via THREE.BufferAttribute; soft 1 - exp(-x) Bloom rolloff
// ============================================================================
(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  window.HogwartsEggModules.createViaductCourtyardEasterEgg = function (THREE, scene) {
    const CX = 90.0;
    const CY = -14.2;
    const CZ = 54.02;

    // Epic castle-enclosing dome center relative to courtyard (CX, CY, CZ):
    // World (76, -54, 54.02), R = 96m -> encloses Viaduct Courtyard, Great Hall & Grand Staircase Tower!
    const DOME_OFF_X = -14.0;
    const DOME_OFF_Y = -39.8;
    const DOME_R = 96.0;
    const MAX_IMPACTS = 8;

    const KNIGHT_HEIGHT = 7.4;
    // 6 colossal carved-stone knights flanking Great Hall portal & courtyard (local XY relative to CX, CY)
    // Facing +Y (toward player at y = +9 looking -Y)
    const KNIGHT_LAYOUT = [
      { x:  -8.5, y: -26.5, yaw: -0.08, leap: 3.2 },
      { x:   8.5, y: -26.5, yaw:  0.08, leap: 3.2 },
      { x: -17.5, y: -20.5, yaw: -0.22, leap: 3.0 },
      { x:  17.5, y: -20.5, yaw:  0.22, leap: 3.0 },
      { x: -22.0, y:  -9.5, yaw: -0.42, leap: 2.8 },
      { x:  22.0, y:  -9.5, yaw:  0.42, leap: 2.8 },
    ];

    const BRAZIER_OFFSETS = [
      [ 13.5,  13.5],
      [-13.5,  13.5],
      [ 13.5, -13.5],
      [-13.5, -13.5],
    ];

    const root = new THREE.Object3D();
    root.position.set(CX, CY, CZ);
    root.visible = false;
    scene.add(root);

    let built = false;
    let knightLoading = false;
    let groundRuneMat = null;
    let domeMat = null;
    let ribbonMat = null;
    let beamMat = null;
    const beamMeshes = [];
    let knightMat = null;
    const knightMeshes = [];
    let slamWaveMat = null;

    let brazierPedestalMat = null;
    let brazierFlameMat = null;
    let brazierPoolMat = null;
    let emberMat = null;
    let ePos = null, eVel = null, eLife = null, ePosAttr = null, eLifeAttr = null;
    const EMBER_COUNT = 100;

    let spPos = null, spVel = null, spLife = null, spGold = null;
    let spPosAttr = null, spLifeAttr = null, spGoldAttr = null;
    let spCursor = 0;
    const SPARK_COUNT = 240;

    const impactDirs = [];
    const impactTimes = new Float32Array(MAX_IMPACTS).fill(-99);
    const impactStrengths = new Float32Array(MAX_IMPACTS).fill(0);
    let impactCursor = 0;

    const state = {
      mode: 'dormant', // 'dormant' | 'casting' | 'active'
      castStart: -99,
      awake: 0,
      leapP: 0,
      cascade: 0,
      sustain: 0,
      brazierLit: 0,
      lastClock: 0,
      lastSnowRipple: 0,
      nextSnowDelay: 0.55,
      landBurstDone: false,
      apexBurstDone: false,
    };

    function pushImpact(dirVec3, strength, nowSec) {
      if (!impactDirs.length) return;
      impactDirs[impactCursor].copy(dirVec3).normalize();
      impactTimes[impactCursor] = nowSec;
      impactStrengths[impactCursor] = strength;
      impactCursor = (impactCursor + 1) % MAX_IMPACTS;
    }

    function spawnSparks(ox, oy, oz, nx, ny, nz, count, speed, goldBias) {
      if (!spPos) return;
      for (let i = 0; i < count; i++) {
        const k = spCursor;
        spCursor = (spCursor + 1) % SPARK_COUNT;
        spPos[k * 3] = ox;
        spPos[k * 3 + 1] = oy;
        spPos[k * 3 + 2] = oz;
        const rx = Math.random() - 0.5, ry = Math.random() - 0.5, rz = Math.random() - 0.5;
        const rl = Math.hypot(rx, ry, rz) || 1;
        const sp = speed * (0.4 + Math.random() * 0.9);
        spVel[k * 3] = (rx / rl) * sp + nx * speed * 0.25;
        spVel[k * 3 + 1] = (ry / rl) * sp + ny * speed * 0.25;
        spVel[k * 3 + 2] = (rz / rl) * sp + nz * speed * 0.25;
        spLife[k] = 0.01;
        spGold[k] = Math.random() < goldBias ? 1.0 : 0.0;
      }
    }

    function buildLatheZUp(profile, segs) {
      const positions = [], normals = [], uvs = [], indices = [];
      const rows = profile.length;
      for (let j = 0; j < rows; j++) {
        const r = profile[j][0], z = profile[j][1];
        const prev = profile[Math.max(0, j - 1)];
        const next = profile[Math.min(rows - 1, j + 1)];
        const dr = next[0] - prev[0], dz = next[1] - prev[1];
        const len = Math.hypot(dr, dz) || 1;
        const nr = dz / len, nz = -dr / len;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs, a = u * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          positions.push(ca * r, sa * r, z);
          normals.push(ca * nr, sa * nr, nz);
          uvs.push(u, j / (rows - 1));
        }
      }
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          indices.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      return g;
    }

    function buildBeamBetweenZUp(p0, p1) {
      const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      const dir = new THREE.Vector3(dx / len, dy / len, dz / len);
      // Orthonormal basis (uAxis, vAxis) perpendicular to dir
      const ref = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const uAxis = new THREE.Vector3().crossVectors(dir, ref).normalize();
      const vAxis = new THREE.Vector3().crossVectors(dir, uAxis).normalize();

      const segs = 18, rings = 18;
      const positions = [], normals = [], uvs = [], indices = [];
      for (let j = 0; j <= rings; j++) {
        const v = j / rings;
        const rad = 0.16 + 0.42 * Math.pow(v, 1.6) + 0.10 * Math.sin(v * Math.PI);
        const bx = p0.x + dir.x * (v * len);
        const by = p0.y + dir.y * (v * len);
        const bz = p0.z + dir.z * (v * len);
        for (let i = 0; i <= segs; i++) {
          const u = i / segs, a = u * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = uAxis.x * ca + vAxis.x * sa;
          const ny = uAxis.y * ca + vAxis.y * sa;
          const nz = uAxis.z * ca + vAxis.z * sa;
          positions.push(bx + nx * rad, by + ny * rad, bz + nz * rad);
          normals.push(nx, ny, nz);
          uvs.push(u, v);
        }
      }
      for (let j = 0; j < rings; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          indices.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      const mesh = new THREE.Mesh(g, beamMat);
      mesh.visible = false;
      root.add(mesh);
      return mesh;
    }

    function loadKnightsLazy() {
      if (knightLoading) return;
      knightLoading = true;

      const knightTex = new THREE.CanvasTexture(document.createElement('canvas'));
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        knightTex.image = c;
        knightTex.needsUpdate = true;
      };
      img.src = 'assets/hogwarts_knight_tex.jpg';

      knightMat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: knightTex },
          uTime: { value: 0 },
          uAwake: { value: 0 },
          uSweep: { value: 0 },
          uImpactSquash: { value: 0 },
          uVis: { value: 1 },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNorm, vView, vLocal, vWPos;
          uniform float uTime, uAwake, uImpactSquash;
          void main() {
            vUv = uv;
            vLocal = position;
            vec3 p = position;
            // Relax wide T-pose arms slightly downward into a commanding stone-guardian stance
            float armZone = smoothstep(0.14, 0.28, abs(p.x)) * smoothstep(0.42, 0.62, p.y) * (1.0 - smoothstep(0.74, 0.86, p.y));
            float armDist = max(0.0, abs(p.x) - 0.16);
            p.y -= armZone * armDist * 0.42;
            p.z += armZone * armDist * 0.16;

            // Heavy stone landing compression & subtle commanding breath
            p.y *= (1.0 - 0.045 * uImpactSquash);
            float upper = smoothstep(0.45, 0.85, p.y);
            p.z += upper * 0.022 * uAwake;

            vec4 wp = modelMatrix * vec4(p, 1.0);
            vWPos = wp.xyz;
            vec4 mv = viewMatrix * wp;
            vNorm = normalize(mat3(modelMatrix) * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vNorm, vView, vLocal, vWPos;
          uniform sampler2D uMap;
          uniform float uTime, uAwake, uSweep, uVis;

          float hash3(vec3 p){p=fract(p*0.3183099+vec3(0.1,0.2,0.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
          float noise3(vec3 x){
            vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f);
            return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
          }

          void main() {
            vec3 texCol = texture2D(uMap, vUv).rgb;
            vec3 N = normalize(vNorm), V = normalize(vView);
            // Z-UP moonlight & warm courtyard firelight directions
            vec3 moonDir = normalize(vec3(-0.35, -0.72, 0.58));
            vec3 warmDir = normalize(vec3(0.25, 0.85, 0.32));
            float ndl = max(dot(N, moonDir), 0.0);
            vec3 H = normalize(moonDir + V);
            float spec = pow(max(dot(N, H), 0.0), 8.0);
            float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.6);

            // Pure weathered Hogwarts castle limestone/granite (zero weird spaghetti veins!)
            float luma = dot(texCol, vec3(0.299, 0.587, 0.114));
            float stoneGrain = noise3(vLocal * 30.0) * 0.55 + noise3(vLocal * 68.0) * 0.30 + noise3(vLocal * 12.0) * 0.15;
            vec3 carvedStone = mix(vec3(0.135, 0.155, 0.19), vec3(0.35, 0.375, 0.415), clamp(luma * 1.18 * (0.76 + 0.42 * stoneGrain), 0.0, 1.0));
            float weather = smoothstep(0.55, 0.88, stoneGrain) * max(N.z, 0.0);
            carvedStone = mix(carvedStone, vec3(0.20, 0.24, 0.23), weather * 0.24);

            float flick = 0.90 + 0.10 * sin(uTime * 8.5 + vWPos.x);
            vec3 lit = carvedStone * (vec3(0.64, 0.74, 0.90) * (0.36 + 0.76 * ndl)
                     + vec3(1.0, 0.56, 0.20) * max(dot(N, warmDir), 0.0) * 0.46 * uAwake * flick);
            lit += vec3(0.52, 0.62, 0.76) * spec * 0.12 + vec3(0.42, 0.62, 0.88) * fresnel * (0.14 + 0.18 * uAwake);

            // Single clean golden awakening sweep + tight recessed hollow helmet visor soul-glow
            float sweep = exp(-pow((vLocal.y - uSweep) * 11.0, 2.0)) * smoothstep(0.0, 0.08, uSweep) * (1.0 - smoothstep(0.92, 1.18, uSweep));
            float visorSlit = smoothstep(0.865, 0.890, vLocal.y) * (1.0 - smoothstep(0.910, 0.935, vLocal.y))
                            * (1.0 - smoothstep(0.015, 0.055, abs(vLocal.x + 0.045))) * step(0.0, vLocal.z)
                            * (1.0 - smoothstep(0.06, 0.24, luma));
            vec3 finalCol = lit + vec3(1.0, 0.82, 0.42) * (sweep * 0.45 + visorSlit * 0.95 * uAwake) * uVis;
            gl_FragColor = vec4(finalCol, 1.0);
          }
        `,
      });

      fetch('assets/hogwarts_knight.gz')
        .then((resp) => {
          const ds = new DecompressionStream('gzip');
          return new Response(resp.body.pipeThrough(ds)).arrayBuffer();
        })
        .then((buf) => {
          const dv = new DataView(buf);
          const V = dv.getUint32(0, true);
          const I = dv.getUint32(4, true);
          let off = 8;
          const pos = new Float32Array(V * 3);
          const norm = new Float32Array(V * 3);
          const uv = new Float32Array(V * 2);
          const idx = new Uint16Array(I);
          for (let i = 0; i < V * 3; i++) { pos[i] = dv.getInt16(off, true) / 16384.0; off += 2; }
          for (let i = 0; i < V * 3; i++) { norm[i] = dv.getInt8(off) / 127.0; off += 1; }
          for (let i = 0; i < V * 2; i++) { uv[i] = dv.getUint16(off, true) / 65535.0; off += 2; }
          for (let i = 0; i < I; i++) { idx[i] = dv.getUint16(off, true); off += 2; }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geo.setIndex(new THREE.BufferAttribute(idx, 1));

          for (let i = 0; i < KNIGHT_LAYOUT.length; i++) {
            const cfg = KNIGHT_LAYOUT[i];
            const m = new THREE.Mesh(geo, knightMat);
            // Y-UP mesh -> Z-UP facing +Y (toward player at y = +9) via ZYX Euler: Rx(+PI/2) then Rz(PI + yaw)
            m.rotation.order = 'ZYX';
            m.rotation.x = Math.PI * 0.5;
            m.rotation.z = Math.PI + cfg.yaw;
            m.scale.setScalar(KNIGHT_HEIGHT);
            m.position.set(cfg.x, cfg.y, 0);
            root.add(m);
            knightMeshes.push({ cfg, mesh: m });
          }
        })
        .catch(() => {});
    }

    function buildAssets() {
      if (built) return;
      built = true;

      for (let i = 0; i < MAX_IMPACTS; i++) {
        impactDirs.push(new THREE.Vector3(0, 0, 1));
      }

      loadKnightsLazy();

      // 1. Ground Protective Runic Stone Ring (XY plane, facing +Z UP)
      {
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 1024;
        const ctx = c.getContext('2d');
        const cx = 512, cy = 512;
        const drawRing = (r, lw, alpha, dash) => {
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,' + alpha + ')';
          ctx.lineWidth = lw;
          if (dash) ctx.setLineDash(dash);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        };
        drawRing(472, 2.2, 0.85);
        drawRing(462, 1.1, 0.55);
        drawRing(412, 2.0, 0.80);
        drawRing(402, 1.0, 0.45, [6, 10]);
        drawRing(256, 1.6, 0.60);
        drawRing(118, 1.5, 0.55);

        const phrase = '✦  PIERTOTUM LOCOMOTOR  ·  PROTEGO MAXIMA  ·  FIANTO DURI  ·  REPELLO INIMICUM  ';
        const fullText = phrase + phrase;
        ctx.font = 'bold 20px "Georgia", "Times New Roman", serif';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < fullText.length; i++) {
          const a = (i / fullText.length) * Math.PI * 2 - Math.PI / 2;
          ctx.save();
          ctx.translate(cx + Math.cos(a) * 437, cy + Math.sin(a) * 437);
          ctx.rotate(a + Math.PI / 2);
          ctx.fillText(fullText[i], 0, 0);
          ctx.restore();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;

        groundRuneMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uTex: { value: tex }, uTime: { value: 0 }, uPower: { value: 0 }, uWaveR: { value: 0 }, uVis: { value: 1 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            varying vec2 vUv; uniform sampler2D uTex; uniform float uTime, uPower, uWaveR, uVis;
            void main() {
              vec2 p = vUv - 0.5; float r = length(p) * 2.0, ang = atan(p.y, p.x);
              float rot = uTime * 0.025 * uPower; float ca = cos(rot), sa = sin(rot);
              float ink = texture2D(uTex, vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca) + 0.5).a;
              float dormant = 0.07 + 0.03 * sin(uTime * 1.1 + ang * 3.0);
              float wave = exp(-pow((r - uWaveR) * 8.5, 2.0)) * smoothstep(0.0, 0.15, uWaveR) * (1.0 - smoothstep(0.85, 1.15, uWaveR));
              float intensity = (ink * (dormant + uPower * 0.88 * (0.72 + 0.28 * sin(uTime * 1.6 - r * 4.5))) + wave * (0.42 + ink * 0.78)) * uVis;
              vec3 col = 1.0 - exp(-mix(vec3(0.62, 0.84, 1.0), vec3(1.0, 0.84, 0.48), 0.58 + 0.35 * wave) * intensity * 1.35);
              float alpha = clamp(intensity * 0.74, 0.0, 0.74);
              if (alpha < 0.004) discard;
              gl_FragColor = vec4(col, alpha);
            }
          `,
        });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(39.0, 39.0), groundRuneMat);
        mesh.position.set(0, 0, 0.11);
        root.add(mesh);
      }

      // 2. Six Knight Landing Shockwave Rings + Six Converging Spell Beams -> High Dome Apex
      {
        slamWaveMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uWave: { value: 0 }, uVis: { value: 1 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            varying vec2 vUv; uniform float uWave, uVis;
            void main() {
              if (uWave <= 0.01 || uWave >= 0.99) discard;
              float r = length((vUv - 0.5) * 2.0);
              float ring = (exp(-pow((r - uWave) * 14.0, 2.0)) + exp(-pow((r - uWave * 0.68) * 18.0, 2.0)) * 0.5) * (1.0 - uWave) * 1.15 * uVis;
              if (ring < 0.01) discard;
              vec3 col = (1.0 - exp(-mix(vec3(0.76,0.88,1.0), vec3(1.0,0.84,0.42), 0.78) * ring * 1.25)) * 0.78;
              gl_FragColor = vec4(col, clamp(ring * 0.72, 0.0, 0.72));
            }
          `,
        });
        const waveGeo = new THREE.PlaneGeometry(14.0, 14.0);

        beamMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uHead: { value: 0 }, uFade: { value: 0 } },
          vertexShader: `
            varying vec2 vUv; varying vec3 vNorm, vView;
            void main() {
              vUv = uv;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNorm = normalize(normalMatrix * normal);
              vView = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            varying vec2 vUv; varying vec3 vNorm, vView; uniform float uTime, uHead, uFade;
            void main() {
              float tip = smoothstep(uHead + 0.03, uHead - 0.14, vUv.y);
              float base = smoothstep(0.0, 0.06, vUv.y);
              float core = pow(abs(dot(normalize(vNorm), normalize(vView))), 1.3);
              float helix = pow(0.5 + 0.5 * sin(vUv.x * 12.566 + vUv.y * 26.0 - uTime * 11.0), 3.0);
              float lum = (0.38 + 0.55 * helix + exp(-pow((vUv.y - uHead)*14.0, 2.0))*1.15) * core * tip * base * uFade;
              vec3 col = (1.0 - exp(-mix(vec3(0.70,0.86,1.0), vec3(1.0,0.88,0.56), 0.42 + 0.4*helix) * lum * 1.25)) * 0.78;
              float alpha = clamp(lum * 0.68, 0.0, 0.68);
              if (alpha < 0.004) discard;
              gl_FragColor = vec4(col, alpha);
            }
          `,
        });

        const apexLocal = new THREE.Vector3(DOME_OFF_X, DOME_OFF_Y, DOME_R);
        for (let i = 0; i < KNIGHT_LAYOUT.length; i++) {
          const cfg = KNIGHT_LAYOUT[i];
          const lx = cfg.x - Math.sin(cfg.yaw) * cfg.leap;
          const ly = cfg.y + Math.cos(cfg.yaw) * cfg.leap;
          const wm = new THREE.Mesh(waveGeo, slamWaveMat);
          wm.position.set(lx, ly, 0.12);
          root.add(wm);
          beamMeshes.push(buildBeamBetweenZUp(new THREE.Vector3(lx, ly, 5.2), apexLocal));
        }
      }

      // 3. EPIC CASTLE-ENCLOSING SHIELD DOME (Z-UP hemisphere, R = 96m at Great Hall + Tower!)
      {
        const segU = 88, segV = 40;
        const positions = [], normals = [], uvs = [], indices = [];
        for (let j = 0; j <= segV; j++) {
          const v = j / segV, elev = v * (Math.PI * 0.5);
          const z = Math.sin(elev) * DOME_R, ringR = Math.cos(elev) * DOME_R;
          for (let i = 0; i <= segU; i++) {
            const u = i / segU, az = u * Math.PI * 2;
            const x = Math.cos(az) * ringR, y = Math.sin(az) * ringR;
            positions.push(x, y, z);
            normals.push(x / DOME_R, y / DOME_R, z / DOME_R);
            uvs.push(u, v);
          }
        }
        for (let j = 0; j < segV; j++) {
          for (let i = 0; i < segU; i++) {
            const a = j * (segU + 1) + i;
            indices.push(a, a + 1, a + segU + 1, a + 1, a + segU + 2, a + segU + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
        geo.setIndex(indices);

        domeMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: {
            uTime: { value: 0 }, uCascade: { value: 0 }, uSustain: { value: 0 }, uVis: { value: 1 },
            uImpactDirs: { value: impactDirs }, uImpactTimes: { value: impactTimes }, uImpactStrengths: { value: impactStrengths },
          },
          vertexShader: `
            varying vec3 vUnitDir, vViewNorm, vViewDir;
            void main() {
              vUnitDir = normalize(position);
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vViewNorm = normalize(normalMatrix * normal);
              vViewDir = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            precision highp float;
            varying vec3 vUnitDir, vViewNorm, vViewDir;
            uniform float uTime, uCascade, uSustain, uVis;
            uniform vec3 uImpactDirs[8]; uniform float uImpactTimes[8]; uniform float uImpactStrengths[8];

            float hash3(vec3 p){p=fract(p*0.3183099+vec3(0.1,0.2,0.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
            float noise3(vec3 x){
              vec3 i=floor(x),f=fract(x); f=f*f*(3.0-2.0*f);
              return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
                         mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
            }
            float fbm3(vec3 p){float v=0.0,a=0.5;for(int i=0;i<4;i++){v+=a*noise3(p);p=p*2.04+vec3(1.7,-1.2,0.9);a*=0.5;}return v;}

            void main() {
              if ((uCascade <= 0.001 && uSustain <= 0.001) || uVis <= 0.005) discard;
              vec3 d = normalize(vUnitDir);
              float h = clamp(d.z, 0.0, 1.0);
              float frontElev = 1.06 - uCascade * 1.24 + (fbm3(d * 5.2 + vec3(0.0, 0.0, uTime * 0.25)) - 0.5) * 0.14;
              float covered = smoothstep(frontElev - 0.04, frontElev + 0.16, h);
              float frontBand = exp(-pow((h - frontElev) * 14.0, 2.0)) * smoothstep(0.02, 0.12, uCascade) * (1.0 - smoothstep(0.95, 1.28, uCascade));

              float ndv = abs(dot(normalize(vViewNorm), normalize(vViewDir)));
              float fresnel = pow(1.0 - ndv, 2.65);
              float softEdge = pow(1.0 - ndv, 1.45);

              vec3 q = d * 4.8 + vec3(0.0, 0.0, -uTime * 0.11);
              float w1 = fbm3(q);
              float w2 = fbm3(q * 2.05 + vec3(w1 * 1.9, -w1 * 1.5, uTime * 0.09));
              float w3 = fbm3(d * 10.0 + vec3(w2 * 1.3, w1 * 1.1, -uTime * 0.16));
              float silk = pow(clamp(1.0 - abs(w2 * 2.0 - 1.0), 0.0, 1.0), 3.1) * 0.78
                         + pow(clamp(1.0 - abs(w3 * 2.0 - 1.0), 0.0, 1.0), 3.9) * 0.52;

              float az = atan(d.y, d.x);
              float meridian = pow(0.5 + 0.5 * sin(az * 16.0 + w1 * 3.6 + h * 2.6 - uTime * 0.30), 3.2);
              float latBands = (exp(-pow((h - 0.36 + (w1-0.5)*0.04)*34.0, 2.0))*0.65
                              + exp(-pow((h - 0.62 + (w2-0.5)*0.04)*32.0, 2.0))*0.82
                              + exp(-pow((h - 0.84 + (w1-0.5)*0.03)*36.0, 2.0))*0.75) * (0.55 + 0.45 * silk);

              float bc = fract(uTime * 0.13);
              float breathWave = exp(-pow((h - (1.08 - bc * 1.25 + (w1-0.5)*0.08)) * 11.0, 2.0))
                               * smoothstep(0.0, 0.12, bc) * (1.0 - smoothstep(0.80, 1.0, bc));
              float crownRing = exp(-pow((h - 0.945) * 65.0, 2.0)) * (0.55 + 0.45 * sin(az * 12.0 + uTime * 0.5));
              float groundFade = smoothstep(0.0, 0.07, h);
              float groundRim = exp(-pow((h - 0.04) * 22.0, 2.0)) * (0.55 + 0.55 * silk);

              float rippleLum = 0.0, rippleWarm = 0.0;
              for (int i = 0; i < 8; i++) {
                float dt = uTime - uImpactTimes[i], str = uImpactStrengths[i];
                if (dt > 0.0 && dt < 2.8 && str > 0.01) {
                  float angDist = acos(clamp(dot(d, uImpactDirs[i]), -1.0, 1.0));
                  float life = 1.0 - smoothstep(0.0, mix(1.5, 2.7, clamp(str, 0.0, 1.0)), dt);
                  float radius = dt * mix(0.14, 0.42, clamp(str, 0.0, 1.0)), bandW = mix(36.0, 16.0, clamp(str, 0.0, 1.0));
                  float wMain = exp(-pow((angDist - radius) * bandW, 2.0));
                  float wHarm = exp(-pow((angDist - radius * 0.68) * bandW * 1.35, 2.0)) * 0.55;
                  float coreFlash = exp(-angDist * angDist * mix(160.0, 42.0, clamp(str, 0.0, 1.0))) * exp(-dt * 3.0);
                  float crystal = 0.65 + 0.95 * pow(1.0 - abs(noise3(d * 24.0 + uTime * 0.6) * 2.0 - 1.0), 2.2);
                  rippleLum += ((wMain + wHarm) * crystal + coreFlash * 1.45) * life * str;
                  rippleWarm += (wMain * 0.65 + coreFlash) * life * str * step(0.42, str);
                }
              }

              float baseVeil = (
                fresnel * 0.52 + softEdge * silk * 0.36 + silk * 0.30 +
                meridian * (0.18 + 0.14 * softEdge) + latBands * 0.28 +
                breathWave * (0.34 + 0.42 * silk) + crownRing * 0.44 +
                smoothstep(0.82, 0.995, h) * 0.26 + groundRim * 0.40
              ) * uSustain;

              float total = (baseVeil + frontBand * (0.78 + 0.82 * silk) * 1.12 + rippleLum * 1.35) * covered * groundFade * uVis;
              vec3 col = mix(vec3(0.40, 0.72, 1.0), vec3(0.78, 0.92, 1.0), clamp((0.5 + 0.5 * sin(ndv * 5.8 + w1 * 4.2 + h * 3.0)) * 0.6 + fresnel * 0.35, 0.0, 1.0));
              col = mix(col, vec3(1.0, 0.86, 0.54), clamp(frontBand * 0.62 + crownRing * 0.7 + latBands * 0.35 + breathWave * 0.45 + rippleWarm * 0.72, 0.0, 0.86));

              vec3 outRgb = (1.0 - exp(-col * total * 1.15)) * 0.76;
              float alpha = clamp(1.0 - exp(-total * 0.96), 0.0, 0.68);
              if (alpha < 0.003) discard;
              gl_FragColor = vec4(outRgb, alpha);
            }
          `,
        });
        const domeMesh = new THREE.Mesh(geo, domeMat);
        domeMesh.position.set(DOME_OFF_X, DOME_OFF_Y, 0);
        root.add(domeMesh);
      }

      // 4. Four Gothic Courtyard Stone & Wrought-Iron Braziers (Z-UP)
      {
        const profile = [
          [0.62, 0.00], [0.62, 0.22], [0.46, 0.34], [0.32, 0.42],
          [0.26, 1.38], [0.34, 1.48], [0.56, 1.62], [0.64, 1.88],
          [0.54, 1.94], [0.42, 1.72], [0.02, 1.68],
        ];
        const pedGeo = buildLatheZUp(profile, 16);
        brazierPedestalMat = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { uLit: { value: 0 }, uTime: { value: 0 } },
          vertexShader: `varying vec3 vN; varying float vZ; void main(){ vN=normalize(normal); vZ=position.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            varying vec3 vN; varying float vZ; uniform float uLit, uTime;
            void main() {
              float moon = max(dot(vN, normalize(vec3(-0.35, -0.75, 0.55))), 0.0) * 0.5 + 0.5;
              vec3 stone = mix(vec3(0.085, 0.105, 0.145), vec3(0.155, 0.175, 0.215), smoothstep(0.0, 1.4, vZ)) * moon;
              stone = mix(stone, vec3(0.055, 0.06, 0.075), smoothstep(1.45, 1.62, vZ));
              stone += vec3(0.92, 0.46, 0.12) * smoothstep(1.25, 1.92, vZ) * uLit * 0.72 * (0.88 + 0.12 * sin(uTime * 9.5 + vZ * 4.0));
              gl_FragColor = vec4(stone, 1.0);
            }
          `,
        });

        const flameGeo = new THREE.PlaneGeometry(1.18, 1.65);
        brazierFlameMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uLit: { value: 0 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            varying vec2 vUv; uniform float uTime, uLit;
            float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
            float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
            void main() {
              if (uLit < 0.01) discard;
              float sway = (noise(vec2(vUv.y * 3.5 - uTime * 3.8, uTime * 0.8)) - 0.5) * 0.24 * vUv.y;
              float x = (vUv.x - 0.5 + sway) * 2.0, y = vUv.y;
              float n = noise(vec2(x * 2.6, y * 4.5 - uTime * 5.2)) * 0.55 + noise(vec2(x * 5.5, y * 9.0 - uTime * 8.4)) * 0.30;
              float flame = smoothstep(0.05, 0.55, 1.0 - (x*x*(1.35 + y*2.4) + pow(y, 1.35)) + (n - 0.42) * 0.58) * smoothstep(0.0, 0.14, y) * uLit;
              if (flame < 0.01) discard;
              vec3 col = mix(vec3(0.92, 0.28, 0.04), vec3(0.98, 0.68, 0.20), clamp(flame * 1.15, 0.0, 1.0));
              col = (1.0 - exp(-mix(col, vec3(0.98, 0.88, 0.62), smoothstep(0.65, 0.96, flame)) * flame * 1.05)) * 0.78;
              gl_FragColor = vec4(col, clamp(flame * 0.72, 0.0, 0.72));
            }
          `,
        });

        const poolGeo = new THREE.PlaneGeometry(14.0, 14.0);
        brazierPoolMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: 0 }, uLit: { value: 0 } },
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: `
            varying vec2 vUv; uniform float uTime, uLit;
            void main() {
              if (uLit < 0.01) discard;
              float d = length((vUv - 0.5) * 2.0);
              float g = exp(-d*d*4.5) * (1.0 - smoothstep(0.45, 1.0, d)) * uLit * (0.88 + 0.12*sin(uTime*7.3)*cos(uTime*11.1)) * 0.34;
              if (g < 0.004) discard;
              gl_FragColor = vec4(vec3(0.95, 0.52, 0.16) * g, g);
            }
          `,
        });

        for (let idx = 0; idx < BRAZIER_OFFSETS.length; idx++) {
          const bx = BRAZIER_OFFSETS[idx][0], by = BRAZIER_OFFSETS[idx][1];
          const ped = new THREE.Mesh(pedGeo, brazierPedestalMat); ped.position.set(bx, by, 0); root.add(ped);
          const pool = new THREE.Mesh(poolGeo, brazierPoolMat); pool.position.set(bx, by, 0.07); root.add(pool);
          for (let k = 0; k < 3; k++) {
            const fm = new THREE.Mesh(flameGeo, brazierFlameMat);
            fm.position.set(bx, by, 2.48); fm.rotation.order = 'ZYX';
            fm.rotation.x = Math.PI * 0.5; fm.rotation.z = (k * Math.PI) / 3 + idx * 0.4;
            root.add(fm);
          }
        }

        ePos = new Float32Array(EMBER_COUNT * 3); eVel = new Float32Array(EMBER_COUNT * 3); eLife = new Float32Array(EMBER_COUNT);
        for (let i = 0; i < EMBER_COUNT; i++) {
          const b = BRAZIER_OFFSETS[i % 4];
          ePos[i*3] = b[0]+(Math.random()-0.5)*0.5; ePos[i*3+1] = b[1]+(Math.random()-0.5)*0.5; ePos[i*3+2] = 1.9+Math.random()*2.5;
          eVel[i*3] = (Math.random()-0.5)*0.35; eVel[i*3+1] = (Math.random()-0.5)*0.35; eVel[i*3+2] = 0.75+Math.random()*1.15;
          eLife[i] = Math.random();
        }
        const emberGeo = new THREE.BufferGeometry();
        ePosAttr = new THREE.BufferAttribute(ePos, 3); eLifeAttr = new THREE.BufferAttribute(eLife, 1);
        emberGeo.setAttribute('position', ePosAttr); emberGeo.setAttribute('aLife', eLifeAttr);
        emberMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uLit: { value: 0 } },
          vertexShader: `attribute float aLife; varying float vA; uniform float uLit; void main(){ vA=sin(aLife*3.14159)*uLit; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(26.0/max(-mv.z,1.0),1.5,4.5); }`,
          fragmentShader: `varying float vA; void main(){ float a=(1.0-smoothstep(0.05,0.5,length(gl_PointCoord-0.5)))*vA; if(a<0.01)discard; gl_FragColor=vec4(vec3(0.96,0.62,0.20)*a,a*0.80); }`
        });
        root.add(new THREE.Points(emberGeo, emberMat));
      }

      // 5. Impact & Landing Sparks
      {
        spPos = new Float32Array(SPARK_COUNT * 3); spVel = new Float32Array(SPARK_COUNT * 3);
        spLife = new Float32Array(SPARK_COUNT).fill(1.0); spGold = new Float32Array(SPARK_COUNT);
        const sparkGeo = new THREE.BufferGeometry();
        spPosAttr = new THREE.BufferAttribute(spPos, 3); spLifeAttr = new THREE.BufferAttribute(spLife, 1); spGoldAttr = new THREE.BufferAttribute(spGold, 1);
        sparkGeo.setAttribute('position', spPosAttr); sparkGeo.setAttribute('aLife', spLifeAttr); sparkGeo.setAttribute('aGold', spGoldAttr);
        root.add(new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: `attribute float aLife,aGold; varying float vA,vGold; void main(){ vA=(1.0-aLife)*smoothstep(0.0,0.08,aLife); vGold=aGold; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(48.0/max(-mv.z,2.0),1.8,6.0)*(0.5+0.5*vA); }`,
          fragmentShader: `varying float vA,vGold; void main(){ if(vA<0.01)discard; float a=(1.0-smoothstep(0.04,0.5,length(gl_PointCoord-0.5)))*vA; vec3 col=(1.0-exp(-mix(vec3(0.72,0.88,1.0),vec3(1.0,0.88,0.58),vGold)*a*1.2))*0.78; gl_FragColor=vec4(col,a*0.80); }`
        })));
      }
    }

    function isNear(camPos) {
      if (!camPos) return false;
      if (camPos.y < -45.5 || camPos.z < 50.0 || camPos.z > 98.0) return false;
      const dx = camPos.x - CX, dy = camPos.y - CY;
      return (dx * dx + dy * dy) < 48.0 * 48.0;
    }

    function triggerProtego(clock) {
      buildAssets();
      if (state.mode === 'dormant') {
        state.mode = 'casting';
        state.castStart = clock;
        state.cascade = 0;
        state.landBurstDone = false;
        state.apexBurstDone = false;
        return 'cast';
      }
      // Second press P -> Finite Incantatem: smoothly dismiss dome, extinguish braziers, return stone giants!
      state.mode = 'dormant';
      return 'dismiss';
    }

    function update(clock, camPos, reflecting, enabled) {
      if (!enabled) {
        root.visible = false;
        return false;
      }

      const dx = camPos.x - CX, dy = camPos.y - CY, dz = camPos.z - CZ;
      const dist = Math.hypot(dx, dy, dz);
      // Hide when inside Great Hall or Grand Staircase interior, or far away (> 260m)
      const insideGreatHall = camPos.x > 68 && camPos.x < 112 && camPos.y < -46.5 && camPos.y > -150 && camPos.z < 90;
      const insideStaircase = Math.hypot(camPos.x - 34, camPos.y - (-78.3)) < 38 && camPos.z < 105;
      const shouldShow = !insideGreatHall && !insideStaircase && dist < 260;

      if (!shouldShow) {
        root.visible = false;
        state.lastClock = clock;
        return false;
      }

      buildAssets();
      root.visible = true;
      if (reflecting) return false;

      const dt = Math.min(Math.max(clock - state.lastClock, 0), 0.05);
      state.lastClock = clock;
      const visFade = dist < 190 ? 1.0 : Math.max(0.0, 1.0 - (dist - 190) / 70.0);

      let leapArcZ = 0;
      let impactSquash = 0;

      if (state.mode === 'casting') {
        const t = Math.max(0, clock - state.castStart);
        state.awake = Math.min(1.0, t / 0.75);
        if (knightMat) knightMat.uniforms.uSweep.value = Math.min(1.3, t * 1.25);

        // Stage 1 (0.45 -> 1.35s): Heavy single parabolic giant leap-step forward & thunderous landing!
        const lRaw = Math.min(1.0, Math.max(0, (t - 0.45) / 0.85));
        state.leapP = lRaw * lRaw * (3 - 2 * lRaw);
        leapArcZ = (t > 0.45 && t < 1.30) ? Math.sin(lRaw * Math.PI) * 0.95 : 0;
        if (t >= 1.30 && t < 1.75) {
          const ct = (t - 1.30) / 0.45;
          impactSquash = Math.sin(ct * Math.PI) * (1.0 - ct * 0.5);
        }

        if (t >= 1.28 && !state.landBurstDone) {
          state.landBurstDone = true;
          for (let i = 0; i < KNIGHT_LAYOUT.length; i++) {
            const cfg = KNIGHT_LAYOUT[i];
            const lx = cfg.x - Math.sin(cfg.yaw) * cfg.leap;
            const ly = cfg.y + Math.cos(cfg.yaw) * cfg.leap;
            spawnSparks(lx, ly, 0.35, 0, 0, 1, 22, 8.0, 0.82);
          }
        }
        slamWaveMat.uniforms.uWave.value = t < 1.28 ? 0 : Math.min(1.0, (t - 1.28) / 1.25);
        groundRuneMat.uniforms.uWaveR.value = t < 1.28 ? 0 : Math.min(1.25, (t - 1.28) * 0.95);
        state.brazierLit = Math.min(1.0, Math.max(0, (t - 1.28) / 0.75));

        // Stage 2 (1.32 -> 2.95s): 6 Converging Beams -> Giant R=96m Dome Apex
        const beamHead = Math.min(1.0, Math.max(0, (t - 1.32) / 0.78));
        const beamFade = t < 1.32 ? 0 : (t < 2.25 ? 1.0 : Math.max(0, 1.0 - (t - 2.25) / 0.95));
        beamMat.uniforms.uTime.value = clock;
        beamMat.uniforms.uHead.value = beamHead;
        beamMat.uniforms.uFade.value = beamFade * visFade;
        for (let i = 0; i < beamMeshes.length; i++) beamMeshes[i].visible = beamFade > 0.01;

        if (t >= 2.08 && !state.apexBurstDone) {
          state.apexBurstDone = true;
          pushImpact(new THREE.Vector3(0, 0, 1), 1.0, clock);
          spawnSparks(DOME_OFF_X, DOME_OFF_Y, DOME_R, 0, 0, 1, 56, 16.0, 0.65);
        }
        state.cascade = Math.min(1.35, Math.max(0, (t - 2.08) / 1.85));
        state.sustain = Math.min(1.0, Math.max(state.sustain, (t - 2.15) / 1.8));

        if (t >= 4.2) {
          state.mode = 'active';
          for (let i = 0; i < beamMeshes.length; i++) beamMeshes[i].visible = false;
        }
      } else if (state.mode === 'active') {
        state.awake = 1.0;
        state.leapP = 1.0;
        state.cascade = 1.35;
        state.sustain = Math.min(1.0, state.sustain + dt * 1.2);
        state.brazierLit = Math.min(1.0, state.brazierLit + dt * 1.2);
        slamWaveMat.uniforms.uWave.value = 0;
        for (let i = 0; i < beamMeshes.length; i++) beamMeshes[i].visible = false;

        if (clock - state.lastSnowRipple > state.nextSnowDelay) {
          state.lastSnowRipple = clock;
          state.nextSnowDelay = 0.42 + Math.random() * 0.50;
          const az = Math.random() < 0.65 ? (-Math.PI * 0.5 + (Math.random() - 0.5) * 1.7) : (Math.random() * Math.PI * 2);
          const el = 0.30 + Math.random() * 0.72;
          const hx = Math.cos(el) * Math.cos(az), hy = Math.cos(el) * Math.sin(az), hz = Math.sin(el);
          pushImpact(new THREE.Vector3(hx, hy, hz), 0.46 + Math.random() * 0.16, clock);
          spawnSparks(DOME_OFF_X + hx * DOME_R, DOME_OFF_Y + hy * DOME_R, hz * DOME_R, hx, hy, hz, 5, 3.8, 0.35);
        }
      } else {
        // Dormant smooth fade-out (Finite Incantatem)
        state.awake = Math.max(0, state.awake - dt * 0.95);
        state.leapP = Math.max(0, state.leapP - dt * 0.95);
        state.sustain = Math.max(0, state.sustain - dt * 0.90);
        state.cascade = Math.max(0, state.cascade - dt * 1.15);
        state.brazierLit = Math.max(0, state.brazierLit - dt * 1.05);
        slamWaveMat.uniforms.uWave.value = 0;
        groundRuneMat.uniforms.uWaveR.value = 0;
        for (let i = 0; i < beamMeshes.length; i++) beamMeshes[i].visible = false;
      }

      // Position all 6 stone giants
      for (let i = 0; i < knightMeshes.length; i++) {
        const k = knightMeshes[i];
        const d = k.cfg.leap * state.leapP;
        k.mesh.position.set(k.cfg.x - Math.sin(k.cfg.yaw) * d, k.cfg.y + Math.cos(k.cfg.yaw) * d, leapArcZ);
      }
      if (knightMat) {
        knightMat.uniforms.uTime.value = clock;
        knightMat.uniforms.uAwake.value = state.awake;
        knightMat.uniforms.uImpactSquash.value = impactSquash;
        knightMat.uniforms.uVis.value = visFade;
      }

      slamWaveMat.uniforms.uVis.value = visFade;
      groundRuneMat.uniforms.uTime.value = clock;
      groundRuneMat.uniforms.uPower.value = state.sustain;
      groundRuneMat.uniforms.uVis.value = visFade;

      domeMat.uniforms.uTime.value = clock;
      domeMat.uniforms.uCascade.value = state.cascade;
      domeMat.uniforms.uSustain.value = state.sustain;
      domeMat.uniforms.uVis.value = visFade;

      brazierPedestalMat.uniforms.uLit.value = state.brazierLit;
      brazierPedestalMat.uniforms.uTime.value = clock;
      brazierFlameMat.uniforms.uLit.value = state.brazierLit * visFade;
      brazierFlameMat.uniforms.uTime.value = clock;
      brazierPoolMat.uniforms.uLit.value = state.brazierLit * visFade;
      brazierPoolMat.uniforms.uTime.value = clock;
      emberMat.uniforms.uLit.value = state.brazierLit * visFade;

      if (state.brazierLit > 0.02 && dt > 0) {
        for (let i = 0; i < EMBER_COUNT; i++) {
          eLife[i] += dt * (0.35 + (i % 5) * 0.06);
          if (eLife[i] >= 1.0) {
            eLife[i] = 0;
            const b = BRAZIER_OFFSETS[i % 4];
            ePos[i*3] = b[0]+(Math.random()-0.5)*0.45; ePos[i*3+1] = b[1]+(Math.random()-0.5)*0.45; ePos[i*3+2] = 1.92;
          } else {
            ePos[i*3] += (eVel[i*3]+Math.sin(clock*2.5+i)*0.22)*dt;
            ePos[i*3+1] += (eVel[i*3+1]+Math.cos(clock*2.1+i)*0.22)*dt;
            ePos[i*3+2] += eVel[i*3+2]*dt;
          }
        }
        ePosAttr.needsUpdate = true;
        eLifeAttr.needsUpdate = true;
      }

      let anySpark = false;
      if (dt > 0) {
        for (let i = 0; i < SPARK_COUNT; i++) {
          if (spLife[i] < 1.0) {
            anySpark = true;
            spLife[i] = Math.min(1.0, spLife[i] + dt * 0.9);
            spPos[i*3] += spVel[i*3]*dt; spPos[i*3+1] += spVel[i*3+1]*dt; spPos[i*3+2] += spVel[i*3+2]*dt;
            spVel[i*3] *= 0.96; spVel[i*3+1] *= 0.96; spVel[i*3+2] = spVel[i*3+2]*0.96 - 2.0*dt;
          }
        }
      }
      if (anySpark) {
        spPosAttr.needsUpdate = true; spLifeAttr.needsUpdate = true; spGoldAttr.needsUpdate = true;
      }

      return isNear(camPos);
    }

    return { isNear, triggerProtego, update };
  };
})();
