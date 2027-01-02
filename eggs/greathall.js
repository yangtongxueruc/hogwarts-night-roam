(() => {
  'use strict';

  window.HOGWARTS_EGGS = window.HOGWARTS_EGGS || {};

  // =========================================================================
  // 大礼堂 · 分院帽（The Sorting Hat）与四脚古旧橡木高凳
  // 精准落位：(90.0, -127.4, 54.062) —— 大礼堂中轴线、四张学院长桌尽头与高台台阶之间的
  // 平坦石板仪式区，正面朝北 (+Y) 迎向走进大礼堂的玩家，缩放 1.35×，零穿模零浮空。
  // 严格遵守主游戏 game.js 的 Three.js 白名单与 Z-UP 坐标系。
  // =========================================================================
  function createSortingHatEasterEgg(THREE, scene, uniforms) {
    const group = new THREE.Object3D();
    group.name = 'EasterEgg_GreatHall_SortingHat';

    const BASE_X = 90.0;
    const BASE_Y = -127.4;
    const BASE_Z = 54.062;
    const SCALE = 1.35;
    const STOOL_HEIGHT = 0.78;

    group.position.set(BASE_X, BASE_Y, BASE_Z);
    group.scale.set(SCALE, SCALE, SCALE);

    // 四学院数据
    const HOUSES = [
      {
        id: 'gryffindor',
        name: '格兰芬多！',
        en: 'GRYFFINDOR',
        c1: new THREE.Color(0.92, 0.14, 0.11),
        c2: new THREE.Color(0.98, 0.76, 0.22),
        crest: 'assets/crest_gryffindor.jpg',
        thinkLine: '✦ 分院帽喃喃道：“嗯……很难决定啊……充满勇气，头脑也不错，还有一颗渴望证明自己的心……”',
        shoutLine: '✦ 分院帽高声宣读：【格兰芬多 · GRYFFINDOR】！“你的胆识与骑士精神无与伦比！”',
      },
      {
        id: 'ravenclaw',
        name: '拉文克劳！',
        en: 'RAVENCLAW',
        c1: new THREE.Color(0.12, 0.36, 0.94),
        c2: new THREE.Color(0.82, 0.64, 0.36),
        crest: 'assets/crest_ravenclaw.jpg',
        thinkLine: '✦ 分院帽喃喃道：“噢，真有意思……多么敏锐而求知若渴的头脑，智慧的火花在闪烁……”',
        shoutLine: '✦ 分院帽高声宣读：【拉文克劳 · RAVENCLAW】！“过人的才智是人类最大的财富！”',
      },
      {
        id: 'hufflepuff',
        name: '赫奇帕奇！',
        en: 'HUFFLEPUFF',
        c1: new THREE.Color(0.96, 0.76, 0.12),
        c2: new THREE.Color(0.28, 0.24, 0.16),
        crest: 'assets/crest_hufflepuff.jpg',
        thinkLine: '✦ 分院帽喃喃道：“啊……我看到了正直、忠诚与不畏辛劳的耐心，真是一颗金子般的心……”',
        shoutLine: '✦ 分院帽高声宣读：【赫奇帕奇 · HUFFLEPUFF】！“忠厚诚实、勤勉坚韧，最适合你的归宿！”',
      },
      {
        id: 'slytherin',
        name: '斯莱特林！',
        en: 'SLYTHERIN',
        c1: new THREE.Color(0.08, 0.74, 0.34),
        c2: new THREE.Color(0.76, 0.84, 0.82),
        crest: 'assets/crest_slytherin.jpg',
        thinkLine: '✦ 分院帽喃喃道：“唔……颇具野心，足智多谋，绝不轻易屈服……或许它能助你成就伟业……”',
        shoutLine: '✦ 分院帽高声宣读：【斯莱特林 · SLYTHERIN】！“精明与雄心将引领你走向辉煌！”',
      },
    ];

    // 通过 CanvasTexture 预加载四学院院徽（兼容主游戏白名单）
    const crestTextures = {};
    for (let i = 0; i < HOUSES.length; i++) {
      const h = HOUSES[i];
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#181410';
      ctx.fillRect(0, 0, 256, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      crestTextures[h.id] = tex;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.clearRect(0, 0, 256, 256);
        const s = Math.min(img.width, img.height);
        const sx = (img.width - s) * 0.5;
        const sy = (img.height - s) * 0.5;
        ctx.drawImage(img, sx, sy, s, s, 0, 0, 256, 256);
        tex.needsUpdate = true;
      };
      img.src = h.crest;
    }

    // -----------------------------------------------------------------------
    // 纯 JS 几何构造工具（严格遵守白名单）
    // -----------------------------------------------------------------------
    function makeLatheZ(profile, segs, capBottom, capTop) {
      const pos = [];
      const norm = [];
      const uvs = [];
      const idx = [];
      const rows = profile.length;
      for (let r = 0; r < rows; r++) {
        const rad = profile[r][0];
        const z = profile[r][1];
        const rPrev = profile[Math.max(0, r - 1)];
        const rNext = profile[Math.min(rows - 1, r + 1)];
        const dr = rNext[0] - rPrev[0];
        const dz = rNext[1] - rPrev[1];
        const nl = Math.hypot(dz, dr) || 1;
        const nr = dz / nl;
        const nz = -dr / nl;
        const v = r / (rows - 1);
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const a = u * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          pos.push(ca * rad, sa * rad, z);
          norm.push(ca * nr, sa * nr, nz);
          uvs.push(u, v);
        }
      }
      const stride = segs + 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      if (capBottom && profile[0][0] > 1e-4) {
        const rad = profile[0][0];
        const z = profile[0][1];
        const centerIdx = pos.length / 3;
        pos.push(0, 0, z);
        norm.push(0, 0, -1);
        uvs.push(0.5, 0.5);
        const ringStart = pos.length / 3;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          pos.push(Math.cos(a) * rad, Math.sin(a) * rad, z);
          norm.push(0, 0, -1);
          uvs.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
        }
        for (let s = 0; s < segs; s++) {
          idx.push(centerIdx, ringStart + s + 1, ringStart + s);
        }
      }
      if (capTop && profile[rows - 1][0] > 1e-4) {
        const rad = profile[rows - 1][0];
        const z = profile[rows - 1][1];
        const centerIdx = pos.length / 3;
        pos.push(0, 0, z);
        norm.push(0, 0, 1);
        uvs.push(0.5, 0.5);
        const ringStart = pos.length / 3;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          pos.push(Math.cos(a) * rad, Math.sin(a) * rad, z);
          norm.push(0, 0, 1);
          uvs.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a));
        }
        for (let s = 0; s < segs; s++) {
          idx.push(centerIdx, ringStart + s, ringStart + s + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      return geo;
    }

    function makeStrut(p0, p1, r0, r1, segs, rings, bulgeFn) {
      const dir = new THREE.Vector3().subVectors(p1, p0);
      const zAxis = dir.clone().normalize();
      const ref = Math.abs(zAxis.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const xAxis = new THREE.Vector3().crossVectors(ref, zAxis).normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

      const pos = [];
      const norm = [];
      const uvs = [];
      const idx = [];
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        const baseR = r0 + (r1 - r0) * t;
        const rad = bulgeFn ? baseR * bulgeFn(t) : baseR;
        const cx = p0.x + dir.x * t;
        const cy = p0.y + dir.y * t;
        const cz = p0.z + dir.z * t;
        for (let s = 0; s <= segs; s++) {
          const a = (s / segs) * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const nx = xAxis.x * ca + yAxis.x * sa;
          const ny = xAxis.y * ca + yAxis.y * sa;
          const nz = xAxis.z * ca + yAxis.z * sa;
          pos.push(cx + nx * rad, cy + ny * rad, cz + nz * rad);
          norm.push(nx, ny, nz);
          uvs.push(s / segs, t);
        }
      }
      const stride = segs + 1;
      for (let i = 0; i < rings; i++) {
        for (let s = 0; s < segs; s++) {
          const a = i * stride + s;
          const b = a + 1;
          const c = (i + 1) * stride + s;
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      return geo;
    }

    // -----------------------------------------------------------------------
    // 1. 四脚古旧橡木高凳
    // -----------------------------------------------------------------------
    const stoolGroup = new THREE.Object3D();
    group.add(stoolGroup);

    const woodMat = new THREE.ShaderMaterial({
      uniforms: {
        uMagicColor: { value: new THREE.Color(1.0, 0.78, 0.42) },
        uMagicGlow: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWPos;
        varying vec3 vLPos;
        varying vec3 vWNorm;
        void main() {
          vLPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWPos = wp.xyz;
          vWNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uMagicColor;
        uniform float uMagicGlow;
        varying vec3 vWPos;
        varying vec3 vLPos;
        varying vec3 vWNorm;

        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec3 N = normalize(vWNorm);
          vec3 V = normalize(cameraPosition - vWPos);

          float grain = sin((vLPos.x * 16.0 + vLPos.y * 9.0 + noise(vLPos.xy * 8.0) * 3.5) * 3.14159);
          float fine = noise(vec2(vLPos.x * 32.0 + vLPos.z * 20.0, vLPos.y * 32.0));
          float woodTone = 0.5 + 0.5 * grain;
          vec3 darkOak = vec3(0.11, 0.065, 0.038);
          vec3 warmOak = vec3(0.24, 0.145, 0.082);
          vec3 baseCol = mix(darkOak, warmOak, woodTone * 0.65 + fine * 0.35);

          float radial = length(vLPos.xy);
          float topAO = smoothstep(0.05, 0.25, radial);
          if (N.z > 0.7) {
            baseCol *= mix(0.62, 1.08, topAO);
          }

          vec3 L1 = normalize(vec3(0.55, 0.85, 0.95));
          vec3 L2 = normalize(vec3(-0.7, -0.5, 0.55));
          float diff1 = max(dot(N, L1), 0.0);
          float diff2 = max(dot(N, L2), 0.0);
          vec3 H1 = normalize(L1 + V);
          float spec = pow(max(dot(N, H1), 0.0), 22.0) * 0.22;

          vec3 col = baseCol * (vec3(0.24, 0.20, 0.18) + vec3(1.15, 0.86, 0.54) * diff1 + vec3(0.32, 0.42, 0.64) * diff2);
          col += vec3(0.95, 0.75, 0.48) * spec;

          float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
          col += uMagicColor * (uMagicGlow * (0.14 + 0.35 * rim + 0.22 * max(N.z, 0.0)));

          col = 1.0 - exp(-col * 1.10);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const seatProfile = [
      [0.215, STOOL_HEIGHT - 0.068],
      [0.222, STOOL_HEIGHT - 0.058],
      [0.222, STOOL_HEIGHT - 0.044],
      [0.245, STOOL_HEIGHT - 0.042],
      [0.262, STOOL_HEIGHT - 0.032],
      [0.266, STOOL_HEIGHT - 0.014],
      [0.258, STOOL_HEIGHT - 0.003],
      [0.242, STOOL_HEIGHT],
    ];
    stoolGroup.add(new THREE.Mesh(makeLatheZ(seatProfile, 36, true, true), woodMat));

    const legTopR = 0.175;
    const legBotR = 0.255;
    const legAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const legTopPts = [];
    const legBotPts = [];

    for (let i = 0; i < 4; i++) {
      const a = legAngles[i];
      const pTop = new THREE.Vector3(Math.cos(a) * legTopR, Math.sin(a) * legTopR, STOOL_HEIGHT - 0.045);
      const pBot = new THREE.Vector3(Math.cos(a) * legBotR, Math.sin(a) * legBotR, 0.0);
      legTopPts.push(pTop);
      legBotPts.push(pBot);

      const legGeo = makeStrut(pBot, pTop, 0.021, 0.031, 12, 16, (t) => {
        let f = 1.0;
        f += 0.16 * Math.exp(-Math.pow((t - 0.78) / 0.055, 2));
        f += 0.14 * Math.exp(-Math.pow((t - 0.28) / 0.05, 2));
        f -= 0.12 * Math.exp(-Math.pow((t - 0.68) / 0.04, 2));
        return f;
      });
      stoolGroup.add(new THREE.Mesh(legGeo, woodMat));
    }

    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const tList = [0.27, 0.74];
      for (let k = 0; k < tList.length; k++) {
        const tH = tList[k];
        const a0 = new THREE.Vector3().lerpVectors(legBotPts[i], legTopPts[i], tH);
        const a1 = new THREE.Vector3().lerpVectors(legBotPts[j], legTopPts[j], tH);
        const rad = tH < 0.5 ? 0.0155 : 0.017;
        const rung = makeStrut(a0, a1, rad, rad, 10, 6, (t) => 1.0 + 0.12 * Math.sin(t * Math.PI));
        stoolGroup.add(new THREE.Mesh(rung, woodMat));
      }
    }

    // -----------------------------------------------------------------------
    // 2. 分院帽本体（连续网格 + 五官褶皱 + GPU 实时张嘴/皱眉/摇尖动画）
    // -----------------------------------------------------------------------
    const hatRoot = new THREE.Object3D();
    hatRoot.position.set(0, 0, STOOL_HEIGHT);
    group.add(hatRoot);

    function buildSortingHatGeometry() {
      const U_SEGS = 96;
      const V_SEGS = 84;
      const pos = [];
      const uvs = [];
      const faceMask = [];
      const creaseAO = [];

      function smoothstep(e0, e1, x) {
        const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
      }

      function spineOffset(h) {
        const bend1 = Math.pow(h, 1.85);
        const bend2 = Math.pow(Math.max(0, h - 0.38) / 0.62, 2.2);
        const ox = 0.055 * bend1 + 0.145 * bend2;
        const oy = -0.025 * bend1 - 0.115 * bend2;
        const zDrop = -0.155 * Math.pow(Math.max(0, h - 0.52) / 0.48, 2.35);
        return { ox, oy, zDrop };
      }

      for (let iv = 0; iv <= V_SEGS; iv++) {
        const v = iv / V_SEGS;
        for (let iu = 0; iu <= U_SEGS; iu++) {
          const u = iu / U_SEGS;
          const theta = (u - 0.5) * Math.PI * 2.0;
          const dirX = Math.sin(theta);
          const dirY = Math.cos(theta);

          let x = 0, y = 0, z = 0;
          let mUpper = 0, mLower = 0, browW = 0, tipW = 0;
          let ao = 1.0;

          if (v <= 0.30) {
            let tBrim;
            let isUnder = 0;
            if (v < 0.08) {
              isUnder = 1;
              tBrim = 1.0 - v / 0.08;
            } else {
              tBrim = (v - 0.08) / 0.22;
            }

            const outerR = 0.325
              + 0.028 * Math.cos(theta - 0.4)
              + 0.018 * Math.cos(2.0 * theta + 0.7)
              + 0.012 * Math.sin(3.0 * theta - 0.3);
            const innerR = 0.168 + 0.010 * Math.cos(2.0 * theta);

            const edgeWeight = Math.pow(1.0 - tBrim, 1.35);
            const waveZ = (0.028 * Math.sin(2.0 * theta + 0.5)
              + 0.016 * Math.cos(3.0 * theta - 0.9)
              + 0.012 * Math.sin(theta + 1.1)) * edgeWeight;

            if (isUnder) {
              const k = v / 0.08;
              const rad = innerR * 0.88 + (outerR - innerR * 0.88) * k;
              const baseZ = 0.004 + 0.018 * k + waveZ * k;
              const thick = -0.009 * Math.sin(k * Math.PI);
              x = dirX * rad;
              y = dirY * rad;
              z = Math.max(0.002, baseZ + thick);
              ao = 0.35 + 0.35 * k;
            } else {
              const curve = smoothstep(0.0, 1.0, tBrim);
              const rad = outerR + (innerR - outerR) * curve;
              const baseZ = 0.022 + 0.026 * Math.pow(curve, 1.6) + waveZ;
              const brimFold = 0.005 * Math.sin(theta * 7.0 + tBrim * 3.0) * (1.0 - curve * 0.5);
              x = dirX * rad;
              y = dirY * rad;
              z = Math.max(0.004, baseZ + brimFold);
              ao = 0.88 - 0.22 * smoothstep(0.72, 1.0, tBrim);
            }
          } else {
            const h = (v - 0.30) / 0.70;
            const crownHeight = 0.64;

            let rBase = 0.168 * Math.pow(1.0 - h, 0.82);
            rBase += 0.026 * Math.sin(h * Math.PI) * (1.0 - smoothstep(0.55, 0.9, h));
            rBase = Math.max(0.0025, rBase);

            let r = rBase * (1.0 + 0.06 * Math.cos(2.0 * theta) + 0.04 * Math.sin(3.0 * theta + h * 4.5));
            const sagWave = Math.sin(h * 15.0 + 0.4 * Math.cos(theta * 2.0)) * 0.009 * (1.0 - h * 0.55);
            const sideCrease = Math.cos(theta * 4.0 + h * 5.2) * 0.0065 * Math.sin(h * Math.PI);
            r += sagWave + sideCrease;

            const localZ = 0.048 + h * crownHeight;
            const absT = Math.abs(theta);
            const frontFace = Math.exp(-Math.pow(theta / 0.85, 2));

            // 宽大裂口嘴巴
            const mouthCenterH = 0.195 - 0.028 * Math.cos(theta * 2.2) * smoothstep(0.0, 0.8, absT);
            const mouthHalfSpan = 0.72;
            const mouthHoriz = smoothstep(mouthHalfSpan + 0.18, mouthHalfSpan - 0.22, absT);
            const dMouth = h - mouthCenterH;

            const mouthCavity = Math.exp(-Math.pow(dMouth / 0.026, 2)) * mouthHoriz;
            const upperLip = Math.exp(-Math.pow((dMouth - 0.042) / 0.032, 2)) * mouthHoriz;
            const lowerLip = Math.exp(-Math.pow((dMouth + 0.038) / 0.028, 2)) * mouthHoriz;

            r -= 0.046 * mouthCavity;
            r += 0.024 * upperLip;
            r += 0.018 * lowerLip;
            ao -= 0.76 * mouthCavity;
            ao += 0.12 * upperLip;

            mUpper = smoothstep(0.0, 0.025, dMouth) * Math.exp(-Math.pow((dMouth - 0.04) / 0.095, 2)) * mouthHoriz;
            mLower = smoothstep(0.0, 0.025, -dMouth) * Math.exp(-Math.pow((dMouth + 0.035) / 0.07, 2)) * mouthHoriz;

            // 深邃眼窝
            const eyeH = 0.375;
            const eyeLeft = Math.exp(-Math.pow((theta - 0.37) / 0.20, 2) - Math.pow((h - eyeH) / 0.052, 2));
            const eyeRight = Math.exp(-Math.pow((theta + 0.37) / 0.20, 2) - Math.pow((h - eyeH) / 0.052, 2));
            const eyeHollow = Math.max(eyeLeft, eyeRight);

            r -= 0.038 * eyeHollow;
            ao -= 0.68 * eyeHollow;

            // 八字眉骨褶皱
            const browHLeft = 0.435 + 0.055 * (absT - 0.28);
            const browBand = Math.exp(-Math.pow((h - browHLeft) / 0.036, 2));
            const browHoriz = smoothstep(0.06, 0.20, absT) * smoothstep(0.86, 0.56, absT);
            const browRidge = browBand * browHoriz;

            r += 0.030 * browRidge;
            ao += 0.14 * browRidge;
            browW = browRidge;

            // 鼻梁折痕与眉心竖纹
            const bridgeCrease = Math.exp(-Math.pow(theta / 0.10, 2))
              * smoothstep(0.24, 0.32, h) * smoothstep(0.56, 0.44, h);
            r += 0.015 * bridgeCrease;
            const frownLine = Math.exp(-Math.pow(theta / 0.045, 2))
              * Math.exp(-Math.pow((h - 0.445) / 0.042, 2));
            r -= 0.016 * frownLine;
            ao -= 0.42 * frownLine;

            // 中段深斜褶
            const bendCreaseH = 0.58 + 0.06 * Math.sin(theta - 0.6);
            const bendCrease = Math.exp(-Math.pow((h - bendCreaseH) / 0.032, 2))
              * (0.5 + 0.5 * Math.sin(theta + 0.8));
            r -= 0.016 * bendCrease * (1.0 - 0.4 * frontFace);
            ao -= 0.36 * bendCrease;

            const sp = spineOffset(h);
            x = dirX * r + sp.ox;
            y = dirY * r + sp.oy;
            z = localZ + sp.zDrop;

            tipW = Math.pow(smoothstep(0.22, 1.0, h), 1.45);
          }

          pos.push(x, y, z);
          uvs.push(u, v);
          faceMask.push(mUpper, mLower, browW, tipW);
          creaseAO.push(Math.max(0.12, Math.min(1.15, ao)));
        }
      }

      const idx = [];
      const stride = U_SEGS + 1;
      for (let iv = 0; iv < V_SEGS; iv++) {
        for (let iu = 0; iu < U_SEGS; iu++) {
          const a = iv * stride + iu;
          const b = a + 1;
          const c = (iv + 1) * stride + iu;
          const d = c + 1;
          idx.push(a, c, d, a, d, b);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('aFaceMask', new THREE.Float32BufferAttribute(faceMask, 4));
      geo.setAttribute('aCreaseAO', new THREE.Float32BufferAttribute(creaseAO, 1));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }

    const hatUniforms = {
      uTime: { value: 0 },
      uMouthOpen: { value: 0.08 },
      uBrowFurrow: { value: 0.0 },
      uTipSwayX: { value: 0.0 },
      uTipSwayY: { value: 0.0 },
      uMagicColor: { value: new THREE.Color(1.0, 0.78, 0.38) },
      uMagicGlow: { value: 0.0 },
    };

    const hatMat = new THREE.ShaderMaterial({
      uniforms: hatUniforms,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aFaceMask;
        attribute float aCreaseAO;

        uniform float uTime;
        uniform float uMouthOpen;
        uniform float uBrowFurrow;
        uniform float uTipSwayX;
        uniform float uTipSwayY;

        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying vec2 vUv;
        varying float vAO;
        varying float vMouthCavity;

        void main() {
          vUv = uv;
          vAO = aCreaseAO;

          vec3 p = position;
          vec3 n = normal;

          float mUpper = aFaceMask.x;
          float mLower = aFaceMask.y;
          float browW  = aFaceMask.z;
          float tipW   = aFaceMask.w;

          float breath = sin(uTime * 1.9) * 0.0045 * smoothstep(0.05, 0.45, p.z);
          p.xy *= (1.0 + breath * 1.8);
          p.z  += breath;

          p.z += mUpper * uMouthOpen * 0.052;
          p.y += mUpper * uMouthOpen * 0.022;
          p.z -= mLower * uMouthOpen * 0.024;
          p.y += mLower * uMouthOpen * 0.010;

          p.z -= browW * uBrowFurrow * 0.024;
          p.y += browW * abs(uBrowFurrow) * 0.010;

          p.x += tipW * uTipSwayX;
          p.y += tipW * uTipSwayY;
          p.z -= tipW * (uTipSwayX * uTipSwayX + uTipSwayY * uTipSwayY) * 0.35;

          vMouthCavity = clamp((1.0 - aCreaseAO) * (mUpper + mLower + 0.35), 0.0, 1.0);

          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWPos = wp.xyz;
          vWNorm = normalize(mat3(modelMatrix) * n);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uMouthOpen;
        uniform vec3 uMagicColor;
        uniform float uMagicGlow;

        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying vec2 vUv;
        varying float vAO;
        varying float vMouthCavity;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.07;
            a *= 0.5;
          }
          return v;
        }

        vec2 evalPatch(vec2 uv, vec2 center, vec2 halfSize, float rot) {
          vec2 d = uv - center;
          if (d.x > 0.5) d.x -= 1.0;
          if (d.x < -0.5) d.x += 1.0;
          float c = cos(rot), s = sin(rot);
          vec2 r = vec2(c * d.x - s * d.y, s * d.x + c * d.y);
          float jitter = (noise(r * 38.0 + center * 19.0) - 0.5) * 0.006;
          vec2 q = abs(r) - halfSize + jitter;
          float sdf = max(q.x, q.y);
          float mask = 1.0 - smoothstep(-0.002, 0.003, sdf);
          float borderBand = smoothstep(0.007, 0.002, abs(sdf + 0.0025));
          float perim = (abs(q.x) > abs(q.y)) ? r.y : r.x;
          float dash = smoothstep(0.15, 0.55, sin(perim * 260.0));
          float stitch = borderBand * dash;
          return vec2(mask, stitch);
        }

        void main() {
          vec3 N = normalize(vWNorm);
          if (!gl_FrontFacing) N = -N;
          vec3 V = normalize(cameraPosition - vWPos);

          vec2 leatherUV = vec2(vUv.x * 10.0, vUv.y * 8.0);
          float grainBig  = fbm(leatherUV * 1.4);
          float grainFine = noise(leatherUV * 18.0);
          float crackNoise = abs(noise(leatherUV * 7.5 + grainBig * 2.0) - 0.5);
          float cracks = 1.0 - smoothstep(0.0, 0.075, crackNoise);

          vec3 deepLeather = vec3(0.115, 0.072, 0.044);
          vec3 midLeather  = vec3(0.245, 0.158, 0.095);
          vec3 wornLeather = vec3(0.355, 0.245, 0.155);

          vec3 colBase = mix(deepLeather, midLeather, grainBig * 0.8 + grainFine * 0.2);
          float wear = smoothstep(0.62, 1.02, vAO) * 0.45 + cracks * 0.18;
          colBase = mix(colBase, wornLeather, clamp(wear, 0.0, 0.55));

          vec2 p1 = evalPatch(vUv, vec2(0.36, 0.66), vec2(0.055, 0.048), 0.28);
          vec2 p2 = evalPatch(vUv, vec2(0.69, 0.52), vec2(0.068, 0.052), -0.35);
          vec2 p3 = evalPatch(vUv, vec2(0.14, 0.24), vec2(0.058, 0.036), 0.15);

          colBase = mix(colBase, vec3(0.29, 0.185, 0.108) * (0.85 + 0.3 * grainFine), p1.x * 0.85);
          colBase = mix(colBase, vec3(0.16, 0.098, 0.062) * (0.85 + 0.3 * grainFine), p2.x * 0.85);
          colBase = mix(colBase, vec3(0.26, 0.175, 0.115) * (0.85 + 0.3 * grainFine), p3.x * 0.80);

          float stitch = clamp(p1.y + p2.y + p3.y, 0.0, 1.0);
          float bandLine = smoothstep(0.012, 0.002, abs(vUv.y - 0.315)) * smoothstep(0.1, 0.6, sin(vUv.x * 320.0));
          stitch = max(stitch, bandLine * 0.75);
          colBase = mix(colBase, vec3(0.48, 0.38, 0.24), stitch * 0.78);

          vec3 dPdx = dFdx(vWPos);
          vec3 dPdy = dFdy(vWPos);
          float bump = (grainBig * 0.65 + grainFine * 0.35 - 0.5) * 0.04;
          vec3 bumpN = normalize(N - (dPdx * dFdx(bump) + dPdy * dFdy(bump)) * 3.5);
          N = normalize(mix(N, bumpN, 0.35));

          vec3 L1 = normalize(vec3(0.48, 0.82, 0.88));
          vec3 L2 = normalize(vec3(-0.72, 0.35, 0.45));
          vec3 L3 = normalize(vec3(-0.25, -0.85, 0.72));

          float d1 = max(dot(N, L1), 0.0);
          float d2 = max(dot(N, L2), 0.0);
          float d3 = max(dot(N, L3), 0.0);

          float ndv = max(dot(N, V), 0.0);
          float sheen = pow(1.0 - ndv, 3.2) * 0.28;
          vec3 H1 = normalize(L1 + V);
          float spec = pow(max(dot(N, H1), 0.0), 18.0) * 0.16 * vAO;

          float aoFactor = clamp(vAO - vMouthCavity * uMouthOpen * 0.42, 0.06, 1.15);

          vec3 ambient = vec3(0.28, 0.22, 0.17) * aoFactor;
          vec3 diffuse = (vec3(1.22, 0.88, 0.52) * d1
                        + vec3(0.55, 0.38, 0.22) * d2
                        + vec3(0.32, 0.44, 0.68) * d3) * aoFactor;

          vec3 col = colBase * (ambient + diffuse);
          col += vec3(0.88, 0.66, 0.40) * spec;
          col += vec3(0.52, 0.40, 0.28) * sheen * aoFactor;

          float magicRim = pow(1.0 - ndv, 2.2);
          col += uMagicColor * (uMagicGlow * (0.10 + 0.56 * magicRim) * (0.45 + 0.55 * aoFactor));

          float mouthInner = smoothstep(0.45, 0.92, vMouthCavity) * uMouthOpen * uMagicGlow;
          col += uMagicColor * mouthInner * 0.30;

          col = 1.0 - exp(-col * 1.12);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const hatMesh = new THREE.Mesh(buildSortingHatGeometry(), hatMat);
    hatRoot.add(hatMesh);

    // -----------------------------------------------------------------------
    // 3. 分院仪式特效：菲涅尔羽化学院光柱 + 悬浮发光院徽 + 满场双色星火
    // -----------------------------------------------------------------------
    const vfxGroup = new THREE.Object3D();
    group.add(vfxGroup);

    function makeAuraCylinder(rBot, rTop, height, segs) {
      const pos = [];
      const norm = [];
      const uvs = [];
      const idx = [];
      for (let iy = 0; iy <= 24; iy++) {
        const v = iy / 24;
        const z = v * height;
        const r = rBot + (rTop - rBot) * Math.pow(v, 0.85) + 0.04 * Math.sin(v * Math.PI);
        for (let ix = 0; ix <= segs; ix++) {
          const u = ix / segs;
          const a = u * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          pos.push(ca * r, sa * r, z);
          norm.push(ca, sa, 0);
          uvs.push(u, v);
        }
      }
      const stride = segs + 1;
      for (let iy = 0; iy < 24; iy++) {
        for (let ix = 0; ix < segs; ix++) {
          const a = iy * stride + ix;
          const b = a + 1;
          const c = (iy + 1) * stride + ix;
          const d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      return geo;
    }

    const auraUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0.0 },
      uColor1: { value: new THREE.Color(0.95, 0.72, 0.25) },
      uColor2: { value: new THREE.Color(0.92, 0.14, 0.11) },
    };

    const auraMat = new THREE.ShaderMaterial({
      uniforms: auraUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWPos = wp.xyz;
          vWNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        varying vec2 vUv;
        varying vec3 vWPos;
        varying vec3 vWNorm;

        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          if (uIntensity < 0.005) discard;
          float v = vUv.y;
          float vFade = smoothstep(0.0, 0.20, v) * (1.0 - smoothstep(0.58, 1.0, v));

          vec3 V = normalize(cameraPosition - vWPos);
          float edgeSoft = pow(abs(dot(normalize(vWNorm), V)), 1.85);

          float spiral1 = sin((vUv.x * 6.28318 * 3.0) + v * 10.0 - uTime * 3.2);
          float spiral2 = sin((vUv.x * 6.28318 * 5.0) - v * 7.5 - uTime * 2.1);
          float ribbon = smoothstep(0.20, 0.95, spiral1 * 0.6 + spiral2 * 0.4);

          float n = noise(vec2(vUv.x * 12.0 + uTime * 0.4, v * 6.0 - uTime * 1.4));
          float alpha = vFade * edgeSoft * (0.16 + 0.56 * ribbon * n) * uIntensity;

          vec3 col = mix(uColor1, uColor2, 0.35 + 0.35 * sin(v * 6.0 - uTime * 2.0));
          col = 1.0 - exp(-col * 1.10);
          gl_FragColor = vec4(col * alpha * 0.85, alpha);
        }
      `,
    });

    const auraMesh = new THREE.Mesh(makeAuraCylinder(0.40, 0.72, 2.55, 36), auraMat);
    auraMesh.position.set(0, 0, 0.08);
    auraMesh.renderOrder = 4;
    vfxGroup.add(auraMesh);

    const crestUniforms = {
      uTime: { value: 0 },
      uAlpha: { value: 0.0 },
      uMap: { value: crestTextures.gryffindor },
      uColor1: { value: new THREE.Color(0.92, 0.14, 0.11) },
      uColor2: { value: new THREE.Color(0.98, 0.76, 0.22) },
    };

    const crestMat = new THREE.ShaderMaterial({
      uniforms: crestUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uAlpha;
        uniform sampler2D uMap;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        varying vec2 vUv;

        void main() {
          if (uAlpha < 0.005) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);

          float innerMask = 1.0 - smoothstep(0.58, 0.78, r);
          float ring = smoothstep(0.84, 0.74, r) * smoothstep(0.64, 0.72, r);
          float halo = exp(-r * r * 2.6) * 0.42;

          float off = 0.006;
          vec3 tex = (
            texture2D(uMap, vUv).rgb * 0.44 +
            texture2D(uMap, vUv + vec2(off, 0.0)).rgb * 0.14 +
            texture2D(uMap, vUv - vec2(off, 0.0)).rgb * 0.14 +
            texture2D(uMap, vUv + vec2(0.0, off)).rgb * 0.14 +
            texture2D(uMap, vUv - vec2(0.0, off)).rgb * 0.14
          );

          float ang = atan(p.y, p.x);
          float shimmer = 0.7 + 0.3 * sin(ang * 6.0 - uTime * 3.0);

          vec3 col = tex * innerMask * 1.05 + mix(uColor1, uColor2, shimmer) * (ring * 1.05 + halo * 0.55);
          col = 1.0 - exp(-col * 1.10);

          float a = clamp(innerMask * 0.92 + ring * 0.85 + halo * 0.52, 0.0, 1.0) * uAlpha;
          gl_FragColor = vec4(col, a);
        }
      `,
    });

    const crestGeo = new THREE.PlaneGeometry(0.86, 0.86);
    crestGeo.rotateX(Math.PI * 0.5);
    const crestMesh = new THREE.Mesh(crestGeo, crestMat);
    crestMesh.position.set(0, 0, 2.02);
    crestMesh.renderOrder = 5;
    vfxGroup.add(crestMesh);

    const SPARK_COUNT = 180;
    const sparkSeeds = new Float32Array(SPARK_COUNT * 4);
    const sparkPos = new Float32Array(SPARK_COUNT * 3);
    for (let i = 0; i < SPARK_COUNT; i++) {
      sparkSeeds[i * 4 + 0] = Math.random() * Math.PI * 2;
      sparkSeeds[i * 4 + 1] = 0.28 + Math.random() * 1.05;
      sparkSeeds[i * 4 + 2] = Math.random();
      sparkSeeds[i * 4 + 3] = 0.55 + Math.random() * 0.95;
      sparkPos[i * 3 + 0] = 0;
      sparkPos[i * 3 + 1] = 0;
      sparkPos[i * 3 + 2] = 0.8;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(sparkSeeds, 4));

    const sparkUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 0.14 },
      uBurst: { value: 0.0 },
      uPixels: uniforms.pixels,
      uColor1: { value: new THREE.Color(1.0, 0.82, 0.42) },
      uColor2: { value: new THREE.Color(1.0, 0.92, 0.68) },
    };

    const sparkMat = new THREE.ShaderMaterial({
      uniforms: sparkUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uIntensity;
        uniform float uBurst;
        uniform float uPixels;
        varying float vLife;
        varying float vMix;
        void main() {
          float life = fract(aSeed.z + uTime * (0.14 + uBurst * 0.24) * aSeed.w);
          vLife = life;
          vMix = fract(aSeed.x * 3.17);

          float ang = aSeed.x + uTime * (0.45 + uBurst * 0.85) * (0.6 + 0.4 * aSeed.w);
          float rad = aSeed.y * (0.65 + 0.75 * life + uBurst * 0.45 * sin(life * 3.14159));
          vec3 p = vec3(
            cos(ang) * rad,
            sin(ang) * rad,
            0.55 + life * (1.55 + uBurst * 1.15)
          );
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (0.045 + 0.055 * uBurst) * uPixels * (0.55 + 0.45 * sin(life * 3.14159)) / max(1.2, -mv.z);
          gl_PointSize = clamp(sz, 1.5, 18.0);
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform vec3 uColor1;
        uniform vec3 uColor2;
        varying float vLife;
        varying float vMix;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r2 = dot(d, d);
          if (r2 > 0.25) discard;
          float soft = exp(-r2 * 14.0);
          float fade = smoothstep(0.0, 0.16, vLife) * (1.0 - smoothstep(0.68, 1.0, vLife));
          vec3 col = mix(uColor1, uColor2, vMix);
          col = 1.0 - exp(-col * 1.1);
          gl_FragColor = vec4(col * soft * fade * uIntensity, soft * fade * uIntensity);
        }
      `,
    });
    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    sparkPoints.frustumCulled = false;
    sparkPoints.renderOrder = 6;
    vfxGroup.add(sparkPoints);

    scene.add(group);

    // -----------------------------------------------------------------------
    // 4. 分院仪式状态机（使用真实挂钟 clock 计时，避免静止节流时变慢）
    // -----------------------------------------------------------------------
    const state = {
      phase: 'idle',
      phaseStartClock: -1,
      house: HOUSES[0],
      lastHouseIdx: -1,
      lastClock: -1,
    };

    const curMagicCol = new THREE.Color(1.0, 0.78, 0.38);
    const goldCol = new THREE.Color(1.0, 0.78, 0.36);

    function triggerSort() {
      let idx = Math.floor(Math.random() * HOUSES.length);
      if (idx === state.lastHouseIdx) idx = (idx + 1) % HOUSES.length;
      state.lastHouseIdx = idx;
      const chosen = HOUSES[idx];

      state.house = chosen;
      state.phase = 'thinking';
      state.phaseStartClock = state.lastClock >= 0 ? state.lastClock : -1;
      crestUniforms.uMap.value = crestTextures[chosen.id];

      window.__HOGWARTS_UI__?.toast(chosen.thinkLine);
      return chosen;
    }

    return {
      group,
      triggerSort,
      isNear(camPos) {
        if (!camPos) return false;
        return (
          camPos.x > 72 && camPos.x < 108 &&
          camPos.y < -66 && camPos.y > -148 &&
          camPos.z > 52 && camPos.z < 88
        );
      },
      update(clock, camPos, reflecting, enabled) {
        if (!enabled || reflecting) {
          group.visible = false;
          return false;
        }
        const near =
          camPos &&
          camPos.x > 64 && camPos.x < 116 &&
          camPos.y < -45 && camPos.y > -156 &&
          camPos.z > 48 && camPos.z < 96;
        group.visible = !!near;
        if (!near) {
          state.lastClock = clock;
          return false;
        }

        const dt = state.lastClock < 0 ? 0.016 : Math.min(0.1, Math.max(0.001, clock - state.lastClock));
        state.lastClock = clock;
        if (state.phase !== 'idle' && state.phaseStartClock < 0) {
          state.phaseStartClock = clock;
        }
        const elapsed = state.phaseStartClock >= 0 ? Math.max(0, clock - state.phaseStartClock) : 0;

        let targetMouth = 0.06;
        let targetBrow = 0.0;
        let targetSwayX = Math.sin(clock * 0.85) * 0.014;
        let targetSwayY = Math.cos(clock * 0.65) * 0.008;
        let targetHoverZ = 0.0;
        let targetTiltX = 0.0;
        let targetTiltY = 0.0;
        let targetMagicGlow = 0.0;
        let targetAura = 0.0;
        let targetCrestAlpha = 0.0;
        let targetSparkInt = 0.14;
        let targetBurst = 0.0;

        if (state.phase === 'idle') {
          const quirk = Math.sin(clock * 0.42);
          if (quirk > 0.72) {
            const q = (quirk - 0.72) / 0.28;
            targetBrow = -0.35 * Math.sin(q * Math.PI);
            targetMouth = 0.06 + 0.14 * Math.sin(q * Math.PI);
            targetSwayX += 0.03 * Math.sin(q * Math.PI);
          }
          curMagicCol.lerp(goldCol, dt * 2.5);
        } else if (state.phase === 'thinking') {
          const t = elapsed;
          targetHoverZ = 0.055 * Math.sin(Math.min(1, t / 0.6) * Math.PI * 0.5) + 0.015 * Math.sin(t * 4.5);
          targetBrow = 0.88 + 0.15 * Math.sin(t * 5.0);
          const syllable = Math.max(0, Math.sin(t * 9.5) * 0.6 + Math.sin(t * 15.2) * 0.4);
          targetMouth = 0.15 + 0.62 * syllable;
          targetSwayX = Math.sin(t * 3.1) * 0.068;
          targetSwayY = Math.cos(t * 2.4) * 0.035;
          targetTiltY = Math.sin(t * 2.2) * 0.09;
          targetTiltX = -0.06 + Math.sin(t * 3.5) * 0.04;

          targetMagicGlow = 0.55;
          targetAura = 0.35 * Math.min(1, t / 0.8);
          targetSparkInt = 0.65;
          targetBurst = 0.35;
          curMagicCol.lerp(goldCol, dt * 4.0);

          if (t >= 2.65) {
            state.phase = 'announce';
            state.phaseStartClock = clock;
            window.__HOGWARTS_UI__?.toast(state.house.shoutLine);
          }
        } else if (state.phase === 'announce') {
          const t = elapsed;
          curMagicCol.lerp(state.house.c1, dt * 5.5);

          if (t < 1.35) {
            const shoutEnv = Math.sin(Math.min(1, t / 1.15) * Math.PI);
            targetHoverZ = 0.12 + 0.04 * shoutEnv;
            targetTiltX = 0.16 * shoutEnv;
            targetBrow = -0.95 * shoutEnv;
            targetMouth = 0.25 + 0.85 * Math.pow(shoutEnv, 0.65);
            targetSwayY = -0.075 * shoutEnv;
            targetSwayX = Math.sin(t * 8.0) * 0.04 * shoutEnv;
          } else if (t < 5.8) {
            const settle = Math.min(1, (t - 1.35) / 1.2);
            targetHoverZ = 0.12 * (1.0 - settle * 0.55) + 0.015 * Math.sin(t * 2.5);
            targetMouth = 0.12 + 0.18 * Math.max(0, Math.sin(t * 4.2));
            targetBrow = -0.25;
            targetSwayX = Math.sin(t * 1.8) * 0.025;
            targetSwayY = Math.sin(t * 3.0) * 0.02;
          } else {
            const fadeOut = Math.min(1, (t - 5.8) / 1.4);
            targetHoverZ = 0.05 * (1.0 - fadeOut);
            if (fadeOut >= 1) {
              state.phase = 'idle';
              state.phaseStartClock = -1;
            }
          }

          const celebFade = t < 5.6 ? Math.min(1, t / 0.45) : Math.max(0, 1.0 - (t - 5.6) / 1.5);
          targetMagicGlow = 0.92 * celebFade;
          targetAura = 0.88 * celebFade;
          targetCrestAlpha = 0.95 * celebFade;
          targetSparkInt = 0.14 + 0.90 * celebFade;
          targetBurst = 0.92 * celebFade;
        }

        const lerpK = Math.min(1, dt * 8.5);
        hatUniforms.uTime.value = clock;
        hatUniforms.uMouthOpen.value += (targetMouth - hatUniforms.uMouthOpen.value) * Math.min(1, dt * 14.0);
        hatUniforms.uBrowFurrow.value += (targetBrow - hatUniforms.uBrowFurrow.value) * lerpK;
        hatUniforms.uTipSwayX.value += (targetSwayX - hatUniforms.uTipSwayX.value) * lerpK;
        hatUniforms.uTipSwayY.value += (targetSwayY - hatUniforms.uTipSwayY.value) * lerpK;
        hatUniforms.uMagicGlow.value += (targetMagicGlow - hatUniforms.uMagicGlow.value) * lerpK;
        hatUniforms.uMagicColor.value.copy(curMagicCol);

        hatRoot.position.z += (STOOL_HEIGHT + targetHoverZ - hatRoot.position.z) * lerpK;
        hatRoot.rotation.x += (targetTiltX - hatRoot.rotation.x) * lerpK;
        hatRoot.rotation.y += (targetTiltY - hatRoot.rotation.y) * lerpK;

        woodMat.uniforms.uMagicGlow.value = hatUniforms.uMagicGlow.value;
        woodMat.uniforms.uMagicColor.value.copy(curMagicCol);

        auraUniforms.uTime.value = clock;
        auraUniforms.uIntensity.value += (targetAura - auraUniforms.uIntensity.value) * lerpK;
        auraUniforms.uColor1.value.copy(curMagicCol);
        auraUniforms.uColor2.value.copy(state.phase === 'announce' ? state.house.c2 : goldCol);

        crestUniforms.uTime.value = clock;
        crestUniforms.uAlpha.value += (targetCrestAlpha - crestUniforms.uAlpha.value) * Math.min(1, dt * 5.0);
        crestUniforms.uColor1.value.copy(state.house.c1);
        crestUniforms.uColor2.value.copy(state.house.c2);
        crestMesh.position.z = 2.02 + Math.sin(clock * 2.1) * 0.045;
        crestMesh.rotation.z = Math.sin(clock * 0.8) * 0.14;

        sparkUniforms.uTime.value = clock;
        sparkUniforms.uIntensity.value += (targetSparkInt - sparkUniforms.uIntensity.value) * lerpK;
        sparkUniforms.uBurst.value += (targetBurst - sparkUniforms.uBurst.value) * lerpK;
        sparkUniforms.uColor1.value.copy(curMagicCol);
        sparkUniforms.uColor2.value.copy(state.phase === 'announce' ? state.house.c2 : goldCol);

        return this.isNear(camPos);
      },
    };
  }

  window.HOGWARTS_EGGS.createSortingHatEasterEgg = createSortingHatEasterEgg;
})();
