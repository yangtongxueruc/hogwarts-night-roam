(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  // =========================================================================
  // 20. 魔法史前厅 · 四大学院古董星仪沙漏 (History Vestibule — Four-House Hourglasses)
  //     Surveyed world.gz coordinates (Z-UP):
  //       Camera spawn: (-63.89, 66.19, 57.56), yaw = 312 deg
  //       Forward F = (-0.743145, +0.669131, 0), Right R = (+0.669131, +0.743145, 0)
  //       Exact raycasted stone floor Z = 56.022m
  //       Verified 0-obstacle open floor bands flanking the ornate central carpet:
  //         Left  (f = 3.35 & 4.85, r = -1.72) — clears railing (f=2.34) & back bench (f=5.57)
  //         Right (f = 3.35 & 4.85, r = +1.72) — clears grandfather clock (r=+3.98) & back bench
  //       Scale = 0.56 (height 1.86m, sitting cleanly below the back wall oil paintings!)
  // =========================================================================
  window.HogwartsEggModules.createHouseHourglassesEasterEgg = function createHouseHourglassesEasterEgg(THREE, scene, camera) {
    const CAM_X = -63.89;
    const CAM_Y = 66.19;
    const FLOOR_Z = 56.022;
    // Aligned to true 300-deg castle room axis so all 4 hourglasses sit 100% flush along the stairwell stone walls!
    const YAW_ROOM = (300 * Math.PI) / 180;
    const FX = Math.sin(YAW_ROOM); // -0.866025
    const FY = Math.cos(YAW_ROOM); // +0.500000
    const RX = FY;                 // +0.500000
    const RY = -FX;                // +0.866025

    // Room center for distance checks (History Vestibule staircase & carpet zone)
    const CX = CAM_X + 4.45 * FX - 2.00 * RX;
    const CY = CAM_Y + 4.45 * FY - 2.00 * RY;
    const CZ = FLOOR_Z + 1.1;

    const NEAR_R = 12.5;
    const BUILD_R = 24.0;
    const HG_SCALE = 0.56;

    let built = false;
    let rootGroup = null;
    let targetAwake = 0;
    let awakeVal = 0;
    let targetFreeze = 0;
    let freezeVal = 0;
    let simTime = 0;
    let lastClock = -1;

    const units = [];

    // Pure BufferGeometry Sculpted Builder (outward-wound, watertight, zero Box/Cylinder/Plane.rotateX)
    class MeshBuilder {
      constructor() {
        this.pos = []; this.norm = []; this.uv = []; this.ao = []; this.idx = [];
      }
      addVertex(x, y, z, nx, ny, nz, u, v, ao) {
        const i = this.pos.length / 3;
        this.pos.push(x, y, z);
        const l = Math.hypot(nx, ny, nz) || 1;
        this.norm.push(nx / l, ny / l, nz / l);
        this.uv.push(u, v);
        this.ao.push(ao !== undefined ? ao : 1.0);
        return i;
      }
      addQuad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

      addLathe(cx, cz, profile, segs, fluteAmp, fluteCount, startAngle) {
        const s = segs || 36, fa = fluteAmp || 0, fc = fluteCount || 8, sa0 = startAngle || 0;
        const rings = profile.length;
        const base = this.pos.length / 3;
        for (let j = 0; j < rings; j++) {
          const p = profile[j];
          const pPrev = profile[Math.max(0, j - 1)];
          const pNext = profile[Math.min(rings - 1, j + 1)];
          const dy = pNext.y - pPrev.y;
          const dr = pNext.r - pPrev.r;
          const v = j / Math.max(1, rings - 1);
          for (let i = 0; i <= s; i++) {
            const u = i / s;
            const ang = sa0 + u * Math.PI * 2;
            const fl = fa > 0 ? (1.0 + fa * Math.cos(ang * fc)) : 1.0;
            const r = Math.max(0.0005, p.r * fl);
            const ca = Math.cos(ang), sa = Math.sin(ang);
            const fluteAO = fa > 0 ? (0.84 + 0.16 * Math.cos(ang * fc)) : 1.0;
            this.addVertex(cx + ca * r, p.y, cz + sa * r, ca * dy, -dr, sa * dy, u, v, (p.ao !== undefined ? p.ao : 1.0) * fluteAO);
          }
        }
        const stride = s + 1;
        for (let j = 0; j < rings - 1; j++) {
          for (let i = 0; i < s; i++) {
            const a = base + j * stride + i;
            this.addQuad(a, a + stride, a + stride + 1, a + 1);
          }
        }
      }

      addSweep(curvePts, section, closed, customUp) {
        const nPts = curvePts.length, nSec = section.length;
        const base = this.pos.length / 3;
        const tangents = [];
        for (let i = 0; i < nPts; i++) {
          const p0 = curvePts[Math.max(0, i - 1)];
          const p1 = curvePts[Math.min(nPts - 1, i + 1)];
          const tx = p1.x - p0.x, ty = p1.y - p0.y, tz = p1.z - p0.z;
          const tl = Math.hypot(tx, ty, tz) || 1;
          tangents.push([tx / tl, ty / tl, tz / tl]);
        }
        let prevN = null;
        for (let i = 0; i < nPts; i++) {
          const t = tangents[i];
          let nx, ny, nz, bx, by, bz;
          if (customUp) {
            bx = customUp[0]; by = customUp[1]; bz = customUp[2];
            nx = t[1] * bz - t[2] * by; ny = t[2] * bx - t[0] * bz; nz = t[0] * by - t[1] * bx;
            const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            bx = ny * t[2] - nz * t[1]; by = nz * t[0] - nx * t[2]; bz = nx * t[1] - ny * t[0];
          } else {
            if (!prevN) {
              let ux = 0, uy = 1, uz = 0;
              if (Math.abs(t[1]) > 0.92) { ux = 1; uy = 0; }
              nx = t[1] * uz - t[2] * uy; ny = t[2] * ux - t[0] * uz; nz = t[0] * uy - t[1] * ux;
              const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            } else {
              const d = prevN[0] * t[0] + prevN[1] * t[1] + prevN[2] * t[2];
              nx = prevN[0] - d * t[0]; ny = prevN[1] - d * t[1]; nz = prevN[2] - d * t[2];
              const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
            }
            prevN = [nx, ny, nz];
            bx = t[1] * nz - t[2] * ny; by = t[2] * nx - t[0] * nz; bz = t[0] * ny - t[1] * nx;
          }
          const cp = curvePts[i];
          const sc = cp.scale !== undefined ? cp.scale : 1.0;
          const vCoord = i / Math.max(1, nPts - 1);
          for (let j = 0; j < nSec; j++) {
            const s = section[j];
            const px = cp.x + (nx * s.u + bx * s.v) * sc;
            const py = cp.y + (ny * s.u + by * s.v) * sc;
            const pz = cp.z + (nz * s.u + bz * s.v) * sc;
            const sPrev = section[(j - 1 + nSec) % nSec];
            const sNext = section[(j + 1) % nSec];
            const du = sNext.u - sPrev.u, dv = sNext.v - sPrev.v;
            this.addVertex(px, py, pz, nx * dv - bx * du, ny * dv - by * du, nz * dv - bz * du, j / nSec, vCoord, (cp.ao !== undefined ? cp.ao : 1.0) * (s.ao !== undefined ? s.ao : 1.0));
          }
        }
        const lim = closed ? nSec : nSec - 1;
        for (let i = 0; i < nPts - 1; i++) {
          for (let j = 0; j < lim; j++) {
            const jNext = (j + 1) % nSec;
            const a = base + i * nSec + j;
            this.addQuad(a, base + (i + 1) * nSec + j, base + (i + 1) * nSec + jNext, base + i * nSec + jNext);
          }
        }
      }

      build() {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.norm), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
        geo.setAttribute('aAO', new THREE.BufferAttribute(new Float32Array(this.ao), 1));
        geo.setIndex(this.idx);
        geo.computeBoundingSphere();
        return geo;
      }
    }

    function glassRadius(y) {
      const dy = (y - 1.62) / 1.02;
      const a = Math.min(1.0, Math.abs(dy));
      const bulge = Math.sin(Math.pow(a, 0.72) * Math.PI);
      return 0.036 + 0.365 * Math.pow(Math.max(0, bulge), 0.76);
    }

    // Exact 3D Volumetric Integration Table V(y) = ∫ π r(y)² dy
    function buildVolumeLUT(y0, y1, steps) {
      const ys = new Float32Array(steps + 1);
      const vs = new Float32Array(steps + 1);
      let acc = 0;
      ys[0] = y0; vs[0] = 0;
      for (let i = 1; i <= steps; i++) {
        const ya = y0 + ((i - 1) / steps) * (y1 - y0);
        const yb = y0 + (i / steps) * (y1 - y0);
        const ra = Math.max(0.005, glassRadius(ya) - 0.015);
        const rb = Math.max(0.005, glassRadius(yb) - 0.015);
        acc += Math.PI * 0.5 * (ra * ra + rb * rb) * (yb - ya);
        ys[i] = yb;
        vs[i] = acc;
      }
      for (let i = 0; i <= steps; i++) vs[i] /= acc;
      return { ys, vs, steps };
    }

    function sampleHeightFromVol(lut, volFrac) {
      const f = Math.max(0, Math.min(1, volFrac));
      let lo = 0, hi = lut.steps;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (lut.vs[mid] < f) lo = mid + 1;
        else hi = mid;
      }
      const i1 = Math.min(lut.steps, Math.max(1, lo));
      const i0 = i1 - 1;
      const denom = Math.max(1e-6, lut.vs[i1] - lut.vs[i0]);
      return lut.ys[i0] + (lut.ys[i1] - lut.ys[i0]) * ((f - lut.vs[i0]) / denom);
    }

    const UPPER_VOL_LUT = buildVolumeLUT(1.64, 2.46, 128);
    const LOWER_VOL_LUT = buildVolumeLUT(0.62, 1.32, 128);

    const GLSL_GLASS_RADIUS = /* glsl */`
      float glassRadius(float y) {
        float dy = (y - 1.62) / 1.02;
        float a = clamp(abs(dy), 0.0, 1.0);
        float bulge = sin(pow(max(0.0001, a), 0.72) * 3.14159265);
        return 0.036 + 0.365 * pow(max(0.0001, bulge), 0.76);
      }
    `;

    // Explicit BufferGeometry Quads (avoiding PlaneGeometry.rotateX per VFX_GUIDELINES §15)
    function createXZQuad(w, h) {
      const hw = w * 0.5, hh = h * 0.5;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        -hw, 0,  hh,  hw, 0,  hh,  hw, 0, -hh,  -hw, 0, -hh
      ]), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeBoundingSphere();
      return geo;
    }

    function createXYQuad(w, h) {
      const hw = w * 0.5, hh = h * 0.5;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        -hw, -hh, 0,  hw, -hh, 0,  hw, hh, 0,  -hw, hh, 0
      ]), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeBoundingSphere();
      return geo;
    }

    let audioCtx = null;
    function playChime(mode) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const notes = mode === 'awake' ? [329.63, 440.0, 554.37, 659.25, 880.0]
                    : mode === 'freeze' ? [987.77, 739.99, 493.88]
                    : [554.37, 440.0, 329.63];
        notes.forEach((f, idx) => {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          osc.type = mode === 'freeze' ? 'triangle' : 'sine';
          const t0 = now + idx * 0.08;
          osc.frequency.setValueAtTime(f, t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.036, t0 + 0.06);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.0);
          osc.connect(g); g.connect(audioCtx.destination);
          osc.start(t0); osc.stop(t0 + 2.1);
        });
      } catch {}
    }

    function ensureBuilt() {
      if (built) return;
      built = true;

      rootGroup = new THREE.Object3D();
      scene.add(rootGroup);

      // Shared watertight cast-bronze frame geometry
      const bronzeBuilder = new MeshBuilder();
      bronzeBuilder.addLathe(0, 0, [
        { y: 0.00, r: 0.001, ao: 0.45 },
        { y: 0.00, r: 0.68,  ao: 0.58 },
        { y: 0.07, r: 0.68,  ao: 0.78 },
        { y: 0.09, r: 0.64,  ao: 0.88 },
        { y: 0.14, r: 0.62,  ao: 0.82 },
        { y: 0.17, r: 0.57,  ao: 0.74 },
        { y: 0.25, r: 0.55,  ao: 0.90 },
        { y: 0.29, r: 0.59,  ao: 1.00 },
        { y: 0.34, r: 0.53,  ao: 0.84 },
        { y: 0.44, r: 0.51,  ao: 0.94 },
        { y: 0.49, r: 0.55,  ao: 1.00 },
        { y: 0.53, r: 0.52,  ao: 0.96 },
        { y: 0.55, r: 0.37,  ao: 0.84 },
        { y: 0.61, r: 0.33,  ao: 0.94 },
        { y: 0.63, r: 0.23,  ao: 0.75 },
        { y: 0.63, r: 0.001, ao: 0.60 },
      ], 36, 0, 0);

      const colDist = 0.455;
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        const cx = Math.cos(ang) * colDist, cz = Math.sin(ang) * colDist;
        bronzeBuilder.addLathe(cx, cz, [
          { y: 0.48, r: 0.064, ao: 0.72 },
          { y: 0.55, r: 0.062, ao: 0.88 },
          { y: 0.59, r: 0.045, ao: 0.82 },
          { y: 0.66, r: 0.053, ao: 0.96 },
          { y: 0.74, r: 0.034, ao: 0.88 },
          { y: 0.95, r: 0.030, ao: 0.94 },
          { y: 1.48, r: 0.028, ao: 0.96 },
          { y: 1.56, r: 0.046, ao: 1.00 },
          { y: 1.62, r: 0.054, ao: 1.00 },
          { y: 1.68, r: 0.046, ao: 1.00 },
          { y: 1.76, r: 0.028, ao: 0.96 },
          { y: 2.29, r: 0.030, ao: 0.94 },
          { y: 2.50, r: 0.034, ao: 0.88 },
          { y: 2.58, r: 0.053, ao: 0.96 },
          { y: 2.65, r: 0.045, ao: 0.82 },
          { y: 2.69, r: 0.062, ao: 0.92 },
          { y: 2.76, r: 0.064, ao: 0.76 },
        ], 16, 0.05, 8);
      }

      bronzeBuilder.addLathe(0, 0, [
        { y: 1.54, r: 0.052, ao: 0.78 },
        { y: 1.57, r: 0.096, ao: 0.96 },
        { y: 1.62, r: 0.114, ao: 1.00 },
        { y: 1.67, r: 0.096, ao: 0.96 },
        { y: 1.70, r: 0.052, ao: 0.78 },
      ], 24, 0.04, 16);

      bronzeBuilder.addLathe(0, 0, [
        { y: 2.61, r: 0.001, ao: 0.55 },
        { y: 2.61, r: 0.23,  ao: 0.74 },
        { y: 2.64, r: 0.33,  ao: 0.88 },
        { y: 2.68, r: 0.41,  ao: 0.82 },
        { y: 2.71, r: 0.54,  ao: 0.92 },
        { y: 2.75, r: 0.58,  ao: 1.00 },
        { y: 2.81, r: 0.54,  ao: 0.94 },
        { y: 2.85, r: 0.46,  ao: 0.86 },
        { y: 2.94, r: 0.35,  ao: 0.96 },
        { y: 3.03, r: 0.19,  ao: 0.98 },
        { y: 3.08, r: 0.11,  ao: 0.90 },
        { y: 3.12, r: 0.14,  ao: 1.00 },
        { y: 3.16, r: 0.055, ao: 0.92 },
        { y: 3.23, r: 0.017, ao: 1.00 },
        { y: 3.27, r: 0.040, ao: 1.00 },
        { y: 3.32, r: 0.002, ao: 1.00 },
        { y: 3.32, r: 0.001, ao: 1.00 },
      ], 36, 0, 0);

      const frameGeo = bronzeBuilder.build();

      function createRingGeo(radius, thickness) {
        const b = new MeshBuilder();
        const segs = 52, pts = [];
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          pts.push({ x: Math.cos(a) * radius, y: 0, z: Math.sin(a) * radius, scale: 1.0, ao: 0.95 });
        }
        const sec = [
          { u: -thickness, v: -thickness * 0.38, ao: 0.78 },
          { u:  thickness, v: -thickness * 0.38, ao: 0.92 },
          { u:  thickness, v:  thickness * 0.38, ao: 1.00 },
          { u: -thickness, v:  thickness * 0.38, ao: 0.86 },
        ];
        b.addSweep(pts, sec, true, [0, 1, 0]);
        return b.build();
      }
      const ringOuterGeo = createRingGeo(0.74, 0.018);
      const ringInnerGeo = createRingGeo(0.63, 0.015);

      const glassBuilder = new MeshBuilder();
      {
        const prof = [];
        for (let i = 0; i <= 44; i++) {
          const y = 0.60 + (i / 44) * 2.04;
          prof.push({ y, r: glassRadius(y), ao: 1.0 });
        }
        glassBuilder.addLathe(0, 0, prof, 36, 0, 0, 0);
      }
      const glassVesselGeo = glassBuilder.build();

      const paramSandGeo = new THREE.BufferGeometry();
      {
        const segsR = 36, segsV = 28;
        const pos = [], uv = [], idx = [];
        for (let j = 0; j <= segsV; j++) {
          const v = j / segsV;
          for (let i = 0; i <= segsR; i++) {
            const u = i / segsR;
            pos.push(Math.cos(u * Math.PI * 2), v, Math.sin(u * Math.PI * 2));
            uv.push(u, v);
          }
        }
        const stride = segsR + 1;
        for (let j = 0; j < segsV; j++) {
          for (let i = 0; i < segsR; i++) {
            const a = j * stride + i;
            idx.push(a, a + stride, a + stride + 1, a, a + stride + 1, a + 1);
          }
        }
        paramSandGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        paramSandGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
        paramSandGeo.setIndex(idx);
        paramSandGeo.computeBoundingSphere();
      }

      const streamBuilder = new MeshBuilder();
      streamBuilder.addLathe(0, 0, [
        { y: 0.0, r: 0.015, ao: 1.0 },
        { y: 0.5, r: 0.009, ao: 1.0 },
        { y: 1.0, r: 0.012, ao: 1.0 },
      ], 14, 0, 0, 0);
      const streamGeo = streamBuilder.build();

      const dustCount = 180;
      const dustPos = new Float32Array(dustCount * 3);
      const dustSeed = new Float32Array(dustCount);
      const dustPhase = new Float32Array(dustCount);
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3 + 1] = 1.3;
        dustSeed[i] = Math.random();
        dustPhase[i] = i / dustCount;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
      dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
      dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));

      const poolGeo = createXZQuad(1.90, 1.90);
      const crestQuadGeo = createXYQuad(0.95, 1.10);

      // Exact 300-deg stairwell wall niches flanking BOTH railings (archway is f=+3.5..+5.5, rails at f=+2.5 & +6.5!)
      // Left niche: f = +0.55 & +1.58; Right niche: f = +7.35 & +8.38; wall face at r = -4.15 -> placed at r = -3.55
      const HOUSES = [
        {
          id: 'gryffindor', f: 0.55, r: -3.55, animMode: 0, crest: 'assets/crest_gryffindor.jpg',
          sandDark: [0.30, 0.045, 0.055], sandBright: [0.84, 0.22, 0.20], sparkle: [1.0, 0.86, 0.56],
          rimTint: [0.95, 0.38, 0.32], fillInit: 0.34, speedMul: 1.15,
        },
        {
          id: 'hufflepuff', f: 1.58, r: -3.55, animMode: 1, crest: 'assets/crest_hufflepuff.jpg',
          sandDark: [0.34, 0.21, 0.05], sandBright: [0.92, 0.72, 0.26], sparkle: [1.0, 0.96, 0.74],
          rimTint: [1.0, 0.82, 0.36], fillInit: 0.24, speedMul: 0.96,
        },
        {
          id: 'ravenclaw', f: 7.35, r: -3.55, animMode: 2, crest: 'assets/crest_ravenclaw.jpg',
          sandDark: [0.05, 0.12, 0.32], sandBright: [0.22, 0.46, 0.88], sparkle: [0.82, 0.92, 1.0],
          rimTint: [0.42, 0.68, 1.0], fillInit: 0.40, speedMul: 1.04,
        },
        {
          id: 'slytherin', f: 8.38, r: -3.55, animMode: 3, crest: 'assets/crest_slytherin.jpg',
          sandDark: [0.04, 0.24, 0.12], sandBright: [0.16, 0.68, 0.38], sparkle: [0.80, 1.0, 0.88],
          rimTint: [0.30, 0.88, 0.56], fillInit: 0.48, speedMul: 0.90,
        },
      ];

      for (let hi = 0; hi < HOUSES.length; hi++) {
        const h = HOUSES[hi];
        const wx = CAM_X + h.f * FX + h.r * RX;
        const wy = CAM_Y + h.f * FY + h.r * RY;

        // Z-UP world anchor -> Y-UP inner unit (facing out from wall into the hall along +R_room)
        const anchor = new THREE.Object3D();
        anchor.position.set(wx, wy, FLOOR_Z);
        anchor.rotation.z = Math.atan2(RX, -RY);
        rootGroup.add(anchor);

        const unit = new THREE.Object3D();
        unit.rotation.x = Math.PI * 0.5;
        unit.scale.set(HG_SCALE, HG_SCALE, HG_SCALE);
        anchor.add(unit);

        const darkV = new THREE.Vector3(...h.sandDark);
        const brightV = new THREE.Vector3(...h.sandBright);
        const sparkV = new THREE.Vector3(...h.sparkle);
        const rimV = new THREE.Vector3(...h.rimTint);

        // Warm History-Vestibule Chandelier-Matched Cast-Bronze Material (Z-UP world lighting)
        const bronzeMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAwake: { value: 0 }, uFreeze: { value: 0 }, uRim: { value: rimV } },
          vertexShader: /* glsl */`
            attribute float aAO;
            varying vec3 vWp; varying vec3 vLp; varying vec3 vN; varying float vAO;
            void main() {
              vLp = position; vAO = aAO;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWp = wp.xyz;
              vN = normalize(mat3(modelMatrix) * normal);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uTime; uniform float uAwake; uniform float uFreeze; uniform vec3 uRim;
            varying vec3 vWp; varying vec3 vLp; varying vec3 vN; varying float vAO;
            float hash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
            float n3(vec3 x){
              vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
              return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                         mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
            }
            void main() {
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vWp);
              float gr = n3(vLp * 34.0) * 0.55 + n3(vLp * 76.0) * 0.45;
              float pat = smoothstep(0.28, 0.78, n3(vLp * 6.5 + vec3(3.1)));
              // Deep warm mahogany-bronze matching the History Vestibule woodwork & chandelier
              vec3 base = mix(vec3(0.18, 0.11, 0.045), vec3(0.78, 0.56, 0.22), gr * 0.48 + 0.26);
              base = mix(base, vec3(0.09, 0.055, 0.025), pat * 0.50);

              float band = exp(-pow((vLp.y - 0.29) * 32.0, 2.0)) + exp(-pow((vLp.y - 2.75) * 36.0, 2.0));
              base = mix(base, uRim * (0.28 + 0.52 * uAwake), band * 0.65);

              // Z-UP warm overhead chandelier light + cool arched window fill
              vec3 L1 = normalize(vec3(0.25, -0.35, 0.90));
              vec3 L2 = normalize(vec3(0.72, 0.55, 0.42));
              float d1 = max(dot(N, L1), 0.0);
              float d2 = max(dot(N, L2), 0.0);
              float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 42.0);
              float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 26.0);
              float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);

              vec3 col = base * (0.26 + 0.74 * d1 * vec3(1.0, 0.86, 0.62) + 0.28 * d2 * vec3(0.78, 0.84, 0.96));
              col += vec3(1.0, 0.84, 0.46) * s1 * 0.72 + vec3(0.84, 0.88, 0.98) * s2 * 0.24;
              col += mix(uRim, vec3(0.62, 0.86, 1.0), uFreeze * 0.55) * fres * (0.08 + 0.48 * uAwake);
              col += uRim * band * (0.04 + 0.78 * uAwake);
              float waistD = length(vLp - vec3(0.0, 1.62, 0.0));
              col += uRim * exp(-waistD * 1.55) * uAwake * 0.30;
              col *= vAO;
              col = 1.0 - exp(-col * 1.12);
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        unit.add(new THREE.Mesh(frameGeo, bronzeMat));

        // Smooth Unbroken Astronomical Meridian Rings
        const ringMat = new THREE.ShaderMaterial({
          uniforms: { uTime: { value: 0 }, uAwake: { value: 0 }, uFreeze: { value: 0 }, uRim: { value: rimV } },
          vertexShader: `varying vec3 vWp; varying vec3 vN; varying vec2 vUv; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWp=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
          fragmentShader: /* glsl */`
            uniform float uTime; uniform float uAwake; uniform float uFreeze; uniform vec3 uRim;
            varying vec3 vWp; varying vec3 vN; varying vec2 vUv;
            void main() {
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vWp);
              vec3 L1 = normalize(vec3(0.25, -0.35, 0.90));
              float d1 = max(dot(N, L1), 0.0);
              float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 44.0);
              float fres = pow(1.0 - max(dot(N, V), 0.0), 2.6);
              vec3 col = vec3(0.36, 0.25, 0.10) * (0.30 + 0.70 * d1) + vec3(1.0, 0.86, 0.52) * s1 * 0.78;
              float shimmer = 0.5 + 0.5 * sin(vUv.y * 12.566 - uTime * 2.2);
              vec3 glowCol = mix(mix(uRim, vec3(1.0, 0.88, 0.52), 0.52), vec3(0.68, 0.92, 1.0), uFreeze * 0.65);
              col += glowCol * (0.16 + 0.38 * shimmer + fres * 0.54) * uAwake;
              col = 1.0 - exp(-col * 1.12);
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        const ringOuter = new THREE.Mesh(ringOuterGeo, ringMat);
        ringOuter.position.set(0, 1.62, 0);
        unit.add(ringOuter);

        const ringInner = new THREE.Mesh(ringInnerGeo, ringMat);
        ringInner.position.set(0, 1.62, 0);
        unit.add(ringInner);

        // Soft House-Colored Floor Light Pool (explicit XZ quad, 1.8cm above Z = 56.022)
        const hPoolMat = new THREE.ShaderMaterial({
          uniforms: { uAwake: { value: 0 }, uFreeze: { value: 0 }, uRim: { value: rimV }, uTime: { value: 0 } },
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: /* glsl */`
            uniform float uAwake; uniform float uFreeze; uniform vec3 uRim; uniform float uTime;
            varying vec2 vUv;
            void main() {
              float d = length(vUv * 2.0 - 1.0);
              float glow = exp(-d * d * 4.2) * (1.0 - smoothstep(0.55, 1.0, d));
              float ring = exp(-pow((d - 0.72) * 14.0, 2.0)) * (0.75 + 0.25 * sin(uTime * 2.2));
              vec3 c = mix(uRim, vec3(0.58, 0.86, 1.0), uFreeze * 0.55);
              float a = (glow * 0.48 + ring * 0.58) * uAwake;
              gl_FragColor = vec4(c * (0.78 + 0.35 * ring), a * 0.78);
            }
          `,
        });
        const hPoolMesh = new THREE.Mesh(poolGeo, hPoolMat);
        hPoolMesh.position.y = 0.032; // ~1.8cm above stone floor at scale 0.56
        hPoolMesh.frustumCulled = false;
        unit.add(hPoolMesh);

        // Floating Ethereal Gaussian-Glow Animated House Crest above Cupola Finial
        const crestCanvas = document.createElement('canvas');
        crestCanvas.width = 512;
        crestCanvas.height = 512;
        const crestTex = new THREE.CanvasTexture(crestCanvas);
        {
          const img = new Image();
          img.onload = () => {
            const ctx2 = crestCanvas.getContext('2d');
            ctx2.clearRect(0, 0, 512, 512);
            ctx2.drawImage(img, 0, 0, 512, 512);
            crestTex.needsUpdate = true;
          };
          img.src = h.crest;
        }
        const haloMat = new THREE.ShaderMaterial({
          uniforms: {
            uTex: { value: crestTex },
            uAwake: { value: 0 },
            uFreeze: { value: 0 },
            uRim: { value: rimV },
            uSimTime: { value: 0 },
            uClock: { value: 0 },
            uAnimMode: { value: h.animMode },
          },
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending,
          vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
          fragmentShader: /* glsl */`
            uniform sampler2D uTex;
            uniform float uAwake; uniform float uFreeze; uniform vec3 uRim;
            uniform float uSimTime; uniform float uClock; uniform float uAnimMode;
            varying vec2 vUv;

            vec2 animateMascotUv(vec2 uv) {
              vec2 c = uv - vec2(0.5, 0.50);
              float r = length(c * vec2(1.15, 0.95));
              float mascotMask = 1.0 - smoothstep(0.18, 0.36, r);
              vec2 d = vec2(0.0);
              if (uAnimMode < 0.5) {
                float br = sin(uSimTime * 2.4) * 0.016;
                d = -c * br * mascotMask + vec2(sin(uv.y * 22.0 - uSimTime * 3.8) * 0.004, 0.0) * mascotMask;
              } else if (uAnimMode < 1.5) {
                float sw = sin(uSimTime * 2.8) * 0.012;
                d = vec2(sw * (uv.y - 0.35), -abs(sw) * 0.5) * mascotMask;
              } else if (uAnimMode < 2.5) {
                float wing = smoothstep(0.05, 0.24, abs(c.x)) * mascotMask;
                float flap = sin(uSimTime * 3.4 - abs(c.x) * 10.0) * 0.022;
                d = vec2(0.0, flap * wing);
              } else {
                float slither = sin(uv.y * 16.0 - uSimTime * 3.6) * 0.018;
                d = vec2(slither, 0.0) * mascotMask;
              }
              return clamp(uv + d, vec2(0.01), vec2(0.99));
            }

            void main() {
              vec2 p = vUv * 2.0 - 1.0;
              float radial = length(p * vec2(1.08, 0.96));
              float shieldMask = 1.0 - smoothstep(0.46, 0.94, radial);
              vec2 aUv = animateMascotUv(vUv);
              float off = 0.014;
              vec3 sharp = texture2D(uTex, aUv).rgb;
              vec3 blur = sharp * 0.24
                + (texture2D(uTex, aUv + vec2( off, 0.0)).rgb + texture2D(uTex, aUv + vec2(-off, 0.0)).rgb
                 + texture2D(uTex, aUv + vec2(0.0,  off)).rgb + texture2D(uTex, aUv + vec2(0.0, -off)).rgb) * 0.12
                + (texture2D(uTex, aUv + vec2( off,  off)).rgb + texture2D(uTex, aUv + vec2(-off,  off)).rgb
                 + texture2D(uTex, aUv + vec2( off, -off)).rgb + texture2D(uTex, aUv + vec2(-off, -off)).rgb) * 0.07;

              float lumaS = dot(sharp, vec3(0.299, 0.587, 0.114));
              float lumaB = dot(blur, vec3(0.299, 0.587, 0.114));
              float crestAlpha = smoothstep(0.08, 0.42, lumaS * 0.65 + lumaB * 0.55);

              vec3 magicTint = mix(mix(uRim, vec3(1.0, 0.90, 0.58), 0.42), vec3(0.72, 0.92, 1.0), uFreeze * 0.60);
              vec3 col = sharp * 0.82 + blur * 0.55 + magicTint * lumaB * 0.85;
              float aura = exp(-radial * radial * 3.2) * (0.85 + 0.15 * sin(uClock * 2.2));
              col += magicTint * aura * 0.45;

              float breath = 0.90 + 0.10 * sin(uClock * 2.5);
              float alpha = clamp(crestAlpha * 0.96 + aura * 0.36, 0.0, 1.0) * shieldMask * smoothstep(0.05, 0.85, uAwake) * breath;
              col = 1.0 - exp(-col * 1.15);
              gl_FragColor = vec4(col, alpha * 0.94);
            }
          `,
        });
        // Crest lives in Z-UP world directly above cupola so Z-axis billboard facing camera is exact!
        const crestAnchor = new THREE.Object3D();
        crestAnchor.position.set(wx, wy, FLOOR_Z + 3.82 * HG_SCALE);
        rootGroup.add(crestAnchor);

        const crestMesh = new THREE.Mesh(crestQuadGeo, haloMat);
        crestMesh.rotation.x = Math.PI * 0.5;
        crestMesh.scale.set(HG_SCALE, HG_SCALE, HG_SCALE);
        crestMesh.renderOrder = 6;
        crestAnchor.add(crestMesh);

        // Volumetric Fine Sand Shaders
        const makeSandMat = (isUpper) => new THREE.ShaderMaterial({
          uniforms: {
            uFill: { value: h.fillInit },
            uLevelY: { value: isUpper ? 2.15 : 0.92 },
            uFlowRate: { value: 0.2 },
            uTime: { value: 0 },
            uAwake: { value: 0 },
            uFreeze: { value: 0 },
            uDark: { value: darkV },
            uBright: { value: brightV },
            uSpark: { value: sparkV },
          },
          vertexShader: /* glsl */`
            uniform float uFill; uniform float uLevelY; uniform float uFlowRate; uniform float uTime;
            varying vec3 vWp; varying vec3 vLp; varying vec3 vN;
            ${GLSL_GLASS_RADIUS}
            void main() {
              float ang = uv.x * 6.2831853;
              float v = uv.y;
              float ca = cos(ang), sa = sin(ang);
              float y, r;
              vec3 nLoc;
              ${isUpper ? `
                float yTop = uLevelY;
                if (v < 0.68) {
                  float t = v / 0.68;
                  y = mix(1.635, yTop, t);
                  r = max(0.004, glassRadius(y) - 0.015);
                  nLoc = normalize(vec3(ca, -0.25, sa));
                } else {
                  float t = (v - 0.68) / 0.32;
                  float rEdge = max(0.004, glassRadius(yTop) - 0.015);
                  r = rEdge * (1.0 - t);
                  float dip = min(0.24, (yTop - 1.64) * 0.46) * (0.65 + 0.35 * smoothstep(0.0, 0.3, uFlowRate));
                  float ripple = sin(t * 14.0 - uTime * 2.4 * uFlowRate + ang * 2.0) * 0.004 * t * (1.0 - t) * uFlowRate;
                  y = yTop - pow(t, 1.38) * dip + ripple;
                  nLoc = normalize(vec3(-ca * 0.35, 1.0, -sa * 0.35));
                }
              ` : `
                float yEdge = uLevelY;
                float fillAmt = clamp(uFill, 0.015, 1.0);
                float coneH = mix(0.015, 0.24, pow(fillAmt, 0.52));
                if (v < 0.62) {
                  float t = v / 0.62;
                  y = mix(0.618, yEdge, t);
                  r = max(0.004, glassRadius(y) - 0.015);
                  nLoc = normalize(vec3(ca, -0.18, sa));
                } else {
                  float t = (v - 0.62) / 0.38;
                  float rEdge = max(0.004, glassRadius(yEdge) - 0.015);
                  r = rEdge * (1.0 - t);
                  float aval = sin(t * 16.0 + uTime * 2.8 * uFlowRate) * 0.0035 * t * (1.0 - t) * uFlowRate;
                  y = yEdge + pow(t, 0.88) * coneH + aval;
                  nLoc = normalize(vec3(ca * 0.58, 0.82, sa * 0.58));
                }
              `}
              vec3 p = vec3(ca * r, y, sa * r);
              vLp = p;
              vec4 wp = modelMatrix * vec4(p, 1.0);
              vWp = wp.xyz;
              vN = normalize(mat3(modelMatrix) * nLoc);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uAwake; uniform float uFreeze;
            uniform vec3 uDark; uniform vec3 uBright; uniform vec3 uSpark;
            varying vec3 vWp; varying vec3 vLp; varying vec3 vN;
            float hash3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
            void main() {
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vWp);
              float fineGrain = hash3(floor(vLp * 145.0));
              float sparkle = smoothstep(0.958, 0.998, hash3(floor(vLp * 120.0 + floor(V * 9.0))));
              vec3 L1 = normalize(vec3(0.25, -0.35, 0.90));
              vec3 L2 = normalize(vec3(0.72, 0.55, 0.42));
              float d1 = max(dot(N, L1), 0.0);
              float d2 = max(dot(N, L2), 0.0);
              float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);

              vec3 dormCol = mix(uDark, uBright * 0.62, 0.24 + 0.54 * d1 + 0.16 * d2) * (0.90 + 0.14 * fineGrain);
              vec3 wakeCol = mix(uDark * 1.15, uBright * 1.22, 0.30 + 0.64 * d1 + 0.22 * d2) * (0.90 + 0.18 * fineGrain);
              wakeCol += uBright * (0.24 + 0.44 * fres);
              vec3 col = mix(dormCol, wakeCol, uAwake);
              col += mix(uSpark, vec3(0.80, 0.94, 1.0), uFreeze * 0.55) * sparkle * (0.22 + 1.65 * uAwake + 0.78 * uFreeze);
              col = 1.0 - exp(-col * 1.12);
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });

        const lowerSand = new THREE.Mesh(paramSandGeo, makeSandMat(false));
        lowerSand.frustumCulled = false;
        unit.add(lowerSand);

        const upperSand = new THREE.Mesh(paramSandGeo, makeSandMat(true));
        upperSand.frustumCulled = false;
        unit.add(upperSand);

        const streamMat = new THREE.ShaderMaterial({
          uniforms: {
            uSimTime: { value: 0 }, uAwake: { value: 0 }, uFreeze: { value: 0 },
            uApexY: { value: 1.02 }, uStreamScale: { value: 1.0 },
            uBright: { value: brightV }, uSpark: { value: sparkV },
          },
          transparent: true, depthWrite: false,
          vertexShader: /* glsl */`
            uniform float uApexY; uniform float uStreamScale;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec3 p = position;
              p.x *= uStreamScale; p.z *= uStreamScale;
              p.y = mix(uApexY - 0.02, 1.65, position.y);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uSimTime; uniform float uAwake; uniform float uFreeze; uniform float uStreamScale;
            uniform vec3 uBright; uniform vec3 uSpark;
            varying vec2 vUv;
            void main() {
              float flowOn = smoothstep(0.05, 0.25, uStreamScale);
              float flow = 0.72 + 0.28 * sin(vUv.y * 42.0 + uSimTime * 22.0);
              float flow2 = 0.80 + 0.20 * sin(vUv.y * 85.0 + uSimTime * 38.0);
              vec3 col = mix(uBright, uSpark, flow * flow2);
              col = mix(col, vec3(0.86, 0.95, 1.0), uFreeze * 0.35);
              col *= (0.92 + 0.42 * uAwake);
              col = 1.0 - exp(-col * 1.15);
              gl_FragColor = vec4(col, 0.86 * flow * flowOn);
            }
          `,
        });
        const streamMesh = new THREE.Mesh(streamGeo, streamMat);
        streamMesh.frustumCulled = false;
        unit.add(streamMesh);

        const dustMat = new THREE.ShaderMaterial({
          uniforms: {
            uSimTime: { value: 0 }, uClock: { value: 0 }, uAwake: { value: 0 }, uFreeze: { value: 0 },
            uApexY: { value: 1.02 }, uStreamScale: { value: 1.0 }, uSpark: { value: sparkV },
          },
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          vertexShader: /* glsl */`
            attribute float aSeed; attribute float aPhase;
            uniform float uSimTime; uniform float uAwake; uniform float uFreeze;
            uniform float uApexY; uniform float uStreamScale;
            varying float vAlpha; varying float vSeed;
            void main() {
              vSeed = aSeed;
              float flowOn = smoothstep(0.05, 0.25, uStreamScale);
              vec3 p;
              if (aSeed < 0.55) {
                float t = fract(aPhase + uSimTime * (0.58 + aSeed * 0.36));
                float y = mix(1.64, uApexY, pow(t, 1.55));
                float ang = aSeed * 62.83 + uSimTime * 2.1;
                float r = mix(0.007, 0.032 * fract(aSeed * 13.7), t);
                p = vec3(cos(ang) * r, y, sin(ang) * r);
                vAlpha = sin(t * 3.14159) * (0.18 + 0.82 * uAwake) * flowOn;
              } else {
                float t = fract(aPhase + uSimTime * (0.16 + fract(aSeed * 5.3) * 0.14));
                float ang = aSeed * 62.83 + uSimTime * 0.75;
                float r = (0.06 + 0.26 * fract(aSeed * 9.1)) * sin(t * 3.14159);
                float y = uApexY + t * 0.48;
                p = vec3(cos(ang) * r, y, sin(ang) * r);
                vAlpha = sin(t * 3.14159) * (0.95 * uAwake + 0.35 * uFreeze) * flowOn;
              }
              vec4 mv = modelViewMatrix * vec4(p, 1.0);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = (5.5 + fract(aSeed * 17.3) * 7.0) * (1.0 / max(0.8, -mv.z)) * (0.65 + 0.70 * uAwake);
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uClock; uniform float uFreeze; uniform vec3 uSpark;
            varying float vAlpha; varying float vSeed;
            void main() {
              float d = length(gl_PointCoord - 0.5) * 2.0;
              float g = exp(-d * d * 5.5) * (1.0 - smoothstep(0.7, 1.0, d));
              float tw = 0.65 + 0.35 * sin(uClock * 5.5 + vSeed * 37.0);
              vec3 col = mix(uSpark, vec3(0.82, 0.94, 1.0), uFreeze * 0.45);
              gl_FragColor = vec4(col, g * vAlpha * tw * 0.88);
            }
          `,
        });
        const dustPts = new THREE.Points(dustGeo, dustMat);
        dustPts.frustumCulled = false;
        unit.add(dustPts);

        const glassMat = new THREE.ShaderMaterial({
          uniforms: { uClock: { value: 0 }, uAwake: { value: 0 }, uFreeze: { value: 0 }, uRim: { value: rimV } },
          transparent: true, depthWrite: false, side: THREE.FrontSide,
          vertexShader: `varying vec3 vWp; varying vec3 vN; varying vec2 vUv; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vWp=wp.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
          fragmentShader: /* glsl */`
            uniform float uClock; uniform float uAwake; uniform float uFreeze; uniform vec3 uRim;
            varying vec3 vWp; varying vec3 vN; varying vec2 vUv;
            void main() {
              vec3 N = normalize(vN);
              vec3 V = normalize(cameraPosition - vWp);
              float ndv = max(dot(N, V), 0.0);
              float fres = pow(1.0 - ndv, 3.8);
              vec3 L1 = normalize(vec3(0.25, -0.35, 0.90));
              vec3 L2 = normalize(vec3(0.72, 0.55, 0.42));
              float sp1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 100.0);
              float sp2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 64.0);
              vec3 rimCol = mix(vec3(0.78, 0.84, 0.92), mix(uRim, vec3(1.0, 0.94, 0.80), 0.35), 0.25 + 0.55 * uAwake);
              rimCol = mix(rimCol, vec3(0.68, 0.90, 1.0), uFreeze * 0.60);
              vec3 col = rimCol * (0.04 + 0.96 * fres) + vec3(1.0, 0.94, 0.80) * sp1 * 1.45 + vec3(0.80, 0.88, 1.0) * sp2 * 0.72;
              float waistRing = exp(-pow((vUv.y - 0.5) * 16.0, 2.0)) * uFreeze * (0.72 + 0.28 * sin(uClock * 4.2));
              col += vec3(0.68, 0.92, 1.0) * waistRing * 0.92;
              col = 1.0 - exp(-col * 1.10);
              float alpha = clamp(0.015 + fres * 0.50 + sp1 * 0.74 + sp2 * 0.34 + waistRing * 0.45, 0.0, 0.86);
              gl_FragColor = vec4(col, alpha);
            }
          `,
        });
        const glassMesh = new THREE.Mesh(glassVesselGeo, glassMat);
        glassMesh.renderOrder = 3;
        unit.add(glassMesh);

        units.push({
          h, wx, wy,
          bronzeMat, ringMat, ringOuter, ringInner, hPoolMat, haloMat, crestAnchor,
          lowerMat: lowerSand.material, upperMat: upperSand.material,
          streamMat, dustMat, glassMat,
          fillCur: h.fillInit, refilling: false, pauseTimer: 0, smoothRate: 0.0022,
          phaseOff: hi * 1.4,
        });
      }
    }

    function distToCenter(camPos) {
      return Math.hypot(camPos.x - CX, camPos.y - CY, (camPos.z - CZ) * 0.65);
    }

    function isNear(camPos) {
      return distToCenter(camPos) < NEAR_R;
    }

    function triggerRevelio() {
      ensureBuilt();
      targetAwake = targetAwake > 0.5 ? 0 : 1;
      if (targetAwake > 0.5 && targetFreeze > 0.5) targetFreeze = 0;
      playChime(targetAwake > 0.5 ? 'awake' : 'calm');
      return targetAwake > 0.5;
    }

    function triggerFreeze() {
      ensureBuilt();
      targetFreeze = targetFreeze > 0.5 ? 0 : 1;
      if (targetFreeze > 0.5 && targetAwake < 0.5) targetAwake = 1;
      playChime(targetFreeze > 0.5 ? 'freeze' : 'awake');
      return targetFreeze > 0.5;
    }

    function update(clock, camPos, reflecting, enabled) {
      const dist = distToCenter(camPos);
      const near = enabled && dist < NEAR_R;

      if (!built) {
        if (!enabled || dist >= BUILD_R) return false;
        ensureBuilt();
      }

      rootGroup.visible = enabled && !reflecting && dist < BUILD_R;
      if (!rootGroup.visible) return false;

      const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0, clock - lastClock));
      lastClock = clock;

      awakeVal += (targetAwake - awakeVal) * Math.min(1, dt * 2.0);
      freezeVal += (targetFreeze - freezeVal) * Math.min(1, dt * 5.2);
      const timeScale = 1.0 - freezeVal;
      simTime += dt * timeScale;

      const unfold = awakeVal * awakeVal * (3.0 - 2.0 * awakeVal);
      const spin = (0.02 + 0.72 * awakeVal) * timeScale;

      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        const pulse = 1.0 + 0.14 * Math.sin(simTime * 1.9 + u.phaseOff) * Math.sin(simTime * 0.73 + u.phaseOff);
        let streamScale = 0.0;

        if (u.refilling) {
          u.fillCur -= dt * 0.30 * timeScale;
          if (u.fillCur <= 0.06) { u.fillCur = 0.06; u.refilling = false; }
        } else if (u.fillCur >= 0.992) {
          u.pauseTimer += dt * timeScale;
          if (u.pauseTimer > 2.4) { u.pauseTimer = 0; u.refilling = true; }
        } else {
          const tailTaper = u.fillCur > 0.92 ? Math.max(0.08, (1.0 - u.fillCur) / 0.08) : 1.0;
          const targetRate = (0.0022 + 0.0115 * awakeVal) * u.h.speedMul * pulse * tailTaper;
          u.smoothRate += (targetRate - u.smoothRate) * Math.min(1, dt * 1.4);
          u.fillCur = Math.min(0.995, u.fillCur + dt * u.smoothRate * timeScale);
          streamScale = (0.62 + 0.52 * awakeVal) * Math.sqrt(tailTaper) * (0.92 + 0.08 * pulse);
        }

        const upperY = sampleHeightFromVol(UPPER_VOL_LUT, Math.max(0.005, 1.0 - u.fillCur));
        const lowerY = sampleHeightFromVol(LOWER_VOL_LUT, Math.max(0.005, u.fillCur));
        const coneH = 0.015 + (0.24 - 0.015) * Math.pow(Math.max(0.015, u.fillCur), 0.52);
        const apexY = lowerY + coneH;

        u.ringOuter.rotation.y += dt * spin * 0.78;
        u.ringOuter.rotation.x = unfold * (0.64 + Math.sin(simTime * 0.42 + u.phaseOff) * 0.16);
        u.ringOuter.rotation.z = unfold * 0.34;
        u.ringInner.rotation.y -= dt * spin * 1.25;
        u.ringInner.rotation.x = -unfold * 0.78;
        u.ringInner.rotation.z = -unfold * (0.42 + Math.cos(simTime * 0.48 + u.phaseOff) * 0.18);

        // Floating Gaussian House Crest hovers & faces camera around Z-UP (VFX_GUIDELINES §7)
        u.crestAnchor.position.z = FLOOR_Z + (3.76 + unfold * 0.12 + Math.sin(clock * 1.6 + u.phaseOff) * 0.03 * unfold) * HG_SCALE;
        u.crestAnchor.rotation.z = Math.atan2(camPos.x - u.wx, -(camPos.y - u.wy));

        u.bronzeMat.uniforms.uTime.value = clock;
        u.bronzeMat.uniforms.uAwake.value = awakeVal;
        u.bronzeMat.uniforms.uFreeze.value = freezeVal;
        u.ringMat.uniforms.uTime.value = clock;
        u.ringMat.uniforms.uAwake.value = awakeVal;
        u.ringMat.uniforms.uFreeze.value = freezeVal;
        u.hPoolMat.uniforms.uTime.value = clock;
        u.hPoolMat.uniforms.uAwake.value = awakeVal;
        u.hPoolMat.uniforms.uFreeze.value = freezeVal;
        u.haloMat.uniforms.uSimTime.value = simTime;
        u.haloMat.uniforms.uClock.value = clock;
        u.haloMat.uniforms.uAwake.value = awakeVal;
        u.haloMat.uniforms.uFreeze.value = freezeVal;
        u.lowerMat.uniforms.uFill.value = u.fillCur;
        u.lowerMat.uniforms.uLevelY.value = lowerY;
        u.lowerMat.uniforms.uFlowRate.value = streamScale;
        u.lowerMat.uniforms.uTime.value = simTime;
        u.lowerMat.uniforms.uAwake.value = awakeVal;
        u.lowerMat.uniforms.uFreeze.value = freezeVal;
        u.upperMat.uniforms.uFill.value = u.fillCur;
        u.upperMat.uniforms.uLevelY.value = upperY;
        u.upperMat.uniforms.uFlowRate.value = streamScale;
        u.upperMat.uniforms.uTime.value = simTime;
        u.upperMat.uniforms.uAwake.value = awakeVal;
        u.upperMat.uniforms.uFreeze.value = freezeVal;
        u.streamMat.uniforms.uSimTime.value = simTime;
        u.streamMat.uniforms.uAwake.value = awakeVal;
        u.streamMat.uniforms.uFreeze.value = freezeVal;
        u.streamMat.uniforms.uApexY.value = apexY;
        u.streamMat.uniforms.uStreamScale.value = streamScale;
        u.dustMat.uniforms.uSimTime.value = simTime;
        u.dustMat.uniforms.uClock.value = clock;
        u.dustMat.uniforms.uAwake.value = awakeVal;
        u.dustMat.uniforms.uFreeze.value = freezeVal;
        u.dustMat.uniforms.uApexY.value = apexY;
        u.dustMat.uniforms.uStreamScale.value = streamScale;
        u.glassMat.uniforms.uClock.value = clock;
        u.glassMat.uniforms.uAwake.value = awakeVal;
        u.glassMat.uniforms.uFreeze.value = freezeVal;
      }

      return near;
    }

    return { isNear, triggerRevelio, triggerFreeze, update };
  };
})();
