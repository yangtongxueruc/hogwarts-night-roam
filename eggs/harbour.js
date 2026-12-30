// ============================================================================
// 地下港口 · 三强争霸赛金蛋（湖底缓升仪式 + 水漩涡与悬空水珠 + 水下荧光鱼群 + 人鱼之歌）
// Strictly adheres to VFX_GUIDELINES.md:
// - Whitelist-only THREE classes (Object3D, BufferGeometry, BufferAttribute, ShaderMaterial)
// - Lazy init on first proximity (< 95m) to Underground Harbour (167.8, -15.6, 0.04)
// - Slow 5.5s damped multi-stage rising ceremony + soft 1 - exp(-x) Bloom rolloff
// ============================================================================
(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  window.HogwartsEggModules.createUndergroundHarbourEasterEgg = function (THREE, scene) {
    // Centered in the open water channel between the 2 moored boats (~11.2m ahead of camera)
    const CX = 167.8;
    const CY = -15.6;
    const CZ = 0.04;

    const root = new THREE.Object3D();
    root.position.set(CX, CY, CZ);
    root.visible = false;
    scene.add(root);

    // Stage aligns Y-UP local space to Z-UP world facing +X (toward player at 179 looking West)
    const stage = new THREE.Object3D();
    stage.rotation.order = 'ZYX';
    stage.rotation.x = Math.PI * 0.5;
    stage.rotation.z = Math.PI * 0.5;
    root.add(stage);

    let built = false;
    let eggRoot = null;
    const eggPetals = [];
    let coreOrb = null;
    let eggGoldMat = null;
    let coreMat = null;
    let waterRippleMat = null;
    let vortexMat = null;
    let vortexMesh = null;
    let songRibbonMat = null;
    let dropletMat = null;
    const droplets = [];
    let moteMat = null;
    let motePts = null;
    let mPos = null, mSeed = null, mPosAttr = null;
    const MOTE_COUNT = 220;

    // Cinematic timeline state (0.0 -> 1.0 over ~5.5s open; smooth reverse on dismiss)
    const state = {
      isOpen: false,
      timeline: 0,       // 0..1 linear progress
      eggY: -1.18,       // damped spring Y position
      eggVelY: 0,        // damped spring velocity for silky overshoot & settle!
      lastClock: 0,
    };

    function createEggFiligreeTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 512;
      const ctx = c.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 0, 512);
      bg.addColorStop(0.0, '#8d6522');
      bg.addColorStop(0.22, '#e3be68');
      bg.addColorStop(0.50, '#c8983a');
      bg.addColorStop(0.78, '#e8c776');
      bg.addColorStop(1.0, '#724f16');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 512);

      ctx.strokeStyle = 'rgba(72, 46, 10, 0.65)';
      ctx.lineWidth = 3.2;
      const step = 42.666;
      for (let x = -512; x < 1536; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 512, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 512, 0); ctx.lineTo(x, 512); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 244, 198, 0.45)';
      ctx.lineWidth = 1.4;
      for (let x = -512; x < 1536; x += step) {
        ctx.beginPath(); ctx.moveTo(x + 3, 0); ctx.lineTo(x + 515, 512); ctx.stroke();
      }

      [110, 256, 395].forEach((y, idx) => {
        ctx.fillStyle = 'rgba(65, 42, 8, 0.72)';
        ctx.fillRect(0, y - 10, 1024, 20);
        ctx.fillStyle = 'rgba(248, 222, 146, 0.85)';
        ctx.fillRect(0, y - 6, 1024, 12);
        for (let x = 16; x < 1024; x += 32) {
          ctx.beginPath();
          ctx.arc(x, y, idx === 1 ? 4.2 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#fff5cc';
          ctx.fill();
          ctx.strokeStyle = '#5a3a08';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      });

      for (let s = 0; s < 3; s++) {
        const sx = (s / 3) * 1024;
        ctx.fillStyle = 'rgba(58, 36, 6, 0.8)';
        ctx.fillRect(sx - 5, 0, 10, 512);
        ctx.fillStyle = 'rgba(255, 232, 162, 0.75)';
        ctx.fillRect(sx - 2, 0, 4, 512);
      }

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    function buildEggPetalGeo(azStart, azSpan, yHinge, H, Rmax) {
      const segU = 18, segV = 24;
      const positions = [], normals = [], uvs = [], indices = [];
      const eggR = (t) => Rmax * Math.sin(t * Math.PI) * (1.0 - 0.24 * t);
      for (let j = 0; j <= segV; j++) {
        const v = j / segV, t = 0.14 + v * 0.86;
        const y = t * H - yHinge, r = eggR(t);
        const dr = eggR(Math.min(1, t + 0.01)) - eggR(Math.max(0, t - 0.01));
        const dy = 0.02 * H, nl = Math.hypot(dy, dr) || 1;
        const nr = dy / nl, ny = -dr / nl;
        for (let i = 0; i <= segU; i++) {
          const u = i / segU, az = azStart + u * azSpan;
          const ca = Math.cos(az), sa = Math.sin(az);
          positions.push(ca * r, y, sa * r);
          normals.push(ca * nr, ny, sa * nr);
          uvs.push(((az / (Math.PI * 2)) % 1 + 1) % 1, t);
        }
      }
      for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
        const a = j * (segU + 1) + i;
        indices.push(a, a + segU + 1, a + 1, a + 1, a + segU + 1, a + segU + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      return g;
    }

    function buildEggBaseCupGeo(H, Rmax) {
      const segU = 32, segV = 8;
      const positions = [], normals = [], uvs = [], indices = [];
      const eggR = (t) => Rmax * Math.sin(t * Math.PI) * (1.0 - 0.24 * t);
      for (let j = 0; j <= segV; j++) {
        const t = (j / segV) * 0.16, y = t * H, r = eggR(t);
        const dr = eggR(t + 0.01) - eggR(Math.max(0, t - 0.01)), dy = 0.02 * H, nl = Math.hypot(dy, dr) || 1;
        for (let i = 0; i <= segU; i++) {
          const u = i / segU, az = u * Math.PI * 2;
          positions.push(Math.cos(az) * r, y, Math.sin(az) * r);
          normals.push(Math.cos(az) * (dy / nl), -dr / nl, Math.sin(az) * (dy / nl));
          uvs.push(u, t);
        }
      }
      for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
        const a = j * (segU + 1) + i;
        indices.push(a, a + segU + 1, a + 1, a + 1, a + segU + 1, a + segU + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      return g;
    }

    function buildWaterVortexGeo() {
      // Translucent hourglass water-vortex column lifting the Golden Egg out of the lake!
      const segU = 36, segV = 20;
      const positions = [], normals = [], uvs = [], indices = [];
      for (let j = 0; j <= segV; j++) {
        const v = j / segV; // 0 = water surface, 1 = beneath levitating egg
        const y = v * 1.18;
        const r = 1.45 * Math.pow(1.0 - v, 2.2) + 0.24 + 0.16 * v * v;
        for (let i = 0; i <= segU; i++) {
          const u = i / segU, a = u * Math.PI * 2;
          positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
          normals.push(Math.cos(a), 0.35, Math.sin(a));
          uvs.push(u, v);
        }
      }
      for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) {
        const a = j * (segU + 1) + i;
        indices.push(a, a + segU + 1, a + 1, a + 1, a + segU + 1, a + segU + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      return g;
    }

    function createSongRibbonTex() {
      const c = document.createElement('canvas');
      c.width = 2048; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0.0, 'rgba(140,230,255,0.0)');
      g.addColorStop(0.28, 'rgba(140,230,255,0.16)');
      g.addColorStop(0.50, 'rgba(220,248,255,0.30)');
      g.addColorStop(0.72, 'rgba(140,230,255,0.16)');
      g.addColorStop(1.0, 'rgba(140,230,255,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 2048, 128);

      const lyric = '✦  COME SEEK US WHERE OUR VOICES SOUND   ·   WE CANNOT SING ABOVE THE GROUND   ·   AN HOUR LONG YOU\'LL HAVE TO LOOK   ·   TO RECOVER WHAT WE TOOK  ';
      ctx.font = 'italic 30px "Georgia", "Times New Roman", serif';
      ctx.fillStyle = 'rgba(245, 252, 255, 0.96)';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(110, 225, 255, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fillText(lyric, 24, 64);

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    function buildHelixRibbon(turns, rStart, rEnd, yStart, yEnd, phase, halfH) {
      const segs = 90;
      const positions = [], uvs = [], indices = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = phase + u * Math.PI * 2 * turns;
        const r = rStart + (rEnd - rStart) * Math.pow(u, 0.85);
        const y = yStart + (yEnd - yStart) * u;
        const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
        positions.push(x, y - halfH, z, x, y + halfH, z);
        uvs.push(u, 0, u, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
      g.setIndex(indices);
      return new THREE.Mesh(g, songRibbonMat);
    }

    function buildAssets() {
      if (built) return;
      built = true;

      // 1. Real Black Lake Water Surface Overlay:
      //    - Underwater bioluminescent shoal of glowing silver-blue fish circling beneath the water!
      //    - Expanding cyan-aqua acoustic sound ripples + warm underwater golden core glow!
      waterRippleMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uCharge: { value: 0 }, uBloom: { value: 0 }, uVis: { value: 1 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          varying vec2 vUv; uniform float uTime, uCharge, uBloom, uVis;
          float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
          float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
          void main() {
            vec2 p = (vUv - 0.5) * 15.0;
            float r = length(p);
            float ang = atan(p.y, p.x);
            float w1 = noise(p * 1.3 + vec2(uTime * 0.2, -uTime * 0.14));
            float w2 = noise(p * 2.8 - vec2(uTime * 0.24, uTime * 0.18));
            float caustic = pow(clamp(1.0 - abs((w1 * 0.6 + w2 * 0.4) * 2.0 - 1.0), 0.0, 1.0), 4.0);

            // Underwater golden-turquoise glow beneath the submerged/risen Golden Egg
            float coreGlow = exp(-r * r / 12.0) * (0.14 + 0.46 * uCharge) * (0.72 + 0.58 * caustic);

            // Expanding concentric acoustic water ripples
            float wave = 0.0;
            for (int i = 0; i < 3; i++) {
              float ph = fract(uTime * 0.22 + float(i) * 0.333);
              float rad = ph * 7.2;
              wave += exp(-pow((r - rad) * 4.2, 2.0)) * (1.0 - ph) * smoothstep(0.0, 0.10, ph);
            }

            // Underwater circling bioluminescent Black Lake fish shoal (stays strictly IN the water!)
            float shoal = 0.0;
            for (int i = 0; i < 7; i++) {
              float fi = float(i);
              float orbitR = 1.65 + mod(fi * 0.73, 2.65) + 0.28 * sin(uTime * 0.7 + fi * 1.9);
              float speed = (0.38 + mod(fi * 0.17, 0.28)) * (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0);
              float fAng = fi * 0.92 + uTime * speed;
              vec2 fPos = vec2(cos(fAng), sin(fAng)) * orbitR;
              // Tangent & radial coordinates along fish swimming path for sleek teardrop silhouette + luminous tail!
              vec2 tang = vec2(-sin(fAng), cos(fAng)) * (speed >= 0.0 ? 1.0 : -1.0);
              vec2 norm = vec2(-tang.y, tang.x);
              vec2 d = p - fPos;
              float along = dot(d, tang);
              float across = dot(d, norm) - sin(along * 6.5 - uTime * 9.0 + fi) * 0.045 * smoothstep(0.1, -0.5, along);
              // Fish body + shimmering wake tail
              float body = exp(-pow(along * 2.6, 2.0) - pow(across * 9.5, 2.0));
              float tail = exp(-pow((along + 0.48) * 1.4, 2.0) - pow(across * 7.5, 2.0)) * smoothstep(0.05, -0.15, along) * 0.55;
              shoal += (body + tail);
            }

            float edgeFade = 1.0 - smoothstep(4.4, 7.4, r);
            float lum = (coreGlow + wave * 0.48 * uCharge + shoal * (0.28 + 0.72 * uBloom)) * edgeFade * uVis;
            if (lum < 0.004) discard;
            vec3 aqua = vec3(0.18, 0.78, 0.95);
            vec3 gold = vec3(1.0, 0.86, 0.46);
            vec3 fishCol = vec3(0.55, 0.95, 1.0);
            vec3 col = mix(aqua, gold, exp(-r * r / 2.6) * (0.65 * (0.4 + 0.6 * uCharge)) + wave * 0.22);
            col = mix(col, fishCol, clamp(shoal * 0.85, 0.0, 0.85));
            col = (1.0 - exp(-col * lum * 1.2)) * 0.76;
            gl_FragColor = vec4(col, clamp(lum * 0.74, 0.0, 0.74));
          }
        `,
      });
      const rippleMesh = new THREE.Mesh(new THREE.PlaneGeometry(15.0, 15.0), waterRippleMat);
      rippleMesh.rotation.x = -Math.PI * 0.5;
      rippleMesh.position.set(0, 0.05, 0);
      stage.add(rippleMesh);

      // 2. Translucent Rising Water-Vortex Column (cradles the Golden Egg as it breaks the surface!)
      vortexMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uVis: { value: 1 } },
        vertexShader: `
          varying vec2 vUv; varying vec3 vN, vV; uniform float uTime;
          void main() {
            vUv = uv;
            vec3 p = position;
            float twist = sin(uv.y * 10.0 - uTime * 4.5 + uv.x * 12.566) * 0.045 * (1.0 - uv.y * 0.5);
            p.x += normal.x * twist;
            p.z += normal.z * twist;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vN = normalize(normalMatrix * normal);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec2 vUv; varying vec3 vN, vV; uniform float uTime, uStrength, uVis;
          void main() {
            if (uStrength < 0.01 || uVis < 0.01) discard;
            float ndv = abs(dot(normalize(vN), normalize(vV)));
            float fresnel = pow(1.0 - ndv, 1.8);
            float swirl1 = pow(0.5 + 0.5 * sin(vUv.x * 18.849 + vUv.y * 14.0 - uTime * 4.8), 2.5);
            float swirl2 = pow(0.5 + 0.5 * sin(vUv.x * 12.566 - vUv.y * 10.0 - uTime * 3.4), 3.0);
            float vFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
            float lum = (fresnel * 0.55 + swirl1 * 0.42 + swirl2 * 0.25) * vFade * uStrength * uVis;
            if (lum < 0.004) discard;
            vec3 col = mix(vec3(0.28, 0.84, 0.98), vec3(0.95, 0.92, 0.72), swirl1 * 0.35 * vUv.y);
            col = (1.0 - exp(-col * lum * 1.15)) * 0.72;
            gl_FragColor = vec4(col, clamp(lum * 0.64, 0.0, 0.64));
          }
        `,
      });
      vortexMesh = new THREE.Mesh(buildWaterVortexGeo(), vortexMat);
      vortexMesh.position.set(0, 0.04, 0);
      stage.add(vortexMesh);

      // 3. Triwizard Golden Egg (3 Hinged Filigree Petals + Pearl-Aqua Song Core)
      const eggTex = createEggFiligreeTexture();
      eggGoldMat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uMap: { value: eggTex }, uOpen: { value: 0 }, uTime: { value: 0 } },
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
          varying vec2 vUv; varying vec3 vNorm, vView;
          uniform sampler2D uMap; uniform float uOpen, uTime;
          void main() {
            vec3 base = texture2D(uMap, vUv).rgb;
            vec3 N = normalize(vNorm), V = normalize(vView);
            bool isInside = !gl_FrontFacing;
            if (isInside) N = -N;
            vec3 keyDir = normalize(vec3(0.45, 0.72, 0.52));
            vec3 aquaDir = normalize(vec3(0.0, -0.8, 0.4));
            float ndl = max(dot(N, keyDir), 0.0);
            float spec = pow(max(dot(N, normalize(keyDir + V)), 0.0), 32.0);
            float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.5);
            vec3 col = base * (0.38 + 0.80 * ndl) + vec3(1.0, 0.92, 0.68) * spec * 0.68;
            col += vec3(0.24, 0.82, 0.95) * (max(dot(N, aquaDir), 0.0) * 0.32 + fresnel * 0.35) * (0.32 + 0.65 * uOpen);
            if (isInside) {
              col = mix(col, vec3(0.62, 0.92, 1.0) * 0.75 + vec3(1.0, 0.80, 0.36) * 0.32, 0.45 * uOpen);
            }
            col = min(col, vec3(0.86));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });

      const H = 0.92, Rmax = 0.35, yHinge = 0.22;
      eggRoot = new THREE.Object3D();
      eggRoot.position.set(0, -1.18, 0);
      stage.add(eggRoot);
      eggRoot.add(new THREE.Mesh(buildEggBaseCupGeo(H, Rmax), eggGoldMat));

      for (let k = 0; k < 3; k++) {
        const pivot = new THREE.Object3D();
        pivot.position.set(0, yHinge, 0);
        pivot.rotation.y = (k * Math.PI * 2) / 3;
        const mesh = new THREE.Mesh(buildEggPetalGeo(-Math.PI / 3, (Math.PI * 2) / 3, yHinge, H, Rmax), eggGoldMat);
        pivot.add(mesh);
        eggRoot.add(pivot);
        eggPetals.push(mesh);
      }

      coreMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uOpen: { value: 0 } },
        vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `
          varying vec3 vN, vV; uniform float uTime, uOpen;
          void main() {
            if (uOpen < 0.02) discard;
            float ndv = abs(dot(normalize(vN), normalize(vV)));
            float pulse = 0.82 + 0.18 * sin(uTime * 3.4);
            float glow = (pow(ndv, 1.6) * 0.82 + pow(1.0 - ndv, 2.0) * 0.42) * uOpen * pulse;
            vec3 col = mix(vec3(0.28, 0.88, 1.0), vec3(1.0, 0.90, 0.62), pow(ndv, 2.2));
            col = (1.0 - exp(-col * glow * 1.25)) * 0.78;
            gl_FragColor = vec4(col, clamp(glow * 0.76, 0.0, 0.76));
          }
        `,
      });
      coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), coreMat);
      coreOrb.position.set(0, 0.45, 0);
      eggRoot.add(coreOrb);

      // 4. Levitating Orbiting Water Droplets (14 crystal-clear liquid orbs orbiting the risen Golden Egg!)
      dropletMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uAlpha: { value: 0 }, uVis: { value: 1 } },
        vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `
          varying vec3 vN, vV; uniform float uAlpha, uVis;
          void main() {
            if (uAlpha < 0.01 || uVis < 0.01) discard;
            float ndv = abs(dot(normalize(vN), normalize(vV)));
            float rim = pow(1.0 - ndv, 1.8) * 0.95 + pow(ndv, 6.0) * 0.85;
            vec3 col = mix(vec3(0.45, 0.90, 1.0), vec3(1.0, 0.94, 0.76), pow(ndv, 4.0));
            gl_FragColor = vec4(col * rim * 0.78, clamp(rim * uAlpha * uVis * 0.82, 0.0, 0.82));
          }
        `,
      });
      const dropGeo = new THREE.SphereGeometry(0.055, 10, 8);
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(dropGeo, dropletMat);
        const sc = 0.55 + (i % 4) * 0.28;
        m.scale.set(sc, sc * 1.18, sc);
        stage.add(m);
        droplets.push({
          mesh: m,
          r: 0.62 + (i % 5) * 0.19,
          yOff: -0.10 + (i / 14) * 1.15,
          speed: (0.45 + (i % 3) * 0.18) * (i % 2 === 0 ? 1 : -1),
          ph: (i / 14) * Math.PI * 2,
        });
      }

      // 5. Merpeople's Song Spiraling Lyric Ribbons
      songRibbonMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uTex: { value: createSongRibbonTex() }, uTime: { value: 0 }, uOpen: { value: 0 }, uVis: { value: 1 } },
        vertexShader: `
          varying vec2 vUv; uniform float uTime;
          void main() {
            vUv = uv; vec3 p = position;
            p.y += sin(uv.x * 12.0 - uTime * 2.2) * 0.07 * sin(uv.x * 3.14159);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv; uniform sampler2D uTex; uniform float uTime, uOpen, uVis;
          void main() {
            if (uOpen < 0.02 || uVis < 0.01) discard;
            vec2 uv = vec2(fract(vUv.x * 1.4 - uTime * 0.085), vUv.y);
            vec4 s = texture2D(uTex, uv);
            float ends = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
            float lum = s.a * ends * uOpen * uVis;
            if (lum < 0.005) discard;
            vec3 col = mix(vec3(0.45, 0.90, 1.0), vec3(1.0, 0.92, 0.68), 0.25 + 0.25 * sin(vUv.x * 8.0 - uTime * 1.5));
            col = (1.0 - exp(-col * lum * 1.2)) * 0.76;
            gl_FragColor = vec4(col, clamp(lum * 0.72, 0.0, 0.72));
          }
        `,
      });
      stage.add(buildHelixRibbon(1.55, 0.38, 2.85, 1.35, 4.15, 0.0, 0.21));
      stage.add(buildHelixRibbon(1.25, 0.32, 2.20, 1.48, 3.55, Math.PI, 0.16));

      // 6. Rising Bubbles & Musical Water-Mist Stardust
      mPos = new Float32Array(MOTE_COUNT * 3);
      mSeed = new Float32Array(MOTE_COUNT);
      for (let i = 0; i < MOTE_COUNT; i++) {
        const a = Math.random() * Math.PI * 2, r = 0.15 + Math.random() * 3.6;
        mPos[i * 3] = Math.cos(a) * r;
        mPos[i * 3 + 1] = Math.random() * 4.2;
        mPos[i * 3 + 2] = Math.sin(a) * r - 0.6;
        mSeed[i] = Math.random();
      }
      const moteGeo = new THREE.BufferGeometry();
      mPosAttr = new THREE.BufferAttribute(mPos, 3);
      moteGeo.setAttribute('position', mPosAttr);
      moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(mSeed, 1));
      moteMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uOpen: { value: 0 }, uVis: { value: 1 } },
        vertexShader: `
          attribute float aSeed; varying float vA, vSeed; uniform float uOpen, uVis;
          void main() {
            vSeed = aSeed;
            float hFade = smoothstep(0.0, 0.45, position.y) * (1.0 - smoothstep(2.9, 4.3, position.y));
            vA = hFade * (0.20 + 0.65 * uOpen) * uVis;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp((16.0 + aSeed * 18.0) / max(-mv.z, 1.0), 1.6, 5.0);
          }
        `,
        fragmentShader: `
          varying float vA, vSeed;
          void main() {
            float a = (1.0 - smoothstep(0.05, 0.5, length(gl_PointCoord - 0.5))) * vA;
            if (a < 0.01) discard;
            vec3 col = mix(vec3(0.36, 0.90, 1.0), vec3(1.0, 0.90, 0.60), step(0.68, vSeed));
            gl_FragColor = vec4(col * a * 0.78, a * 0.78);
          }
        `,
      });
      motePts = new THREE.Points(moteGeo, moteMat);
      stage.add(motePts);
    }

    function isNear(camPos) {
      if (!camPos) return false;
      if (camPos.z > 18.0) return false;
      const dx = camPos.x - CX, dy = camPos.y - CY;
      return (dx * dx + dy * dy) < 28.0 * 28.0;
    }

    function triggerSong() {
      buildAssets();
      state.isOpen = !state.isOpen;
      return state.isOpen;
    }

    function update(clock, camPos, reflecting, enabled) {
      if (!enabled) {
        root.visible = false;
        return false;
      }

      const dist = Math.hypot(camPos.x - CX, camPos.y - CY, camPos.z - CZ);
      if (dist > 95.0) {
        root.visible = false;
        state.lastClock = clock;
        return false;
      }

      buildAssets();
      root.visible = true;
      if (motePts) motePts.visible = !reflecting;
      if (reflecting) return false;

      const dt = Math.min(Math.max(clock - state.lastClock, 0), 0.05);
      state.lastClock = clock;
      const visFade = dist < 65.0 ? 1.0 : Math.max(0.0, 1.0 - (dist - 65.0) / 30.0);

      // Slow, ceremonial 5.5-second timeline (0.0 -> 1.0 at 0.18/s; dismiss slightly faster at 0.34/s)
      if (state.isOpen) {
        state.timeline = Math.min(1.0, state.timeline + dt * 0.185);
      } else {
        state.timeline = Math.max(0.0, state.timeline - dt * 0.34);
      }
      const tl = state.timeline;

      // Stage 1 (tl 0.00 -> 0.22): Underwater charge & water vortex swirl begins
      const chargeP = Math.min(1.0, tl / 0.25);
      // Stage 2 (tl 0.18 -> 0.65): Golden Egg slowly rises out of Black Lake with critically-underdamped spring settle!
      const riseRaw = Math.min(1.0, Math.max(0.0, (tl - 0.18) / 0.46));
      const riseEase = riseRaw * riseRaw * (3 - 2 * riseRaw);
      const targetY = -1.18 + riseEase * 2.18; // -1.18m submerged -> +1.00m hovering!
      // Spring-damper physics on eggY for silky buoyant overshoot & damped hover!
      const kSpring = 11.0, cDamp = 4.6;
      const acc = (targetY - state.eggY) * kSpring - state.eggVelY * cDamp;
      state.eggVelY += acc * dt;
      state.eggY += state.eggVelY * dt;

      // Stage 3 (tl 0.62 -> 1.00): Petals slowly bloom into a golden lotus, song ribbons & underwater fish awaken!
      const bloomRaw = Math.min(1.0, Math.max(0.0, (tl - 0.62) / 0.38));
      const bloomP = bloomRaw * bloomRaw * (3 - 2 * bloomRaw);

      eggRoot.visible = state.eggY > -1.08;
      eggRoot.position.y = state.eggY + Math.sin(clock * 1.25) * 0.045 * riseEase;
      eggRoot.rotation.y = clock * (0.14 + 0.14 * bloomP);
      const bloomAngle = bloomP * 0.96;
      for (let i = 0; i < eggPetals.length; i++) {
        eggPetals[i].rotation.z = -bloomAngle;
      }
      coreOrb.scale.setScalar(0.25 + 0.78 * bloomP);

      // Water vortex peaks during emergence & stays as a gentle glowing pedestal swirl!
      const vortexStr = chargeP * (0.38 + 0.62 * Math.sin(riseEase * Math.PI)) + bloomP * 0.28;
      vortexMesh.visible = vortexStr > 0.02;
      vortexMesh.scale.set(1.0, Math.max(0.15, (state.eggY + 1.18) / 2.18), 1.0);
      vortexMat.uniforms.uTime.value = clock;
      vortexMat.uniforms.uStrength.value = Math.min(1.0, vortexStr);
      vortexMat.uniforms.uVis.value = visFade;

      // Orbiting crystal water droplets lifted with the egg
      const dropAlpha = Math.min(1.0, Math.max(0.0, (tl - 0.32) / 0.35));
      dropletMat.uniforms.uAlpha.value = dropAlpha;
      dropletMat.uniforms.uVis.value = visFade;
      for (let i = 0; i < droplets.length; i++) {
        const d = droplets[i];
        d.mesh.visible = dropAlpha > 0.02;
        if (d.mesh.visible) {
          const a = d.ph + clock * d.speed;
          const rNow = d.r * (0.55 + 0.45 * bloomP);
          d.mesh.position.set(
            Math.cos(a) * rNow,
            Math.max(0.12, eggRoot.position.y + d.yOff + Math.sin(clock * 1.8 + d.ph) * 0.08),
            Math.sin(a) * rNow
          );
        }
      }

      waterRippleMat.uniforms.uTime.value = clock;
      waterRippleMat.uniforms.uCharge.value = chargeP;
      waterRippleMat.uniforms.uBloom.value = bloomP;
      waterRippleMat.uniforms.uVis.value = visFade;
      eggGoldMat.uniforms.uTime.value = clock;
      eggGoldMat.uniforms.uOpen.value = bloomP;
      coreMat.uniforms.uTime.value = clock;
      coreMat.uniforms.uOpen.value = bloomP;
      songRibbonMat.uniforms.uTime.value = clock;
      songRibbonMat.uniforms.uOpen.value = bloomP;
      songRibbonMat.uniforms.uVis.value = visFade;
      moteMat.uniforms.uOpen.value = Math.max(chargeP * 0.45, bloomP);
      moteMat.uniforms.uVis.value = visFade;

      if (dt > 0) {
        for (let i = 0; i < MOTE_COUNT; i++) {
          mPos[i * 3] += Math.sin(clock * 0.9 + mSeed[i] * 25.0) * 0.18 * dt;
          mPos[i * 3 + 1] += (0.24 + mSeed[i] * 0.36) * dt;
          if (mPos[i * 3 + 1] > 4.3) mPos[i * 3 + 1] = 0.05;
        }
        mPosAttr.needsUpdate = true;
      }

      return isNear(camPos);
    }

    return { isNear, triggerSong, update };
  };
})();
