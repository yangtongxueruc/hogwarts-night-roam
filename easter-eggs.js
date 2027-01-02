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

  // ---------------------------------------------------------------------------
  // 1. 大礼堂 · 悬浮烛海（刚体级绑定原版蜡烛蜡身 kind 170 + 烛焰 kind 174..179 + 辉光精灵 sa.flames）
  // ---------------------------------------------------------------------------
  function createGreatHallEasterEgg(THREE, scene, shader, chunks, flames, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_GreatHall';
    const rand = mulberry32(19910901);

    uniforms.candleFloat = { value: 1.0 };
    uniforms.leviosaBoost = { value: 0.0 };

    const anchors = [];
    const cellSize = 0.5;
    const grid = new Map();
    const cellKey = (ix, iy) => `${ix},${iy}`;

    if (flames && flames.geometry && flames.geometry.attributes.position) {
      const fPos = flames.geometry.attributes.position;
      const fCandle = new Float32Array(fPos.count * 2);

      for (let i = 0; i < fPos.count; i++) {
        const x = fPos.getX(i);
        const y = fPos.getY(i);
        const z = fPos.getZ(i);
        if (x > 78.0 && x < 102.0 && y < -74.0 && y > -142.0 && z > 60.5 && z < 75.5) {
          const phase = rand() * Math.PI * 2;
          const speed = 0.72 + rand() * 0.44;
          fCandle[i * 2] = phase;
          fCandle[i * 2 + 1] = speed;

          const anchor = { x, y, z, phase, speed };
          anchors.push(anchor);
          const ix = Math.floor(x / cellSize);
          const iy = Math.floor(y / cellSize);
          const k = cellKey(ix, iy);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(anchor);
        }
      }

      flames.geometry.setAttribute('aCandle', new THREE.Float32BufferAttribute(fCandle, 2));
      if (flames.material && typeof flames.material.vertexShader === 'string') {
        flames.material.uniforms.candleFloat = uniforms.candleFloat;
        flames.material.uniforms.leviosaBoost = uniforms.leviosaBoost;
        flames.material.vertexShader =
          'attribute vec2 aCandle;\nuniform float candleFloat;\nuniform float leviosaBoost;\n' +
          flames.material.vertexShader.replace(
            'vec4 eye=viewMatrix*vec4(position,1.);',
            `vec3 fp=position;
    if(candleFloat>0.01&&aCandle.y>0.0){
      float wave=sin(clock*aCandle.y+aCandle.x)*0.24*candleFloat;
      float lift=leviosaBoost*(0.55+0.45*sin(clock*2.8+aCandle.x))*0.85;
      fp.z+=wave+lift;
    }
    vec4 eye=viewMatrix*vec4(fp,1.);`
          );
        flames.material.needsUpdate = true;
      }
    }

    function findAnchor(x, y, z) {
      const ix = Math.floor(x / cellSize);
      const iy = Math.floor(y / cellSize);
      let best = null;
      let bestScore = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const list = grid.get(cellKey(ix + dx, iy + dy));
          if (!list) continue;
          for (let j = 0; j < list.length; j++) {
            const a = list[j];
            const dxy2 = (x - a.x) * (x - a.x) + (y - a.y) * (y - a.y);
            if (dxy2 > 0.04) continue;
            const dz = a.z - z;
            if (dz < -0.25 || dz > 1.85) continue;
            const score = dxy2 * 40.0 + Math.abs(dz - 0.35);
            if (score < bestScore) {
              bestScore = score;
              best = a;
            }
          }
        }
      }
      return best;
    }

    if (Array.isArray(chunks) && anchors.length > 0) {
      for (const mesh of chunks) {
        const geo = mesh.geometry;
        if (!geo || !geo.boundingBox || !geo.attributes.position || !geo.attributes.kind) continue;
        const { min, max } = geo.boundingBox;
        if (max.x < 78 || min.x > 102 || max.y < -142 || min.y > -74 || max.z < 60 || min.z > 76) continue;

        const pos = geo.attributes.position;
        const kind = geo.attributes.kind;
        let hasCandle = false;
        const aCandle = new Float32Array(pos.count * 2);

        for (let i = 0; i < pos.count; i++) {
          const k = kind.getX(i);
          if (k !== 170 && (k < 174 || k > 179)) continue;
          const x = pos.getX(i);
          const y = pos.getY(i);
          const z = pos.getZ(i);
          if (x <= 78.0 || x >= 102.0 || y >= -74.0 || y <= -142.0 || z <= 59.5 || z >= 75.5) continue;
          const anchor = findAnchor(x, y, z);
          if (anchor) {
            aCandle[i * 2] = anchor.phase;
            aCandle[i * 2 + 1] = anchor.speed;
            hasCandle = true;
          }
        }

        if (hasCandle) {
          geo.setAttribute('aCandle', new THREE.Float32BufferAttribute(aCandle, 2));
        }
      }
    }

    if (shader && typeof shader.vertexShader === 'string') {
      shader.uniforms.candleFloat = uniforms.candleFloat;
      shader.uniforms.leviosaBoost = uniforms.leviosaBoost;
      shader.vertexShader =
        'attribute vec2 aCandle;\nuniform float clock;\nuniform float candleFloat;\nuniform float leviosaBoost;\n' +
        shader.vertexShader.replace(
          'p=position;',
          `p=position;
if(candleFloat>0.01&&aCandle.y>0.0){
 float wave=sin(clock*aCandle.y+aCandle.x)*0.24*candleFloat;
 float lift=leviosaBoost*(0.55+0.45*sin(clock*2.8+aCandle.x))*0.85;
 p.z+=wave+lift;
}`
        );
      shader.needsUpdate = true;
    }

    const DUST_COUNT = 140;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustSeed = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPos[i * 3] = 79.0 + rand() * 22.0;
      dustPos[i * 3 + 1] = -76.0 - rand() * 62.0;
      dustPos[i * 3 + 2] = 58.0 + rand() * 16.0;
      dustSeed[i * 3] = rand() * Math.PI * 2;
      dustSeed[i * 3 + 1] = 0.4 + rand() * 0.9;
      dustSeed[i * 3 + 2] = 0.45 + rand() * 0.85;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(dustSeed, 3));

    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        pixels: uniforms.pixels,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float clock;
        uniform float pixels;
        varying float vAlpha;
        void main() {
          float ph = aSeed.x;
          float sp = aSeed.y;
          float sz = aSeed.z;
          vec3 p = position;
          p.x += sin(clock * 0.25 * sp + ph) * 0.6;
          p.y += cos(clock * 0.21 * sp + ph * 1.4) * 0.6;
          p.z += sin(clock * 0.35 * sp + ph * 2.1) * 0.4;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = max(1.0, -mv.z);
          vAlpha = (0.16 + 0.32 * pow(0.5 + 0.5 * sin(clock * 1.8 * sp + ph * 3.0), 2.0)) * smoothstep(50.0, 10.0, dist);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.030 * sz / dist, 1.2, 6.0);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float m = exp(-r2 * 24.0);
          if (m < 0.02) discard;
          gl_FragColor = vec4(vec3(1.12, 0.86, 0.44), m * vAlpha);
        }
      `,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    dustPoints.renderOrder = 3;
    group.add(dustPoints);

    scene.add(group);

    return {
      group,
      isInside(camPos) {
        return (
          camPos.x > 72 && camPos.x < 108 &&
          camPos.y < -66 && camPos.y > -148 &&
          camPos.z > 52 && camPos.z < 88
        );
      },
      update(clock, camPos, reflecting, enabled) {
        uniforms.candleFloat.value = enabled ? 1.0 : 0.0;
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const near =
          camPos.x > 64 && camPos.x < 116 &&
          camPos.y < -45 && camPos.y > -156 &&
          camPos.z > 48 && camPos.z < 96;
        group.visible = near;
        return this.isInside(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 2. 天文塔 · 霍格沃茨极光与随机流星雨
  // ---------------------------------------------------------------------------
  function createAstronomyAuroraEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_Aurora';
    const rand = mulberry32(20250621);

    const auroraIntensity = { value: 0.52 };

    function buildRibbonGeometry(radius, azStartDeg, azEndDeg, zLow, zHigh, waveFreq, waveAmp, seed) {
      const segU = 96;
      const segV = 18;
      const positions = new Float32Array((segU + 1) * (segV + 1) * 3);
      const uvs = new Float32Array((segU + 1) * (segV + 1) * 2);
      const indices = [];

      const az0 = (azStartDeg * Math.PI) / 180;
      const az1 = (azEndDeg * Math.PI) / 180;

      let ptr = 0;
      let uvPtr = 0;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const az = az0 + (az1 - az0) * u;
        const rWave =
          radius +
          Math.sin(u * Math.PI * waveFreq + seed) * waveAmp +
          Math.cos(u * Math.PI * (waveFreq * 1.9) + seed * 2.1) * (waveAmp * 0.45);
        const archZ = Math.sin(u * Math.PI) * 190;
        for (let iv = 0; iv <= segV; iv++) {
          const v = iv / segV;
          const r = rWave - v * 120;
          const x = Math.sin(az) * r;
          const y = Math.cos(az) * r;
          const z = zLow + (zHigh - zLow) * v + archZ;
          positions[ptr++] = x;
          positions[ptr++] = y;
          positions[ptr++] = z;
          uvs[uvPtr++] = u;
          uvs[uvPtr++] = v;
        }
      }

      for (let iu = 0; iu < segU; iu++) {
        for (let iv = 0; iv < segV; iv++) {
          const a = iu * (segV + 1) + iv;
          const b = (iu + 1) * (segV + 1) + iv;
          const c = (iu + 1) * (segV + 1) + (iv + 1);
          const d = iu * (segV + 1) + (iv + 1);
          indices.push(a, b, d, b, c, d);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      return geo;
    }

    function createAuroraMaterial(hueShift, speed, opacityScale) {
      return new THREE.ShaderMaterial({
        uniforms: {
          clock: uniforms.clock,
          intensity: auroraIntensity,
          hueShift: { value: hueShift },
          speed: { value: speed },
          opacityScale: { value: opacityScale },
        },
        side: THREE.DoubleSide,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float clock;
          uniform float speed;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float sway = sin(uv.x * 9.0 + clock * 0.22 * speed) * 48.0
                       + cos(uv.x * 17.0 - clock * 0.16 * speed) * 24.0;
            vec2 radial = normalize(p.xy);
            p.xy += radial * sway * (0.35 + 0.65 * uv.y);
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float clock;
          uniform float intensity;
          uniform float hueShift;
          uniform float speed;
          uniform float opacityScale;
          varying vec2 vUv;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }

          void main() {
            float t = clock * 0.16 * speed;
            float u = vUv.x;
            float v = vUv.y;

            float fold = sin(u * 9.0 + t * 1.1) * 0.55 + sin(u * 19.0 - t * 0.85) * 0.30;
            float streak1 = noise(vec2(u * 38.0 + t * 0.45 + fold * 1.1, v * 0.9 - t * 0.10));
            float streak2 = noise(vec2(u * 88.0 - t * 0.65 + fold * 0.6, v * 1.3 + t * 0.08));
            float ribbonWave = 0.45 + 0.55 * sin(u * 12.0 - t * 0.75 + fold * 1.6);
            float rawCurtain = clamp(streak1 * 0.62 + streak2 * 0.48, 0.0, 1.0);
            float curtain = pow(rawCurtain, 1.35) * (0.45 + 0.55 * ribbonWave);

            float vFade = smoothstep(0.0, 0.16, v) * pow(1.0 - smoothstep(0.18, 1.0, v), 1.25);
            float hFade = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);

            vec3 cLow = mix(vec3(0.12, 0.88, 0.58), vec3(0.14, 0.78, 0.88), hueShift);
            vec3 cMid = vec3(0.14, 0.58, 0.92);
            vec3 cTop = vec3(0.58, 0.25, 0.88);
            vec3 col = mix(cLow, cMid, smoothstep(0.12, 0.48, v));
            col = mix(col, cTop, smoothstep(0.42, 0.86, v));

            float lowerArc = exp(-pow((v - 0.16) * 5.4, 2.0)) * 0.22;
            float strength = (curtain * 0.85 + lowerArc * (0.38 + 0.62 * curtain)) * vFade * hFade * intensity * opacityScale;
            float alpha = clamp(1.0 - exp(-strength * 1.32), 0.0, 0.56);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col * alpha * 1.12, alpha);
          }
        `,
      });
    }

    const ribbons = [
      { geo: buildRibbonGeometry(2750, 62, 215, 255, 1180, 3.0, 240, 0.4), mat: createAuroraMaterial(0.0, 1.0, 0.70) },
      { geo: buildRibbonGeometry(3050, 80, 245, 360, 1460, 2.5, 300, 2.1), mat: createAuroraMaterial(0.40, 0.80, 0.56) },
      { geo: buildRibbonGeometry(2450, 30, 175, 320, 1320, 3.5, 200, 4.7), mat: createAuroraMaterial(0.20, 1.15, 0.45) },
    ];
    for (const r of ribbons) {
      const m = new THREE.Mesh(r.geo, r.mat);
      m.frustumCulled = false;
      m.renderOrder = 95;
      group.add(m);
    }

    const METEOR_COUNT = 22;
    const mPos = new Float32Array(METEOR_COUNT * 6 * 3);
    const mUv = new Float32Array(METEOR_COUNT * 6 * 2);
    const mMeta = new Float32Array(METEOR_COUNT * 6 * 4);
    const mDir = new Float32Array(METEOR_COUNT * 6 * 3);

    const tmpStart = new THREE.Vector3();
    const tmpVel = new THREE.Vector3();
    const tmpSide = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 0, 1);

    for (let i = 0; i < METEOR_COUNT; i++) {
      const az = ((65 + rand() * 175) * Math.PI) / 180;
      const elev = ((11 + rand() * 34) * Math.PI) / 180;
      const dist = 2400 + rand() * 900;
      tmpStart.set(
        Math.sin(az) * Math.cos(elev) * dist,
        Math.cos(az) * Math.cos(elev) * dist,
        Math.sin(elev) * dist + 140
      );

      const tangent = new THREE.Vector3(Math.cos(az), -Math.sin(az), 0);
      const streakDir = tangent
        .multiplyScalar((rand() > 0.4 ? 1 : -1) * (0.65 + rand() * 0.45))
        .addScaledVector(upVec, -(0.28 + rand() * 0.52))
        .normalize();
      tmpVel.copy(streakDir);
      tmpSide.crossVectors(tmpStart, streakDir).normalize();

      const length = 180 + rand() * 220;
      const width = 5.0 + rand() * 4.0;
      const period = 7.5 + rand() * 9.5;
      const offset = rand() * period;
      const travelDist = 780 + rand() * 720;
      const seedId = i * 13.37 + rand() * 7.0;

      const quadVerts = [
        [0, -1], [1, -1], [1, 1],
        [0, -1], [1, 1], [0, 1],
      ];

      for (let v = 0; v < 6; v++) {
        const idx = i * 6 + v;
        const along = quadVerts[v][0];
        const across = quadVerts[v][1];
        mPos[idx * 3] = tmpStart.x + tmpVel.x * along * length + tmpSide.x * across * width;
        mPos[idx * 3 + 1] = tmpStart.y + tmpVel.y * along * length + tmpSide.y * across * width;
        mPos[idx * 3 + 2] = tmpStart.z + tmpVel.z * along * length + tmpSide.z * across * width;

        mUv[idx * 2] = along;
        mUv[idx * 2 + 1] = across * 0.5 + 0.5;

        mMeta[idx * 4] = period;
        mMeta[idx * 4 + 1] = offset;
        mMeta[idx * 4 + 2] = travelDist;
        mMeta[idx * 4 + 3] = seedId;

        mDir[idx * 3] = tmpVel.x;
        mDir[idx * 3 + 1] = tmpVel.y;
        mDir[idx * 3 + 2] = tmpVel.z;
      }
    }

    const meteorGeo = new THREE.BufferGeometry();
    meteorGeo.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    meteorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(mUv, 2));
    meteorGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(mMeta, 4));
    meteorGeo.setAttribute('aDir', new THREE.Float32BufferAttribute(mDir, 3));

    const meteorMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        intensity: auroraIntensity,
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aMeta;
        attribute vec3 aDir;
        uniform float clock;
        varying vec2 vUv;
        varying float vLife;
        varying float vBright;

        float hash11(float p) {
          p = fract(p * 0.1031);
          p *= p + 33.33;
          p *= p + p;
          return fract(p);
        }

        void main() {
          vUv = uv;
          float period = aMeta.x;
          float rawTime = clock + aMeta.y;
          float cycle = floor(rawTime / period);
          float h1 = hash11(cycle * 17.3 + aMeta.w);
          float h2 = hash11(cycle * 31.7 + aMeta.w * 2.1);
          float h3 = hash11(cycle * 53.1 + aMeta.w * 3.7);
          float h4 = hash11(cycle * 71.9 + aMeta.w * 1.3);

          float delay = h1 * max(0.5, period - 1.6);
          float duration = 0.72 + h2 * 0.78;
          float phase = mod(rawTime, period) - delay;
          float isVisible = step(0.38, h4) * step(0.0, phase) * step(phase, duration);
          float t = clamp(phase / duration, 0.0, 1.0);
          vLife = isVisible * sin(t * 3.14159265);
          vBright = 0.65 + h3 * 0.65;

          float rotAng = (h2 - 0.5) * 1.35;
          float cs = cos(rotAng);
          float sn = sin(rotAng);
          vec3 baseP = vec3(
            position.x * cs - position.y * sn,
            position.x * sn + position.y * cs,
            position.z + (h3 - 0.5) * 320.0
          );
          vec3 rotDir = vec3(
            aDir.x * cs - aDir.y * sn,
            aDir.x * sn + aDir.y * cs,
            aDir.z
          );
          vec3 p = baseP + rotDir * (t * aMeta.z * (0.75 + 0.5 * h1));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float intensity;
        varying vec2 vUv;
        varying float vLife;
        varying float vBright;
        void main() {
          if (vLife <= 0.005) discard;
          float tail = pow(vUv.x, 3.2);
          float crossDist = abs(vUv.y - 0.5) * 2.0;
          float widthMask = exp(-crossDist * crossDist * (6.0 + (1.0 - vUv.x) * 8.0));
          float headGlow = exp(-pow((1.0 - vUv.x) * 8.0, 2.0)) * exp(-crossDist * crossDist * 5.0);
          vec3 col = mix(vec3(0.45, 0.85, 1.0), vec3(1.5, 1.65, 1.8), smoothstep(0.65, 1.0, vUv.x));
          float alpha = (tail * widthMask * 0.9 + headGlow * 1.1) * vLife * vBright * clamp(intensity * 1.2, 0.35, 1.2);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    const meteorMesh = new THREE.Mesh(meteorGeo, meteorMat);
    meteorMesh.frustumCulled = false;
    meteorMesh.renderOrder = 96;
    group.add(meteorMesh);

    scene.add(group);

    return {
      group,
      isAtAstronomyTower(camPos) {
        return Math.hypot(camPos.x + 102.17, camPos.y + 10.495, camPos.z - 143.53) < 38;
      },
      update(clock, camPos, reflecting, enabled) {
        group.visible = enabled;
        if (!enabled) return false;
        const atTower = this.isAtAstronomyTower(camPos);
        const target = atTower ? 1.05 : camPos.z > 105 ? 0.80 : 0.52;
        auroraIntensity.value += (target - auroraIntensity.value) * 0.14;
        return atTower && !reflecting;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. 共享 3D 骨骼奔跑牡鹿守护神引擎 (加载 assets/stag_gallop.gz)
  //    同时驱动：① 黑湖 / 湖畔船屋常驻踏水奔跑牡鹿 + 实时倒影  ② 按 P 键呼神护卫召唤牡鹿跃出！
  // ---------------------------------------------------------------------------
  function createPatronusStagShader(THREE, uniforms, isAntlers, opacityUniform) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.clock,
        uBoost: { value: isAntlers ? 1.85 : 1.48 },
        uRimPow: { value: isAntlers ? 1.55 : 1.95 },
        uBaseAlpha: { value: isAntlers ? 0.44 : 0.25 },
        uOpacity: opacityUniform,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBoost;
        uniform float uRimPow;
        uniform float uBaseAlpha;
        uniform float uOpacity;
        varying vec3 vWorldNormal;
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;

        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise3(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
                mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
                mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          if (uOpacity < 0.005) discard;
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndv = abs(dot(N, V));
          float fresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), uRimPow);

          // Flowing silver-blue spectral mist texture streaming backward over the stag (Z-up, +Y forward)
          vec3 q = vLocalPos * 2.2 + vec3(0.0, uTime * 1.4, -uTime * 0.85);
          float n1 = noise3(q);
          float n2 = noise3(q * 2.3 + vec3(3.1, 1.7, -uTime * 1.2));
          float vapor = clamp(n1 * 0.65 + n2 * 0.45, 0.0, 1.0);

          vec3 cInner = vec3(0.24, 0.62, 0.96);
          vec3 cRim = vec3(0.76, 0.94, 1.05);
          vec3 cCore = vec3(1.05, 1.15, 1.25);

          // Head/chest brighter, hindquarters softer & more ethereal so head vs tail is unmistakable
          float headGrad = smoothstep(-2.4, 2.2, vLocalPos.y);
          float bodyFade = 0.76 + 0.34 * headGrad;

          float alpha = (uBaseAlpha * (0.58 + 0.70 * vapor) + fresnel * (0.85 + 0.35 * vapor)) * uBoost * bodyFade;
          float crown = smoothstep(1.2, 2.9, vLocalPos.z) * 0.30 + headGrad * 0.16;
          vec3 col = mix(cInner, cRim, smoothstep(0.12, 0.74, fresnel + crown));
          col = mix(col, cCore, pow(fresnel, 2.6) * (0.58 + 0.24 * headGrad));

          float finalA = clamp(1.0 - exp(-alpha * 1.05), 0.0, 0.84) * uOpacity;
          if (finalA < 0.004) discard;
          gl_FragColor = vec4(col * finalA * 1.12, finalA);
        }
      `,
    });
  }

  function createStagSpectralDust(THREE, uniforms, count, opacityUniform) {
    const rand = mulberry32(19940606);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const region = rand();
      // Local stag space is Z-up, +Y forward
      if (region < 0.25) {
        pos[i * 3] = (rand() - 0.5) * 1.1;
        pos[i * 3 + 1] = 0.6 + rand() * 0.9;
        pos[i * 3 + 2] = 2.0 + rand() * 1.3;
      } else if (region < 0.75) {
        pos[i * 3] = (rand() - 0.5) * 0.9;
        pos[i * 3 + 1] = -0.9 + rand() * 2.0;
        pos[i * 3 + 2] = 1.0 + rand() * 1.2;
      } else {
        pos[i * 3] = (rand() - 0.5) * 1.0;
        pos[i * 3 + 1] = -1.1 + rand() * 2.2;
        pos[i * 3 + 2] = 0.1 + rand() * 0.7;
      }
      seed[i * 4] = rand();
      seed[i * 4 + 1] = 0.5 + rand() * 0.9;
      seed[i * 4 + 2] = 0.4 + rand() * 1.1;
      seed[i * 4 + 3] = rand() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.clock,
        uPixels: uniforms.pixels,
        uOpacity: opacityUniform,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uPixels;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vLife;
        void main() {
          float life = fract(uTime * 0.48 * aSeed.y + aSeed.x);
          vLife = life;
          vec3 p = position;
          // Stream backward along -Y and drift softly upward along +Z
          p.y -= life * (2.6 + 2.8 * aSeed.y);
          p.x += sin(life * 6.0 + aSeed.w) * (0.12 + life * 0.35);
          p.z += cos(life * 4.5 + aSeed.w) * 0.12 + life * 0.42;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(0.8, -mv.z);
          gl_Position = projectionMatrix * mv;
          vAlpha = sin(life * 3.14159) * (1.0 - smoothstep(0.55, 1.0, life)) * 0.55 * uOpacity;
          gl_PointSize = clamp(projectionMatrix[1][1] * uPixels * (0.095 * aSeed.z * (0.7 + 0.6 * life)) / dist, 1.6, 18.0);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying float vLife;
        void main() {
          if (vAlpha < 0.008) discard;
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float m = exp(-r2 * 14.0);
          if (m < 0.02) discard;
          vec3 col = mix(vec3(0.82, 0.96, 1.0), vec3(0.32, 0.68, 0.98), vLife);
          gl_FragColor = vec4(col * m * vAlpha, m * vAlpha);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 11;
    return pts;
  }

  function createStagAssetManager(THREE) {
    let ready = false;
    let frames = 0;
    let duration = 0.5;
    let bodyVerts = 0;
    let hornVerts = 0;
    let bodyFramesPos, bodyFramesNor, hornFramesPos, hornFramesNor;
    let bodyGeo = null;
    let hornGeo = null;
    let bodyPosArr, bodyNorArr, hornPosArr, hornNorArr;
    let lastUpdatedClock = -1;
    const onReadyCallbacks = [];

    async function load() {
      try {
        const res = await fetch('assets/stag_gallop.gz');
        if (!res.ok) return;
        let ab;
        if (typeof DecompressionStream === 'function') {
          ab = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        } else {
          return;
        }
        const dv = new DataView(ab);
        frames = dv.getUint32(0, true);
        bodyVerts = dv.getUint32(4, true);
        const bodyIdxLen = dv.getUint32(8, true);
        hornVerts = dv.getUint32(12, true);
        const hornIdxLen = dv.getUint32(16, true);
        duration = dv.getUint32(20, true) / 1000.0;

        let off = 24;
        const bodyIdx = new Uint16Array(ab, off, bodyIdxLen); off += bodyIdxLen * 2;
        const hornIdx = new Uint16Array(ab, off, hornIdxLen); off += hornIdxLen * 2;
        bodyFramesPos = new Int16Array(ab, off, frames * bodyVerts * 3); off += frames * bodyVerts * 3 * 2;
        bodyFramesNor = new Int8Array(ab, off, frames * bodyVerts * 3); off += frames * bodyVerts * 3;
        hornFramesPos = new Int16Array(ab, off, frames * hornVerts * 3); off += frames * hornVerts * 3 * 2;
        hornFramesNor = new Int8Array(ab, off, frames * hornVerts * 3);

        bodyPosArr = new Float32Array(bodyVerts * 3);
        bodyNorArr = new Float32Array(bodyVerts * 3);
        hornPosArr = new Float32Array(hornVerts * 3);
        hornNorArr = new Float32Array(hornVerts * 3);

        bodyGeo = new THREE.BufferGeometry();
        bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPosArr, 3));
        bodyGeo.setAttribute('normal', new THREE.BufferAttribute(bodyNorArr, 3));
        bodyGeo.setIndex(new THREE.BufferAttribute(bodyIdx, 1));

        hornGeo = new THREE.BufferGeometry();
        hornGeo.setAttribute('position', new THREE.BufferAttribute(hornPosArr, 3));
        hornGeo.setAttribute('normal', new THREE.BufferAttribute(hornNorArr, 3));
        hornGeo.setIndex(new THREE.BufferAttribute(hornIdx, 1));

        ready = true;
        updatePose(0);
        for (const cb of onReadyCallbacks) cb(bodyGeo, hornGeo);
        onReadyCallbacks.length = 0;
        window.__HOGWARTS_UI__?.forceRender();
      } catch (err) {
        console.warn('Stag Patronus asset load failed:', err);
      }
    }

    function lerpMesh(f0, f1, w, count, fPos, fNor, outPos, outNor, geo) {
      const o0 = f0 * count * 3;
      const o1 = f1 * count * 3;
      const w0 = (1.0 - w) * 0.0005;
      const w1 = w * 0.0005;
      const n0 = (1.0 - w) / 127.0;
      const n1 = w / 127.0;
      const len = count * 3;
      for (let i = 0; i < len; i++) {
        outPos[i] = fPos[o0 + i] * w0 + fPos[o1 + i] * w1;
        outNor[i] = fNor[o0 + i] * n0 + fNor[o1 + i] * n1;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
    }

    function updatePose(clock) {
      if (!ready || clock === lastUpdatedClock) return;
      lastUpdatedClock = clock;
      // 0.78x dreamy spirit gallop cadence matching patronus-demo.html
      const phase = ((clock * 0.78) % duration) / duration;
      const fFloat = phase * frames;
      const f0 = Math.floor(fFloat) % frames;
      const f1 = (f0 + 1) % frames;
      const w = fFloat - Math.floor(fFloat);
      lerpMesh(f0, f1, w, bodyVerts, bodyFramesPos, bodyFramesNor, bodyPosArr, bodyNorArr, bodyGeo);
      lerpMesh(f0, f1, w, hornVerts, hornFramesPos, hornFramesNor, hornPosArr, hornNorArr, hornGeo);
    }

    load();
    return {
      isReady: () => ready,
      onReady(cb) {
        if (ready) cb(bodyGeo, hornGeo);
        else onReadyCallbacks.push(cb);
      },
      updatePose,
    };
  }

  function createBlackLakePatronusEasterEgg(THREE, scene, uniforms, stagAssets) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_Patronus';

    const CX = 272.0;
    const CY = 162.0;

    const lakeStagRoot = new THREE.Object3D();
    lakeStagRoot.scale.setScalar(1.22);
    group.add(lakeStagRoot);

    const lakeOpacity = { value: 1.0 };
    stagAssets.onReady((bodyGeo, hornGeo) => {
      const bodyMesh = new THREE.Mesh(bodyGeo, createPatronusStagShader(THREE, uniforms, false, lakeOpacity));
      const hornMesh = new THREE.Mesh(hornGeo, createPatronusStagShader(THREE, uniforms, true, lakeOpacity));
      bodyMesh.frustumCulled = false;
      hornMesh.frustumCulled = false;
      bodyMesh.renderOrder = 10;
      hornMesh.renderOrder = 11;
      lakeStagRoot.add(bodyMesh);
      lakeStagRoot.add(hornMesh);
    });

    // 1,100 fine dissolving spectral mist particles streaming off the galloping lake stag
    lakeStagRoot.add(createStagSpectralDust(THREE, uniforms, 1100, lakeOpacity));

    // Crisp concentric silver-blue hoof ripples hugging the glassy Black Lake surface (z = 0.25)
    const rippleGeo = new THREE.PlaneGeometry(28, 28, 1, 1);
    const rippleMat = new THREE.ShaderMaterial({
      uniforms: { clock: uniforms.clock },
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float clock;
        varying vec2 vUv;
        void main() {
          vec2 q = (vUv - 0.5) * 2.0;
          float r = length(q);
          if (r > 1.0) discard;
          float rings = smoothstep(0.42, 0.98, sin(r * 22.0 - clock * 4.2));
          float radialFade = (1.0 - smoothstep(0.12, 0.98, r)) * smoothstep(0.04, 0.16, r);
          float pool = exp(-r * r * 14.0) * 0.28;
          float alpha = clamp((rings * radialFade * 0.36 + pool), 0.0, 0.44);
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(vec3(0.42, 0.80, 1.0) * alpha * 1.15, alpha);
        }
      `,
    });
    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.position.set(CX, CY, 0.25);
    rippleMesh.frustumCulled = false;
    rippleMesh.renderOrder = 6;
    group.add(rippleMesh);

    scene.add(group);

    return {
      group,
      update(clock, camPos, reflecting, enabled) {
        if (!enabled) {
          group.visible = false;
          return false;
        }
        const dist = Math.hypot(camPos.x - CX, camPos.y - CY);
        group.visible = dist < 440;
        if (!group.visible) return false;

        stagAssets.updatePose(clock);

        // Graceful sweeping gallop orbit right above the glassy Black Lake surface
        const ang = clock * 0.26;
        const rx = 22.0;
        const ry = 14.0;
        const x = CX + Math.cos(ang) * rx;
        const y = CY + Math.sin(ang) * ry;
        const dx = -Math.sin(ang) * rx;
        const dy = Math.cos(ang) * ry;

        lakeStagRoot.position.set(x, y, 0.22 + Math.sin(clock * 2.4) * 0.12);
        // Local +Y is forward -> orient along (dx, dy)
        lakeStagRoot.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;

        rippleMesh.position.x = x;
        rippleMesh.position.y = y;

        const nearLake =
          !reflecting &&
          (Math.hypot(camPos.x - 379, camPos.y - 192) < 95 ||
            Math.hypot(camPos.x - 276, camPos.y - 141) < 85 ||
            dist < 130);
        return nearLake;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 4. 魁地奇球场 · 追逐金色飞贼 (Golden Snitch, 可近距离捕捉)
  //    Quidditch Pitch center: (-246, 246, 94)
  //    Default camera: (-287.85, 459.6, 156, yaw=169°, pitch=-17°)
  // ---------------------------------------------------------------------------
  function createQuidditchSnitchEasterEgg(THREE, scene, uniforms, onCatch) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_Snitch';

    const CX = -246.0;
    const CY = 246.0;
    const CZ = 94.0;

    // 4a. Metallic gold 3D Snitch body + rapid-fluttering translucent filigree wings
    const snitchRoot = new THREE.Object3D();
    const ballGeo = new THREE.SphereGeometry(0.55, 20, 16);
    const ballMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
      },
      vertexShader: `
        varying vec3 vN;
        varying vec3 vP;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vP = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vN;
        varying vec3 vP;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vP);
          vec3 L = normalize(vec3(0.4, 0.5, 0.8));
          float ndl = max(0.0, dot(N, L));
          float spec = pow(max(0.0, dot(N, normalize(V + L))), 32.0);
          float fres = pow(1.0 - max(0.0, dot(N, V)), 2.5);
          vec3 gold = vec3(0.92, 0.70, 0.24) * (0.45 + 0.75 * ndl)
                    + vec3(1.15, 0.95, 0.52) * (spec * 0.9 + fres * 0.45);
          gl_FragColor = vec4(gold, 1.0);
        }
      `,
    });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    snitchRoot.add(ballMesh);

    const wingGeo = new THREE.PlaneGeometry(2.1, 0.62, 1, 1);
    wingGeo.translate(1.15, 0, 0);
    const wingMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
      },
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          // Graceful tapered feather silhouette
          float x = vUv.x;
          float y = (vUv.y - 0.5) * 2.0;
          float env = sin(x * 3.14159) * (1.0 - 0.25 * x);
          float shape = 1.0 - smoothstep(env * 0.75, env, abs(y));
          float veins = 0.65 + 0.35 * sin(x * 28.0 - abs(y) * 8.0);
          float alpha = shape * veins * 0.62;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(vec3(1.0, 0.92, 0.68) * alpha * 1.15, alpha);
        }
      `,
    });
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.scale.x = -1;
    snitchRoot.add(leftWing);
    snitchRoot.add(rightWing);
    group.add(snitchRoot);

    // 4b. Luminous golden stardust ribbon trail (makes Snitch clearly visible even from stadium overlook)
    const TRAIL_COUNT = 72;
    const trailPos = new Float32Array(TRAIL_COUNT * 3);
    const trailT = new Float32Array(TRAIL_COUNT);
    for (let i = 0; i < TRAIL_COUNT; i++) {
      trailPos[i * 3] = CX;
      trailPos[i * 3 + 1] = CY;
      trailPos[i * 3 + 2] = CZ;
      trailT[i] = i / (TRAIL_COUNT - 1);
    }
    const trailGeo = new THREE.BufferGeometry();
    const trailAttr = new THREE.Float32BufferAttribute(trailPos, 3);
    trailGeo.setAttribute('position', trailAttr);
    trailGeo.setAttribute('aT', new THREE.Float32BufferAttribute(trailT, 1));

    const trailMat = new THREE.ShaderMaterial({
      uniforms: {
        pixels: uniforms.pixels,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aT;
        uniform float pixels;
        varying float vT;
        void main() {
          vT = aT;
          vec4 mv = viewMatrix * vec4(position, 1.0);
          float dist = max(1.5, -mv.z);
          gl_Position = projectionMatrix * mv;
          float sz = mix(2.75, 0.55, aT);
          float pt = projectionMatrix[1][1] * pixels * sz / dist;
          gl_PointSize = clamp(pt, 3.2, 44.0);
        }
      `,
      fragmentShader: `
        varying float vT;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float core = exp(-r2 * 20.0);
          float glow = exp(-r2 * 6.0) * 0.52;
          float fade = pow(1.0 - vT, 1.2);
          vec3 col = mix(vec3(1.25, 0.96, 0.40), vec3(0.98, 0.62, 0.18), vT);
          float alpha = clamp((core + glow) * fade * 0.82, 0.0, 0.72);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * alpha * 1.1, alpha);
        }
      `,
    });
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    trailPoints.frustumCulled = false;
    trailPoints.renderOrder = 11;
    group.add(trailPoints);

    scene.add(group);

    function evalSnitchPos(t, out) {
      out.set(
        CX + Math.sin(t * 0.78) * 44.0 + Math.cos(t * 1.92) * 14.0,
        CY + Math.cos(t * 0.62) * 58.0 + Math.sin(t * 1.47) * 16.0,
        CZ + Math.sin(t * 1.15) * 14.0 + Math.cos(t * 2.35) * 5.5
      );
      return out;
    }

    const curPos = new THREE.Vector3();
    const nextPos = new THREE.Vector3();
    const tmpTrail = new THREE.Vector3();
    let caughtCooldown = 0;

    return {
      group,
      update(clock, camPos, reflecting, enabled) {
        if (!enabled) {
          group.visible = false;
          return false;
        }
        const distToPitch = Math.hypot(camPos.x - CX, camPos.y - CY);
        group.visible = distToPitch < 380 && !reflecting;
        if (!group.visible) return false;

        evalSnitchPos(clock, curPos);
        evalSnitchPos(clock + 0.06, nextPos);
        snitchRoot.position.copy(curPos);
        snitchRoot.lookAt(nextPos);

        // Rapid hummingbird wing flutter
        const flap = Math.sin(clock * 46.0) * 0.68;
        leftWing.rotation.y = flap;
        rightWing.rotation.y = -flap;

        // Update trailing stardust ribbon
        for (let i = 0; i < TRAIL_COUNT; i++) {
          const dt = (i / (TRAIL_COUNT - 1)) * 2.15;
          evalSnitchPos(clock - dt, tmpTrail);
          trailPos[i * 3] = tmpTrail.x;
          trailPos[i * 3 + 1] = tmpTrail.y;
          trailPos[i * 3 + 2] = tmpTrail.z;
        }
        trailAttr.needsUpdate = true;

        // Interactive catch if player flies right up to the Snitch
        const dSnitch = camPos.distanceTo(curPos);
        if (dSnitch < 15.0 && clock > caughtCooldown) {
          caughtCooldown = clock + 12.0;
          onCatch?.();
        }
        return distToPitch < 170;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 5. 林边小屋 · 森林萤火虫群 (Hagrid's Forest Hut Fireflies)
  //    Default camera: (-180.55, -290.55, 55.92, yaw=357°, pitch=3°)
  //    Hut clearing: x ∈ [-200, -160], y ∈ [-287, -252], z ∈ [54.2, 64.0]
  // ---------------------------------------------------------------------------
  function createForestHutFirefliesEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_Fireflies';
    const rand = mulberry32(19920415);

    const COUNT = 175;
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT * 4); // x: phase, y: blinkSpeed, z: driftSpeed, w: size

    for (let i = 0; i < COUNT; i++) {
      if (i < 65) {
        // Cozy cluster right in front of the Forest Hut porch & pumpkins
        pos[i * 3] = -181.0 + (rand() - 0.5) * 18.0;
        pos[i * 3 + 1] = -280.0 + (rand() - 0.5) * 16.0;
        pos[i * 3 + 2] = 54.5 + Math.pow(rand(), 1.2) * 5.2;
      } else {
        pos[i * 3] = -181.0 + (rand() - 0.5) * 42.0;
        pos[i * 3 + 1] = -270.0 + (rand() - 0.5) * 38.0;
        pos[i * 3 + 2] = 54.4 + Math.pow(rand(), 1.3) * 9.5;
      }

      seed[i * 4] = rand() * Math.PI * 2;
      seed[i * 4 + 1] = 0.55 + rand() * 1.15;
      seed[i * 4 + 2] = 0.35 + rand() * 0.65;
      seed[i * 4 + 3] = 0.85 + rand() * 0.95;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aFly', new THREE.Float32BufferAttribute(seed, 4));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        pixels: uniforms.pixels,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aFly;
        uniform float clock;
        uniform float pixels;
        varying float vGlow;
        varying float vHue;
        void main() {
          float ph = aFly.x;
          float blinkSp = aFly.y;
          float driftSp = aFly.z;
          float sz = aFly.w;

          // Gentle organic 3D wandering
          vec3 p = position;
          p.x += sin(clock * 0.42 * driftSp + ph) * 1.35 + cos(clock * 0.19 * driftSp + ph * 2.1) * 0.7;
          p.y += cos(clock * 0.38 * driftSp + ph * 1.3) * 1.35 + sin(clock * 0.23 * driftSp + ph * 1.7) * 0.7;
          p.z += sin(clock * 0.55 * driftSp + ph * 2.7) * 0.65;

          // Asynchronous natural firefly blink (brief warm flash, longer dim rest)
          float wave = sin(clock * blinkSp + ph * 3.7) * 0.65 + sin(clock * blinkSp * 0.43 + ph) * 0.35;
          vGlow = 0.12 + 0.88 * pow(max(0.0, wave), 3.0);
          vHue = fract(ph * 1.37);

          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          float pt = projectionMatrix[1][1] * pixels * (0.22 * sz * (0.72 + 0.55 * vGlow)) / dist;
          gl_PointSize = clamp(pt, 3.2, 32.0);
        }
      `,
      fragmentShader: `
        varying float vGlow;
        varying float vHue;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float core = exp(-r2 * 22.0);
          float halo = exp(-r2 * 6.2) * 0.52;
          vec3 col = mix(vec3(1.12, 0.92, 0.36), vec3(0.82, 1.0, 0.34), vHue * 0.45);
          float alpha = clamp((core + halo) * vGlow * 0.85, 0.0, 0.72);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * alpha * 1.08, alpha);
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 8;
    group.add(points);
    scene.add(group);

    return {
      group,
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const dist = Math.hypot(camPos.x + 181, camPos.y + 270);
        group.visible = dist < 110;
        return dist < 48;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 6. 全局 · 主视角 3D 魔杖系统（4 款经典雕花魔杖可选）+ 符合原著的 Lumos 荧光闪烁
  //    - 独立 Viewmodel 通道渲染（固定 FOV=50°，清除深度避免穿墙，复用原版 Bloom & 电影调色）
  //    - 待机呼吸微动 + 视角转向弹簧惯性 + Lumos 挥杖施法动作
  //    - 原著级 Lumos：杖尖三层光效（核心光珠 + 柔光星芒 + 漂浮魔法微尘）+ 柔和 14m 球形提灯式微光
  // ---------------------------------------------------------------------------
  function buildSculptedWandGeometry(THREE, style) {
    const segLen = 112;
    const segRad = 28;
    const length = 0.42;
    const positions = new Float32Array((segLen + 1) * (segRad + 1) * 3);
    const uvs = new Float32Array((segLen + 1) * (segRad + 1) * 2);
    const crevices = new Float32Array((segLen + 1) * (segRad + 1));
    const indices = [];

    let pPtr = 0;
    let uvPtr = 0;
    let cPtr = 0;

    for (let i = 0; i <= segLen; i++) {
      const t = i / segLen; // 0 = butt of handle, 1 = wand tip
      const z = -t * length;

      let cx = 0;
      let cy = 0;
      if (style === 'hermione') {
        cx = Math.sin(t * Math.PI * 1.15) * 0.0065;
        cy = Math.sin(t * Math.PI * 0.85) * 0.0045;
      } else if (style === 'voldemort') {
        // Pronounced downward-curving bone hook at the handle (t = 0..0.28)
        const hook = Math.max(0, 1.0 - t / 0.28);
        cy = -Math.pow(hook, 1.8) * 0.038;
        cx = -Math.pow(hook, 2.0) * 0.008 + Math.sin(t * Math.PI) * 0.002;
      } else if (style === 'harry') {
        const barkBend = Math.max(0, 1.0 - t / 0.34);
        cy = -Math.sin(barkBend * Math.PI) * 0.0055;
        cx = Math.sin(t * Math.PI * 0.9) * 0.0025;
      }

      // Base taper from handle to fine tip
      let baseR = 0.0095 * (1.0 - t * 0.72) + 0.0022;
      if (t < 0.025) baseR *= Math.sin((t / 0.025) * (Math.PI * 0.5));
      if (t > 0.975) baseR *= Math.cos(((t - 0.975) / 0.025) * (Math.PI * 0.5));

      for (let j = 0; j <= segRad; j++) {
        const u = j / segRad;
        const theta = u * Math.PI * 2;
        let r = baseR;
        let crev = 0.0; // 0 = raised/lit, 1 = deep carved crevice

        if (style === 'elder') {
          // Iconic Elder Wand: 6 bold spherical elderberry nodes with deep pinched waists
          const nodes = [0.07, 0.19, 0.32, 0.45, 0.58, 0.71];
          let bulge = 0;
          let maxNode = 0;
          for (let k = 0; k < nodes.length; k++) {
            const d = (t - nodes[k]) / (0.044 - k * 0.0025);
            const nodeScale = 1.0 - k * 0.10;
            const g = Math.exp(-d * d * 2.4);
            maxNode = Math.max(maxNode, g);
            bulge += g * 0.0088 * nodeScale;
            // Subtle dimpled texture on each bead
            bulge += g * 0.0007 * Math.sin(theta * 5.0 + k * 1.9) * nodeScale;
          }
          // Pinched neck between nodes creates strong silhouette & AO contrast
          r = baseR * 0.76 + bulge;
          crev = t < 0.78 ? (1.0 - maxNode) * 0.72 : 0.0;
          if (t < 0.76 && maxNode < 0.25) {
            r += Math.sin(t * 210.0) * 0.0004;
          }
        } else if (style === 'harry') {
          // Harry's Holly Wand: thick gnarled bark handle (0..0.34) with sharp collar step-down to smooth shaft
          if (t < 0.35) {
            const smoothStep = t < 0.30 ? 1.0 : Math.cos(((t - 0.30) / 0.05) * Math.PI * 0.5);
            const bark =
              Math.sin(theta * 5.0 + t * 18.0) * 0.0024 +
              Math.cos(theta * 9.0 - t * 26.0) * 0.0012;
            const knot = Math.exp(-Math.pow((t - 0.31) / 0.025, 2)) * 0.0038;
            r += (0.0078 + bark) * smoothStep + knot;
            crev = Math.max(0, -bark / 0.0036) * 0.75 * smoothStep;
          }
        } else if (style === 'hermione') {
          // Hermione's Vine Wand: slender organic shaft (real 3D vine coil is added as a separate mesh!)
          r *= 0.92;
          const flute = Math.sin(t * 38.0 - theta * 2.0) * 0.0006;
          r += flute;
          crev = Math.max(0, -flute / 0.0006) * 0.35;
        } else if (style === 'voldemort') {
          // Voldemort's Yew Wand: bone-like hooked handle + skeletal knuckles + slender needle shaft
          r *= 0.85;
          if (t < 0.30) {
            const k1 = Math.exp(-Math.pow((t - 0.04) / 0.032, 2)) * 0.0055;
            const k2 = Math.exp(-Math.pow((t - 0.15) / 0.045, 2)) * 0.0036;
            const k3 = Math.exp(-Math.pow((t - 0.26) / 0.024, 2)) * 0.0048;
            const boneFlute = Math.cos(theta * 3.0) * 0.0014;
            r += k1 + k2 + k3 + boneFlute;
            crev = Math.max(0, -boneFlute / 0.0014) * 0.55;
          }
        }

        const x = cx + Math.cos(theta) * r;
        const y = cy + Math.sin(theta) * r;
        positions[pPtr++] = x;
        positions[pPtr++] = y;
        positions[pPtr++] = z;
        uvs[uvPtr++] = u * 2.0;
        uvs[uvPtr++] = t * 5.0;
        crevices[cPtr++] = crev;
      }
    }

    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * (segRad + 1) + j;
        const b = (i + 1) * (segRad + 1) + j;
        const c = (i + 1) * (segRad + 1) + (j + 1);
        const d = i * (segRad + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aCrevice', new THREE.Float32BufferAttribute(crevices, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Dedicated 3D sculpted helical vine coil wrapping Hermione's Vine Wand
  function buildHermioneVineCoilGeometry(THREE) {
    const segLen = 180;
    const segRad = 10;
    const length = 0.42;
    const positions = new Float32Array((segLen + 1) * (segRad + 1) * 3);
    const uvs = new Float32Array((segLen + 1) * (segRad + 1) * 2);
    const crevices = new Float32Array((segLen + 1) * (segRad + 1));
    const indices = [];

    const pts = [];
    for (let i = 0; i <= segLen; i++) {
      const s = i / segLen;
      const t = 0.04 + s * 0.86;
      const z = -t * length;
      const cx = Math.sin(t * Math.PI * 1.15) * 0.0065;
      const cy = Math.sin(t * Math.PI * 0.85) * 0.0045;
      const shaftR = (0.0095 * (1.0 - t * 0.72) + 0.0022) * 0.92;
      const ang = s * Math.PI * 2 * 6.5; // 6.5 full helical coils!
      const tubeR = 0.0028 * (1.0 - s * 0.55) * Math.sin(Math.min(1, s * 14) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - s) * 14) * Math.PI * 0.5);
      const orbitR = shaftR + tubeR * 0.55;
      pts.push({
        x: cx + Math.cos(ang) * orbitR,
        y: cy + Math.sin(ang) * orbitR,
        z,
        tubeR,
        t,
      });
    }

    const tmpT = new THREE.Vector3();
    const tmpN = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let pPtr = 0;
    let uvPtr = 0;
    let cPtr = 0;

    for (let i = 0; i <= segLen; i++) {
      const cur = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(segLen, i + 1)];
      tmpT.set(next.x - prev.x, next.y - prev.y, next.z - prev.z).normalize();
      tmpN.crossVectors(tmpT, up);
      if (tmpN.lengthSq() < 1e-5) tmpN.set(1, 0, 0);
      else tmpN.normalize();
      tmpB.crossVectors(tmpT, tmpN).normalize();

      for (let j = 0; j <= segRad; j++) {
        const u = j / segRad;
        const a = u * Math.PI * 2;
        const cs = Math.cos(a) * cur.tubeR;
        const sn = Math.sin(a) * cur.tubeR;
        positions[pPtr++] = cur.x + tmpN.x * cs + tmpB.x * sn;
        positions[pPtr++] = cur.y + tmpN.y * cs + tmpB.y * sn;
        positions[pPtr++] = cur.z + tmpN.z * cs + tmpB.z * sn;
        uvs[uvPtr++] = u;
        uvs[uvPtr++] = cur.t * 8.0;
        crevices[cPtr++] = 0.0;
      }
    }

    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * (segRad + 1) + j;
        const b = (i + 1) * (segRad + 1) + j;
        const c = (i + 1) * (segRad + 1) + (j + 1);
        const d = i * (segRad + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aCrevice', new THREE.Float32BufferAttribute(crevices, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Dedicated 3D sculpted finger-hook bone spur for Voldemort's Yew Wand
  function buildVoldemortSpurGeometry(THREE) {
    const segLen = 20;
    const segRad = 14;
    const positions = new Float32Array((segLen + 1) * (segRad + 1) * 3);
    const uvs = new Float32Array((segLen + 1) * (segRad + 1) * 2);
    const crevices = new Float32Array((segLen + 1) * (segRad + 1));
    const indices = [];

    let pPtr = 0;
    let uvPtr = 0;
    let cPtr = 0;
    for (let i = 0; i <= segLen; i++) {
      const s = i / segLen;
      // Spur juts downward and slightly back from t=0.26 (z = -0.109)
      const cx = -s * 0.002;
      const cy = -0.004 - s * 0.028;
      const cz = -0.108 + Math.sin(s * Math.PI * 0.85) * 0.014;
      const r = 0.0058 * Math.pow(1.0 - s, 0.72) + 0.0005;
      for (let j = 0; j <= segRad; j++) {
        const u = j / segRad;
        const a = u * Math.PI * 2;
        positions[pPtr++] = cx + Math.cos(a) * r * 0.75;
        positions[pPtr++] = cy;
        positions[pPtr++] = cz + Math.sin(a) * r * 1.15;
        uvs[uvPtr++] = u;
        uvs[uvPtr++] = s * 2.0;
        crevices[cPtr++] = s < 0.25 ? 0.35 : 0.0;
      }
    }
    for (let i = 0; i < segLen; i++) {
      for (let j = 0; j < segRad; j++) {
        const a = i * (segRad + 1) + j;
        const b = (i + 1) * (segRad + 1) + j;
        const c = (i + 1) * (segRad + 1) + (j + 1);
        const d = i * (segRad + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('aCrevice', new THREE.Float32BufferAttribute(crevices, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  const WAND_PALETTES = {
    elder: {
      label: '老魔杖 · 接骨木',
      base: [0.34, 0.25, 0.18],
      dark: [0.10, 0.065, 0.045],
      spec: [0.64, 0.52, 0.38],
      grainScale: 1.0,
      shininess: 26.0,
    },
    harry: {
      label: '哈利 · 冬青木',
      base: [0.48, 0.28, 0.15],
      dark: [0.16, 0.08, 0.04],
      spec: [0.72, 0.54, 0.36],
      grainScale: 1.25,
      shininess: 32.0,
    },
    hermione: {
      label: '赫敏 · 葡萄藤',
      base: [0.44, 0.23, 0.14],
      dark: [0.18, 0.08, 0.05],
      spec: [0.76, 0.56, 0.38],
      grainScale: 0.9,
      shininess: 38.0,
    },
    voldemort: {
      label: '伏地魔 · 紫杉木',
      base: [0.84, 0.80, 0.72],
      dark: [0.38, 0.34, 0.30],
      spec: [0.92, 0.92, 0.96],
      grainScale: 0.42,
      shininess: 50.0,
    },
  };

  function createLumosAndWandController(THREE, scene, shader, uniforms, stagAssets, spellHooks) {
    let lumosOn = false;
    let lumosStrength = 0.0;
    let castFlick = 0.0;
    let wandStyle = 'elder';
    try {
      const saved = localStorage.getItem('night.wand');
      if (saved && (saved === 'none' || WAND_PALETTES[saved])) wandStyle = saved;
    } catch {}

    const lumosUniform = { value: 0.0 };
    const lumosDirUniform = { value: new THREE.Vector3(0, 1, 0) };

    // Canon-accurate Lumos world lighting: soft localized silvery-white lantern aura (~12-16m),
    // never washing out the moonlit atmosphere like a floodlight
    if (shader && typeof shader.fragmentShader === 'string') {
      shader.uniforms.lumosPower = lumosUniform;
      shader.uniforms.lumosDir = lumosDirUniform;
      shader.fragmentShader =
        'uniform float lumosPower;\nuniform vec3 lumosDir;\n' +
        shader.fragmentShader.replace(
          'vec3 col=base*(ambient+lamp)*(.59+.53*occ);',
          `vec3 col=base*(ambient+lamp)*(.59+.53*occ);
 if(lumosPower>0.005&&!reflecting){
  vec3 toFrag=p-cameraPosition;
  float ld=length(toFrag);
  vec3 lDir=toFrag/max(0.001,ld);
  float facing=0.42+0.58*max(0.0,dot(n,-lDir));
  float nearAura=0.46/(1.0+ld*ld*0.075);
  float gentleFill=smoothstep(0.30,0.92,dot(lDir,normalize(lumosDir)))*exp(-ld*0.085)*0.28;
  float cutoff=1.0-smoothstep(14.0,26.0,ld);
  // Soft highlight shoulder: brightens dark shadows strongly without blowing out already-lit cream marble!
  float headroom=clamp(1.0-max(col.r,max(col.g,col.b))*0.72,0.12,1.0);
  vec3 wandLight=vec3(0.72,0.85,0.98)*lumosPower*(nearAura+gentleFill)*cutoff*facing*headroom;
  col+=base*wandLight;
  col+=vec3(0.42,0.62,0.85)*pow(max(0.0,dot(n,normalize(v-lDir))),26.0)*lumosPower*nearAura*cutoff*0.16*headroom;
 }`
        );
      shader.needsUpdate = true;
    }

    // Dedicated first-person viewmodel scene & fixed-FOV camera (zero wall clipping!)
    const wandScene = new THREE.Scene();
    const wandCamera = new THREE.PerspectiveCamera(50, 1, 0.02, 6);
    const wandPivot = new THREE.Object3D();
    wandScene.add(wandPivot);

    function makeWandMaterial(pal, extraBright = 1.0) {
      return new THREE.ShaderMaterial({
        uniforms: {
          clock: uniforms.clock,
          lumosPower: lumosUniform,
          woodMap: uniforms.woodMap,
          darkWoodMap: uniforms.dark_woodMap,
          uBase: { value: new THREE.Vector3(pal.base[0] * extraBright, pal.base[1] * extraBright, pal.base[2] * extraBright) },
          uDark: { value: new THREE.Vector3(...pal.dark) },
          uSpec: { value: new THREE.Vector3(...pal.spec) },
          uGrain: { value: pal.grainScale },
          uShine: { value: pal.shininess },
        },
        vertexShader: `
          attribute float aCrevice;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vViewPos;
          varying float vT;
          varying float vCrev;
          void main() {
            vUv = uv;
            vT = clamp(-position.z / 0.42, 0.0, 1.0);
            vCrev = aCrevice;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            vN = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float lumosPower;
          uniform sampler2D woodMap;
          uniform sampler2D darkWoodMap;
          uniform vec3 uBase;
          uniform vec3 uDark;
          uniform vec3 uSpec;
          uniform float uGrain;
          uniform float uShine;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vViewPos;
          varying float vT;
          varying float vCrev;
          void main() {
            vec3 N = normalize(vN);
            vec3 V = normalize(vViewPos);
            float grain = texture2D(woodMap, vec2(vUv.x * 0.7, vUv.y * 0.45)).r;
            float fine = texture2D(darkWoodMap, vec2(vUv.x * 1.4, vUv.y * 0.9)).r;
            float mixF = clamp((grain * 0.65 + fine * 0.35 - 0.15) * uGrain + (1.0 - uGrain) * 0.65, 0.0, 1.0);
            vec3 albedo = mix(uDark, uBase, mixF) * (1.0 - vCrev * 0.58);

            // Moonlit cool rim + warm castle side-key so 3D sculpting reads crisply
            vec3 Lmoon = normalize(vec3(-0.7, 0.75, 0.35));
            vec3 Lwarm = normalize(vec3(0.55, 0.25, 0.8));
            float ndm = max(0.0, dot(N, Lmoon));
            float ndw = max(0.0, dot(N, Lwarm));
            float spec = pow(max(0.0, dot(N, normalize(V + Lmoon))), uShine);
            float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8);

            vec3 col = albedo * (vec3(0.28, 0.37, 0.52) * (0.42 + 0.95 * ndm) + vec3(0.52, 0.38, 0.24) * (0.35 + 0.72 * ndw));
            col += uSpec * (spec * 0.42 + rim * 0.22) * (1.0 - vCrev * 0.5);

            // Canon Lumos self-illumination cascading softly down from the glowing wand tip!
            float tipFalloff = exp(-(1.0 - vT) * 5.2);
            vec3 tipBounce = vec3(0.68, 0.86, 1.0) * lumosPower * tipFalloff;
            col += albedo * tipBounce * 1.45 + vec3(0.75, 0.92, 1.0) * tipFalloff * lumosPower * (0.28 + 0.45 * rim);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
    }

    const wandMeshes = {};
    for (const [key, pal] of Object.entries(WAND_PALETTES)) {
      const container = new THREE.Object3D();
      const geo = buildSculptedWandGeometry(THREE, key);
      const mat = makeWandMaterial(pal, 1.0);
      container.add(new THREE.Mesh(geo, mat));

      if (key === 'hermione') {
        const vineGeo = buildHermioneVineCoilGeometry(THREE);
        const vineMat = makeWandMaterial(pal, 1.45);
        container.add(new THREE.Mesh(vineGeo, vineMat));
      } else if (key === 'voldemort') {
        const spurGeo = buildVoldemortSpurGeometry(THREE);
        container.add(new THREE.Mesh(spurGeo, mat));
      }

      container.visible = key === wandStyle;
      wandPivot.add(container);
      wandMeshes[key] = container;
    }

    // Layer 1 of Lumos tip VFX: tight glowing silvery-white pearl at exact wand tip
    const tipCoreGeo = new THREE.SphereGeometry(0.0052, 16, 12);
    const tipCoreMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        lumosPower: lumosUniform,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float lumosPower;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec3 p = position * (0.45 + 0.55 * lumosPower);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float lumosPower;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          if (lumosPower < 0.01) discard;
          float ndv = max(0.0, dot(normalize(vN), normalize(vV)));
          vec3 col = mix(vec3(0.55, 0.84, 1.0), vec3(1.15, 1.22, 1.32), pow(ndv, 1.4));
          gl_FragColor = vec4(col * lumosPower, lumosPower);
        }
      `,
    });
    const tipCore = new THREE.Mesh(tipCoreGeo, tipCoreMat);
    tipCore.position.set(0, 0, -0.422);
    wandPivot.add(tipCore);

    // Layer 2 of Lumos tip VFX: soft corona halo + delicate 4-point starflare at exact wand tip
    const coronaGeo = new THREE.BufferGeometry();
    coronaGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.422], 3));
    const coronaMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        pixels: uniforms.pixels,
        lumosPower: lumosUniform,
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float clock;
        uniform float pixels;
        uniform float lumosPower;
        varying float vPulse;
        varying float vPower;
        void main() {
          vPulse = 0.92 + 0.08 * sin(clock * 6.4) + 0.04 * sin(clock * 14.2);
          vPower = lumosPower;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.15, -mv.z);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.185 * (0.45 + 0.55 * lumosPower) / dist, 40.0, 175.0);
        }
      `,
      fragmentShader: `
        varying float vPulse;
        varying float vPower;
        void main() {
          if (vPower < 0.01) discard;
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float core = exp(-r2 * 56.0);
          float halo = exp(-r2 * 8.5) * 0.46;
          float rayH = exp(-abs(q.y) * 42.0) * exp(-abs(q.x) * 6.5) * 0.58;
          float rayV = exp(-abs(q.x) * 42.0) * exp(-abs(q.y) * 6.5) * 0.58;
          vec3 col = vec3(0.56, 0.84, 1.0) * (halo + (rayH + rayV) * 0.85)
                   + vec3(0.96, 0.99, 1.06) * core * 0.95;
          float alpha = clamp((core + halo + rayH + rayV) * vPulse * vPower * 0.78, 0.0, 0.82);
          if (alpha < 0.008) discard;
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });
    const coronaPoints = new THREE.Points(coronaGeo, coronaMat);
    coronaPoints.frustumCulled = false;
    wandPivot.add(coronaPoints);

    // Layer 3 of Lumos tip VFX: 18 delicate drifting magical sparks curling off the wand tip
    const WISP_COUNT = 18;
    const wispPos = new Float32Array(WISP_COUNT * 3);
    const wispSeed = new Float32Array(WISP_COUNT * 3);
    const wRand = mulberry32(77331);
    for (let i = 0; i < WISP_COUNT; i++) {
      wispPos[i * 3] = 0;
      wispPos[i * 3 + 1] = 0;
      wispPos[i * 3 + 2] = -0.422;
      wispSeed[i * 3] = wRand() * Math.PI * 2;
      wispSeed[i * 3 + 1] = 0.6 + wRand() * 0.9;
      wispSeed[i * 3 + 2] = wRand();
    }
    const wispGeo = new THREE.BufferGeometry();
    wispGeo.setAttribute('position', new THREE.Float32BufferAttribute(wispPos, 3));
    wispGeo.setAttribute('aWisp', new THREE.Float32BufferAttribute(wispSeed, 3));
    const wispMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        pixels: uniforms.pixels,
        lumosPower: lumosUniform,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aWisp;
        uniform float clock;
        uniform float pixels;
        uniform float lumosPower;
        varying float vAlpha;
        void main() {
          float ang = aWisp.x;
          float sp = aWisp.y;
          float offset = aWisp.z;
          float life = fract(clock * 0.55 * sp + offset);
          float rad = 0.006 + life * 0.036;
          float swirl = ang + life * 4.2;
          vec3 p = position + vec3(cos(swirl) * rad, sin(swirl) * rad + life * 0.055, -life * 0.015);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(0.15, -mv.z);
          vAlpha = sin(life * 3.14159) * lumosPower * 0.72;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.014 * (1.0 - life * 0.5) / dist, 2.0, 9.0);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.01) discard;
          vec2 q = gl_PointCoord - 0.5;
          float m = exp(-dot(q, q) * 24.0);
          if (m < 0.02) discard;
          gl_FragColor = vec4(vec3(0.68, 0.90, 1.0) * m * vAlpha, m * vAlpha);
        }
      `,
    });
    const wispPoints = new THREE.Points(wispGeo, wispMat);
    wispPoints.frustumCulled = false;
    wandPivot.add(wispPoints);

    // Spell-cast wand-tip continuous Catmull-Rom smoothed magic ribbon + fine trailing sparks (in wandScene)
    const HIST_MAX = 44;
    const RIBBON_N = 160;
    const histX = new Float32Array(HIST_MAX);
    const histY = new Float32Array(HIST_MAX);
    const histZ = new Float32Array(HIST_MAX);
    const histAge = new Float32Array(HIST_MAX);
    const smX = new Float32Array(RIBBON_N);
    const smY = new Float32Array(RIBBON_N);
    const smZ = new Float32Array(RIBBON_N);
    const smAge = new Float32Array(RIBBON_N);
    let histCount = 0;
    let trailFadeDur = 0.95;
    let prevTrailClock = -1;

    const rPos = new Float32Array(RIBBON_N * 2 * 3);
    const rUv = new Float32Array(RIBBON_N * 2 * 2);
    const rAge = new Float32Array(RIBBON_N * 2);
    const rIdx = [];
    for (let i = 0; i < RIBBON_N; i++) {
      const u = i / (RIBBON_N - 1);
      rUv[i * 4] = u;
      rUv[i * 4 + 1] = 0.0;
      rUv[i * 4 + 2] = u;
      rUv[i * 4 + 3] = 1.0;
      rAge[i * 2] = 1.0;
      rAge[i * 2 + 1] = 1.0;
      if (i < RIBBON_N - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        rIdx.push(a, b, c, b, d, c);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    const rPosAttr = new THREE.BufferAttribute(rPos, 3);
    const rAgeAttr = new THREE.BufferAttribute(rAge, 1);
    rGeo.setAttribute('position', rPosAttr);
    rGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
    rGeo.setAttribute('aAge', rAgeAttr);
    rGeo.setIndex(rIdx);

    const sTrailColorUniform = { value: new THREE.Vector3(0.65, 0.88, 1.0) };
    const rMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.clock,
        uColor: sTrailColorUniform,
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAge;
        varying vec2 vUv;
        varying float vAge;
        void main() {
          vUv = uv;
          vAge = aAge;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAge;

        float hash2(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise2(vec2 x) {
          vec2 i = floor(x);
          vec2 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
            mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (vAge >= 0.995) discard;
          // Cross-section coordinate: 0 at ribbon center, 1 at outer edges
          float crossDist = abs(vUv.y - 0.5) * 2.0;
          // Flowing wispy smoke distortion along the ribbon length
          float wn = noise2(vec2(vUv.x * 16.0 - uTime * 3.8, vUv.y * 4.2 + uTime * 0.9)) * 0.65
                   + noise2(vec2(vUv.x * 32.0 - uTime * 6.2, vUv.y * 7.0 - uTime * 1.4)) * 0.35;
          float d = clamp(crossDist + (wn - 0.5) * 0.24, 0.0, 1.0);

          // Delicate white-hot inner thread + airy colored mist halo
          float core = exp(-d * d * 20.0);
          float halo = exp(-d * d * 3.4) * (0.55 + 0.45 * wn);
          float lifeFade = pow(clamp(1.0 - vAge, 0.0, 1.0), 1.32);
          float tipSoft = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(0.90, 1.0, vUv.x));

          vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), core * 0.68);
          float alpha = clamp((core * 0.48 + halo * 0.46) * lifeFade * (0.35 + 0.65 * tipSoft), 0.0, 0.50);
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(col * alpha * 1.15, alpha);
        }
      `,
    });
    const ribbonMesh = new THREE.Mesh(rGeo, rMat);
    ribbonMesh.visible = false;
    ribbonMesh.frustumCulled = false;
    ribbonMesh.renderOrder = 15;
    wandScene.add(ribbonMesh);

    // Delicate trailing magic sparks shedding off the wand tip during spell gestures
    const SPARK_N = 40;
    const spPos = new Float32Array(SPARK_N * 3);
    const spVel = new Float32Array(SPARK_N * 3);
    const spAge = new Float32Array(SPARK_N);
    const spLife = new Float32Array(SPARK_N);
    const spSize = new Float32Array(SPARK_N);
    for (let i = 0; i < SPARK_N; i++) {
      spAge[i] = 1.0;
      spLife[i] = 0.8;
      spSize[i] = 1.0;
    }
    let spCursor = 0;
    let spSpawnAcc = 0;
    const spGeo = new THREE.BufferGeometry();
    const spPosAttr = new THREE.BufferAttribute(spPos, 3);
    const spAgeAttr = new THREE.BufferAttribute(spAge, 1);
    const spSizeAttr = new THREE.BufferAttribute(spSize, 1);
    spGeo.setAttribute('position', spPosAttr);
    spGeo.setAttribute('aAge', spAgeAttr);
    spGeo.setAttribute('aSize', spSizeAttr);
    const spMat = new THREE.ShaderMaterial({
      uniforms: {
        pixels: uniforms.pixels,
        uColor: sTrailColorUniform,
        uTime: uniforms.clock,
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAge;
        attribute float aSize;
        uniform float pixels;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          if (aAge >= 0.995) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.15, -mv.z);
          gl_Position = projectionMatrix * mv;
          float twinkle = 0.65 + 0.35 * sin(uTime * 18.0 + aSize * 37.0);
          vAlpha = sin(aAge * 3.14159) * (1.0 - aAge * 0.65) * twinkle * 0.68;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.011 * aSize * (1.0 - aAge * 0.45)) / dist, 2.2, 10.5);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          if (vAlpha < 0.01) discard;
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float core = exp(-r2 * 28.0);
          float halo = exp(-r2 * 8.0) * 0.45;
          vec3 col = mix(uColor, vec3(1.0, 1.0, 1.0), core * 0.78);
          float a = clamp((core + halo) * vAlpha, 0.0, 0.58);
          if (a < 0.006) discard;
          gl_FragColor = vec4(col * a * 1.15, a);
        }
      `,
    });
    const sparkPoints = new THREE.Points(spGeo, spMat);
    sparkPoints.visible = false;
    sparkPoints.frustumCulled = false;
    sparkPoints.renderOrder = 16;
    wandScene.add(sparkPoints);

    // Castable World Spell VFX (Revelio pulse, Patronus mist burst, Leviosa swirl)
    const spellWorldGroup = new THREE.Object3D();
    scene.add(spellWorldGroup);

    const revGeo = new THREE.SphereGeometry(1.0, 36, 24);
    const revUniforms = { uAlpha: { value: 0.0 } };
    const revMat = new THREE.ShaderMaterial({
      uniforms: revUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uAlpha;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          if (uAlpha < 0.005) discard;
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
          float a = clamp((0.12 + 0.88 * rim) * uAlpha * 0.46, 0.0, 0.48);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.96, 0.78, 0.36) * a * 1.15, a);
        }
      `,
    });
    const revSphere = new THREE.Mesh(revGeo, revMat);
    revSphere.visible = false;
    revSphere.frustumCulled = false;
    revSphere.renderOrder = 20;
    spellWorldGroup.add(revSphere);

    const BURST_N = 120;
    const bPos = new Float32Array(BURST_N * 3);
    const bSeed = new Float32Array(BURST_N * 4);
    const bRand = mulberry32(99441);
    for (let i = 0; i < BURST_N; i++) {
      bSeed[i * 4] = bRand() * Math.PI * 2;
      bSeed[i * 4 + 1] = 0.35 + bRand() * 0.95;
      bSeed[i * 4 + 2] = 0.4 + bRand() * 1.1;
      bSeed[i * 4 + 3] = bRand();
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    burstGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(bSeed, 4));
    const burstUniforms = {
      pixels: uniforms.pixels,
      uProgress: { value: 1.0 },
      uOrigin: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 1, 0) },
      uMode: { value: 0.0 },
    };
    const burstMat = new THREE.ShaderMaterial({
      uniforms: burstUniforms,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float pixels;
        uniform float uProgress;
        uniform vec3 uOrigin;
        uniform vec3 uDir;
        uniform float uMode;
        varying float vAlpha;
        varying float vMode;
        varying float vTint;
        void main() {
          vMode = uMode;
          vTint = aSeed.w;
          if (uProgress >= 0.999) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 1.0;
            vAlpha = 0.0;
            return;
          }
          float ang = aSeed.x;
          float sp = aSeed.y;
          float sz = aSeed.z;
          vec3 fwd = normalize(uDir);
          vec3 upV = vec3(0.0, 0.0, 1.0);
          vec3 rightV = cross(fwd, upV);
          if (length(rightV) < 0.01) rightV = vec3(1.0, 0.0, 0.0);
          else rightV = normalize(rightV);
          vec3 locUp = normalize(cross(rightV, fwd));

          vec3 p;
          if (uMode > 1.5) {
            // Incendio blazing flame-jet stream shooting straight from the wand tip!
            float travel = uProgress * (10.5 + 14.0 * sp);
            float cone = (0.12 + pow(uProgress, 0.78) * (0.95 + 1.35 * aSeed.w));
            float swirl = ang + uProgress * 8.5 * sp;
            p = uOrigin + fwd * (1.2 + travel)
              + rightV * (cos(swirl) * cone)
              + locUp * (sin(swirl) * cone + pow(uProgress, 1.3) * 1.15);
          } else if (uMode < 0.5) {
            float travel = uProgress * (9.0 + 17.0 * sp);
            float spread = (0.35 + pow(uProgress, 0.72) * (3.2 + 3.8 * aSeed.w));
            float swirl = ang + uProgress * 4.5 * sp;
            p = uOrigin + fwd * (1.8 + travel)
              + rightV * (cos(swirl) * spread)
              + locUp * (sin(swirl) * spread * 0.85 + uProgress * 1.4);
          } else {
            float swirl = ang + uProgress * 6.5 * sp;
            float rad = 0.6 + (1.0 - uProgress * 0.35) * (1.8 + 2.4 * aSeed.w);
            float rise = uProgress * (4.5 + 5.5 * sp);
            p = uOrigin + fwd * (5.5 + 4.0 * aSeed.w)
              + vec3(cos(swirl) * rad, sin(swirl) * rad, -1.2 + rise);
          }

          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          float env = sin(uProgress * 3.14159) * (1.0 - smoothstep(0.65, 1.0, uProgress));
          vAlpha = env * (uMode > 1.5 ? 0.85 : (uMode < 0.5 ? 0.52 : 0.72));
          float baseSz = uMode > 1.5 ? (0.68 * sz * (0.55 + 1.1 * uProgress)) : (uMode < 0.5 ? (1.15 * sz * (0.6 + 0.9 * uProgress)) : (0.28 * sz));
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * baseSz / dist, 3.0, 64.0);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying float vMode;
        varying float vTint;
        void main() {
          if (vAlpha < 0.008) discard;
          vec2 q = gl_PointCoord - 0.5;
          float r2 = dot(q, q);
          float core = exp(-r2 * (vMode < 0.5 ? 10.0 : 22.0));
          float halo = exp(-r2 * 5.0) * 0.45;
          vec3 cPat = mix(vec3(0.46, 0.82, 1.0), vec3(0.76, 0.92, 1.0), vTint * 0.5);
          vec3 cLev = mix(vec3(1.0, 0.82, 0.32), vec3(1.0, 0.94, 0.62), vTint);
          vec3 cFire = mix(vec3(1.0, 0.28, 0.03), vec3(1.0, 0.88, 0.32), vTint);
          vec3 col = vMode > 1.5 ? cFire : (vMode < 0.5 ? cPat : cLev);
          float a = clamp((core + halo) * vAlpha, 0.0, vMode > 1.5 ? 0.78 : 0.56);
          if (a < 0.006) discard;
          gl_FragColor = vec4(col * a * 1.12, a);
        }
      `,
    });
    const burstPoints = new THREE.Points(burstGeo, burstMat);
    burstPoints.visible = false;
    burstPoints.frustumCulled = false;
    burstPoints.renderOrder = 22;
    spellWorldGroup.add(burstPoints);

    // B2. Volumetric 3D Incendio Flame Jet (Slim Style A: 3-Shell FBM Fire Cone + 2 Helical Ribbons + 3 Expanding Shock Rings + Impact Splash)
    const incUniforms = {
      uTime: uniforms.clock,
      uProg: { value: 1.0 },
      pixels: uniforms.pixels,
    };
    const incendioGroup = new THREE.Object3D();
    incendioGroup.visible = false;
    incendioGroup.frustumCulled = false;

    function buildIncFlameShell(rStart, rEnd, segsU, segsV, layer) {
      const pos = [], uv = [], idx = [];
      for (let iu = 0; iu <= segsU; iu++) {
        const t = iu / segsU;
        // True wand-tip pinpoint -> convex trumpet expansion (pow(t, 1.55))!
        const rad = rStart + (rEnd - rStart) * Math.pow(t, 1.55);
        const archY = Math.sin(t * Math.PI) * 0.14 * Math.pow(t, 0.8);
        for (let iv = 0; iv <= segsV; iv++) {
          const v = iv / segsV;
          const a = v * Math.PI * 2;
          pos.push(Math.cos(a) * rad, Math.sin(a) * rad + archY, t);
          uv.push(t, v);
        }
      }
      const stride = segsV + 1;
      for (let iu = 0; iu < segsU; iu++) {
        for (let iv = 0; iv < segsV; iv++) {
          const a = iu * stride + iv;
          idx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      const isOuter = layer > 0.75;
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: incUniforms.uTime, uProg: incUniforms.uProg, uLayer: { value: layer } },
        transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
        blending: isOuter ? THREE.NormalBlending : THREE.AdditiveBlending,
        vertexShader: `
          uniform float uTime; uniform float uLayer;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float t = uv.x;
            float a = uv.y * 6.283185;
            // Pinpoint stability at wand tip (t=0), furious turbulent bloom in mid-to-far cone!
            float expand = pow(t, 1.35);
            float swayX = sin(t * 9.5 - uTime * 14.0) * 0.08 * expand;
            float swayY = cos(t * 8.0 - uTime * 12.5) * 0.06 * expand;
            float turb = sin(t * 24.0 - uTime * 24.0 + a * 3.0) * 0.065 * expand * (1.0 + uLayer * 0.45);
            p.x += swayX + cos(a) * turb;
            p.y += swayY + sin(a) * turb;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime; uniform float uProg; uniform float uLayer;
          varying vec2 vUv;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p){
            vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
          }
          float fbm(vec2 p){
            float s = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.05; a *= 0.5; }
            return s;
          }
          void main() {
            float t = vUv.x;
            float head = smoothstep(0.0, 0.28, uProg);
            float tail = smoothstep(0.62, 0.96, uProg);
            float beamMask = smoothstep(tail - 0.08, tail + 0.10, t) * (1.0 - smoothstep(head - 0.06, head + 0.04, t));
            if (beamMask < 0.005) discard;
            vec2 q = vec2(vUv.y * 6.0 + t * 2.4, t * 13.5 - uTime * 12.0);
            float n = fbm(q) * 0.68 + fbm(q * 2.2 + vec2(3.1, -uTime * 5.0)) * 0.32;
            float thresh = uLayer > 0.75 ? (0.30 + 0.18 * t) : (uLayer > 0.25 ? 0.26 : 0.18);
            float flame = smoothstep(thresh, thresh + 0.38, n);
            float tipFade = smoothstep(0.0, 0.02, t) * (1.0 - smoothstep(0.92, 1.0, t));
            // Cinematic blackbody ramp with dark smoky-soot outer rim on the NormalBlending shell!
            vec3 cSoot  = vec3(0.14, 0.03, 0.015);
            vec3 cRed   = vec3(0.76, 0.12, 0.015);
            vec3 cGold  = vec3(0.98, 0.48, 0.06);
            vec3 cWhite = vec3(1.0, 0.92, 0.62);
            vec3 col = mix(cSoot, cRed, smoothstep(0.05, 0.34, flame));
            col = mix(col, cGold, smoothstep(0.32, 0.72, flame));
            col = mix(col, cWhite, smoothstep(0.70, 0.98, flame) * (1.0 - uLayer * 0.78));
            col = 1.0 - exp(-col * 0.96);
            float inten = uLayer > 0.75 ? 0.78 : (uLayer > 0.25 ? 0.32 : 0.46);
            float alpha = flame * beamMask * tipFade * inten;
            if (alpha < 0.005) discard;
            gl_FragColor = uLayer > 0.75 ? vec4(col, alpha) : vec4(col * alpha, alpha);
          }
        `
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 23;
      return mesh;
    }
    // Pinpoint wand-tip origin (4mm..12mm) -> convex trumpet bloom (12cm..48cm)!
    incendioGroup.add(buildIncFlameShell(0.004, 0.12, 44, 14, 0.0));
    incendioGroup.add(buildIncFlameShell(0.008, 0.28, 44, 16, 0.5));
    incendioGroup.add(buildIncFlameShell(0.012, 0.48, 44, 16, 1.0));

    function buildIncHelix(phaseOff, turns, rMult) {
      const segs = 56, pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const ang = t * Math.PI * 2 * turns + phaseOff;
        const r = (0.006 + Math.pow(t, 1.45) * 0.30) * rMult;
        const archY = Math.sin(t * Math.PI) * 0.14 * Math.pow(t, 0.8);
        const cx = Math.cos(ang) * r, cy = Math.sin(ang) * r + archY;
        const w = 0.008 + 0.044 * Math.pow(t, 1.15);
        const px = -Math.sin(ang) * w, py = Math.cos(ang) * w;
        pos.push(cx - px, cy - py, t, cx + px, cy + py, t);
        uv.push(t, 0, t, 1);
        if (i < segs) { const b = i * 2; idx.push(b, b + 2, b + 3, b, b + 3, b + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: incUniforms.uTime, uProg: incUniforms.uProg },
        transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uProg;
          varying vec2 vUv;
          void main() {
            float t = vUv.x;
            float head = smoothstep(0.0, 0.30, uProg);
            float tail = smoothstep(0.60, 0.94, uProg);
            float mask = smoothstep(tail - 0.06, tail + 0.08, t) * (1.0 - smoothstep(head - 0.06, head + 0.04, t));
            float edge = 1.0 - abs(vUv.y - 0.5) * 2.0;
            float streak = 0.55 + 0.45 * sin(t * 34.0 - uTime * 24.0);
            float a = pow(edge, 1.8) * mask * streak * 0.46;
            if (a < 0.005) discard;
            vec3 col = mix(vec3(0.95, 0.34, 0.04), vec3(1.0, 0.84, 0.42), edge);
            gl_FragColor = vec4(col * a * 0.95, a);
          }
        `
      });
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      m.renderOrder = 24;
      return m;
    }
    incendioGroup.add(buildIncHelix(0.0, 2.6, 1.0));
    incendioGroup.add(buildIncHelix(Math.PI, 2.6, 1.12));

    function buildIncShockRing(delay) {
      const segs = 32, pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pos.push(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
        pos.push(Math.cos(a) * 1.00, Math.sin(a) * 1.00, 0);
        uv.push(i / segs, 0, i / segs, 1);
        if (i < segs) { const b = i * 2; idx.push(b, b + 2, b + 3, b, b + 3, b + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: incUniforms.uTime, uProg: incUniforms.uProg, uDelay: { value: delay } },
        transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uProg; uniform float uDelay;
          varying vec2 vUv;
          void main() {
            float p = clamp((uProg - uDelay) / 0.42, 0.0, 1.0);
            if (p <= 0.001 || p >= 0.999) discard;
            float band = 1.0 - abs(vUv.y - 0.5) * 2.0;
            float flick = 0.65 + 0.35 * sin(vUv.x * 32.0 + uTime * 16.0);
            float a = pow(band, 1.6) * sin(p * 3.14159) * flick * 0.56;
            vec3 col = mix(vec3(0.98, 0.34, 0.04), vec3(1.0, 0.84, 0.44), band);
            gl_FragColor = vec4(col * a * 0.95, a);
          }
        `
      });
      const m = new THREE.Mesh(geo, mat);
      m.userData.delay = delay;
      m.frustumCulled = false;
      m.renderOrder = 25;
      return m;
    }
    const incShockRings = [buildIncShockRing(0.05), buildIncShockRing(0.16), buildIncShockRing(0.28)];
    incShockRings.forEach((r) => incendioGroup.add(r));

    const INC_SP_N = 220;
    const incSpPos = new Float32Array(INC_SP_N * 3);
    const incSpMeta = new Float32Array(INC_SP_N * 4);
    for (let i = 0; i < INC_SP_N; i++) {
      incSpMeta[i * 4] = Math.random();
      incSpMeta[i * 4 + 1] = Math.random() * Math.PI * 2;
      incSpMeta[i * 4 + 2] = 0.5 + Math.random() * 1.3;
      incSpMeta[i * 4 + 3] = i < 110 ? 1.0 : 0.0;
    }
    const incSpGeo = new THREE.BufferGeometry();
    incSpGeo.setAttribute('position', new THREE.BufferAttribute(incSpPos, 3));
    incSpGeo.setAttribute('aMeta', new THREE.BufferAttribute(incSpMeta, 4));
    const incSpMat = new THREE.ShaderMaterial({
      uniforms: { uTime: incUniforms.uTime, uProg: incUniforms.uProg, pixels: incUniforms.pixels },
      transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aMeta;
        uniform float uTime; uniform float uProg; uniform float pixels;
        varying float vAlpha; varying float vHot;
        void main() {
          float isImp = aMeta.w;
          vec3 p;
          if (isImp > 0.5) {
            float pImp = clamp((uProg - 0.24) / 0.72, 0.0, 1.0);
            float ang = aMeta.y + pImp * 2.4 * aMeta.z;
            float rad = 0.12 + pow(pImp, 0.62) * (1.25 + 1.15 * aMeta.z);
            float up = sin(pImp * 3.14159) * (0.95 + 1.35 * aMeta.x) + pImp * 0.35;
            p = vec3(cos(ang) * rad, up, 1.0 + sin(ang) * rad * 0.08);
            vAlpha = sin(pImp * 3.14159) * (1.0 - smoothstep(0.65, 1.0, pImp));
            vHot = 1.0 - pImp * 0.7;
          } else {
            float t = fract(aMeta.x + uTime * 1.45 * aMeta.z);
            float head = smoothstep(0.0, 0.28, uProg);
            float tail = smoothstep(0.62, 0.96, uProg);
            float mask = smoothstep(tail - 0.05, tail + 0.08, t) * (1.0 - smoothstep(head - 0.05, head + 0.04, t));
            float ang = aMeta.y + t * 9.0 + uTime * 6.0;
            float r = (0.05 + t * 0.45) * aMeta.z;
            p = vec3(cos(ang) * r, sin(ang) * r + sin(t * 3.14159) * 0.16 + t * 0.22, t);
            vAlpha = mask * (0.55 + 0.45 * aMeta.x);
            vHot = aMeta.x;
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(0.8, -mv.z);
          float baseSz = isImp > 0.5 ? (0.15 + 0.18 * aMeta.x) : (0.11 + 0.11 * aMeta.x);
          gl_PointSize = vAlpha < 0.01 ? 0.0 : clamp(projectionMatrix[1][1] * pixels * baseSz / dist, 2.0, 32.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha; varying float vHot;
        void main() {
          if (vAlpha < 0.01) discard;
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float g = exp(-d * d * 5.6) * (1.0 - smoothstep(0.50, 1.0, d));
          vec3 col = mix(vec3(0.96, 0.24, 0.02), vec3(1.0, 0.76, 0.28), vHot);
          gl_FragColor = vec4(col * 0.46, g * vAlpha * 0.44);
        }
      `
    });
    const incSpPts = new THREE.Points(incSpGeo, incSpMat);
    incSpPts.frustumCulled = false;
    incSpPts.renderOrder = 26;
    incendioGroup.add(incSpPts);
    spellWorldGroup.add(incendioGroup);
    let incendioAnim = null;
    const incRightTmp = new THREE.Vector3();
    const incUpTmp = new THREE.Vector3();
    const incOrigTmp = new THREE.Vector3();
    const incTargetTmp = new THREE.Vector3();

    // C. Summoned 3D Galloping Stag Patronus when casting P (Expecto Patronum) anywhere in Hogwarts!
    const summonedStagRoot = new THREE.Object3D();
    summonedStagRoot.visible = false;
    summonedStagRoot.scale.setScalar(0.85);
    const summonedOpacity = { value: 0.0 };
    stagAssets.onReady((bodyGeo, hornGeo) => {
      const bMesh = new THREE.Mesh(bodyGeo, createPatronusStagShader(THREE, uniforms, false, summonedOpacity));
      const hMesh = new THREE.Mesh(hornGeo, createPatronusStagShader(THREE, uniforms, true, summonedOpacity));
      bMesh.frustumCulled = false;
      hMesh.frustumCulled = false;
      bMesh.renderOrder = 24;
      hMesh.renderOrder = 25;
      summonedStagRoot.add(bMesh);
      summonedStagRoot.add(hMesh);
    });
    summonedStagRoot.add(createStagSpectralDust(THREE, uniforms, 600, summonedOpacity));
    spellWorldGroup.add(summonedStagRoot);

    // Expanding silver-blue Patronus Shield Wave pulsing out as the stag sweeps past front center
    const waveUniforms = { uAlpha: { value: 0.0 } };
    const waveGeo = new THREE.SphereGeometry(1, 32, 20);
    const waveMat = new THREE.ShaderMaterial({
      uniforms: waveUniforms,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uAlpha;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          if (uAlpha < 0.004) discard;
          float rim = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vV))), 2.6);
          float a = clamp((0.06 + 0.94 * rim) * uAlpha * 0.42, 0.0, 0.44);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.56, 0.88, 1.08) * a * 1.15, a);
        }
      `,
    });
    const patronusWaveMesh = new THREE.Mesh(waveGeo, waveMat);
    patronusWaveMesh.visible = false;
    patronusWaveMesh.frustumCulled = false;
    patronusWaveMesh.renderOrder = 23;
    spellWorldGroup.add(patronusWaveMesh);

    let summonedStagAnim = null; // { start, duration, origin, fwdH, rightH }

    let gesture = null;
    let revelioAnim = null;
    let burstAnim = null;
    let leviosaEnd = 0;
    let lastClock = 0;
    let lastCamPos = new THREE.Vector3();
    let lastCamFwd = new THREE.Vector3(0, 1, 0);
    const tipWorldTmp = new THREE.Vector3();
    const tipNdcTmp = new THREE.Vector3();

    // Pinpoint warm fiery ember right on the wand tip during Incendio so the overlay wand & world flame fuse seamlessly
    const incTipMat = new THREE.ShaderMaterial({
      uniforms: { uPower: { value: 0.0 }, uTime: uniforms.clock },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uPower;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec3 p = position * (0.4 + 0.9 * uPower);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uPower;
        uniform float uTime;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          if (uPower < 0.01) discard;
          float ndv = max(0.0, dot(normalize(vN), normalize(vV)));
          float flick = 0.85 + 0.15 * sin(uTime * 36.0);
          vec3 col = mix(vec3(1.0, 0.32, 0.04), vec3(1.15, 0.92, 0.55), pow(ndv, 1.5)) * flick;
          gl_FragColor = vec4(col * uPower, uPower * 0.95);
        }
      `,
    });
    const incTipMesh = new THREE.Mesh(tipCoreGeo, incTipMat);
    incTipMesh.position.set(0, 0, -0.422);
    incTipMesh.visible = false;
    wandPivot.add(incTipMesh);

    let prevFwd = null;
    let swayYaw = 0;
    let swayPitch = 0;

    function evalGesture(name, t) {
      const env = Math.sin(t * Math.PI);
      if (name === 'lumos') {
        const a = t * Math.PI * 2.0 - Math.PI * 0.5;
        const loopX = Math.cos(a) * 0.065 * env;
        const loopY = (Math.sin(a) * 0.065 + 0.055 * t) * env;
        return { dx: loopX, dy: loopY, dz: -0.04 * env, rx: loopY * 2.2, ry: -loopX * 2.8 };
      }
      if (name === 'nox') {
        return { dx: -0.03 * env, dy: -0.055 * env, dz: 0.02 * env, rx: -0.28 * env, ry: 0.14 * env };
      }
      if (name === 'revelio') {
        if (t < 0.65) {
          const u = t / 0.65;
          const a = Math.PI * 1.15 - u * Math.PI * 1.45;
          const x = Math.cos(a) * 0.085;
          const y = Math.sin(a) * 0.075 + 0.04;
          return { dx: x * Math.sin(u * Math.PI * 0.85), dy: y * Math.sin(u * Math.PI * 0.85), dz: -0.03 * env, rx: y * 2.0, ry: -x * 2.5 };
        }
        const u = (t - 0.65) / 0.35;
        const y = 0.02 - u * 0.11;
        return { dx: 0.01 * (1 - u), dy: y * (1 - u * 0.4), dz: -0.05 * (1 - u), rx: y * 2.4, ry: 0 };
      }
      if (name === 'patronus') {
        if (t < 0.78) {
          const u = t / 0.78;
          const a = u * Math.PI * 3.2;
          const r = 0.02 + u * 0.095;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          return { dx: x, dy: y, dz: 0.03 * u, rx: y * 2.2, ry: -x * 2.6 };
        }
        const u = (t - 0.78) / 0.22;
        const thrust = Math.sin(u * Math.PI);
        return { dx: -0.03 * thrust, dy: 0.03 * thrust, dz: -0.11 * thrust, rx: 0.18 * thrust, ry: 0.15 * thrust };
      }
      if (name === 'leviosa') {
        if (t < 0.58) {
          const u = t / 0.58;
          const x = -0.10 + u * 0.16;
          const y = -Math.sin(u * Math.PI) * 0.085;
          return { dx: x * Math.sin(u * Math.PI * 0.85), dy: y, dz: -0.02 * u, rx: y * 2.5, ry: -x * 2.4 };
        }
        const u = (t - 0.58) / 0.42;
        const flick = Math.sin(u * Math.PI);
        return { dx: 0.05 * flick, dy: 0.11 * flick, dz: -0.06 * flick, rx: 0.48 * flick, ry: -0.22 * flick };
      }
      const evalPolylineSmooth = (pts, uNorm) => {
        const segs = pts.length - 1;
        const f = Math.max(0, Math.min(segs - 1e-5, uNorm * segs));
        const i = Math.floor(f);
        const u = f - i;
        const e = u * u * (3 - 2 * u);
        const a = pts[i], b = pts[i + 1];
        return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      };
      if (name === 'arresto') {
        // Arresto Momentum (减震止速): Official Wizards Unite & Hogwarts Mystery M-shape
        const mPts = [
          [-0.145, -0.095],
          [-0.075,  0.115],
          [ 0.000, -0.085],
          [ 0.075,  0.115],
          [ 0.145, -0.095],
        ];
        const [x, y] = evalPolylineSmooth(mPts, t);
        return { dx: x, dy: y, dz: -0.045 * env, rx: y * 2.1, ry: -x * 2.3 };
      }
      if (name === 'aguamenti') {
        // Aguamenti (清水如泉): Official Wizards Unite smooth left-to-right single wave (~)
        const e = t * t * (3 - 2 * t);
        const x = -0.165 + e * 0.33;
        const y = -Math.sin(e * Math.PI * 2.0) * 0.095 + (e - 0.5) * 0.045;
        return { dx: x, dy: y, dz: -0.05 * env, rx: y * 2.4, ry: -x * 2.2 };
      }
      if (name === 'accio') {
        // Accio (飞来咒): Official Wizards Unite & Wonderbook left-to-right rainbow arch (∩)
        const e = t * t * (3 - 2 * t);
        const a = Math.PI * (1.0 - e);
        const x = Math.cos(a) * 0.16;
        const y = Math.sin(a) * 0.175 - 0.065;
        const dz = -0.05 * Math.sin(e * Math.PI) + 0.03 * e;
        return { dx: x, dy: y, dz, rx: y * 2.1, ry: -x * 2.3 };
      }
      if (name === 'locomotor') {
        // Locomotor (移动咒): Canon vertical lift -> rounded corner -> broad horizontal sweep
        const lPts = [
          [-0.125, -0.105],
          [-0.125,  0.075],
          [-0.085,  0.105],
          [ 0.145,  0.090],
        ];
        const [x, y] = evalPolylineSmooth(lPts, t);
        return { dx: x, dy: y, dz: -0.055 * env, rx: y * 2.0, ry: -x * 2.3 };
      }
      if (name === 'incendio') {
        // Official Wizarding World / Universal Studios Incendio gesture: sharp upward flame triangle (△) + decisive downward flick
        const iPts = [
          [-0.140, -0.110],
          [-0.070,  0.035],
          [ 0.000,  0.165],
          [ 0.075,  0.030],
          [ 0.140, -0.105],
          [ 0.010, -0.110],
          [-0.105, -0.105],
          [ 0.035, -0.165],
        ];
        const [x, y] = evalPolylineSmooth(iPts, t);
        return { dx: x, dy: y, dz: -0.065 * env, rx: y * 2.1, ry: -x * 2.4 };
      }
      if (name === 'immobulus') {
        // Official Immobulus (Freezing Charm) gesture: crisp upward sweep + firm downward pin locking the target in place
        const imPts = [
          [-0.120, -0.090],
          [-0.045,  0.135],
          [ 0.065,  0.155],
          [ 0.015, -0.125],
          [ 0.005, -0.115],
        ];
        const [x, y] = evalPolylineSmooth(imPts, t);
        return { dx: x, dy: y, dz: -0.07 * env, rx: y * 2.2, ry: -x * 2.4 };
      }
      return { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0 };
    }

    function startGesture(name, duration, rgb) {
      gesture = { name, start: lastClock, duration };
      sTrailColorUniform.value.set(rgb[0], rgb[1], rgb[2]);
      const fadeMap = {
        patronus: 1.25,
        arresto: 1.20,
        aguamenti: 1.05,
        accio: 0.95,
        locomotor: 1.05,
        incendio: 1.00,
        immobulus: 1.05,
        revelio: 0.95,
        leviosa: 0.90,
        lumos: 0.72,
        nox: 0.48,
      };
      trailFadeDur = fadeMap[name] || 0.85;
      histCount = 0;
      window.__HOGWARTS_UI__?.forceRender();
    }

    function castRevelio() {
      startGesture('revelio', 0.95, [1.0, 0.84, 0.36]);
      revelioAnim = { start: lastClock, duration: 1.65 };
      revSphere.position.copy(lastCamPos);
      revSphere.scale.setScalar(1);
      revSphere.visible = true;

      const secretCoords = {
        greathall: [90, -108, 62],
        aurora: [-102, -10, 143],
        patronus: [240, 114, 14],
        snitch: [-246, 246, 94],
        fireflies: [-181, -270, 56],
        library: [-66, 90, 60],
        marauder: [-88, 96, 57],
      };
      if (spellHooks?.onRevelio?.(lastClock, lastCamPos)) {
        return;
      }
      let nearest = null;
      let bestDist = Infinity;
      for (const s of SECRETS) {
        if (discovered.has(s.id) || !secretCoords[s.id]) continue;
        const [tx, ty, tz] = secretCoords[s.id];
        const d = Math.hypot(tx - lastCamPos.x, ty - lastCamPos.y, tz - lastCamPos.z);
        if (d < bestDist) {
          bestDist = d;
          nearest = { s, tx, ty, tz, d };
        }
      }
      if (!nearest) {
        if (!discovered.has('lumos')) {
          window.__HOGWARTS_UI__?.toast('✦ Revelio · 尚有一处咒语秘密：试着按下 L 键点亮魔杖');
        } else {
          window.__HOGWARTS_UI__?.toast(`✦ Revelio · 霍格沃茨的全部 ${SECRETS.length} 处魔法秘密均已发现！`);
        }
      } else {
        const ang = ((Math.atan2(nearest.tx - lastCamPos.x, nearest.ty - lastCamPos.y) * 180) / Math.PI + 360) % 360;
        const dirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
        const dirLabel = dirs[Math.round(ang / 45) % 8];
        window.__HOGWARTS_UI__?.toast(`✦ Revelio · ${dirLabel}方向约 ${Math.round(nearest.d)} 米处感应到未发现的魔法秘密`);
      }
    }

    function castPatronus() {
      startGesture('patronus', 1.15, [0.58, 0.86, 1.0]);
      if (spellHooks?.onPatronus?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 0.0;
      burstAnim = { start: lastClock + 0.35, duration: 2.8 };
      const fwdH = new THREE.Vector3(lastCamFwd.x, lastCamFwd.y, 0);
      if (fwdH.lengthSq() < 1e-4) fwdH.set(0, 1, 0);
      fwdH.normalize();
      // In Z-up, cross(fwdH, +Z) points to the player's right
      const rightH = new THREE.Vector3(fwdH.y, -fwdH.x, 0);
      summonedStagAnim = {
        start: lastClock + 0.42,
        duration: 5.2,
        origin: lastCamPos.clone(),
        fwdH,
        rightH,
      };
      window.__HOGWARTS_UI__?.toast('✦ Expecto Patronum · 呼神护卫！牡鹿守护神跃出！');
    }

    function castLeviosa() {
      startGesture('leviosa', 0.88, [1.0, 0.88, 0.42]);
      const inGreatHall =
        lastCamPos.x > 72 && lastCamPos.x < 108 &&
        lastCamPos.y < -66 && lastCamPos.y > -148 &&
        lastCamPos.z > 52 && lastCamPos.z < 88;
      if (inGreatHall) {
        leviosaEnd = lastClock + 3.8;
        spellHooks?.onLeviosa?.(lastClock, lastCamPos);
        window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 大礼堂的悬浮蜡烛随咒语升腾起舞！');
      } else if (spellHooks?.onLeviosa?.(lastClock, lastCamPos)) {
        // Handled by Library flying books Leviosa dance
      } else {
        burstUniforms.uOrigin.value.copy(lastCamPos);
        burstUniforms.uDir.value.copy(lastCamFwd);
        burstUniforms.uMode.value = 1.0;
        burstAnim = { start: lastClock + 0.28, duration: 3.0 };
        window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 一挥一抖！');
      }
    }

    function castArresto() {
      startGesture('arresto', 1.15, [0.78, 0.90, 1.0]);
      if (spellHooks?.onArresto?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 0.0;
      burstAnim = { start: lastClock + 0.35, duration: 2.4 };
      window.__HOGWARTS_UI__?.toast('✦ Arresto Momentum · 减震止速！');
    }

    function castAguamenti() {
      startGesture('aguamenti', 1.00, [0.35, 0.86, 1.0]);
      if (spellHooks?.onAguamenti?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 0.0;
      burstAnim = { start: lastClock + 0.30, duration: 2.4 };
      window.__HOGWARTS_UI__?.toast('✦ Aguamenti · 清水如泉！');
    }

    function castAccio() {
      startGesture('accio', 0.90, [1.0, 0.90, 0.58]);
      if (spellHooks?.onAccio?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 1.0;
      burstAnim = { start: lastClock + 0.28, duration: 2.5 };
      window.__HOGWARTS_UI__?.toast('✦ Accio · 飞来咒！');
    }

    function castLocomotor() {
      startGesture('locomotor', 1.05, [1.0, 0.74, 0.28]);
      if (spellHooks?.onLocomotor?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 1.0;
      burstAnim = { start: lastClock + 0.32, duration: 2.6 };
      window.__HOGWARTS_UI__?.toast('✦ Locomotor · 移动咒！');
    }

    function castIncendio() {
      startGesture('incendio', 0.88, [1.0, 0.44, 0.10]);
      const targetPos = spellHooks?.onIncendio?.(lastClock, lastCamPos);
      // Launch Slim Style A 3D Volumetric Flame Jet RIGHT at the final downward flick of the △ gesture!
      incRightTmp.set(lastCamFwd.y, -lastCamFwd.x, 0);
      if (incRightTmp.lengthSq() < 1e-4) incRightTmp.set(1, 0, 0);
      else incRightTmp.normalize();
      incUpTmp.crossVectors(incRightTmp, lastCamFwd).normalize();
      // Pinpoint white-hot muzzle flash locked onto the exact wand tip (+0.05, -0.005, +0.80 in camera space)!
      incOrigTmp.copy(lastCamPos)
        .addScaledVector(lastCamFwd, 0.80)
        .addScaledVector(incRightTmp, 0.05)
        .addScaledVector(incUpTmp, -0.01);
      if (targetPos && targetPos.isVector3) {
        incTargetTmp.copy(targetPos);
      } else {
        incTargetTmp.copy(lastCamPos).addScaledVector(lastCamFwd, 11.5);
      }
      const jetLen = Math.max(2.5, incOrigTmp.distanceTo(incTargetTmp));
      incendioGroup.position.copy(incOrigTmp);
      incendioGroup.up.set(0, 0, 1);
      incendioGroup.lookAt(incTargetTmp);
      incendioGroup.scale.set(1, 1, jetLen);
      // Fire erupts right as the wand finishes the △ triangle gesture (0.80s)!
      incendioAnim = { start: lastClock + 0.80, duration: 2.05 };
      if (!targetPos) {
        window.__HOGWARTS_UI__?.toast('✦ Incendio · 火焰熊熊！炽热火焰流自魔杖尖端喷涌而出！');
      }
    }

    function castImmobulus() {
      startGesture('immobulus', 0.92, [0.42, 0.86, 1.0]);
      if (spellHooks?.onImmobulus?.(lastClock, lastCamPos)) {
        return;
      }
      burstUniforms.uOrigin.value.copy(lastCamPos);
      burstUniforms.uDir.value.copy(lastCamFwd);
      burstUniforms.uMode.value = 0.0;
      burstAnim = { start: lastClock + 0.30, duration: 2.2 };
      window.__HOGWARTS_UI__?.toast('✦ Immobulus · 定身咒！冰蓝定身魔力扩散而出！');
    }

    function setWandStyle(nextStyle, silent = false) {
      if (nextStyle !== 'none' && !WAND_PALETTES[nextStyle]) return;
      wandStyle = nextStyle;
      for (const [k, m] of Object.entries(wandMeshes)) {
        m.visible = k === wandStyle;
      }
      try {
        localStorage.setItem('night.wand', wandStyle);
      } catch {}
      const sel = document.getElementById('wandStyle');
      if (sel) sel.value = wandStyle;
      window.__HOGWARTS_UI__?.forceRender();
      if (!silent) {
        const msg = wandStyle === 'none' ? '已隐藏手持魔杖' : `已切换魔杖：${WAND_PALETTES[wandStyle].label}`;
        window.__HOGWARTS_UI__?.toast(`✦ ${msg}`);
      }
    }

    function syncButton() {
      const btn = document.getElementById('lumosBtn');
      if (btn) btn.textContent = lumosOn ? '开启' : '关闭';
      const sel = document.getElementById('wandStyle');
      if (sel) sel.value = wandStyle;
    }

    function toggle() {
      lumosOn = !lumosOn;
      syncButton();
      if (lumosOn) {
        startGesture('lumos', 0.82, [0.68, 0.90, 1.0]);
        notifyDiscovery('lumos', '荧光闪烁 · 魔杖照明');
        if (!spellHooks?.onLumos?.(lastClock, lastCamPos, true)) {
          window.__HOGWARTS_UI__?.toast('✦ Lumos · 荧光闪烁');
        }
      } else {
        startGesture('nox', 0.42, [0.55, 0.72, 0.95]);
        spellHooks?.onLumos?.(lastClock, lastCamPos, false);
        window.__HOGWARTS_UI__?.toast('Nox · 魔杖微光已熄灭');
      }
    }

    return {
      toggle,
      castRevelio,
      castPatronus,
      castLeviosa,
      castArresto,
      castAguamenti,
      castAccio,
      castLocomotor,
      castIncendio,
      castImmobulus,
      setWandStyle,
      syncButton,
      isOn: () => lumosOn,
      update(clock, camPos, camForward, reflecting) {
        lastClock = clock;
        if (!reflecting) {
          lastCamPos.copy(camPos);
          if (camForward) lastCamFwd.copy(camForward);
        }

        const target = lumosOn ? 1.0 : 0.0;
        lumosStrength += (target - lumosStrength) * 0.16;
        if (Math.abs(target - lumosStrength) < 0.004) lumosStrength = target;
        lumosUniform.value = lumosStrength;

        const levTarget = clock < leviosaEnd ? 1.0 : 0.0;
        if (uniforms.leviosaBoost) {
          uniforms.leviosaBoost.value += (levTarget - uniforms.leviosaBoost.value) * 0.08;
        }

        if (camForward) {
          lumosDirUniform.value.copy(camForward);
          if (!reflecting) {
            if (!prevFwd) {
              prevFwd = camForward.clone();
            } else {
              const dYaw = camForward.x * prevFwd.y - camForward.y * prevFwd.x;
              const dPitch = camForward.z - prevFwd.z;
              swayYaw = Math.max(-0.14, Math.min(0.14, swayYaw * 0.84 + dYaw * 1.4));
              swayPitch = Math.max(-0.10, Math.min(0.10, swayPitch * 0.84 - dPitch * 1.1));
              prevFwd.copy(camForward);
            }
          }
        }

        let gOff = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0 };
        let gesturing = false;
        if (gesture) {
          const gt = (clock - gesture.start) / gesture.duration;
          if (gt >= 1.0) {
            gesture = null;
          } else if (gt >= 0) {
            gOff = evalGesture(gesture.name, gt);
            gesturing = true;
          }
        }

        const breathX = Math.sin(clock * 1.35) * 0.0055;
        const breathY = Math.cos(clock * 1.95) * 0.0065;
        const lumosRaise = lumosStrength * 0.028;

        wandPivot.position.set(
          0.22 + breathX - swayYaw * 0.16 + gOff.dx,
          -0.185 + breathY + lumosRaise - swayPitch * 0.14 + gOff.dy,
          -0.46 + gOff.dz
        );
        wandPivot.rotation.set(
          0.34 + lumosStrength * 0.07 + swayPitch * 0.45 + gOff.rx,
          0.54 + swayYaw * 0.65 + gOff.ry,
          -0.22 + Math.sin(clock * 1.1) * 0.02
        );

        if (!reflecting) {
          wandPivot.updateMatrixWorld(true);
          tipWorldTmp.set(0, 0, -0.422).applyMatrix4(wandPivot.matrixWorld);

          const dt = prevTrailClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.004, clock - prevTrailClock));
          prevTrailClock = clock;

          // 1. Age existing ribbon history nodes
          const ageStep = dt / trailFadeDur;
          for (let i = 0; i < histCount; i++) {
            histAge[i] = Math.min(1.0, histAge[i] + ageStep);
          }

          // 2. Push new wand-tip sample while spell gesture is active
          const pushHist = (x, y, z, age0) => {
            const cap = Math.min(histCount, HIST_MAX - 1);
            for (let i = cap; i > 0; i--) {
              histX[i] = histX[i - 1];
              histY[i] = histY[i - 1];
              histZ[i] = histZ[i - 1];
              histAge[i] = histAge[i - 1];
            }
            histX[0] = x;
            histY[0] = y;
            histZ[0] = z;
            histAge[0] = age0;
            if (histCount < HIST_MAX) histCount++;
          };

          if (gesturing) {
            if (histCount === 0 || Math.hypot(tipWorldTmp.x - histX[0], tipWorldTmp.y - histY[0], tipWorldTmp.z - histZ[0]) > 0.002) {
              pushHist(tipWorldTmp.x, tipWorldTmp.y, tipWorldTmp.z, 0.0);
            }
          }

          // Trim dead tail nodes
          while (histCount > 0 && histAge[histCount - 1] >= 1.0) {
            histCount--;
          }

          // 3. Subdivide with Catmull-Rom spline into silky-smooth camera-facing ribbon mesh
          if (histCount >= 2) {
            ribbonMesh.visible = true;
            const cr = (p0, p1, p2, p3, t) => {
              const t2 = t * t;
              const t3 = t2 * t;
              return 0.5 * (
                (2.0 * p1) +
                (-p0 + p2) * t +
                (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
                (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
              );
            };
            const segs = histCount - 1;
            const smCount = Math.min(RIBBON_N, segs * 4 + 1);
            for (let i = 0; i < smCount; i++) {
              const f = (i / Math.max(1, smCount - 1)) * segs;
              const sIdx = Math.min(segs - 1, Math.floor(f));
              const t = f - sIdx;
              const i0 = Math.max(0, sIdx - 1);
              const i1 = sIdx;
              const i2 = Math.min(histCount - 1, sIdx + 1);
              const i3 = Math.min(histCount - 1, sIdx + 2);
              smX[i] = cr(histX[i0], histX[i1], histX[i2], histX[i3], t);
              smY[i] = cr(histY[i0], histY[i1], histY[i2], histY[i3], t);
              smZ[i] = cr(histZ[i0], histZ[i1], histZ[i2], histZ[i3], t);
              smAge[i] = histAge[i1] + (histAge[i2] - histAge[i1]) * t;
            }

            for (let i = 0; i < RIBBON_N; i++) {
              const idx = Math.min(i, smCount - 1);
              const px = smX[idx];
              const py = smY[idx];
              const pz = smZ[idx];
              const ag = i < smCount ? smAge[idx] : 1.0;

              const iPrev = Math.max(0, idx - 1);
              const iNext = Math.min(smCount - 1, idx + 1);
              let tx = smX[iNext] - smX[iPrev];
              let ty = smY[iNext] - smY[iPrev];
              const tl = Math.hypot(tx, ty);
              if (tl > 1e-5) {
                tx /= tl;
                ty /= tl;
              } else {
                tx = 1;
                ty = 0;
              }
              const nx = -ty;
              const ny = tx;

              // Taper thin at tip, swell gracefully in middle, feather to 0 at tail
              const tipEnv = 0.28 + 0.72 * Math.sin(Math.min(1.0, ag * 5.0) * Math.PI * 0.5);
              const tailEnv = Math.pow(Math.max(0.0, 1.0 - ag), 0.75);
              const halfW = 0.0135 * tipEnv * tailEnv;

              const vL = i * 6;
              rPos[vL] = px + nx * halfW;
              rPos[vL + 1] = py + ny * halfW;
              rPos[vL + 2] = pz;
              rPos[vL + 3] = px - nx * halfW;
              rPos[vL + 4] = py - ny * halfW;
              rPos[vL + 5] = pz;

              rAge[i * 2] = ag;
              rAge[i * 2 + 1] = ag;
            }
            rPosAttr.needsUpdate = true;
            rAgeAttr.needsUpdate = true;
          } else {
            ribbonMesh.visible = false;
          }

          // 4. Spawn & update delicate drifting sparks along the spell gesture
          if (gesturing) {
            spSpawnAcc += dt;
            if (spSpawnAcc >= 0.028) {
              spSpawnAcc = 0;
              const s = spCursor;
              spCursor = (spCursor + 1) % SPARK_N;
              spPos[s * 3] = tipWorldTmp.x + (Math.random() - 0.5) * 0.010;
              spPos[s * 3 + 1] = tipWorldTmp.y + (Math.random() - 0.5) * 0.010;
              spPos[s * 3 + 2] = tipWorldTmp.z + (Math.random() - 0.5) * 0.008;
              spVel[s * 3] = (Math.random() - 0.5) * 0.045;
              spVel[s * 3 + 1] = 0.020 + Math.random() * 0.045;
              spVel[s * 3 + 2] = (Math.random() - 0.5) * 0.025;
              spAge[s] = 0.0;
              spLife[s] = 0.65 + Math.random() * 0.55;
              spSize[s] = 0.65 + Math.random() * 0.85;
            }
          }
          let anySpark = false;
          for (let i = 0; i < SPARK_N; i++) {
            if (spAge[i] < 1.0) {
              spAge[i] = Math.min(1.0, spAge[i] + dt / spLife[i]);
              spPos[i * 3] += spVel[i * 3] * dt;
              spPos[i * 3 + 1] += spVel[i * 3 + 1] * dt;
              spPos[i * 3 + 2] += spVel[i * 3 + 2] * dt;
              if (spAge[i] < 1.0) anySpark = true;
            }
          }
          sparkPoints.visible = anySpark;
          if (anySpark) {
            spPosAttr.needsUpdate = true;
            spAgeAttr.needsUpdate = true;
            spSizeAttr.needsUpdate = true;
          }
        }

        if (revelioAnim) {
          const rt = (clock - revelioAnim.start) / revelioAnim.duration;
          if (rt >= 1.0) {
            revelioAnim = null;
            revSphere.visible = false;
            revUniforms.uAlpha.value = 0.0;
          } else if (rt >= 0) {
            revSphere.visible = !reflecting;
            const radius = 2.0 + Math.pow(rt, 0.72) * 145.0;
            revSphere.scale.setScalar(radius);
            revUniforms.uAlpha.value = Math.sin(rt * Math.PI) * (1.0 - rt * 0.5);
          }
        }

        if (burstAnim) {
          const bt = (clock - burstAnim.start) / burstAnim.duration;
          if (bt >= 1.0) {
            burstAnim = null;
            burstPoints.visible = false;
            burstUniforms.uProgress.value = 1.0;
          } else if (bt >= 0) {
            burstPoints.visible = !reflecting;
            burstUniforms.uProgress.value = bt;
          }
        }

        if (incendioAnim) {
          const it = (clock - incendioAnim.start) / incendioAnim.duration;
          if (it >= 1.0) {
            incendioAnim = null;
            incendioGroup.visible = false;
            incUniforms.uProg.value = 1.0;
            incTipMesh.visible = false;
            incTipMat.uniforms.uPower.value = 0.0;
          } else if (it >= 0) {
            incendioGroup.visible = !reflecting;
            incUniforms.uProg.value = it;
            const tipEnv = Math.min(1.0, it / 0.07) * (1.0 - Math.max(0.0, (it - 0.68) / 0.32));
            incTipMesh.visible = !reflecting && tipEnv > 0.01;
            incTipMat.uniforms.uPower.value = tipEnv;
            for (let ri = 0; ri < incShockRings.length; ri++) {
              const r = incShockRings[ri];
              const rp = Math.max(0, Math.min(1, (it - r.userData.delay) / 0.42));
              r.position.set(0, Math.sin(rp * Math.PI) * 0.14 * Math.pow(rp, 0.8), rp);
              const sc = 0.05 + Math.pow(rp, 1.35) * 0.68;
              r.scale.set(sc, sc, 1);
            }
          }
        }

        if (summonedStagAnim) {
          const st = (clock - summonedStagAnim.start) / summonedStagAnim.duration;
          if (st >= 1.0) {
            summonedStagAnim = null;
            summonedStagRoot.visible = false;
            summonedOpacity.value = 0.0;
            patronusWaveMesh.visible = false;
            waveUniforms.uAlpha.value = 0.0;
          } else if (st >= 0) {
            stagAssets.updatePose(clock);
            summonedStagRoot.visible = true;
            // 3-stage cinematic choreography:
            // 1. Emerge on front-left in crisp 3/4 profile (0..0.20)
            // 2. Sweep gracefully left-to-right across player's view in broadside gallop + emit shield wave (0.20..0.72)
            // 3. Bound skyward & dissolve into silver-blue moonlight mist (0.72..1.0)
            const fadeIn = Math.min(1.0, st / 0.16);
            const fadeOut = st > 0.72 ? Math.max(0.0, 1.0 - (st - 0.72) / 0.28) : 1.0;
            summonedOpacity.value = fadeIn * fadeOut;

            const evalArc = (u) => {
              // Sweeping crescent arc in front of the player
              const fwd = 5.2 + Math.sin(u * Math.PI * 0.78) * 4.8 + u * u * 7.2;
              const lat = -6.8 + u * 17.5 + Math.sin(u * Math.PI) * 1.2;
              const rise = -1.05 + Math.sin(u * Math.PI * 3.2) * 0.28 + Math.pow(Math.max(0, u - 0.55) / 0.45, 1.7) * 5.2;
              return {
                x: summonedStagAnim.origin.x + summonedStagAnim.fwdH.x * fwd + summonedStagAnim.rightH.x * lat,
                y: summonedStagAnim.origin.y + summonedStagAnim.fwdH.y * fwd + summonedStagAnim.rightH.y * lat,
                z: summonedStagAnim.origin.z + rise,
              };
            };

            const p0 = evalArc(st);
            const p1 = evalArc(Math.min(1.0, st + 0.015));
            const dx = p1.x - p0.x;
            const dy = p1.y - p0.y;
            const dz = p1.z - p0.z;

            summonedStagRoot.position.set(p0.x, p0.y, p0.z);
            summonedStagRoot.rotation.order = 'ZXY';
            summonedStagRoot.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
            summonedStagRoot.rotation.x = Math.atan2(dz, Math.max(0.001, Math.hypot(dx, dy))) * 0.55;
            summonedStagRoot.rotation.y = 0;

            // Emit protective Patronus Shield Wave as the stag sweeps across front center
            if (st >= 0.28 && st <= 0.76) {
              const wt = (st - 0.28) / 0.48;
              patronusWaveMesh.visible = !reflecting;
              if (wt < 0.04) {
                patronusWaveMesh.position.set(p0.x, p0.y, p0.z + 1.4);
              }
              patronusWaveMesh.scale.setScalar(1.2 + Math.pow(wt, 0.75) * 16.5);
              waveUniforms.uAlpha.value = Math.sin(wt * Math.PI) * (1.0 - wt * 0.45);
            } else {
              patronusWaveMesh.visible = false;
              waveUniforms.uAlpha.value = 0.0;
            }
          }
        }

        const showVfx = lumosStrength > 0.01;
        tipCore.visible = showVfx;
        coronaPoints.visible = showVfx;
        wispPoints.visible = showVfx;
      },
      syncMainCamera(mainCam) {
        if (!mainCam) return;
        wandCamera.aspect = mainCam.aspect;
        wandCamera.updateProjectionMatrix();
        if (incendioAnim && incendioGroup.visible && wandStyle !== 'none') {
          // Project live wand-tip position through wandCamera -> exact screen NDC, then unproject through mainCam!
          // This guarantees sub-pixel alignment across ANY landmark FOV, aspect ratio, or wand animation frame.
          tipNdcTmp.copy(tipWorldTmp).project(wandCamera);
          incOrigTmp.set(tipNdcTmp.x, tipNdcTmp.y, 0.5).unproject(mainCam);
          incOrigTmp.sub(mainCam.position).normalize().multiplyScalar(0.85).add(mainCam.position);
          const jetLen = Math.max(1.8, incOrigTmp.distanceTo(incTargetTmp));
          incendioGroup.position.copy(incOrigTmp);
          incendioGroup.up.set(0, 0, 1);
          incendioGroup.lookAt(incTargetTmp);
          incendioGroup.scale.set(1, 1, jetLen);
        }
      },
      renderOverlay(renderer, aspect) {
        if (wandStyle === 'none') return;
        if (document.body.classList.contains('arrival')) return;
        wandCamera.aspect = aspect;
        wandCamera.updateProjectionMatrix();
        const prevAutoClear = renderer.autoClear;
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(wandScene, wandCamera);
        renderer.autoClear = prevAutoClear;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 7. 图书馆 · 飞舞归位的魔法书 (Hogwarts Legacy 风格精装皮革古籍 + 多层扇动书页 + V 漂浮咒联动)
  //    The Library spawn: (-74.28, 94.60, 57.71, yaw=120°, pitch=10°)
  //    Hall axis (120°): fwd = (0.866, -0.5), right = (0.5, 0.866)
  // ---------------------------------------------------------------------------
  function buildBookBoardGeometry(THREE, w, h, thickness, xOffset) {
    // 3D beveled box mesh built cleanly with BufferGeometry (no BoxGeometry dependency)
    const x0 = xOffset;
    const x1 = xOffset + w;
    const y0 = -h * 0.5;
    const y1 = h * 0.5;
    const z0 = -thickness * 0.5;
    const z1 = thickness * 0.5;
    const p = [];
    const n = [];
    const uv = [];
    const idx = [];
    const addFace = (a, b, c, d, nx, ny, nz) => {
      const base = p.length / 3;
      p.push(...a, ...b, ...c, ...d);
      for (let k = 0; k < 4; k++) n.push(nx, ny, nz);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    addFace([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1);
    addFace([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1);
    addFace([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0);
    addFace([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0);
    addFace([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0);
    addFace([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    return geo;
  }

  function buildCurvedPageGeometry(THREE, w, h, arch) {
    // Smoothly arched single parchment leaf hinged at x = 0
    const segX = 10;
    const segY = 2;
    const pos = [];
    const nor = [];
    const uv = [];
    const idx = [];
    for (let j = 0; j <= segY; j++) {
      const v = j / segY;
      const y = (v - 0.5) * h;
      for (let i = 0; i <= segX; i++) {
        const u = i / segX;
        const x = u * w;
        const z = Math.sin(u * Math.PI) * arch;
        const dzdx = (Math.cos(u * Math.PI) * Math.PI * arch) / w;
        const nl = Math.hypot(-dzdx, 1.0);
        pos.push(x, y, z);
        nor.push(-dzdx / nl, 0, 1.0 / nl);
        uv.push(u, v);
      }
    }
    for (let j = 0; j < segY; j++) {
      for (let i = 0; i < segX; i++) {
        const a = j * (segX + 1) + i;
        const b = a + 1;
        const c = a + (segX + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    geo.setIndex(idx);
    return geo;
  }

  function createLibraryFlyingBooksEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_LibraryBooks';

    // Grand Library reading hall center (aligned with spawn (-74.28, 94.60, yaw=120°))
    const CX = -66.2;
    const CY = 90.0;
    const FX = 0.8660254;
    const FY = -0.5;
    const RX = 0.5;
    const RY = 0.8660254;

    const coverGeoR = buildBookBoardGeometry(THREE, 0.24, 0.34, 0.016, 0.0);
    const coverGeoL = buildBookBoardGeometry(THREE, 0.24, 0.34, 0.016, -0.24);
    const spineGeo = buildBookBoardGeometry(THREE, 0.056, 0.346, 0.030, -0.028);
    const pageGeoR1 = buildCurvedPageGeometry(THREE, 0.222, 0.316, 0.022);
    const pageGeoR2 = buildCurvedPageGeometry(THREE, 0.218, 0.312, 0.032);
    const pageGeoL1 = buildCurvedPageGeometry(THREE, -0.222, 0.316, 0.022);
    const pageGeoL2 = buildCurvedPageGeometry(THREE, -0.218, 0.312, 0.032);

    const palettes = [
      [0.44, 0.11, 0.12], // Gryffindor aged burgundy leather
      [0.10, 0.28, 0.18], // Slytherin forest emerald leather
      [0.11, 0.18, 0.38], // Ravenclaw midnight navy leather
      [0.34, 0.22, 0.12], // Antique walnut tome
      [0.38, 0.14, 0.22], // Restricted-section plum leather
    ];

    const leviosaBoostUniform = { value: 0.0 };

    function makeLeatherMat(rgb) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uBase: { value: new THREE.Vector3(rgb[0], rgb[1], rgb[2]) },
          uBoost: leviosaBoostUniform,
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vP;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vP = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uBase;
          uniform float uBoost;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vP;
          void main() {
            vec3 N = normalize(vN);
            vec3 V = normalize(cameraPosition - vP);
            vec3 L = normalize(vec3(0.35, -0.25, 0.90));
            float ndl = max(0.0, dot(N, L));
            float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.2);

            // Embossed gilded frame & corner clasps
            float edgeX = min(vUv.x, 1.0 - vUv.x);
            float edgeY = min(vUv.y, 1.0 - vUv.y);
            float border = smoothstep(0.085, 0.065, min(edgeX, edgeY)) * smoothstep(0.032, 0.052, min(edgeX, edgeY));
            float corner = smoothstep(0.14, 0.10, max(edgeX, edgeY));
            float goldMask = clamp(border * 0.85 + corner * 0.95, 0.0, 1.0);

            vec3 leather = uBase * (0.42 + 0.72 * ndl);
            vec3 gold = vec3(0.95, 0.76, 0.34) * (0.55 + 0.65 * ndl);
            vec3 col = mix(leather, gold, goldMask * 0.82);
            // Warm arcane rim aura (brightens on Leviosa)
            col += vec3(0.96, 0.78, 0.38) * rim * (0.34 + 0.38 * uBoost);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
    }

    const pageMat = new THREE.ShaderMaterial({
      uniforms: { uBoost: leviosaBoostUniform },
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vP;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vP = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uBoost;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vP;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vP);
          float ndl = 0.55 + 0.45 * abs(dot(N, normalize(vec3(0.2, -0.3, 0.9))));
          // Aged cream parchment with faint printed ink lines and gilded outer edge
          float margin = step(0.12, vUv.x) * step(vUv.x, 0.88) * step(0.10, vUv.y) * step(vUv.y, 0.90);
          float lines = smoothstep(0.65, 0.92, sin(vUv.y * 92.0)) * margin * 0.18;
          vec3 parch = mix(vec3(0.90, 0.82, 0.65), vec3(0.45, 0.34, 0.22), lines);
          float giltEdge = smoothstep(0.92, 0.99, vUv.x);
          parch = mix(parch, vec3(0.98, 0.82, 0.40), giltEdge * 0.65);
          float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.0);
          vec3 col = parch * ndl + vec3(1.0, 0.86, 0.48) * rim * (0.22 + 0.28 * uBoost);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const spineMat = makeLeatherMat([0.24, 0.14, 0.08]);
    const coverMats = palettes.map((c) => makeLeatherMat(c));

    // 7 distinct flying tomes along graceful non-overlapping flight paths in the Library
    const BOOK_SPECS = [
      { fwdOff: -1.8, latOff: -1.6, zBase: 60.1, rx: 3.4, ry: 2.1, rz: 0.65, speed: 0.34, phase: 0.4, scale: 1.24, pal: 0 },
      { fwdOff: 0.8, latOff: 1.8, zBase: 60.8, rx: 4.2, ry: 2.6, rz: 0.80, speed: -0.29, phase: 1.9, scale: 1.32, pal: 1 },
      { fwdOff: 3.2, latOff: -0.8, zBase: 61.6, rx: 3.8, ry: 2.8, rz: 0.72, speed: 0.31, phase: 3.2, scale: 1.18, pal: 2 },
      { fwdOff: -0.5, latOff: 0.4, zBase: 59.4, rx: 2.9, ry: 1.9, rz: 0.55, speed: -0.37, phase: 4.7, scale: 1.15, pal: 3 },
      { fwdOff: 2.2, latOff: 1.2, zBase: 62.4, rx: 4.6, ry: 2.9, rz: 0.85, speed: 0.26, phase: 5.5, scale: 1.36, pal: 4 },
      { fwdOff: -2.4, latOff: 1.5, zBase: 61.2, rx: 3.2, ry: 2.2, rz: 0.60, speed: 0.33, phase: 2.6, scale: 1.20, pal: 0 },
      { fwdOff: 4.5, latOff: -1.9, zBase: 60.5, rx: 3.6, ry: 2.4, rz: 0.70, speed: -0.28, phase: 0.9, scale: 1.26, pal: 2 },
    ];

    const books = BOOK_SPECS.map((sp) => {
      const root = new THREE.Object3D();
      root.scale.setScalar(sp.scale);

      const spine = new THREE.Mesh(spineGeo, spineMat);
      root.add(spine);

      const wingR = new THREE.Object3D();
      wingR.position.set(0.022, 0, 0);
      wingR.add(new THREE.Mesh(coverGeoR, coverMats[sp.pal]));
      const pageR1 = new THREE.Mesh(pageGeoR1, pageMat);
      pageR1.position.set(0, 0, 0.012);
      const pageR2 = new THREE.Mesh(pageGeoR2, pageMat);
      pageR2.position.set(0, 0, 0.018);
      wingR.add(pageR1);
      wingR.add(pageR2);
      root.add(wingR);

      const wingL = new THREE.Object3D();
      wingL.position.set(-0.022, 0, 0);
      wingL.add(new THREE.Mesh(coverGeoL, coverMats[sp.pal]));
      const pageL1 = new THREE.Mesh(pageGeoL1, pageMat);
      pageL1.position.set(0, 0, 0.012);
      const pageL2 = new THREE.Mesh(pageGeoL2, pageMat);
      pageL2.position.set(0, 0, 0.018);
      wingL.add(pageL1);
      wingL.add(pageL2);
      root.add(wingL);

      group.add(root);
      return { sp, root, wingL, wingR, pageL1, pageL2, pageR1, pageR2 };
    });

    // Soft golden arcane dust motes drifting around the flying books
    const DUST_N = 140;
    const rand = mulberry32(19930901);
    const dPos = new Float32Array(DUST_N * 3);
    const dSeed = new Float32Array(DUST_N * 3);
    for (let i = 0; i < DUST_N; i++) {
      const lf = (rand() - 0.5) * 14.0;
      const lr = (rand() - 0.5) * 8.5;
      dPos[i * 3] = CX + FX * lf + RX * lr;
      dPos[i * 3 + 1] = CY + FY * lf + RY * lr;
      dPos[i * 3 + 2] = 58.2 + rand() * 5.8;
      dSeed[i * 3] = rand() * Math.PI * 2;
      dSeed[i * 3 + 1] = 0.5 + rand() * 0.9;
      dSeed[i * 3 + 2] = 0.6 + rand() * 0.9;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeed, 3));
    const dustMat = new THREE.ShaderMaterial({
      uniforms: {
        clock: uniforms.clock,
        pixels: uniforms.pixels,
        uBoost: leviosaBoostUniform,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float clock;
        uniform float pixels;
        uniform float uBoost;
        varying float vAlpha;
        void main() {
          float ph = aSeed.x;
          float sp = aSeed.y;
          vec3 p = position;
          p.x += sin(clock * 0.35 * sp + ph) * 0.45;
          p.y += cos(clock * 0.31 * sp + ph * 1.4) * 0.45;
          p.z += sin(clock * 0.48 * sp + ph * 2.1) * 0.32 + uBoost * 0.35;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float dist = max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
          float tw = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(clock * 2.1 * sp + ph * 3.0), 2.0);
          vAlpha = tw * (0.34 + 0.28 * uBoost) * smoothstep(26.0, 5.0, dist);
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.026 * aSeed.z) / dist, 1.5, 6.5);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float m = exp(-dot(q, q) * 24.0);
          if (m < 0.02) discard;
          gl_FragColor = vec4(vec3(1.05, 0.84, 0.42) * m * vAlpha, m * vAlpha);
        }
      `,
    });
    const dustPts = new THREE.Points(dustGeo, dustMat);
    dustPts.frustumCulled = false;
    dustPts.renderOrder = 8;
    group.add(dustPts);

    scene.add(group);

    let leviosaEnd = 0;

    function evalBookPos(sp, t, boost) {
      const rate = sp.speed * (1.0 + boost * 1.35);
      const a = t * rate + sp.phase;
      // Graceful figure-8 / hovering Library orbit
      const lf = sp.fwdOff + Math.cos(a) * sp.rx;
      const lr = sp.latOff + Math.sin(a * 1.5 + sp.phase * 0.5) * sp.ry;
      const lz = sp.zBase + Math.sin(a * 2.0) * sp.rz + boost * 0.45 * Math.sin(t * 2.8 + sp.phase);
      return {
        x: CX + FX * lf + RX * lr,
        y: CY + FY * lf + RY * lr,
        z: lz,
      };
    }

    return {
      group,
      isInside(camPos) {
        return Math.hypot(camPos.x - CX, camPos.y - CY) < 18 && camPos.z > 53 && camPos.z < 68;
      },
      triggerLeviosa(clock) {
        leviosaEnd = clock + 4.2;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const dist = Math.hypot(camPos.x - CX, camPos.y - CY);
        group.visible = dist < 24 && camPos.z > 51 && camPos.z < 72;
        if (!group.visible) return false;

        const targetBoost = clock < leviosaEnd ? 1.0 : 0.0;
        leviosaBoostUniform.value += (targetBoost - leviosaBoostUniform.value) * 0.08;
        const b = leviosaBoostUniform.value;

        for (const bk of books) {
          const p0 = evalBookPos(bk.sp, clock, b);
          const p1 = evalBookPos(bk.sp, clock + 0.05, b);
          const dx = p1.x - p0.x;
          const dy = p1.y - p0.y;
          const dz = p1.z - p0.z;

          bk.root.position.set(p0.x, p0.y, p0.z);
          bk.root.rotation.order = 'ZXY';
          bk.root.rotation.z = Math.atan2(dy, dx) - Math.PI * 0.5;
          bk.root.rotation.x = Math.atan2(dz, Math.max(0.01, Math.hypot(dx, dy))) * 0.65 + 0.14;
          bk.root.rotation.y = Math.sin(clock * 0.9 + bk.sp.phase) * 0.16;

          // Organic bird-like cover flap with staggered inner parchment page ripple
          const flapFreq = (4.2 + (bk.sp.pal % 3) * 0.55) * (1.0 + b * 0.75);
          const flapWave = Math.sin(clock * flapFreq + bk.sp.phase * 2.3);
          const coverAng = 0.24 + flapWave * 0.52;
          const pageLag1 = 0.34 + Math.sin(clock * flapFreq + bk.sp.phase * 2.3 - 0.35) * 0.44;
          const pageLag2 = 0.46 + Math.sin(clock * flapFreq + bk.sp.phase * 2.3 - 0.72) * 0.34;

          bk.wingR.rotation.y = -coverAng;
          bk.wingL.rotation.y = coverAng;
          bk.pageR1.rotation.y = -(pageLag1 - coverAng);
          bk.pageR2.rotation.y = -(pageLag2 - coverAng);
          bk.pageL1.rotation.y = pageLag1 - coverAng;
          bk.pageL2.rotation.y = pageLag2 - coverAng;
        }

        return dist < 15;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 8. 西翼石廊 · 活点地图金光足迹 (MinaLima 手绘鞋跟/前掌轮廓 + 先跟后掌踩踏 + 墨水晕染消散 + K 键显影)
  //    West Wing spawn: (-89.64, 93.95, 57.80, yaw=30°)
  //    Exact walkable corridor path from Track 1 curving around West Wing toward Library
  // ---------------------------------------------------------------------------
  function sampleFloorZ(chunks, x, y, maxZ, fallbackZ) {
    let bestZ = -Infinity;
    for (const chunk of chunks) {
      const geo = chunk.geometry;
      if (!geo || !geo.boundingBox) continue;
      const bb = geo.boundingBox;
      if (x < bb.min.x - 0.5 || x > bb.max.x + 0.5 || y < bb.min.y - 0.5 || y > bb.max.y + 0.5) continue;
      if (bb.min.z > maxZ || bb.max.z < fallbackZ - 3.0) continue;
      const pos = geo.attributes.position;
      const idx = geo.index;
      if (!pos || !idx) continue;
      const arr = pos.array;
      const ind = idx.array;
      for (let t = 0; t < ind.length; t += 3) {
        const i0 = ind[t] * 3;
        const i1 = ind[t + 1] * 3;
        const i2 = ind[t + 2] * 3;
        const ax = arr[i0], ay = arr[i0 + 1], az = arr[i0 + 2];
        const bx = arr[i1], by = arr[i1 + 1], bz = arr[i1 + 2];
        const cx = arr[i2], cy = arr[i2 + 1], cz = arr[i2 + 2];
        if (az > maxZ && bz > maxZ && cz > maxZ) continue;
        if (Math.max(ax, bx, cx) < x || Math.min(ax, bx, cx) > x) continue;
        if (Math.max(ay, by, cy) < y || Math.min(ay, by, cy) > y) continue;
        // 2D barycentric test in XY
        const v0x = cx - ax, v0y = cy - ay;
        const v1x = bx - ax, v1y = by - ay;
        const v2x = x - ax, v2y = y - ay;
        const d00 = v0x * v0x + v0y * v0y;
        const d01 = v0x * v1x + v0y * v1y;
        const d02 = v0x * v2x + v0y * v2y;
        const d11 = v1x * v1x + v1y * v1y;
        const d12 = v1x * v2x + v1y * v2y;
        const denom = d00 * d11 - d01 * d01;
        if (Math.abs(denom) < 1e-6) continue;
        const u = (d11 * d02 - d01 * d12) / denom;
        const v = (d00 * d12 - d01 * d02) / denom;
        if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) {
          const z = az + u * (cz - az) + v * (bz - az);
          if (z <= maxZ && z > bestZ) bestZ = z;
        }
      }
    }
    return bestZ > fallbackZ - 2.5 ? bestZ : fallbackZ;
  }

  function createMaraudersMapFootprintsEasterEgg(THREE, scene, chunks, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_MarauderFootprints';

    // Exact walkable corridor waypoints through West Wing toward the Library arch
    const rawPts = [
      [-92.2, 89.6],
      [-90.9, 91.9],
      [-89.6, 94.0],
      [-88.3, 96.2],
      [-87.05, 98.28],
      [-85.51, 99.77],
      [-83.86, 99.93],
      [-81.94, 99.03],
      [-79.95, 97.94],
    ];

    // Dense Catmull-Rom corridor centerline with exact sampled stone floor Z
    const dense = [];
    let accLen = 0;
    const SUB = 10;
    for (let s = 0; s < rawPts.length - 1; s++) {
      const p0 = rawPts[Math.max(0, s - 1)];
      const p1 = rawPts[s];
      const p2 = rawPts[s + 1];
      const p3 = rawPts[Math.min(rawPts.length - 1, s + 2)];
      const cr = (a, b, c, d, t) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      for (let k = 0; k < SUB; k++) {
        const t = k / SUB;
        const x = cr(p0[0], p1[0], p2[0], p3[0], t);
        const y = cr(p0[1], p1[1], p2[1], p3[1], t);
        if (dense.length > 0) {
          const prev = dense[dense.length - 1];
          accLen += Math.hypot(x - prev.x, y - prev.y);
        }
        dense.push({ x, y, dist: accLen });
      }
    }
    const totalLen = accLen;

    function sampleCorridor(dist, latOffset) {
      const d = ((dist % totalLen) + totalLen) % totalLen;
      let j = 0;
      while (j < dense.length - 2 && dense[j + 1].dist < d) j++;
      const a = dense[j];
      const b = dense[j + 1];
      const f = (d - a.dist) / Math.max(1e-4, b.dist - a.dist);
      const cx = a.x + (b.x - a.x) * f;
      const cy = a.y + (b.y - a.y) * f;
      const tx = b.x - a.x;
      const ty = b.y - a.y;
      const tl = Math.hypot(tx, ty) || 1;
      const nx = -ty / tl;
      const ny = tx / tl;
      const fx = cx + nx * latOffset;
      const fy = cy + ny * latOffset;
      return {
        x: fx,
        y: fy,
        z: sampleFloorZ(chunks, fx, fy, 57.3, 56.06) + 0.036,
        angle: Math.atan2(ty, tx) - Math.PI * 0.5,
      };
    }

    const revelioBoostUniform = { value: 0.0 };
    const footGeo = new THREE.PlaneGeometry(0.18, 0.36, 1, 1);
    const pawGeo = new THREE.PlaneGeometry(0.12, 0.13, 1, 1);

    // 1. Authentic MinaLima hand-inked shoeprint shader (light shoes for Harry, heavier boots for Filch)
    function makeFootMat(side, heavy) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uAge: { value: 10.0 },
          uSide: { value: side },
          uHeavy: { value: heavy ? 1.0 : 0.0 },
          uBoost: revelioBoostUniform,
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uAge;
          uniform float uSide;
          uniform float uHeavy;
          uniform float uBoost;
          varying vec2 vUv;

          float hash2(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float noise2(vec2 x) {
            vec2 i = floor(x);
            vec2 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
              mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }

          void main() {
            if (uAge < 0.0 || uAge > 5.0) discard;
            float x = (vUv.x - 0.5) * 2.0 * uSide;
            float y = vUv.y;
            float inkN = noise2(vUv * 13.0) * 0.65 + noise2(vUv * 29.0) * 0.35;

            // Heel (broader squared boot heel when uHeavy > 0.5)
            float hw = mix(0.41, 0.52, uHeavy);
            vec2 hq = vec2((x - 0.02) / hw, (y - 0.205) / 0.125);
            float dHeel = mix(length(hq) - 1.0, max(abs(hq.x), abs(hq.y)) - 0.92, uHeavy * 0.55);

            // Sculpted anatomical forefoot / sole
            float archCurve = -0.10 * sin((y - 0.42) * 3.14159 / 0.50);
            float widthMod = mix(0.54, 0.62, uHeavy) - 0.14 * smoothstep(0.68, 0.92, y) - 0.12 * smoothstep(0.56, 0.42, y);
            vec2 sq = vec2((x - archCurve) / widthMod, (y - 0.675) / 0.235);
            float dSole = length(sq) - 1.0;

            float sdf = min(dHeel, dSole) + (inkN - 0.5) * 0.14;

            // Heel-to-toe rolling stamp animation
            float rollFront = clamp(uAge / 0.25, 0.0, 1.25);
            float stampMask = smoothstep(y - 0.14, y + 0.04, rollFront);

            float lifeT = clamp((uAge - 0.35) / 4.65, 0.0, 1.0);
            float erode = lifeT * 0.85 + (inkN - 0.5) * lifeT * 0.55;
            float shape = 1.0 - smoothstep(-0.08 - erode * 0.35, 0.12 - erode * 0.35, sdf + erode * 0.45);
            float rimGlow = exp(-abs(sdf) * 7.0) * 0.48;

            float fade = pow(1.0 - lifeT, 1.35) * stampMask;
            float alpha = clamp((shape * 0.66 + rimGlow * shape * 0.42) * fade * (0.58 + 0.42 * uBoost), 0.0, 0.64);
            if (alpha < 0.008) discard;

            vec3 inkCol = mix(vec3(0.92, 0.68, 0.26), vec3(1.08, 0.92, 0.52), rimGlow + uBoost * 0.35);
            gl_FragColor = vec4(inkCol * alpha * 1.12, alpha);
          }
        `,
      });
    }

    // 2. Mrs. Norris heart-pad + 4-toe cat pawprint SDF shader
    function makeCatPawMat() {
      return new THREE.ShaderMaterial({
        uniforms: {
          uAge: { value: 10.0 },
          uBoost: revelioBoostUniform,
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uAge;
          uniform float uBoost;
          varying vec2 vUv;

          float sdEllipse(vec2 p, vec2 c, vec2 r, float ang) {
            vec2 q = p - c;
            float ca = cos(ang), sa = sin(ang);
            q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
            return length(q / r) - 1.0;
          }

          void main() {
            if (uAge < 0.0 || uAge > 4.2) discard;
            vec2 p = vUv * 2.0 - 1.0;
            // Main metacarpal pad + 4 delicate oval toe pads
            float dMain = sdEllipse(p, vec2(0.0, -0.26), vec2(0.36, 0.28), 0.0);
            float dT1 = sdEllipse(p, vec2(-0.50, 0.14), vec2(0.14, 0.22), -0.38);
            float dT2 = sdEllipse(p, vec2(-0.18, 0.42), vec2(0.14, 0.24), -0.12);
            float dT3 = sdEllipse(p, vec2(0.18, 0.42), vec2(0.14, 0.24), 0.12);
            float dT4 = sdEllipse(p, vec2(0.50, 0.14), vec2(0.14, 0.22), 0.38);
            float sdf = min(dMain, min(min(dT1, dT2), min(dT3, dT4)));

            float lifeT = clamp((uAge - 0.22) / 3.98, 0.0, 1.0);
            float shape = 1.0 - smoothstep(-0.12, 0.16, sdf + lifeT * 0.45);
            float fade = pow(1.0 - lifeT, 1.32) * smoothstep(0.0, 0.12, uAge);
            float alpha = clamp(shape * fade * (0.64 + 0.38 * uBoost), 0.0, 0.64);
            if (alpha < 0.008) discard;
            vec3 col = mix(vec3(0.95, 0.72, 0.30), vec3(1.10, 0.94, 0.56), uBoost * 0.42);
            gl_FragColor = vec4(col * alpha * 1.12, alpha);
          }
        `,
      });
    }

    // 3. MinaLima double-folded swallowtail parchment scroll name banner (512x128 CanvasTexture on curved 3D ribbon)
    function createParchmentBanner(name, scale = 1.0) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 512, 128);

      const cx = 256;
      const cy = 64;
      const w = Math.min(410, Math.max(250, name.length * 24 + 92));
      const h = 62;

      const drawTail = (dir) => {
        ctx.fillStyle = '#9a6e34';
        ctx.strokeStyle = 'rgba(72, 42, 16, 0.88)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx + dir * (w * 0.5 - 12), cy - h * 0.22);
        ctx.lineTo(cx + dir * (w * 0.5 + 38), cy - h * 0.22);
        ctx.lineTo(cx + dir * (w * 0.5 + 22), cy + h * 0.16);
        ctx.lineTo(cx + dir * (w * 0.5 + 38), cy + h * 0.56);
        ctx.lineTo(cx + dir * (w * 0.5 - 12), cy + h * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(58, 34, 12, 0.66)';
        ctx.beginPath();
        ctx.moveTo(cx + dir * (w * 0.5), cy + h * 0.44);
        ctx.lineTo(cx + dir * (w * 0.5 - 16), cy + h * 0.56);
        ctx.lineTo(cx + dir * (w * 0.5 - 16), cy + h * 0.34);
        ctx.closePath();
        ctx.fill();
      };
      drawTail(-1);
      drawTail(1);

      const grad = ctx.createLinearGradient(cx - w * 0.5, cy, cx + w * 0.5, cy);
      grad.addColorStop(0, '#c49b56');
      grad.addColorStop(0.18, '#e8cf96');
      grad.addColorStop(0.5, '#f4e2b8');
      grad.addColorStop(0.82, '#e6cb90');
      grad.addColorStop(1, '#c09652');

      ctx.shadowColor = 'rgba(235, 188, 92, 0.45)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#5a3614';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.5, cy - h * 0.48);
      ctx.quadraticCurveTo(cx, cy - h * 0.48 - 11, cx + w * 0.5, cy - h * 0.48);
      ctx.lineTo(cx + w * 0.5, cy + h * 0.48);
      ctx.quadraticCurveTo(cx, cy + h * 0.48 - 11, cx - w * 0.5, cy + h * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(116, 74, 28, 0.58)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.5 + 10, cy - h * 0.48 + 8);
      ctx.quadraticCurveTo(cx, cy - h * 0.48 - 2, cx + w * 0.5 - 10, cy - h * 0.48 + 8);
      ctx.moveTo(cx - w * 0.5 + 10, cy + h * 0.48 - 8);
      ctx.quadraticCurveTo(cx, cy + h * 0.48 - 18, cx + w * 0.5 - 10, cy + h * 0.48 - 8);
      ctx.stroke();

      ctx.fillStyle = 'rgba(104, 64, 24, 0.78)';
      ctx.beginPath();
      ctx.arc(cx - w * 0.5 + 20, cy - 2, 3.6, 0, Math.PI * 2);
      ctx.arc(cx + w * 0.5 - 20, cy - 2, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#331c09';
      ctx.font = 'italic 600 34px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, cx, cy - 3);

      const tex = new THREE.CanvasTexture(c);
      // Curved 12-segment 3D ribbon mesh standing upright in Z-up
      const geo = new THREE.PlaneGeometry(0.86 * scale, 0.215 * scale, 12, 1);
      const posAttr = geo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const y = posAttr.getY(i);
        const arch = Math.cos((x / (0.43 * scale)) * Math.PI * 0.5) * 0.04;
        // Rotate plane from XY to XZ (upright in Z-up)
        posAttr.setXYZ(i, x, arch, y);
      }
      posAttr.needsUpdate = true;

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTex: { value: tex },
          uBoost: revelioBoostUniform,
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uTex;
          uniform float uBoost;
          varying vec2 vUv;
          void main() {
            vec4 tex = texture2D(uTex, vUv);
            if (tex.a < 0.02) discard;
            float op = mix(0.46, 0.96, uBoost);
            vec3 col = tex.rgb * (0.86 + 0.24 * uBoost);
            gl_FragColor = vec4(col, tex.a * op);
          }
        `,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 14;
      group.add(mesh);
      return mesh;
    }

    // 4. Antique Marauder's Map compass-rose architectural ink overlay on corridor floor (reveals on K)
    const compassPos = sampleCorridor(totalLen * 0.34, 0.0);
    const compassGeo = new THREE.PlaneGeometry(4.8, 4.8, 1, 1);
    const compassMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.clock,
        uBoost: revelioBoostUniform,
      },
      transparent: true,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uBoost;
        varying vec2 vUv;
        void main() {
          if (uBoost < 0.01) discard;
          vec2 q = (vUv - 0.5) * 2.0;
          float r = length(q);
          if (r > 1.0) discard;
          float ang = atan(q.y, q.x);
          float ring1 = exp(-abs(r - 0.88) * 55.0);
          float ring2 = exp(-abs(r - 0.72) * 55.0) * step(0.0, sin(ang * 24.0 + uTime * 0.5));
          float ring3 = exp(-abs(r - 0.24) * 55.0);
          float spokes = exp(-abs(sin(ang * 4.0)) * 38.0) * smoothstep(0.22, 0.28, r) * (1.0 - smoothstep(0.84, 0.92, r));
          float ink = clamp((ring1 + ring2 * 0.7 + ring3 + spokes * 0.85) * uBoost * 0.42, 0.0, 0.46);
          if (ink < 0.006) discard;
          gl_FragColor = vec4(vec3(0.95, 0.76, 0.36) * ink * 1.15, ink);
        }
      `,
    });
    const compassMesh = new THREE.Mesh(compassGeo, compassMat);
    compassMesh.position.set(compassPos.x, compassPos.y, compassPos.z - 0.008);
    compassMesh.frustumCulled = false;
    compassMesh.renderOrder = 8;
    group.add(compassMesh);

    // Dynamic pooled step slots for 3 characters (Harry Potter, Argus Filch, Mrs. Norris)
    function createStepPool(count, isPaw, heavy) {
      const pool = [];
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1.0 : 1.0;
        const mat = isPaw ? makeCatPawMat() : makeFootMat(side, heavy);
        const mesh = new THREE.Mesh(isPaw ? pawGeo : footGeo, mat);
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = 9;
        group.add(mesh);
        pool.push({ mesh, mat, age: 10.0 });
      }
      return { pool, cursor: 0 };
    }

    const harryPool = createStepPool(12, false, false);
    const filchPool = createStepPool(12, false, true);
    const norrisPool = createStepPool(14, true, false);

    function stampPool(p, pos, angle, side) {
      const slot = p.pool[p.cursor];
      p.cursor = (p.cursor + 1) % p.pool.length;
      slot.mesh.position.set(pos.x, pos.y, pos.z);
      slot.mesh.rotation.z = angle;
      if (slot.mat.uniforms.uSide) slot.mat.uniforms.uSide.value = side;
      slot.age = 0.0;
      slot.mat.uniforms.uAge.value = 0.0;
      slot.mesh.visible = true;
    }

    const harryBanner = createParchmentBanner('Harry Potter', 1.0);
    const filchBanner = createParchmentBanner('Argus Filch', 1.0);
    const norrisBanner = createParchmentBanner('Mrs. Norris', 0.88);

    scene.add(group);

    let revelioEnd = 0;
    let revelioWasActive = false;
    let prevClock = -1;

    // Independent character simulation state
    let harryDist = 2.4;
    let harryStepAcc = 0;
    let harrySide = 1;
    let harryFreezeTimer = 0;
    let harryFreezeCooldown = 0;
    let harryDartTimer = 0;

    let filchDist = totalLen * 0.52;
    let filchStepAcc = 0;
    let filchSide = 1;
    let norrisStepAcc = 0;
    let norrisSide = 1;

    return {
      group,
      isNear(camPos) {
        return Math.hypot(camPos.x + 87.5, camPos.y - 96.5) < 16 && camPos.z > 53 && camPos.z < 64;
      },
      triggerRevelio(clock) {
        revelioEnd = clock + 5.4;
        revelioWasActive = true;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const distToCorridor = Math.hypot(camPos.x + 87.5, camPos.y - 96.5);
        group.visible = distToCorridor < 15 && camPos.z > 52 && camPos.z < 66;
        if (!group.visible) return false;

        const dt = prevClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.004, clock - prevClock));
        prevClock = clock;

        const revActive = clock < revelioEnd;
        if (revelioWasActive && !revActive) {
          revelioWasActive = false;
          window.__HOGWARTS_UI__?.toast('✦ 恶作剧完毕 (Mischief Managed)');
        }
        const targetBoost = revActive ? 1.0 : 0.0;
        revelioBoostUniform.value += (targetBoost - revelioBoostUniform.value) * 0.09;

        // 1. Harry Potter (freezes & plants paired stance when passing near the player, then darts briskly!)
        const hCenter = sampleCorridor(harryDist, -0.45);
        const distPlayerToHarry = Math.hypot(camPos.x - hCenter.x, camPos.y - hCenter.y);
        if (harryFreezeCooldown > 0) harryFreezeCooldown -= dt;
        if (harryFreezeTimer <= 0 && harryFreezeCooldown <= 0 && distPlayerToHarry < 4.2) {
          harryFreezeTimer = 1.85;
          harryFreezeCooldown = 12.0;
          // Plant paired sudden-stop stance
          const leftStop = sampleCorridor(harryDist, -0.58);
          const rightStop = sampleCorridor(harryDist, -0.32);
          stampPool(harryPool, leftStop, leftStop.angle + 0.18, -1);
          stampPool(harryPool, rightStop, rightStop.angle + 0.24, 1);
        }

        if (harryFreezeTimer > 0) {
          harryFreezeTimer -= dt;
          if (harryFreezeTimer <= 0) harryDartTimer = 2.4;
        } else {
          const speedMult = harryDartTimer > 0 ? 1.75 : 1.0;
          if (harryDartTimer > 0) harryDartTimer -= dt;
          harryDist = (harryDist + dt * 1.25 * speedMult) % totalLen;
          harryStepAcc += dt * speedMult;
          if (harryStepAcc >= 0.48) {
            harryStepAcc = 0;
            const p = sampleCorridor(harryDist, -0.45 + harrySide * 0.135);
            stampPool(harryPool, p, p.angle, harrySide);
            harrySide *= -1;
          }
        }

        // 2. Argus Filch (steady heavy boots patrolling right side) + Mrs. Norris (4-toe cat paws trailing behind)
        filchDist = (filchDist + dt * 0.96) % totalLen;
        filchStepAcc += dt;
        if (filchStepAcc >= 0.62) {
          filchStepAcc = 0;
          const p = sampleCorridor(filchDist, 0.42 + filchSide * 0.15);
          stampPool(filchPool, p, p.angle, filchSide);
          filchSide *= -1;
        }

        const norrisDist = (filchDist - 1.65 + totalLen) % totalLen;
        norrisStepAcc += dt;
        if (norrisStepAcc >= 0.26) {
          norrisStepAcc = 0;
          const p = sampleCorridor(norrisDist, 0.78 + norrisSide * 0.065);
          stampPool(norrisPool, p, p.angle, norrisSide);
          norrisSide *= -1;
        }

        // 3. Age all pooled footprints
        for (const p of [harryPool, filchPool, norrisPool]) {
          for (const slot of p.pool) {
            if (slot.mesh.visible) {
              slot.age += dt;
              slot.mat.uniforms.uAge.value = slot.age;
              if (slot.age > 5.0) slot.mesh.visible = false;
            }
          }
        }

        // 4. Float & face MinaLima parchment banners gently toward the player
        const faceYaw = (bx, by) => Math.atan2(camPos.y - by, camPos.x - bx) - Math.PI * 0.5;
        const hPos = sampleCorridor(harryDist, -0.45);
        harryBanner.position.set(hPos.x, hPos.y, hPos.z + 0.52 + Math.sin(clock * 2.1) * 0.035);
        harryBanner.rotation.z = faceYaw(hPos.x, hPos.y);

        const fPos = sampleCorridor(filchDist, 0.42);
        filchBanner.position.set(fPos.x, fPos.y, fPos.z + 0.52 + Math.sin(clock * 1.8 + 1.2) * 0.035);
        filchBanner.rotation.z = faceYaw(fPos.x, fPos.y);

        const nPos = sampleCorridor(norrisDist, 0.78);
        norrisBanner.position.set(nPos.x, nPos.y, nPos.z + 0.34 + Math.sin(clock * 2.5 + 2.4) * 0.03);
        norrisBanner.rotation.z = faceYaw(nPos.x, nPos.y);

        return distToCorridor < 13;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 9. 霍格沃茨城堡夜空 · 庆典烟花秀 (11秒四幕齐射 + 四学院原著极简描边院徽 + 伴生小烟花 + 魔法窜天猴)
  //    发射区高悬主城堡尖塔上方 (CX=40, CY=-65, z=165..225)，原生融入主引擎黑湖实时镜面倒影！
  // ---------------------------------------------------------------------------
  function createCastleFireworksEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_CastleFireworks';

    // Castle skyline center shifted rightward (Grand Staircase -> Astronomy Tower -> Greenhouses)
    // Clears the Full Moon on the far left while filling the right sky above Greenhouses!
    const CX = -18.0;
    const CY = 8.0;
    const AX = -0.62;
    const AY = 0.78;
    const LAUNCH_Z = 82.0;
    const S = 3.25; // Grand photographic scale across 280-360m Hogwarts Castle skyline

    function skyCoord(lat, zHeight, depthOff = 0) {
      return [
        CX + AX * lat * S * 1.15 - AY * depthOff * S,
        CY + AY * lat * S * 1.15 + AX * depthOff * S,
        112.0 + (zHeight - 16.0) * 3.6,
      ];
    }

    // Lazy-load 4 canon House crest textures (2.1 MB saved on initial page load; loads on first fireworks show!)
    const CREST_URLS = [
      'assets/crest_gryffindor.jpg',
      'assets/crest_slytherin.jpg',
      'assets/crest_ravenclaw.jpg',
      'assets/crest_hufflepuff.jpg',
    ];
    let crestsLoaded = false;
    const CREST_TEX = CREST_URLS.map(() => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 512, 512);
      const tex = new THREE.CanvasTexture(c);
      tex._ctx = ctx;
      return tex;
    });
    function ensureCrestTexturesLoaded() {
      if (crestsLoaded) return;
      crestsLoaded = true;
      CREST_URLS.forEach((url, idx) => {
        const img = new Image();
        img.onload = () => {
          CREST_TEX[idx]._ctx.drawImage(img, 0, 0, 512, 512);
          CREST_TEX[idx].needsUpdate = true;
        };
        img.src = url;
      });
    }

    const HOUSE_PALETTES = [
      { outer: [1.0, 0.22, 0.18], inner: [1.0, 0.82, 0.30] },  // Gryffindor scarlet & gold
      { outer: [0.16, 0.94, 0.48], inner: [0.88, 1.0, 0.92] }, // Slytherin emerald & silver
      { outer: [0.24, 0.56, 1.0], inner: [0.92, 0.68, 0.34] }, // Ravenclaw book-canon blue & bronze
      { outer: [1.0, 0.78, 0.18], inner: [1.0, 0.94, 0.64] },  // Hufflepuff honey-gold & amber
    ];

    // 10-segment curved luminous Gaussian glow ribbon pool (native Z-up!)
    const MAX_SPARKS = 1150;
    const HIST = 10;
    const RIBBON_VERTS = MAX_SPARKS * HIST * 2;
    const RIBBON_TRIS = MAX_SPARKS * (HIST - 1) * 2;

    const rPos = new Float32Array(RIBBON_VERTS * 3);
    const rCol = new Float32Array(RIBBON_VERTS * 3);
    const rAlpha = new Float32Array(RIBBON_VERTS);
    const rV = new Float32Array(RIBBON_VERTS);
    const rIdx = new Uint32Array(RIBBON_TRIS * 3);

    let idxPtr = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const baseV = i * HIST * 2;
      for (let k = 0; k < HIST; k++) {
        rV[baseV + k * 2] = 0.0;
        rV[baseV + k * 2 + 1] = 1.0;
        if (k < HIST - 1) {
          const a = baseV + k * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          rIdx[idxPtr++] = a; rIdx[idxPtr++] = b; rIdx[idxPtr++] = c;
          rIdx[idxPtr++] = b; rIdx[idxPtr++] = d; rIdx[idxPtr++] = c;
        }
      }
    }

    const rGeo = new THREE.BufferGeometry();
    const rPosAttr = new THREE.BufferAttribute(rPos, 3);
    const rColAttr = new THREE.BufferAttribute(rCol, 3);
    const rAlAttr = new THREE.BufferAttribute(rAlpha, 1);
    rGeo.setAttribute('position', rPosAttr);
    rGeo.setAttribute('aColor', rColAttr);
    rGeo.setAttribute('aAlpha', rAlAttr);
    rGeo.setAttribute('aV', new THREE.BufferAttribute(rV, 1));
    rGeo.setIndex(new THREE.BufferAttribute(rIdx, 1));

    const rMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aAlpha;
        attribute float aV;
        varying vec3 vCol;
        varying float vAlpha;
        varying float vV;
        void main() {
          vCol = aColor;
          vAlpha = aAlpha;
          vV = aV;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vAlpha;
        varying float vV;
        void main() {
          if (vAlpha < 0.008) discard;
          float edgeDist = abs(vV - 0.5) * 2.0;
          float core = exp(-edgeDist * edgeDist * 14.0);
          float halo = exp(-edgeDist * edgeDist * 2.8) * 0.65;
          vec3 c = mix(vCol, vec3(1.0, 0.98, 0.90), core * 0.62);
          float a = clamp(1.0 - exp(-(core * 0.90 + halo * 0.62) * vAlpha * 1.15), 0.0, 0.78);
          if (a < 0.008) discard;
          gl_FragColor = vec4(c * a * 1.25, a);
        }
      `,
    });
    const ribbonMesh = new THREE.Mesh(rGeo, rMat);
    ribbonMesh.frustumCulled = false;
    ribbonMesh.renderOrder = 14;
    group.add(ribbonMesh);

    // Leading glow star tips & micro-crackle / rocket comet particles
    const tipPos = new Float32Array(MAX_SPARKS * 3);
    const tipCol = new Float32Array(MAX_SPARKS * 3);
    const tipAlpha = new Float32Array(MAX_SPARKS);
    const tipSize = new Float32Array(MAX_SPARKS);

    const MAX_MICRO = 2000;
    const mPos = new Float32Array(MAX_MICRO * 3);
    const mCol = new Float32Array(MAX_MICRO * 3);
    const mAlpha = new Float32Array(MAX_MICRO);
    const mSize = new Float32Array(MAX_MICRO);
    const mVX = new Float32Array(MAX_MICRO);
    const mVY = new Float32Array(MAX_MICRO);
    const mVZ = new Float32Array(MAX_MICRO);
    const mAge = new Float32Array(MAX_MICRO);
    const mLife = new Float32Array(MAX_MICRO);
    const mAlive = new Uint8Array(MAX_MICRO);
    let microCursor = 0;

    function spawnMicro(x, y, z, vx, vy, vz, r, g, b, life, sz = 2.6) {
      const i = microCursor;
      microCursor = (microCursor + 1) % MAX_MICRO;
      mPos[i * 3] = x; mPos[i * 3 + 1] = y; mPos[i * 3 + 2] = z;
      mVX[i] = vx; mVY[i] = vy; mVZ[i] = vz;
      mCol[i * 3] = r; mCol[i * 3 + 1] = g; mCol[i * 3 + 2] = b;
      mSize[i] = sz;
      mAge[i] = 0;
      mLife[i] = life;
      mAlive[i] = 1;
    }

    function createBloomPts(posArr, colArr, alArr, szArr) {
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(posArr, 3);
      const colAttr = new THREE.BufferAttribute(colArr, 3);
      const alAttr = new THREE.BufferAttribute(alArr, 1);
      const szAttr = new THREE.BufferAttribute(szArr, 1);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('aColor', colAttr);
      geo.setAttribute('aAlpha', alAttr);
      geo.setAttribute('aSize', szAttr);
      const mat = new THREE.ShaderMaterial({
        uniforms: { pixels: uniforms.pixels },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aColor;
          attribute float aAlpha;
          attribute float aSize;
          uniform float pixels;
          varying vec3 vCol;
          varying float vAlpha;
          void main() {
            vCol = aColor;
            vAlpha = aAlpha;
            if (vAlpha < 0.01) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 1.0;
              return;
            }
            vec4 mv = viewMatrix * vec4(position, 1.0);
            float dist = max(1.0, -mv.z);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(projectionMatrix[1][1] * pixels * aSize / dist, 2.5, 28.0);
          }
        `,
        fragmentShader: `
          varying vec3 vCol;
          varying float vAlpha;
          void main() {
            if (vAlpha < 0.01) discard;
            vec2 q = gl_PointCoord - 0.5;
            float r2 = dot(q, q);
            float core = exp(-r2 * 40.0);
            float mid = exp(-r2 * 10.5) * 0.62;
            float bloom = exp(-r2 * 3.5) * 0.22;
            vec3 c = mix(vCol, vec3(1.0, 0.99, 0.92), core * 0.78);
            float a = clamp(1.0 - exp(-(core + mid + bloom) * vAlpha * 1.1), 0.0, 0.82);
            if (a < 0.008) discard;
            gl_FragColor = vec4(c * a * 1.22, a);
          }
        `,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 15;
      group.add(pts);
      return { posAttr, colAttr, alAttr, szAttr };
    }

    const skyTips = createBloomPts(tipPos, tipCol, tipAlpha, tipSize);
    const skyMicro = createBloomPts(mPos, mCol, mAlpha, mSize);

    // Per-spark curved trail state (Z-up: gravity pulls along -Z!)
    const hX = new Float32Array(MAX_SPARKS * HIST);
    const hY = new Float32Array(MAX_SPARKS * HIST);
    const hZ = new Float32Array(MAX_SPARKS * HIST);
    const sVX = new Float32Array(MAX_SPARKS);
    const sVY = new Float32Array(MAX_SPARKS);
    const sVZ = new Float32Array(MAX_SPARKS);
    const sR = new Float32Array(MAX_SPARKS);
    const sG = new Float32Array(MAX_SPARKS);
    const sB = new Float32Array(MAX_SPARKS);
    const sAge = new Float32Array(MAX_SPARKS);
    const sLife = new Float32Array(MAX_SPARKS);
    const sDrag = new Float32Array(MAX_SPARKS);
    const sGrav = new Float32Array(MAX_SPARKS);
    const sWidth = new Float32Array(MAX_SPARKS);
    const sBrocade = new Uint8Array(MAX_SPARKS);
    const sCrackle = new Uint8Array(MAX_SPARKS);
    const sAlive = new Uint8Array(MAX_SPARKS);
    const sSampleAcc = new Float32Array(MAX_SPARKS);
    let sparkCursor = 0;

    function spawnSpark(x, y, z, vx, vy, vz, r, g, b, life, drag, grav, width, brocade = 0, crackle = 0) {
      const i = sparkCursor;
      sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
      const hb = i * HIST;
      for (let k = 0; k < HIST; k++) {
        hX[hb + k] = x; hY[hb + k] = y; hZ[hb + k] = z;
      }
      sVX[i] = vx; sVY[i] = vy; sVZ[i] = vz;
      sR[i] = r; sG[i] = g; sB[i] = b;
      sAge[i] = 0;
      sLife[i] = life;
      sDrag[i] = drag;
      sGrav[i] = grav;
      sWidth[i] = width;
      sBrocade[i] = brocade;
      sCrackle[i] = crackle;
      sAlive[i] = 1;
      sSampleAcc[i] = 0;
    }

    const flashes = [];
    const crests = [];
    const quadGeo = new THREE.PlaneGeometry(1, 1);

    function spawnSmokeFlash(x, y, z, r, g, b, maxScale = 95) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uCol: { value: new THREE.Vector3(r, g, b) },
          uAlpha: { value: 0.36 },
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 uCol;
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            vec2 q = (vUv - 0.5) * 2.0;
            float m = exp(-dot(q, q) * 4.4);
            if (m < 0.01) discard;
            float a = m * uAlpha;
            gl_FragColor = vec4(uCol * a, a);
          }
        `,
      });
      const mesh = new THREE.Mesh(quadGeo, mat);
      mesh.position.set(x, y, z);
      mesh.frustumCulled = false;
      mesh.renderOrder = 13;
      group.add(mesh);
      flashes.push({ mesh, mat, age: 0, dur: 0.72, maxScale });
    }

    function spawnCrestOutline(x, y, z, houseIdx) {
      const h = houseIdx % 4;
      const pal = HOUSE_PALETTES[h];
      const tint = new THREE.Vector3(
        pal.outer[0] * 0.55 + pal.inner[0] * 0.45,
        pal.outer[1] * 0.55 + pal.inner[1] * 0.45,
        pal.outer[2] * 0.55 + pal.inner[2] * 0.45
      );
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTex: { value: CREST_TEX[h] },
          uTint: { value: tint },
          uAlpha: { value: 0.0 },
          uDissolve: { value: 0.0 },
          uTime: uniforms.clock,
        },
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform sampler2D uTex;
          uniform vec3 uTint;
          uniform float uAlpha;
          uniform float uDissolve;
          uniform float uTime;
          varying vec2 vUv;

          float hash2(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float noise2(vec2 x) {
            vec2 i = floor(x);
            vec2 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
              mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float lumAt(vec2 uv) {
            vec3 c = texture2D(uTex, uv).rgb;
            return dot(c, vec3(0.299, 0.587, 0.114));
          }

          void main() {
            if (uAlpha < 0.006) discard;
            float px = 0.0042;
            float tl = lumAt(vUv + vec2(-px,  px));
            float tc = lumAt(vUv + vec2(0.0,  px));
            float tr = lumAt(vUv + vec2( px,  px));
            float ml = lumAt(vUv + vec2(-px, 0.0));
            float mr = lumAt(vUv + vec2( px, 0.0));
            float bl = lumAt(vUv + vec2(-px, -px));
            float bc = lumAt(vUv + vec2(0.0, -px));
            float br = lumAt(vUv + vec2( px, -px));

            float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
            float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
            float sobel = length(vec2(gx, gy));
            float line = smoothstep(0.32, 0.72, sobel);
            if (line < 0.01) discard;

            float n = noise2(vUv * 6.5 + vec2(0.0, -uTime * 0.45)) * 0.65
                    + noise2(vUv * 13.0 + vec2(uTime * 0.3, -uTime * 0.8)) * 0.35;
            float smokeFade = smoothstep(uDissolve - 0.16, uDissolve + 0.24, n + 0.16);
            vec2 q = (vUv - 0.5) * 2.0;
            float edge = 1.0 - smoothstep(0.78, 1.0, length(q));

            vec3 lineCol = mix(uTint, vec3(1.0, 0.96, 0.84), line * 0.50);
            float a = line * edge * smokeFade * uAlpha * 0.54;
            if (a < 0.006) discard;
            gl_FragColor = vec4(lineCol * a * 1.32, a);
          }
        `,
      });
      const mesh = new THREE.Mesh(quadGeo, mat);
      mesh.position.set(x, y, z);
      mesh.frustumCulled = false;
      mesh.renderOrder = 16;
      group.add(mesh);
      crests.push({ mesh, mat, age: 0, dur: 4.8 });
    }

    function fibDir(i, n, jitter = 0.14) {
      const z = 1 - (i / Math.max(1, n - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - z * z));
      const th = i * 2.39996323;
      const x = Math.cos(th) * rad + (Math.random() - 0.5) * jitter;
      const y = Math.sin(th) * rad + (Math.random() - 0.5) * jitter;
      const vz = z + (Math.random() - 0.5) * jitter;
      const l = Math.hypot(x, y, vz) || 1;
      return [x / l, y / l, vz / l];
    }

    const rockets = [];
    const scheduled = []; // { fireAt, fn }

    function scheduleEvent(clock, delaySec, fn) {
      scheduled.push({ fireAt: clock + delaySec, fn });
    }

    function launchShell(lat, zH, depthOff, mode, houseIdx = 0) {
      const [tx, ty, tz] = skyCoord(lat, zH, depthOff);
      const [sx, sy] = skyCoord(lat * 0.35 + (Math.random() - 0.5) * 8, 28, depthOff);
      rockets.push({
        kind: 'shell',
        sx, sy, sz: LAUNCH_Z,
        tx, ty, tz,
        age: 0, dur: 0.92 + Math.random() * 0.22,
        arcLat: (Math.random() - 0.5) * 9.0,
        mode, houseIdx,
      });
    }

    function launchWeasleyRocket(lat, zH, depthOff) {
      const [tx, ty, tz] = skyCoord(lat, zH, depthOff);
      const [sx, sy] = skyCoord(lat * 0.35 + (Math.random() - 0.5) * 6, 28, depthOff);
      rockets.push({
        kind: 'weasley',
        gen: 0,
        sx, sy, sz: LAUNCH_Z,
        tx, ty, tz,
        age: 0, dur: 0.94 + Math.random() * 0.18,
        spiralPhase: Math.random() * Math.PI * 2,
        spiralDir: Math.random() < 0.5 ? 1 : -1,
        col: [1.0, 0.80, 0.34],
      });
    }

    function spawnCompanionMinis(clock, cx, cy, cz, colA, colB, count = 2) {
      for (let m = 0; m < count; m++) {
        const delay = 0.22 + m * 0.24 + Math.random() * 0.14;
        const side = m % 2 === 0 ? -1 : 1;
        const off = side * (22 + Math.random() * 18);
        const mx = cx + AX * off;
        const my = cy + AY * off;
        const mz = Math.max(150, Math.min(235, cz - 10 + (Math.random() - 0.5) * 24));
        const col = m % 2 === 0 ? colA : colB;
        scheduleEvent(clock, delay, () => {
          spawnSmokeFlash(mx, my, mz, col[0], col[1], col[2], 42);
          const n = 24;
          for (let i = 0; i < n; i++) {
            const [dx, dy, dz] = fibDir(i, n, 0.18);
            const sp = (9.5 + Math.random() * 3.2) * S;
            spawnSpark(mx, my, mz, dx * sp, dy * sp, dz * sp + 4.5, col[0], col[1], col[2], 1.15 + Math.random() * 0.35, 0.942, 4.6 * S, 0.68, 0, i % 3 === 0 ? 1 : 0);
          }
        });
      }
    }

    function detonateWillow(clock, x, y, z) {
      spawnSmokeFlash(x, y, z, 1.0, 0.76, 0.32, 105);
      const count = 88;
      for (let i = 0; i < count; i++) {
        const [dx, dy, dz] = fibDir(i, count, 0.16);
        const sp = (23.5 + Math.random() * 6.5) * S;
        spawnSpark(x, y, z, dx * sp, dy * sp, dz * sp + 9.0, 1.0, 0.80, 0.34, 2.5 + Math.random() * 0.75, 0.942, 6.0 * S, 0.92, 1, i % 3 === 0 ? 1 : 0);
      }
      spawnCompanionMinis(clock, x, y, z, [1.0, 0.84, 0.42], [1.0, 0.94, 0.72], 2);
    }

    function detonateHouseBurst(clock, x, y, z, houseIdx) {
      const h = houseIdx % 4;
      const pal = HOUSE_PALETTES[h];
      spawnSmokeFlash(x, y, z, pal.outer[0], pal.outer[1], pal.outer[2], 95);
      spawnCrestOutline(x, y, z, h);

      const nOuter = 64;
      for (let i = 0; i < nOuter; i++) {
        const [dx, dy, dz] = fibDir(i, nOuter, 0.14);
        const sp = (22.0 + Math.random() * 4.5) * S;
        spawnSpark(x, y, z, dx * sp, dy * sp, dz * sp + 8.0, pal.outer[0], pal.outer[1], pal.outer[2], 2.9 + Math.random() * 0.7, 0.942, 4.2 * S, 0.88, 0, i % 4 === 0 ? 1 : 0);
      }
      const nInner = 40;
      for (let i = 0; i < nInner; i++) {
        const [dx, dy, dz] = fibDir(i, nInner, 0.16);
        const sp = (13.8 + Math.random() * 3.0) * S;
        spawnSpark(x, y, z, dx * sp, dy * sp, dz * sp + 6.5, pal.inner[0], pal.inner[1], pal.inner[2], 3.2 + Math.random() * 0.7, 0.940, 4.6 * S, 0.86, 0, i % 3 === 0 ? 1 : 0);
      }
      spawnCompanionMinis(clock, x, y, z, pal.outer, pal.inner, 3);
    }

    function detonatePetiteWeasley(x, y, z, col) {
      spawnSmokeFlash(x, y, z, col[0], col[1], col[2], 58);
      const n = 38;
      for (let i = 0; i < n; i++) {
        const [dx, dy, dz] = fibDir(i, n, 0.18);
        const sp = (13.2 + Math.random() * 4.2) * S;
        spawnSpark(x, y, z, dx * sp, dy * sp, dz * sp + 5.5, col[0], col[1], col[2], 1.45 + Math.random() * 0.4, 0.942, 5.0 * S, 0.74, 0, 1);
      }
    }

    let showEndClock = 0;
    let prevClock = -1;
    let lastClock = 0;
    let hasActiveFX = false;

    function spawnLowFountain(clock, lat, depthOff, col) {
      // Mid-low festive golden/colored comet fan bursting right above castle rooflines & Greenhouses
      const [bx, by, bz] = skyCoord(lat, 18, depthOff);
      spawnSmokeFlash(bx, by, bz + 12, col[0], col[1], col[2], 62);
      const n = 28;
      for (let i = 0; i < n; i++) {
        const fanAng = ((i / (n - 1)) - 0.5) * 1.45;
        const sp = (14.5 + Math.random() * 6.5) * S;
        const vx = AX * Math.sin(fanAng) * sp + (Math.random() - 0.5) * 10;
        const vy = AY * Math.sin(fanAng) * sp + (Math.random() - 0.5) * 10;
        const vz = Math.cos(fanAng) * sp * 0.92 + 12.0;
        spawnSpark(bx, by, bz, vx, vy, vz, col[0], col[1], col[2], 1.35 + Math.random() * 0.45, 0.942, 6.2 * S, 0.78, 1, i % 3 === 0 ? 1 : 0);
      }
    }

    function triggerGrandFinale(clock = lastClock) {
      showEndClock = Math.max(showEndClock, clock + 20.0);

      // Act 1 (0.0s - 2.8s): Full Castle Skyline (Great Hall mid-low below Moon -> Astronomy -> Greenhouses!)
      scheduleEvent(clock, 0.0, () => {
        launchShell(-25, 22, 2, 'house', 0);  // Gryffindor mid-low right above Great Hall (below Moon!)
        launchShell(-10, 36, 0, 'house', 0);  // Gryffindor high above Grand Staircase
        launchShell(24, 34, 0, 'house', 2);   // Ravenclaw above Greenhouses right sky
        spawnLowFountain(clock, -24, 4, [1.0, 0.80, 0.34]); // Great Hall roofline golden fountain
        spawnLowFountain(clock, 4, 4, [1.0, 0.80, 0.34]);
        spawnLowFountain(clock + 0.1, 28, 4, [1.0, 0.84, 0.40]);
      });
      scheduleEvent(clock, 0.75, () => {
        launchShell(-18, 25, 2, 'willow', 0); // Golden willow framing Great Hall & Grand Staircase
        launchShell(6, 40, -2, 'house', 1);   // Slytherin (Astronomy Tower)
        launchShell(34, 28, 2, 'house', 3);   // Hufflepuff (mid-altitude right above Greenhouses)
      });
      scheduleEvent(clock, 1.55, () => {
        launchShell(-28, 21, 3, 'willow', 0); // Low golden willow on Great Hall wing (cleanly under Moon)
        launchShell(-4, 26, 3, 'willow', 0);  // Mid-low golden willow center
        launchShell(18, 25, 3, 'house', 0);   // Mid-low crimson burst above Greenhouses courtyard
        spawnLowFountain(clock + 1.55, -20, 4, [1.0, 0.78, 0.30]);
        spawnLowFountain(clock + 1.55, 16, 4, [1.0, 0.82, 0.36]);
      });

      // Act 2 (2.6s - 5.4s): Five-Point Weasley Multiplying Rockets spanning Great Hall to Greenhouses!
      scheduleEvent(clock, 2.60, () => launchWeasleyRocket(-24, 21, 2)); // Great Hall wing (under Moon)
      scheduleEvent(clock, 2.85, () => launchWeasleyRocket(-6, 26, 2));
      scheduleEvent(clock, 3.10, () => launchWeasleyRocket(12, 27, 2));
      scheduleEvent(clock, 3.35, () => launchWeasleyRocket(28, 24, 2));
      scheduleEvent(clock, 4.10, () => {
        spawnLowFountain(clock + 4.10, -26, 4, [1.0, 0.82, 0.34]);
        spawnLowFountain(clock + 4.10, -4, 4, [1.0, 0.82, 0.34]);
        spawnLowFountain(clock + 4.10, 14, 4, [0.32, 0.76, 1.0]);
        spawnLowFountain(clock + 4.10, 32, 4, [1.0, 0.78, 0.30]);
      });

      // Act 3 (5.2s - 8.4s): Sweeping 2-Tier Fan of 8 Gold Brocade Willows from Great Hall to Greenhouses!
      const willowWave = [
        [-26, 22, 2], // Great Hall low willow (under Moon)
        [-14, 34, -2],
        [0, 40, -3],
        [14, 42, -3],
        [28, 37, -2],
        [38, 30, -1],
        [-18, 24, 3],
        [22, 24, 3],
      ];
      willowWave.forEach(([lat, zh, dep], idx) => {
        scheduleEvent(clock, 5.2 + idx * 0.34, () => launchShell(lat, zh, dep, 'willow', 0));
      });

      // Act 4 (8.4s - 12.0s): Roaring Full-Skyline All-Four-Houses + Multi-Tier Golden Willow Grand Finale!
      scheduleEvent(clock, 8.4, () => {
        launchShell(-25, 22, 2, 'house', 0);  // Great Hall crimson & gold (below Moon)
        launchShell(-10, 36, 0, 'house', 3);  // Grand Staircase Hufflepuff
        launchShell(10, 41, -1, 'house', 1);  // Astronomy Slytherin
        launchShell(30, 35, 0, 'house', 2);   // Greenhouses Ravenclaw
        spawnLowFountain(clock + 8.4, -24, 4, [1.0, 0.82, 0.34]);
        spawnLowFountain(clock + 8.4, -4, 4, [1.0, 0.82, 0.34]);
        spawnLowFountain(clock + 8.4, 18, 4, [1.0, 0.82, 0.34]);
        spawnLowFountain(clock + 8.4, 34, 4, [1.0, 0.82, 0.34]);
      });
      scheduleEvent(clock, 9.2, () => {
        launchShell(-20, 24, 3, 'willow', 0);
        launchShell(-2, 26, 3, 'house', 3);
        launchShell(20, 26, 3, 'house', 0);
        launchShell(36, 29, 1, 'house', 1);
      });
      scheduleEvent(clock, 10.0, () => {
        launchShell(-26, 23, 2, 'willow', 0);
        launchShell(-8, 42, -2, 'willow', 0);
        launchShell(12, 44, -3, 'willow', 0);
        launchShell(32, 39, -2, 'willow', 0);
      });
      scheduleEvent(clock, 10.9, () => {
        spawnLowFountain(clock + 10.9, -22, 4, [1.0, 0.88, 0.45]);
        spawnLowFountain(clock + 10.9, 2, 4, [1.0, 0.88, 0.45]);
        spawnLowFountain(clock + 10.9, 24, 4, [1.0, 0.88, 0.45]);
        launchShell(-14, 30, 2, 'willow', 0);
        launchShell(6, 33, 2, 'willow', 0);
        launchShell(26, 31, 2, 'willow', 0);
      });
    }

    const tmpCamDir = new THREE.Vector3();
    const tmpSeg = new THREE.Vector3();
    const tmpSide = new THREE.Vector3();

    scene.add(group);

    return {
      group,
      triggerGrandFinale() {
        ensureCrestTexturesLoaded();
        triggerGrandFinale();
      },
      update(clock, camPos, camForward, reflecting, enabled) {
        lastClock = clock;
        if (!enabled) {
          group.visible = false;
          return;
        }
        const activeWindow = clock < showEndClock || rockets.length > 0 || scheduled.length > 0 || flashes.length > 0 || crests.length > 0 || hasActiveFX;
        group.visible = activeWindow;
        if (!activeWindow) return;

        // Only advance physics once per frame (not during Black Lake reflection pass!)
        if (!reflecting) {
          const dt = prevClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.004, clock - prevClock));
          prevClock = clock;

          // Fire scheduled symphony cues
          for (let i = scheduled.length - 1; i >= 0; i--) {
            if (clock >= scheduled[i].fireAt) {
              const fn = scheduled[i].fn;
              scheduled.splice(i, 1);
              fn();
            }
          }

          // 1. Update rising shells & Weasley rockets
          for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.age += dt;
            const t = Math.min(1, r.age / r.dur);
            const ease = 1 - Math.pow(1 - t, 1.75);
            let rx, ry, rz;

            if (r.kind === 'shell') {
              const arc = Math.sin(t * Math.PI) * r.arcLat;
              rx = r.sx + (r.tx - r.sx) * t + AX * arc;
              ry = r.sy + (r.ty - r.sy) * t + AY * arc;
              rz = r.sz + (r.tz - r.sz) * ease;
              spawnMicro(rx, ry, rz, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, -8.5, 1.0, 0.84, 0.44, 0.38, 3.0);
              if (t >= 1) {
                if (r.mode === 'willow') detonateWillow(clock, rx, ry, rz);
                else detonateHouseBurst(clock, rx, ry, rz, r.houseIdx);
                rockets.splice(i, 1);
              }
            } else {
              const spiralRad = (r.gen === 0 ? 5.2 : 2.2) * Math.sin(t * Math.PI);
              const ang = t * Math.PI * 3.0 * r.spiralDir + r.spiralPhase;
              rx = r.sx + (r.tx - r.sx) * t + Math.cos(ang) * spiralRad;
              ry = r.sy + (r.ty - r.sy) * t + Math.sin(ang) * spiralRad;
              rz = r.sz + (r.tz - r.sz) * ease;
              spawnMicro(rx, ry, rz, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, -7.5, r.col[0], r.col[1], r.col[2], 0.46, 3.2);
              if (t >= 1) {
                if (r.gen === 0) {
                  const splitCols = [[1.0, 0.80, 0.32], [1.0, 0.28, 0.24], [0.32, 0.70, 1.0]];
                  for (let k = 0; k < 3; k++) {
                    const spread = (k - 1) * 34.0 + (Math.random() - 0.5) * 8.0;
                    rockets.push({
                      kind: 'weasley',
                      gen: 1,
                      sx: rx, sy: ry, sz: rz,
                      tx: rx + AX * spread,
                      ty: ry + AY * spread,
                      tz: rz + 26.0 + (k === 1 ? 10.0 : 0),
                      age: 0, dur: 0.54 + Math.random() * 0.14,
                      spiralPhase: Math.random() * Math.PI * 2,
                      spiralDir: k === 1 ? -1 : 1,
                      col: splitCols[k],
                    });
                  }
                  spawnSmokeFlash(rx, ry, rz, 1.0, 0.86, 0.48, 48);
                } else {
                  detonatePetiteWeasley(rx, ry, rz, r.col);
                }
                rockets.splice(i, 1);
              }
            }
          }

          // 2. Update detonation flashes & minimal glowing House crest outlines
          for (let i = flashes.length - 1; i >= 0; i--) {
            const f = flashes[i];
            f.age += dt;
            const t = f.age / f.dur;
            if (t >= 1) {
              group.remove(f.mesh); f.mat.dispose();
              flashes.splice(i, 1);
            } else {
              f.mesh.lookAt(camPos);
              f.mesh.scale.setScalar(12 + Math.pow(t, 0.5) * f.maxScale);
              f.mat.uniforms.uAlpha.value = Math.pow(1 - t, 2.0) * 0.17;
            }
          }

          for (let i = crests.length - 1; i >= 0; i--) {
            const c = crests[i];
            c.age += dt;
            const t = c.age / c.dur;
            if (t >= 1) {
              group.remove(c.mesh); c.mat.dispose();
              crests.splice(i, 1);
            } else {
              const fadeIn = Math.min(1, t / 0.10);
              const fadeOut = t > 0.68 ? Math.max(0, 1 - (t - 0.68) / 0.32) : 1.0;
              const dissolve = t > 0.64 ? ((t - 0.64) / 0.36) * 1.15 : 0.0;
              c.mesh.up.set(0, 0, 1);
              c.mesh.lookAt(camPos);
              c.mesh.scale.setScalar(30 + Math.pow(t, 0.55) * 34);
              c.mat.uniforms.uAlpha.value = fadeIn * fadeOut;
              c.mat.uniforms.uDissolve.value = dissolve;
            }
          }

          // 3. Update curved willow ribbons (Z-up!)
          if (camForward) tmpCamDir.copy(camForward);
          else tmpCamDir.set(-0.78, -0.62, 0.15).normalize();

          let anyAlive = false;
          for (let i = 0; i < MAX_SPARKS; i++) {
            const hb = i * HIST;
            const vb = i * HIST * 2;
            if (!sAlive[i]) {
              for (let k = 0; k < HIST; k++) {
                const vL = (vb + k * 2) * 3;
                rPos[vL] = rPos[vL + 1] = rPos[vL + 2] = 0;
                rPos[vL + 3] = rPos[vL + 4] = rPos[vL + 5] = 0;
                rAlpha[vb + k * 2] = 0;
                rAlpha[vb + k * 2 + 1] = 0;
              }
              tipAlpha[i] = 0;
              continue;
            }
            sAge[i] += dt;
            if (sAge[i] >= sLife[i]) {
              sAlive[i] = 0;
              tipAlpha[i] = 0;
              for (let k = 0; k < HIST; k++) {
                const vL = (vb + k * 2) * 3;
                rPos[vL] = rPos[vL + 1] = rPos[vL + 2] = 0;
                rPos[vL + 3] = rPos[vL + 4] = rPos[vL + 5] = 0;
                rAlpha[vb + k * 2] = 0;
                rAlpha[vb + k * 2 + 1] = 0;
              }
              continue;
            }
            anyAlive = true;

            const drag = Math.pow(sDrag[i], dt * 60);
            const breeze = Math.sin(hZ[hb] * 0.05 + clock * 1.1 + i * 0.13) * 2.2;
            sVX[i] = sVX[i] * drag + AX * breeze * dt;
            sVY[i] = sVY[i] * drag + AY * breeze * dt;
            sVZ[i] = sVZ[i] * drag - sGrav[i] * dt;

            const nx = hX[hb] + sVX[i] * dt;
            const ny = hY[hb] + sVY[i] * dt;
            const nz = hZ[hb] + sVZ[i] * dt;

            sSampleAcc[i] += dt;
            if (sSampleAcc[i] >= 0.022) {
              sSampleAcc[i] = 0;
              for (let k = HIST - 1; k > 0; k--) {
                hX[hb + k] = hX[hb + k - 1];
                hY[hb + k] = hY[hb + k - 1];
                hZ[hb + k] = hZ[hb + k - 1];
              }
            }
            hX[hb] = nx; hY[hb] = ny; hZ[hb] = nz;

            const lifeT = sAge[i] / sLife[i];
            if (sCrackle[i] && lifeT > 0.56 && lifeT < 0.84 && Math.random() < dt * 3.5) {
              sCrackle[i] = 0;
              for (let c = 0; c < 4; c++) {
                spawnMicro(nx, ny, nz, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, 1.0, 0.94, 0.76, 0.28 + Math.random() * 0.18, 2.8);
              }
            }

            let cr, cg, cb;
            if (sBrocade[i]) {
              if (lifeT < 0.12) {
                const f = lifeT / 0.12;
                cr = 1.0; cg = 0.98 - f * 0.14; cb = 0.92 - f * 0.54;
              } else if (lifeT < 0.48) {
                const f = (lifeT - 0.12) / 0.36;
                cr = 1.0 - f * 0.08; cg = 0.84 - f * 0.34; cb = 0.38 - f * 0.24;
              } else {
                const f = (lifeT - 0.48) / 0.52;
                cr = 0.92 - f * 0.52; cg = 0.50 - f * 0.36; cb = 0.14 - f * 0.10;
              }
            } else {
              const hot = Math.max(0, 1 - lifeT / 0.18);
              cr = sR[i] + (1.0 - sR[i]) * hot * 0.65;
              cg = sG[i] + (1.0 - sG[i]) * hot * 0.65;
              cb = sB[i] + (1.0 - sB[i]) * hot * 0.65;
            }
            const fade = Math.pow(1 - lifeT, 1.22);

            for (let k = 0; k < HIST; k++) {
              const px = hX[hb + k], py = hY[hb + k], pz = hZ[hb + k];
              const kPrev = Math.max(0, k - 1);
              const kNext = Math.min(HIST - 1, k + 1);
              tmpSeg.set(
                hX[hb + kNext] - hX[hb + kPrev],
                hY[hb + kNext] - hY[hb + kPrev],
                hZ[hb + kNext] - hZ[hb + kPrev]
              );
              if (tmpSeg.lengthSq() < 1e-6) tmpSeg.set(0, 0, -1);
              tmpSide.crossVectors(tmpSeg, tmpCamDir);
              if (tmpSide.lengthSq() < 1e-6) tmpSide.set(1, 0, 0);
              tmpSide.normalize();

              const taper = Math.pow(1 - k / (HIST - 1), 0.72);
              const halfW = sWidth[i] * taper;
              const vL = (vb + k * 2) * 3;
              const vR = vL + 3;
              rPos[vL] = px + tmpSide.x * halfW; rPos[vL + 1] = py + tmpSide.y * halfW; rPos[vL + 2] = pz + tmpSide.z * halfW;
              rPos[vR] = px - tmpSide.x * halfW; rPos[vR + 1] = py - tmpSide.y * halfW; rPos[vR + 2] = pz - tmpSide.z * halfW;

              const aK = taper * fade;
              rAlpha[vb + k * 2] = aK;
              rAlpha[vb + k * 2 + 1] = aK;
              rCol[vL] = cr; rCol[vL + 1] = cg; rCol[vL + 2] = cb;
              rCol[vR] = cr; rCol[vR + 1] = cg; rCol[vR + 2] = cb;
            }

            tipPos[i * 3] = nx; tipPos[i * 3 + 1] = ny; tipPos[i * 3 + 2] = nz;
            tipCol[i * 3] = cr; tipCol[i * 3 + 1] = cg; tipCol[i * 3 + 2] = cb;
            tipSize[i] = 4.2 * (0.65 + 0.35 * (1 - lifeT));
            tipAlpha[i] = fade;
          }

          // 4. Update micro-crackle & rocket tail sparks
          for (let i = 0; i < MAX_MICRO; i++) {
            if (!mAlive[i]) {
              mAlpha[i] = 0;
              continue;
            }
            mAge[i] += dt;
            if (mAge[i] >= mLife[i]) {
              mAlive[i] = 0;
              mAlpha[i] = 0;
              continue;
            }
            anyAlive = true;
            mVX[i] *= 0.94;
            mVY[i] *= 0.94;
            mVZ[i] = mVZ[i] * 0.94 - 10.5 * dt;
            mPos[i * 3] += mVX[i] * dt;
            mPos[i * 3 + 1] += mVY[i] * dt;
            mPos[i * 3 + 2] += mVZ[i] * dt;
            const lt = mAge[i] / mLife[i];
            mAlpha[i] = Math.pow(1 - lt, 1.35) * (0.65 + 0.35 * Math.sin(clock * 38 + i * 9.3));
          }

          hasActiveFX = anyAlive;
          rPosAttr.needsUpdate = true;
          rColAttr.needsUpdate = true;
          rAlAttr.needsUpdate = true;
          skyTips.posAttr.needsUpdate = true;
          skyTips.colAttr.needsUpdate = true;
          skyTips.alAttr.needsUpdate = true;
          skyTips.szAttr.needsUpdate = true;
          skyMicro.posAttr.needsUpdate = true;
          skyMicro.colAttr.needsUpdate = true;
          skyMicro.alAttr.needsUpdate = true;
          skyMicro.szAttr.needsUpdate = true;
        }
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 10. 猫头鹰棚 · 海德薇与霍格沃茨火漆信 (3D 覆瓦雪鸮羽纹 + 双层立体翼型 + 绒羽腿八趾弯爪实握 3D 火漆信 + V 键螺旋旋舞)
  //     Owlery tower center: (-242.6, -145.6, 100.07) [Z-UP], pin at z=115
  // ---------------------------------------------------------------------------
  function createOwleryEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_Owlery';
    const OX = -242.6;
    const OY = -145.6;
    const OZ_BASE = 89.5; // local y=10.5 maps to world z=100.0 (Owlery gallery level)
    group.position.set(OX, OY, OZ_BASE);
    // Map local Y-UP (+Z forward) seamlessly into Hogwarts Z-UP world
    group.rotation.x = Math.PI * 0.5;
    scene.add(group);

    const rand = mulberry32(19910731);

    // 10a. High-res Hogwarts Acceptance Letter texture (Emerald Ink + Crimson Wax Seal)
    function createHogwartsLetterTexture() {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 320;
      const ctx = c.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 512, 320);
      grad.addColorStop(0, '#efe0bc');
      grad.addColorStop(0.5, '#f7ecd1');
      grad.addColorStop(1, '#e2ce9e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 320);

      for (let i = 0; i < 480; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(145, 112, 65, 0.05)' : 'rgba(255, 252, 240, 0.07)';
        ctx.fillRect(rand() * 512, rand() * 320, 2 + rand() * 5, 1.5);
      }

      ctx.strokeStyle = 'rgba(130, 96, 52, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, 492, 300);

      ctx.fillStyle = 'rgba(168, 136, 84, 0.24)';
      ctx.beginPath();
      ctx.moveTo(10, 10);
      ctx.lineTo(256, 174);
      ctx.lineTo(502, 10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(124, 88, 44, 0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, 10);
      ctx.lineTo(256, 174);
      ctx.lineTo(502, 10);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(138, 102, 58, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 310);
      ctx.lineTo(212, 145);
      ctx.moveTo(502, 310);
      ctx.lineTo(300, 145);
      ctx.stroke();

      ctx.fillStyle = '#115830';
      ctx.font = 'italic 600 24px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Mr. H. Potter', 256, 224);
      ctx.font = 'italic 17px Georgia, serif';
      ctx.fillText('The Cupboard under the Stairs', 256, 254);
      ctx.fillText('4 Privet Drive, Little Whinging', 256, 280);

      ctx.save();
      ctx.translate(256, 168);
      ctx.fillStyle = 'rgba(72, 10, 10, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 3, 33, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8e1418';
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c83436';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f2c86b';
      ctx.font = 'bold 24px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', 0, 1);
      ctx.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    }

    // Self-lit moonlit shader for parchment letter (no Three.js lights required in main scene; Bloom-safe!)
    const letterFrontTex = createHogwartsLetterTexture();
    const letterUniforms = {
      uMap: { value: letterFrontTex },
      uMoonDir: { value: new THREE.Vector3(-0.42, 0.52, 0.74).normalize() },
      uBoost: { value: 0.0 },
    };
    const letterMat = new THREE.ShaderMaterial({
      uniforms: letterUniforms,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vN;
        void main() {
          vUv = uv;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uMoonDir;
        uniform float uBoost;
        varying vec2 vUv;
        varying vec3 vN;
        void main() {
          vec3 base = texture2D(uMap, vUv).rgb;
          vec3 N = normalize(vN);
          float ndl = abs(dot(N, uMoonDir));
          // Edge golden Leviosa aura when V is active (Bloom-safe!)
          float edge = max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0;
          float rimGlow = smoothstep(0.68, 1.0, edge) * uBoost;
          vec3 col = base * (0.48 + 0.32 * ndl + 0.28 * uBoost)
                   + vec3(0.06, 0.045, 0.02)
                   + vec3(0.95, 0.72, 0.26) * rimGlow * 0.55;
          col = 1.0 - exp(-col * 1.15);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    function makeFlatColorMat(hex) {
      return new THREE.ShaderMaterial({
        uniforms: { uCol: { value: new THREE.Color(hex) } },
        vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uCol; void main(){ gl_FragColor = vec4(uCol, 1.0); }`,
      });
    }
    function makeFlatMapMat(tex) {
      return new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){ vec3 c = texture2D(uMap, vUv).rgb; gl_FragColor = vec4(1.0 - exp(-c * 1.1), 1.0); }`,
      });
    }
    function buildTorusGeo(R, r, tubSegs, radSegs) {
      const pos = [], idx = [];
      for (let j = 0; j <= tubSegs; j++) {
        const v = (j / tubSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        for (let i = 0; i <= radSegs; i++) {
          const u = (i / radSegs) * Math.PI * 2;
          const cu = Math.cos(u), su = Math.sin(u);
          pos.push((R + r * cv) * cu, (R + r * cv) * su, r * sv);
        }
      }
      for (let j = 0; j < tubSegs; j++) {
        for (let i = 0; i < radSegs; i++) {
          const a = j * (radSegs + 1) + i;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const waxMat = makeFlatColorMat(0x8f161c);
    const waxGoldMat = makeFlatColorMat(0xd4ad5a);

    function evalEnvelopeZ(x, y, w, h) {
      const nx = x / (w * 0.5);
      const ny = y / (h * 0.5);
      return -0.012 * (1.0 - ny) * (1.0 - ny) + 0.006 * Math.cos(nx * Math.PI * 0.5) * (0.5 - ny);
    }

    function buildCurvedEnvelopeMesh(w, h, with3DSeal) {
      const envGroup = new THREE.Object3D();
      const geo = new THREE.PlaneGeometry(w, h, with3DSeal ? 10 : 4, with3DSeal ? 6 : 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        pos.setZ(i, evalEnvelopeZ(x, y, w, h));
      }
      geo.computeVertexNormals();
      envGroup.add(new THREE.Mesh(geo, letterMat));

      if (with3DSeal) {
        const sy = -h * 0.025;
        const sz = evalEnvelopeZ(0, sy, w, h);
        const szUp = evalEnvelopeZ(0, sy + 0.01, w, h);
        const szDn = evalEnvelopeZ(0, sy - 0.01, w, h);
        const slopePitch = -Math.atan2(szUp - szDn, 0.02);

        const sealHolder = new THREE.Object3D();
        sealHolder.position.set(0, sy, sz + 0.0025);
        sealHolder.rotation.x = slopePitch;

        const seal = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.062, w * 0.070, 0.006, 14), waxMat);
        seal.rotation.x = Math.PI * 0.5;
        sealHolder.add(seal);

        const sealRing = new THREE.Mesh(buildTorusGeo(w * 0.048, 0.0022, 5, 14), waxGoldMat);
        sealRing.position.z = 0.0032;
        sealHolder.add(sealRing);

        envGroup.add(sealHolder);
      }
      return envGroup;
    }

    // 10b. 3D Object-Space Imbricated Owl Plumage Shader (Z-UP moonlit, Bloom-safe)
    function makePlumageMat(isSnowy, mode) {
      const modeVal = mode === 'wing' ? 1.0 : mode === 'tail' ? 2.0 : mode === 'face' ? 3.0 : 0.0;
      return new THREE.ShaderMaterial({
        uniforms: {
          uBase: { value: new THREE.Color(isSnowy ? 0xe4eaf4 : 0x8a6547) },
          uSoftShadow: { value: new THREE.Color(isSnowy ? 0x9eb0cc : 0x563c27) },
          uFleck: { value: new THREE.Color(isSnowy ? 0x353d4b : 0x2c1b10) },
          uFleckAmt: { value: isSnowy ? 0.42 : 0.56 },
          uMoonDir: { value: new THREE.Vector3(-0.42, 0.52, 0.74).normalize() },
          uFlapA: { value: 0.0 },
          uFlapB: { value: 0.0 },
          uMode: { value: modeVal },
        },
        side: mode === 'wing' || mode === 'tail' ? THREE.DoubleSide : THREE.FrontSide,
        vertexShader: `
          uniform float uFlapA;
          uniform float uFlapB;
          uniform float uMode;
          varying vec3 vN;
          varying vec3 vW;
          varying vec3 vL;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            vec3 n = normal;
            vL = p;
            if (uMode > 0.5 && uMode < 1.5) {
              float u = uv.x;
              float bend = u * uFlapA * 0.62 + u * u * uFlapB * 0.52;
              p.y += bend;
              p.y -= (uv.y - 0.28) * u * uFlapA * 0.16;
              p.x *= (1.0 - min(0.24, bend * bend * 0.16));
              float slope = (uFlapA * 0.62 + 2.0 * u * uFlapB * 0.52) * 0.45;
              n = normalize(vec3(n.x - slope * n.y, n.y + slope * n.x * 0.25, n.z));
            }
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * n);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uBase;
          uniform vec3 uSoftShadow;
          uniform vec3 uFleck;
          uniform float uFleckAmt;
          uniform vec3 uMoonDir;
          uniform float uMode;
          varying vec3 vN;
          varying vec3 vW;
          varying vec3 vL;
          varying vec2 vUv;

          float featherScales(vec2 p, float scaleX, float scaleY) {
            vec2 q = vec2(p.x * scaleX, p.y * scaleY);
            float row = floor(q.y);
            q.x += mod(row, 2.0) * 0.5;
            vec2 f = fract(q) - vec2(0.5, 0.5);
            float d = length(vec2(f.x * 1.15, (f.y + 0.12) * 1.55));
            float crescent = smoothstep(0.42, 0.30, d) * smoothstep(0.14, 0.28, length(vec2(f.x * 1.1, (f.y - 0.14) * 1.5)));
            float h = fract(sin(dot(vec2(floor(q.x), row), vec2(127.1, 311.7))) * 43758.5453);
            return crescent * step(0.46, h);
          }

          void main() {
            float fleck = 0.0;
            float barb = 0.0;
            float ao = 1.0;

            if (uMode > 0.5 && uMode < 1.5) {
              float u = vUv.x;
              float v = vUv.y;
              float leadEdge = 0.03 + pow(u, 2.5) * 0.30;
              float trailEdge = 0.96 - pow(max(0.0, u - 0.52) / 0.48, 2.0) * 0.38;
              float tipMask = smoothstep(0.68, 0.94, u);
              float finger = pow(0.5 + 0.5 * sin(v * 38.0), 1.6);
              float slot = tipMask * (finger - 0.35) * 0.095;
              if (v < leadEdge || v > trailEdge + slot) discard;

              float isCovert = smoothstep(0.52, 0.34, v);
              float covertFleck = featherScales(vec2(u * 1.4, v * 1.2), 14.0, 12.0) * isCovert;
              float remigeBar = smoothstep(0.62, 0.85, sin(u * 38.0 + sin(v * 14.0) * 0.6) * 0.5 + 0.5)
                              * smoothstep(0.28, 0.75, v) * smoothstep(0.25, 0.85, u) * 0.85;
              float featherLines = sin(v * 68.0) * 0.022 + sin(u * 120.0) * 0.015;
              fleck = max(covertFleck, remigeBar * 0.75) * uFleckAmt;
              barb = featherLines;
              ao = mix(1.0, 0.86, smoothstep(0.75, 1.0, u) * smoothstep(0.3, 0.9, v));
            } else if (uMode > 1.5 && uMode < 2.5) {
              float u = vUv.x;
              float v = vUv.y;
              float fanTip = 0.95 + sin(u * 31.4159) * 0.035;
              if (v > fanTip) discard;
              float bar = smoothstep(0.70, 0.88, sin(v * 24.0) * 0.5 + 0.5) * smoothstep(0.25, 0.85, v);
              fleck = bar * uFleckAmt * 0.82;
              barb = sin(u * 62.8) * 0.022;
            } else if (uMode > 2.5) {
              float radial = sin(atan(vL.y, vL.x) * 32.0) * 0.016;
              float crown = smoothstep(0.05, 0.15, vL.y) * featherScales(vec2(vL.x, vL.z), 28.0, 26.0);
              fleck = crown * uFleckAmt * 0.38;
              barb = radial;
            } else {
              vec2 bodyProj = vec2(vL.x * 1.15, vL.z * 1.05);
              float backMask = smoothstep(-0.04, 0.14, vL.y);
              float flankMask = smoothstep(0.04, 0.18, abs(vL.x)) * 0.65;
              float mask = clamp(max(backMask, flankMask), 0.0, 1.0);
              fleck = featherScales(bodyProj, 14.0, 16.0) * mask * uFleckAmt;
              barb = sin(vL.z * 55.0 + vL.x * 18.0) * 0.014;
            }

            vec3 N = normalize(vN);
            vec3 V = normalize(cameraPosition - vW);
            float ndl = max(0.0, dot(N, uMoonDir));
            float hemi = N.z * 0.5 + 0.5;
            float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.4);

            vec3 feather = mix(uBase, uFleck, fleck) + barb;
            vec3 shaded = mix(uSoftShadow * feather, feather, 0.45 + 0.55 * ndl);
            vec3 lit = shaded * (0.58 + 0.34 * hemi) * ao
                     + vec3(0.58, 0.72, 0.92) * rim * 0.28
                     + vec3(0.82, 0.62, 0.34) * max(0.0, -N.z) * 0.15;
            // Soft Bloom-safe rolloff (VFX_GUIDELINES.md #2)
            lit = 1.0 - exp(-lit * 1.08);
            gl_FragColor = vec4(lit, 1.0);
          }
        `,
      });
    }

    function createOwlEyeTexture() {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
      g.addColorStop(0.0, '#07080b');
      g.addColorStop(0.36, '#0b0c10');
      g.addColorStop(0.41, '#d48612');
      g.addColorStop(0.68, '#eeb42c');
      g.addColorStop(0.88, '#b8640b');
      g.addColorStop(1.0, '#22150a');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(255, 240, 180, 0.26)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26);
        ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(50, 48, 8, 0, Math.PI * 2);
      ctx.fill();
      const t = new THREE.CanvasTexture(c);
      t.needsUpdate = true;
      return t;
    }

    const snowyBodyMat = makePlumageMat(true, 'body');
    const snowyFaceMat = makePlumageMat(true, 'face');
    const snowyTailMat = makePlumageMat(true, 'tail');
    const tawnyBodyMat = makePlumageMat(false, 'body');
    const tawnyFaceMat = makePlumageMat(false, 'face');
    const tawnyTailMat = makePlumageMat(false, 'tail');

    const eyeBallMat = makeFlatMapMat(createOwlEyeTexture());
    const eyeRimMat = makeFlatColorMat(0x1c212b);
    const beakMat = makeFlatColorMat(0x191d24);
    const talonMat = makeFlatColorMat(0x1a1715);

    // Sculpted raptor torso (manual lathe using BufferGeometry — no THREE.LatheGeometry needed!)
    function buildSculptedTorsoGeo() {
      const pts = [
        [0.001, -0.44],
        [0.065, -0.39],
        [0.115, -0.28],
        [0.165, -0.14],
        [0.205, 0.02],
        [0.210, 0.16],
        [0.180, 0.28],
        [0.135, 0.37],
        [0.001, 0.41],
      ];
      const segs = 20;
      const pos = [], uv = [], idx = [];
      for (let j = 0; j < pts.length; j++) {
        const [r, z] = pts[j];
        const v = j / (pts.length - 1);
        const shoulder = Math.exp(-Math.pow((z - 0.10) / 0.24, 2));
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const a = u * Math.PI * 2;
          let x = Math.cos(a) * r * (0.94 + 0.12 * shoulder);
          let y = Math.sin(a) * r;
          y = y > 0 ? y * 0.78 : y * 0.92;
          y += 0.035 * Math.max(0, z);
          pos.push(x, y, z);
          uv.push(u, v);
        }
      }
      for (let j = 0; j < pts.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    // Thickened 3D airfoil wing
    function buildThickAirfoilWingGeo() {
      const segX = 24, segZ = 8;
      const span = 1.56;
      const pos = [], uv = [], idx = [];
      function pushSurface(isUpper) {
        const baseIdx = pos.length / 3;
        for (let j = 0; j <= segZ; j++) {
          const v = j / segZ;
          for (let i = 0; i <= segX; i++) {
            const u = i / segX;
            const x = u * span;
            const chord = 0.60 * (1.0 - 0.16 * u) * Math.sin(Math.pow(1.0 - u * 0.80, 0.55) * Math.PI * 0.5);
            const sweep = Math.sin(u * Math.PI * 0.62) * 0.09 - u * u * 0.38;
            const z = (0.34 - v) * chord + sweep;
            const camber = Math.sin(v * Math.PI) * 0.075 * (1.0 - u * 0.52);
            const thickProfile = Math.sin(Math.pow(v, 0.58) * Math.PI) * (1.0 - u * 0.84) * 0.032;
            const y = camber + Math.sin(u * Math.PI * 0.5) * 0.045 + (isUpper ? thickProfile : -thickProfile * 0.55);
            pos.push(x, y, z);
            uv.push(u, v);
          }
        }
        for (let j = 0; j < segZ; j++) {
          for (let i = 0; i < segX; i++) {
            const a = baseIdx + j * (segX + 1) + i;
            const b = a + 1;
            const c = a + (segX + 1);
            const d = c + 1;
            if (isUpper) idx.push(a, c, b, b, c, d);
            else idx.push(a, b, c, b, d, c);
          }
        }
      }
      pushSurface(true);
      pushSurface(false);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function buildSmoothTailGeo() {
      const segU = 12, segV = 4;
      const pos = [], uv = [], idx = [];
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const len = v * 0.58;
        for (let i = 0; i <= segU; i++) {
          const u = i / segU;
          const ang = (u - 0.5) * 0.96;
          const r = len * (0.85 + 0.15 * Math.sin(u * Math.PI));
          pos.push(Math.sin(ang) * (0.09 + r), -Math.sin(v * Math.PI) * 0.028, -Math.cos(ang) * r);
          uv.push(u, v);
        }
      }
      for (let j = 0; j < segV; j++) {
        for (let i = 0; i < segU; i++) {
          const a = j * (segU + 1) + i;
          const b = a + 1;
          const c = a + (segU + 1);
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function evalCatmullRom(pts, t, out) {
      const n = pts.length - 1;
      const f = Math.max(0, Math.min(n - 1e-6, t * n));
      const i = Math.floor(f);
      const u = f - i;
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[Math.min(n, i + 1)];
      const p3 = pts[Math.min(n, i + 2)];
      const u2 = u * u, u3 = u2 * u;
      out.set(
        0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
        0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
        0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
      );
      return out;
    }

    function buildTaperedCurveGeo(points, rx0, ry0, segs, radSegs) {
      const pos = [], idx = [];
      const c = new THREE.Vector3(), cNext = new THREE.Vector3(), T = new THREE.Vector3();
      const B = new THREE.Vector3(1, 0, 0), N = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        evalCatmullRom(points, t, c);
        evalCatmullRom(points, Math.min(1, t + 0.02), cNext);
        if (i === segs) {
          evalCatmullRom(points, Math.max(0, t - 0.02), cNext);
          T.subVectors(c, cNext);
        } else {
          T.subVectors(cNext, c);
        }
        if (T.lengthSq() < 1e-10) T.set(0, 0, 1);
        else T.normalize();
        N.crossVectors(T, B);
        if (N.lengthSq() < 1e-10) N.set(0, 1, 0);
        else N.normalize();
        const uRem = Math.max(0, 1.0 - t);
        const rx = rx0 * Math.pow(uRem, 0.74) + 0.0012;
        const ry = ry0 * Math.pow(uRem, 0.68) + 0.0012;
        for (let j = 0; j <= radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          pos.push(
            c.x + (Math.cos(a) * rx) * B.x + (Math.sin(a) * ry) * N.x,
            c.y + (Math.cos(a) * rx) * B.y + (Math.sin(a) * ry) * N.y,
            c.z + (Math.cos(a) * rx) * B.z + (Math.sin(a) * ry) * N.z
          );
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radSegs; j++) {
          const a = i * (radSegs + 1) + j;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const sculptedTorsoGeo = buildSculptedTorsoGeo();
    const thickWingGeo = buildThickAirfoilWingGeo();
    const smoothTailGeo = buildSmoothTailGeo();
    const eyeRimGeo = buildTorusGeo(0.036, 0.0065, 6, 14);
    const hookedBeakGeo = buildTaperedCurveGeo([
      new THREE.Vector3(0, 0.012, 0.0),
      new THREE.Vector3(0, 0.004, 0.036),
      new THREE.Vector3(0, -0.022, 0.062),
      new THREE.Vector3(0, -0.044, 0.056),
    ], 0.022, 0.026, 8, 7);
    const curvedClawGeo = buildTaperedCurveGeo([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.0085, 0.015),
      new THREE.Vector3(0, -0.024, 0.021),
      new THREE.Vector3(0, -0.035, 0.012),
    ], 0.0075, 0.0075, 8, 6);

    function buildArticulatedToe(length, curveDrop, isSnowy) {
      const g = new THREE.Object3D();
      const featherMat = isSnowy ? snowyFaceMat : tawnyBodyMat;
      const seg1 = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), featherMat);
      seg1.scale.set(0.95, 0.95, (length * 0.56) / 0.026);
      seg1.position.set(0, 0, length * 0.28);
      g.add(seg1);

      const seg2 = new THREE.Mesh(new THREE.SphereGeometry(0.010, 8, 8), featherMat);
      seg2.scale.set(0.95, 0.95, (length * 0.48) / 0.020);
      seg2.position.set(0, -curveDrop * 0.42, length * 0.64);
      seg2.rotation.x = 0.62;
      g.add(seg2);

      const claw = new THREE.Mesh(curvedClawGeo, talonMat);
      claw.position.set(0, -curveDrop * 0.68, length * 0.78);
      g.add(claw);
      return g;
    }

    function buildFeatheredLegAndTalons(side, isSnowy, gripping) {
      const leg = new THREE.Object3D();
      const bodyMat = isSnowy ? snowyBodyMat : tawnyBodyMat;
      const faceMat = isSnowy ? snowyFaceMat : tawnyFaceMat;

      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), bodyMat);
      thigh.scale.set(0.90, 1.34, 1.0);
      thigh.position.set(0, -0.02, 0);
      leg.add(thigh);

      const tarsus = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.036, 0.125, 10), faceMat);
      tarsus.position.set(0, -0.09, 0.015);
      tarsus.rotation.x = gripping ? -0.16 : 0.65;
      leg.add(tarsus);

      const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), faceMat);
      cuff.scale.set(1.05, 0.68, 1.05);
      cuff.position.set(0, gripping ? -0.145 : -0.135, gripping ? 0.024 : -0.018);
      leg.add(cuff);

      const foot = new THREE.Object3D();
      foot.position.set(0, gripping ? -0.158 : -0.145, gripping ? 0.028 : -0.025);
      leg.add(foot);

      const frontAngles = [-0.42, 0.0, 0.44];
      for (let i = 0; i < frontAngles.length; i++) {
        const toe = buildArticulatedToe(i === 1 ? 0.068 : 0.056, gripping ? 0.042 : 0.022, isSnowy);
        toe.rotation.y = frontAngles[i] * side;
        toe.rotation.x = gripping ? 0.36 : 0.15;
        foot.add(toe);
      }
      const rearToe = buildArticulatedToe(0.052, gripping ? 0.036 : 0.018, isSnowy);
      rearToe.rotation.y = Math.PI;
      rearToe.rotation.x = gripping ? 0.42 : 0.12;
      foot.add(rearToe);
      return leg;
    }

    function createArticulatedOwl(isSnowy, carryLetter) {
      const bodyMat = isSnowy ? snowyBodyMat : tawnyBodyMat;
      const faceMat = isSnowy ? snowyFaceMat : tawnyFaceMat;
      const tailMat = isSnowy ? snowyTailMat : tawnyTailMat;
      const wingMat = makePlumageMat(isSnowy, 'wing');
      const root = new THREE.Object3D();

      root.add(new THREE.Mesh(sculptedTorsoGeo, bodyMat));

      const head = new THREE.Object3D();
      head.position.set(0, 0.085, 0.355);
      const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 14), faceMat);
      cranium.scale.set(1.06, 0.90, 0.94);
      head.add(cranium);

      for (const side of [-1, 1]) {
        const disc = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), faceMat);
        disc.scale.set(1.0, 0.95, 0.45);
        disc.position.set(side * 0.058, -0.005, 0.118);
        disc.rotation.y = side * 0.28;
        head.add(disc);

        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), faceMat);
        brow.scale.set(1.35, 0.48, 0.65);
        brow.position.set(side * 0.064, 0.048, 0.132);
        brow.rotation.z = -side * 0.28;
        brow.rotation.y = side * 0.24;
        head.add(brow);

        const rim = new THREE.Mesh(eyeRimGeo, eyeRimMat);
        rim.position.set(side * 0.064, 0.012, 0.138);
        rim.rotation.y = side * 0.30;
        head.add(rim);

        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 10), eyeBallMat);
        eye.position.set(side * 0.064, 0.012, 0.130);
        eye.rotation.y = -Math.PI * 0.5 + side * 0.30;
        head.add(eye);
      }

      const beak = new THREE.Mesh(hookedBeakGeo, beakMat);
      beak.position.set(0, -0.016, 0.145);
      head.add(beak);
      root.add(head);

      const tail = new THREE.Mesh(smoothTailGeo, tailMat);
      tail.position.set(0, 0.0, -0.35);
      root.add(tail);

      const wingR = new THREE.Mesh(thickWingGeo, wingMat);
      wingR.position.set(0.11, 0.048, 0.09);
      root.add(wingR);

      const wingL = new THREE.Mesh(thickWingGeo, wingMat);
      wingL.scale.x = -1;
      wingL.position.set(-0.11, 0.048, 0.09);
      root.add(wingL);

      const legL = buildFeatheredLegAndTalons(-1, isSnowy, carryLetter);
      legL.position.set(-0.088, -0.12, 0.04);
      root.add(legL);

      const legR = buildFeatheredLegAndTalons(1, isSnowy, carryLetter);
      legR.position.set(0.088, -0.12, 0.04);
      root.add(legR);

      let letterPivot = null;
      if (carryLetter) {
        letterPivot = new THREE.Object3D();
        letterPivot.position.set(0, -0.302, 0.072);
        const env = buildCurvedEnvelopeMesh(0.35, 0.22, true);
        env.position.set(0, -0.105, 0.0);
        letterPivot.add(env);
        letterPivot.rotation.x = 0.24;
        root.add(letterPivot);
      }

      return { root, head, tail, wingMat, letterPivot };
    }

    // Single realistic CC0 perched Hedwig (assets/hedwig_perched.gz + hedwig_tex.jpg, 1 draw call!)
    // with vertex-shader live neck turn, curious head tilt, gentle chest breathing, ruffle & V-key letter tracking!
    function createRealisticPerchedHedwig() {
      const root = new THREE.Object3D();
      const owlUniforms = {
        uMap: { value: null },
        uHasMap: { value: 0.0 },
        uMoonDir: { value: new THREE.Vector3(-0.42, 0.52, 0.74).normalize() },
        uHeadYaw: { value: 0.0 },
        uHeadPitch: { value: 0.0 },
        uHeadRoll: { value: 0.0 },
        uBreath: { value: 0.0 },
        uRuffle: { value: 0.0 },
      };

      const aliveMat = new THREE.ShaderMaterial({
        uniforms: owlUniforms,
        vertexShader: `
          uniform float uHeadYaw;
          uniform float uHeadPitch;
          uniform float uHeadRoll;
          uniform float uBreath;
          uniform float uRuffle;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vW;

          mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c,0.0,s, 0.0,1.0,0.0, -s,0.0,c); }
          mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,-s, 0.0,s,c); }
          mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c,-s,0.0, s,c,0.0, 0.0,0.0,1.0); }

          void main() {
            vUv = uv;
            vec3 p = position;
            vec3 n = normal;

            // 1. Subtle natural chest breathing expansion
            float wChest = exp(-pow((p.y - 0.28) / 0.13, 2.0)) * smoothstep(0.08, 0.18, p.y);
            p.x *= (1.0 + uBreath * 0.018 * wChest);
            p.z += uBreath * 0.008 * wChest * smoothstep(-0.05, 0.12, p.z);

            // 2. Occasional subtle feather-ruffle shiver
            float wRuffle = smoothstep(0.18, 0.38, p.y) * smoothstep(0.52, 0.36, p.y);
            p.x += sin(p.y * 42.0) * uRuffle * 0.004 * wRuffle;

            // 3. Smooth cervical-spine owl head turn (yaw), curious tilt (roll) & look-up pitch!
            float wHead = smoothstep(0.37, 0.475, p.y);
            wHead *= smoothstep(-0.14, 0.02, p.z + (p.y - 0.37) * 0.9);
            if (wHead > 0.001) {
              vec3 pivot = vec3(0.0, 0.435, 0.035);
              mat3 R = rotY(uHeadYaw * wHead) * rotX(uHeadPitch * wHead) * rotZ(uHeadRoll * wHead);
              p = pivot + R * (p - pivot);
              n = normalize(R * n);
            }

            vec4 wp = modelMatrix * vec4(p, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * n);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform float uHasMap;
          uniform vec3 uMoonDir;
          varying vec2 vUv;
          varying vec3 vN;
          varying vec3 vW;
          void main() {
            vec3 texCol = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.88, 0.90, 0.94);
            vec3 N = normalize(vN);
            vec3 V = normalize(cameraPosition - vW);
            float ndl = max(0.0, dot(N, uMoonDir));
            float hemi = N.z * 0.5 + 0.5;
            float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.4);

            vec3 lit = texCol * (0.46 + 0.46 * ndl + 0.22 * hemi)
                     + vec3(0.45, 0.62, 0.88) * rim * 0.24
                     + vec3(0.88, 0.64, 0.34) * max(0.0, -N.z) * 0.16 * texCol;
            lit = 1.0 - exp(-lit * 1.12);
            gl_FragColor = vec4(lit, 1.0);
          }
        `,
      });

      // Lazy-load Hedwig texture & compact binary mesh only on first Owlery approach!
      let hedwigAssetsRequested = false;
      function ensureHedwigAssets() {
        if (hedwigAssetsRequested) return;
        hedwigAssetsRequested = true;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          const tex = new THREE.CanvasTexture(c);
          tex.needsUpdate = true;
          owlUniforms.uMap.value = tex;
          owlUniforms.uHasMap.value = 1.0;
        };
        img.src = 'assets/hedwig_tex.jpg';

        (async () => {
          try {
            const resp = await fetch('assets/hedwig_perched.gz');
            if (!resp.ok || typeof DecompressionStream !== 'function') return;
            const ds = new DecompressionStream('gzip');
            const buf = await new Response(resp.body.pipeThrough(ds)).arrayBuffer();
            const dv = new DataView(buf);
            const vCount = dv.getUint32(4, true);
            const iCount = dv.getUint32(8, true);
            let off = 12;
            const posI16 = new Int16Array(buf.slice(off, off + vCount * 3 * 2)); off += vCount * 3 * 2;
            const norI8 = new Int8Array(buf.slice(off, off + vCount * 3)); off += vCount * 3;
            const uvU16 = new Uint16Array(buf.slice(off, off + vCount * 2 * 2)); off += vCount * 2 * 2;
            const idxU16 = new Uint16Array(buf.slice(off, off + iCount * 2));

            const posF32 = new Float32Array(vCount * 3);
            const norF32 = new Float32Array(vCount * 3);
            const uvF32 = new Float32Array(vCount * 2);
            for (let i = 0; i < vCount * 3; i++) {
              posF32[i] = posI16[i] / 30000.0;
              norF32[i] = norI8[i] / 127.0;
            }
            for (let i = 0; i < vCount * 2; i++) {
              uvF32[i] = uvU16[i] / 65535.0;
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(posF32, 3));
            geo.setAttribute('normal', new THREE.BufferAttribute(norF32, 3));
            geo.setAttribute('uv', new THREE.BufferAttribute(uvF32, 2));
            geo.setIndex(new THREE.BufferAttribute(idxU16, 1));

            const mesh = new THREE.Mesh(geo, aliveMat);
            mesh.scale.setScalar(1.36);
            root.add(mesh);
          } catch (err) {
            console.warn('Hedwig perched mesh load failed:', err);
          }
        })();
      }
      root._ensureAssets = ensureHedwigAssets;

      // Hogwarts acceptance letter resting cleanly flat on the wooden ring right beside Hedwig's talons
      const env = buildCurvedEnvelopeMesh(0.32, 0.20, true);
      env.position.set(0.38, 0.02, 0.14);
      env.rotation.set(-Math.PI * 0.49, 0.22, 0.0);
      root.add(env);

      return { root, owlUniforms, env, curYaw: 0, curPitch: 0, curRoll: 0 };
    }

    // Single hero realistic perched Hedwig sitting cleanly on the clear wooden ring span!
    const perchedHedwig = createRealisticPerchedHedwig();
    perchedHedwig.root.position.set(2.42, 9.88, -1.58);
    perchedHedwig.root.rotation.y = -0.82;
    group.add(perchedHedwig.root);

    // True Owlery tower central timber column offset in local space (tower outer wall radius ~6.5m)
    const TOWER_CX = 3.2;
    const TOWER_CZ = -2.1;

    // 5 Owls circling well OUTSIDE the real Owlery stone tower (min radius >= 12.0m -> ZERO wall/perch clipping!)
    const OWL_SPECS = [
      { isSnowy: true, letter: true, rx: 13.5, rz: 12.2, yBase: 11.8, speed: 0.36, phase: 0.4, scale: 1.45 },
      { isSnowy: true, letter: true, rx: 16.5, rz: 14.5, yBase: 14.5, speed: -0.30, phase: 2.3, scale: 1.25 },
      { isSnowy: false, letter: true, rx: 12.2, rz: 11.8, yBase: 10.6, speed: 0.40, phase: 4.1, scale: 1.18 },
      { isSnowy: true, letter: false, rx: 18.8, rz: 16.2, yBase: 16.8, speed: 0.26, phase: 5.2, scale: 1.15 },
      { isSnowy: false, letter: false, rx: 14.8, rz: 13.2, yBase: 13.2, speed: -0.34, phase: 1.4, scale: 1.20 },
    ];
    const owls = OWL_SPECS.map((sp) => {
      const o = createArticulatedOwl(sp.isSnowy, sp.letter);
      o.root.scale.setScalar(sp.scale);
      group.add(o.root);
      return { ...o, sp };
    });

    // 10c. 22 Falling-Leaf & Leviosa-Vortex Hogwarts Letters (strictly outside tower walls, r >= 9.5m!)
    const LETTER_COUNT = 22;
    const letters = [];
    for (let i = 0; i < LETTER_COUNT; i++) {
      const m = buildCurvedEnvelopeMesh(0.42, 0.27, false);
      group.add(m);
      const baseRad = 9.8 + rand() * 5.6;
      letters.push({
        mesh: m,
        baseRad,
        rad: baseRad,
        ang: (i / LETTER_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.4,
        y: 6.5 + rand() * 12.0,
        fallSpeed: 0.32 + rand() * 0.24,
        orbitSpeed: 0.14 + rand() * 0.16,
        swayFreq: 1.15 + rand() * 0.75,
        swayAmp: 0.52 + rand() * 0.45,
        phase: rand() * Math.PI * 2,
        scaleBase: 0.88 + rand() * 0.28,
      });
    }

    // 10d. Bloom-safe warm gold stardust around the Owlery
    const DUST_N = 140;
    const dustPos = new Float32Array(DUST_N * 3);
    const dustSeed = new Float32Array(DUST_N * 3);
    const dustY = new Float32Array(DUST_N);
    for (let i = 0; i < DUST_N; i++) {
      const a = rand() * Math.PI * 2;
      const r = 9.0 + rand() * 7.5;
      const y = 6.5 + rand() * 12.0;
      dustPos[i * 3] = TOWER_CX + Math.cos(a) * r;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = TOWER_CZ + Math.sin(a) * r;
      dustSeed[i * 3] = a;
      dustSeed[i * 3 + 1] = r;
      dustSeed[i * 3 + 2] = 0.55 + rand() * 0.95;
      dustY[i] = y;
    }
    const dustGeo = new THREE.BufferGeometry();
    const dustAttr = new THREE.BufferAttribute(dustPos, 3);
    dustGeo.setAttribute('position', dustAttr);
    dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 3));

    const dustUniforms = {
      uClock: uniforms.clock,
      pixels: uniforms.pixels,
      uBoost: { value: 0.0 },
    };
    const dustMat = new THREE.ShaderMaterial({
      uniforms: dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uClock;
        uniform float pixels;
        uniform float uBoost;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.0, -mv.z);
          float tw = 0.45 + 0.55 * sin(uClock * 2.4 * aSeed.z + aSeed.x * 5.0);
          vAlpha = (0.18 + 0.62 * uBoost) * tw * smoothstep(95.0, 10.0, dist);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.045 + 0.055 * uBoost) * aSeed.z / dist, 1.8, 12.0);
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float m = exp(-dot(q, q) * 18.0);
          if (m < 0.02) discard;
          vec3 col = 1.0 - exp(-vec3(0.98, 0.76, 0.34) * 1.15);
          gl_FragColor = vec4(col, m * vAlpha);
        }
      `,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    dustPoints.frustumCulled = false;
    dustPoints.renderOrder = 3;
    group.add(dustPoints);

    // 10e. Helical Golden Leviosa Wind Ribbons (appear around the Owlery tower ONLY when V is cast — 2 draw calls!)
    function buildVortexRibbonGeo(rad, yStart, yEnd, turns, width) {
      const segs = 72;
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = t * turns * Math.PI * 2;
        const r = rad + Math.sin(t * Math.PI) * 1.1;
        const y = yStart + (yEnd - yStart) * t;
        const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        const hw = width * 0.5 * Math.sin(t * Math.PI);
        pos.push(cx, y - hw, cz, cx, y + hw, cz);
        uv.push(t, 0, t, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      return geo;
    }
    const vortexMat = new THREE.ShaderMaterial({
      uniforms: { uClock: uniforms.clock, uBoost: dustUniforms.uBoost },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uClock; uniform float uBoost;
        varying vec2 vUv;
        void main() {
          if (uBoost < 0.01) discard;
          float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float along = sin(vUv.x * 3.14159);
          float streak = 0.55 + 0.45 * sin(vUv.x * 28.0 - uClock * 7.5);
          float a = pow(across, 1.6) * along * streak * uBoost * 0.52;
          if (a < 0.01) discard;
          vec3 col = 1.0 - exp(-vec3(1.0, 0.78, 0.34) * 1.15);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const vortexGroup = new THREE.Object3D();
    vortexGroup.position.set(TOWER_CX, 0, TOWER_CZ);
    const vr1 = new THREE.Mesh(buildVortexRibbonGeo(9.6, 6.2, 18.6, 2.2, 1.05), vortexMat);
    const vr2 = new THREE.Mesh(buildVortexRibbonGeo(11.2, 7.0, 19.2, 1.9, 0.95), vortexMat);
    vr2.rotation.y = Math.PI;
    vortexGroup.add(vr1);
    vortexGroup.add(vr2);
    vortexGroup.visible = false;
    group.add(vortexGroup);

    const tmpP0 = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();
    let lastClock = -1;
    let leviosaEnd = -1;
    let leviosaBoost = 0;
    let lastGuideToast = -999;

    function evalOwlPos(sp, t, out) {
      const a = t * sp.speed + sp.phase;
      out.set(
        TOWER_CX + Math.cos(a) * sp.rx,
        sp.yBase + Math.sin(a * 2.0 + sp.phase) * 1.4,
        TOWER_CZ + Math.sin(a) * sp.rz
      );
      return out;
    }

    return {
      group,
      isNear(camPos) {
        const dx = camPos.x - OX;
        const dy = camPos.y - OY;
        const dz = camPos.z - 101.0;
        return dx * dx + dy * dy + dz * dz < 48 * 48;
      },
      triggerLeviosa(clock) {
        leviosaEnd = clock + 8.0;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const dx = camPos.x - OX;
        const dy = camPos.y - OY;
        const dist2 = dx * dx + dy * dy;
        if (dist2 > 140 * 140) {
          group.visible = false;
          return false;
        }
        group.visible = true;
        if (perchedHedwig && perchedHedwig.root && perchedHedwig.root._ensureAssets) {
          perchedHedwig.root._ensureAssets();
        }

        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        const levTarget = clock < leviosaEnd ? 1.0 : 0.0;
        leviosaBoost += (levTarget - leviosaBoost) * Math.min(1.0, dt * (levTarget > leviosaBoost ? 3.8 : 1.5));
        dustUniforms.uBoost.value = leviosaBoost;
        letterUniforms.uBoost.value = leviosaBoost;
        vortexGroup.visible = leviosaBoost > 0.015;
        if (vortexGroup.visible) vortexGroup.rotation.y += dt * (0.95 + leviosaBoost * 1.65);

        for (const o of owls) {
          evalOwlPos(o.sp, clock, tmpP0);
          evalOwlPos(o.sp, clock + 0.05, tmpP1);
          o.root.position.copy(tmpP0);
          const vx = tmpP1.x - tmpP0.x;
          const vy = tmpP1.y - tmpP0.y;
          const vz = tmpP1.z - tmpP0.z;
          const hLen = Math.hypot(vx, vz) || 1e-4;
          const yaw = Math.atan2(vx, vz);
          const pitch = -Math.atan2(vy, hLen);
          const bank = o.sp.speed > 0 ? 0.22 : -0.22;
          o.root.rotation.order = 'YXZ';
          o.root.rotation.set(pitch, yaw, bank);

          const cycle = (clock * 0.55 + o.sp.phase) % 3.2;
          const isFlapping = cycle < 1.65;
          const flapEnv = isFlapping ? Math.sin((cycle / 1.65) * Math.PI) : 0.0;
          const beat = Math.sin(clock * 6.2 + o.sp.phase * 2.0);
          const outerLag = Math.sin(clock * 6.2 + o.sp.phase * 2.0 - 0.65);

          o.wingMat.uniforms.uFlapA.value = 0.05 + beat * 0.70 * flapEnv;
          o.wingMat.uniforms.uFlapB.value = -0.08 + outerLag * 0.60 * flapEnv;
          o.tail.rotation.x = Math.sin(clock * 2.1 + o.sp.phase) * 0.07;
          o.head.rotation.y = Math.sin(clock * 1.1 + o.sp.phase) * 0.14;

          if (o.letterPivot) {
            o.letterPivot.rotation.x = 0.24 + 0.10 * flapEnv * (0.5 + 0.5 * beat) + Math.sin(clock * 3.1) * 0.04;
            o.letterPivot.rotation.z = Math.sin(clock * 2.3 + o.sp.phase) * 0.06;
          }
        }

        // Natural organic live animation for realistic perched Hedwig (glance-and-hold, breathing, ruffle & V-key letter tracking!)
        let targetYaw = 0, targetPitch = 0, targetRoll = 0;
        if (leviosaBoost > 0.1) {
          const orb = clock * 1.4;
          targetYaw = -0.44 + Math.sin(orb) * 0.18;
          targetPitch = -0.24 - Math.sin(orb * 1.3) * 0.06;
          targetRoll = -0.16 + Math.cos(orb) * 0.08;
        } else {
          const step = Math.floor(clock / 3.0);
          const h1 = Math.sin(step * 19.19) * 43758.5453;
          const r1 = (h1 - Math.floor(h1)) * 2.0 - 1.0;
          targetYaw = r1 * 0.56 + Math.sin(clock * 0.45) * 0.08;
          targetRoll = r1 * 0.16;
          targetPitch = Math.sin(clock * 0.65) * 0.05;
        }
        const damp = Math.min(1.0, dt * 3.6);
        perchedHedwig.curYaw += (targetYaw - perchedHedwig.curYaw) * damp;
        perchedHedwig.curPitch += (targetPitch - perchedHedwig.curPitch) * damp;
        perchedHedwig.curRoll += (targetRoll - perchedHedwig.curRoll) * damp;
        perchedHedwig.owlUniforms.uHeadYaw.value = perchedHedwig.curYaw;
        perchedHedwig.owlUniforms.uHeadPitch.value = perchedHedwig.curPitch;
        perchedHedwig.owlUniforms.uHeadRoll.value = perchedHedwig.curRoll;
        perchedHedwig.owlUniforms.uBreath.value = Math.sin(clock * 2.1) * 0.5 + 0.5;
        const rfPhase = clock % 9.0;
        perchedHedwig.owlUniforms.uRuffle.value = rfPhase < 0.65 ? Math.sin(rfPhase * 26.0) * Math.sin((rfPhase / 0.65) * Math.PI) : 0.0;

        if (perchedHedwig.env) {
          // Letter glides cleanly forward & outward as it levitates (zero collision with Hedwig's head/wings!)
          perchedHedwig.env.position.set(
            0.38 + leviosaBoost * (0.18 + Math.sin(clock * 1.4) * 0.06),
            0.02 + leviosaBoost * (0.64 + Math.sin(clock * 3.6) * 0.06),
            0.14 + leviosaBoost * (0.24 + Math.cos(clock * 1.4) * 0.05)
          );
          perchedHedwig.env.rotation.set(
            -Math.PI * 0.49 * (1.0 - leviosaBoost) + Math.sin(clock * 2.4) * 0.22 * leviosaBoost,
            0.22 + leviosaBoost * clock * 2.0,
            Math.cos(clock * 2.1) * 0.20 * leviosaBoost
          );
        }

        // Gentle guidance toast when standing inside the Owlery perches so visitors know to fly outside the arch window!
        const dIn = Math.hypot(camPos.x - OX, camPos.y - OY, camPos.z - 100.1);
        if (dIn < 9.0 && clock - lastGuideToast > 28.0) {
          lastGuideToast = clock;
          window.__HOGWARTS_UI__?.toast('✦ 猫头鹰棚 · 可飞出拱窗外探索，按 J 键施放飞来咒 (Accio)');
        }

        const Y_MIN = 6.2;
        const Y_MAX = 18.8;
        const Y_SPAN = Y_MAX - Y_MIN;
        for (const l of letters) {
          l.ang += dt * l.orbitSpeed * (1.0 + leviosaBoost * 6.5);
          const vy = -l.fallSpeed * (1.0 - leviosaBoost) + (2.15 + l.fallSpeed * 1.4) * leviosaBoost;
          l.y += dt * vy;
          if (l.y < Y_MIN) l.y += Y_SPAN;
          if (l.y > Y_MAX) l.y -= Y_SPAN;

          const vortexRad = 9.2 + (l.baseRad - 9.8) * 0.45 + Math.sin(l.ang * 2.0 + l.phase) * 0.55;
          const targetRad = l.baseRad * (1.0 - leviosaBoost) + vortexRad * leviosaBoost;
          l.rad += (targetRad - l.rad) * Math.min(1.0, dt * 3.0);

          const swayT = clock * l.swayFreq + l.phase;
          const flutter = Math.sin(swayT) * l.swayAmp * (1.0 - leviosaBoost * 0.65);
          const rCur = l.rad + flutter;

          l.mesh.position.set(
            TOWER_CX + Math.cos(l.ang) * rCur,
            l.y + Math.cos(swayT * 2.0) * 0.14 * (1.0 - leviosaBoost * 0.5),
            TOWER_CZ + Math.sin(l.ang) * rCur
          );

          const edgeFade = Math.min(
            Math.max(0.0, (l.y - Y_MIN) / 1.4),
            Math.max(0.0, (Y_MAX - l.y) / 1.4),
            1.0
          );
          const s = l.scaleBase * (1.0 + 0.24 * leviosaBoost) * (0.001 + 0.999 * edgeFade * edgeFade * (3.0 - 2.0 * edgeFade));
          l.mesh.scale.setScalar(s);

          const tangentYaw = -l.ang;
          const fallBank = Math.cos(swayT) * 0.55;
          const vortexPitch = -0.34 * leviosaBoost + Math.sin(swayT) * 0.22 * (1.0 - leviosaBoost * 0.6);
          const vortexRoll = fallBank * (1.0 - leviosaBoost * 0.55) + 0.38 * leviosaBoost;
          l.mesh.rotation.order = 'YXZ';
          l.mesh.rotation.set(vortexPitch, tangentYaw + Math.sin(swayT * 0.7) * 0.35 * (1.0 - leviosaBoost * 0.5), vortexRoll);
        }

        for (let i = 0; i < DUST_N; i++) {
          dustSeed[i * 3] += dt * (0.14 + leviosaBoost * 0.95) * dustSeed[i * 3 + 2];
          const ang = dustSeed[i * 3];
          const r = dustSeed[i * 3 + 1] - leviosaBoost * 0.6;
          dustY[i] += dt * (0.22 + leviosaBoost * 1.9) * dustSeed[i * 3 + 2];
          if (dustY[i] > Y_MAX) dustY[i] -= Y_SPAN;
          dustPos[i * 3] = TOWER_CX + Math.cos(ang) * r;
          dustPos[i * 3 + 1] = dustY[i];
          dustPos[i * 3 + 2] = TOWER_CZ + Math.sin(ang) * r;
        }
        dustAttr.needsUpdate = true;

        return this.isNear(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 11. 湖畔船屋 → 地下港口 · 一年级新生提灯小船 (海格 1.56x 领航大船 + 4 艘四学院新生小船 + 密封实木甲板 + 通透黄铜鸟笼 + 贴水夜雾 + 4 座迎宾火盆 + L 键银金扩散波纹)
  //     Boathouse overlook: (276, 141, 36) looking toward Boathouse (222, 101, z=0 water surface)
  // ---------------------------------------------------------------------------
  function createBoathouseLanternBoatsEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_BoathouseBoats';
    // Anchor on Black Lake surface z = 0.0; local Y-UP maps to world Z-UP via rotation.x = +PI/2
    // Local (x, y, z) -> World (ANCHOR_X + x, ANCHOR_Y - z, y)
    // Exact real Boathouse stone archway center from world lamps: World (200.01, 60.00), interior extends West to x=162.54!
    const ANCHOR_X = 200.0;
    const ANCHOR_Y = 60.0;
    group.position.set(ANCHOR_X, ANCHOR_Y, 0.0);
    group.rotation.x = Math.PI * 0.5;
    scene.add(group);

    const rand = mulberry32(19910902);
    const MOON_DIR = new THREE.Vector3(-0.34, 0.55, 0.76).normalize(); // Z-UP moonlight

    // Geometry helpers using ONLY game.js exported THREE classes (BufferGeometry, BufferAttribute, etc.)
    function buildBoxGeo(w, h, d) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const faces = [
        { n: [1, 0, 0], c: [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]] },
        { n: [-1, 0, 0], c: [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] },
        { n: [0, 1, 0], c: [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]] },
        { n: [0, -1, 0], c: [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]] },
        { n: [0, 0, 1], c: [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]] },
        { n: [0, 0, -1], c: [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]] },
      ];
      const pos = [], nor = [], uv = [], idx = [];
      let base = 0;
      for (const f of faces) {
        for (let k = 0; k < 4; k++) {
          pos.push(...f.c[k]);
          nor.push(...f.n);
        }
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        base += 4;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      return geo;
    }

    function buildTorusArcGeo(R, r, tubSegs, radSegs, arc) {
      const aMax = arc === undefined ? Math.PI * 2 : arc;
      const pos = [], idx = [];
      for (let j = 0; j <= tubSegs; j++) {
        const v = (j / tubSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        for (let i = 0; i <= radSegs; i++) {
          const u = (i / radSegs) * aMax;
          const cu = Math.cos(u), su = Math.sin(u);
          pos.push((R + r * cv) * cu, (R + r * cv) * su, r * sv);
        }
      }
      for (let j = 0; j < tubSegs; j++) {
        for (let i = 0; i < radSegs; i++) {
          const a = j * (radSegs + 1) + i;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function evalCR(pts, t, out) {
      const n = pts.length - 1;
      const f = Math.max(0, Math.min(n - 1e-6, t * n));
      const i = Math.floor(f);
      const u = f - i;
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[Math.min(n, i + 1)];
      const p3 = pts[Math.min(n, i + 2)];
      const u2 = u * u, u3 = u2 * u;
      out.set(
        0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
        0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
        0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
      );
      return out;
    }

    function buildTubeGeo(points, radius, segs, radSegs) {
      const pos = [], idx = [];
      const c = new THREE.Vector3(), cN = new THREE.Vector3(), T = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0), alt = new THREE.Vector3(1, 0, 0);
      const B = new THREE.Vector3(), N = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        evalCR(points, t, c);
        if (i === segs) {
          evalCR(points, Math.max(0, t - 0.02), cN);
          T.subVectors(c, cN);
        } else {
          evalCR(points, Math.min(1, t + 0.02), cN);
          T.subVectors(cN, c);
        }
        if (T.lengthSq() < 1e-10) T.set(0, 1, 0); else T.normalize();
        const ref = Math.abs(T.dot(up)) > 0.92 ? alt : up;
        B.crossVectors(T, ref);
        if (B.lengthSq() < 1e-10) B.set(1, 0, 0); else B.normalize();
        N.crossVectors(B, T).normalize();
        for (let j = 0; j <= radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          const ca = Math.cos(a) * radius, sa = Math.sin(a) * radius;
          pos.push(
            c.x + ca * B.x + sa * N.x,
            c.y + ca * B.y + sa * N.y,
            c.z + ca * B.z + sa * N.z
          );
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radSegs; j++) {
          const a = i * (radSegs + 1) + j;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    // Self-lit moonlit + warm cabin-glow shaders (no Three.js lights required, Bloom-safe!)
    function makeLitPropMat(hex, emissiveBoost) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uCol: { value: new THREE.Color(hex) },
          uMoonDir: { value: MOON_DIR },
          uEm: { value: emissiveBoost || 0.16 },
        },
        side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform vec3 uCol; uniform vec3 uMoonDir; uniform float uEm;
          varying vec3 vN; varying vec3 vW;
          void main() {
            vec3 N = normalize(vN);
            float ndl = max(0.0, dot(N, uMoonDir));
            float hemi = N.z * 0.5 + 0.5;
            vec3 col = uCol * (0.42 + 0.42 * ndl + 0.22 * hemi + uEm) + vec3(0.18, 0.12, 0.05) * uCol;
            gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
          }
        `,
      });
    }

    function makeLitMapMat(tex, tintHex, emBoost) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: tex },
          uTint: { value: new THREE.Color(tintHex || 0xffffff) },
          uMoonDir: { value: MOON_DIR },
          uEm: { value: emBoost || 0.28 },
        },
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform sampler2D uMap; uniform vec3 uTint; uniform vec3 uMoonDir; uniform float uEm;
          varying vec2 vUv; varying vec3 vN;
          void main() {
            vec3 base = texture2D(uMap, vUv).rgb * uTint;
            float ndl = abs(dot(normalize(vN), uMoonDir));
            vec3 col = base * (0.50 + 0.36 * ndl + uEm);
            gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
          }
        `,
      });
    }

    function makeWoodMat(tintHex) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uTint: { value: new THREE.Color(tintHex) },
          uMoonDir: { value: MOON_DIR },
          uLanternInt: { value: 0.55 },
        },
        side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN; varying vec3 vL; varying vec3 vW; void main(){ vL=position; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform vec3 uTint; uniform vec3 uMoonDir; uniform float uLanternInt;
          varying vec3 vN; varying vec3 vL; varying vec3 vW;
          void main() {
            float plank = smoothstep(0.0, 0.14, abs(fract(vL.y * 8.5) - 0.5));
            float grain = sin(vL.z * 26.0 + sin(vL.x * 14.0) * 1.5) * 0.06;
            vec3 wood = uTint * (0.78 + 0.22 * plank + grain);
            vec3 N = normalize(vN);
            vec3 V = normalize(cameraPosition - vW);
            float ndl = max(0.0, dot(N, uMoonDir));
            float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.6);
            vec3 localLantern = vec3(0.0, 1.32, 1.72);
            float lDist = length(localLantern - vL);
            float lAtten = 1.0 / (1.0 + lDist * lDist * 0.52);
            vec3 warmLit = vec3(1.0, 0.70, 0.30) * lAtten * uLanternInt * 1.65;
            vec3 col = wood * (0.44 + 0.42 * ndl) + wood * warmLit + vec3(0.42, 0.58, 0.80) * rim * 0.20;
            gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
          }
        `,
      });
    }

    const ironMat = makeLitPropMat(0x232730, 0.08);
    const brassMat = makeLitPropMat(0xb88b3a, 0.22);
    const darkBrassMat = makeLitPropMat(0x886730, 0.16);
    const pewterMat = makeLitPropMat(0x464d5c, 0.14);
    const leatherDarkMat = makeLitPropMat(0x2a180f, 0.08);
    const parchmentTagMat = makeLitPropMat(0xf0dfc0, 0.25);
    const hatFeltMat = makeLitPropMat(0x242836, 0.10);
    const ropeMat = makeLitPropMat(0xa68256, 0.15);
    const barrelWoodMat = makeLitPropMat(0x624026, 0.14);
    const owlEyeMat = makeLitPropMat(0xf4b22c, 0.55);

    // Shared prop geometries
    const trunkStrapGeo = buildBoxGeo(0.05, 0.354, 0.394);
    const trunkClaspGeo = buildBoxGeo(0.062, 0.068, 0.028);
    const trunkTagGeo = buildBoxGeo(0.14, 0.08, 0.012);
    const cageBaseGeo = new THREE.CylinderGeometry(0.175, 0.185, 0.042, 14);
    const cageRingGeo = buildTorusArcGeo(0.17, 0.006, 5, 18);
    const cageBarGeo = new THREE.CylinderGeometry(0.0048, 0.0048, 0.38, 5);
    const cageArchGeo = buildTorusArcGeo(0.17, 0.0048, 5, 16, Math.PI);
    const cageCapGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.018, 8);
    const cageFinialGeo = buildTorusArcGeo(0.028, 0.006, 5, 10);
    const cagePerchGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.32, 5);
    const hatBrimGeo = new THREE.CylinderGeometry(0.26, 0.27, 0.018, 16);
    const hatCrownGeo = new THREE.CylinderGeometry(0.008, 0.145, 0.38, 14);
    const hatBandGeo = buildTorusArcGeo(0.138, 0.016, 5, 16);
    const cauldronRimGeo = buildTorusArcGeo(0.132, 0.018, 6, 14);
    const barrelGeo = new THREE.CylinderGeometry(0.21, 0.19, 0.50, 12);
    const barrelHoopGeo = buildTorusArcGeo(0.205, 0.012, 5, 14);
    const bowRingGeo = buildTorusArcGeo(0.058, 0.012, 5, 12);
    const ropeCoilGeo = buildTorusArcGeo(0.16, 0.042, 6, 14);
    const lanHookRingGeo = buildTorusArcGeo(0.028, 0.007, 5, 10);
    const lanCapGeo = new THREE.CylinderGeometry(0.012, 0.118, 0.095, 6);
    const lanBaseGeo = new THREE.CylinderGeometry(0.096, 0.078, 0.045, 6);
    const lanRibGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.21, 5);
    const lanGlassGeo = new THREE.CylinderGeometry(0.084, 0.074, 0.195, 6);

    function buildHogwartsTrunk(leatherHex, w, h, d) {
      const g = new THREE.Object3D();
      const body = new THREE.Mesh(buildBoxGeo(w, h, d), makeLitPropMat(leatherHex, 0.18));
      body.position.y = h * 0.5;
      g.add(body);
      const sxScale = w / 0.62, syScale = h / 0.34, szScale = d / 0.38;
      for (const sx of [-w * 0.30, w * 0.30]) {
        const strap = new THREE.Mesh(trunkStrapGeo, leatherDarkMat);
        strap.scale.set(1, syScale, szScale);
        strap.position.set(sx, h * 0.5, 0);
        g.add(strap);
        const clasp = new THREE.Mesh(trunkClaspGeo, brassMat);
        clasp.position.set(sx, h * 0.72, d * 0.5 + 0.008);
        g.add(clasp);
      }
      const tag = new THREE.Mesh(trunkTagGeo, parchmentTagMat);
      tag.position.set(w * 0.05, h + 0.006, 0.02);
      tag.rotation.y = 0.22;
      g.add(tag);
      return g;
    }

    function buildHouseScarf(primaryHex, stripeHex) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 32;
      const ctx = c.getContext('2d');
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, 128, 32);
      ctx.fillStyle = stripeHex;
      for (let x = 6; x < 128; x += 22) ctx.fillRect(x, 0, 8, 32);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      const mat = makeLitMapMat(tex, 0xffffff, 0.32);

      const g = new THREE.Object3D();
      const topStrip = new THREE.Mesh(buildBoxGeo(0.24, 0.035, 0.22), mat);
      topStrip.position.set(0, 0.02, 0);
      g.add(topStrip);
      const outerTail = new THREE.Mesh(buildBoxGeo(0.032, 0.44, 0.20), mat);
      outerTail.position.set(0.125, -0.20, 0);
      outerTail.rotation.z = 0.14;
      g.add(outerTail);
      const innerTail = new THREE.Mesh(buildBoxGeo(0.032, 0.22, 0.18), mat);
      innerTail.position.set(-0.11, -0.09, 0);
      innerTail.rotation.z = -0.10;
      g.add(innerTail);
      return g;
    }

    function buildWizardHat() {
      const g = new THREE.Object3D();
      g.add(new THREE.Mesh(hatBrimGeo, hatFeltMat));
      const crown = new THREE.Mesh(hatCrownGeo, hatFeltMat);
      crown.position.set(0, 0.19, 0);
      crown.rotation.z = 0.16;
      g.add(crown);
      const band = new THREE.Mesh(hatBandGeo, brassMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = 0.032;
      g.add(band);
      return g;
    }

    // Fast geometry merger (merges static parts sharing a material into ONE draw call for silky 60fps!)
    function mergeGeos(entries) {
      let totalV = 0, totalI = 0;
      const prepared = entries.map(({ geo, pos, rot, scale }) => {
        const g = geo;
        const pAttr = g.attributes.position;
        const nAttr = g.attributes.normal;
        const idx = g.index;
        const m = new THREE.Matrix4();
        const obj = new THREE.Object3D();
        if (pos) obj.position.set(pos[0], pos[1], pos[2]);
        if (rot) obj.rotation.set(rot[0], rot[1], rot[2]);
        if (scale) obj.scale.set(scale[0], scale[1], scale[2]);
        obj.updateMatrix();
        m.copy(obj.matrix);
        const vCount = pAttr.count;
        const iCount = idx ? idx.count : vCount;
        totalV += vCount;
        totalI += iCount;
        return { pAttr, nAttr, idx, m, vCount, iCount };
      });
      const outPos = new Float32Array(totalV * 3);
      const outNor = new Float32Array(totalV * 3);
      const outIdx = new Uint32Array(totalI);
      const v = new THREE.Vector3();
      let vOff = 0, iOff = 0;
      for (const item of prepared) {
        const me = item.m.elements;
        for (let i = 0; i < item.vCount; i++) {
          v.set(item.pAttr.getX(i), item.pAttr.getY(i), item.pAttr.getZ(i)).applyMatrix4(item.m);
          outPos[(vOff + i) * 3] = v.x;
          outPos[(vOff + i) * 3 + 1] = v.y;
          outPos[(vOff + i) * 3 + 2] = v.z;
          if (item.nAttr) {
            const nx = item.nAttr.getX(i), ny = item.nAttr.getY(i), nz = item.nAttr.getZ(i);
            const rnx = me[0] * nx + me[4] * ny + me[8] * nz;
            const rny = me[1] * nx + me[5] * ny + me[9] * nz;
            const rnz = me[2] * nx + me[6] * ny + me[10] * nz;
            const rl = Math.hypot(rnx, rny, rnz) || 1;
            outNor[(vOff + i) * 3] = rnx / rl;
            outNor[(vOff + i) * 3 + 1] = rny / rl;
            outNor[(vOff + i) * 3 + 2] = rnz / rl;
          }
        }
        if (item.idx) {
          for (let i = 0; i < item.iCount; i++) outIdx[iOff + i] = item.idx.getX(i) + vOff;
        } else {
          for (let i = 0; i < item.iCount; i++) outIdx[iOff + i] = vOff + i;
        }
        vOff += item.vCount;
        iOff += item.iCount;
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(outNor, 3));
      merged.setIndex(new THREE.BufferAttribute(outIdx, 1));
      return merged;
    }

    // Pre-merged single-draw-call Victorian brass birdcage frame (replaces 17 separate meshes -> 1 mesh!)
    const cageEntries = [
      { geo: cageBaseGeo, pos: [0, 0.021, 0] },
      { geo: cageRingGeo, pos: [0, 0.22, 0], rot: [Math.PI * 0.5, 0, 0] },
      { geo: cageRingGeo, pos: [0, 0.40, 0], rot: [Math.PI * 0.5, 0, 0] },
      { geo: cageCapGeo, pos: [0, 0.57, 0] },
      { geo: cageFinialGeo, pos: [0, 0.605, 0] },
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      cageEntries.push({ geo: cageBarGeo, pos: [Math.cos(a) * 0.17, 0.21, Math.sin(a) * 0.17] });
    }
    for (let i = 0; i < 4; i++) {
      cageEntries.push({ geo: cageArchGeo, pos: [0, 0.40, 0], rot: [0, (i / 4) * Math.PI, 0] });
    }
    const mergedCageFrameGeo = mergeGeos(cageEntries);

    // Pre-merged single-draw-call Hexagonal Brass Lantern frame (replaces 9 separate meshes -> 1 mesh!)
    const lanEntries = [
      { geo: lanHookRingGeo, pos: [0, -0.025, 0] },
      { geo: lanCapGeo, pos: [0, -0.085, 0] },
      { geo: lanBaseGeo, pos: [0, -0.325, 0] },
    ];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      lanEntries.push({ geo: lanRibGeo, pos: [Math.cos(a) * 0.092, -0.215, Math.sin(a) * 0.092] });
    }
    const mergedLanternFrameGeo = mergeGeos(lanEntries);

    function buildOwlCage(hasWhiteOwl) {
      const g = new THREE.Object3D();
      g.add(new THREE.Mesh(mergedCageFrameGeo, darkBrassMat));
      const perch = new THREE.Mesh(cagePerchGeo, barrelWoodMat);
      perch.rotation.z = Math.PI * 0.5;
      perch.position.y = 0.12;
      g.add(perch);

      const owlMat = makeLitPropMat(hasWhiteOwl ? 0xeef2f8 : 0x8b6748, hasWhiteOwl ? 0.30 : 0.16);
      const oBody = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), owlMat);
      oBody.scale.set(0.88, 1.32, 0.92);
      oBody.position.y = 0.20;
      g.add(oBody);
      const oHead = new THREE.Mesh(new THREE.SphereGeometry(0.054, 8, 6), owlMat);
      oHead.position.y = 0.305;
      g.add(oHead);
      return g;
    }

    function buildPewterCauldron() {
      const g = new THREE.Object3D();
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), pewterMat);
      pot.scale.set(1.0, 0.86, 1.0);
      pot.position.y = 0.14;
      g.add(pot);
      const rim = new THREE.Mesh(cauldronRimGeo, pewterMat);
      rim.rotation.x = Math.PI * 0.5;
      rim.position.y = 0.255;
      g.add(rim);
      return g;
    }

    function buildSpellbookStack() {
      const g = new THREE.Object3D();
      const cols = [0x8c2326, 0x1e563a, 0x223d6e, 0x7c5620];
      const bookGeo = buildBoxGeo(0.28, 0.058, 0.20);
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(bookGeo, makeLitPropMat(cols[i], 0.16));
        b.position.set(0, 0.03 + i * 0.059, 0);
        b.rotation.y = (i - 1.5) * 0.16;
        g.add(b);
      }
      return g;
    }

    function buildHagridBarrel() {
      const g = new THREE.Object3D();
      const barrel = new THREE.Mesh(barrelGeo, barrelWoodMat);
      barrel.position.y = 0.25;
      g.add(barrel);
      for (const y of [0.11, 0.39]) {
        const hoop = new THREE.Mesh(barrelHoopGeo, ironMat);
        hoop.rotation.x = Math.PI * 0.5;
        hoop.position.y = y;
        g.add(hoop);
      }
      return g;
    }

    function buildPennantFlag(primaryHex, trimHex, letter, mastH, flagW, flagH) {
      const g = new THREE.Object3D();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, mastH, 6), barrelWoodMat);
      mast.position.y = mastH * 0.5;
      g.add(mast);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.040, 8, 6), brassMat);
      finial.position.y = mastH + 0.015;
      g.add(finial);

      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = trimHex;
      ctx.fillRect(0, 0, 256, 16);
      ctx.fillRect(0, 112, 256, 16);
      ctx.fillRect(0, 0, 12, 128);
      ctx.font = 'bold 62px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 92, 66);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;

      const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 8, 2);
      const pos = flagGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const u = (x + flagW * 0.5) / flagW;
        pos.setY(i, pos.getY(i) * (1.0 - u * 0.56));
        pos.setX(i, x + flagW * 0.5);
      }
      flagGeo.computeVertexNormals();
      const flag = new THREE.Mesh(flagGeo, makeLitMapMat(tex, 0xffffff, 0.34));
      flag.position.set(0, mastH - flagH * 0.58, 0);
      flag.rotation.y = Math.PI * 0.5;
      g.add(flag);
      return { group: g, flag };
    }

    // Boat hull + watertight deck + gunwales + lantern post
    function evalBoatHalfBeam(tz) {
      const bowTaper = Math.sin(Math.pow(tz, 0.82) * Math.PI);
      return 0.66 * Math.pow(Math.max(0.0001, bowTaper), 0.72);
    }

    function buildBoatHullGeo() {
      const segZ = 20, segU = 12;
      const pos = [], idx = [];
      const halfLen = 1.72;
      for (let j = 0; j <= segZ; j++) {
        const tz = j / segZ;
        const z = (tz - 0.5) * 2.0 * halfLen;
        const halfBeam = evalBoatHalfBeam(tz);
        const sheer = 0.58 + 0.24 * Math.pow(Math.abs(tz - 0.48) * 2.0, 2.2);
        const keelY = -0.08 + 0.22 * Math.pow(Math.abs(tz - 0.5) * 2.0, 2.4);
        for (let i = 0; i <= segU; i++) {
          const u = (i / segU) * 2.0 - 1.0;
          const au = Math.abs(u);
          pos.push(
            Math.sign(u) * halfBeam * Math.sin(au * Math.PI * 0.52),
            keelY + (sheer - keelY) * Math.pow(au, 1.55),
            z
          );
        }
      }
      for (let j = 0; j < segZ; j++) {
        for (let i = 0; i < segU; i++) {
          const a = j * (segU + 1) + i;
          const b = a + segU + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function buildWatertightDeckGeo() {
      const segZ = 18, segX = 6;
      const pos = [], idx = [];
      const halfLen = 1.66;
      const deckY = 0.16;
      for (let j = 0; j <= segZ; j++) {
        const tz = j / segZ;
        const z = (tz - 0.5) * 2.0 * halfLen;
        const sheer = 0.58 + 0.24 * Math.pow(Math.abs(tz - 0.48) * 2.0, 2.2);
        const keelY = -0.08 + 0.22 * Math.pow(Math.abs(tz - 0.5) * 2.0, 2.4);
        const tH = Math.max(0.0, Math.min(0.95, (deckY - keelY) / Math.max(0.05, sheer - keelY)));
        const au = Math.pow(tH, 1.0 / 1.55);
        const halfW = evalBoatHalfBeam(tz) * Math.sin(au * Math.PI * 0.52) * 0.985;
        for (let i = 0; i <= segX; i++) {
          const u = (i / segX) * 2.0 - 1.0;
          pos.push(u * halfW, deckY + (1.0 - u * u) * 0.012, z);
        }
      }
      for (let j = 0; j < segZ; j++) {
        for (let i = 0; i < segX; i++) {
          const a = j * (segX + 1) + i;
          const b = a + segX + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function buildGunwaleGeo(sideSign) {
      const pts = [];
      const halfLen = 1.72;
      for (let j = 0; j <= 12; j++) {
        const tz = j / 12;
        const z = (tz - 0.5) * 2.0 * halfLen;
        const halfBeam = evalBoatHalfBeam(tz);
        const sheer = 0.58 + 0.24 * Math.pow(Math.abs(tz - 0.48) * 2.0, 2.2);
        pts.push(new THREE.Vector3(sideSign * halfBeam * Math.sin(Math.PI * 0.52), sheer, z));
      }
      return buildTubeGeo(pts, 0.038, 20, 6);
    }

    const boatHullGeo = buildBoatHullGeo();
    const watertightDeckGeo = buildWatertightDeckGeo();
    const gunwaleLGeo = buildGunwaleGeo(-1);
    const gunwaleRGeo = buildGunwaleGeo(1);
    const lanternPostGeo = buildTubeGeo([
      new THREE.Vector3(0, 0.50, 1.48),
      new THREE.Vector3(0, 1.18, 1.56),
      new THREE.Vector3(0, 1.58, 1.66),
      new THREE.Vector3(0, 1.60, 1.82),
      new THREE.Vector3(0, 1.50, 1.88),
    ], 0.024, 16, 6);

    const wakeGeo = new THREE.PlaneGeometry(4.2, 6.8, 1, 1);
    wakeGeo.rotateX(-Math.PI * 0.5);

    const HOUSE_SPECS = [
      { primary: '#a61c20', trim: '#f2c444', letter: 'G', wakeHex: 0xe87038 },
      { primary: '#187242', trim: '#dce4ee', letter: 'S', wakeHex: 0x38c878 },
      { primary: '#1e4ea8', trim: '#dfa056', letter: 'R', wakeHex: 0x4c8ef2 },
      { primary: '#e6b224', trim: '#1d1f26', letter: 'H', wakeHex: 0xf0c240 },
    ];

    function createLanternBoat(index, isHagridLead) {
      const root = new THREE.Object3D();
      const hullMat = makeWoodMat(isHagridLead ? 0x52341e : 0x624228);
      const seatMat = makeWoodMat(isHagridLead ? 0x6a4528 : 0x7a5334);

      root.add(new THREE.Mesh(boatHullGeo, hullMat));
      root.add(new THREE.Mesh(watertightDeckGeo, seatMat));
      root.add(new THREE.Mesh(gunwaleLGeo, seatMat));
      root.add(new THREE.Mesh(gunwaleRGeo, seatMat));

      const benchSpecs = [
        { z: 0.72, w: 0.80 },
        { z: -0.02, w: 1.02 },
        { z: -0.78, w: 0.78 },
      ];
      for (const bs of benchSpecs) {
        const bench = new THREE.Mesh(buildBoxGeo(bs.w, 0.055, 0.30), seatMat);
        bench.position.set(0, 0.39, bs.z);
        root.add(bench);
      }

      const bowRing = new THREE.Mesh(bowRingGeo, brassMat);
      bowRing.position.set(0, 0.65, 1.72);
      root.add(bowRing);

      // Detail cargo group hidden during water reflection pass for 2x faster rendering!
      const cargoDetail = new THREE.Object3D();
      root.add(cargoDetail);

      let sternFlag = null;
      if (isHagridLead) {
        const barrel1 = buildHagridBarrel();
        barrel1.position.set(-0.24, 0.17, -0.45);
        cargoDetail.add(barrel1);

        const barrel2 = buildHagridBarrel();
        barrel2.scale.setScalar(0.86);
        barrel2.position.set(0.22, 0.17, -0.52);
        cargoDetail.add(barrel2);

        const bigTrunk = buildHogwartsTrunk(0x5c2e1c, 0.76, 0.38, 0.44);
        bigTrunk.position.set(0.0, 0.17, 0.28);
        bigTrunk.rotation.y = 0.08;
        cargoDetail.add(bigTrunk);

        const topBag = buildHogwartsTrunk(0x3a2618, 0.44, 0.24, 0.30);
        topBag.position.set(-0.08, 0.55, 0.26);
        topBag.rotation.y = -0.22;
        cargoDetail.add(topBag);

        const rope = new THREE.Mesh(ropeCoilGeo, ropeMat);
        rope.rotation.x = Math.PI * 0.5;
        rope.position.set(0.18, 0.45, 0.74);
        cargoDetail.add(rope);

        const pen = buildPennantFlag('#7e1418', '#f2cc68', 'H', 1.95, 1.15, 0.56);
        pen.group.position.set(0, 0.42, -1.48);
        root.add(pen.group);
        sternFlag = pen.flag;
      } else {
        const hs = HOUSE_SPECS[(index - 1) % 4];
        const mirror = index % 2 === 0 ? 1 : -1;

        const hPen = buildPennantFlag(hs.primary, hs.trim, hs.letter, 1.32, 0.82, 0.40);
        hPen.group.position.set(0, 0.40, -1.42);
        root.add(hPen.group);
        sternFlag = hPen.flag;

        const scarf = buildHouseScarf(hs.primary, hs.trim);
        scarf.position.set(mirror * 0.62, 0.59, 0.14);
        if (mirror < 0) scarf.rotation.y = Math.PI;
        cargoDetail.add(scarf);

        const cage = buildOwlCage(index % 2 === 1);
        cage.position.set(mirror * 0.16, 0.42, -0.02);
        cargoDetail.add(cage);

        const trunkBot = buildHogwartsTrunk(index % 2 === 0 ? 0x6b2c20 : 0x4b301c, 0.62, 0.32, 0.36);
        trunkBot.position.set(mirror * -0.06, 0.17, -0.44);
        trunkBot.rotation.y = mirror * 0.10;
        cargoDetail.add(trunkBot);

        const trunkTop = buildHogwartsTrunk(hs.primary, 0.44, 0.22, 0.26);
        trunkTop.position.set(mirror * -0.03, 0.49, -0.46);
        trunkTop.rotation.y = -mirror * 0.18;
        cargoDetail.add(trunkTop);

        const hat = buildWizardHat();
        hat.position.set(mirror * -0.14, 0.42, 0.72);
        hat.rotation.y = index * 1.1;
        cargoDetail.add(hat);

        const cauldron = buildPewterCauldron();
        cauldron.position.set(mirror * 0.20, 0.42, 0.70);
        cargoDetail.add(cauldron);

        const books = buildSpellbookStack();
        books.position.set(mirror * 0.16, 0.42, -0.78);
        cargoDetail.add(books);
      }

      root.add(new THREE.Mesh(lanternPostGeo, ironMat));

      const lanternPivot = new THREE.Object3D();
      lanternPivot.position.set(0, 1.49, 1.88);
      const lanternBody = new THREE.Object3D();
      lanternBody.scale.setScalar(isHagridLead ? 1.42 : 1.04);

      lanternBody.add(new THREE.Mesh(mergedLanternFrameGeo, brassMat));

      const lanternUniforms = {
        uInt: { value: isHagridLead ? 0.85 : 0.65 },
        uClock: uniforms.clock,
        pixels: uniforms.pixels,
        uSeed: { value: index * 1.73 },
      };
      const glassMat = new THREE.ShaderMaterial({
        uniforms: lanternUniforms,
        transparent: true,
        vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uInt; uniform float uClock; uniform float uSeed;
          varying vec3 vL;
          void main() {
            float fl = 0.90 + 0.10 * sin(uClock * 5.2 + uSeed) * cos(uClock * 8.7 + uSeed * 2.1);
            float core = exp(-dot(vL.xz, vL.xz) * 140.0) * exp(-vL.y * vL.y * 160.0);
            vec3 col = mix(vec3(0.94, 0.56, 0.16), vec3(1.16, 0.90, 0.46), 0.35 + 0.65 * core) * uInt * fl;
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 0.92);
          }
        `,
      });
      const glass = new THREE.Mesh(lanGlassGeo, glassMat);
      glass.position.y = -0.215;
      lanternBody.add(glass);

      const haloMat = new THREE.ShaderMaterial({
        uniforms: lanternUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uInt;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            float sz = mix(0.42, 1.35, clamp((uInt - 0.20) / 1.80, 0.0, 1.0));
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mv.xy += position.xy * sz;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uInt; uniform float uClock; uniform float uSeed;
          varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float g = exp(-r * r * 4.6);
            if (g < 0.015) discard;
            float fl = 0.92 + 0.08 * sin(uClock * 5.2 + uSeed);
            float br = clamp(uInt, 0.0, 2.4);
            vec3 col = 1.0 - exp(-vec3(1.05, 0.72, 0.28) * g * br * fl * 1.15);
            float a = g * clamp(0.18 + 0.52 * (br / 2.2), 0.0, 0.72);
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), haloMat);
      halo.position.y = -0.215;
      halo.renderOrder = 4;
      lanternBody.add(halo);

      // Warm golden water-surface reflection pool directly beneath the bow lantern (makes L-key ignition unmistakable from 60m away!)
      const poolMat = new THREE.ShaderMaterial({
        uniforms: lanternUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uInt; uniform float uClock; uniform float uSeed;
          varying vec2 vUv;
          void main() {
            vec2 q = (vUv - 0.5) * 2.0;
            float r = length(q);
            if (r > 1.0) discard;
            float rip = 0.78 + 0.22 * sin(r * 16.0 - uClock * 3.8 + uSeed);
            float g = exp(-r * r * 3.8) * rip;
            float br = clamp((uInt - 0.22) / 1.85, 0.0, 1.0);
            float a = g * (0.06 + 0.44 * br);
            if (a < 0.01) discard;
            vec3 col = 1.0 - exp(-vec3(1.0, 0.70, 0.26) * (0.55 + 0.95 * br));
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      const poolGeo = new THREE.PlaneGeometry(5.2, 5.2);
      poolGeo.rotateX(-Math.PI * 0.5);
      const waterPool = new THREE.Mesh(poolGeo, poolMat);
      waterPool.position.set(0, 0.14, 1.75);
      waterPool.renderOrder = 3;
      root.add(waterPool);

      // Rising warm-gold magic embers
      const EMBER_N = 12;
      const ePos = new Float32Array(EMBER_N * 3);
      const eSeed = new Float32Array(EMBER_N * 3);
      for (let k = 0; k < EMBER_N; k++) {
        eSeed[k * 3] = rand() * Math.PI * 2;
        eSeed[k * 3 + 1] = 0.5 + rand() * 0.8;
        eSeed[k * 3 + 2] = rand();
      }
      const eGeo = new THREE.BufferGeometry();
      eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
      eGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeed, 3));
      const eMat = new THREE.ShaderMaterial({
        uniforms: lanternUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute vec3 aSeed;
          uniform float uClock; uniform float pixels; uniform float uInt;
          varying float vA;
          void main() {
            float life = fract(uClock * 0.42 * aSeed.y + aSeed.z);
            vec3 p = vec3(
              cos(aSeed.x + life * 4.5) * (0.06 + life * 0.24),
              -0.12 + life * 1.25,
              sin(aSeed.x + life * 4.5) * (0.06 + life * 0.24)
            );
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float d = max(1.0, -mv.z);
            vA = sin(life * 3.14159) * smoothstep(0.55, 1.15, uInt) * 0.72 * smoothstep(95.0, 12.0, d);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.032 * (1.0 - life * 0.5) / d, 1.4, 6.0);
          }
        `,
        fragmentShader: `
          varying float vA;
          void main() {
            float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 20.0);
            if (m < 0.02 || vA < 0.01) discard;
            gl_FragColor = vec4(vec3(0.95, 0.72, 0.32), m * vA);
          }
        `,
      });
      const embers = new THREE.Points(eGeo, eMat);
      embers.frustumCulled = false;
      lanternBody.add(embers);

      lanternPivot.add(lanternBody);
      root.add(lanternPivot);

      // V-shaped Kelvin wake with house-tinted shimmer on Lumos
      const wakeColHex = isHagridLead ? 0xf6c656 : HOUSE_SPECS[(index - 1) % 4].wakeHex;
      const wakeUniforms = {
        uClock: uniforms.clock,
        uInt: { value: 0.55 },
        uSeed: { value: index * 2.1 },
        uMagicCol: { value: new THREE.Color(wakeColHex) },
      };
      const wakeMat = new THREE.ShaderMaterial({
        uniforms: wakeUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uClock; uniform float uInt; uniform float uSeed; uniform vec3 uMagicCol;
          varying vec2 vUv;
          void main() {
            float back = 1.0 - vUv.y;
            float x = abs(vUv.x - 0.5) * 2.0;
            float armX = 0.07 + back * 0.68;
            float vArm = exp(-pow((x - armX) * 9.5, 2.0)) * smoothstep(0.0, 0.14, back) * smoothstep(1.0, 0.25, back);
            float ripple = 0.55 + 0.45 * sin(back * 26.0 - uClock * 5.0 + uSeed);
            float centerWash = exp(-x * x * 18.0) * exp(-back * 3.2) * 0.46;
            float a = (vArm * ripple + centerWash) * (0.28 + 0.20 * clamp(uInt - 0.50, 0.0, 1.0));
            if (a < 0.01) discard;
            vec3 col = mix(vec3(0.45, 0.64, 0.88), uMagicCol, clamp((uInt - 0.55) * 1.35, 0.0, 0.90));
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      const wake = new THREE.Mesh(wakeGeo, wakeMat);
      wake.position.set(0, 0.18, -3.55);
      wake.renderOrder = 3;
      root.add(wake);

      const baseScale = isHagridLead ? 1.56 : 1.08;
      root.scale.setScalar(baseScale);
      group.add(root);
      return { root, cargoDetail, lanternPivot, sternFlag, hullMat, seatMat, lanternUniforms, wakeUniforms, baseScale };
    }

    // 5-boat staggered V-formation gliding from distant SE Black Lake mist (335, 76) straight INSIDE real Boathouse archway (206, 88)!
    // Completely separated from Black Lake Patronus Stag (CX=272, CY=162, y in [148..176]) by 50+ meters!
    const FLOTILLA_SPECS = [
      { isHagrid: true, sOff: 0.66, latOff: 0.0 },
      { isHagrid: false, sOff: 0.52, latOff: -3.4 },
      { isHagrid: false, sOff: 0.46, latOff: 3.2 },
      { isHagrid: false, sOff: 0.30, latOff: -2.6 },
      { isHagrid: false, sOff: 0.22, latOff: 3.6 },
    ];
    const boats = FLOTILLA_SPECS.map((sp, i) => ({
      ...createLanternBoat(i, sp.isHagrid),
      idx: i,
      isHagrid: sp.isHagrid,
      s: sp.sOff,
      latOff: sp.latOff,
      intensity: sp.isHagrid ? 0.85 : 0.65,
    }));

    function smoothstepJS(e0, e1, x) {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }

    // Local path (World = (200 + x, 60 - z)):
    // Start: local (+115, +4) => World (315, 56) [distant East Black Lake mist, 115m from archway, >100m from Stag!]
    // Exact Boathouse archway entrance: local (0, 0) => World (200.0, 60.0) [between real lamp posts at y=54.69 & y=65.31!]
    // End: local (-32, 0) => World (168.0, 60.0) [32m deep INSIDE real stone Boathouse walls along interior centerline y=60!]
    const PATH_SX = 115.0, PATH_SZ = 4.0;
    const PATH_EX = -32.0, PATH_EZ = 0.0;
    const PATH_DX = PATH_EX - PATH_SX, PATH_DZ = PATH_EZ - PATH_SZ;
    const PATH_LEN = Math.hypot(PATH_DX, PATH_DZ);
    const PERP_X = -PATH_DZ / PATH_LEN;
    const PERP_Z = PATH_DX / PATH_LEN;

    function evalBoatPath(s, latOff, out) {
      const cx = PATH_SX + PATH_DX * s;
      const cz = PATH_SZ + PATH_DZ * s;
      // Straighten completely onto centerline y=60.0 by s=0.72 (world x=209, 9m BEFORE archway at x=200) so boats enter archway dead-center!
      const sCurve = Math.sin(s * Math.PI * 1.35) * 4.5 * smoothstepJS(0.70, 0.35, s);
      const funnel = smoothstepJS(0.72, 0.45, s);
      const lat = sCurve + latOff * funnel;
      out.set(cx + PERP_X * lat, 0.0, cz + PERP_Z * lat);
      return out;
    }

    // 2 Ancient Welcome Braziers standing right outside the real Boathouse archway piers (World (203.0, 53.6) & (203.0, 66.4))
    const brazierLocalCoords = [
      new THREE.Vector3(3.0, 0.0, 6.4),
      new THREE.Vector3(3.0, 0.0, -6.4),
    ];
    const braziers = [];
    const brazierPillarGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.2, 8);
    const brazierBowlGeo = new THREE.CylinderGeometry(0.46, 0.24, 0.30, 8);
    for (let i = 0; i < brazierLocalCoords.length; i++) {
      const p = brazierLocalCoords[i];
      const bg = new THREE.Object3D();
      bg.position.copy(p);
      const pil = new THREE.Mesh(brazierPillarGeo, ironMat);
      pil.position.y = 1.05;
      bg.add(pil);
      const bowl = new THREE.Mesh(brazierBowlGeo, ironMat);
      bowl.position.y = 2.25;
      bg.add(bowl);

      const bUniforms = { uClock: uniforms.clock, uInt: { value: 0.45 }, uSeed: { value: i * 1.9 } };
      const flameMat = new THREE.ShaderMaterial({
        uniforms: bUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          uniform float uClock; uniform float uInt; uniform float uSeed;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 q = position;
            float h = clamp((q.y + 0.45) / 0.9, 0.0, 1.0);
            q.x += sin(uClock * 6.5 + h * 4.5 + uSeed) * 0.09 * h * uInt;
            q.z += cos(uClock * 5.8 + h * 4.0 + uSeed) * 0.09 * h * uInt;
            q.y *= (0.45 + 0.72 * uInt);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uInt;
          varying vec2 vUv;
          void main() {
            float y = vUv.y;
            float x = abs(vUv.x - 0.5) * 2.0;
            float shape = smoothstep(1.0 - y * 0.85, 0.1, x) * smoothstep(1.0, 0.15, y);
            vec3 col = mix(vec3(1.0, 0.88, 0.45), vec3(0.95, 0.38, 0.08), y);
            col = 1.0 - exp(-col * uInt * 1.15);
            float a = shape * (0.25 + 0.56 * uInt);
            if (a < 0.02) discard;
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.98), flameMat);
      f1.position.y = 2.75;
      bg.add(f1);
      const f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.98), flameMat);
      f2.position.y = 2.75;
      f2.rotation.y = Math.PI * 0.5;
      bg.add(f2);

      const haloMat = new THREE.ShaderMaterial({
        uniforms: bUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            mv.xy += position.xy;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uInt;
          varying vec2 vUv;
          void main() {
            float r = length(vUv - 0.5) * 2.0;
            float g = exp(-r * r * 5.2);
            if (g < 0.015) discard;
            vec3 col = 1.0 - exp(-vec3(1.0, 0.62, 0.22) * g * uInt * 1.08);
            gl_FragColor = vec4(col, g * 0.48 * uInt);
          }
        `,
      });
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), haloMat);
      halo.position.y = 2.75;
      bg.add(halo);

      group.add(bg);
      braziers.push({ pos: p, uniforms: bUniforms, intensity: 0.45 });
    }

    // Low-lying drifting Black Lake night mist layers (strictly Bloom-safe)
    const mistMat = new THREE.ShaderMaterial({
      uniforms: { uClock: uniforms.clock },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform float uClock;
        varying vec2 vUv; varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.1) * 0.30 + noise(p * 4.3 + 7.2) * 0.15; }
        void main() {
          float radial = smoothstep(0.50, 0.12, length(vUv - 0.5));
          float n = fbm(vW.xy * 0.065 + vec2(uClock * 0.04, -uClock * 0.03));
          float a = smoothstep(0.38, 0.80, n) * radial * 0.18;
          if (a < 0.008) discard;
          gl_FragColor = vec4(vec3(0.42, 0.56, 0.76), a);
        }
      `,
    });
    const mistMeshes = [];
    for (const [my, msz] of [[0.38, 86], [0.95, 74]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(msz, msz), mistMat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(42, my, 2);
      m.renderOrder = 2;
      group.add(m);
      mistMeshes.push(m);
    }

    // Canon Book Echo: 2 arrived First-Year Lantern Boats moored gently inside the Underground Harbour (tn[17]: 179, -15.36, 2.38 looking West!)
    // Local = (WorldX - 248, 0, 108 - WorldY)
    const harbourMooredSpecs = [
      { idx: 1, lx: 168.0 - ANCHOR_X, lz: ANCHOR_Y - (-13.8), yaw: -Math.PI * 0.56 }, // Gryffindor boat moored inside north side of cave
      { idx: 3, lx: 163.5 - ANCHOR_X, lz: ANCHOR_Y - (-17.8), yaw: -Math.PI * 0.44 }, // Ravenclaw boat moored inside south side of cave
    ];
    const harbourMooredBoats = harbourMooredSpecs.map((ms) => {
      const b = createLanternBoat(ms.idx, false);
      b.root.position.set(ms.lx, 0.06, ms.lz);
      b.root.rotation.order = 'YXZ';
      b.root.rotation.y = ms.yaw;
      // Moored boats are stationary, so hide high-speed V-wake mesh
      const wakeMesh = b.root.children[b.root.children.length - 1];
      if (wakeMesh) wakeMesh.visible = false;
      return { ...b, ms, intensity: 0.78 };
    });

    // Expanding Silver-Gold Lumos Magic Ring sweeping across the lake surface (local y = 0.24)
    const waveUniforms = {
      uClock: uniforms.clock,
      uRadius: { value: -10.0 },
      uAlpha: { value: 0.0 },
    };
    const waveMat = new THREE.ShaderMaterial({
      uniforms: waveUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vLocal; void main(){ vLocal = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform float uClock; uniform float uRadius; uniform float uAlpha;
        varying vec2 vLocal;
        void main() {
          if (uAlpha < 0.005 || uRadius <= 0.0) discard;
          float dW = length(vLocal);
          float ring = exp(-pow((dW - uRadius) * 0.65, 2.0));
          float trail = smoothstep(uRadius + 0.5, uRadius - 5.5, dW) * step(dW, uRadius + 0.5) * 0.25;
          float shimmer = 0.72 + 0.28 * sin(dW * 2.8 - uClock * 7.5 + atan(vLocal.y, vLocal.x) * 8.0);
          float a = (ring + trail) * shimmer * uAlpha * 0.72;
          if (a < 0.01) discard;
          vec3 col = 1.0 - exp(-mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.82, 0.42), 0.58) * a * 1.35);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    const waveRingMesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 1, 1), waveMat);
    waveRingMesh.rotation.x = -Math.PI * 0.5;
    waveRingMesh.position.set(0, 0.24, 0);
    waveRingMesh.renderOrder = 5;
    group.add(waveRingMesh);

    const tmpP0 = new THREE.Vector3();
    const tmpP1 = new THREE.Vector3();
    const waveOriginLocal = new THREE.Vector3(0, 0, 0);
    const WAVE_SPEED = 24.0;
    let waveStart = -999;
    let lumosLit = false;
    let lastClock = -1;

    return {
      group,
      isNear(camPos) {
        return (
          Math.hypot(camPos.x - 220, camPos.y - 68) < 110 ||
          Math.hypot(camPos.x - 276, camPos.y - 141) < 68 ||
          Math.hypot(camPos.x - 179, camPos.y + 15.36) < 65
        );
      },
      triggerLumos(clock, isOn) {
        lumosLit = isOn !== false;
        if (lumosLit) {
          waveStart = clock;
          waveOriginLocal.copy(boats[0].root.position);
          waveOriginLocal.y = 0;
          waveRingMesh.position.set(waveOriginLocal.x, 0.24, waveOriginLocal.z);
        }
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled) {
          group.visible = false;
          return false;
        }
        const dist = Math.hypot(camPos.x - ANCHOR_X, camPos.y - ANCHOR_Y);
        const distHarbour = Math.hypot(camPos.x - 172, camPos.y + 16);
        if (dist > 250 && distHarbour > 110) {
          group.visible = false;
          return false;
        }
        group.visible = true;
        // Hide mist, wave overlay & fine cabin cargo during water reflection pass for silky performance!
        for (const m of mistMeshes) m.visible = !reflecting && dist < 240;
        waveRingMesh.visible = !reflecting && dist < 240;

        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        if (!reflecting) lastClock = clock;

        const waveAge = clock - waveStart;
        waveUniforms.uRadius.value = waveAge >= 0 && waveAge < 3.6 ? waveAge * WAVE_SPEED : -10.0;
        waveUniforms.uAlpha.value = waveAge >= 0 && waveAge < 3.6 ? Math.sin((waveAge / 3.6) * Math.PI) * 0.90 : 0.0;

        for (const br of braziers) {
          const dW = Math.hypot(br.pos.x - waveOriginLocal.x, br.pos.z - waveOriginLocal.z);
          const hitTime = waveStart + dW / WAVE_SPEED;
          const lit = lumosLit && clock >= hitTime;
          const target = lit ? 1.85 : 0.25;
          if (!reflecting) br.intensity += (target - br.intensity) * Math.min(1.0, dt * (lit ? 4.5 : 1.6));
          br.uniforms.uInt.value = br.intensity;
        }

        const showLakeBoats = dist < 245;
        for (const b of boats) {
          b.root.visible = showLakeBoats;
          if (!showLakeBoats) continue;
          if (b.cargoDetail) b.cargoDetail.visible = !reflecting;
          const dW = Math.hypot(b.root.position.x - waveOriginLocal.x, b.root.position.z - waveOriginLocal.z);
          const hitTime = waveStart + dW / WAVE_SPEED;
          const lit = lumosLit && clock >= hitTime;
          // High contrast: quiet dim amber (0.24..0.32) by default -> radiant warm gold (2.1..2.35) when Lumos is active!
          const baseInt = b.isHagrid ? 0.34 : 0.24;
          const targetInt = lit ? (b.isHagrid ? 2.35 : 2.10) : baseInt;
          if (!reflecting) {
            b.intensity += (targetInt - b.intensity) * Math.min(1.0, dt * (lit ? 4.8 : 1.8));
            const speed = 0.010 * (1.0 + Math.max(0, b.intensity - baseInt) * 0.32);
            b.s = (b.s + dt * speed) % 1.0;
          }

          evalBoatPath(b.s, b.latOff, tmpP0);
          evalBoatPath(Math.min(0.999, b.s + 0.01), b.latOff, tmpP1);

          const bob = 0.06 + Math.sin(clock * 1.45 + b.idx * 1.6) * 0.045;
          b.root.position.set(tmpP0.x, bob, tmpP0.z);

          const yaw = Math.atan2(tmpP1.x - tmpP0.x, tmpP1.z - tmpP0.z);
          const pitch = Math.cos(clock * 1.45 + b.idx * 1.6) * 0.032;
          const roll = Math.sin(clock * 1.12 + b.idx * 2.3) * 0.048;
          b.root.rotation.order = 'YXZ';
          b.root.rotation.set(pitch, yaw, roll);
          if (b.sternFlag) {
            b.sternFlag.rotation.y = Math.PI * 0.5 + Math.sin(clock * 3.4 + b.idx) * 0.14;
          }

          // Fade only in far East mist (s < 0.05) and 25m+ deep INSIDE stone Boathouse walls (s > 0.94 => x < 177)
          const edgeFade = Math.min(b.s / 0.05, (1.0 - b.s) / 0.06, 1.0);
          const sc = b.baseScale * (0.001 + 0.999 * edgeFade * edgeFade * (3.0 - 2.0 * edgeFade));
          b.root.scale.setScalar(sc);

          b.lanternPivot.rotation.z = -roll * 1.4 + Math.sin(clock * 2.2 + b.idx) * 0.06;
          b.lanternPivot.rotation.x = -pitch * 1.2 + Math.cos(clock * 1.9 + b.idx) * 0.04;

          b.hullMat.uniforms.uLanternInt.value = b.intensity;
          b.seatMat.uniforms.uLanternInt.value = b.intensity;
          b.lanternUniforms.uInt.value = b.intensity;
          b.wakeUniforms.uInt.value = b.intensity;
        }

        // Update 2 moored First-Year boats inside Underground Harbour (only visible near Underground Harbour!)
        const showHarbourBoats = distHarbour < 110;
        for (const hb of harbourMooredBoats) {
          hb.root.visible = showHarbourBoats;
          if (!showHarbourBoats) continue;
          if (hb.cargoDetail) hb.cargoDetail.visible = !reflecting;
          const target = lumosLit ? 2.10 : 0.36;
          if (!reflecting) hb.intensity += (target - hb.intensity) * Math.min(1.0, dt * 3.2);
          const bob = 0.05 + Math.sin(clock * 1.25 + hb.ms.idx * 2.1) * 0.032;
          const roll = Math.sin(clock * 0.95 + hb.ms.idx * 1.7) * 0.036;
          hb.root.position.y = bob;
          hb.root.rotation.set(Math.cos(clock * 1.1 + hb.ms.idx) * 0.02, hb.ms.yaw + Math.sin(clock * 0.5 + hb.ms.idx) * 0.03, roll);
          if (hb.sternFlag) hb.sternFlag.rotation.y = Math.PI * 0.5 + Math.sin(clock * 2.1 + hb.ms.idx) * 0.08;
          hb.lanternPivot.rotation.z = -roll * 1.3 + Math.sin(clock * 1.8 + hb.ms.idx) * 0.04;
          hb.hullMat.uniforms.uLanternInt.value = hb.intensity;
          hb.seatMat.uniforms.uLanternInt.value = hb.intensity;
          hb.lanternUniforms.uInt.value = hb.intensity;
        }

        return !reflecting && this.isNear(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 12. 草药温室 · 魔法自动浇花壶与红陶盆曼德拉草 (CC0 绿漆镶黄铜浇花壶 + 手办级微凹凸曼德拉草 + V 键连根拔起尖叫声波)
  //     Greenhouse center lamp axis: (27.09, 114.97, 51.05 floor), heading 150 deg (NW toward Palm House)
  // ---------------------------------------------------------------------------
  function createGreenhouseEasterEgg(THREE, scene, uniforms) {
    // Outer Z-UP frame aligned along Greenhouse corridor centerline (+Z_local = down aisle toward Palm House, +Y_local = world +Z up)
    const outer = new THREE.Object3D();
    outer.name = 'EasterEgg_Greenhouse';
    const GX = 27.09;
    const GY = 114.97;
    const GZ_FLOOR = 51.45;
    outer.position.set(GX, GY, GZ_FLOOR);
    outer.rotation.z = Math.atan2(3.23, -5.59) + Math.PI * 0.5;
    scene.add(outer);

    const group = new THREE.Object3D();
    group.rotation.x = Math.PI * 0.5;
    outer.add(group);

    const rand = mulberry32(19920901);
    const MOON_DIR = new THREE.Vector3(-0.35, 0.45, 0.82).normalize();

    // Geometry helpers (100% compatible with game.js exported THREE subset)
    function buildTorusGeo(R, r, tubSegs, radSegs) {
      const pos = [], idx = [];
      for (let j = 0; j <= tubSegs; j++) {
        const v = (j / tubSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        for (let i = 0; i <= radSegs; i++) {
          const u = (i / radSegs) * Math.PI * 2;
          pos.push((R + r * cv) * Math.cos(u), (R + r * cv) * Math.sin(u), r * sv);
        }
      }
      for (let j = 0; j < tubSegs; j++) {
        for (let i = 0; i < radSegs; i++) {
          const a = j * (radSegs + 1) + i;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function evalCR(pts, t, out) {
      const n = pts.length - 1;
      const f = Math.max(0, Math.min(n - 1e-6, t * n));
      const i = Math.floor(f);
      const u = f - i;
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[Math.min(n, i + 1)];
      const p3 = pts[Math.min(n, i + 2)];
      const u2 = u * u, u3 = u2 * u;
      out.set(
        0.5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
        0.5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3),
        0.5 * ((2 * p1.z) + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3)
      );
      return out;
    }

    function buildCurvedRootTube(points, rStart, rEnd, segs, radSegs) {
      const pos = [], idx = [];
      const c = new THREE.Vector3(), cN = new THREE.Vector3(), T = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0), alt = new THREE.Vector3(1, 0, 0);
      const B = new THREE.Vector3(), N = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        evalCR(points, t, c);
        if (i === segs) { evalCR(points, Math.max(0, t - 0.02), cN); T.subVectors(c, cN); }
        else { evalCR(points, Math.min(1, t + 0.02), cN); T.subVectors(cN, c); }
        if (T.lengthSq() < 1e-10) T.set(0, 1, 0); else T.normalize();
        const ref = Math.abs(T.dot(up)) > 0.92 ? alt : up;
        B.crossVectors(T, ref);
        if (B.lengthSq() < 1e-10) B.set(1, 0, 0); else B.normalize();
        N.crossVectors(B, T).normalize();
        const r = rStart + (rEnd - rStart) * t;
        for (let j = 0; j <= radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
          pos.push(c.x + ca * B.x + sa * N.x, c.y + ca * B.y + sa * N.y, c.z + ca * B.z + sa * N.z);
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radSegs; j++) {
          const a = i * (radSegs + 1) + j;
          const b = a + radSegs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function makeSimpleMat(hex, em) {
      return new THREE.ShaderMaterial({
        uniforms: { uCol: { value: new THREE.Color(hex) }, uMoonDir: { value: MOON_DIR }, uEm: { value: em || 0.14 } },
        vertexShader: `varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uCol; uniform vec3 uMoonDir; uniform float uEm; varying vec3 vN; void main(){ float ndl = max(0.0, dot(normalize(vN), uMoonDir)); vec3 col = uCol * (0.45 + 0.45 * ndl + uEm); gl_FragColor = vec4(1.0 - exp(-col * 1.1), 1.0); }`,
      });
    }

    // Weathered terracotta clay pot shader (DoubleSide so solid lathe pot renders from all angles)
    const terraMat = new THREE.ShaderMaterial({
      uniforms: { uMoonDir: { value: MOON_DIR } },
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 vN; varying vec3 vL; void main(){ vL=position; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 uMoonDir;
        varying vec3 vN; varying vec3 vL;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
        void main() {
          vec2 p = vec2(atan(vL.z, vL.x) * 4.0, vL.y * 14.0);
          float n = noise(p * 3.0) * 0.6 + noise(p * 9.0) * 0.4;
          float latheLine = sin(vL.y * 110.0) * 0.025;
          float damp = smoothstep(0.18, 0.02, vL.y) * 0.30;
          float mineral = smoothstep(0.22, 0.36, vL.y) * smoothstep(0.55, 0.85, n) * 0.20;
          vec3 clay = mix(vec3(0.58, 0.29, 0.16), vec3(0.38, 0.18, 0.10), n * 0.48 + damp) + vec3(0.26, 0.22, 0.18) * mineral + latheLine;
          float ndl = max(0.0, dot(normalize(vN), uMoonDir));
          vec3 col = clay * (0.50 + 0.50 * ndl) + vec3(0.15, 0.09, 0.04) * clay;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
        }
      `,
    });

    // Micro-bump gnarled Mandrake root-skin shader
    const rootMat = new THREE.ShaderMaterial({
      uniforms: { uMoonDir: { value: MOON_DIR } },
      vertexShader: `varying vec3 vN; varying vec3 vL; varying vec3 vW; void main(){ vL=position; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform vec3 uMoonDir;
        varying vec3 vN; varying vec3 vL; varying vec3 vW;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                     mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float rootRelief(vec3 lp) {
          vec2 p = vec2(atan(lp.z, lp.x) * 3.8, lp.y * 22.0);
          float n1 = noise(p * 2.4);
          float n2 = noise(p * 8.5 + 3.7);
          float horizCrease = sin(lp.y * 105.0 + n1 * 5.2) * 0.5 + 0.5;
          float vertFiber = sin(atan(lp.z, lp.x) * 28.0 + n1 * 3.5) * 0.5 + 0.5;
          return horizCrease * 0.45 + vertFiber * 0.30 + n2 * 0.25;
        }
        void main() {
          float h = rootRelief(vL);
          vec3 dpdx = dFdx(vW);
          vec3 dpdy = dFdy(vW);
          float dhdx = dFdx(h);
          float dhdy = dFdy(h);
          vec3 N = normalize(vN);
          vec3 bump = normalize(N - (dpdx * dhdx + dpdy * dhdy) * 16.0);
          N = normalize(mix(N, bump, 0.52));

          vec2 p = vec2(atan(vL.z, vL.x) * 3.5, vL.y * 18.0);
          float n1 = noise(p * 2.2);
          float n2 = noise(p * 9.0 + 4.1);
          float ao = 0.72 + 0.28 * h;
          float soilMask = smoothstep(0.10, -0.15, vL.y) * 0.46 + smoothstep(0.70, 0.88, n2) * 0.34;
          vec3 skinCol = mix(vec3(0.60, 0.47, 0.32), vec3(0.42, 0.32, 0.21), n1 * 0.65 + (1.0 - h) * 0.35);
          float faceWarm = smoothstep(0.16, 0.24, vL.y) * smoothstep(0.04, 0.09, vL.z);
          skinCol = mix(skinCol, vec3(0.64, 0.48, 0.35), faceWarm * 0.35);
          vec3 rootCol = mix(skinCol, vec3(0.16, 0.12, 0.08), clamp(soilMask, 0.0, 0.78)) * ao;

          vec3 V = normalize(cameraPosition - vW);
          float wrap = max(0.0, (dot(N, uMoonDir) + 0.38) / 1.38);
          float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.6);
          vec3 col = rootCol * (0.46 + 0.58 * wrap)
                   + vec3(0.24, 0.16, 0.09) * max(0.0, N.z) * 0.52
                   + vec3(0.50, 0.42, 0.32) * rim * 0.22;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
        }
      `,
    });

    const mandrakeLeafMat = new THREE.ShaderMaterial({
      uniforms: { uMoonDir: { value: MOON_DIR } },
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform vec3 uMoonDir;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          float dx = abs(vUv.x - 0.5) * 2.0;
          float midrib = exp(-pow(dx * 11.0, 2.0));
          float sideVeins = pow(0.5 + 0.5 * sin(dx * 18.0 - vUv.y * 22.0), 3.0) * smoothstep(0.05, 0.25, dx) * (1.0 - vUv.y * 0.4);
          vec3 base = mix(vec3(0.11, 0.24, 0.11), vec3(0.24, 0.42, 0.17), pow(vUv.y, 0.85));
          base += vec3(0.11, 0.17, 0.05) * (midrib * 0.75 + sideVeins * 0.28);
          base *= mix(1.0, 0.82, smoothstep(0.75, 1.0, dx));
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float ndl = abs(dot(N, uMoonDir));
          float sss = pow(1.0 - max(0.0, abs(dot(N, V))), 2.0) * 0.22;
          vec3 col = base * (0.48 + 0.52 * ndl) + vec3(0.22, 0.36, 0.12) * sss;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
        }
      `,
    });

    const soilMat = makeSimpleMat(0x211a12, 0.08);
    soilMat.side = THREE.DoubleSide;
    const mouthCavityMat = makeSimpleMat(0x280d0a, 0.04);
    const tongueMat = makeSimpleMat(0x6b2824, 0.14);
    const eyeBeadMat = makeSimpleMat(0x16100a, 0.04);
    const toothMat = makeSimpleMat(0xdcccb0, 0.26);

    // Custom lathe terracotta pot (outer wall + rolled rim collar + inner wall + solid base)
    function buildTerracottaPotGeo() {
      const profile = [
        [0.005, 0.000],
        [0.175, 0.000],
        [0.195, 0.080],
        [0.222, 0.195],
        [0.248, 0.305],
        [0.274, 0.312],
        [0.278, 0.368],
        [0.262, 0.382],
        [0.234, 0.376],
        [0.224, 0.305],
      ];
      const segs = 22;
      const pos = [], idx = [];
      for (let j = 0; j < profile.length; j++) {
        const [r, y] = profile[j];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
        }
      }
      for (let j = 0; j < profile.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    // Custom mounded dark potting soil disc sitting cleanly inside the terracotta pot
    function buildSoilDiscGeo() {
      const rings = [[0.005, 0.355], [0.11, 0.348], [0.19, 0.335], [0.232, 0.318]];
      const segs = 20;
      const pos = [], idx = [];
      for (let j = 0; j < rings.length; j++) {
        const [r, y] = rings[j];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const bump = j === 0 ? 0 : Math.sin(a * 5.0 + j * 2.1) * 0.006;
          pos.push(Math.cos(a) * r, y + bump, Math.sin(a) * r);
        }
      }
      for (let j = 0; j < rings.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function buildBroadLeafGeo() {
      const segU = 8, segV = 14;
      const pos = [], uv = [], idx = [];
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const bladeEnv = Math.sin(Math.pow(v, 0.62) * Math.PI);
        const w = (0.018 + bladeEnv * 0.118) * (1.0 + 0.10 * Math.sin(v * 26.0));
        const y = v * 0.39 - Math.pow(Math.max(0, v - 0.45), 2.2) * 0.14;
        const arch = Math.pow(v, 1.48) * 0.20;
        for (let i = 0; i <= segU; i++) {
          const u = (i / segU) * 2.0 - 1.0;
          const edgeWave = Math.sin(v * 24.0 + u * 2.5) * 0.012 * Math.abs(u) * bladeEnv;
          pos.push(u * w, y + edgeWave, arch + Math.abs(u) * 0.022 * bladeEnv);
          uv.push(i / segU, v);
        }
      }
      for (let j = 0; j < segV; j++) {
        for (let i = 0; i < segU; i++) {
          const a = j * (segU + 1) + i;
          const b = a + segU + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    function buildGnarledRootBodyGeo() {
      const pts = [
        [0.012, -0.155], [0.058, -0.125], [0.094, -0.070], [0.112, -0.010],
        [0.104, 0.055], [0.088, 0.105], [0.064, 0.142], [0.086, 0.185],
        [0.094, 0.232], [0.082, 0.278], [0.048, 0.308], [0.015, 0.318],
      ];
      const segs = 24;
      const pos = [], idx = [];
      for (let j = 0; j < pts.length; j++) {
        const [r, y] = pts[j];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          let x = Math.cos(a) * r, z = Math.sin(a) * r;
          const lump = 1.0 + 0.075 * Math.sin(a * 4.0 + y * 22.0) + 0.045 * Math.cos(a * 7.0 - y * 15.0);
          x *= lump; z *= lump;
          if (z > 0 && y > -0.09 && y < 0.08) z *= 1.22;
          if (z > 0.03) {
            const dL = Math.hypot(x + 0.032, y - 0.236);
            const dR = Math.hypot(x - 0.032, y - 0.236);
            z -= (Math.exp(-dL * dL * 1800.0) + Math.exp(-dR * dR * 1800.0)) * 0.018;
          }
          pos.push(x, y, z);
        }
      }
      for (let j = 0; j < pts.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const mandrakeLeafGeo = buildBroadLeafGeo();
    const gnarledRootGeo = buildGnarledRootBodyGeo();
    const terracottaPotGeo = buildTerracottaPotGeo();
    const soilDiscGeo = buildSoilDiscGeo();
    const lipRimGeo = buildTorusGeo(0.024, 0.0075, 6, 14);
    const mandrakeArmGeo = buildCurvedRootTube([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.055, -0.015, 0.025),
      new THREE.Vector3(0.115, 0.025, 0.055), new THREE.Vector3(0.145, 0.068, 0.065),
    ], 0.025, 0.011, 8, 6);
    const mandrakeFingerGeo = buildCurvedRootTube([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.024, 0.014, 0.010), new THREE.Vector3(0.044, 0.010, 0.022),
    ], 0.008, 0.0025, 5, 5);
    const mandrakeLegGeo = buildCurvedRootTube([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.018, -0.065, 0.020),
      new THREE.Vector3(0.032, -0.135, 0.005), new THREE.Vector3(0.022, -0.195, -0.015),
    ], 0.028, 0.007, 8, 6);
    const bellyVeinGeo = buildCurvedRootTube([
      new THREE.Vector3(-0.07, 0.08, 0.055), new THREE.Vector3(-0.02, 0.02, 0.118),
      new THREE.Vector3(0.05, -0.05, 0.098), new THREE.Vector3(0.07, -0.12, 0.045),
    ], 0.007, 0.0025, 8, 5);

    function buildRootArmWithFingers(side) {
      const g = new THREE.Object3D();
      const arm = new THREE.Mesh(mandrakeArmGeo, rootMat);
      if (side < 0) arm.scale.x = -1;
      g.add(arm);
      for (const fAng of [-0.45, 0.0, 0.45]) {
        const fg = new THREE.Mesh(mandrakeFingerGeo, rootMat);
        fg.position.set(side * 0.142, 0.065, 0.064);
        if (side < 0) fg.scale.x = -1;
        fg.rotation.z = side * fAng;
        fg.rotation.y = fAng * 0.6;
        g.add(fg);
      }
      return g;
    }

    // 12a. 2 Collector-Grade Potted Mandrakes seated solidly ON TOP of the raised wooden planter shelves (open gaps between native pots!)
    const mandrakes = [];
    function createPottedMandrake(side, xPos, yBed, zPos) {
      const root = new THREE.Object3D();
      root.position.set(xPos, yBed, zPos);
      // Angle gently toward the visitor arriving down the central stone aisle
      root.rotation.y = side > 0 ? -Math.PI * 0.62 : Math.PI * 0.62;
      root.scale.setScalar(1.06);

      const potMesh = new THREE.Mesh(terracottaPotGeo, terraMat);
      root.add(potMesh);
      const potSoil = new THREE.Mesh(soilDiscGeo, soilMat);
      root.add(potSoil);

      const creature = new THREE.Object3D();
      creature.position.y = 0.16;
      root.add(creature);
      creature.add(new THREE.Mesh(gnarledRootGeo, rootMat));
      creature.add(new THREE.Mesh(bellyVeinGeo, rootMat));

      for (const sx of [-1, 1]) {
        const brow = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), rootMat);
        brow.scale.set(1.45, 0.52, 0.72);
        brow.position.set(sx * 0.032, 0.254, 0.074);
        brow.rotation.z = -sx * 0.34;
        creature.add(brow);
        const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), rootMat);
        cheek.scale.set(1.1, 0.85, 0.75);
        cheek.position.set(sx * 0.042, 0.205, 0.070);
        creature.add(cheek);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 8, 6), eyeBeadMat);
        eye.position.set(sx * 0.031, 0.236, 0.078);
        creature.add(eye);
      }
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), rootMat);
      nose.scale.set(1.05, 0.85, 1.15);
      nose.position.set(0, 0.216, 0.088);
      creature.add(nose);

      const mouthGroup = new THREE.Object3D();
      mouthGroup.position.set(0, 0.180, 0.082);
      const lipRim = new THREE.Mesh(lipRimGeo, rootMat);
      lipRim.scale.set(0.95, 1.25, 0.8);
      mouthGroup.add(lipRim);
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mouthCavityMat);
      mouth.scale.set(0.90, 1.22, 0.55);
      mouth.position.z = -0.005;
      mouthGroup.add(mouth);
      const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), tongueMat);
      tongue.scale.set(1.0, 0.55, 0.75);
      tongue.position.set(0, -0.012, 0.001);
      mouthGroup.add(tongue);
      for (const tx of [-0.008, 0.008]) {
        const tooth = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), toothMat);
        tooth.scale.set(1.0, 1.4, 0.7);
        tooth.position.set(tx, 0.015, 0.002);
        mouthGroup.add(tooth);
      }
      creature.add(mouthGroup);

      const armL = buildRootArmWithFingers(-1);
      armL.position.set(-0.076, 0.115, 0.01);
      creature.add(armL);
      const armR = buildRootArmWithFingers(1);
      armR.position.set(0.076, 0.115, 0.01);
      creature.add(armR);

      // Lower legs & trailing rootlets tuck neatly inside the pot when lift=0, and uncurl when pulled out!
      const lowerRoots = new THREE.Object3D();
      lowerRoots.position.y = -0.08;
      creature.add(lowerRoots);
      for (const lx of [-1, 1]) {
        const leg = new THREE.Mesh(mandrakeLegGeo, rootMat);
        leg.position.set(lx * 0.036, -0.02, 0.0);
        if (lx < 0) leg.scale.x = -1;
        lowerRoots.add(leg);
      }
      for (let r = 0; r < 6; r++) {
        const ra = (r / 6) * Math.PI * 2 + 0.25;
        const rCurve = buildCurvedRootTube([
          new THREE.Vector3(Math.cos(ra) * 0.045, -0.05, Math.sin(ra) * 0.045),
          new THREE.Vector3(Math.cos(ra + 0.3) * 0.068, -0.13, Math.sin(ra + 0.3) * 0.068),
          new THREE.Vector3(Math.cos(ra - 0.2) * 0.042, -0.20, Math.sin(ra - 0.2) * 0.042),
        ], 0.0075, 0.0018, 5, 4);
        lowerRoots.add(new THREE.Mesh(rCurve, rootMat));
      }

      const leafCrown = new THREE.Object3D();
      leafCrown.position.y = 0.295;
      for (let k = 0; k < 7; k++) {
        const lf = new THREE.Mesh(mandrakeLeafGeo, mandrakeLeafMat);
        lf.rotation.order = 'YXZ';
        lf.rotation.set(0.54 + (k % 2) * 0.16, (k / 7) * Math.PI * 2, 0);
        lf.scale.setScalar(1.02 + (k % 3) * 0.12);
        leafCrown.add(lf);
      }
      for (let k = 0; k < 6; k++) {
        const lf = new THREE.Mesh(mandrakeLeafGeo, mandrakeLeafMat);
        lf.rotation.order = 'YXZ';
        lf.rotation.set(0.28 + (k % 2) * 0.10, (k / 6) * Math.PI * 2 + 0.3, 0);
        lf.scale.setScalar(0.80 + (k % 2) * 0.10);
        leafCrown.add(lf);
      }
      for (let k = 0; k < 4; k++) {
        const lf = new THREE.Mesh(mandrakeLeafGeo, mandrakeLeafMat);
        lf.rotation.order = 'YXZ';
        lf.rotation.set(0.10, (k / 4) * Math.PI * 2 + 0.5, 0);
        lf.scale.setScalar(0.58);
        leafCrown.add(lf);
      }
      creature.add(leafCrown);

      const cryUniforms = { uClock: uniforms.clock, uCry: { value: 0 } };
      const cryMat = new THREE.ShaderMaterial({
        uniforms: cryUniforms,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uClock; uniform float uCry;
          varying vec2 vUv;
          void main() {
            if (uCry < 0.02) discard;
            float r = length(vUv - 0.5) * 2.0;
            if (r > 1.0) discard;
            float wave = pow(0.5 + 0.5 * sin(r * 18.0 - uClock * 11.0), 4.0);
            float fade = smoothstep(0.08, 0.24, r) * smoothstep(1.0, 0.35, r);
            float a = wave * fade * uCry * 0.42;
            if (a < 0.01) discard;
            gl_FragColor = vec4(1.0 - exp(-vec3(0.82, 0.90, 1.0) * 1.1), a);
          }
        `,
      });
      const cryRing = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), cryMat);
      cryRing.position.set(0, 0.20, 0.18);
      creature.add(cryRing);

      const CLOD_N = 24;
      const clodPos = new Float32Array(CLOD_N * 3);
      const clodSeed = new Float32Array(CLOD_N * 3);
      for (let i = 0; i < CLOD_N; i++) {
        clodSeed[i * 3] = rand() * Math.PI * 2;
        clodSeed[i * 3 + 1] = 0.05 + rand() * 0.12;
        clodSeed[i * 3 + 2] = rand();
        clodPos[i * 3 + 1] = -99;
      }
      const clodGeo = new THREE.BufferGeometry();
      const clodAttr = new THREE.BufferAttribute(clodPos, 3);
      clodGeo.setAttribute('position', clodAttr);
      const clodUniforms = { uCry: { value: 0 }, pixels: uniforms.pixels };
      const clodMat = new THREE.ShaderMaterial({
        uniforms: clodUniforms,
        transparent: true, depthWrite: false,
        vertexShader: `varying float vShow; uniform float uCry; uniform float pixels; void main(){ vShow = uCry; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(projectionMatrix[1][1] * pixels * 0.014 / max(0.5, -mv.z), 1.8, 5.2); }`,
        fragmentShader: `varying float vShow; void main(){ if (length(gl_PointCoord - 0.5) > 0.45 || vShow < 0.05) discard; gl_FragColor = vec4(0.16, 0.11, 0.07, 0.88 * vShow); }`,
      });
      const clodPts = new THREE.Points(clodGeo, clodMat);
      clodPts.frustumCulled = false;
      root.add(clodPts);

      group.add(root);
      mandrakes.push({ root, creature, lowerRoots, mouthGroup, armL, armR, leafCrown, cryUniforms, clodPos, clodSeed, clodAttr, clodUniforms, CLOD_N, side, zPos, lift: 0 });
    }

    // Seated firmly ON TOP of the raised wooden planter shelves (left & right clear gaps between native pots!)
    createPottedMandrake(1, 1.44, 0.42, -6.3);
    createPottedMandrake(-1, -1.44, 0.42, -5.4);

    // 12b. 2 CC0 Vintage Green-and-Brass Floating Watering Cans (assets/watering_can.gz + watering_can_tex.jpg)
    const canUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uMoonDir: { value: MOON_DIR },
    };
    const canMat = new THREE.ShaderMaterial({
      uniforms: canUniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uHasMap; uniform vec3 uMoonDir;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          vec3 texCol = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.28, 0.46, 0.34);
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float ndl = max(0.0, dot(N, uMoonDir));
          float spec = pow(max(0.0, dot(N, normalize(V + uMoonDir))), 24.0);
          float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.4);
          vec3 lit = texCol * (0.48 + 0.50 * ndl)
                   + vec3(0.95, 0.80, 0.52) * (spec * 0.35 + max(0.0, N.z) * 0.14)
                   + vec3(0.45, 0.62, 0.85) * rim * 0.18;
          gl_FragColor = vec4(1.0 - exp(-lit * 1.12), 1.0);
        }
      `,
    });

    let ghAssetsStarted = false;
    function ensureGreenhouseAssets() {
      if (ghAssetsStarted) return;
      ghAssetsStarted = true;
      const canImg = new Image();
      canImg.crossOrigin = 'anonymous';
      canImg.onload = () => {
        const c = document.createElement('canvas');
        c.width = canImg.width; c.height = canImg.height;
        c.getContext('2d').drawImage(canImg, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        canUniforms.uMap.value = tex;
        canUniforms.uHasMap.value = 1.0;
      };
      canImg.src = 'assets/watering_can_tex.jpg';

      (async () => {
        try {
          const resp = await fetch('assets/watering_can.gz');
          if (!resp.ok || typeof DecompressionStream !== 'function') return;
          const buf = await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
          const dv = new DataView(buf);
          const vc = dv.getUint32(4, true);
          const ic = dv.getUint32(8, true);
          let off = 12;
          const posI16 = new Int16Array(buf.slice(off, off + vc * 3 * 2)); off += vc * 3 * 2;
          const norI8 = new Int8Array(buf.slice(off, off + vc * 3)); off += vc * 3;
          const uvU16 = new Uint16Array(buf.slice(off, off + vc * 2 * 2)); off += vc * 2 * 2;
          const idxU16 = new Uint16Array(buf.slice(off, off + ic * 2));
          const posF32 = new Float32Array(vc * 3);
          const norF32 = new Float32Array(vc * 3);
          const uvF32 = new Float32Array(vc * 2);
          for (let i = 0; i < vc * 3; i++) { posF32[i] = posI16[i] / 30000.0; norF32[i] = norI8[i] / 127.0; }
          for (let i = 0; i < vc * 2; i++) uvF32[i] = uvU16[i] / 65535.0;
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(posF32, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(norF32, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uvF32, 2));
          geo.setIndex(new THREE.BufferAttribute(idxU16, 1));
          for (const c of cans) {
            const m = new THREE.Mesh(geo, canMat);
            m.position.set(-0.04, -0.16, 0);
            c.holder.add(m);
          }
        } catch (err) {
          console.warn('Watering can mesh load failed:', err);
        }
      })();
    }

    function createWaterSpraySystem() {
      const N = 130;
      const pos = new Float32Array(N * 3);
      const vel = new Float32Array(N * 3);
      const age = new Float32Array(N);
      const maxAge = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        age[i] = rand();
        maxAge[i] = 0.48 + rand() * 0.28;
        pos[i * 3 + 1] = -99;
      }
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(pos, 3);
      const ageAttr = new THREE.BufferAttribute(age, 1);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('aAge', ageAttr);

      const mat = new THREE.ShaderMaterial({
        uniforms: { uBoost: { value: 0 }, pixels: uniforms.pixels },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aAge; uniform float uBoost; uniform float pixels; varying float vA;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float d = max(0.5, -mv.z);
            float env = smoothstep(0.0, 0.05, aAge) * smoothstep(1.0, 0.75, aAge);
            vA = env * (0.60 + 0.24 * uBoost);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.014 + 0.005 * uBoost) / d, 1.5, 5.5);
          }
        `,
        fragmentShader: `
          varying float vA;
          void main() {
            float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 18.0);
            if (m < 0.02 || vA < 0.01) discard;
            gl_FragColor = vec4(1.0 - exp(-vec3(0.76, 0.88, 1.0) * 1.12), m * vA);
          }
        `,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      group.add(pts);
      return { pts, pos, vel, age, maxAge, posAttr, ageAttr, mat, N };
    }

    const CAN_SPECS = [
      { side: 1, xBase: 1.00, zStops: [-8.2, -6.3, -4.0], phase: 0.0, scale: 1.38 },
      { side: -1, xBase: -1.00, zStops: [-7.4, -5.4, -3.0], phase: 0.5, scale: 1.35 },
    ];
    const cans = CAN_SPECS.map((sp) => {
      const root = new THREE.Object3D();
      const holder = new THREE.Object3D();
      holder.scale.setScalar(sp.scale);
      root.add(holder);
      const spoutTip = new THREE.Object3D();
      spoutTip.position.set(0.34 * sp.scale, 0.135 * sp.scale, 0);
      root.add(spoutTip);
      group.add(root);
      return { root, holder, spoutTip, sp, spray: createWaterSpraySystem(), tilt: 0 };
    });

    // 12c. Subtle warm golden pollen motes drifting beneath Greenhouse pendant lamps
    const POLLEN_N = 110;
    const pPos = new Float32Array(POLLEN_N * 3);
    const pSeed = new Float32Array(POLLEN_N * 3);
    for (let i = 0; i < POLLEN_N; i++) {
      pPos[i * 3] = (rand() - 0.5) * 4.6;
      pPos[i * 3 + 1] = 0.9 + rand() * 2.8;
      pPos[i * 3 + 2] = -10.5 + rand() * 18.0;
      pSeed[i * 3] = rand() * Math.PI * 2;
      pSeed[i * 3 + 1] = 0.4 + rand() * 0.8;
      pSeed[i * 3 + 2] = 0.6 + rand() * 0.8;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 3));
    const pollenUniforms = { uClock: uniforms.clock, pixels: uniforms.pixels, uBoost: { value: 0 } };
    const pollenMat = new THREE.ShaderMaterial({
      uniforms: pollenUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed; uniform float uClock; uniform float pixels; uniform float uBoost; varying float vA;
        void main() {
          vec3 p = position;
          p.x += sin(uClock * 0.35 * aSeed.y + aSeed.x) * 0.28;
          p.y += sin(uClock * 0.52 * aSeed.y + aSeed.x * 1.7) * 0.18 + uBoost * 0.25;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = max(1.0, -mv.z);
          vA = (0.18 + 0.34 * uBoost) * (0.45 + 0.55 * sin(uClock * 1.8 * aSeed.y + aSeed.x)) * smoothstep(22.0, 2.0, d);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.018 + 0.010 * uBoost) * aSeed.z / d, 1.4, 5.2);
        }
      `,
      fragmentShader: `
        varying float vA;
        void main() {
          float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 20.0);
          if (m < 0.02 || vA < 0.01) discard;
          gl_FragColor = vec4(vec3(0.98, 0.84, 0.48), m * vA);
        }
      `,
    });
    const pollenPts = new THREE.Points(pGeo, pollenMat);
    pollenPts.frustumCulled = false;
    group.add(pollenPts);

    let lastClock = -1;
    let leviosaEnd = -1;
    let leviosaBoost = 0;
    const tmpTip = new THREE.Vector3();

    return {
      group: outer,
      isNear(camPos) {
        return Math.hypot(camPos.x - GX, camPos.y - GY) < 22 && Math.abs(camPos.z - 52.8) < 10;
      },
      triggerLeviosa(clock) {
        leviosaEnd = clock + 7.0;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          outer.visible = false;
          return false;
        }
        const d2 = Math.hypot(camPos.x - GX, camPos.y - GY);
        if (d2 > 45 || Math.abs(camPos.z - 52.8) > 18) {
          outer.visible = false;
          return false;
        }
        outer.visible = true;
        ensureGreenhouseAssets();

        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        const levTarget = clock < leviosaEnd ? 1.0 : 0.0;
        leviosaBoost += (levTarget - leviosaBoost) * Math.min(1.0, dt * (levTarget > leviosaBoost ? 3.5 : 1.6));
        pollenUniforms.uBoost.value = leviosaBoost;

        for (let idx = 0; idx < cans.length; idx++) {
          const c = cans[idx];
          const sp = c.sp;
          const cycleDur = 6.4;
          const t = ((clock / cycleDur) + sp.phase) % 1.0;
          const stopIdx = Math.floor((clock / cycleDur) + sp.phase) % 3;
          const nextStopIdx = (stopIdx + 1) % 3;
          let zPos, pouring;
          if (t < 0.62) {
            zPos = sp.zStops[stopIdx];
            pouring = Math.sin((t / 0.62) * Math.PI);
          } else {
            const u = (t - 0.62) / 0.38;
            const s = u * u * (3 - 2 * u);
            zPos = sp.zStops[stopIdx] + (sp.zStops[nextStopIdx] - sp.zStops[stopIdx]) * s;
            pouring = 0.0;
          }

          const pourAmt = Math.max(pouring, leviosaBoost * 0.95);
          c.tilt += (pourAmt - c.tilt) * Math.min(1.0, dt * 4.5);

          const yHover = 1.72 + Math.sin(clock * 1.9 + idx * 2.0) * 0.06 + leviosaBoost * 0.36;
          const xHover = sp.xBase + Math.sin(clock * 1.2 + idx) * 0.05 - sp.side * leviosaBoost * 0.18;
          c.root.position.set(xHover, yHover, zPos);

          const baseYaw = sp.side > 0 ? 0 : Math.PI;
          c.root.rotation.order = 'YXZ';
          c.root.rotation.set(
            Math.sin(clock * 1.4 + idx) * 0.04,
            baseYaw + Math.sin(clock * 1.1 + idx) * 0.14 + leviosaBoost * Math.sin(clock * 2.6 + idx) * 0.45,
            -c.tilt * 0.78
          );

          // Compute spoutTip position directly in `group` local space for water spray!
          c.root.updateMatrix();
          c.spoutTip.updateMatrix();
          tmpTip.set(0, 0, 0).applyMatrix4(c.spoutTip.matrix).applyMatrix4(c.root.matrix);

          const sr = c.spray;
          sr.mat.uniforms.uBoost.value = leviosaBoost;
          let anySprayActive = false;
          for (let i = 0; i < sr.N; i++) {
            sr.age[i] += dt / sr.maxAge[i];
            if (sr.age[i] >= 1.0) {
              if (c.tilt > 0.28) {
                sr.age[i] = 0.0;
                sr.maxAge[i] = 0.46 + rand() * 0.26;
                const spreadA = rand() * Math.PI * 2;
                const spreadR = rand() * 0.045;
                sr.pos[i * 3] = tmpTip.x + Math.cos(spreadA) * spreadR * 0.4;
                sr.pos[i * 3 + 1] = tmpTip.y + Math.sin(spreadA) * spreadR * 0.4;
                sr.pos[i * 3 + 2] = tmpTip.z + Math.sin(spreadA) * spreadR;
                sr.vel[i * 3] = sp.side * (0.42 + rand() * 0.36);
                sr.vel[i * 3 + 1] = -0.52 - rand() * 0.34;
                sr.vel[i * 3 + 2] = (rand() - 0.5) * 0.36;
                anySprayActive = true;
              } else if (sr.pos[i * 3 + 1] > -50.0) {
                sr.pos[i * 3 + 1] = -99.0;
                anySprayActive = true;
              }
            } else if (sr.pos[i * 3 + 1] > -50.0) {
              sr.vel[i * 3 + 1] -= 4.2 * dt;
              sr.pos[i * 3] += sr.vel[i * 3] * dt;
              sr.pos[i * 3 + 1] += sr.vel[i * 3 + 1] * dt;
              sr.pos[i * 3 + 2] += sr.vel[i * 3 + 2] * dt;
              if (sr.pos[i * 3 + 1] < 0.85) {
                sr.vel[i * 3 + 1] = 0.14;
                sr.age[i] = Math.max(sr.age[i], 0.85);
              }
              anySprayActive = true;
            }
          }
          if (anySprayActive) {
            sr.posAttr.needsUpdate = true;
            sr.ageAttr.needsUpdate = true;
          }
        }

        for (let mIdx = 0; mIdx < mandrakes.length; mIdx++) {
          const mk = mandrakes[mIdx];
          let beingWatered = false;
          for (const c of cans) {
            if (c.sp.side === mk.side && c.tilt > 0.35 && Math.abs(c.root.position.z - mk.zPos) < 1.6) {
              beingWatered = true;
            }
          }
          const targetLift = leviosaBoost > 0.15 ? leviosaBoost : (beingWatered ? 0.55 : 0.0);
          mk.lift += (targetLift - mk.lift) * Math.min(1.0, dt * 3.8);

          mk.creature.position.y = 0.16 + mk.lift * 0.54 + Math.sin(clock * 16.0 + mIdx) * 0.012 * mk.lift;
          mk.lowerRoots.scale.set(1.0, 0.18 + 0.82 * mk.lift, 1.0);
          mk.creature.rotation.x = -0.10 * mk.lift + Math.sin(clock * 11.0 + mIdx) * 0.06 * mk.lift;
          mk.creature.rotation.z = Math.sin(clock * 14.0 + mIdx) * 0.09 * mk.lift;
          mk.creature.rotation.y = Math.sin(clock * 9.5 + mIdx) * 0.14 * mk.lift;
          mk.armL.rotation.z = Math.sin(clock * 19.0 + mIdx) * 0.55 * mk.lift;
          mk.armR.rotation.z = -Math.sin(clock * 19.0 + mIdx + 0.8) * 0.55 * mk.lift;
          const cryPulse = 0.55 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(clock * 13.0 + mIdx), 1.5);
          mk.mouthGroup.scale.set(0.85 + 0.25 * mk.lift, 0.35 + mk.lift * cryPulse * 0.95, 1.0);
          mk.leafCrown.rotation.z = Math.sin(clock * 2.4 + mIdx * 2.0) * (0.04 + 0.12 * mk.lift);

          const cryAmt = Math.max(0.0, (mk.lift - 0.30) / 0.70);
          mk.cryUniforms.uCry.value = cryAmt;
          mk.clodUniforms.uCry.value = cryAmt;

          if (cryAmt > 0.05) {
            for (let i = 0; i < mk.CLOD_N; i++) {
              const life = (clock * 1.35 + mk.clodSeed[i * 3 + 2]) % 1.0;
              const a = mk.clodSeed[i * 3];
              const r = mk.clodSeed[i * 3 + 1] + life * 0.07;
              mk.clodPos[i * 3] = Math.cos(a) * r;
              mk.clodPos[i * 3 + 1] = 0.52 - life * life * 0.24;
              mk.clodPos[i * 3 + 2] = Math.sin(a) * r;
            }
            mk.clodAttr.needsUpdate = true;
            mk.clodWasActive = true;
          } else if (mk.clodWasActive) {
            for (let i = 0; i < mk.CLOD_N; i++) mk.clodPos[i * 3 + 1] = -99;
            mk.clodAttr.needsUpdate = true;
            mk.clodWasActive = false;
          }
        }

        return this.isNear(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 13. 变形庭院 · 麦格教授的银虎斑猫 (CC0 无缝银虎斑猫 + 端坐/伸懒腰/踱步/巡视 + K 键现形咒巫师尖顶帽虚影与符文阵)
  //     Auto-snaps onto the exact outer white octagonal stone rim around (-77.835, 44.445) via sampleFloorZ(chunks)!
  // ---------------------------------------------------------------------------
  function createTransfigurationEasterEgg(THREE, scene, chunks, uniforms) {
    const CX = -77.835;
    const CY = 44.445;
    // Exact courtyard architectural grid angle derived from the 4 symmetric courtyard lampposts:
    // (-85.70, 43.72) -> (-81.14, 51.62) = (+4.56, +7.90) = +60.00 deg -> courtyard front normal = -120.00 deg (-2*PI/3)!
    const outerYaw = -Math.PI * 2.0 / 3.0;
    const ux = Math.sin(outerYaw);
    const uy = -Math.cos(outerYaw);

    // Exact outer white hexagonal stone coping center (R=3.98m from fountain center (-77.835, 44.445))
    const floorZ = sampleFloorZ(chunks, CX + ux * 5.6, CY + uy * 5.6, 59.0, 54.5);
    const R_RIM = 3.98;
    const sampledRimZ = sampleFloorZ(chunks, CX + ux * R_RIM, CY + uy * R_RIM, floorZ + 1.5, floorZ);
    const CZ_RIM = sampledRimZ > floorZ + 0.30 ? sampledRimZ : (floorZ + 0.62);
    const CAT_SCALE = 0.68;

    const outer = new THREE.Object3D();
    outer.name = 'EasterEgg_TransfigurationCat';
    outer.position.set(CX, CY, CZ_RIM);
    outer.rotation.z = outerYaw;
    scene.add(outer);

    const group = new THREE.Object3D();
    group.rotation.x = Math.PI * 0.5;
    outer.add(group);

    const catRoot = new THREE.Object3D();
    catRoot.position.set(0, 0, R_RIM);
    group.add(catRoot);

    const rand = mulberry32(19910901);
    const MOON_DIR = new THREE.Vector3(-0.38, 0.72, 0.58).normalize();

    const catUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uTime: uniforms.clock,
      uRevelio: { value: 0.0 },
      uSit: { value: 1.0 },
      uStretch: { value: 0.0 },
      uWalk: { value: 0.0 },
      uWalkPhase: { value: 0.0 },
      uHeadYaw: { value: 0.0 },
      uHeadPitch: { value: 0.0 },
      uHeadRoll: { value: 0.0 },
      uMoonDir: { value: MOON_DIR },
    };

    const catMat = new THREE.ShaderMaterial({
      uniforms: catUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uRevelio;
        uniform float uSit;
        uniform float uStretch;
        uniform float uWalk;
        uniform float uWalkPhase;
        uniform float uHeadYaw;
        uniform float uHeadPitch;
        uniform float uHeadRoll;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        varying vec3 vL;

        mat3 rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,s, 0.,1.,0., -s,0.,c); }
        mat3 rotX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0., 0.,c,-s, 0.,s,c); }
        mat3 rotZ(float a){ float c=cos(a),s=sin(a); return mat3(c,-s,0., s,c,0., 0.,0.,1.); }

        void main() {
          vUv = uv;
          vL = position;
          vec3 p = position;
          vec3 n = normal;

          float isLeft  = smoothstep(-0.085, -0.025, vL.x);
          float isRight = 1.0 - isLeft;
          float isFront = smoothstep(-0.02, 0.12, vL.z);
          float isRear  = smoothstep( 0.02, -0.18, vL.z);
          float belowShoulder = smoothstep(0.42, 0.24, vL.y);
          float belowHip      = smoothstep(0.40, 0.22, vL.y);

          // 1. SIT POSE (smooth monotonic haunch-to-paw curve, zero pinch)
          if (uSit > 0.001) {
            float sitSlope = smoothstep(0.18, -0.26, vL.z);
            float aboveSole = smoothstep(0.05, 0.36, vL.y);
            p.y -= 0.145 * sitSlope * aboveSole * uSit;

            float rearLeg = isRear * smoothstep(0.42, 0.14, vL.y);
            p.z += 0.088 * rearLeg * uSit;
            float rearThigh = isRear * smoothstep(0.10, 0.24, vL.y) * smoothstep(0.42, 0.28, vL.y);
            p.x += (isLeft * 2.0 - 1.0) * 0.020 * rearThigh * uSit;

            float chestLift = smoothstep(-0.05, 0.26, vL.z) * smoothstep(0.28, 0.56, vL.y);
            p.y += 0.042 * chestLift * uSit;
            p.z -= 0.045 * chestLift * uSit;

            float tailMask = smoothstep(-0.18, -0.34, vL.z) * smoothstep(0.42, 0.68, vL.y);
            if (tailMask > 0.001) {
              vec3 tailBase = vec3(-0.05, 0.28, -0.34);
              mat3 tR = rotZ(0.36 * tailMask * uSit) * rotX(-0.20 * tailMask * uSit);
              p = tailBase + tR * (p - tailBase);
              n = normalize(tR * n);
            }
          }

          // 2. CAT STRETCH (rigid forward foreleg rotation, zero noodle bend)
          if (uStretch > 0.001) {
            float fLeg = isFront * smoothstep(0.44, 0.28, vL.y);
            float stretchAng = 0.50 * uStretch;
            float shoulderDrop = 0.055 * uStretch;
            if (fLeg > 0.001) {
              vec3 shPiv = vec3(vL.x, 0.40, 0.20);
              mat3 lR = rotX(stretchAng * fLeg);
              p = shPiv + lR * (p - shPiv);
              p.y -= shoulderDrop * fLeg;
              n = normalize(lR * n);
            }
            float chestDip = smoothstep(-0.12, 0.22, vL.z) * smoothstep(0.24, 0.42, vL.y);
            p.y -= (shoulderDrop + 0.035 * uStretch) * chestDip;
            float rArch = smoothstep(0.06, -0.26, vL.z) * smoothstep(0.24, 0.52, vL.y);
            p.y += 0.038 * rArch * uStretch;
            float hStr = smoothstep(0.16, 0.30, vL.z) * smoothstep(0.44, 0.58, vL.y);
            if (hStr > 0.001) {
              vec3 sp = vec3(0.0, 0.51, 0.22);
              mat3 sR = rotX(-0.18 * hStr * uStretch);
              p = sp + sR * (p - sp);
              n = normalize(sR * n);
            }
          }

          // 3. GRACEFUL WALK (4-beat diagonal feline stride)
          if (uWalk > 0.001) {
            float wFL = isFront * isLeft  * belowShoulder;
            float wFR = isFront * isRight * belowShoulder;
            float wRL = isRear  * isLeft  * belowHip;
            float wRR = isRear  * isRight * belowHip;
            float phFL = uWalkPhase;
            float phRR = uWalkPhase + 0.55;
            float phFR = uWalkPhase + 3.14159;
            float phRL = uWalkPhase + 3.14159 + 0.55;

            if (wFL > 0.001) {
              vec3 piv = vec3(0.02, 0.40, 0.20);
              p = piv + rotX(sin(phFL) * 0.28 * wFL * uWalk) * (p - piv);
              p.y += max(0.0, cos(phFL)) * 0.045 * wFL * smoothstep(0.30, 0.04, vL.y) * uWalk;
            }
            if (wFR > 0.001) {
              vec3 piv = vec3(-0.12, 0.40, 0.21);
              p = piv + rotX(sin(phFR) * 0.28 * wFR * uWalk) * (p - piv);
              p.y += max(0.0, cos(phFR)) * 0.045 * wFR * smoothstep(0.30, 0.04, vL.y) * uWalk;
            }
            if (wRL > 0.001) {
              vec3 piv = vec3(0.04, 0.39, -0.32);
              p = piv + rotX(sin(phRL) * 0.28 * wRL * uWalk) * (p - piv);
              p.y += max(0.0, cos(phRL)) * 0.045 * wRL * smoothstep(0.30, 0.04, vL.y) * uWalk;
            }
            if (wRR > 0.001) {
              vec3 piv = vec3(-0.15, 0.39, -0.29);
              p = piv + rotX(sin(phRR) * 0.28 * wRR * uWalk) * (p - piv);
              p.y += max(0.0, cos(phRR)) * 0.045 * wRR * smoothstep(0.30, 0.04, vL.y) * uWalk;
            }
            float bodyW = smoothstep(0.18, 0.36, vL.y);
            p.y += abs(sin(uWalkPhase)) * 0.014 * bodyW * uWalk;
            p.x += sin(uWalkPhase) * 0.012 * bodyW * uWalk;
          }

          // 4. Breathing, tail S-wave, head scan & ear flick
          float breathMask = smoothstep(-0.25, -0.05, vL.z) * smoothstep(0.25, 0.08, vL.z) * smoothstep(0.22, 0.40, vL.y) * smoothstep(0.65, 0.48, vL.y);
          float breath = sin(uTime * 1.9) * 0.014 * breathMask;
          p.x *= (1.0 + breath * 1.4);
          p.y += breath * 0.25;

          float tailW = smoothstep(-0.16, -0.32, vL.z) * smoothstep(0.40, 0.64, vL.y);
          if (tailW > 0.001) {
            float tipBoost = smoothstep(0.55, 0.98, vL.y);
            float wFreq = 1.65 + uWalk * 1.4;
            p.x += sin(uTime * wFreq - vL.y * 2.5) * (0.024 + 0.036 * tipBoost) * tailW;
            p.z += cos(uTime * 1.30 - vL.y * 2.0) * 0.012 * tipBoost * tailW;
          }

          float headW = smoothstep(0.16, 0.28, vL.z) * smoothstep(0.44, 0.56, vL.y);
          if (headW > 0.001) {
            vec3 neckPivot = vec3(0.0, 0.60 + 0.042 * uSit - 0.105 * uStretch, 0.22 - 0.045 * uSit);
            mat3 R = rotY(uHeadYaw * headW) * rotX(uHeadPitch * headW) * rotZ(uHeadRoll * headW);
            p = neckPivot + R * (p - neckPivot);
            n = normalize(R * n);
            float earW = smoothstep(0.76, 0.85, vL.y) * smoothstep(0.22, 0.30, vL.z);
            float flick = pow(max(0.0, sin(uTime * 0.65)), 24.0) * sin(uTime * 22.0) * 0.015 * earW;
            p.x += flick * sign(vL.x);
          }

          p.y = max(0.0, p.y);
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * n);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform float uRevelio;
        uniform vec3 uMoonDir;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        varying vec3 vL;

        void main() {
          vec3 tex = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.45, 0.48, 0.52);

          // Canon fur-integrated square spectacle markings around exact 3D eye sockets
          vec3 rel = vL - vec3(0.0794, 0.7074, 0.4143);
          float ca = cos(0.957), sa = sin(0.957);
          vec3 fp = vec3(rel.x * ca - rel.z * sa, rel.y, rel.x * sa + rel.z * ca);
          float frontMask = smoothstep(-0.025, 0.010, fp.z) * smoothstep(0.11, 0.06, abs(fp.x)) * smoothstep(0.06, 0.025, abs(fp.y));
          vec2 qL = abs(fp.xy - vec2(-0.0419, 0.0)) - vec2(0.021, 0.016);
          vec2 qR = abs(fp.xy - vec2( 0.0419, 0.0)) - vec2(0.021, 0.016);
          float dL = abs(length(max(qL, 0.0)) + min(max(qL.x, qL.y), 0.0) - 0.004);
          float dR = abs(length(max(qR, 0.0)) + min(max(qR.x, qR.y), 0.0) - 0.004);
          float dBridge = max(abs(fp.y - 0.003), max(0.0, abs(fp.x) - 0.017));
          float specMark = (exp(-pow(min(dL, dR) / 0.0048, 2.0)) + exp(-pow(dBridge / 0.0042, 2.0)) * 0.55) * frontMask;
          tex = mix(tex, tex * 0.62, specMark * 0.45);

          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float ndl = max(0.0, (dot(N, uMoonDir) + 0.30) / 1.30);
          float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.5);
          // Warm courtyard lamppost fill + cool moonlight rim
          vec3 warmLamp = vec3(0.98, 0.80, 0.50) * (0.24 + 0.22 * max(0.0, N.z));
          vec3 moonRim = vec3(0.58, 0.74, 0.94) * rim * 0.30;
          vec3 magicRim = vec3(0.95, 0.86, 0.58) * rim * uRevelio * 0.55;
          vec3 specGlow = vec3(0.94, 0.85, 0.56) * specMark * uRevelio * 0.62;
          vec3 col = tex * (0.44 + 0.54 * ndl) + tex * warmLamp + moonRim + magicRim + specGlow;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), 1.0);
        }
      `,
    });

    let tfAssetsStarted = false;
    function ensureTransfigurationAssets() {
      if (tfAssetsStarted) return;
      tfAssetsStarted = true;
      const catImg = new Image();
      catImg.crossOrigin = 'anonymous';
      catImg.onload = () => {
        const c = document.createElement('canvas');
        c.width = catImg.width; c.height = catImg.height;
        c.getContext('2d').drawImage(catImg, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.flipY = false;
        tex.needsUpdate = true;
        catUniforms.uMap.value = tex;
        catUniforms.uHasMap.value = 1.0;
      };
      catImg.src = 'assets/mcgonagall_cat_tex.jpg';

      const spectralImg = new Image();
      spectralImg.crossOrigin = 'anonymous';
      spectralImg.onload = () => {
        const c = document.createElement('canvas');
        c.width = spectralImg.width; c.height = spectralImg.height;
        c.getContext('2d').drawImage(spectralImg, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        spectralUniforms.uMap.value = tex;
        spectralUniforms.uHasMap.value = 1.0;
      };
      spectralImg.src = 'assets/mcgonagall_apparition.png';

      (async () => {
        try {
          const resp = await fetch('assets/mcgonagall_cat.gz');
          if (!resp.ok || typeof DecompressionStream !== 'function') return;
          const buf = await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
          const dv = new DataView(buf);
          const vc = dv.getUint32(4, true);
          const ic = dv.getUint32(8, true);
          let off = 12;
          const posI16 = new Int16Array(buf.slice(off, off + vc * 6)); off += vc * 6;
          const norI8 = new Int8Array(buf.slice(off, off + vc * 3)); off += vc * 3;
          const uvU16 = new Uint16Array(buf.slice(off, off + vc * 4)); off += vc * 4;
          const idxU16 = new Uint16Array(buf.slice(off, off + ic * 2));
          const posF32 = new Float32Array(vc * 3);
          const norF32 = new Float32Array(vc * 3);
          const uvF32 = new Float32Array(vc * 2);
          for (let i = 0; i < vc * 3; i++) { posF32[i] = posI16[i] / 30000.0; norF32[i] = norI8[i] / 127.0; }
          for (let i = 0; i < vc * 2; i++) uvF32[i] = uvU16[i] / 65535.0;
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(posF32, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(norF32, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uvF32, 2));
          geo.setIndex(new THREE.BufferAttribute(idxU16, 1));
          const mesh = new THREE.Mesh(geo, catMat);
          mesh.scale.setScalar(CAT_SCALE);
          mesh.frustumCulled = false;
          catRoot.add(mesh);
        } catch (err) {
          console.warn('Transfiguration cat load failed:', err);
        }
      })();
    }

    // Ethereal Translucent Pointed Witch Hat seated snug right over her ears (appears on K Revelio!)
    function buildWitchHatGeo() {
      const profile = [
        [0.215, 0.000, 0.000, 0.000], [0.185, 0.012, 0.000, 0.000],
        [0.135, 0.020, 0.000, 0.000], [0.102, 0.026, 0.000, 0.000],
        [0.096, 0.062, 0.002, -0.004], [0.084, 0.115, 0.006, -0.012],
        [0.066, 0.172, 0.014, -0.024], [0.045, 0.228, 0.026, -0.040],
        [0.025, 0.278, 0.044, -0.056], [0.010, 0.316, 0.066, -0.064],
        [0.002, 0.338, 0.084, -0.066],
      ];
      const segs = 28;
      const pos = [], uv = [], idx = [];
      for (let j = 0; j < profile.length; j++) {
        const [r, y, bx, bz] = profile[j];
        const v = j / (profile.length - 1);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const brimWave = j < 3 ? Math.sin(a * 2.0 + 0.6) * 0.012 * (1.0 - j * 0.32) : 0.0;
          pos.push(Math.cos(a) * r + bx, y + brimWave, Math.sin(a) * r + bz);
          uv.push(i / segs, v);
        }
      }
      for (let j = 0; j < profile.length - 1; j++) {
        for (let i = 0; i < segs; i++) {
          const a = j * (segs + 1) + i;
          const b = a + segs + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const hatMat = new THREE.ShaderMaterial({
      uniforms: { uRevelio: catUniforms.uRevelio, uTime: uniforms.clock },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `
        uniform float uRevelio; uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          if (uRevelio < 0.01) discard;
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 2.1);
          float band = exp(-pow((vUv.y - 0.34) * 18.0, 2.0)) * 0.55;
          float brimEdge = exp(-pow(vUv.y * 14.0, 2.0)) * 0.45;
          float wisp = 0.74 + 0.26 * sin(vUv.x * 25.0 + vUv.y * 14.0 - uTime * 3.2);
          vec3 col = mix(vec3(0.68, 0.88, 0.82), vec3(0.96, 0.86, 0.58), 0.52 + band * 0.4);
          float alpha = (0.06 + fres * 0.62 + band * 0.26 + brimEdge * 0.24) * wisp * uRevelio * 0.80;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), clamp(alpha, 0.0, 0.70));
        }
      `,
    });

    const hatPivot = new THREE.Object3D();
    hatPivot.visible = false;
    catRoot.add(hatPivot);
    const witchHatMesh = new THREE.Mesh(buildWitchHatGeo(), hatMat);
    witchHatMesh.position.set(0.018 * CAT_SCALE, 0.215 * CAT_SCALE, 0.135 * CAT_SCALE);
    witchHatMesh.scale.setScalar(CAT_SCALE * 1.06);
    witchHatMesh.rotation.set(-0.08, 0.55, -0.05);
    hatPivot.add(witchHatMesh);

    // --- 方案 A: 6.8m Grand Octagonal Transfiguration Magic Circle across the ENTIRE stone coping rim ---
    const grandCircleMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uRevelio: catUniforms.uRevelio },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uRevelio;
        varying vec2 vUv;
        void main() {
          if (uRevelio < 0.005) discard;
          vec2 q = (vUv - 0.5) * 2.0;
          float r = length(q);
          if (r > 1.0) discard;
          float a = atan(q.y, q.x);
          float reveal = smoothstep(r - 0.15, r + 0.05, uRevelio * 1.15);
          // Exact 6-sided HEXAGONAL border (matches the real 6-sided stone fountain coping with flat front/back edges & 60° sides!)
          float hexCos = cos(mod(a + 6.2831853, 1.0471976) - 0.5235988);
          float rHex = r * hexCos;
          float octOuter = exp(-abs(rHex - 0.88) * 65.0);
          float octInner = exp(-abs(rHex - 0.75) * 58.0);
          float ticks = step(0.10, sin(a * 30.0 + uTime * 0.45)) * exp(-abs(rHex - 0.815) * 52.0) * 0.78;
          float spokes = exp(-abs(sin(a * 3.0)) * 42.0) * smoothstep(0.38, 0.44, r) * smoothstep(0.91, 0.85, rHex) * 0.45;
          float innerRing = exp(-abs(r - 0.42) * 50.0) * 0.65;
          float pulse = 0.82 + 0.18 * sin(uTime * 2.4 - r * 7.0);
          float glow = (octOuter * 1.05 + octInner * 0.82 + ticks + spokes * 0.6 + innerRing * 0.65) * reveal * uRevelio * pulse * 0.42;
          if (glow < 0.008) discard;
          vec3 col = mix(vec3(0.92, 0.74, 0.36), vec3(0.76, 0.88, 0.96), 0.18 + 0.12 * sin(a * 3.0 + uTime));
          gl_FragColor = vec4(1.0 - exp(-col * 1.05), clamp(glow, 0.0, 0.52));
        }
      `,
    });
    const grandCircle = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), grandCircleMat);
    grandCircle.rotation.set(-Math.PI * 0.5, 0, 0);
    grandCircle.position.y = 0.025;
    group.add(grandCircle);

    // 3 Intersecting Luminous Star-Orbit Rings around the Central Armillary Sphere
    function buildOrbitRibbonGeo(radius, width, segs) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        pos.push(c * (radius - width), 0, s * (radius - width));
        pos.push(c * (radius + width), 0, s * (radius + width));
        uv.push(i / segs, 0, i / segs, 1);
      }
      for (let i = 0; i < segs; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(idx);
      return geo;
    }

    const orbitMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uRevelio: catUniforms.uRevelio },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uRevelio;
        varying vec2 vUv;
        void main() {
          if (uRevelio < 0.01) discard;
          float edge = abs(vUv.y - 0.5) * 2.0;
          float core = exp(-edge * edge * 14.0);
          float runeDash = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(vUv.x * 75.0 - uTime * 3.5), 2.0);
          float comet = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(vUv.x * 6.28318 - uTime * 1.4), 5.0);
          float a = core * runeDash * comet * uRevelio * 0.72;
          if (a < 0.01) discard;
          vec3 col = mix(vec3(0.95, 0.80, 0.44), vec3(0.84, 0.94, 1.0), comet * 0.45);
          gl_FragColor = vec4(1.0 - exp(-col * 1.15), clamp(a, 0.0, 0.72));
        }
      `,
    });

    const orbitGroup = new THREE.Object3D();
    orbitGroup.position.y = 3.55;
    group.add(orbitGroup);
    const ORBIT_SPECS = [
      { r: 2.35, w: 0.088, tiltX: 0.46, tiltZ: 0.25, spd: 0.32 },
      { r: 2.80, w: 0.080, tiltX: -0.58, tiltZ: 0.42, spd: -0.24 },
      { r: 3.22, w: 0.074, tiltX: 0.95, tiltZ: -0.35, spd: 0.19 },
    ];
    const orbitMeshes = ORBIT_SPECS.map((sp) => {
      const m = new THREE.Mesh(buildOrbitRibbonGeo(sp.r, sp.w, 64), orbitMat);
      m.rotation.set(sp.tiltX, 0, sp.tiltZ);
      orbitGroup.add(m);
      return { m, sp };
    });

    // 180 Rising Fountain Stardust Motes (subtle ambient gold + dramatic surge on K Revelio)
    const BASIN_N = 180;
    const bPos = new Float32Array(BASIN_N * 3);
    const bSeed = new Float32Array(BASIN_N * 3);
    for (let i = 0; i < BASIN_N; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.65 + rand() * 2.15;
      bPos[i * 3] = Math.cos(a) * r;
      bPos[i * 3 + 1] = rand() * 3.8;
      bPos[i * 3 + 2] = Math.sin(a) * r;
      bSeed[i * 3] = a;
      bSeed[i * 3 + 1] = 0.35 + rand() * 0.75;
      bSeed[i * 3 + 2] = rand();
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    bGeo.setAttribute('aSeed', new THREE.BufferAttribute(bSeed, 3));
    const bMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uRevelio: catUniforms.uRevelio, pixels: uniforms.pixels },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed; uniform float uTime; uniform float uRevelio; uniform float pixels; varying float vA; varying float vWarm;
        void main() {
          vec3 p = position;
          float cyc = fract(aSeed.z + uTime * (0.09 + 0.14 * uRevelio) * aSeed.y);
          p.y = 0.04 + cyc * (2.6 + 1.8 * uRevelio);
          float ang = aSeed.x + uTime * (0.12 + 0.25 * uRevelio);
          float rad = length(position.xz) + sin(uTime + aSeed.x * 3.0) * 0.12;
          p.x = cos(ang) * rad;
          p.z = sin(ang) * rad;
          vA = sin(cyc * 3.14159) * (0.20 + 0.62 * uRevelio);
          vWarm = fract(aSeed.x * 1.7);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.016 + 0.012 * uRevelio) / max(1.0, -mv.z), 1.6, 6.2);
        }
      `,
      fragmentShader: `
        varying float vA; varying float vWarm;
        void main() {
          float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 18.0);
          if (m < 0.02 || vA < 0.01) discard;
          vec3 col = mix(vec3(0.96, 0.84, 0.52), vec3(0.76, 0.90, 1.0), vWarm * 0.45);
          gl_FragColor = vec4(col, m * vA);
        }
      `,
    });
    const basinMotes = new THREE.Points(bGeo, bMat);
    basinMotes.frustumCulled = false;
    group.add(basinMotes);

    // --- 方案 B: Full-Body Standing Professor McGonagall 3D Curved Relief & Dual-Layer Ethereal Apparition ---
    const spectralUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uTime: uniforms.clock,
      uRevelio: catUniforms.uRevelio,
    };

    function buildReliefCardGeo(w, h, segX, segY) {
      const geo = new THREE.PlaneGeometry(w, h, segX, segY);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const nx = x / (w * 0.5), ny = y / (h * 0.5);
        const cylZ = -(nx * nx) * 0.16;
        const chestBulge = Math.exp(-((nx * nx) * 3.5 + Math.pow((ny - 0.12) * 1.6, 2.0))) * 0.09;
        const headBulge  = Math.exp(-((nx * nx) * 9.0 + Math.pow((ny - 0.62) * 4.2, 2.0))) * 0.07;
        pos.setZ(i, cylZ + chestBulge + headBulge);
      }
      geo.computeVertexNormals();
      return geo;
    }

    const apparitionMat = new THREE.ShaderMaterial({
      uniforms: spectralUniforms,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          vUv = uv;
          vec3 p = position;
          float sway = smoothstep(0.75, 0.05, uv.y) * 0.032;
          p.z += sin(uv.y * 5.0 - uTime * 2.0 + uv.x * 2.5) * sway;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uRevelio;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          if (uRevelio < 0.01 || uHasMap < 0.5) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.015) discard;
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 1.7);
          float rise = smoothstep(vUv.y - 0.18, vUv.y + 0.08, uRevelio * 1.22);
          float sweepBand = exp(-pow((vUv.y - uRevelio * 1.08) * 14.0, 2.0)) * (1.0 - smoothstep(0.82, 1.0, uRevelio));
          float wisp = 0.80 + 0.20 * sin(vUv.y * 20.0 - uTime * 3.0 + vUv.x * 7.0);
          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 col = tex.rgb * (1.08 * wisp) + vec3(0.96, 0.85, 0.56) * (fres * 0.48 + sweepBand * 0.72);
          float sheerCore = mix(0.56, 0.80, smoothstep(0.18, 0.78, lum) + fres * 0.45);
          float alpha = clamp(tex.a * sheerCore * rise * uRevelio, 0.0, 0.80);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(1.0 - exp(-col * 1.10), alpha);
        }
      `,
    });

    const echoMat = new THREE.ShaderMaterial({
      uniforms: spectralUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `uniform float uTime; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z+=sin(uv.y*4.0-uTime*1.7+uv.x*2.0)*0.04; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uRevelio;
        varying vec2 vUv;
        void main() {
          if (uRevelio < 0.01 || uHasMap < 0.5) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;
          float rise = smoothstep(vUv.y - 0.18, vUv.y + 0.08, uRevelio * 1.22);
          float wisp = 0.70 + 0.30 * sin(vUv.y * 14.0 - uTime * 2.5);
          vec3 col = mix(vec3(0.72, 0.88, 0.86), vec3(0.96, 0.84, 0.52), 0.55);
          float a = tex.a * 0.22 * wisp * rise * uRevelio;
          if (a < 0.008) discard;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), a);
        }
      `,
    });

    const mcGonagallGhost = new THREE.Object3D();
    mcGonagallGhost.visible = false;
    group.add(mcGonagallGhost);
    const reliefGeo = buildReliefCardGeo(1.42, 2.84, 18, 28);
    const portraitMesh = new THREE.Mesh(reliefGeo, apparitionMat);
    portraitMesh.renderOrder = 12;
    mcGonagallGhost.add(portraitMesh);
    const echoMesh = new THREE.Mesh(reliefGeo, echoMat);
    echoMesh.position.set(0, 0.02, -0.11);
    echoMesh.scale.set(1.04, 1.02, 1.0);
    echoMesh.renderOrder = 11;
    mcGonagallGhost.add(echoMesh);

    let lastClock = -1;
    let revelioEnd = -1;
    let revelioVal = 0;
    let sitW = 1.0, stretchW = 0.0, walkW = 0.0;
    let walkPhase = 0.0;
    let rimX = 0.0; // straight patrol along the wide front octagonal rim facet [-0.95, +0.95]m
    let rimDir = 1.0;

    return {
      group: outer,
      isNear(camPos) {
        return Math.hypot(camPos.x - CX, camPos.y - CY) < 28 && Math.abs(camPos.z - 57.5) < 12;
      },
      triggerRevelio(clock) {
        revelioEnd = clock + 8.5;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          outer.visible = false;
          return false;
        }
        const d2 = Math.hypot(camPos.x - CX, camPos.y - CY);
        if (d2 > 55 || Math.abs(camPos.z - 57.5) > 20) {
          outer.visible = false;
          return false;
        }
        outer.visible = true;
        ensureTransfigurationAssets();

        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        const revOn = clock < revelioEnd;
        revelioVal += ((revOn ? 1.0 : 0.0) - revelioVal) * Math.min(1.0, dt * (revOn ? 3.2 : 1.5));
        catUniforms.uRevelio.value = revelioVal;

        // Autonomous feline cycle on the octagonal stone rim: Sit (6.5s) -> Stretch (3.6s) -> Walk along rim (5.5s) -> Idle (3.5s)
        // When Revelio is active, she gracefully settles into her poised Sit pose facing the visitor!
        let targetPose = 'sit';
        if (!revOn) {
          const tMod = clock % 19.1;
          targetPose = tMod < 6.5 ? 'sit' : tMod < 10.1 ? 'stretch' : tMod < 15.6 ? 'walk' : 'idle';
        }
        const rate = Math.min(1.0, dt * 2.4);
        sitW     += ((targetPose === 'sit' ? 1.0 : 0.0) - sitW) * rate;
        stretchW += ((targetPose === 'stretch' ? 1.0 : 0.0) - stretchW) * rate;
        walkW    += ((targetPose === 'walk' ? 1.0 : 0.0) - walkW) * rate;

        catUniforms.uSit.value = sitW;
        catUniforms.uStretch.value = stretchW;
        catUniforms.uWalk.value = walkW;

        if (walkW > 0.02) {
          walkPhase += dt * 4.6 * walkW;
          catUniforms.uWalkPhase.value = walkPhase;
          rimX += rimDir * dt * 0.30 * walkW;
          if (rimX > 0.65) { rimX = 0.65; rimDir = -1.0; }
          else if (rimX < -0.65) { rimX = -0.65; rimDir = 1.0; }
        }
        catRoot.position.set(rimX, 0, R_RIM);
        // Face along the straight front octagonal facet while walking; turn gently outward toward arriving visitor when sitting/resting!
        const walkYaw = rimDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        const desiredYaw = walkW > 0.35 ? walkYaw : 0.0;
        let dYaw = desiredYaw - catRoot.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        catRoot.rotation.y += dYaw * Math.min(1.0, dt * 3.2);

        const idleYaw = (Math.sin(clock * 0.45) * 0.32 + Math.sin(clock * 0.21) * 0.14) * (1.0 - walkW * 0.65);
        const idlePitch = Math.sin(clock * 0.58 + 1.0) * 0.06;
        const idleRoll = Math.sin(clock * 0.36 + 0.5) * 0.08;
        const yaw = idleYaw * (1.0 - revelioVal * 0.80);
        const pitch = idlePitch * (1.0 - revelioVal * 0.60) - 0.04 * revelioVal;
        const roll = idleRoll * (1.0 - revelioVal * 0.75);

        catUniforms.uHeadYaw.value = yaw;
        catUniforms.uHeadPitch.value = pitch;
        catUniforms.uHeadRoll.value = roll;

        hatPivot.visible = revelioVal > 0.01;
        hatPivot.position.set(
          0.0,
          (0.60 + 0.042 * sitW - 0.105 * stretchW + Math.abs(Math.sin(walkPhase)) * 0.014 * walkW + Math.sin(clock * 1.8) * 0.006) * CAT_SCALE,
          (0.22 - 0.045 * sitW) * CAT_SCALE
        );
        hatPivot.rotation.order = 'YXZ';
        hatPivot.rotation.set(pitch * 0.75 - 0.12 * stretchW, yaw * 0.75, roll * 0.75);

        // Animate A: 3 intersecting armillary star-orbit rings
        for (const o of orbitMeshes) {
          o.m.visible = revelioVal > 0.01;
          o.m.rotation.y = clock * o.sp.spd;
        }

        // Animate B: Full-body standing Professor McGonagall ethereal apparition gently facing the player!
        mcGonagallGhost.visible = revelioVal > 0.01;
        if (mcGonagallGhost.visible) {
          mcGonagallGhost.position.set(rimX, 1.48 + Math.sin(clock * 1.3) * 0.025, R_RIM - 0.18);
          const dx = camPos.x - CX, dy = camPos.y - CY;
          const co = Math.cos(-outerYaw), so = Math.sin(-outerYaw);
          const gx = dx * co - dy * so;
          const gz = -(dx * so + dy * co);
          mcGonagallGhost.rotation.y = Math.atan2(gx - mcGonagallGhost.position.x, gz - mcGonagallGhost.position.z);
        }

        return this.isNear(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 14. 大阶梯 · 旋转阶梯与会动的魔法肖像画
  //     - Surgically detaches real native Hogwarts stair flights (Tiers 2..5) from
  //       world.gz chunks & rotates them smoothly around the exact octagonal tower
  //       axis (34.0, -68.0) with authentic Hogwarts inertia + golden docking dust.
  //     - Overlays 8 museum Baroque living oil portraits flush inside the real native
  //       gilded frames: natural blinking, breathing, head-turn/eye-tracking, AND
  //       classic Hogwarts "串门" (characters walking out of their frame to visit
  //       neighboring frames and chat!).
  // ---------------------------------------------------------------------------
  function createGrandStaircaseEasterEgg(THREE, scene, shader, chunks, uniforms) {
    const CX = 34.0;
    const CY = -68.0;
    const rand = mulberry32(19910901);
    const group = new THREE.Object3D();
    scene.add(group);

    // 14a0. Patch native world shader with Grand Staircase midnight slumber -> Lumos golden wave!
    //       Scoped strictly to Grand Staircase interior (r < 12.6m around (34,-68), Z in [55.5, 113]).
    const stairLightUniform = { value: 0.0 };
    const stairWaveZUniform = { value: 54.0 };
    if (shader && shader.uniforms && typeof shader.fragmentShader === 'string') {
      shader.uniforms.uStairLight = stairLightUniform;
      shader.uniforms.uStairWaveZ = stairWaveZUniform;
      shader.fragmentShader =
        'uniform float uStairLight;\nuniform float uStairWaveZ;\n' +
        shader.fragmentShader.replace(
          /gl_FragColor\s*=\s*vec4\(([^;]+)\);(?!.*gl_FragColor)/s,
          `if (p.x > 21.0 && p.x < 47.0 && p.y > -81.0 && p.y < -55.0 && p.z > 55.5 && p.z < 113.5) {
            float _rGS = length(p.xy - vec2(34.0, -68.0));
            if (_rGS < 12.6) {
              float _edgeGS = 1.0 - smoothstep(11.3, 12.6, _rGS);
              float _wave = smoothstep(p.z - 4.5, p.z + 2.5, uStairWaveZ) * uStairLight;
              float _ring = exp(-abs(p.z - uStairWaveZ) * 0.42) * uStairLight * (1.0 - smoothstep(106.0, 114.5, uStairWaveZ));
              vec3 _dimCol = col * vec3(0.27, 0.33, 0.47);
              vec3 _litBase = col + vec3(0.26, 0.18, 0.06) * _ring;
              // Soft filmic highlight compression so marble balusters stay rich & detailed when Lumos is active!
              vec3 _litCol = _litBase / (1.0 + max(vec3(0.0), _litBase - 0.82) * 0.65);
              col = mix(col, mix(_dimCol, _litCol, _wave), _edgeGS);
            }
          }
          gl_FragColor = vec4($1);`
        );
      shader.needsUpdate = true;
    }

    // 14a. Clone native Hogwarts shader so rotated stairs keep world lighting/sconces & Lumos dimming
    //      while locking triplanar marble/wood texture coordinates to local stair space!
    const stairVert = (shader.vertexShader || '')
      .replace('varying vec3 p;', 'varying vec3 p; varying vec3 pLocal;')
      .replace(
        /p\s*=\s*position\s*;/,
        'pLocal=position+vec3(34.0,-68.0,0.0); p=(modelMatrix*vec4(position,1.0)).xyz;'
      );
    const stairFrag = (shader.fragmentShader || '')
      .replace('varying vec3 p;', 'varying vec3 p; varying vec3 pLocal;')
      .replace(
        'vec2 q=(a.z>max(a.x,a.y))?p.xy:(a.x>a.y?p.yz:p.xz);',
        'vec3 nL=normalize(cross(dFdx(pLocal),dFdy(pLocal))); vec3 aL=abs(nL); vec2 q=(aL.z>max(aL.x,aL.y))?pLocal.xy:(aL.x>aL.y?pLocal.yz:pLocal.xz);'
      );
    const movingStairMat = new THREE.ShaderMaterial({
      uniforms: shader.uniforms,
      side: THREE.DoubleSide,
      vertexShader: stairVert,
      fragmentShader: stairFrag,
    });

    function makeFlightDef(angLoDeg, angHiDeg, zLo, zHi) {
      const a0 = angLoDeg * Math.PI / 180;
      const a1 = angHiDeg * Math.PI / 180;
      const rEnd = 8.15;
      const x0 = CX + Math.cos(a0) * rEnd, y0 = CY + Math.sin(a0) * rEnd;
      const x1 = CX + Math.cos(a1) * rEnd, y1 = CY + Math.sin(a1) * rEnd;
      const dx = x1 - x0, dy = y1 - y0;
      const L = Math.hypot(dx, dy);
      return { x0, y0, ux: dx / L, uy: dy / L, L, zLo, zHi };
    }

    function inFlightPrism(x, y, z, fl, isCarpet, isBalconyChord) {
      if (!isCarpet && isBalconyChord) return false;
      const r = Math.hypot(x - CX, y - CY);
      const rLimit = isCarpet ? 8.32 : 8.05;
      if (r > rLimit) return false;
      const rx = x - fl.x0, ry = y - fl.y0;
      const t = (rx * fl.ux + ry * fl.uy) / fl.L;
      if (t < -0.10 || t > 1.10) return false;
      const perp = Math.abs(rx * (-fl.uy) + ry * fl.ux);
      if (!isCarpet && r > 7.85 && perp > 1.78) return false;
      if (perp > 2.20) return false;
      const tc = Math.max(0.0, Math.min(1.0, t));
      const zExp = fl.zLo + (fl.zHi - fl.zLo) * tc;
      return z >= (zExp - 1.35) && z <= (zExp + 2.05);
    }

    // 4 real rotating tiers (Tier 1 at Z=63.26..69.54 stays STATIC so player spawn stairs are rock-solid!)
    const TIER_SPECS = [
      {
        name: 'tier2', zLo: 69.52, zHi: 75.80, dir: 1, phase: 4.6,
        stops: [0, Math.PI * 0.5, Math.PI, Math.PI * 0.5], // 0 -> +90 -> +180 -> +90 -> 0 (exact octagonal bays!)
        holdDur: 5.4, moveDur: 4.2,
        flights: [makeFlightDef(178.5, -46.8, 69.52, 75.80), makeFlightDef(-1.5, 133.2, 69.52, 75.80)],
      },
      {
        name: 'tier3', zLo: 75.78, zHi: 82.06, dir: -1, phase: 2.2,
        stops: [0, -Math.PI * 0.5, -Math.PI, -Math.PI * 0.5],
        holdDur: 5.8, moveDur: 4.5,
        flights: [makeFlightDef(-91.5, 43.2, 75.78, 82.06), makeFlightDef(88.5, -136.8, 75.78, 82.06)],
      },
      {
        name: 'tier4', zLo: 82.04, zHi: 88.32, dir: 1, phase: 3.4,
        stops: [0, Math.PI * 0.25, Math.PI * 0.75, Math.PI * 0.25],
        holdDur: 6.2, moveDur: 4.8,
        flights: [makeFlightDef(-1.5, 133.2, 82.04, 88.32), makeFlightDef(178.5, -46.8, 82.04, 88.32)],
      },
      {
        name: 'tier5', zLo: 88.30, zHi: 94.58, dir: -1, phase: 1.0,
        stops: [0, -Math.PI * 0.5, -Math.PI * 0.25, -Math.PI * 0.75],
        holdDur: 6.6, moveDur: 5.0,
        flights: [makeFlightDef(88.5, -136.8, 88.30, 94.58), makeFlightDef(-91.5, 43.2, 88.30, 94.58)],
      },
    ];

    const tierBuffers = TIER_SPECS.map(() => ({
      pos: [], uv: [], kind: [], heat: [], vis: [], out: [],
    }));

    // Surgically extract real staircase triangles (Tiers 2..5) from world chunks!
    if (Array.isArray(chunks)) {
      for (const chunk of chunks) {
        const geo = chunk?.geometry;
        if (!geo) continue;
        const bb = geo.boundingBox;
        if (bb && (bb.max.x < 24 || bb.min.x > 44 || bb.max.y < -78 || bb.min.y > -58 || bb.max.z < 68 || bb.min.z > 97)) {
          continue;
        }
        const posAttr = geo.attributes.position;
        const kindAttr = geo.attributes.kind;
        const heatAttr = geo.attributes.heat;
        const visAttr = geo.attributes.visibility;
        const outAttr = geo.attributes.outdoors;
        const uvAttr = geo.attributes.uv;
        if (!posAttr || !kindAttr) continue;

        const pArr = posAttr.array;
        const kArr = kindAttr.array;
        const hArr = heatAttr ? heatAttr.array : null;
        const vArr = visAttr ? visAttr.array : null;
        const oArr = outAttr ? outAttr.array : null;
        const uArr = uvAttr ? uvAttr.array : null;
        const hNorm = heatAttr && heatAttr.normalized ? 255.0 : 1.0;
        const vNorm = visAttr && visAttr.normalized ? 255.0 : 1.0;
        const oNorm = outAttr && outAttr.normalized ? 255.0 : 1.0;

        const idxAttr = geo.index;
        let dirtyIdx = false;
        let dirtyPos = false;

        if (idxAttr) {
          const iArr = idxAttr.array;
          for (let t = 0; t < iArr.length; t += 3) {
            const i0 = iArr[t], i1 = iArr[t + 1], i2 = iArr[t + 2];
            const x0 = pArr[i0 * 3], y0 = pArr[i0 * 3 + 1], z0 = pArr[i0 * 3 + 2];
            const x1 = pArr[i1 * 3], y1 = pArr[i1 * 3 + 1], z1 = pArr[i1 * 3 + 2];
            const x2 = pArr[i2 * 3], y2 = pArr[i2 * 3 + 1], z2 = pArr[i2 * 3 + 2];
            const cz = (z0 + z1 + z2) / 3;
            if (cz < 68.2 || cz > 96.6) continue;
            const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
            const dx = cx - CX, dy = cy - CY;
            const rCentroid = Math.hypot(dx, dy);
            if (rCentroid > 8.15) continue;
            const r0 = Math.hypot(x0 - CX, y0 - CY);
            const r1 = Math.hypot(x1 - CX, y1 - CY);
            const r2 = Math.hypot(x2 - CX, y2 - CY);
            const rMinVert = Math.min(r0, r1, r2);
            const rMaxVert = Math.max(r0, r1, r2);
            const zSpan = Math.max(z0, z1, z2) - Math.min(z0, z1, z2);
            // Keep 100% of steep stair handrails/stringers/soffits (zSpan >= 3.5, max vertex r = 8.86m)
            // Block 100% of flat balcony ring chords (rMinVert > 7.95 && zSpan < 3.5) and balcony-embedded slabs (rMaxVert > 8.95)!
            if (rMaxVert > 8.95) continue;
            if (rMinVert > 7.95 && zSpan < 3.5) continue;

            for (let ti = 0; ti < TIER_SPECS.length; ti++) {
              const fls = TIER_SPECS[ti].flights;
              if (inFlightPrism(cx, cy, cz, fls[0], false, false) || inFlightPrism(cx, cy, cz, fls[1], false, false)) {
                const buf = tierBuffers[ti];
                const verts = [i0, i1, i2];
                for (let k = 0; k < 3; k++) {
                  const vi = verts[k];
                  buf.pos.push(pArr[vi * 3] - CX, pArr[vi * 3 + 1] - CY, pArr[vi * 3 + 2]);
                  buf.uv.push(uArr ? uArr[vi * 2] : 0, uArr ? uArr[vi * 2 + 1] : 0);
                  buf.kind.push(kArr[vi]);
                  buf.heat.push(hArr ? hArr[vi] / hNorm : 0.35);
                  buf.vis.push(vArr ? vArr[vi] / vNorm : 0.65);
                  buf.out.push(oArr ? oArr[vi] / oNorm : 0.0);
                }
                iArr[t + 1] = i0;
                iArr[t + 2] = i0;
                dirtyIdx = true;
                break;
              }
            }
          }
          if (dirtyIdx) idxAttr.needsUpdate = true;
        } else {
          // Non-indexed UV chunks (crimson Persian carpet runners, kind === 184)
          const count = posAttr.count;
          for (let t = 0; t + 2 < count; t += 3) {
            if (kArr[t] !== 184) continue;
            const x0 = pArr[t * 3], y0 = pArr[t * 3 + 1], z0 = pArr[t * 3 + 2];
            const x1 = pArr[(t + 1) * 3], y1 = pArr[(t + 1) * 3 + 1], z1 = pArr[(t + 1) * 3 + 2];
            const x2 = pArr[(t + 2) * 3], y2 = pArr[(t + 2) * 3 + 1], z2 = pArr[(t + 2) * 3 + 2];
            const cz = (z0 + z1 + z2) / 3;
            if (cz < 68.5 || cz > 96.0) continue;
            const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
            const dx = cx - CX, dy = cy - CY;
            if (dx * dx + dy * dy > 8.35 * 8.35) continue;

            for (let ti = 0; ti < TIER_SPECS.length; ti++) {
              const fls = TIER_SPECS[ti].flights;
              if (inFlightPrism(cx, cy, cz, fls[0], true, false) || inFlightPrism(cx, cy, cz, fls[1], true, false)) {
                const buf = tierBuffers[ti];
                for (let k = 0; k < 3; k++) {
                  const vi = t + k;
                  buf.pos.push(pArr[vi * 3] - CX, pArr[vi * 3 + 1] - CY, pArr[vi * 3 + 2]);
                  buf.uv.push(uArr ? uArr[vi * 2] : 0, uArr ? uArr[vi * 2 + 1] : 0);
                  buf.kind.push(kArr[vi]);
                  buf.heat.push(hArr ? hArr[vi] / hNorm : 0.45);
                  buf.vis.push(vArr ? vArr[vi] / vNorm : 0.65);
                  buf.out.push(oArr ? oArr[vi] / oNorm : 0.0);
                  pArr[vi * 3] = 0; pArr[vi * 3 + 1] = 0; pArr[vi * 3 + 2] = -999;
                }
                dirtyPos = true;
                break;
              }
            }
          }
          if (dirtyPos) posAttr.needsUpdate = true;
        }
      }
    }

    const tierMeshes = TIER_SPECS.map((sp, ti) => {
      const buf = tierBuffers[ti];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf.pos), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf.uv), 2));
      geo.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(buf.kind), 1));
      geo.setAttribute('heat', new THREE.BufferAttribute(new Float32Array(buf.heat), 1));
      geo.setAttribute('visibility', new THREE.BufferAttribute(new Float32Array(buf.vis), 1));
      geo.setAttribute('outdoors', new THREE.BufferAttribute(new Float32Array(buf.out), 1));
      const mesh = new THREE.Mesh(geo, movingStairMat);
      mesh.position.set(CX, CY, 0);
      mesh.frustumCulled = false;
      scene.add(mesh); // Always in scene (at rotation.z=0 when disabled so stairs never vanish!)
      return {
        mesh, sp,
        angle: 0,
        stopIdx: 0,
        nextStopIdx: 0,
        moving: false,
        stateTime: 0,
        delayLeft: 0,
      };
    });

    // 14b. Golden antique stone-dust & magic pivot motes drifting in the octagonal atrium
    const DUST_N = 180;
    const dPos = new Float32Array(DUST_N * 3);
    const dSeed = new Float32Array(DUST_N * 3);
    for (let i = 0; i < DUST_N; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.8 + rand() * 6.5;
      dPos[i * 3] = CX + Math.cos(a) * r;
      dPos[i * 3 + 1] = CY + Math.sin(a) * r;
      dPos[i * 3 + 2] = 63.0 + rand() * 34.0;
      dSeed[i * 3] = a;
      dSeed[i * 3 + 1] = 0.4 + rand() * 0.8;
      dSeed[i * 3 + 2] = rand();
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeed, 3));
    const dustUniforms = {
      uTime: uniforms.clock,
      uActivity: { value: 0.0 },
      pixels: uniforms.pixels,
    };
    const dustMat = new THREE.ShaderMaterial({
      uniforms: dustUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed; uniform float uTime; uniform float uActivity; uniform float pixels;
        varying float vA; varying float vWarm;
        void main() {
          vec3 p = position;
          float ang = aSeed.x + uTime * (0.08 + 0.24 * uActivity) * aSeed.y;
          float rad = length(p.xy - vec2(34.0, -68.0));
          p.x = 34.0 + cos(ang) * rad;
          p.y = -68.0 + sin(ang) * rad;
          p.z = 63.0 + mod(p.z - 63.0 - uTime * (0.18 + 0.65 * uActivity) * aSeed.y + 34.0, 34.0);
          float tw = 0.55 + 0.45 * sin(uTime * 2.2 * aSeed.y + aSeed.z * 18.0);
          vA = (0.18 + 0.52 * uActivity) * tw;
          vWarm = aSeed.z;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.017 + 0.012 * uActivity) / max(1.0, -mv.z), 1.5, 6.0);
        }
      `,
      fragmentShader: `
        varying float vA; varying float vWarm;
        void main() {
          float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 18.0);
          if (m < 0.02 || vA < 0.01) discard;
          vec3 col = mix(vec3(0.98, 0.82, 0.44), vec3(1.0, 0.93, 0.74), vWarm);
          gl_FragColor = vec4(col, m * vA);
        }
      `,
    });
    const dustPts = new THREE.Points(dGeo, dustMat);
    dustPts.frustumCulled = false;
    group.add(dustPts);

    // 14b3. 方案 C: Grand Atrium 3-Tier Wrought-Iron & Brass Chandelier hanging down the exact
    //       empty central cylinder (r < 1.80m) from the stained-glass skylight cupola (Z = 110.2)!
    //       Merged into 3 clean draw calls: iron/brass metalwork, 30 wax candles, 30 flickering flames.
    const CUPOLA_Z = 110.2;
    const chandelierPivot = new THREE.Object3D();
    chandelierPivot.position.set(CX, CY, CUPOLA_Z);
    group.add(chandelierPivot);

    function appendTube(outPos, outNor, outCol, p0, p1, r0, r1, segs, col) {
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-5) return;
      const ax = dx / len, ay = dy / len, az = dz / len;
      let ux = Math.abs(az) < 0.9 ? -ay : 1, uy = Math.abs(az) < 0.9 ? ax : 0, uz = 0;
      const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
      const vx = ay * uz - az * uy, vy = az * ux - ax * uz, vz = ax * uy - ay * ux;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0x = ux * c0 + vx * s0, n0y = uy * c0 + vy * s0, n0z = uz * c0 + vz * s0;
        const n1x = ux * c1 + vx * s1, n1y = uy * c1 + vy * s1, n1z = uz * c1 + vz * s1;
        const q0 = [p0[0] + n0x * r0, p0[1] + n0y * r0, p0[2] + n0z * r0];
        const q1 = [p0[0] + n1x * r0, p0[1] + n1y * r0, p0[2] + n1z * r0];
        const q2 = [p1[0] + n1x * r1, p1[1] + n1y * r1, p1[2] + n1z * r1];
        const q3 = [p1[0] + n0x * r1, p1[1] + n0y * r1, p1[2] + n0z * r1];
        const verts = [q0, q1, q2, q0, q2, q3];
        const norms = [[n0x, n0y, n0z], [n1x, n1y, n1z], [n1x, n1y, n1z], [n0x, n0y, n0z], [n1x, n1y, n1z], [n0x, n0y, n0z]];
        for (let k = 0; k < 6; k++) {
          outPos.push(verts[k][0], verts[k][1], verts[k][2]);
          outNor.push(norms[k][0], norms[k][1], norms[k][2]);
          outCol.push(col[0], col[1], col[2]);
        }
      }
    }

    function appendRing(outPos, outNor, outCol, zLocal, R, tubeR, segs, col) {
      const radialSegs = 6;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        for (let j = 0; j < radialSegs; j++) {
          const b0 = (j / radialSegs) * Math.PI * 2, b1 = ((j + 1) / radialSegs) * Math.PI * 2;
          const cb0 = Math.cos(b0), sb0 = Math.sin(b0), cb1 = Math.cos(b1), sb1 = Math.sin(b1);
          const pt = (c, s, cb, sb) => [(R + cb * tubeR) * c, (R + cb * tubeR) * s, zLocal + sb * tubeR];
          const nm = (c, s, cb, sb) => [cb * c, cb * s, sb];
          const p00 = pt(c0, s0, cb0, sb0), p10 = pt(c1, s1, cb0, sb0);
          const p11 = pt(c1, s1, cb1, sb1), p01 = pt(c0, s0, cb1, sb1);
          const n00 = nm(c0, s0, cb0, sb0), n10 = nm(c1, s1, cb0, sb0);
          const n11 = nm(c1, s1, cb1, sb1), n01 = nm(c0, s0, cb1, sb1);
          const vs = [p00, p10, p11, p00, p11, p01];
          const ns = [n00, n10, n11, n00, n11, n01];
          for (let k = 0; k < 6; k++) {
            outPos.push(vs[k][0], vs[k][1], vs[k][2]);
            outNor.push(ns[k][0], ns[k][1], ns[k][2]);
            outCol.push(col[0], col[1], col[2]);
          }
        }
      }
    }

    const ironPos = [], ironNor = [], ironCol = [];
    const waxPos = [], waxNor = [], waxCol = [];
    const flamePos = [], flameSeed = [];
    const COL_IRON = [0.15, 0.13, 0.12];
    const COL_BRASS = [0.76, 0.56, 0.25];
    const COL_WAX = [0.94, 0.88, 0.74];

    // Central wrought-iron suspension chain from cupola (local z=0) down to bottom finial (local z=-38.0 -> world Z=72.2)
    appendTube(ironPos, ironNor, ironCol, [0, 0, 0], [0, 0, -37.2], 0.042, 0.042, 8, COL_IRON);
    // Decorative brass collars along the chain
    for (const czW of [96.0, 91.0, 86.4, 83.2, 80.0, 76.8, 73.6]) {
      const zl = czW - CUPOLA_Z;
      appendTube(ironPos, ironNor, ironCol, [0, 0, zl + 0.16], [0, 0, zl - 0.16], 0.095, 0.095, 8, COL_BRASS);
    }
    // Ornate bottom brass finial drop below Tier 1 chandelier ring (world Z = 73.6 -> 72.1)
    const finTop = 73.6 - CUPOLA_Z;
    appendTube(ironPos, ironNor, ironCol, [0, 0, finTop], [0, 0, finTop - 0.65], 0.12, 0.22, 10, COL_IRON);
    appendTube(ironPos, ironNor, ironCol, [0, 0, finTop - 0.65], [0, 0, finTop - 1.45], 0.22, 0.015, 10, COL_BRASS);

    const CHANDELIER_TIERS = [
      { zW: 73.6, r: 1.44, candles: 12, rodTopZ: 76.8 },
      { zW: 80.0, r: 1.22, candles: 10, rodTopZ: 83.2 },
      { zW: 86.4, r: 1.00, candles: 8,  rodTopZ: 89.4 },
    ];
    for (const ct of CHANDELIER_TIERS) {
      const zl = ct.zW - CUPOLA_Z;
      const rodTopL = ct.rodTopZ - CUPOLA_Z;
      // Outer forged wrought-iron hoop + inner antique-brass trim ring
      appendRing(ironPos, ironNor, ironCol, zl, ct.r, 0.055, 28, COL_IRON);
      appendRing(ironPos, ironNor, ironCol, zl + 0.055, ct.r * 0.96, 0.026, 28, COL_BRASS);
      appendRing(ironPos, ironNor, ironCol, zl - 0.055, ct.r * 0.96, 0.026, 28, COL_BRASS);
      // 6 diagonal suspension chains & horizontal Gothic spokes to central column
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const ex = Math.cos(a) * ct.r, ey = Math.sin(a) * ct.r;
        appendTube(ironPos, ironNor, ironCol, [0, 0, rodTopL], [ex, ey, zl + 0.04], 0.024, 0.024, 6, COL_IRON);
        appendTube(ironPos, ironNor, ironCol, [0, 0, zl], [ex, ey, zl], 0.022, 0.022, 6, COL_IRON);
      }
      // Brass saucers + dripping-wax pillar candles + flame emitters
      for (let c = 0; c < ct.candles; c++) {
        const a = (c / ct.candles) * Math.PI * 2 + 0.13;
        const cxL = Math.cos(a) * ct.r, cyL = Math.sin(a) * ct.r;
        const ch = 0.28 + (c % 3) * 0.065;
        appendTube(ironPos, ironNor, ironCol, [cxL, cyL, zl + 0.04], [cxL, cyL, zl + 0.09], 0.095, 0.115, 8, COL_BRASS);
        appendTube(waxPos, waxNor, waxCol, [cxL, cyL, zl + 0.09], [cxL, cyL, zl + 0.09 + ch], 0.042, 0.036, 7, COL_WAX);
        flamePos.push(cxL, cyL, zl + 0.14 + ch);
        flameSeed.push(rand() * Math.PI * 2, 0.8 + rand() * 0.5, 0.85 + rand() * 0.3);
      }
    }

    const chandelierBoostUniform = { value: 0.0 };
    const metalGeo = new THREE.BufferGeometry();
    metalGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ironPos), 3));
    metalGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(ironNor), 3));
    metalGeo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(ironCol), 3));
    const metalMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uBoost: chandelierBoostUniform, uLit: stairLightUniform, uWaveZ: stairWaveZUniform },
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 aCol; varying vec3 vCol; varying vec3 vN; varying vec3 vW;
        void main() {
          vCol = aCol;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform float uBoost; uniform float uLit; uniform float uWaveZ;
        varying vec3 vCol; varying vec3 vN; varying vec3 vW;
        void main() {
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float litW = smoothstep(vW.z - 2.5, vW.z + 1.5, uWaveZ) * uLit;
          float flick = 0.88 + 0.12 * sin(uTime * 5.7 + vW.z * 0.8) * cos(uTime * 3.9 + vW.x);
          vec3 L = normalize(vec3(0.3, -0.4, 0.85));
          float ndl = max(0.0, dot(N, L));
          float spec = pow(max(0.0, dot(N, normalize(V + L))), 22.0);
          float rim = pow(1.0 - max(0.0, abs(dot(N, V))), 2.6);
          vec3 cold = vec3(0.14, 0.19, 0.28) * (0.55 + 0.45 * ndl);
          vec3 warm = vec3(1.0, 0.78, 0.42) * ((0.55 + 0.45 * ndl) * flick + uBoost * 0.38) * litW;
          vec3 col = vCol * (cold + warm * 0.92)
                   + vec3(1.0, 0.82, 0.48) * (spec * 0.48 + rim * 0.24) * litW * (0.75 + 0.4 * uBoost)
                   + vec3(0.35, 0.48, 0.72) * rim * 0.14 * (1.0 - litW);
          gl_FragColor = vec4(1.0 - exp(-col * 1.15), 1.0);
        }
      `,
    });
    const metalMesh = new THREE.Mesh(metalGeo, metalMat);
    metalMesh.frustumCulled = false;
    chandelierPivot.add(metalMesh);

    const waxGeo = new THREE.BufferGeometry();
    waxGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(waxPos), 3));
    waxGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(waxNor), 3));
    const waxMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uBoost: chandelierBoostUniform, uLit: stairLightUniform, uWaveZ: stairWaveZUniform },
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vN; varying vec3 vW;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform float uBoost; uniform float uLit; uniform float uWaveZ;
        varying vec3 vN; varying vec3 vW;
        void main() {
          vec3 N = normalize(vN);
          float litW = smoothstep(vW.z - 2.0, vW.z + 1.0, uWaveZ) * uLit;
          float flick = 0.90 + 0.10 * sin(uTime * 6.3 + vW.x * 3.0);
          vec3 dimWax = vec3(0.24, 0.26, 0.32) * (0.55 + 0.35 * max(0.0, N.z + 0.4));
          vec3 litWax = vec3(0.95, 0.82, 0.58) * (0.62 + 0.35 * max(0.0, N.z + 0.4)) * flick
                      + vec3(1.0, 0.76, 0.34) * (0.30 + 0.35 * uBoost);
          gl_FragColor = vec4(1.0 - exp(-mix(dimWax, litWax, litW) * 1.15), 1.0);
        }
      `,
    });
    const waxMesh = new THREE.Mesh(waxGeo, waxMat);
    waxMesh.frustumCulled = false;
    chandelierPivot.add(waxMesh);

    const flGeo = new THREE.BufferGeometry();
    flGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flamePos), 3));
    flGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(flameSeed), 3));
    const flMat = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.clock, uBoost: chandelierBoostUniform, uLit: stairLightUniform, uWaveZ: stairWaveZUniform, pixels: uniforms.pixels },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed; uniform float uTime; uniform float uBoost; uniform float uLit; uniform float uWaveZ; uniform float pixels;
        varying float vFl;
        void main() {
          vec3 p = position;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          // Tier-by-tier bottom-to-top ignition wave!
          float ign = smoothstep(wp.z - 1.6, wp.z + 1.2, uWaveZ) * uLit;
          float fl = 0.82 + 0.18 * sin(uTime * 8.4 * aSeed.y + aSeed.x) * cos(uTime * 5.2 + aSeed.x * 1.7);
          p.z += (fl - 0.85) * 0.04 + uBoost * 0.05;
          vFl = (fl + uBoost * 0.55) * ign;
          vec4 mv = viewMatrix * wp;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.28 + 0.15 * uBoost) * aSeed.z * (0.25 + 0.75 * ign) / max(1.0, -mv.z), 0.0, 48.0);
        }
      `,
      fragmentShader: `
        varying float vFl;
        void main() {
          if (vFl < 0.02) discard;
          vec2 q = gl_PointCoord - 0.5;
          vec2 fq = vec2(q.x * 2.4, (q.y - 0.06) * 1.55);
          float core = exp(-dot(fq, fq) * 14.0);
          float halo = exp(-dot(q, q) * 12.0) * 0.52;
          float a = (core + halo) * vFl;
          if (a < 0.015) discard;
          vec3 col = mix(vec3(1.0, 0.54, 0.14), vec3(1.0, 0.96, 0.78), clamp(core * 1.35, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
        }
      `,
    });
    const flamePts = new THREE.Points(flGeo, flMat);
    flamePts.frustumCulled = false;
    chandelierPivot.add(flamePts);

    // 14b4. 方案 A: Nearly Headless Nick (差点没头的尼克) — 3D Curved Relief + Dual-Layer Pearlescent Ghost
    //       Gliding gracefully through the Grand Staircase atrium around the 3-tier chandelier, phasing
    //       ethereally past walls with trailing silver-blue ectoplasm mist & polite courteous bow!
    const nickUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uTime: uniforms.clock,
      uBoost: { value: 0.0 },
      uFade: { value: 1.0 },
    };
    function buildGhostReliefGeo(w, h, segX, segY) {
      const geo = new THREE.PlaneGeometry(w, h, segX, segY);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const nx = x / (w * 0.5), ny = y / (h * 0.5);
        const cylZ = -(nx * nx) * 0.22;
        const chest = Math.exp(-((nx * nx) * 3.0 + Math.pow((ny + 0.04) * 1.9, 2.0))) * 0.14;
        const head  = Math.exp(-((nx * nx) * 7.5 + Math.pow((ny - 0.54) * 3.6, 2.0))) * 0.11;
        pos.setZ(i, cylZ + chest + head);
      }
      geo.computeVertexNormals();
      return geo;
    }
    const nickMat = new THREE.ShaderMaterial({
      uniforms: nickUniforms,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Gentle cape & mist billow toward lower cloak
          float wave = smoothstep(0.75, 0.05, uv.y) * 0.065;
          p.z += sin(uv.y * 5.2 - uTime * 2.3 + uv.x * 3.2) * wave;
          p.x += sin(uv.y * 3.8 - uTime * 1.7) * wave * 0.45;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vW = wp.xyz;
          vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uBoost; uniform float uFade;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main() {
          if (uHasMap < 0.5 || uFade < 0.02) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;
          vec3 N = normalize(vN);
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 1.75);
          float wisp = 0.84 + 0.16 * sin(vUv.y * 18.0 - uTime * 2.8 + vUv.x * 7.0);
          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          vec3 pearl = vec3(0.74, 0.88, 1.0);
          vec3 col = tex.rgb * (1.06 * wisp) + pearl * (fres * 0.55 + uBoost * 0.28);
          float sheer = mix(0.46, 0.78, smoothstep(0.18, 0.82, lum) + fres * 0.42);
          float alpha = clamp(tex.a * sheer * uFade, 0.0, 0.82);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(1.0 - exp(-col * 1.12), alpha);
        }
      `,
    });
    const nickEchoMat = new THREE.ShaderMaterial({
      uniforms: nickUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime; varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += sin(uv.y * 4.5 - uTime * 1.9 + uv.x * 2.6) * 0.085;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uBoost; uniform float uFade;
        varying vec2 vUv;
        void main() {
          if (uHasMap < 0.5 || uFade < 0.02) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;
          float wisp = 0.72 + 0.28 * sin(vUv.y * 13.0 - uTime * 2.4);
          vec3 col = vec3(0.62, 0.84, 1.0) * (1.0 + 0.4 * uBoost);
          float a = tex.a * (0.20 + 0.14 * uBoost) * wisp * uFade;
          if (a < 0.008) discard;
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    // Z-UP wrapper so local Y is UP on Nick's relief card!
    const nickPivot = new THREE.Object3D();
    group.add(nickPivot);
    const nickCardHolder = new THREE.Object3D();
    nickCardHolder.rotation.x = Math.PI * 0.5; // maps PlaneGeometry +Y to world +Z (UP)!
    nickPivot.add(nickCardHolder);
    const nickGeo = buildGhostReliefGeo(1.62, 2.04, 18, 24);
    const nickMesh = new THREE.Mesh(nickGeo, nickMat);
    nickMesh.renderOrder = 10;
    nickMesh.frustumCulled = false;
    nickCardHolder.add(nickMesh);
    const nickEcho = new THREE.Mesh(nickGeo, nickEchoMat);
    nickEcho.position.set(0, 0.03, -0.14);
    nickEcho.scale.set(1.06, 1.03, 1.0);
    nickEcho.renderOrder = 9;
    nickEcho.frustumCulled = false;
    nickCardHolder.add(nickEcho);

    // 64 trailing pearlescent ectoplasm mist motes following Nearly Headless Nick!
    const NICK_TRAIL_N = 64;
    const ntPos = new Float32Array(NICK_TRAIL_N * 3);
    const ntAge = new Float32Array(NICK_TRAIL_N);
    const ntSeed = new Float32Array(NICK_TRAIL_N * 3);
    for (let i = 0; i < NICK_TRAIL_N; i++) {
      ntPos[i * 3 + 2] = -999;
      ntAge[i] = i / NICK_TRAIL_N;
      ntSeed[i * 3] = (rand() - 0.5) * 0.85;
      ntSeed[i * 3 + 1] = (rand() - 0.5) * 0.85;
      ntSeed[i * 3 + 2] = (rand() - 0.5) * 1.15;
    }
    const ntGeo = new THREE.BufferGeometry();
    const ntPosAttr = new THREE.BufferAttribute(ntPos, 3);
    const ntAgeAttr = new THREE.BufferAttribute(ntAge, 1);
    ntGeo.setAttribute('position', ntPosAttr);
    ntGeo.setAttribute('aAge', ntAgeAttr);
    const ntMat = new THREE.ShaderMaterial({
      uniforms: { pixels: uniforms.pixels, uBoost: nickUniforms.uBoost },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aAge; uniform float pixels; uniform float uBoost; varying float vA;
        void main() {
          float env = smoothstep(0.0, 0.14, aAge) * smoothstep(1.0, 0.25, aAge);
          vA = env * (0.42 + 0.32 * uBoost);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * (0.042 + 0.020 * uBoost) * (1.0 - aAge * 0.45) / max(1.0, -mv.z), 2.0, 14.0);
        }
      `,
      fragmentShader: `
        varying float vA;
        void main() {
          float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 14.0);
          if (m < 0.02 || vA < 0.01) discard;
          gl_FragColor = vec4(vec3(0.72, 0.88, 1.0), m * vA);
        }
      `,
    });
    const nickTrailPts = new THREE.Points(ntGeo, ntMat);
    nickTrailPts.frustumCulled = false;
    group.add(nickTrailPts);
    let nickTrailHead = 0;
    let nickTrailAcc = 0;
    let nickGreetLast = -99;

    // 14c. 8 Living Museum Oil Portraits flush inside the exact native gilded wall frames!
    //      Tiles (2x2 atlas, WebGL flipY=true):
    //        0: (0.0, 0.5) Bearded Headmaster (Rembrandt)
    //        1: (0.5, 0.5) Lady in Crimson Gown / Fat Lady (Nicolaes Maes)
    //        2: (0.0, 0.0) Sir Cadogan / Armored Knight (Rembrandt)
    //        3: (0.5, 0.0) Red-Cap Alchemist Wizard (Rembrandt)
    const PORTRAIT_META = [
      { ox: 0.0, oy: 0.5, head: [0.50, 0.64, 0.24, 0.22], eyeL: [0.505, 0.655], eyeR: [0.585, 0.655], eyeRsz: 0.032 },
      { ox: 0.5, oy: 0.5, head: [0.50, 0.72, 0.17, 0.16], eyeL: [0.485, 0.745], eyeR: [0.545, 0.745], eyeRsz: 0.025 },
      { ox: 0.0, oy: 0.0, head: [0.53, 0.67, 0.22, 0.20], eyeL: [0.495, 0.665], eyeR: [0.525, 0.665], eyeRsz: 0.026 },
      { ox: 0.5, oy: 0.0, head: [0.48, 0.66, 0.26, 0.23], eyeL: [0.415, 0.625], eyeR: [0.545, 0.625], eyeRsz: 0.036 },
    ];

    // Exact native gilded frame centers, inward normals & inner canvas sizes measured from world.gz!
    const FRAME_SPECS = [
      // Hero Pair A: Flanking the central Gothic arch straight ahead on arrival (Z = 72.82)!
      { pos: [29.653, -57.506, 72.820], n: [ 0.3827, -0.9239], w: 2.24, h: 2.71, tile: 0, phase: 0.0, role: 'travelerA', neighborTile: 1 },
      { pos: [38.347, -57.506, 72.820], n: [-0.3827, -0.9239], w: 2.24, h: 2.81, tile: 1, phase: 1.7, role: 'hostA',     visitorTile: 0 },
      // Hero Pair B: Flanking left & right upper gallery walls (Z = 72.82)!
      { pos: [23.506, -63.653, 72.820], n: [ 0.9239, -0.3827], w: 2.24, h: 2.81, tile: 2, phase: 3.1, role: 'travelerB', neighborTile: 3 },
      { pos: [44.494, -63.653, 72.820], n: [-0.9239, -0.3827], w: 2.24, h: 2.71, tile: 3, phase: 4.4, role: 'hostB',     visitorTile: 2 },
      // Back upper gallery walls (Z = 72.82)
      { pos: [25.968, -76.032, 72.820], n: [ 0.7071,  0.7071], w: 2.24, h: 2.61, tile: 3, phase: 2.5, role: 'idle' },
      { pos: [38.347, -78.494, 72.820], n: [-0.3827,  0.9239], w: 2.24, h: 2.71, tile: 2, phase: 5.2, role: 'idle' },
      // Lower eye-level flanks (Z = 66.45)
      { pos: [23.691, -63.069, 66.450], n: [ 0.9021, -0.4315], w: 1.59, h: 1.90, tile: 2, phase: 1.1, role: 'idle' },
      { pos: [44.777, -64.198, 66.450], n: [-0.9430, -0.3327], w: 1.59, h: 1.86, tile: 0, phase: 3.8, role: 'idle' },
    ];

    const sharedPortraitAtlas = { value: null };
    const sharedPortraitMask = { value: null };
    const sharedHasAtlas = { value: 0.0 };
    let gsAssetsStarted = false;
    function ensureGrandStaircaseAssets() {
      if (gsAssetsStarted) return;
      gsAssetsStarted = true;
      let loadedCount = 0;
      const onReady = () => {
        loadedCount++;
        if (loadedCount >= 2) sharedHasAtlas.value = 1.0;
      };
      const imgRgb = new Image();
      imgRgb.crossOrigin = 'anonymous';
      imgRgb.onload = () => {
        const c = document.createElement('canvas');
        c.width = imgRgb.width; c.height = imgRgb.height;
        c.getContext('2d').drawImage(imgRgb, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        sharedPortraitAtlas.value = tex;
        onReady();
      };
      imgRgb.src = 'assets/staircase_portraits.jpg';

      const imgMask = new Image();
      imgMask.crossOrigin = 'anonymous';
      imgMask.onload = () => {
        const c = document.createElement('canvas');
        c.width = imgMask.width; c.height = imgMask.height;
        c.getContext('2d').drawImage(imgMask, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        sharedPortraitMask.value = tex;
        onReady();
      };
      imgMask.src = 'assets/staircase_portraits_mask.jpg';

      const imgNick = new Image();
      imgNick.crossOrigin = 'anonymous';
      imgNick.onload = () => {
        const c = document.createElement('canvas');
        c.width = imgNick.width; c.height = imgNick.height;
        c.getContext('2d').drawImage(imgNick, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        nickUniforms.uMap.value = tex;
        nickUniforms.uHasMap.value = 1.0;
      };
      imgNick.src = 'assets/nearly_headless_nick.png';
    }

    function buildWallQuadGeo(pos, n, w, h) {
      const nx = n[0], ny = n[1];
      // Viewer looks along -N, so viewer's RIGHT in Z-UP is (-ny, nx, 0)
      const rx = -ny, ry = nx;
      const eps = 0.036;
      const cx = pos[0] + nx * eps, cy = pos[1] + ny * eps, cz = pos[2];
      const hw = w * 0.5, hh = h * 0.5;
      const p = new Float32Array([
        cx - rx * hw, cy - ry * hw, cz - hh, // BL (0,0)
        cx + rx * hw, cy + ry * hw, cz - hh, // BR (1,0)
        cx + rx * hw, cy + ry * hw, cz + hh, // TR (1,1)
        cx - rx * hw, cy - ry * hw, cz + hh, // TL (0,1)
      ]);
      const u = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(u, 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      return geo;
    }

    const portraitFrag = `
      uniform sampler2D uAtlas;
      uniform sampler2D uMask;
      uniform float uHasAtlas;
      uniform float uTime;
      uniform vec2 uTileOff;
      uniform vec4 uHead;
      uniform vec2 uEyeL;
      uniform vec2 uEyeR;
      uniform float uEyeRad;
      uniform float uLookX;
      uniform float uTilt;
      uniform float uNod;
      uniform float uBlink;
      uniform float uWalkX;       // 0 = centered home, +-1.15 = walked off-frame!
      uniform float uWalkBob;
      uniform float uHomeShift;   // subtle room-making shift when a neighbor visits
      uniform vec2 uVisTileOff;
      uniform float uVisAmt;      // 0 = no visitor, 1 = neighbor standing inside frame
      uniform float uVisWalkX;    // visitor horizontal position inside host frame
      uniform float uVisNod;
      uniform float uMagicPulse;
      uniform float uLit;
      varying vec2 vUv;

      // Painted dark Hogwarts study backdrop revealed when a portrait walks out to visit!
      vec3 emptyStudyBackdrop(vec2 uv, float t) {
        // Warm dark oak wainscot & heavy draped crimson-brown velvet curtain
        float curtain = smoothstep(0.0, 0.36, uv.x) * smoothstep(1.0, 0.64, uv.x);
        float folds = 0.5 + 0.5 * sin(uv.x * 26.0 + sin(uv.y * 4.0) * 0.8);
        vec3 velvet = mix(vec3(0.08, 0.03, 0.025), vec3(0.18, 0.06, 0.045), folds * (1.0 - curtain));
        // Distant arched alcove + warm flickering hearth glow from lower corner
        float hearth = exp(-length((uv - vec2(0.52, 0.16)) * vec2(1.5, 2.2)) * 2.8);
        float flicker = 0.82 + 0.18 * sin(t * 6.5) * cos(t * 4.1);
        vec3 oak = vec3(0.065, 0.048, 0.035) * (0.7 + 0.3 * sin(uv.y * 18.0));
        vec3 col = mix(velvet, oak, curtain * 0.72);
        col += vec3(0.45, 0.24, 0.09) * hearth * flicker * 0.65;
        // Subtle canvas grain + dark recessed frame vignette
        float vig = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x)
                  * smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.88, uv.y);
        return col * (0.45 + 0.55 * vig);
      }

      vec3 sampleLivingPortrait(vec2 uv, vec2 tileOff, vec4 head, vec2 eyeL, vec2 eyeR, float eyeRsz,
                                float lookX, float tilt, float nod, float blink, float t) {
        vec2 p = uv;
        // 1. Subtle breathing below shoulders
        float chestW = smoothstep(0.60, 0.18, p.y);
        p.y -= sin(t * 1.45) * 0.008 * chestW;
        p.x -= sin(t * 0.72) * 0.005 * chestW;

        // 2. Organic Gaussian head turn, tilt & nod around exact head center
        vec2 hd = (p - head.xy) / head.zw;
        float hW = exp(-dot(hd, hd) * 1.45);
        vec2 rel = p - head.xy;
        float ca = cos(tilt * hW), sa = sin(tilt * hW);
        rel = vec2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
        p = head.xy + rel;
        p.x -= lookX * 0.022 * hW;
        p.y -= nod * 0.020 * hW;

        // 3. Subtle eye gaze shift inside the iris region
        vec2 eL = p - eyeL;
        vec2 eR = p - eyeR;
        float eyeW = exp(-dot(eL, eL) / (eyeRsz * eyeRsz * 1.4)) + exp(-dot(eR, eR) / (eyeRsz * eyeRsz * 1.4));
        p.x -= lookX * 0.008 * min(1.0, eyeW);

        vec2 clamped = clamp(p, vec2(0.012), vec2(0.988));
        vec2 atlasUv = tileOff + clamped * 0.5;
        vec3 col = texture2D(uAtlas, atlasUv).rgb;

        // 4. Natural oil-painted eyelid blink (samples warm brow/lid tone right above each eye!)
        if (blink > 0.02) {
          float mL = exp(-dot((p - eyeL) / vec2(eyeRsz * 1.15, eyeRsz * 0.72), (p - eyeL) / vec2(eyeRsz * 1.15, eyeRsz * 0.72)));
          float mR = exp(-dot((p - eyeR) / vec2(eyeRsz * 1.15, eyeRsz * 0.72), (p - eyeR) / vec2(eyeRsz * 1.15, eyeRsz * 0.72)));
          float lidMask = clamp(max(mL, mR), 0.0, 1.0) * blink;
          vec2 lidUv = tileOff + clamp(p + vec2(0.0, eyeRsz * 1.15), vec2(0.015), vec2(0.985)) * 0.5;
          vec3 lidCol = texture2D(uAtlas, lidUv).rgb * 0.86;
          col = mix(col, lidCol, lidMask * 0.92);
        }
        return col;
      }

      void main() {
        if (uHasAtlas < 0.5) discard;
        vec2 uv = vUv;
        vec3 bg = emptyStudyBackdrop(uv, uTime);

        // Home character (may walk off-frame or scoot slightly aside to welcome a neighbor!)
        vec2 hUv = uv - vec2(uWalkX + uHomeShift, uWalkBob);
        float inHome = step(0.01, hUv.x) * step(hUv.x, 0.99) * step(0.01, hUv.y) * step(hUv.y, 0.99);
        vec3 homeCol = sampleLivingPortrait(hUv, uTileOff, uHead, uEyeL, uEyeR, uEyeRad,
                                            uLookX, uTilt, uNod, uBlink, uTime);
        float homeMask = texture2D(uMask, uTileOff + clamp(hUv, 0.01, 0.99) * 0.5).r * inHome;

        // Blend smoothly: when completely home (|uWalkX| < 0.01 & uHomeShift ~ 0), show full original masterpiece!
        float moveFrac = clamp((abs(uWalkX) + abs(uHomeShift)) * 3.5, 0.0, 1.0);
        vec3 col = mix(homeCol, mix(bg, homeCol, homeMask), moveFrac);

        // Visiting neighbor stepping in from the edge of the frame to chat!
        if (uVisAmt > 0.01) {
          vec2 vPos = (uv - vec2(uVisWalkX, abs(sin(uTime * 8.0)) * 0.012 * (1.0 - smoothstep(0.6, 1.0, uVisAmt))));
          // Slightly smaller perspective scale (0.88x) standing politely beside the host
          vec2 vUv2 = (vPos - vec2(0.5, 0.08)) / 0.90 + vec2(0.5, 0.08);
          float inVis = step(0.02, vUv2.x) * step(vUv2.x, 0.98) * step(0.02, vUv2.y) * step(vUv2.y, 0.98);
          if (inVis > 0.5) {
            // Subtle nodding chat motion for the visitor
            vec2 vHead = vec2(0.5, 0.66);
            vec2 vd = (vUv2 - vHead) / vec2(0.24, 0.22);
            float vw = exp(-dot(vd, vd) * 1.4);
            vec2 vSample = clamp(vUv2 - vec2(0.0, uVisNod * 0.024 * vw), vec2(0.015), vec2(0.985));
            vec3 visCol = texture2D(uAtlas, uVisTileOff + vSample * 0.5).rgb;
            float visMask = texture2D(uMask, uVisTileOff + vSample * 0.5).r * uVisAmt;
            col = mix(col, visCol, clamp(visMask * 0.95, 0.0, 1.0));
          }
        }

        // Warm Hogwarts wall-sconce candlelight when awakened (uLit=1) vs hushed moonlit shadow when asleep (uLit=0)!
        float sconce = 0.88 + 0.12 * sin(uTime * 4.3 + uTileOff.x * 7.0) * cos(uTime * 2.9 + uTileOff.y * 5.0);
        vec3 dimLight = vec3(0.26, 0.31, 0.42);
        vec3 warmLight = vec3(0.96, 0.87, 0.72) * sconce + vec3(0.18, 0.14, 0.06) * uMagicPulse;
        col *= mix(dimLight, warmLight, uLit);

        // Subtle golden sparkle in frame corners when chatting or spell-awakened
        float cornerSpark = (uVisAmt * 0.6 + uMagicPulse) * exp(-length(uv - vec2(0.5, 0.5)) * 2.0);
        col += vec3(0.22, 0.17, 0.07) * cornerSpark * (0.5 + 0.5 * sin(uTime * 5.0 + uv.x * 12.0));

        // Dark recessed edge shadow so canvas seats seamlessly inside the real 3D gold frame
        float edge = smoothstep(0.0, 0.045, uv.x) * smoothstep(1.0, 0.955, uv.x)
                   * smoothstep(0.0, 0.04, uv.y) * smoothstep(1.0, 0.96, uv.y);
        col *= (0.42 + 0.58 * edge);
        gl_FragColor = vec4(1.0 - exp(-col * 1.18), 1.0);
      }
    `;

    const portraits = FRAME_SPECS.map((sp) => {
      const meta = PORTRAIT_META[sp.tile];
      const visMeta = PORTRAIT_META[sp.visitorTile !== undefined ? sp.visitorTile : 0];
      const u = {
        uAtlas: sharedPortraitAtlas,
        uMask: sharedPortraitMask,
        uHasAtlas: sharedHasAtlas,
        uTime: uniforms.clock,
        uTileOff: { value: new THREE.Vector2(meta.ox, meta.oy) },
        uHead: { value: new THREE.Vector4(...meta.head) },
        uEyeL: { value: new THREE.Vector2(...meta.eyeL) },
        uEyeR: { value: new THREE.Vector2(...meta.eyeR) },
        uEyeRad: { value: meta.eyeRsz },
        uLookX: { value: 0 },
        uTilt: { value: 0 },
        uNod: { value: 0 },
        uBlink: { value: 0 },
        uWalkX: { value: 0 },
        uWalkBob: { value: 0 },
        uHomeShift: { value: 0 },
        uVisTileOff: { value: new THREE.Vector2(visMeta.ox, visMeta.oy) },
        uVisAmt: { value: 0 },
        uVisWalkX: { value: -0.9 },
        uVisNod: { value: 0 },
        uMagicPulse: { value: 0 },
        uLit: stairLightUniform,
      };
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: portraitFrag,
      });
      const mesh = new THREE.Mesh(buildWallQuadGeo(sp.pos, sp.n, sp.w, sp.h), mat);
      mesh.frustumCulled = false;
      group.add(mesh);
      return { sp, u, mesh };
    });

    function smoothStep01(t) {
      const c = Math.max(0, Math.min(1, t));
      return c * c * (3 - 2 * c);
    }

    let lastClock = -1;
    let isLit = false;           // Scheme 1: Starts asleep & dim! Press L (Lumos) to ignite the Grand Staircase!
    let stairLightVal = 0.0;
    let stairWaveZ = 54.0;
    let spellBoostEnd = -1;
    let spellPulse = 0;
    let nextRandomShiftIn = 4.0; // After L Lumos, every 3..8s, 1..2 random tiers spontaneously shift!
    let visitStartClock = -999;  // One-shot portrait visiting round triggered by V (Leviosa)!
    let banterLastToast = -99;
    let banterIdx = 0;
    let banterTargetFrame = -1;
    let banterBoostEnd = -1;
    let nickAppearVal = 0.0;

    const FAT_LADY_LINES = [
      '✦ 胖夫人轻哼着歌剧打量你：「站住，口令？……龙渣 (Caput Draconis)？」',
      '✦ 胖夫人整理着红丝绒长裙微笑道：「今晚格兰芬多塔楼的口令是大吉大利 (Fortuna Major) 哦。」',
      '✦ 胖夫人端起高脚杯清了清嗓子：「别盯着楼梯发呆啦，快说出今晚的口令！」',
    ];
    const CADOGAN_LINES = [
      '✦ 卡多根爵士举剑高呼：「站住，勇敢的旅人！今晚的新口令是——坏脾气的斑点狗！」',
      '✦ 卡多根爵士敲着盔甲大喊：「拔剑吧！除非你能说出口令『猪鼻子 (Pig Snout)』！」',
    ];

    return {
      group,
      isNear(camPos) {
        return Math.hypot(camPos.x - CX, camPos.y - CY) < 16.5 && camPos.z >= 55.0 && camPos.z <= 112.0;
      },
      triggerLumos(clock, isOn) {
        isLit = !!isOn;
        if (isLit) {
          stairWaveZ = 58.0; // Sweep warm golden ignition wave from bottom to stained-glass cupola!
          nextRandomShiftIn = 3.2 + rand() * 2.4;
        }
        return isLit;
      },
      triggerShift(clock, camPos) {
        spellBoostEnd = clock + 6.5;
        visitStartClock = clock;         // Trigger ONE lively portrait visiting round!
        nextRandomShiftIn = 6.5 + rand() * 3.0;
        // Wake ALL 4 tiers together in a synchronized domino Grand Shift, then lock still!
        for (let i = 0; i < tierMeshes.length; i++) {
          const tm = tierMeshes[i];
          if (!tm.moving) {
            tm.moving = true;
            tm.stateTime = 0.0;
            tm.delayLeft = i * 0.30;
            tm.nextStopIdx = (tm.stopIdx + 1) % tm.sp.stops.length;
          }
        }
        // If standing near Fat Lady or Sir Cadogan, let them greet you with a canon password line!
        if (camPos && clock - banterLastToast > 6.0) {
          const dLady = Math.hypot(camPos.x - 38.35, camPos.y + 57.51, camPos.z - 72.82);
          const dKnight = Math.min(
            Math.hypot(camPos.x - 23.51, camPos.y + 63.65, camPos.z - 72.82),
            Math.hypot(camPos.x - 23.69, camPos.y + 63.07, camPos.z - 66.45)
          );
          if (dLady < 12.5) {
            banterLastToast = clock;
            banterTargetFrame = 1;
            banterBoostEnd = clock + 5.0;
            window.__HOGWARTS_UI__?.toast(FAT_LADY_LINES[banterIdx++ % FAT_LADY_LINES.length]);
            return true;
          } else if (dKnight < 11.0) {
            banterLastToast = clock;
            banterTargetFrame = 2;
            banterBoostEnd = clock + 5.0;
            window.__HOGWARTS_UI__?.toast(CADOGAN_LINES[banterIdx++ % CADOGAN_LINES.length]);
            return true;
          }
        }
        return false;
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled) {
          group.visible = false;
          stairLightUniform.value = 1.0;
          stairWaveZUniform.value = 120.0;
          for (const tm of tierMeshes) {
            tm.mesh.rotation.z = 0;
            tm.mesh.visible = true;
          }
          return false;
        }
        const d2 = Math.hypot(camPos.x - CX, camPos.y - CY);
        const nearTower = d2 < 46 && camPos.z >= 45 && camPos.z <= 125;
        group.visible = !reflecting && nearTower;
        if (!nearTower) {
          // Restore default un-dimmed castle light when player is far outside Grand Staircase
          stairLightUniform.value = 1.0;
          stairWaveZUniform.value = 120.0;
          return false;
        }

        ensureGrandStaircaseAssets();
        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        // Smooth Lumos awakening wave (0 = hushed moonlit slumber, 1 = golden lit Hogwarts atrium!)
        const litTarget = isLit ? 1.0 : 0.0;
        stairLightVal += (litTarget - stairLightVal) * Math.min(1.0, dt * (isLit ? 2.6 : 1.8));
        if (isLit) {
          stairWaveZ = Math.min(118.0, stairWaveZ + dt * 28.0);
        } else {
          stairWaveZ = Math.max(54.0, stairWaveZ - dt * 34.0);
        }
        stairLightUniform.value = stairLightVal;
        stairWaveZUniform.value = stairWaveZ;

        const spellOn = clock < spellBoostEnd;
        spellPulse += ((spellOn ? 1.0 : 0.0) - spellPulse) * Math.min(1.0, dt * (spellOn ? 3.5 : 1.4));

        // 1. Update all 4 real rotating staircase tiers:
        //    - Before L: completely STILL.
        //    - After L: every 3..8s, 1..2 random resting tiers spontaneously rotate one bay & lock still!
        //    - On V: all 4 tiers shift together in a synchronized domino wave!
        if (isLit && stairLightVal > 0.75) {
          nextRandomShiftIn -= dt;
          if (nextRandomShiftIn <= 0) {
            nextRandomShiftIn = 3.0 + rand() * 5.0; // 3..8 seconds!
            const resting = tierMeshes.filter((tm) => !tm.moving);
            if (resting.length > 0) {
              const pickCount = Math.min(resting.length, rand() < 0.55 ? 1 : 2);
              for (let k = 0; k < pickCount; k++) {
                const pickIdx = Math.floor(rand() * resting.length);
                const tm = resting.splice(pickIdx, 1)[0];
                tm.moving = true;
                tm.stateTime = 0.0;
                tm.delayLeft = k * 0.45;
                tm.nextStopIdx = (tm.stopIdx + 1) % tm.sp.stops.length;
              }
            }
          }
        }

        let anyMoving = 0.0;
        for (const tm of tierMeshes) {
          if (!tm.moving) {
            tm.mesh.rotation.z = tm.sp.stops[tm.stopIdx];
            continue;
          }
          if (tm.delayLeft > 0) {
            tm.delayLeft -= dt;
            // Subtle stone pre-shudder right before unlocking!
            const w = Math.max(0, 1.0 - tm.delayLeft / 0.4);
            tm.mesh.rotation.z = tm.sp.stops[tm.stopIdx] + Math.sin(clock * 40.0 + tm.sp.phase) * 0.004 * w;
            anyMoving = Math.max(anyMoving, 0.4);
            continue;
          }
          tm.stateTime += dt;
          const p = tm.stateTime / tm.sp.moveDur;
          if (p >= 1.0) {
            tm.stopIdx = tm.nextStopIdx;
            tm.angle = tm.sp.stops[tm.stopIdx];
            tm.mesh.rotation.z = tm.angle;
            tm.moving = false;
            tm.stateTime = 0.0;
          } else {
            const a0 = tm.sp.stops[tm.stopIdx];
            const a1 = tm.sp.stops[tm.nextStopIdx];
            const e = smoothStep01(p);
            const lockBounce = p > 0.90 ? Math.sin((p - 0.90) * Math.PI * 10.0) * 0.003 * (1.0 - p) * 10.0 : 0.0;
            tm.angle = a0 + (a1 - a0) * e + lockBounce;
            tm.mesh.rotation.z = tm.angle;
            anyMoving = Math.max(anyMoving, Math.sin(p * Math.PI));
          }
        }
        dustUniforms.uActivity.value = Math.min(1.0, Math.max(anyMoving, spellPulse) * (0.3 + 0.7 * stairLightVal));
        dustPts.visible = stairLightVal > 0.06 || anyMoving > 0.05;

        // 1c. Update Scheme C (Grand Atrium 3-Tier Wrought-Iron & Brass Chandelier — unlit until L!)
        const chandTarget = (spellOn && isLit) ? 1.0 : 0.0;
        chandelierBoostUniform.value += (chandTarget - chandelierBoostUniform.value) * Math.min(1.0, dt * 3.0);
        chandelierPivot.rotation.x = Math.sin(clock * 0.42) * (0.004 + 0.005 * stairLightVal);
        chandelierPivot.rotation.y = Math.cos(clock * 0.33) * (0.003 + 0.004 * stairLightVal);
        chandelierPivot.rotation.z += dt * (0.012 + 0.045 * stairLightVal + 0.14 * chandelierBoostUniform.value);

        // 1c2. Update Scheme A (Nearly Headless Nick — hidden in slumber, emerges on L Lumos!)
        nickAppearVal += ((isLit ? 1.0 : 0.0) - nickAppearVal) * Math.min(1.0, dt * (isLit ? 1.3 : 2.2));
        const nickVisible = nickAppearVal > 0.02;
        nickPivot.visible = nickVisible;
        nickTrailPts.visible = nickVisible;
        if (nickVisible) {
          const nT = clock * 0.24;
          const nRad = 3.55 + Math.sin(nT * 1.7) * 1.45;
          const nxPos = CX + Math.cos(nT) * nRad;
          const nyPos = CY + Math.sin(nT) * nRad;
          const nzPos = 71.2 + Math.sin(nT * 0.85) * 4.2 + Math.sin(clock * 1.8) * 0.24;
          nickPivot.position.set(nxPos, nyPos, nzPos);
          const toCamX = camPos.x - nxPos, toCamY = camPos.y - nyPos;
          const dNickCam = Math.hypot(toCamX, toCamY, camPos.z - nzPos);
          nickPivot.rotation.z = Math.atan2(toCamX, -toCamY);
          const bowAmt = (dNickCam < 11.0 ? 0.16 : 0.04) + spellPulse * 0.12;
          nickCardHolder.rotation.x = Math.PI * 0.5 + Math.sin(clock * 1.4) * bowAmt;
          nickUniforms.uBoost.value = Math.max(spellPulse, dNickCam < 10.5 ? 0.55 : 0.0);
          nickUniforms.uFade.value = nickAppearVal * (0.78 + 0.22 * Math.sin(nT * 2.0 + 0.8));
          if (nickAppearVal > 0.7 && dNickCam < 8.5 && clock - nickGreetLast > 24.0) {
            nickGreetLast = clock;
            window.__HOGWARTS_UI__?.toast('✦ 差点没头的尼克优雅地欠身致意：「晚上好！欢迎光临格兰芬多塔楼的大阶梯！」');
          }
          nickTrailAcc += dt;
          if (nickTrailAcc > 0.045) {
            nickTrailAcc = 0;
            const idx = nickTrailHead;
            ntPos[idx * 3] = nxPos + ntSeed[idx * 3];
            ntPos[idx * 3 + 1] = nyPos + ntSeed[idx * 3 + 1];
            ntPos[idx * 3 + 2] = nzPos - 0.35 + ntSeed[idx * 3 + 2] * 0.6;
            ntAge[idx] = 0.0;
            nickTrailHead = (nickTrailHead + 1) % NICK_TRAIL_N;
          }
          for (let i = 0; i < NICK_TRAIL_N; i++) {
            ntAge[i] = Math.min(1.0, ntAge[i] + dt * 0.38);
            ntPos[i * 3 + 2] += dt * 0.22;
          }
          ntPosAttr.needsUpdate = true;
          ntAgeAttr.needsUpdate = true;
        }

        // 1d. Update Scheme D (Proximity Canon Banter — only when awakened by L!)
        if (isLit && clock - banterLastToast > 18.0) {
          const dLady = Math.hypot(camPos.x - 38.35, camPos.y + 57.51, camPos.z - 72.82);
          const dKnight = Math.min(
            Math.hypot(camPos.x - 23.51, camPos.y + 63.65, camPos.z - 72.82),
            Math.hypot(camPos.x - 23.69, camPos.y + 63.07, camPos.z - 66.45)
          );
          if (dLady < 6.8) {
            banterLastToast = clock;
            banterTargetFrame = 1;
            banterBoostEnd = clock + 5.0;
            window.__HOGWARTS_UI__?.toast(FAT_LADY_LINES[banterIdx++ % FAT_LADY_LINES.length]);
          } else if (dKnight < 5.6) {
            banterLastToast = clock;
            banterTargetFrame = 2;
            banterBoostEnd = clock + 5.0;
            window.__HOGWARTS_UI__?.toast(CADOGAN_LINES[banterIdx++ % CADOGAN_LINES.length]);
          }
        }

        // 2. Update 8 living portraits:
        //    - Slumbering (eyes closed, still) before L Lumos
        //    - Awake (blinking, breathing, eye-tracking) after L Lumos
        //    - One clean 11s Hogwarts 串门 visiting round whenever V (Leviosa) is cast!
        function evalOneShotVisit(elapsed) {
          if (elapsed < 0 || elapsed > 11.2) return { outFrac: 0.0, visFrac: 0.0, chat: 0.0 };
          if (elapsed < 1.8) {
            const u = smoothStep01(elapsed / 1.8);
            return { outFrac: u, visFrac: Math.max(0, (u - 0.4) / 0.6), chat: 0.0 };
          }
          if (elapsed < 8.8) {
            return { outFrac: 1.0, visFrac: 1.0, chat: 1.0 };
          }
          const u = 1.0 - smoothStep01((elapsed - 8.8) / 2.4);
          return { outFrac: u, visFrac: Math.max(0, (u - 0.35) / 0.65), chat: 0.0 };
        }

        const visitA = evalOneShotVisit(clock - visitStartClock);
        const visitB = evalOneShotVisit(clock - visitStartClock - 0.8);

        for (let fIdx = 0; fIdx < portraits.length; fIdx++) {
          const pr = portraits[fIdx];
          const sp = pr.sp;
          const u = pr.u;
          const awake = stairLightVal;
          const rx = -sp.n[1], ry = sp.n[0];
          const dx = camPos.x - sp.pos[0], dy = camPos.y - sp.pos[1];
          const dl = Math.max(0.5, Math.hypot(dx, dy));
          const camSide = (dx * rx + dy * ry) / dl;

          // Eyes closed peacefully while asleep (awake=0), natural organic blink when awakened (awake=1)!
          const bMod = (clock + sp.phase * 1.37) % 4.1;
          const awakeBlink = bMod < 0.16 ? Math.sin((bMod / 0.16) * Math.PI) : 0.0;
          u.uBlink.value = (1.0 - awake) * 0.92 + awake * awakeBlink;
          u.uMagicPulse.value = spellPulse * awake;

          let lookX = (Math.max(-0.85, Math.min(0.85, camSide * 0.9)) + Math.sin(clock * 0.55 + sp.phase) * 0.25) * awake;
          let tilt = Math.sin(clock * 0.78 + sp.phase) * 0.085 * awake;
          let nod = (1.0 - awake) * (-0.32) + Math.sin(clock * 1.15 + sp.phase * 2.0) * 0.28 * awake;
          let walkX = 0.0, walkBob = 0.0, homeShift = 0.0;
          let visAmt = 0.0, visWalkX = -0.95, visNod = 0.0;

          if (sp.role === 'travelerA' || sp.role === 'travelerB') {
            const st = sp.role === 'travelerA' ? visitA : visitB;
            walkX = st.outFrac * 1.12;
            const walking = st.outFrac > 0.02 && st.outFrac < 0.98 ? 1.0 : 0.0;
            walkBob = Math.abs(Math.sin(clock * 9.5)) * 0.026 * walking;
            if (walking) lookX = 0.9;
          } else if (sp.role === 'hostA' || sp.role === 'hostB') {
            const st = sp.role === 'hostA' ? visitA : visitB;
            visAmt = st.visFrac;
            visWalkX = -0.92 + st.visFrac * 0.64;
            homeShift = st.visFrac * 0.16;
            if (st.chat > 0.5) {
              lookX = -0.85;
              nod = Math.sin(clock * 3.8 + sp.phase) * 0.65;
              tilt = -0.10 + Math.sin(clock * 2.1) * 0.06;
              visNod = Math.sin(clock * 4.2 + 1.4) * 0.72;
            }
          }

          if (spellPulse > 0.1) {
            nod += Math.sin(clock * 4.6 + sp.phase) * 0.45 * spellPulse;
            tilt += Math.sin(clock * 2.4 + sp.phase) * 0.08 * spellPulse;
          }
          if (clock < banterBoostEnd && fIdx === banterTargetFrame) {
            nod += Math.sin(clock * 5.2) * 0.65;
            tilt += Math.sin(clock * 2.8) * 0.10;
            u.uMagicPulse.value = Math.max(u.uMagicPulse.value, 0.65);
          }

          u.uLookX.value = lookX;
          u.uTilt.value = tilt;
          u.uNod.value = nod;
          u.uWalkX.value = walkX;
          u.uWalkBob.value = walkBob;
          u.uHomeShift.value = homeShift;
          u.uVisAmt.value = visAmt;
          u.uVisWalkX.value = visWalkX;
          u.uVisNod.value = visNod;
        }

        return this.isNear(camPos);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 15. 钟楼廊桥 · 赫敏的时间转换器与大雪倒流 (《阿兹卡班的囚徒》)
  //     - Hooks game.js's 30,300 real snowflakes + adds 1,400 local Clock Tower
  //       lush snowflakes so snowfall freezes dead in mid-air then reverses UPWARD!
  //     - Scheme A: Cast V (or K) to summon a canon-accurate 24K antique-gold 3-ring
  //       Time-Turner (engraved inscription + Roman numerals + filigree stars + glass
  //       hourglass) in foreground world space, resonating with the distant Clock Tower
  //       dial (-60.41, -140.52, 95.12) whose golden hands spin rapidly counter-clockwise!
  // ---------------------------------------------------------------------------
  function createClockTowerTimeTurnerEasterEgg(THREE, scene, uniforms) {
    const rand = mulberry32(19940606); // June 6, 1994 — Prisoner of Azkaban Time-Turner night!
    const SPAWN_X = -251.0, SPAWN_Y = -406.0, SPAWN_Z = 125.0;
    const DIAL_X = -53.40, DIAL_Y = -148.60, DIAL_Z = 95.12;

    const group = new THREE.Object3D();
    scene.add(group);

    // 15a. Hook game.js's native 30,300 falling snow Points to obey our reversible uSnowClock!
    const snowClockUniform = { value: 0.0 };
    const nativeSnowMaterials = [];
    for (const child of scene.children) {
      const mat = child?.material;
      if (child?.isPoints && mat && mat.defines && mat.defines.SPAN !== undefined && typeof mat.vertexShader === 'string') {
        if (!mat.uniforms.snowClock) {
          mat.uniforms.snowClock = snowClockUniform;
          mat.vertexShader = mat.vertexShader
            .replace('uniform float pixels,clock;', 'uniform float pixels,clock,snowClock;')
            .replace('float t=clock*(.58+.62*s);', 'float t=snowClock*(.58+.62*s);')
            .replace('clock*.45', 'snowClock*.45');
          mat.needsUpdate = true;
        }
        nativeSnowMaterials.push(mat);
      }
    }

    // 15b. Enhanced Local Clock Tower Snowfall + Shimmering Time-Sand Volume (1,400 particles wrapping around camera)
    const LOCAL_SNOW_N = 1400;
    const lsPos = new Float32Array(LOCAL_SNOW_N * 3);
    const lsSeed = new Float32Array(LOCAL_SNOW_N * 3);
    for (let i = 0; i < LOCAL_SNOW_N; i++) {
      lsPos[i * 3]     = rand();
      lsPos[i * 3 + 1] = rand();
      lsPos[i * 3 + 2] = rand();
      lsSeed[i * 3]     = rand() * Math.PI * 2;
      lsSeed[i * 3 + 1] = 0.55 + rand() * 0.85;
      lsSeed[i * 3 + 2] = rand(); // > 0.80 = golden time-sand sparkle during reversal!
    }
    const lsGeo = new THREE.BufferGeometry();
    lsGeo.setAttribute('position', new THREE.BufferAttribute(lsPos, 3));
    lsGeo.setAttribute('aSeed', new THREE.BufferAttribute(lsSeed, 3));
    const ttMagicUniform = { value: 0.0 };
    const ttFadeUniform  = { value: 0.0 };
    const ttSandUniform  = { value: 0.65 };
    const lsMat = new THREE.ShaderMaterial({
      uniforms: {
        uSnowClock: snowClockUniform,
        uMagic: ttMagicUniform,
        pixels: uniforms.pixels,
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uSnowClock; uniform float uMagic; uniform float pixels;
        varying float vA; varying float vGold;
        void main() {
          float SPAN = 38.0;
          float t = uSnowClock * aSeed.y;
          vec3 p = position * SPAN;
          p.z -= t * (1.25 + position.y * 0.85);
          p.x += sin(t * 0.72 + aSeed.x) * 0.85 + t * 0.22;
          p.y += cos(t * 0.64 + aSeed.x * 1.3) * 0.75 + t * 0.14;
          vec3 rel = mod(p - cameraPosition + SPAN * 0.5, SPAN) - SPAN * 0.5;
          p = rel + cameraPosition;
          float d = length(rel);
          float cov = (1.0 - smoothstep(13.0, 18.8, d)) * smoothstep(0.6, 2.2, d);
          vGold = step(0.78, aSeed.z) * uMagic;
          float baseA = vGold > 0.1 ? (0.45 + 0.45 * uMagic) : (0.58 + 0.22 * uMagic);
          vA = cov * baseA * (0.78 + 0.22 * sin(aSeed.x + t * 2.4));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (vGold > 0.1 ? 0.032 : 0.026) * (0.65 + 0.75 * aSeed.y);
          gl_PointSize = clamp(projectionMatrix[1][1] * pixels * sz / max(1.0, -mv.z), 2.0, 13.0);
        }
      `,
      fragmentShader: `
        varying float vA; varying float vGold;
        void main() {
          float m = exp(-dot(gl_PointCoord - 0.5, gl_PointCoord - 0.5) * 16.0);
          if (m < 0.02 || vA < 0.01) discard;
          vec3 col = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.84, 0.44), vGold);
          gl_FragColor = vec4(col, m * vA);
        }
      `,
    });
    const localSnowPts = new THREE.Points(lsGeo, lsMat);
    localSnowPts.frustumCulled = false;
    group.add(localSnowPts);

    // 15c. Distant Clock Tower Dial Resonance (-60.41, -140.52, 95.12)
    //      Luminous antique-gold arcane ring + rapidly counter-clockwise rewinding hands + expanding shockwaves!
    const dialUniforms = {
      uTime: uniforms.clock,
      uMagic: ttMagicUniform,
      uRewAngle: { value: 0.0 },
    };
    const dialMat = new THREE.ShaderMaterial({
      uniforms: dialUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uMagic; uniform float uRewAngle;
        varying vec2 vUv;
        void main() {
          if (uMagic < 0.01) discard;
          vec2 q = (vUv - 0.5) * 2.0;
          float r = length(q);
          if (r > 1.0) discard;
          float a = atan(q.y, q.x);
          // Dial rim ring + 12 Roman tick marks + expanding time ripple shockwaves!
          float dialRim = exp(-abs(r - 0.34) * 32.0);
          float outerRune = exp(-abs(r - 0.44) * 28.0) * (0.45 + 0.55 * sin(a * 12.0 - uTime * 2.8));
          float wave1 = exp(-abs(r - fract(uTime * 0.45)) * 16.0) * (1.0 - r) * 0.85;
          float wave2 = exp(-abs(r - fract(uTime * 0.45 + 0.5)) * 16.0) * (1.0 - r) * 0.65;
          // Counter-clockwise spinning golden hour & minute light hands!
          vec2 dMin = vec2(cos(uRewAngle), sin(uRewAngle));
          vec2 dHr  = vec2(cos(uRewAngle * 0.18 + 1.2), sin(uRewAngle * 0.18 + 1.2));
          float pMin = dot(q, dMin), perpMin = abs(q.x * (-dMin.y) + q.y * dMin.x);
          float pHr  = dot(q, dHr),  perpHr  = abs(q.x * (-dHr.y)  + q.y * dHr.x);
          float hMin = smoothstep(0.022, 0.005, perpMin) * step(0.0, pMin) * smoothstep(0.32, 0.28, pMin);
          float hHr  = smoothstep(0.030, 0.008, perpHr)  * step(0.0, pHr)  * smoothstep(0.22, 0.18, pHr);
          float core = exp(-r * r * 18.0) * 0.65;
          float glow = (dialRim * 1.1 + outerRune * 0.75 + wave1 + wave2 + (hMin + hHr) * 1.2 + core) * uMagic;
          if (glow < 0.015) discard;
          vec3 col = mix(vec3(0.98, 0.80, 0.38), vec3(0.76, 0.90, 1.0), r * 0.35);
          gl_FragColor = vec4(1.0 - exp(-col * 1.1), clamp(glow * 0.72, 0.0, 0.74));
        }
      `,
    });
    const dialPivot = new THREE.Object3D();
    dialPivot.position.set(DIAL_X - 1.4, DIAL_Y - 1.5, DIAL_Z);
    group.add(dialPivot);
    const dialHolder = new THREE.Object3D();
    dialHolder.rotation.x = Math.PI * 0.5; // Z-UP plane
    dialPivot.add(dialHolder);
    const dialMesh = new THREE.Mesh(new THREE.PlaneGeometry(46.0, 46.0), dialMat);
    dialMesh.frustumCulled = false;
    dialHolder.add(dialMesh);

    // 15d. Lazy-built Canon 3-Ring Hermione Time-Turner (0 KB download — built once on first visit!)
    const ttWorldPivot = new THREE.Object3D();
    ttWorldPivot.visible = false;
    group.add(ttWorldPivot);
    const ttYUp = new THREE.Object3D();
    ttYUp.rotation.x = Math.PI * 0.5; // maps Y-UP Time-Turner cleanly into Z-UP world!
    ttWorldPivot.add(ttYUp);

    let ttBuilt = false;
    let midPivot = null, innerPivot = null, haloMesh = null;

    function buildTimeTurnerOnce() {
      if (ttBuilt) return;
      ttBuilt = true;

      function createInscriptionTex() {
        const c = document.createElement('canvas');
        c.width = 2048; c.height = 160;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, c.height);
        g.addColorStop(0.0, '#6e501f'); g.addColorStop(0.16, '#dfb966');
        g.addColorStop(0.50, '#c89e46'); g.addColorStop(0.84, '#dfb966'); g.addColorStop(1.0, '#624518');
        ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = 'rgba(50,32,8,0.68)';
        ctx.fillRect(0, 14, c.width, 5); ctx.fillRect(0, c.height - 19, c.width, 5);
        const text = '✦  I MARK THE HOURS, EVERY ONE, NOR HAVE I YET OUTRUN THE SUN.   ✦   MY USE AND VALUE, UNTO YOU, ARE GAUGED BY WHAT YOU HAVE TO DO.  ';
        ctx.font = 'bold 31px "Georgia", "Times New Roman", serif';
        ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
        const scaleX = (c.width - 24) / ctx.measureText(text).width;
        ctx.save(); ctx.translate(12, c.height * 0.52); ctx.scale(scaleX, 1.0);
        ctx.fillStyle = 'rgba(255,240,190,0.5)'; ctx.fillText(text, 1.5, 2.0);
        ctx.fillStyle = '#332006'; ctx.fillText(text, 0, 0);
        ctx.restore();
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = 1000; // THREE.RepeatWrapping
        tex.needsUpdate = true;
        return tex;
      }

      function createRomanTex() {
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 128;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, c.height);
        g.addColorStop(0.0, '#725320'); g.addColorStop(0.20, '#e2be6c');
        g.addColorStop(0.50, '#c59a42'); g.addColorStop(0.80, '#e2be6c'); g.addColorStop(1.0, '#634619');
        ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = 'rgba(52,34,9,0.65)';
        ctx.fillRect(0, 12, c.width, 4); ctx.fillRect(0, c.height - 16, c.width, 4);
        const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
        ctx.font = 'bold 34px "Georgia", serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 12; i++) {
          const x = (i + 0.5) * (c.width / 12);
          ctx.fillStyle = 'rgba(255,240,185,0.48)'; ctx.fillText(nums[i], x + 1, c.height * 0.52 + 1.5);
          ctx.fillStyle = '#382207'; ctx.fillText(nums[i], x, c.height * 0.52);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = 1000;
        tex.needsUpdate = true;
        return tex;
      }

      function buildBandRingGeo(rIn, rOut, hD, segs) {
        const bev = Math.min((rOut - rIn) * 0.16, hD * 0.24);
        const pos = [], nor = [], uv = [], idx = [];
        let vc = 0;
        function strip(pA, pB, nA, nB, vA, vB, cwOff) {
          const base = vc;
          for (let s = 0; s <= segs; s++) {
            const uR = s / segs, a = uR * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            const uT = 1.0 - uR + cwOff;
            pos.push(ca * pA[0], sa * pA[0], pA[1], ca * pB[0], sa * pB[0], pB[1]);
            nor.push(ca * nA[0], sa * nA[0], nA[1], ca * nB[0], sa * nB[0], nB[1]);
            uv.push(uT, vA, uT, vB);
          }
          for (let s = 0; s < segs; s++) {
            const i0 = base + s * 2;
            idx.push(i0, i0 + 2, i0 + 3, i0, i0 + 3, i0 + 1);
          }
          vc += (segs + 1) * 2;
        }
        strip([rIn + bev, hD], [rOut - bev, hD], [0, 1], [0, 1], 0.04, 0.96, 0.25);
        strip([rOut - bev, -hD], [rIn + bev, -hD], [0, -1], [0, -1], 0.96, 0.04, 0.25);
        strip([rOut - bev, hD], [rOut, hD - bev], [0.7, 0.7], [1, 0], 0.02, 0.02, 0);
        strip([rOut, hD - bev], [rOut, -hD + bev], [1, 0], [1, 0], 0.02, 0.02, 0);
        strip([rOut, -hD + bev], [rOut - bev, -hD], [1, 0], [0.7, -0.7], 0.02, 0.02, 0);
        strip([rIn, -hD + bev], [rIn, hD - bev], [-1, 0], [-1, 0], 0.02, 0.02, 0);
        strip([rIn, hD - bev], [rIn + bev, hD], [-1, 0], [-0.7, 0.7], 0.02, 0.02, 0);
        strip([rIn + bev, -hD], [rIn, -hD + bev], [-0.7, -0.7], [-1, 0], 0.02, 0.02, 0);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        return geo;
      }

      function buildLatheY(prof, segs) {
        const pos = [], nor = [], uv = [], idx = [], N = prof.length;
        for (let j = 0; j < N; j++) {
          const [r, y] = prof[j];
          const p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(N - 1, j + 1)];
          let nr = p1[1] - p0[1], ny = -(p1[0] - p0[0]);
          const nl = Math.hypot(nr, ny) || 1; nr /= nl; ny /= nl;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs, a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            pos.push(ca * r, y, sa * r);
            nor.push(ca * nr, ny, sa * nr);
            uv.push(u, j / (N - 1));
          }
        }
        for (let j = 0; j < N - 1; j++) {
          for (let i = 0; i < segs; i++) {
            const a = j * (segs + 1) + i, b = a + segs + 1;
            idx.push(a, a + 1, b, b, a + 1, b + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        return geo;
      }

      function buildStar3D(rOut, rIn, depth) {
        const pos = [0, 0, depth, 0, 0, -depth], nor = [0, 0, 1, 0, 0, -1], uv = [0.5, 0.5, 0.5, 0.5], idx = [];
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 === 0 ? rOut : rIn;
          const x = Math.cos(a) * r, y = Math.sin(a) * r, l = Math.hypot(x, y) || 1;
          pos.push(x, y, depth * 0.25, x, y, -depth * 0.25);
          nor.push(x / l * 0.35, y / l * 0.35, 0.93, x / l * 0.35, y / l * 0.35, -0.93);
          uv.push(0.5, 0.5, 0.5, 0.5);
        }
        for (let i = 0; i < 10; i++) {
          const n = (i + 1) % 10, f0 = 2 + i * 2, f1 = 2 + n * 2, b0 = 3 + i * 2, b1 = 3 + n * 2;
          idx.push(0, f0, f1, 1, b1, b0, f0, b0, b1, f0, b1, f1);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        return geo;
      }

      function buildArcGeo(rArc, a0, a1, tubeR, segs) {
        const pos = [], nor = [], uv = [], idx = [], rS = 7;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs, a = a0 + (a1 - a0) * t, ca = Math.cos(a), sa = Math.sin(a);
          for (let j = 0; j <= rS; j++) {
            const b = (j / rS) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b), rr = rArc + cb * tubeR;
            pos.push(ca * rr, sa * rr, sb * tubeR);
            nor.push(ca * cb, sa * cb, sb);
            uv.push(t, j / rS);
          }
        }
        for (let i = 0; i < segs; i++) {
          for (let j = 0; j < rS; j++) {
            const a = i * (rS + 1) + j, b = a + rS + 1;
            idx.push(a, b, b + 1, a, b + 1, a + 1);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        geo.setIndex(idx);
        return geo;
      }

      // Moonlit Hogwarts night-blended antique gold shader (cool navy shadow rim + warm gold specular!)
      function makeGoldMat(tex) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uHasMap: { value: tex ? 1.0 : 0.0 },
            uTime: uniforms.clock,
            uMagic: ttMagicUniform,
            uFade: ttFadeUniform,
          },
          transparent: true, side: THREE.DoubleSide,
          vertexShader: `
            varying vec2 vUv; varying vec3 vN; varying vec3 vW;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vW = wp.xyz;
              vN = normalize(mat3(modelMatrix) * normal);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uMagic; uniform float uFade;
            varying vec2 vUv; varying vec3 vN; varying vec3 vW;
            void main() {
              if (uFade < 0.02) discard;
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vW);
              vec3 L1 = normalize(vec3(0.55, 0.70, 0.65));
              vec3 L2 = normalize(vec3(-0.65, -0.35, 0.55));
              vec3 base = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.80, 0.62, 0.26);
              float ndl1 = max(0.0, dot(N, L1));
              float ndl2 = max(0.0, dot(N, L2));
              float spec1 = pow(max(0.0, dot(N, normalize(V + L1))), 34.0);
              float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 2.6);
              // Blend naturally into Hogwarts blue-silver night light!
              vec3 nightAmb = vec3(0.18, 0.24, 0.36);
              vec3 col = base * (nightAmb + vec3(0.82, 0.72, 0.52) * ndl1 + vec3(0.28, 0.38, 0.54) * ndl2)
                       + vec3(1.0, 0.88, 0.56) * spec1 * (0.75 + 0.35 * uMagic)
                       + vec3(0.52, 0.72, 0.96) * fres * 0.36
                       + vec3(1.0, 0.80, 0.38) * fres * 0.32 * uMagic;
              gl_FragColor = vec4(1.0 - exp(-col * 1.05), clamp(uFade, 0.0, 0.96));
            }
          `,
        });
      }

      const outerMat = makeGoldMat(createInscriptionTex());
      const midMat   = makeGoldMat(createRomanTex());
      const goldMat  = makeGoldMat(null);

      // Outer Inscribed Ring + Top Bail + Side Knobs
      ttYUp.add(new THREE.Mesh(buildBandRingGeo(0.89, 1.05, 0.068, 84), outerMat));
      ttYUp.add(new THREE.Mesh(buildLatheY([[0.055, 1.02], [0.082, 1.07], [0.048, 1.13], [0.068, 1.17], [0.032, 1.21]], 18), goldMat));
      const bailLoop = new THREE.Mesh(buildBandRingGeo(0.085, 0.125, 0.022, 28), goldMat);
      bailLoop.position.set(0, 1.27, 0); bailLoop.rotation.y = Math.PI * 0.5;
      ttYUp.add(bailLoop);
      const knobGeo = buildLatheY([[0.045, 0], [0.072, 0.04], [0.085, 0.08], [0.062, 0.13], [0.025, 0.16], [0.0, 0.175]], 18);
      for (const side of [-1, 1]) {
        const kb = new THREE.Mesh(knobGeo, goldMat);
        kb.position.set(side * 1.02, 0, 0); kb.rotation.z = -side * Math.PI * 0.5;
        ttYUp.add(kb);
        const pin = new THREE.Mesh(buildLatheY([[0.024, 0], [0.024, 0.14]], 10), goldMat);
        pin.position.set(side * 0.94, 0, 0); pin.rotation.z = side * Math.PI * 0.5;
        ttYUp.add(pin);
      }

      // Middle Roman Ring
      midPivot = new THREE.Object3D();
      ttYUp.add(midPivot);
      midPivot.add(new THREE.Mesh(buildBandRingGeo(0.70, 0.83, 0.056, 76), midMat));
      for (const side of [-1, 1]) {
        const pin = new THREE.Mesh(buildLatheY([[0.022, 0], [0.022, 0.13]], 10), goldMat);
        pin.position.set(0, side * 0.62, 0);
        if (side < 0) pin.rotation.z = Math.PI;
        midPivot.add(pin);
      }

      // Inner Ring + Connected 5-Pointed Filigree Stars
      innerPivot = new THREE.Object3D();
      midPivot.add(innerPivot);
      innerPivot.add(new THREE.Mesh(buildBandRingGeo(0.55, 0.635, 0.052, 64), goldMat));
      const bigStarG = buildStar3D(0.112, 0.048, 0.024);
      const smStarG  = buildStar3D(0.068, 0.029, 0.019);
      for (const side of [-1, 1]) {
        const aM = side > 0 ? 0.0 : Math.PI;
        innerPivot.add(new THREE.Mesh(buildArcGeo(0.415, aM - 0.72, aM + 0.72, 0.014, 20), goldMat));
        const s0 = new THREE.Mesh(bigStarG, goldMat); s0.position.set(side * 0.415, 0, 0); innerPivot.add(s0);
        const s1 = new THREE.Mesh(smStarG, goldMat);  s1.position.set(Math.cos(aM + 0.54) * 0.415, Math.sin(aM + 0.54) * 0.415, 0); innerPivot.add(s1);
        const s2 = new THREE.Mesh(smStarG, goldMat);  s2.position.set(Math.cos(aM - 0.54) * 0.415, Math.sin(aM - 0.54) * 0.415, 0); innerPivot.add(s2);
        for (const da of [-0.66, 0.0, 0.66]) {
          const ang = aM + da;
          const st = new THREE.Mesh(buildLatheY([[0.014, 0], [0.014, 0.16]], 8), goldMat);
          st.position.set(Math.cos(ang) * 0.41, Math.sin(ang) * 0.41, 0);
          st.rotation.z = ang - Math.PI * 0.5;
          innerPivot.add(st);
        }
      }

      // Central Blown-Glass Hourglass + Fine Sparkling Golden Quartz Sand
      const capProf = [[0.0, 0.48], [0.055, 0.47], [0.16, 0.43], [0.22, 0.39], [0.21, 0.36], [0.16, 0.35]];
      const topC = new THREE.Mesh(buildLatheY(capProf, 24), goldMat);
      innerPivot.add(topC);
      const botC = new THREE.Mesh(buildLatheY(capProf, 24), goldMat); botC.scale.y = -1;
      innerPivot.add(botC);
      const rodG = buildLatheY([[0.013, -0.37], [0.013, 0.37]], 8);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const rd = new THREE.Mesh(rodG, goldMat); rd.position.set(Math.cos(a) * 0.195, 0, Math.sin(a) * 0.195);
        innerPivot.add(rd);
      }

      const glassProf = [
        [0.145, -0.35], [0.165, -0.28], [0.158, -0.18], [0.105, -0.09],
        [0.026, -0.02], [0.020, 0.0], [0.026, 0.02],
        [0.105, 0.09], [0.158, 0.18], [0.165, 0.28], [0.145, 0.35],
      ];
      const glassMat = new THREE.ShaderMaterial({
        uniforms: { uMagic: ttMagicUniform, uFade: ttFadeUniform },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
        fragmentShader: `
          uniform float uMagic; uniform float uFade; varying vec3 vN; varying vec3 vW;
          void main() {
            if (uFade < 0.02) discard;
            vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
            float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 2.3);
            float spec = pow(max(0.0, dot(N, normalize(V + normalize(vec3(0.5,0.6,0.8))))), 42.0);
            vec3 col = mix(vec3(0.74, 0.88, 1.0), vec3(1.0, 0.90, 0.66), 0.38 + 0.42 * uMagic) * (0.28 + fres * 0.85) + vec3(1.0, 0.98, 0.92) * spec;
            gl_FragColor = vec4(1.0 - exp(-col * 1.1), clamp((0.12 + fres * 0.54 + spec * 0.42) * uFade, 0.0, 0.78));
          }
        `,
      });
      const glassM = new THREE.Mesh(buildLatheY(glassProf, 30), glassMat); glassM.renderOrder = 12;
      innerPivot.add(glassM);

      const sandProf = [
        [0.0, -0.335], [0.135, -0.33], [0.145, -0.25], [0.125, -0.15],
        [0.016, -0.02], [0.014, 0.0], [0.016, 0.02],
        [0.125, 0.15], [0.145, 0.25], [0.135, 0.33], [0.0, 0.335],
      ];
      const sandMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.clock, uMagic: ttMagicUniform, uSand: ttSandUniform, uFade: ttFadeUniform },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vPos; varying vec3 vN; void main(){ vPos=position; vN=normalize(normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uMagic; uniform float uSand; uniform float uFade;
          varying vec3 vPos; varying vec3 vN;
          void main() {
            if (uFade < 0.02) discard;
            float y = vPos.y;
            bool inTop = (y > 0.015) && (y < 0.04 + uSand * 0.28);
            bool inBot = (y < -0.015) && (y > -0.34) && (y < -0.34 + (1.05 - uSand) * 0.29);
            bool inStream = length(vPos.xz) < 0.022 && abs(y) < 0.30;
            if (!inTop && !inBot && !inStream) discard;
            float grain = fract(sin(dot(floor(vPos.xy * 110.0 + vPos.z * 90.0), vec2(12.9898, 78.233))) * 43758.5453);
            float tw = pow(grain, 6.0) * (0.55 + 0.45 * sin(uTime * 7.0 + grain * 40.0));
            float shade = 0.70 + 0.30 * max(0.0, dot(normalize(vN), normalize(vec3(0.4, 0.6, 0.7))));
            vec3 col = mix(vec3(0.90, 0.76, 0.44), vec3(1.0, 0.96, 0.84), 0.38 + tw * 0.62 + 0.25 * uMagic) * shade;
            gl_FragColor = vec4(1.0 - exp(-col * 1.18), (inStream ? 0.85 : 0.94) * uFade);
          }
        `,
      });
      const sandM = new THREE.Mesh(buildLatheY(sandProf, 24), sandMat); sandM.renderOrder = 11;
      innerPivot.add(sandM);

      // Soft Antique-Gold Time Ripple Halo behind foreground Time-Turner
      const haloMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.clock, uMagic: ttMagicUniform, uFade: ttFadeUniform },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uMagic; uniform float uFade; varying vec2 vUv;
          void main() {
            if (uFade < 0.02) discard;
            vec2 q = (vUv - 0.5) * 2.0;
            float r = length(q);
            if (r > 1.0) discard;
            float a = atan(q.y, q.x);
            float r1 = exp(-abs(r - 0.52) * 24.0);
            float r2 = exp(-abs(r - 0.76) * 22.0) * (0.45 + 0.55 * sin(a * 12.0 + uTime * 2.8));
            float wv = exp(-abs(r - fract(uTime * 0.48)) * 16.0) * (1.0 - r);
            float g = (exp(-r * r * 5.0) * 0.22 + r1 * 0.42 + r2 * 0.38 + wv * 0.55) * uMagic * uFade;
            if (g < 0.01) discard;
            vec3 col = mix(vec3(0.98, 0.80, 0.40), vec3(0.74, 0.88, 1.0), r * 0.38);
            gl_FragColor = vec4(1.0 - exp(-col * 1.08), clamp(g * 0.65, 0.0, 0.65));
          }
        `,
      });
      haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), haloMat);
      haloMesh.position.z = -0.22;
      ttYUp.add(haloMesh);
    }

    let lastClock = -1;
    let snowClockVal = 0.0;
    let revAge = -1; // -1 = idle; [0..9.2s] = Freeze (1.1s) -> Reverse (6.4s) -> Settle (1.7s)
    let midRotX = 0.25, innerRotY = 0.35;
    let dialRewAngle = 1.1;
    let anchorPos = new THREE.Vector3();
    let anchorYaw = 0;

    return {
      group,
      isNear(camPos) {
        // Covers the Clock Tower overlook (-251, -406, 125), the covered wooden bridge, and Clock Tower courtyard!
        const dSpawn = Math.hypot(camPos.x - SPAWN_X, camPos.y - SPAWN_Y);
        const dDial  = Math.hypot(camPos.x - DIAL_X, camPos.y - DIAL_Y);
        return (dSpawn < 115 && camPos.z > 65) || (dDial < 145 && camPos.z > 55 && camPos.y < -125);
      },
      triggerTimeTurn(clock, camPos, camForward) {
        buildTimeTurnerOnce();
        revAge = 0.0;
        // Anchor the Time-Turner cleanly in world space ~3.6m ahead & slightly left of player
        // so it balances the wand on the right and frames the Clock Tower in center-right!
        const fx = camForward ? camForward.x : 0.581;
        const fy = camForward ? camForward.y : 0.814;
        const fz = camForward ? camForward.z : -0.093;
        const fLen = Math.hypot(fx, fy) || 1;
        const ux = fx / fLen, uy = fy / fLen;
        // Player's LEFT vector in Z-UP is (-uy, ux, 0)
        const lx = -uy, ly = ux;
        anchorPos.set(
          camPos.x + ux * 3.75 + lx * 1.08,
          camPos.y + uy * 3.75 + ly * 1.08,
          camPos.z + fz * 3.75 - 0.06
        );
        // Face smoothly toward the player (in Z-UP with rotX=+PI/2, +Z maps to -Y -> rotZ = atan2(toCamX, -toCamY))
        anchorYaw = Math.atan2(camPos.x - anchorPos.x, -(camPos.y - anchorPos.y));
        ttWorldPivot.position.copy(anchorPos);
        ttWorldPivot.rotation.set(0, 0, anchorYaw);
        ttWorldPivot.visible = true;
      },
      update(clock, camPos, camForward, reflecting, enabled) {
        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        const near = enabled && this.isNear(camPos);
        group.visible = !reflecting && near;

        // Compute reversible snowClock (runs normally everywhere else; freezes & reverses during Time-Turner!)
        let timeScale = 1.0;
        let magicTarget = 0.0;
        let fadeTarget = 0.0;

        if (enabled && revAge >= 0) {
          revAge += dt;
          if (revAge < 1.1) {
            // Phase 1: Materialize & Time Freeze (snow decelerates to 0 in mid-air!)
            const u = revAge / 1.1;
            timeScale = Math.max(0.0, 1.0 - u * 1.15);
            magicTarget = u * 0.75;
            fadeTarget = Math.min(1.0, u * 1.35);
          } else if (revAge < 7.5) {
            // Phase 2: Full Time Reversal! Snow flows UPWARD, Time-Turner spins 3 turns, Clock Dial rewinds!
            const u = (revAge - 1.1) / 6.4;
            const env = Math.sin(u * Math.PI);
            timeScale = -2.6 * (0.38 + 0.62 * env);
            magicTarget = 1.0;
            fadeTarget = 1.0;
            midRotX      += dt * (4.8 * (0.4 + 0.6 * env));
            innerRotY    -= dt * (6.4 * (0.4 + 0.6 * env));
            dialRewAngle += dt * (5.2 * (0.35 + 0.65 * env)); // Counter-clockwise fast rewind!
            ttSandUniform.value = 0.24 + 0.64 * u;
          } else if (revAge < 9.2) {
            // Phase 3: Smooth settle back to present & dissolve into golden dust
            const u = (revAge - 7.5) / 1.7;
            timeScale = -0.5 * (1.0 - u) + 1.0 * u;
            magicTarget = 1.0 - u;
            fadeTarget = 1.0 - u;
            midRotX   += dt * 0.6 * (1.0 - u);
            innerRotY -= dt * 0.9 * (1.0 - u);
          } else {
            revAge = -1;
          }
        }

        snowClockVal += dt * timeScale;
        snowClockUniform.value = snowClockVal;

        if (!near) {
          ttWorldPivot.visible = false;
          return false;
        }

        ttMagicUniform.value += (magicTarget - ttMagicUniform.value) * Math.min(1.0, dt * 4.5);
        ttFadeUniform.value  += (fadeTarget  - ttFadeUniform.value)  * Math.min(1.0, dt * 5.0);
        dialUniforms.uRewAngle.value = dialRewAngle;

        // Orient distant Clock Tower dial resonance ring smoothly toward camera
        dialPivot.visible = ttMagicUniform.value > 0.015;
        if (dialPivot.visible) {
          dialPivot.rotation.z = Math.atan2(camPos.x - dialPivot.position.x, -(camPos.y - dialPivot.position.y));
        }

        // Update foreground 24K antique-gold Time-Turner
        const showTT = ttBuilt && ttFadeUniform.value > 0.015;
        ttWorldPivot.visible = showTT;
        if (showTT) {
          const sc = 0.42 * (0.72 + 0.28 * ttFadeUniform.value);
          ttWorldPivot.scale.setScalar(sc);
          ttWorldPivot.position.set(
            anchorPos.x,
            anchorPos.y,
            anchorPos.z + Math.sin(clock * 1.6) * 0.055
          );
          ttWorldPivot.rotation.z = anchorYaw + Math.sin(clock * 0.6) * 0.14;
          if (midPivot) midPivot.rotation.x = midRotX;
          if (innerPivot) innerPivot.rotation.y = innerRotY;
        }

        return true;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 15. 魔法史讲堂 · 宾斯教授与自动羽毛笔 (Professor Binns + Auto-Writing Quills + K Revelio Scroll)
  //     Place 9 default camera: (-80.59, 76.47, 57.75), yaw=118° ESE, aisle floor Z=56.02, 4 desk tops Z=57.07
  // ---------------------------------------------------------------------------
  function createHistoryClassroomEasterEgg(THREE, scene, uniforms) {
    const OX = -80.59, OY = 76.47, OZ = 56.02;
    const YAW = (118.0 * Math.PI) / 180.0;
    const FX = Math.sin(YAW), FY = Math.cos(YAW);   // forward down aisle
    const RX = FY, RY = -FX;                        // right perpendicular in Z-up

    // Outer orthonormal Y-UP-in-Z-UP classroom frame:
    //   +X_local = classroom right, +Y_local = world +Z (UP), +Z_local = toward camera (-forward)
    //   So local (v, z - 56.02, -u) maps directly to world (OX + u*FX + v*RX, OY + u*FY + v*RY, z)!
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_HistoryClassroom';
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(RX, RY, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(-FX, -FY, 0)
    );
    group.position.set(OX, OY, OZ);
    group.quaternion.setFromRotationMatrix(basis);
    group.visible = false;
    scene.add(group);

    let built = false;
    let binnsRoot = null, lectGroup = null, flipPivot = null, flipPage = null;
    let mPos = null, mSeed = null, mPosAttr = null;
    const MOTE_N = 48;
    const quillSets = [];

    const binnsUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0.0 },
      uTime: uniforms.clock,
      uBoost: { value: 0.0 },
      uFade: { value: 1.0 },
    };
    const scrollUniforms = {
      uMap: { value: null },
      uOpen: { value: 0.0 },
      uTime: uniforms.clock,
    };

    const REVELIO_QUOTES = [
      '✦ Revelio · 宾斯教授停下念稿：「……关于霍格沃茨四巨头与斯莱特林密室，那不过是一个流传千年的传说……」',
      '✦ Revelio · 魔法史年表卷轴在半空展开！四张课桌上的自动羽毛笔纷纷加速速记！',
    ];
    const DRONE_QUOTES = [
      '✦ 魔法史讲堂 · 宾斯教授正飘在过道前低头念稿：「……1612 年的妖精叛乱，总部设在霍格莫德的猪头酒吧……」',
      '✦ 魔法史讲堂 · 宾斯教授缓缓念着讲义：「……国际巫师联合会于 1689 年正式签署了《保密法》……」',
    ];
    let quoteIdx = 0;
    let revelioUntil = -10;
    let lastDroneToast = -100;
    let lastClock = -1;

    function buildGhostReliefGeo(w, h, segX, segY) {
      const geo = new THREE.PlaneGeometry(w, h, segX, segY);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const nx = x / (w * 0.5), ny = y / (h * 0.5);
        const cylZ = -(nx * nx) * 0.16;
        const chest = Math.exp(-((nx * nx) * 2.8 + Math.pow((ny + 0.18) * 1.9, 2.0))) * 0.13;
        const head  = Math.exp(-((nx * nx) * 6.5 + Math.pow((ny - 0.25) * 3.0, 2.0))) * 0.12;
        pos.setZ(i, cylZ + chest + head);
      }
      geo.computeVertexNormals();
      return geo;
    }

    function makeLecturePageTex(side) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 320;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 256, 0);
      gr.addColorStop(0, side === 0 ? '#d8c59d' : '#b79b6a');
      gr.addColorStop(0.5, '#e8d7b2');
      gr.addColorStop(1, side === 0 ? '#b79b6a' : '#d8c59d');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 320);
      g.strokeStyle = 'rgba(115,78,34,0.48)'; g.lineWidth = 3; g.strokeRect(12, 12, 232, 296);
      g.fillStyle = '#382412';
      g.font = 'bold 17px Georgia';
      const lines = side === 0
        ? ['History of Magic', '— Ch. XIV —', '1612 Goblin', 'Rebellion at', 'Hogsmeade...', 'Emeric the Evil', 'Uric the Oddball']
        : ['1689 Statute of', 'Secrecy Signed', 'International', 'Confederation', 'of Wizards...', 'c. 990 Hogwarts', 'Founding Notes'];
      lines.forEach((ln, i) => {
        if (i === 2) g.font = 'italic 15px Georgia';
        g.fillText(ln, 24, 48 + i * 34);
      });
      const t = new THREE.CanvasTexture(c);
      return t;
    }

    function makeHingedPageGeo(w, h, dir) {
      const g = new THREE.PlaneGeometry(w, h, 10, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = (p.getX(i) / w) + 0.5;
        const x = dir < 0 ? (u - 1.0) * w : u * w;
        const arch = Math.sin(u * Math.PI) * 0.018;
        p.setX(i, x);
        p.setZ(i, arch);
      }
      g.computeVertexNormals();
      return g;
    }

    function makeFeatherTex(tint) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 128, 256);
      for (let y = 12; y < 238; y++) {
        const t = (y - 12) / 226;
        const wL = Math.sin(Math.pow(t, 0.78) * Math.PI) * 46;
        const wR = Math.sin(Math.pow(t, 0.82) * Math.PI) * 34;
        const notchL = (Math.abs(t - 0.34) < 0.022 || Math.abs(t - 0.68) < 0.018) ? 0.45 : 1.0;
        const notchR = (Math.abs(t - 0.52) < 0.020) ? 0.42 : 1.0;
        const alpha = 0.84 + 0.16 * Math.sin(y * 1.4);
        g.strokeStyle = tint === 'crimson'
          ? `rgba(${198 - t * 38}, ${142 - t * 48}, ${112 - t * 38}, ${alpha})`
          : `rgba(${238 - t * 24}, ${224 - t * 28}, ${196 - t * 30}, ${alpha})`;
        g.lineWidth = 1.45;
        g.beginPath();
        g.moveTo(64, y); g.lineTo(64 - wL * notchL, y - 5);
        g.moveTo(64, y); g.lineTo(64 + wR * notchR, y - 4);
        g.stroke();
      }
      g.strokeStyle = '#efe2c6'; g.lineWidth = 3.2;
      g.beginPath(); g.moveTo(64, 14); g.lineTo(64, 248); g.stroke();
      const tex = new THREE.CanvasTexture(c);
      return tex;
    }

    function makeParchmentCanvas() {
      const c = document.createElement('canvas'); c.width = 512; c.height = 384;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(256, 192, 40, 256, 192, 290);
      grad.addColorStop(0, '#dfc79a'); grad.addColorStop(1, '#b89866');
      g.fillStyle = grad; g.fillRect(0, 0, 512, 384);
      g.strokeStyle = 'rgba(105,70,34,0.45)'; g.lineWidth = 4; g.strokeRect(16, 16, 480, 352);
      g.fillStyle = '#382412'; g.font = 'bold 24px Georgia';
      g.fillText('History of Magic — Notes', 40, 56);
      const tex = new THREE.CanvasTexture(c);
      return { canvas: c, ctx: g, tex };
    }

    function buildTimelineScrollTex() {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 420;
      const g = c.getContext('2d');
      g.clearRect(0, 0, 1024, 420);
      const bg = g.createLinearGradient(0, 0, 1024, 0);
      bg.addColorStop(0, 'rgba(210,165,85,0.0)');
      bg.addColorStop(0.10, 'rgba(225,185,105,0.22)');
      bg.addColorStop(0.50, 'rgba(245,212,138,0.28)');
      bg.addColorStop(0.90, 'rgba(225,185,105,0.22)');
      bg.addColorStop(1, 'rgba(210,165,85,0.0)');
      g.fillStyle = bg; g.fillRect(0, 28, 1024, 364);

      g.strokeStyle = 'rgba(255,224,148,0.88)'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(64, 44); g.lineTo(960, 44); g.moveTo(64, 376); g.lineTo(960, 376); g.stroke();
      g.strokeStyle = 'rgba(255,224,148,0.42)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(86, 54); g.lineTo(938, 54); g.moveTo(86, 366); g.lineTo(938, 366); g.stroke();

      g.fillStyle = '#ffebb8'; g.textAlign = 'center';
      g.font = 'bold 30px Georgia, serif';
      g.fillText('✦  CHRONICLES OF HOGWARTS · 魔法史年表  ✦', 512, 102);

      g.strokeStyle = 'rgba(255,232,168,0.92)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(110, 218); g.lineTo(914, 218); g.stroke();

      const milestones = [
        { x: 180, yr: 'c. 990',  zh: '霍格沃茨建校', en: 'Four Founders' },
        { x: 400, yr: '1612',    zh: '妖精叛乱',     en: 'Goblin Rebellion' },
        { x: 620, yr: '1689',    zh: '国际保密法',   en: 'Statute of Secrecy' },
        { x: 840, yr: '密室传说', zh: '斯莱特林密室', en: 'Chamber of Secrets' },
      ];
      for (const m of milestones) {
        g.fillStyle = '#fff2c6';
        g.beginPath(); g.moveTo(m.x, 204); g.lineTo(m.x + 12, 218); g.lineTo(m.x, 232); g.lineTo(m.x - 12, 218); g.closePath(); g.fill();
        g.font = 'bold 26px Georgia, serif'; g.fillStyle = '#ffe29c';
        g.fillText(m.yr, m.x, 182);
        g.font = 'bold 22px "Noto Serif SC", Georgia, serif'; g.fillStyle = '#fff5dc';
        g.fillText(m.zh, m.x, 272);
        g.font = 'italic 16px Georgia, serif'; g.fillStyle = 'rgba(255,234,185,0.82)';
        g.fillText(m.en, m.x, 300);
      }
      const tex = new THREE.CanvasTexture(c);
      return tex;
    }

    function makeBoxGeo(w, h, d) {
      const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
      const faces = [
        { n: [ 0, 0, 1], c: [[-hw,-hh, hd],[ hw,-hh, hd],[ hw, hh, hd],[-hw, hh, hd]] },
        { n: [ 0, 0,-1], c: [[ hw,-hh,-hd],[-hw,-hh,-hd],[-hw, hh,-hd],[ hw, hh,-hd]] },
        { n: [ 0, 1, 0], c: [[-hw, hh, hd],[ hw, hh, hd],[ hw, hh,-hd],[-hw, hh,-hd]] },
        { n: [ 0,-1, 0], c: [[-hw,-hh,-hd],[ hw,-hh,-hd],[ hw,-hh, hd],[-hw,-hh, hd]] },
        { n: [ 1, 0, 0], c: [[ hw,-hh, hd],[ hw,-hh,-hd],[ hw, hh,-hd],[ hw, hh, hd]] },
        { n: [-1, 0, 0], c: [[-hw,-hh,-hd],[-hw,-hh, hd],[-hw, hh, hd],[-hw, hh,-hd]] },
      ];
      const pos = [], norm = [], idx = [];
      for (let f = 0; f < 6; f++) {
        const b = f * 4;
        for (const v of faces[f].c) { pos.push(v[0], v[1], v[2]); norm.push(faces[f].n[0], faces[f].n[1], faces[f].n[2]); }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setIndex(idx);
      return g;
    }

    function makeCurvedShaftGeo() {
      const segs = 14, radSegs = 6, r = 0.0042;
      const pos = [], norm = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const cx = 0.11 * t * t;
        const cy = 0.04 + 0.34 * t;
        const cz = -0.035 * t * t;
        for (let j = 0; j < radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          const nx = Math.cos(a), nz = Math.sin(a);
          pos.push(cx + nx * r, cy, cz + nz * r);
          norm.push(nx, 0.15, nz);
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radSegs; j++) {
          const a = i * radSegs + j;
          const b = i * radSegs + ((j + 1) % radSegs);
          const c = (i + 1) * radSegs + j;
          const d = (i + 1) * radSegs + ((j + 1) % radSegs);
          idx.push(a, b, d, a, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      g.setIndex(idx);
      return g;
    }

    function makeSolidMat(hex, opts = {}) {
      const col = new THREE.Color(hex);
      const uOpacity = { value: opts.opacity !== undefined ? opts.opacity : 1.0 };
      const mat = new THREE.ShaderMaterial({
        uniforms: { uCol: { value: col }, uOp: uOpacity },
        transparent: Boolean(opts.transparent || opts.additive),
        depthWrite: !opts.additive,
        blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uCol; uniform float uOp; varying vec3 vN; void main(){ float l = 0.72 + 0.28 * abs(vN.y); gl_FragColor = vec4(uCol * l, uOp); }`,
      });
      mat._uOp = uOpacity;
      return mat;
    }

    function makeTexMat(tex, opts = {}) {
      return new THREE.ShaderMaterial({
        uniforms: { uMap: { value: tex } },
        transparent: Boolean(opts.alphaTest),
        side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform sampler2D uMap; varying vec2 vUv; void main(){ vec4 t = texture2D(uMap, vUv); ${opts.alphaTest ? 'if (t.a < 0.14) discard;' : ''} gl_FragColor = vec4(t.rgb, t.a); }`,
      });
    }

    function ensureAssets() {
      if (built) return;
      built = true;
      const rand = mulberry32(16120901);

      // 15a. Full-Body Professor Cuthbert Binns (sharp hi-res Hogwarts Legacy ghost)
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        binnsUniforms.uMap.value = tex;
        binnsUniforms.uHasMap.value = 1.0;
      };
      img.src = 'assets/binns-ghost.webp?v=sharp2';

      const binnsMat = new THREE.ShaderMaterial({
        uniforms: binnsUniforms,
        transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv; varying vec3 vN; varying vec3 vW;
          void main() {
            vUv = uv;
            vec3 p = position;
            float wave = smoothstep(0.62, 0.04, uv.y) * 0.042;
            p.z += sin(uv.y * 5.0 - uTime * 2.0 + uv.x * 2.8) * wave;
            p.x += sin(uv.y * 3.2 - uTime * 1.4) * wave * 0.35;
            vec4 wp = modelMatrix * vec4(p, 1.0);
            vW = wp.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uHasMap; uniform float uTime; uniform float uBoost; uniform float uFade;
          varying vec2 vUv; varying vec3 vN; varying vec3 vW;
          void main() {
            if (uHasMap < 0.5 || uFade < 0.02) discard;
            vec4 tex = texture2D(uMap, vUv);
            float mask = smoothstep(0.08, 0.32, tex.a);
            if (mask < 0.01) discard;
            vec3 N = normalize(vN);
            vec3 V = normalize(cameraPosition - vW);
            float fres = pow(1.0 - max(0.0, abs(dot(N, V))), 1.9);
            float wisp = 0.90 + 0.10 * sin(vUv.y * 14.0 - uTime * 2.1 + vUv.x * 5.0);
            float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
            vec3 col = tex.rgb * (1.28 * wisp) + vec3(0.68, 0.86, 1.0) * (fres * 0.36 + uBoost * 0.22);
            float hemWisp = smoothstep(0.01, 0.15, vUv.y + sin(vUv.x * 11.0 + uTime * 1.4) * 0.018);
            float sheer = mix(0.54, 0.90, smoothstep(0.15, 0.85, lum) * 0.72 + fres * 0.28);
            float alpha = clamp(mask * tex.a * sheer * hemWisp * uFade, 0.0, 0.90);
            if (alpha < 0.015) discard;
            gl_FragColor = vec4(1.0 - exp(-col * 1.12), alpha);
          }
        `,
      });

      binnsRoot = new THREE.Object3D();
      binnsRoot.position.set(-0.22, 1.38, -5.95);
      group.add(binnsRoot);

      // World scale in Place 9 is ~1.16x (desks are 1.05m above aisle floor), so 2.35m card matches a real standing professor!
      const binnsGeo = buildGhostReliefGeo(1.42, 2.35, 20, 28);
      const binnsMesh = new THREE.Mesh(binnsGeo, binnsMat);
      binnsMesh.renderOrder = 10;
      binnsMesh.frustumCulled = false;
      binnsRoot.add(binnsMesh);

      const auraMat = new THREE.ShaderMaterial({
        uniforms: { uTime: uniforms.clock, uFade: binnsUniforms.uFade, uBoost: binnsUniforms.uBoost },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform float uTime; uniform float uFade; uniform float uBoost; varying vec2 vUv;
          void main() {
            vec2 q = (vUv - vec2(0.5, 0.46)) * vec2(1.45, 1.05);
            float r = length(q);
            float mist = exp(-r * r * 5.8) * (0.85 + 0.15 * sin(vUv.y * 8.0 - uTime * 1.6));
            float a = mist * (0.14 + 0.09 * uBoost) * uFade;
            if (a < 0.005) discard;
            gl_FragColor = vec4(0.58, 0.82, 1.0, a);
          }
        `,
      });
      const binnsAura = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.52), auraMat);
      binnsAura.position.set(0, -0.04, -0.14);
      binnsAura.renderOrder = 8;
      binnsRoot.add(binnsAura);

      // 15b. Side-Floating Hinged 3D Leather-Bound Open Lecture Book (warm candlelit ShaderMaterials)
      lectGroup = new THREE.Object3D();
      lectGroup.position.set(0.84, 0.22, 0.24);
      lectGroup.scale.setScalar(1.15);
      lectGroup.rotation.set(0.46, -0.36, 0.05);
      binnsRoot.add(lectGroup);

      const coverMat = makeSolidMat(0x522c1e);
      const pageEdgeMat = makeSolidMat(0xcab48a);
      const goldTrimMat = makeSolidMat(0xd4a852);
      const pageMatL = makeTexMat(makeLecturePageTex(0), { doubleSide: true });
      const pageMatR = makeTexMat(makeLecturePageTex(1), { doubleSide: true });

      const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.305, 10), coverMat);
      spine.position.set(0, 0, -0.010); lectGroup.add(spine);
      const spineGutter = new THREE.Mesh(makeBoxGeo(0.024, 0.282, 0.022), pageEdgeMat);
      spineGutter.position.set(0, 0, 0.004); lectGroup.add(spineGutter);

      const leftWing = new THREE.Object3D(); leftWing.rotation.y = 0.24; lectGroup.add(leftWing);
      const covL = new THREE.Mesh(makeBoxGeo(0.225, 0.305, 0.010), coverMat);
      covL.position.set(-0.112, 0, -0.008); leftWing.add(covL);
      const blkL = new THREE.Mesh(makeBoxGeo(0.210, 0.282, 0.018), pageEdgeMat);
      blkL.position.set(-0.105, 0, 0.006); leftWing.add(blkL);
      const pageL = new THREE.Mesh(makeHingedPageGeo(0.210, 0.282, -1), pageMatL);
      pageL.position.set(0, 0, 0.016); leftWing.add(pageL);
      const claspL = new THREE.Mesh(makeBoxGeo(0.024, 0.024, 0.013), goldTrimMat);
      claspL.position.set(-0.212, 0.140, -0.006); leftWing.add(claspL);

      const rightWing = new THREE.Object3D(); rightWing.rotation.y = -0.24; lectGroup.add(rightWing);
      const covR = new THREE.Mesh(makeBoxGeo(0.225, 0.305, 0.010), coverMat);
      covR.position.set(0.112, 0, -0.008); rightWing.add(covR);
      const blkR = new THREE.Mesh(makeBoxGeo(0.210, 0.282, 0.018), pageEdgeMat);
      blkR.position.set(0.105, 0, 0.006); rightWing.add(blkR);
      const pageR = new THREE.Mesh(makeHingedPageGeo(0.210, 0.282, 1), pageMatR);
      pageR.position.set(0, 0, 0.016); rightWing.add(pageR);
      const claspR = new THREE.Mesh(makeBoxGeo(0.024, 0.024, 0.013), goldTrimMat);
      claspR.position.set(0.212, 0.140, -0.006); rightWing.add(claspR);

      flipPivot = new THREE.Object3D();
      flipPivot.position.set(0, 0, 0.018);
      lectGroup.add(flipPivot);
      flipPage = new THREE.Mesh(makeHingedPageGeo(0.206, 0.278, 1), pageMatR);
      flipPivot.add(flipPage);

      // 15c. 48 fine pearlescent ectoplasm mist motes around Binns's lower robes
      mPos = new Float32Array(MOTE_N * 3);
      mSeed = new Float32Array(MOTE_N * 3);
      for (let i = 0; i < MOTE_N; i++) {
        mSeed[i * 3] = rand() * Math.PI * 2;
        mSeed[i * 3 + 1] = 0.25 + rand() * 0.75;
        mSeed[i * 3 + 2] = rand();
      }
      const mGeo = new THREE.BufferGeometry();
      mPosAttr = new THREE.BufferAttribute(mPos, 3);
      mGeo.setAttribute('position', mPosAttr);
      const mMat = new THREE.ShaderMaterial({
        uniforms: { uFade: binnsUniforms.uFade, uBoost: binnsUniforms.uBoost },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(15.0 / max(0.5, -mv.z), 1.8, 8.5);
          }
        `,
        fragmentShader: `
          uniform float uFade; uniform float uBoost;
          void main() {
            float r = length(gl_PointCoord - 0.5);
            float a = exp(-r * r * 18.0) * (0.34 + 0.22 * uBoost) * uFade;
            if (a < 0.01) discard;
            gl_FragColor = vec4(0.70, 0.88, 1.0, a);
          }
        `,
      });
      const motePts = new THREE.Points(mGeo, mMat);
      motePts.frustumCulled = false;
      binnsRoot.add(motePts);

      // 15d. 4 Auto-Writing Quills + Vintage Inkwells + Curled Parchments on the 4 REAL Stone Desk Tops (Z=57.07 -> local y=1.052)
      const featherIvory = makeFeatherTex('ivory');
      const featherCrimson = makeFeatherTex('crimson');
      const glassMat = makeSolidMat(0x1c424a, { transparent: true, opacity: 0.90 });
      const brassMat = makeSolidMat(0xd9ad57);
      const shaftMat = makeSolidMat(0xefe0c2);
      const inkPoolMat = makeSolidMat(0x0b1224);
      const shaftGeo = makeCurvedShaftGeo();
      const nibGeo = new THREE.CylinderGeometry(0.008, 0.001, 0.048, 8);
      const bottleGeo = new THREE.CylinderGeometry(0.036, 0.046, 0.068, 8);
      const collarGeo = new THREE.CylinderGeometry(0.024, 0.028, 0.022, 10);
      const inkPoolGeo = new THREE.CylinderGeometry(0.020, 0.020, 0.003, 10);
      const sparkGeo = new THREE.SphereGeometry(0.013, 8, 8);

      const DESK_SLOTS = [
        { x: -3.02, y: 1.052, z: -3.55, rotY:  0.10, phase: 0.0, tint: 'ivory'   }, // Front-Left desk (clear of red book)
        { x: -2.28, y: 1.052, z: -6.48, rotY: -0.08, phase: 1.8, tint: 'crimson' }, // Back-Left desk
        { x:  2.02, y: 1.052, z: -3.42, rotY: -0.10, phase: 3.2, tint: 'ivory'   }, // Front-Right desk
        { x:  1.96, y: 1.052, z: -6.35, rotY:  0.12, phase: 4.7, tint: 'crimson' }, // Back-Right desk
      ];

      for (const slot of DESK_SLOTS) {
        const qRoot = new THREE.Object3D();
        qRoot.position.set(slot.x, slot.y, slot.z);
        qRoot.rotation.y = slot.rotY;
        group.add(qRoot);

        const pObj = makeParchmentCanvas();
        const pGeo = new THREE.PlaneGeometry(0.46, 0.34, 8, 5);
        const pp = pGeo.attributes.position;
        for (let i = 0; i < pp.count; i++) {
          const px = pp.getX(i), py = pp.getY(i);
          const curl = (Math.abs(px) > 0.16 ? Math.pow((Math.abs(px) - 0.16) / 0.07, 2) * 0.011 : 0)
                     + (Math.abs(py) > 0.12 ? Math.pow((Math.abs(py) - 0.12) / 0.05, 2) * 0.009 : 0);
          pp.setZ(i, curl);
        }
        pGeo.computeVertexNormals();
        const parch = new THREE.Mesh(pGeo, makeTexMat(pObj.tex, { doubleSide: true }));
        parch.rotation.x = -Math.PI / 2;
        parch.position.y = 0.006;
        qRoot.add(parch);

        const inkX = 0.30, inkZ = -0.09;
        const inkGroup = new THREE.Object3D();
        inkGroup.position.set(inkX, 0, inkZ);
        const bottle = new THREE.Mesh(bottleGeo, glassMat);
        bottle.position.y = 0.034; inkGroup.add(bottle);
        const collar = new THREE.Mesh(collarGeo, brassMat);
        collar.position.y = 0.075; inkGroup.add(collar);
        const inkPool = new THREE.Mesh(inkPoolGeo, inkPoolMat);
        inkPool.position.y = 0.087; inkGroup.add(inkPool);
        qRoot.add(inkGroup);

        const quillPivot = new THREE.Object3D();
        qRoot.add(quillPivot);

        const nib = new THREE.Mesh(nibGeo, brassMat);
        nib.position.y = 0.024;
        quillPivot.add(nib);

        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        quillPivot.add(shaft);

        const vaneGeo = new THREE.PlaneGeometry(0.115, 0.28, 4, 8);
        const vp = vaneGeo.attributes.position;
        for (let i = 0; i < vp.count; i++) {
          const vy = vp.getY(i);
          const t = (vy + 0.14) / 0.28;
          vp.setX(i, vp.getX(i) + t * t * 0.068);
          vp.setZ(i, -t * t * 0.024 + Math.abs(vp.getX(i)) * 0.14);
        }
        vaneGeo.computeVertexNormals();
        const vane = new THREE.Mesh(vaneGeo, makeTexMat(slot.tint === 'crimson' ? featherCrimson : featherIvory, { alphaTest: true, doubleSide: true }));
        vane.position.set(0.032, 0.24, -0.01);
        quillPivot.add(vane);

        const sparkMat = makeSolidMat(0xffdf88, { additive: true, opacity: 0.72 });
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        spark.position.y = 0.009;
        quillPivot.add(spark);

        quillSets.push({
          quillPivot, spark, sparkMat, pObj, inkX, inkZ, phase: slot.phase,
          lastLine: -1,
          lines: [
            '1612 — Goblin Rebellion (Hogsmeade)',
            '1689 — Int. Statute of Wizarding Secrecy',
            'c. 990 — Founding of Hogwarts School',
            'Gryffindor · Hufflepuff · Ravenclaw · Slytherin',
            'Legend of the Chamber of Secrets...',
          ],
        });
      }

      // 15e. K-Key Revelio Mid-Air Golden History of Magic Timeline Scroll (cleanly clear of chandelier & Binns's hat!)
      scrollUniforms.uMap.value = buildTimelineScrollTex();
      const scrollGeo = new THREE.PlaneGeometry(3.35, 1.24, 24, 4);
      const sp = scrollGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const sx = sp.getX(i);
        sp.setZ(i, -(sx * sx) * 0.055);
      }
      scrollGeo.computeVertexNormals();
      const scrollMat = new THREE.ShaderMaterial({
        uniforms: scrollUniforms,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `
          uniform float uTime; varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.y += sin(uv.x * 5.0 + uTime * 1.4) * 0.022;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap; uniform float uOpen; uniform float uTime;
          varying vec2 vUv;
          void main() {
            if (uOpen < 0.01) discard;
            float distFromCenter = abs(vUv.x - 0.5) * 2.0;
            float reveal = smoothstep(uOpen + 0.04, uOpen - 0.06, distFromCenter);
            if (reveal < 0.01) discard;
            vec4 tex = texture2D(uMap, vUv);
            float sweep = exp(-pow((vUv.x - fract(uTime * 0.18)) * 7.5, 2.0)) * 0.35;
            float edgeGlow = exp(-pow((distFromCenter - uOpen) * 14.0, 2.0)) * 0.65 * step(uOpen, 0.97);
            vec3 col = tex.rgb * (1.1 + sweep) + vec3(1.0, 0.86, 0.48) * edgeGlow;
            float a = (tex.a * reveal + edgeGlow * 0.55) * min(1.0, uOpen * 2.2) * 0.92;
            if (a < 0.01) discard;
            gl_FragColor = vec4(1.0 - exp(-col * 1.1), clamp(a, 0.0, 0.92));
          }
        `,
      });
      const scrollMesh = new THREE.Mesh(scrollGeo, scrollMat);
      scrollMesh.position.set(0.0, 3.02, -5.45);
      scrollMesh.renderOrder = 14;
      scrollMesh.frustumCulled = false;
      group.add(scrollMesh);
    }

    const tmpLocalCam = new THREE.Vector3();
    const invGroupMat = new THREE.Matrix4();

    return {
      group,
      isNear(camPos) {
        const d = Math.hypot(camPos.x - (OX + 4.8 * FX), camPos.y - (OY + 4.8 * FY));
        return d < 12.5 && camPos.z > 54.5 && camPos.z < 62.5;
      },
      triggerRevelio(clock) {
        ensureAssets();
        revelioUntil = clock + 10.0;
        return REVELIO_QUOTES[quoteIdx++ % REVELIO_QUOTES.length];
      },
      update(clock, camPos, reflecting, enabled) {
        const dRoom = Math.hypot(camPos.x - (OX + 4.8 * FX), camPos.y - (OY + 4.8 * FY));
        const inRange = enabled && dRoom < 16.0 && camPos.z > 52.0 && camPos.z < 65.0;
        group.visible = !reflecting && inRange;
        if (!inRange) {
          lastClock = clock;
          return false;
        }
        ensureAssets();

        const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0.0, clock - lastClock));
        lastClock = clock;

        const revActive = clock < revelioUntil ? 1.0 : 0.0;
        binnsUniforms.uBoost.value += (revActive - binnsUniforms.uBoost.value) * 0.07;
        scrollUniforms.uOpen.value += (revActive - scrollUniforms.uOpen.value) * (revActive > 0.5 ? 0.055 : 0.08);

        // Periodic canon wall-phasing (every 26s, gently drifts sideways into the stone wall and returns)
        const pCyc = clock % 26.0;
        let phaseX = 0, phaseFade = 1.0;
        if (pCyc > 20.5 && revActive < 0.2) {
          const s = Math.sin(((pCyc - 20.5) / 5.5) * Math.PI);
          phaseX = -s * 1.45;
          phaseFade = 1.0 - Math.pow(s, 1.8) * 0.72;
        }

        if (binnsRoot) {
          binnsRoot.position.set(
            -0.22 + Math.sin(clock * 0.42) * 0.28 + phaseX,
            1.38 + Math.sin(clock * 1.15) * 0.05 + binnsUniforms.uBoost.value * 0.05,
            -5.95 + Math.cos(clock * 0.35) * 0.14
          );
          // Smooth camera-facing yaw in local classroom space so Binns never looks paper-thin
          group.updateMatrixWorld();
          invGroupMat.copy(group.matrixWorld).invert();
          tmpLocalCam.copy(camPos).applyMatrix4(invGroupMat);
          const toCamYaw = Math.atan2(tmpLocalCam.x - binnsRoot.position.x, tmpLocalCam.z - binnsRoot.position.z);
          binnsRoot.rotation.y = toCamYaw * 0.78 + Math.sin(clock * 0.38) * 0.10;
          binnsRoot.rotation.x = 0.03 - binnsUniforms.uBoost.value * 0.05 + Math.sin(clock * 1.5) * 0.018;
          binnsUniforms.uFade.value = phaseFade;

          if (lectGroup) {
            lectGroup.position.y = 0.22 + Math.sin(clock * 1.45 + 0.7) * 0.032;
            lectGroup.rotation.z = 0.05 + Math.sin(clock * 1.1) * 0.035;
          }
          if (flipPivot && flipPage) {
            const flipCyc = (clock * 0.22) % 1.0;
            const flipU = flipCyc < 0.28 ? (flipCyc / 0.28) : 1.0;
            const flipEase = flipU * flipU * (3.0 - 2.0 * flipU);
            flipPivot.rotation.y = -0.24 - flipEase * (Math.PI - 0.48);
            flipPage.visible = flipCyc < 0.28;
          }

          if (mPos && mPosAttr) {
            for (let i = 0; i < MOTE_N; i++) {
              const a = mSeed[i * 3] + clock * (0.42 + mSeed[i * 3 + 1] * 0.35);
              const hCycle = (mSeed[i * 3 + 2] + clock * 0.14) % 1.0;
              const rad = 0.18 + (1.0 - hCycle) * 0.34;
              mPos[i * 3]     = Math.cos(a) * rad;
              mPos[i * 3 + 1] = -0.92 + hCycle * 1.02;
              mPos[i * 3 + 2] = Math.sin(a) * rad * 0.45 - 0.06;
            }
            mPosAttr.needsUpdate = true;
          }
        }

        // 4 Auto-writing quills on real classroom stone desks
        const boost = binnsUniforms.uBoost.value;
        for (const qs of quillSets) {
          const speed = 1.0 + boost * 1.65;
          const cyc = (clock * 0.24 * speed + qs.phase) % 1.0;
          if (cyc < 0.80) {
            const u = cyc / 0.80;
            const lineF = u * 4.0;
            const lineIdx = Math.floor(lineF);
            const col = lineF - lineIdx;
            const px = -0.17 + col * 0.33;
            const pz = -0.075 + lineIdx * 0.052;
            const sx = Math.sin(clock * 22.0 * speed + qs.phase) * 0.008;
            const sz = Math.cos(clock * 18.0 * speed + qs.phase) * 0.006;
            const hoverY = 0.010 + boost * (0.048 + Math.sin(clock * 6.0 + qs.phase) * 0.025);
            qs.quillPivot.position.set(px + sx, hoverY, pz + sz);
            qs.quillPivot.rotation.set(
              0.16 + Math.sin(clock * 20.0 * speed) * 0.07,
              Math.sin(clock * 3.0 + qs.phase) * 0.15,
              -0.22 + Math.cos(clock * 19.0 * speed) * 0.08
            );
            qs.spark.visible = true;
            qs.sparkMat._uOp.value = 0.45 + 0.45 * boost + Math.sin(clock * 24.0) * 0.15;

            if (lineIdx !== qs.lastLine) {
              qs.lastLine = lineIdx;
              const g = qs.pObj.ctx;
              if (lineIdx === 0) {
                const grad = g.createRadialGradient(256, 192, 40, 256, 192, 290);
                grad.addColorStop(0, '#dfc79a'); grad.addColorStop(1, '#b89866');
                g.fillStyle = grad; g.fillRect(24, 68, 464, 292);
              }
              g.fillStyle = boost > 0.35 ? '#7c4c12' : '#332214';
              g.font = 'italic 20px Georgia, serif';
              g.fillText(qs.lines[lineIdx % qs.lines.length], 40, 108 + lineIdx * 52);
              qs.pObj.tex.needsUpdate = true;
            }
          } else {
            const d = (cyc - 0.80) / 0.20;
            const arc = Math.sin(d * Math.PI);
            const toInk = d < 0.42 ? d / 0.42 : (d < 0.62 ? 1.0 : 1.0 - (d - 0.62) / 0.38);
            const dipDown = (d >= 0.42 && d < 0.62) ? Math.sin(((d - 0.42) / 0.20) * Math.PI) : 0.0;
            const sx = 0.15, sz = 0.08;
            qs.quillPivot.position.set(
              sx + (qs.inkX - sx) * toInk,
              0.015 + arc * 0.15 - dipDown * 0.085,
              sz + (qs.inkZ - sz) * toInk
            );
            qs.quillPivot.rotation.set(0.08 * (1 - toInk), 0, -0.14 * (1 - toInk));
            qs.spark.visible = dipDown > 0.2;
            qs.sparkMat._uOp.value = 0.75;
          }
        }

        const near = this.isNear(camPos);
        if (near && !reflecting && clock - lastDroneToast > 35.0 && revActive < 0.1) {
          lastDroneToast = clock;
          window.__HOGWARTS_UI__?.toast(DRONE_QUOTES[quoteIdx++ % DRONE_QUOTES.length]);
        }
        return near;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Secrets Registry, Persistence & UI Controller
  // ---------------------------------------------------------------------------
  const SECRETS = [
    { id: 'greathall', name: '大礼堂 · 悬浮烛海', place: 1 },
    { id: 'aurora', name: '天文塔 · 极光流星雨', place: 4 },
    { id: 'patronus', name: '黑湖 · 守护神光雾', place: 0 },
    { id: 'snitch', name: '魁地奇 · 金色飞贼', place: 5 },
    { id: 'fireflies', name: '林边小屋 · 挪威脊背龙诺伯与萤火虫', place: 14 },
    { id: 'library', name: '图书馆 · 飞舞魔法书', place: 2 },
    { id: 'grandstaircase', name: '大阶梯 · 旋转阶梯与活肖像', place: 3 },
    { id: 'clocktower', name: '钟楼廊桥 · 时间转换器与大雪倒流', place: 13 },
    { id: 'history', name: '魔法史讲堂 · 宾斯教授与自动羽毛笔', place: 9 },
    { id: 'marauder', name: '西翼石廊 · 活点地图足迹', place: 8 },
    { id: 'owlery', name: '猫头鹰棚 · 海德薇与火漆信', place: 15 },
    { id: 'boathouse', name: '湖畔船屋 · 新生提灯小船', place: 16 },
    { id: 'greenhouse', name: '草药温室 · 浇花壶与曼德拉草', place: 10 },
    { id: 'transfiguration', name: '变形庭院 · 麦格教授的银虎斑猫', place: 12 },
    { id: 'viaduct', name: '高架桥庭院 · 石像骑士与守护穹顶', place: 6 },
    { id: 'harbour', name: '地下港口 · 金蛋与人鱼之歌', place: 17 },
    { id: 'palmhouse', name: '棕榈厅 · 魔鬼网与太阳强光咒', place: 11 },
    { id: 'erised', name: '双钟楼门厅 · 厄里斯魔镜', place: 19 },
    { id: 'hourglasses', name: '魔法史前厅 · 四大学院星仪沙漏', place: 7 },
    { id: 'wingedkeys', name: '塔内环廊 · 飞天钥匙群', place: 18 },
    { id: 'whompingwillow', name: '打人柳 · 飞天福特安格利亚', place: 20 },
    { id: 'lumos', name: '咒语 · Lumos 荧光闪烁', place: null },
    { id: 'fireworks', name: '咒语 · 城堡庆典烟花', place: null },
  ];

  let enabled = true;
  const discovered = new Set();
  try {
    JSON.parse(localStorage.getItem('night.secrets') || '[]').forEach((id) => discovered.add(id));
  } catch {}

  function saveSecrets() {
    try {
      localStorage.setItem('night.secrets', JSON.stringify([...discovered]));
    } catch {}
  }

  function renderSecretsUI() {
    const countEl = document.getElementById('secretsCount');
    const listEl = document.getElementById('secretsList');
    if (countEl) countEl.textContent = `已发现 ${discovered.size} / ${SECRETS.length}`;
    const tileBtns = document.querySelectorAll('#tiles > button');
    if (tileBtns.length) {
      const secretPlaces = new Set();
      for (const s of SECRETS) {
        if (s.place !== null && discovered.has(s.id)) secretPlaces.add(s.place);
      }
      tileBtns.forEach((btn, idx) => {
        const star = btn.querySelector('b');
        if (star) star.hidden = !secretPlaces.has(idx);
      });
    }
    if (!listEl) return;
    listEl.replaceChildren();
    for (const s of SECRETS) {
      const found = discovered.has(s.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secret-item' + (found ? ' found' : '');
      btn.innerHTML = `<i>${found ? '✦' : '◇'}</i><span>${found ? s.name : '未发现的魔法秘密'}</span>`;
      if (found && s.place !== null) {
        btn.title = `前往 ${s.name}`;
        btn.onclick = () => window.__HOGWARTS_UI__?.teleport(s.place);
      } else if (!found) {
        btn.title = s.id === 'lumos' ? '尝试按下 L 键施放咒语' : '探索霍格沃茨校园以发现秘密';
      }
      listEl.append(btn);
    }
  }

  function notifyDiscovery(id, label, onAllFound) {
    if (discovered.has(id)) return;
    discovered.add(id);
    saveSecrets();
    window.__HOGWARTS_UI__?.toast(`✦ 彩蛋发现：${label}`);
    if (discovered.size === SECRETS.length && onAllFound) {
      onAllFound();
    }
  }

  function wireControls(lumos, fireworks, onFireworksCast) {
    const eggBtn = document.getElementById('easterEggs');
    if (eggBtn) {
      eggBtn.textContent = enabled ? '开启' : '关闭';
      eggBtn.onclick = () => {
        enabled = !enabled;
        eggBtn.textContent = enabled ? '开启' : '关闭';
        window.__HOGWARTS_UI__?.forceRender();
        window.__HOGWARTS_UI__?.toast(enabled ? '已开启魔法彩蛋场景' : '已关闭魔法彩蛋场景');
      };
    }

    const lumosBtn = document.getElementById('lumosBtn');
    if (lumosBtn) {
      lumos.syncButton();
      lumosBtn.onclick = () => lumos.toggle();
    }

    const fwBtn = document.getElementById('fireworksBtn');
    if (fwBtn) {
      fwBtn.onclick = () => {
        const dlg = document.getElementById('settings');
        if (dlg?.open) dlg.close();
        fireworks.triggerGrandFinale();
        onFireworksCast?.();
        window.__HOGWARTS_UI__?.toast('✦ 霍格沃茨城堡庆典烟花秀绽放！');
      };
    }

    const resetBtn = document.getElementById('resetSecretsBtn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        discovered.clear();
        try {
          localStorage.removeItem('night.secrets');
          localStorage.removeItem('night.visit');
        } catch {}
        window.__HOGWARTS_UI__?.resetVisits?.();
        const vEl = document.getElementById('visited');
        if (vEl) vEl.textContent = '已到访 0 / 21';
        renderSecretsUI();
        window.__HOGWARTS_UI__?.toast(`✦ 已重置霍格沃茨探索与秘密进度（0 / ${SECRETS.length}）`);
      };
    }

    const wandSel = document.getElementById('wandStyle');
    if (wandSel) {
      wandSel.onchange = () => lumos.setWandStyle(wandSel.value);
    }

    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (document.body.classList.contains('arrival')) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.code === 'KeyL') lumos.toggle();
      else if (e.code === 'KeyK') lumos.castRevelio();
      else if (e.code === 'KeyP') lumos.castPatronus();
      else if (e.code === 'KeyV') lumos.castLeviosa();
      else if (e.code === 'KeyT') lumos.castArresto();
      else if (e.code === 'KeyU') lumos.castAguamenti();
      else if (e.code === 'KeyJ') lumos.castAccio();
      else if (e.code === 'KeyO') lumos.castLocomotor();
      else if (e.code === 'KeyI') lumos.castIncendio();
      else if (e.code === 'KeyZ') lumos.castImmobulus();
      else if (e.code === 'KeyB') {
        fireworks.triggerGrandFinale();
        onFireworksCast?.();
        window.__HOGWARTS_UI__?.toast('✦ 霍格沃茨城堡庆典烟花秀绽放！');
      }
    });
  }

  function createSpellHintController(lumos, fireworks, onFireworksCast) {
    const hud = document.getElementById('hud');
    if (!hud) return { setScene() {} };

    if (!document.getElementById('spellHintStyle')) {
      const st = document.createElement('style');
      st.id = 'spellHintStyle';
      st.textContent = `
        #spellHint {
          position: fixed;
          left: 50%;
          bottom: 102px;
          transform: translate(-50%, 6px);
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 7px 14px;
          background: rgba(8, 21, 40, 0.84);
          border: 1px solid rgba(237, 206, 145, 0.36);
          border-radius: 999px;
          box-shadow: 0 4px 20px rgba(1, 8, 17, 0.55);
          backdrop-filter: blur(6px);
          color: #f0ebdf;
          font-size: 13px;
          letter-spacing: 0.6px;
          white-space: nowrap;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.32s ease, transform 0.32s ease;
          z-index: 6;
        }
        @media(max-width:1100px){ #spellHint { bottom: 126px; } }
        @media(max-width:850px),(max-height:550px){ #spellHint { bottom: 78px; } }
        #spellHint.show {
          opacity: 1;
          transform: translate(-50%, 0);
          pointer-events: auto;
        }
        #spellHint .sh-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: none;
          border: 0;
          padding: 1px 4px;
          margin: 0;
          color: #f0ebdf;
          font: inherit;
          cursor: pointer;
          transition: color 0.2s;
        }
        #spellHint .sh-btn:hover { color: #edce91; }
        #spellHint .sh-btn kbd {
          min-width: 21px;
          height: 21px;
          font-size: 12px;
          color: #edce91;
          border-color: rgba(237, 206, 145, 0.68);
          background: rgba(6, 16, 28, 0.82);
        }
        #spellHint .sh-note {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #d6c8a8;
          font-size: 12.5px;
        }
        #spellHint .sh-sep {
          width: 1px;
          height: 13px;
          background: rgba(237, 206, 145, 0.28);
        }
        @media (max-width: 1100px) {
          #spellHint { bottom: 118px; font-size: 12px; padding: 6px 12px; }
        }
        @media (max-width: 860px) {
          #spellHint { bottom: 28px; max-width: 88vw; flex-wrap: wrap; justify-content: center; border-radius: 12px; white-space: normal; }
          #spellHint .sh-sep { display: none; }
        }
      `;
      document.head.appendChild(st);
    }

    const bar = document.createElement('div');
    bar.id = 'spellHint';
    bar.setAttribute('aria-live', 'polite');
    hud.appendChild(bar);

    const HINTS = {
      greenhouse: [
        { key: 'U', label: '清水如泉 · Aguamenti', action: () => lumos.castAguamenti() },
      ],
      owlery: [
        { key: 'J', label: '飞来咒 · Accio', action: () => lumos.castAccio() },
        { note: '✦ 可飞出拱窗外探索' },
      ],
      boathouse: [
        { key: 'L', label: '荧光闪烁 · Lumos', action: () => lumos.toggle() },
      ],
      marauder: [
        { key: 'K', label: '现形咒 · Revelio', action: () => lumos.castRevelio() },
      ],
      history: [
        { key: 'K', label: '现形咒 · Revelio', action: () => lumos.castRevelio() },
      ],
      transfiguration: [
        { key: 'K', label: '现形咒 · Revelio', action: () => lumos.castRevelio() },
      ],
      grandstaircase: [
        { key: 'L', label: '荧光闪烁 · Lumos', action: () => lumos.toggle() },
        { key: 'O', label: '移动咒 · Locomotor', action: () => lumos.castLocomotor() },
      ],
      clocktower: [
        { key: 'T', label: '减震止速 · Arresto Momentum', action: () => lumos.castArresto() },
      ],
      library: [
        { key: 'V', label: '悬浮咒 · Wingardium Leviosa', action: () => lumos.castLeviosa() },
      ],
      patronus: [
        { key: 'P', label: '呼神护卫 · Expecto Patronum', action: () => lumos.castPatronus() },
        { key: 'B', label: '庆典烟花', action: () => { fireworks.triggerGrandFinale(); onFireworksCast?.(); window.__HOGWARTS_UI__?.toast('✦ 霍格沃茨城堡庆典烟花秀绽放！'); } },
      ],
      aurora: [
        { key: 'B', label: '庆典烟花', action: () => { fireworks.triggerGrandFinale(); onFireworksCast?.(); window.__HOGWARTS_UI__?.toast('✦ 霍格沃茨城堡庆典烟花秀绽放！'); } },
      ],
      snitch: [
        { key: 'J', label: '飞来咒 · Accio', action: () => lumos.castAccio() },
        { key: 'T', label: '减震止速 · Arresto', action: () => lumos.castArresto() },
      ],
      greathall: [
        { key: 'K', label: '分院仪式 · Sorting Hat', action: () => lumos.castRevelio() },
        { key: 'V', label: '悬浮咒 · Wingardium Leviosa', action: () => lumos.castLeviosa() },
        { key: 'L', label: '荧光闪烁 · Lumos', action: () => lumos.toggle() },
      ],
      fireflies: [
        { key: 'I', label: '火焰熊熊 · Incendio', action: () => lumos.castIncendio() },
        { key: 'U', label: '清水如泉 · Aguamenti', action: () => lumos.castAguamenti() },
      ],
      viaduct: [
        { key: 'P', label: '统统加护 · Protego Maxima', action: () => lumos.castPatronus() },
      ],
      harbour: [
        { key: 'K', label: '现形咒 · Revelio', action: () => lumos.castRevelio() },
        { key: 'U', label: '清水如泉 · Aguamenti', action: () => lumos.castAguamenti() },
      ],
      palmhouse: [
        { key: 'L', label: '太阳强光 · Lumos Solem', action: () => lumos.toggle() },
      ],
      erised: [
        { key: 'K', label: '原形立现 · Revelio', action: () => lumos.castRevelio() },
      ],
      whompingwillow: [
        { key: 'Z', label: '定身咒 · Immobulus', action: () => lumos.castImmobulus() },
      ],
      hourglasses: [
        { key: 'K', label: '原形立现 · Revelio', action: () => lumos.castRevelio() },
        { key: 'T', label: '减震止速 · Arresto Momentum', action: () => lumos.castArresto() },
      ],
      wingedkeys: [
        { key: 'J', label: '飞来咒 · Accio', action: () => lumos.castAccio() },
        { key: 'T', label: '减震止速 · Arresto Momentum', action: () => lumos.castArresto() },
      ],
    };

    let currentId = null;
    return {
      setScene(sceneId) {
        if (sceneId === currentId) return;
        currentId = sceneId;
        const items = sceneId ? HINTS[sceneId] : null;
        if (!items || !items.length) {
          bar.classList.remove('show');
          return;
        }
        bar.replaceChildren();
        items.forEach((item, idx) => {
          if (idx > 0) {
            const sep = document.createElement('span');
            sep.className = 'sh-sep';
            bar.appendChild(sep);
          }
          if (item.key) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sh-btn';
            btn.innerHTML = `<kbd>${item.key}</kbd><span>${item.label}</span>`;
            btn.onclick = (ev) => {
              ev.stopPropagation();
              if (item.action) item.action();
            };
            bar.appendChild(btn);
          } else if (item.note) {
            const sp = document.createElement('span');
            sp.className = 'sh-note';
            sp.textContent = item.note;
            bar.appendChild(sp);
          }
        });
        bar.classList.add('show');
      },
    };
  }

  window.HogwartsEasterEggs = {
    renderSecretsUI,
    init({ scene, camera, shader, chunks, flames, uniforms, THREE }) {
      const stagAssets = createStagAssetManager(THREE);
      const greatHall = createGreatHallEasterEgg(THREE, scene, shader, chunks, flames, uniforms);
      const sortingHat = window.HOGWARTS_EGGS?.createSortingHatEasterEgg?.(THREE, scene, uniforms) || null;
      const aurora = createAstronomyAuroraEasterEgg(THREE, scene, uniforms);
      const patronus = createBlackLakePatronusEasterEgg(THREE, scene, uniforms, stagAssets);
      const snitch = window.__HOGWARTS_EGGS__?.createQuidditchPitchEasterEgg?.(THREE, scene, uniforms)
        || createQuidditchSnitchEasterEgg(THREE, scene, uniforms, () => {
          notifyDiscovery('snitch', '魁地奇 · 金色飞贼', onAllSecretsFound);
          window.__HOGWARTS_UI__?.toast('✦ 捕获金色飞贼！格兰芬多加 150 分！');
        });
      const fireflies = createForestHutFirefliesEasterEgg(THREE, scene, uniforms);
      const libraryBooks = createLibraryFlyingBooksEasterEgg(THREE, scene, uniforms);
      const marauder = createMaraudersMapFootprintsEasterEgg(THREE, scene, chunks, uniforms);
      const owlery = createOwleryEasterEgg(THREE, scene, uniforms);
      const boathouse = createBoathouseLanternBoatsEasterEgg(THREE, scene, uniforms);
      const greenhouse = createGreenhouseEasterEgg(THREE, scene, uniforms);
      const transfiguration = createTransfigurationEasterEgg(THREE, scene, chunks, uniforms);
      const grandStaircase = createGrandStaircaseEasterEgg(THREE, scene, shader, chunks, uniforms);
      const clockTower = createClockTowerTimeTurnerEasterEgg(THREE, scene, uniforms);
      const historyClassroom = createHistoryClassroomEasterEgg(THREE, scene, uniforms);
      const viaduct = window.HogwartsEggModules?.createViaductCourtyardEasterEgg?.(THREE, scene);
      const harbour = window.HogwartsEggModules?.createUndergroundHarbourEasterEgg?.(THREE, scene);
      const palmHouse = window.HogwartsEggModules?.createPalmHouseEasterEgg?.(THREE, scene, shader);
      const erised = window.HogwartsEggModules?.createMirrorOfErisedEasterEgg?.(THREE, scene, camera);
      const hourglasses = window.HogwartsEggModules?.createHouseHourglassesEasterEgg?.(THREE, scene, camera);
      const wingedKeys = window.HogwartsEggModules?.createWingedKeysEasterEgg?.(THREE, scene);
      const forestHutDragon = window.HogwartsEggModules?.createForestHutDragonEasterEgg?.(THREE, scene);
      const whompingWillow = window.__HOGWARTS_EGGS__?.createWhompingWillowAnglia?.(THREE, scene, uniforms, shader);
      const fireworks = createCastleFireworksEasterEgg(THREE, scene, uniforms);
      const onAllSecretsFound = () => {
        fireworks.triggerGrandFinale();
        window.__HOGWARTS_UI__?.toast('✦ 恭喜发现霍格沃茨全部魔法秘密！城堡庆典烟花秀为你绽放！');
      };
      let latestCamForward = new THREE.Vector3(0, 1, 0);
      let latestInHall = false;
      let latestAtTower = false;
      let latestAtLake = false;
      let latestAtPitch = false;
      let latestAtHut = false;
      const onFireworksCast = () => {
        notifyDiscovery('fireworks', '咒语 · 城堡庆典烟花', onAllSecretsFound);
        if (latestAtTower) notifyDiscovery('aurora', '天文塔 · 极光与流星雨', onAllSecretsFound);
      };
      const lumos = createLumosAndWandController(THREE, scene, shader, uniforms, stagAssets, {
        onPatronus(clock, camPos) {
          if (viaduct?.isNear(camPos)) {
            const action = viaduct.triggerProtego(clock, latestCamForward);
            notifyDiscovery('viaduct', '高架桥庭院 · 石像骑士与守护穹顶', onAllSecretsFound);
            if (action === 'cast') {
              window.__HOGWARTS_UI__?.toast('✦ Piertotum Locomotor + Protego Maxima · 6 尊巨型石像骑士苏醒落阵，史诗月光穹顶护住大礼堂与主塔！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Finite Incantatem · 咒立停！守护穹顶缓缓散去，石像骑士退回原位，庭院重归静谧。');
            }
            return true;
          }
          if (latestAtLake) {
            notifyDiscovery('patronus', '黑湖 · 守护神光雾', onAllSecretsFound);
          }
          return false;
        },
        onLumos(clock, camPos, isOn) {
          if (palmHouse?.isNear(camPos)) {
            const litNow = palmHouse.triggerLumos(clock, isOn);
            if (litNow) {
              notifyDiscovery('palmhouse', '棕榈厅 · 魔鬼网与太阳强光咒', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Lumos Solem · 太阳强光倾泻而下！畏光的魔鬼网剧烈痉挛退缩，荧光夜兰层层盛开！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Nox · 日光散去，夜兰缓缓合拢，魔鬼网再度从花坛阴影中苏醒蔓生。');
            }
            return true;
          }
          if (boathouse.isNear(camPos)) {
            boathouse.triggerLumos(clock, isOn);
            if (isOn) {
              notifyDiscovery('boathouse', '湖畔船屋 · 新生提灯小船', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Lumos · 黑湖新生提灯小船与港湾火盆依次亮起！');
              return true;
            }
          }
          if (grandStaircase.isNear(camPos)) {
            const litNow = grandStaircase.triggerLumos(clock, isOn);
            if (litNow) {
              notifyDiscovery('grandstaircase', '大阶梯 · 旋转阶梯与活肖像', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Lumos · 中庭 30 支古铜烛火逐层燃起，活肖像苏醒，差点没头的尼克现身致意！');
              return true;
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Nox · 大阶梯烛火缓缓熄灭，重归静谧暗夜。');
              return true;
            }
          }
          if (latestInHall && isOn) {
            notifyDiscovery('greathall', '大礼堂 · 悬浮烛海', onAllSecretsFound);
          }
          if (latestAtHut && isOn) {
            notifyDiscovery('fireflies', '林边小屋 · 森林萤火虫', onAllSecretsFound);
          }
          if (latestAtTower && isOn) {
            notifyDiscovery('aurora', '天文塔 · 极光与流星雨', onAllSecretsFound);
          }
          return false;
        },
        onArresto(clock, camPos) {
          if (wingedKeys?.isNear(camPos, latestCamForward)) {
            const frozen = wingedKeys.triggerFreeze();
            notifyDiscovery('wingedkeys', '塔内环廊 · 飞天钥匙群', onAllSecretsFound);
            if (frozen) {
              window.__HOGWARTS_UI__?.toast('✦ Arresto Momentum · 减震止速！34 把飞天钥匙与银尘瞬间半空凝滞！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 时间恢复流转，飞天钥匙群再度振翅盘旋！');
            }
            return true;
          }
          if (hourglasses?.isNear(camPos)) {
            const frozen = hourglasses.triggerFreeze();
            notifyDiscovery('hourglasses', '魔法史前厅 · 四大学院星仪沙漏', onAllSecretsFound);
            if (frozen) {
              window.__HOGWARTS_UI__?.toast('✦ Arresto Momentum · 减震止速！四院星仪环、流砂与活体院徽瞬间凝滞定格！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 时间恢复流转，四院星仪与流砂再度苏醒！');
            }
            return true;
          }
          if (snitch?.isNear?.(camPos) && snitch.triggerFreeze) {
            const frozen = snitch.triggerFreeze();
            notifyDiscovery('snitch', '魁地奇 · 金色飞贼', onAllSecretsFound);
            if (frozen) {
              window.__HOGWARTS_UI__?.toast('✦ Arresto Momentum · 减震止速！金色飞贼与 6 把飞天扫帚半空凝滞定格！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 时间恢复流转，魁地奇球场再度苏醒！');
            }
            return true;
          }
          if (clockTower.isNear(camPos)) {
            clockTower.triggerTimeTurn(clock, camPos, latestCamForward);
            notifyDiscovery('clocktower', '钟楼廊桥 · 时间转换器与大雪倒流', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Arresto Momentum · 减震止速！时间转换器转动三圈，大雪凝滞并向夜空倒卷！');
            return true;
          }
          return false;
        },
        onAguamenti(clock, camPos) {
          if (forestHutDragon?.isNear(camPos)) {
            const cooled = forestHutDragon.triggerAguamenti();
            if (cooled) {
              window.__HOGWARTS_UI__?.toast('✦ Aguamenti · 清水如泉洒向炭火盆腾起阵阵白雾，小诺伯乖乖收翼落回温暖巢中。');
              return true;
            }
          }
          if (harbour?.isNear(camPos)) {
            const opened = harbour.triggerSong();
            if (opened) {
              notifyDiscovery('harbour', '地下港口 · 金蛋与人鱼之歌', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Aguamenti · 三强争霸赛金蛋自黑湖深处缓缓破水升起，三瓣绽放，人鱼之歌在洞窟回荡！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Finite Incantatem · 金蛋缓缓合拢沉回黑湖深处，洞窟重归静谧。');
            }
            return true;
          }
          if (greenhouse.isNear(camPos)) {
            greenhouse.triggerLeviosa(clock);
            notifyDiscovery('greenhouse', '草药温室 · 浇花壶与曼德拉草', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Aguamenti · 清水如泉！魔法浇花壶洒下甘霖，曼德拉草连根拔起！');
            return true;
          }
          return false;
        },
        onAccio(clock, camPos) {
          if (wingedKeys?.isNear(camPos, latestCamForward)) {
            const summoned = wingedKeys.triggerAccio();
            notifyDiscovery('wingedkeys', '塔内环廊 · 飞天钥匙群', onAllSecretsFound);
            if (summoned) {
              window.__HOGWARTS_UI__?.toast('✦ Accio · 飞来咒！亮蓝断翼古银主钥匙振翅穿廊归位，满室钥匙旋舞成环！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 断翼主钥匙轻盈退回石室，重新融入环飞的钥匙群。');
            }
            return true;
          }
          if (owlery.isNear(camPos)) {
            owlery.triggerLeviosa(clock);
            notifyDiscovery('owlery', '猫头鹰棚 · 海德薇与火漆信', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Accio · 飞来咒！霍格沃茨火漆录取信飞旋升空，海德薇灵动追视！');
            return true;
          }
          if (latestAtPitch || snitch?.isNear?.(camPos)) {
            const summoned = snitch?.triggerAccio?.();
            notifyDiscovery('snitch', '魁地奇 · 金色飞贼', onAllSecretsFound);
            if (summoned) {
              window.__HOGWARTS_UI__?.toast('✦ Accio · 飞来咒！金色飞贼俯冲悬停眼前展翼，四院看台庆典彩烟冲天绽放！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 金色飞贼轻巧振翅，重返魁地奇球场上空穿梭！');
            }
            return true;
          }
          return false;
        },
        onIncendio(clock, camPos) {
          if (forestHutDragon?.isNear(camPos)) {
            const mode = forestHutDragon.triggerIncendio();
            notifyDiscovery('fireflies', '林边小屋 · 挪威脊背龙诺伯与萤火虫', onAllSecretsFound);
            if (mode === 'hatch') {
              window.__HOGWARTS_UI__?.toast('✦ Incendio · 火焰熊熊点燃炭火盆！黑曜石龙蛋龟裂破壳，挪威脊背龙「诺伯」振翅腾空！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Incendio · 诺伯在海格小屋夜空中仰首喷吐炽热龙息！');
            }
            return forestHutDragon.getBrazierPos();
          }
          return null;
        },
        onImmobulus(clock, camPos) {
          if (whompingWillow?.isNear(camPos)) {
            const freed = whompingWillow.triggerImmobulus(clock);
            notifyDiscovery('whompingwillow', '打人柳 · 飞天福特安格利亚', onAllSecretsFound);
            if (freed) {
              window.__HOGWARTS_UI__?.toast('✦ Immobulus · 定身咒冻住打人柳！韦斯莱先生的浅蓝色飞天老爷车轰鸣挣脱、亮灯冲向夜空！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 飞天福特安格利亚重返打人柳枝桠，柳枝恢复狂暴挥舞。');
            }
            return true;
          }
          return false;
        },
        onLocomotor(clock, camPos) {
          if (grandStaircase.isNear(camPos)) {
            const spoke = grandStaircase.triggerShift(clock, camPos);
            notifyDiscovery('grandstaircase', '大阶梯 · 旋转阶梯与活肖像', onAllSecretsFound);
            if (!spoke) {
              window.__HOGWARTS_UI__?.toast('✦ Locomotor · 移动咒！大阶梯轰然转向，中庭烛灯盛燃，活肖像们苏醒串门！');
            }
            return true;
          }
          return false;
        },
        onLeviosa(clock, camPos) {
          if (latestInHall) {
            notifyDiscovery('greathall', '大礼堂 · 悬浮烛海', onAllSecretsFound);
          }
          if (libraryBooks.isInside(camPos)) {
            libraryBooks.triggerLeviosa(clock);
            notifyDiscovery('library', '图书馆 · 飞舞魔法书', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 图书馆的魔法书随咒语翩翩起舞！');
            return true;
          }
          if (owlery.isNear(camPos)) {
            owlery.triggerLeviosa(clock);
            notifyDiscovery('owlery', '猫头鹰棚 · 海德薇与火漆信', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 猫头鹰棚的霍格沃茨录取信随咒语旋舞升空！');
            return true;
          }
          if (greenhouse.isNear(camPos)) {
            greenhouse.triggerLeviosa(clock);
            notifyDiscovery('greenhouse', '草药温室 · 浇花壶与曼德拉草', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 草药温室的曼德拉草连根拔起，魔法浇花壶洒下甘霖！');
            return true;
          }
          if (grandStaircase.isNear(camPos)) {
            const spoke = grandStaircase.triggerShift(clock, camPos);
            notifyDiscovery('grandstaircase', '大阶梯 · 旋转阶梯与活肖像', onAllSecretsFound);
            if (!spoke) {
              window.__HOGWARTS_UI__?.toast('✦ Wingardium Leviosa · 大阶梯轰然转向，中庭烛灯盛燃，活肖像们苏醒串门！');
            }
            return true;
          }
          if (clockTower.isNear(camPos)) {
            clockTower.triggerTimeTurn(clock, camPos, latestCamForward);
            notifyDiscovery('clocktower', '钟楼廊桥 · 时间转换器与大雪倒流', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ 时间转换器转动三圈——大雪在半空凝滞，随后向夜空倒卷而上！');
            return true;
          }
          return false;
        },
        onRevelio(clock, camPos) {
          if (latestInHall && sortingHat) {
            sortingHat.triggerSort();
            notifyDiscovery('greathall', '大礼堂 · 分院帽与悬浮烛海', onAllSecretsFound);
            return true;
          }
          if (wingedKeys?.isNear(camPos, latestCamForward)) {
            const summoned = wingedKeys.triggerAccio();
            notifyDiscovery('wingedkeys', '塔内环廊 · 飞天钥匙群', onAllSecretsFound);
            if (summoned) {
              window.__HOGWARTS_UI__?.toast('✦ Revelio · 亮蓝断翼古银主钥匙自石室俯冲至石拱门洞中央！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 断翼主钥匙轻盈退回石室，重新融入环飞的钥匙群。');
            }
            return true;
          }
          if (hourglasses?.isNear(camPos)) {
            const lit = hourglasses.triggerRevelio();
            if (lit) {
              notifyDiscovery('hourglasses', '魔法史前厅 · 四大学院星仪沙漏', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Revelio · 四大学院星仪沙漏苏醒，八圈古铜星环舒展流转，活体院徽浮空显现！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 四院星环缓缓收拢，沙漏重归古董静谧态。');
            }
            return true;
          }
          if (erised?.isNear(camPos)) {
            const lit = erised.triggerRevelio();
            if (lit) {
              notifyDiscovery('erised', '双钟楼门厅 · 厄里斯魔镜', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Revelio · 厄里斯魔镜泛起液态金波，石板映出真意：“I show not your face, but your heart\'s desire”');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ 魔镜重归暗银静谧，地面金文缓缓隐去。');
            }
            return true;
          }
          if (harbour?.isNear(camPos)) {
            const opened = harbour.triggerSong();
            if (opened) {
              notifyDiscovery('harbour', '地下港口 · 金蛋与人鱼之歌', onAllSecretsFound);
              window.__HOGWARTS_UI__?.toast('✦ Revelio · 三强争霸赛金蛋自黑湖深处缓缓破水升起，三瓣绽放，人鱼之歌在洞窟回荡！');
            } else {
              window.__HOGWARTS_UI__?.toast('✦ Finite Incantatem · 金蛋缓缓合拢沉回黑湖深处，洞窟重归静谧。');
            }
            return true;
          }
          if (historyClassroom.isNear(camPos)) {
            const line = historyClassroom.triggerRevelio(clock);
            notifyDiscovery('history', '魔法史讲堂 · 宾斯教授与自动羽毛笔', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast(line);
            return true;
          }
          if (clockTower.isNear(camPos)) {
            clockTower.triggerTimeTurn(clock, camPos, latestCamForward);
            notifyDiscovery('clocktower', '钟楼廊桥 · 时间转换器与大雪倒流', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Revelio · 时间转换器浮现，钟楼表盘逆转，漫天大雪倒流升空！');
            return true;
          }
          if (grandStaircase.isNear(camPos)) {
            const spoke = grandStaircase.triggerShift(clock, camPos);
            notifyDiscovery('grandstaircase', '大阶梯 · 旋转阶梯与活肖像', onAllSecretsFound);
            if (!spoke) {
              window.__HOGWARTS_UI__?.toast('✦ Revelio · 墙上的活肖像们走出画框互相拜访，大阶梯同步旋转换向！');
            }
            return true;
          }
          if (marauder.isNear(camPos)) {
            marauder.triggerRevelio(clock);
            notifyDiscovery('marauder', '西翼石廊 · 活点地图足迹', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ 活点地图：我庄严宣誓我没干好事 (Mischief Managed)');
            return true;
          }
          if (transfiguration.isNear(camPos)) {
            transfiguration.triggerRevelio(clock);
            notifyDiscovery('transfiguration', '变形庭院 · 麦格教授的银虎斑猫', onAllSecretsFound);
            window.__HOGWARTS_UI__?.toast('✦ Revelio · 银虎斑猫眼周浮现熟悉的方形纹路，一顶巫师尖顶帽在夜色中隐现！');
            return true;
          }
          return false;
        },
      });

      const spellHints = createSpellHintController(lumos, fireworks, onFireworksCast);
      wireControls(lumos, fireworks, onFireworksCast);
      renderSecretsUI();

      return {
        preRender(renderer, mainCam) {
          lumos.syncMainCamera(mainCam);
          if (erised) erised.preRender(renderer, mainCam);
        },
        renderOverlay(renderer, aspect) {
          lumos.renderOverlay(renderer, aspect);
        },
        update(clock, camPos, camForward, reflecting) {
          if (camForward) latestCamForward.copy(camForward);
          const inEnclosedIndoor = camPos && (
            (camPos.x > 73 && camPos.x < 107 && camPos.y < -50 && camPos.y > -150 && camPos.z > 48 && camPos.z < 75) ||
            (camPos.x > -105 && camPos.x < -26 && camPos.y > 58 && camPos.y < 118 && camPos.z > 51 && camPos.z < 67) ||
            (Math.hypot(camPos.x - 34, camPos.y + 68) < 17 && camPos.z > 50 && camPos.z < 84) ||
            (camPos.x > -142 && camPos.x < -112 && camPos.y > 62 && camPos.y < 90 && camPos.z > 50 && camPos.z < 64)
          );
          const outdoorEnabled = enabled && !inEnclosedIndoor;
          const inHall = greatHall.update(clock, camPos, reflecting, enabled);
          if (sortingHat) sortingHat.update(clock, camPos, reflecting, enabled);
          const atTower = aurora.update(clock, camPos, reflecting, outdoorEnabled);
          const atLake = patronus.update(clock, camPos, reflecting, outdoorEnabled);
          const atPitch = snitch.update(clock, camPos, camForward, reflecting, outdoorEnabled);
          const atHut = fireflies.update(clock, camPos, reflecting, outdoorEnabled);
          const inLibrary = libraryBooks.update(clock, camPos, reflecting, enabled);
          const atWestWing = marauder.update(clock, camPos, reflecting, enabled);
          const atOwlery = owlery.update(clock, camPos, reflecting, outdoorEnabled);
          const atBoathouse = boathouse.update(clock, camPos, reflecting, outdoorEnabled);
          const atGreenhouse = greenhouse.update(clock, camPos, reflecting, enabled);
          const atTransfiguration = transfiguration.update(clock, camPos, reflecting, enabled);
          const atGrandStaircase = grandStaircase.update(clock, camPos, reflecting, enabled);
          const atClockTower = clockTower.update(clock, camPos, camForward, reflecting, outdoorEnabled);
          const atHistory = historyClassroom.update(clock, camPos, reflecting, enabled);
          const atViaduct = viaduct ? viaduct.update(clock, camPos, reflecting, outdoorEnabled) : false;
          const atHarbour = harbour ? harbour.update(clock, camPos, reflecting, outdoorEnabled) : false;
          const atPalmHouse = palmHouse ? palmHouse.update(clock, camPos, reflecting, enabled) : false;
          const atErised = erised ? erised.update(clock, camPos, reflecting, enabled) : false;
          const atHourglasses = hourglasses ? hourglasses.update(clock, camPos, reflecting, enabled) : false;
          const atWingedKeys = wingedKeys ? wingedKeys.update(clock, camPos, camForward, reflecting, enabled) : false;
          const atForestDragon = forestHutDragon ? forestHutDragon.update(clock, camPos, reflecting, enabled) : false;
          const atWhompingWillow = whompingWillow ? whompingWillow.update(clock, camPos, reflecting, enabled) : false;
          fireworks.update(clock, camPos, camForward, reflecting, enabled);
          lumos.update(clock, camPos, camForward, reflecting);

          if (!reflecting) {
            latestInHall = inHall;
            latestAtTower = atTower;
            latestAtLake = atLake;
            latestAtPitch = atPitch;
            latestAtHut = atHut || atForestDragon;
            if (enabled) {
              const hintId = atErised ? 'erised'
                : atHourglasses ? 'hourglasses'
                : atWingedKeys ? 'wingedkeys'
                : atWhompingWillow ? 'whompingwillow'
                : atPalmHouse ? 'palmhouse'
                : atGreenhouse ? 'greenhouse'
                : atHistory ? 'history'
                : atViaduct ? 'viaduct'
                : atHarbour ? 'harbour'
                : atTransfiguration ? 'transfiguration'
                : atGrandStaircase ? 'grandstaircase'
                : atClockTower ? 'clocktower'
                : atOwlery ? 'owlery'
                : atBoathouse ? 'boathouse'
                : atWestWing ? 'marauder'
                : inLibrary ? 'library'
                : atLake ? 'patronus'
                : atTower ? 'aurora'
                : atPitch ? 'snitch'
                : inHall ? 'greathall'
                : atHut ? 'fireflies'
                : null;
              spellHints.setScene(hintId);
            } else {
              spellHints.setScene(null);
            }
          }
        },
      };
    },
  };
})();
