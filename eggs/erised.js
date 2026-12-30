(function () {
  window.HogwartsEggModules = window.HogwartsEggModules || {};

  // =========================================================================
  // 19. 双钟楼门厅 · 厄里斯魔镜 (Bell Tower Passage — The Mirror of Erised)
  //     Surveyed world.gz coordinates (Z-UP):
  //       Camera spawn: (-125.0, 75.64, 55.80), yaw = 120 deg
  //       Forward F = (+0.866025, -0.500000, 0), Right R = (-0.500000, -0.866025, 0)
  //       Floor Z = 53.89m, Left stone wall r = -3.46m, Open wooden doors start at f = 5.0m
  //     Placement: f = 4.05m, r = -2.84m, Z = 53.89m, angled ~28 deg inward toward corridor
  // =========================================================================
  window.HogwartsEggModules.createMirrorOfErisedEasterEgg = function createMirrorOfErisedEasterEgg(THREE, scene, camera) {
    const CAM_X = -125.0;
    const CAM_Y = 75.64;
    const FLOOR_Z = 54.000;
    const YAW_RAD = (120 * Math.PI) / 180;
    const FX = Math.sin(YAW_RAD);  // +0.866025
    const FY = Math.cos(YAW_RAD);  // -0.500000
    const RX = FY;                 // -0.500000
    const RY = -FX;                // -0.866025

    const PLACE_F = 3.25;
    const PLACE_R = -2.72;
    const MIRROR_SCALE = 1.55; // Monumental 6.05m tall × 2.98m wide — matching the towering castle door ("as high as the ceiling")
    const MX = CAM_X + PLACE_F * FX + PLACE_R * RX;
    const MY = CAM_Y + PLACE_F * FY + PLACE_R * RY;
    const MZ = FLOOR_Z;

    // Mirror front normal pointing into the corridor and ~22 deg back toward incoming camera
    let NX = -0.375 * FX + 0.927 * RX;
    let NY = -0.375 * FY + 0.927 * RY;
    const nLen = Math.hypot(NX, NY) || 1;
    NX /= nLen;
    NY /= nLen;

    const NEAR_R = 16.0;
    const BUILD_R = 36.0;
    const REFL_R = 24.0;

    let built = false;
    let anchor = null;
    let mirrorRoot = null;
    let reflCandlesGroup = null;
    let reflRT = null;
    let reflCam = null;
    let reflTexMatrix = null;

    let frameMat = null;
    let inscMat = null;
    let glassMat = null;
    let floorReflMat = null;
    let moteMat = null;
    let poolMat = null;
    let candlePtsMat = null;
    let ribbonMat = null;

    let targetAwake = 0;
    let awakeVal = 0;
    let revealVal = 0;
    let rippleVal = 0;
    let lastClock = -1;
    let isCurrentlyNear = false;
    let isCurrentlyActive = false;

    // Reusable math temporaries for zero-GC planar reflection pass
    const _mPos = new THREE.Vector3();
    const _mNorm = new THREE.Vector3(NX, NY, 0);
    const _cPos = new THREE.Vector3();
    const _look = new THREE.Vector3();
    const _target = new THREE.Vector3();
    const _view = new THREE.Vector3();
    const _up = new THREE.Vector3();
    const _rotMat = new THREE.Matrix4();
    const _pView = new THREE.Vector3();
    const _nView = new THREE.Vector3();
    const _clipPlane = new THREE.Vector4();
    const _q = new THREE.Vector4();

    // Pure BufferGeometry sculpted builder (zero Box/Cylinder/Torus dependency)
    class MeshBuilder {
      constructor() {
        this.pos = [];
        this.norm = [];
        this.uv = [];
        this.ao = [];
        this.idx = [];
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
      addTri(a, b, c) { this.idx.push(a, b, c); }
      addQuad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }

      addBox(cx, cy, cz, sx, sy, sz, aoBot, aoTop) {
        const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
        const ab = aoBot !== undefined ? aoBot : 0.85;
        const at = aoTop !== undefined ? aoTop : 1.0;
        const faces = [
          { n: [0, 0, 1],  v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },
          { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] },
          { n: [1, 0, 0],  v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },
          { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] },
          { n: [0, 1, 0],  v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },
          { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
        ];
        const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
        for (let fi = 0; fi < faces.length; fi++) {
          const f = faces[fi];
          const base = this.pos.length / 3;
          for (let k = 0; k < 4; k++) {
            const p = f.v[k];
            this.addVertex(cx + p[0], cy + p[1], cz + p[2], f.n[0], f.n[1], f.n[2], uvs[k][0], uvs[k][1], p[1] > 0 ? at : ab);
          }
          this.addQuad(base, base + 1, base + 2, base + 3);
        }
      }

      addLathe(cx, cz, profile, segs, fluteAmp, fluteCount, startAngle) {
        const s = segs || 20;
        const fa = fluteAmp || 0;
        const fc = fluteCount || 8;
        const sa0 = startAngle || 0;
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
            const fluteAO = fa > 0 ? (0.86 + 0.14 * Math.cos(ang * fc)) : 1.0;
            this.addVertex(cx + ca * r, p.y, cz + sa * r, ca * dy, -dr, sa * dy, u, v, (p.ao !== undefined ? p.ao : 1.0) * fluteAO);
          }
        }
        const stride = s + 1;
        for (let j = 0; j < rings - 1; j++) {
          for (let i = 0; i < s; i++) {
            const a = base + j * stride + i;
            this.addQuad(a, a + 1, a + stride + 1, a + stride);
          }
        }
      }

      addSweep(curvePts, section, closedSection, customUp) {
        const nPts = curvePts.length;
        const nSec = section.length;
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
            nx = t[1] * bz - t[2] * by;
            ny = t[2] * bx - t[0] * bz;
            nz = t[0] * by - t[1] * bx;
            const nl = Math.hypot(nx, ny, nz) || 1;
            nx /= nl; ny /= nl; nz /= nl;
            bx = ny * t[2] - nz * t[1];
            by = nz * t[0] - nx * t[2];
            bz = nx * t[1] - ny * t[0];
          } else {
            if (!prevN) {
              let ux = 0, uy = 1, uz = 0;
              if (Math.abs(t[1]) > 0.92) { ux = 1; uy = 0; }
              nx = t[1] * uz - t[2] * uy;
              ny = t[2] * ux - t[0] * uz;
              nz = t[0] * uy - t[1] * ux;
              const nl = Math.hypot(nx, ny, nz) || 1;
              nx /= nl; ny /= nl; nz /= nl;
            } else {
              const d = prevN[0] * t[0] + prevN[1] * t[1] + prevN[2] * t[2];
              nx = prevN[0] - d * t[0];
              ny = prevN[1] - d * t[1];
              nz = prevN[2] - d * t[2];
              const nl = Math.hypot(nx, ny, nz) || 1;
              nx /= nl; ny /= nl; nz /= nl;
            }
            prevN = [nx, ny, nz];
            bx = t[1] * nz - t[2] * ny;
            by = t[2] * nx - t[0] * nz;
            bz = t[0] * ny - t[1] * nx;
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
            const snu = dv, snv = -du;
            this.addVertex(
              px, py, pz,
              nx * snu + bx * snv, ny * snu + by * snv, nz * snu + bz * snv,
              j / Math.max(1, nSec - 1), vCoord,
              (cp.ao !== undefined ? cp.ao : 1.0) * (s.ao !== undefined ? s.ao : 1.0)
            );
          }
        }
        const limJ = closedSection ? nSec : nSec - 1;
        for (let i = 0; i < nPts - 1; i++) {
          for (let j = 0; j < limJ; j++) {
            const jNext = (j + 1) % nSec;
            const a = base + i * nSec + j;
            const b = base + i * nSec + jNext;
            const c = base + (i + 1) * nSec + jNext;
            const d = base + (i + 1) * nSec + j;
            this.addQuad(a, d, c, b);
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

    function circleSection(n, rx, ry) {
      const arr = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        arr.push({ u: Math.cos(a) * rx, v: Math.sin(a) * ry, ao: 0.9 + 0.1 * Math.sin(a) });
      }
      return arr;
    }

    function gothicArchPoints(halfW, baseY, apexY, zVal, segs) {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const u = Math.abs(t - 0.5) * 2.0;
        const sign = t < 0.5 ? -1 : 1;
        const x = sign * halfW * Math.sin(u * Math.PI * 0.5);
        const y = baseY + (apexY - baseY) * Math.pow(Math.cos(u * Math.PI * 0.5), 0.78);
        pts.push({ x, y, z: zVal, ao: 0.90 + 0.10 * (1 - u) });
      }
      return pts;
    }

    function createArchInscriptionTexture(text) {
      const cv = document.createElement('canvas');
      cv.width = 2048;
      cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, 'rgba(38,24,10,0.0)');
      g.addColorStop(0.2, 'rgba(32,20,8,0.58)');
      g.addColorStop(0.8, 'rgba(32,20,8,0.58)');
      g.addColorStop(1, 'rgba(38,24,10,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 2048, 256);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 66px "Palatino Linotype","Book Antiqua","Georgia",serif';
      ctx.fillStyle = 'rgba(18, 11, 4, 0.92)';
      ctx.fillText(text, 1024, 136);
      ctx.fillStyle = '#dfba62';
      ctx.fillText(text, 1024, 131);
      const tex = new THREE.CanvasTexture(cv);
      tex.needsUpdate = true;
      return tex;
    }

    function createFloorReflectionTexture() {
      const cv = document.createElement('canvas');
      cv.width = 2048;
      cv.height = 1024;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);

      function drawWizardingLine(text, cx, cy, fontSize, letterSpacing) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        let totalW = 0;
        const widths = [];
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          const isDrop = (i === 0 && ch === 'I');
          ctx.font = isDrop
            ? `italic 700 ${Math.round(fontSize * 1.24)}px "Palatino Linotype","Book Antiqua","Garamond","Georgia",serif`
            : `italic 600 ${fontSize}px "Palatino Linotype","Book Antiqua","Garamond","Georgia",serif`;
          const w = ctx.measureText(ch).width;
          widths.push({ w, isDrop });
          totalW += w + (i < text.length - 1 ? letterSpacing : 0);
        }
        let curX = -totalW * 0.5;
        for (let i = 0; i < text.length; i++) {
          const ch = text[i];
          const { w, isDrop } = widths[i];
          const xPos = curX + w * 0.5;
          const normX = xPos / (totalW * 0.5 + 1);
          const yArc = normX * normX * 22.0;
          ctx.save();
          ctx.translate(xPos, yArc);
          ctx.transform(1, 0, -0.14, 1.06, 0, 0);
          ctx.font = isDrop
            ? `italic 700 ${Math.round(fontSize * 1.24)}px "Palatino Linotype","Book Antiqua","Garamond","Georgia",serif`
            : `italic 600 ${fontSize}px "Palatino Linotype","Book Antiqua","Garamond","Georgia",serif`;
          ctx.shadowColor = 'rgba(255, 190, 70, 0.95)';
          ctx.shadowBlur = 28;
          ctx.fillStyle = '#ffe5a0';
          ctx.fillText(ch, 0, 0);
          ctx.shadowBlur = 6;
          ctx.fillStyle = '#fff6dc';
          ctx.fillText(ch, 0, 0);
          if (isDrop || ch === 'h' || ch === 'f' || ch === 'd' || ch === 'y') {
            ctx.strokeStyle = 'rgba(255, 232, 165, 0.72)';
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            if (isDrop) {
              ctx.moveTo(-26, -fontSize * 0.48);
              ctx.quadraticCurveTo(0, -fontSize * 0.58, 30, -fontSize * 0.46);
              ctx.moveTo(-22, fontSize * 0.46);
              ctx.quadraticCurveTo(2, fontSize * 0.56, 26, fontSize * 0.42);
            } else if (ch === 'y') {
              ctx.moveTo(-6, fontSize * 0.34);
              ctx.quadraticCurveTo(-24, fontSize * 0.58, -46, fontSize * 0.48);
            } else {
              ctx.moveTo(-4, -fontSize * 0.42);
              ctx.quadraticCurveTo(10, -fontSize * 0.56, 24, -fontSize * 0.48);
            }
            ctx.stroke();
          }
          ctx.restore();
          curX += w + letterSpacing;
        }
        ctx.restore();
      }

      function drawFiligree(cy, halfW, scaleY) {
        ctx.save();
        ctx.translate(1024, cy);
        ctx.strokeStyle = 'rgba(255, 212, 120, 0.74)';
        ctx.fillStyle = 'rgba(255, 232, 168, 0.88)';
        ctx.shadowColor = 'rgba(255, 185, 65, 0.85)';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(0, -16 * scaleY);
        ctx.lineTo(7, -4 * scaleY);
        ctx.lineTo(22, 0);
        ctx.lineTo(7, 4 * scaleY);
        ctx.lineTo(0, 16 * scaleY);
        ctx.lineTo(-7, 4 * scaleY);
        ctx.lineTo(-22, 0);
        ctx.lineTo(-7, -4 * scaleY);
        ctx.closePath();
        ctx.fill();
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * 34, 0);
          ctx.bezierCurveTo(s * 140, -18 * scaleY, s * (halfW * 0.55), 16 * scaleY, s * halfW, -6 * scaleY);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s * (halfW + 10), -10 * scaleY, 7, 0, Math.PI * 1.5);
          ctx.stroke();
        }
        ctx.restore();
      }

      drawFiligree(235, 360, 1.0);
      drawWizardingLine('I show not your face,', 1024, 390, 118, 7);
      drawWizardingLine("but your heart's desire", 1024, 575, 124, 6);
      drawFiligree(745, 420, -1.0);

      const tex = new THREE.CanvasTexture(cv);
      tex.needsUpdate = true;
      return tex;
    }

    let audioCtx = null;
    function playErisedChord(opening) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const notes = opening ? [293.66, 369.99, 440.0, 554.37, 659.25, 880.0] : [554.37, 440.0, 369.99, 293.66];
        notes.forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + idx * 0.14);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.042, now + idx * 0.14 + 0.18);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 3.1);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + idx * 0.14);
          osc.stop(now + idx * 0.14 + 3.2);
        });
      } catch {}
    }

    function ensureBuilt() {
      if (built) return;
      built = true;

      // Z-UP world anchor -> inner Y-UP mirrorRoot (rotation.x = +PI/2 maps +Y->+Z up, +Z->-Y front)
      anchor = new THREE.Object3D();
      anchor.position.set(MX, MY, MZ);
      anchor.rotation.z = Math.atan2(NX, -NY);
      scene.add(anchor);

      mirrorRoot = new THREE.Object3D();
      mirrorRoot.rotation.x = Math.PI * 0.5;
      mirrorRoot.scale.set(MIRROR_SCALE, MIRROR_SCALE, MIRROR_SCALE);
      anchor.add(mirrorRoot);

      // --- SCULPTED ANTIQUE-GOLD GOTHIC FRAME (3.90m tall x 1.92m wide) ---
      const goldBuilder = new MeshBuilder();

      function addClawedFoot(side) {
        const fx = side * 0.70;
        const fz = 0.03;
        goldBuilder.addLathe(fx, fz, [
          { y: 0.02, r: 0.145, ao: 0.62 },
          { y: 0.07, r: 0.175, ao: 0.76 },
          { y: 0.14, r: 0.155, ao: 0.80 },
          { y: 0.21, r: 0.175, ao: 0.90 },
          { y: 0.25, r: 0.205, ao: 0.98 },
          { y: 0.29, r: 0.185, ao: 0.86 },
          { y: 0.34, r: 0.235, ao: 0.94 },
          { y: 0.37, r: 0.245, ao: 0.84 },
        ], 24, 0.09, 8);

        const shinPts = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          shinPts.push({
            x: fx,
            y: 0.34 - t * 0.22,
            z: fz + 0.16 + Math.sin(t * Math.PI) * 0.065,
            scale: 0.055 * (1.0 - 0.35 * t) * (0.85 + 0.25 * Math.sin(t * Math.PI * 2)),
            ao: 0.85 + 0.15 * Math.sin(t * Math.PI),
          });
        }
        goldBuilder.addSweep(shinPts, circleSection(10, 1.35, 0.75), true);

        const talonAngles = [side * 0.16 - 0.66, side * 0.10 - 0.22, side * 0.10 + 0.22, side * 0.16 + 0.66];
        const talonLengths = [0.24, 0.31, 0.31, 0.24];
        const toeSec = circleSection(12, 1.0, 0.82);

        for (let t = 0; t < 4; t++) {
          const ang = talonAngles[t];
          const len = talonLengths[t];
          const dx = Math.sin(ang), dz = Math.cos(ang);
          const pts = [];
          for (let s = 0; s <= 18; s++) {
            const f = s / 18;
            const dist = 0.075 + f * len;
            let archY, rad;
            if (f < 0.72) {
              const u = f / 0.72;
              archY = 0.145 * Math.pow(1.0 - u, 1.2) + 0.065 * Math.sin(u * Math.PI) + 0.022;
              rad = 0.056 * (0.92 + 0.26 * Math.sin(u * Math.PI * 1.4)) * (1.0 - 0.28 * u);
            } else {
              const c = (f - 0.72) / 0.28;
              archY = 0.042 * (1.0 - c) + 0.016 * Math.sin(c * Math.PI) + 0.004;
              rad = 0.036 * Math.pow(1.0 - c, 0.95) + 0.004;
            }
            pts.push({
              x: fx + dx * dist,
              y: Math.max(0.004, archY),
              z: fz + dz * dist,
              scale: rad,
              ao: f > 0.72 ? 0.68 : (0.76 + 0.24 * Math.sin(f * Math.PI)),
            });
          }
          goldBuilder.addSweep(pts, toeSec, true);
        }

        const spurPts = [];
        for (let s = 0; s <= 10; s++) {
          const f = s / 10;
          spurPts.push({
            x: fx,
            y: Math.max(0.008, 0.13 * (1 - f) + 0.045 * Math.sin(f * Math.PI)),
            z: fz - 0.07 - f * 0.22,
            scale: 0.048 * (1 - 0.76 * f) + 0.006,
            ao: 0.68,
          });
        }
        goldBuilder.addSweep(spurPts, toeSec, true);
      }
      addClawedFoot(-1);
      addClawedFoot(1);

      // Stepped Gothic Base Plinth & Carved Apron
      goldBuilder.addBox(0, 0.385, 0.0, 1.88, 0.075, 0.34, 0.72, 0.92);
      goldBuilder.addBox(0, 0.455, 0.01, 1.74, 0.070, 0.28, 0.78, 0.96);
      goldBuilder.addBox(0, 0.535, 0.01, 1.84, 0.095, 0.32, 0.84, 1.00);
      goldBuilder.addBox(0, 0.608, 0.02, 1.66, 0.055, 0.25, 0.88, 1.00);
      for (const side of [-1, 1]) {
        const sPts = [];
        for (let i = 0; i <= 16; i++) {
          const t = i / 16;
          sPts.push({
            x: side * (0.04 + t * 0.50),
            y: 0.345 - 0.055 * Math.sin(t * Math.PI) + 0.02 * Math.cos(t * Math.PI * 2),
            z: 0.145,
            scale: 0.022 * (1.0 - 0.25 * Math.abs(t - 0.5)),
            ao: 0.86,
          });
        }
        goldBuilder.addSweep(sPts, circleSection(8, 1.1, 0.8), true);
      }
      goldBuilder.addLathe(0, 0.165, [
        { y: 0.47, r: 0.015, ao: 0.82 },
        { y: 0.505, r: 0.068, ao: 0.96 },
        { y: 0.535, r: 0.088, ao: 1.00 },
        { y: 0.565, r: 0.068, ao: 0.96 },
        { y: 0.60, r: 0.015, ao: 0.84 },
      ], 8, 0.08, 4, Math.PI * 0.25);

      // Paired Fluted Gothic Columnar Pilasters & Flanking Pinnacles
      for (const side of [-1, 1]) {
        const px = side * 0.74;
        goldBuilder.addBox(px, 1.62, -0.055, 0.31, 2.06, 0.15, 0.72, 0.84);
        goldBuilder.addLathe(px + side * 0.10, 0.105, [
          { y: 0.62, r: 0.108, ao: 0.76 },
          { y: 0.68, r: 0.088, ao: 0.88 },
          { y: 0.74, r: 0.078, ao: 0.92 },
          { y: 1.15, r: 0.072, ao: 0.96 },
          { y: 1.19, r: 0.094, ao: 1.00 },
          { y: 1.23, r: 0.072, ao: 0.95 },
          { y: 1.92, r: 0.069, ao: 0.96 },
          { y: 1.96, r: 0.090, ao: 1.00 },
          { y: 2.00, r: 0.069, ao: 0.94 },
          { y: 2.46, r: 0.068, ao: 0.92 },
          { y: 2.54, r: 0.108, ao: 1.00 },
          { y: 2.61, r: 0.124, ao: 1.00 },
          { y: 2.65, r: 0.106, ao: 0.86 },
        ], 22, 0.095, 10);

        goldBuilder.addLathe(px - side * 0.115, 0.105, [
          { y: 0.62, r: 0.058, ao: 0.78 },
          { y: 0.70, r: 0.044, ao: 0.92 },
          { y: 1.56, r: 0.041, ao: 0.96 },
          { y: 1.60, r: 0.058, ao: 1.00 },
          { y: 1.64, r: 0.041, ao: 0.95 },
          { y: 2.50, r: 0.040, ao: 0.95 },
          { y: 2.58, r: 0.064, ao: 1.00 },
          { y: 2.63, r: 0.056, ao: 0.88 },
        ], 16, 0.065, 8);

        const midX = px - side * 0.008;
        for (let tier = 0; tier < 3; tier++) {
          const ty0 = 0.74 + tier * 0.59;
          const ty1 = ty0 + 0.50;
          const miniArch = gothicArchPoints(0.052, ty1 - 0.12, ty1, 0.045, 14);
          for (let k = 0; k < miniArch.length; k++) miniArch[k].x += midX;
          goldBuilder.addSweep(miniArch, circleSection(6, 0.013, 0.016), true, [0, 0, 1]);
          goldBuilder.addBox(midX, (ty0 + ty1 - 0.06) * 0.5, 0.036, 0.018, 0.36, 0.025, 0.82, 0.96);
          goldBuilder.addBox(midX, ty0 - 0.02, 0.048, 0.12, 0.028, 0.04, 0.86, 1.00);
        }

        goldBuilder.addBox(px + side * 0.02, 2.675, 0.045, 0.37, 0.085, 0.32, 0.84, 1.00);
        goldBuilder.addBox(px + side * 0.02, 2.730, 0.050, 0.33, 0.045, 0.28, 0.88, 1.00);

        const spX = px + side * 0.07;
        const spZ = 0.065;
        goldBuilder.addLathe(spX, spZ, [
          { y: 2.74, r: 0.128, ao: 0.86 },
          { y: 2.84, r: 0.106, ao: 0.94 },
          { y: 2.89, r: 0.124, ao: 1.00 },
          { y: 2.93, r: 0.090, ao: 0.90 },
          { y: 3.18, r: 0.062, ao: 0.96 },
          { y: 3.38, r: 0.032, ao: 1.00 },
          { y: 3.51, r: 0.010, ao: 1.00 },
          { y: 3.55, r: 0.026, ao: 1.00 },
          { y: 3.60, r: 0.003, ao: 1.00 },
        ], 8, 0.0, 4, Math.PI * 0.125);

        for (let c = 0; c < 4; c++) {
          const cy = 2.96 + c * 0.13;
          const cr = 0.086 - c * 0.016;
          for (const dir of [-1, 1]) {
            const leafPts = [
              { x: spX + dir * (cr - 0.01), y: cy - 0.02, z: spZ, scale: 0.018, ao: 0.85 },
              { x: spX + dir * (cr + 0.035), y: cy + 0.015, z: spZ + 0.01, scale: 0.022, ao: 1.0 },
              { x: spX + dir * (cr + 0.018), y: cy + 0.055, z: spZ + 0.015, scale: 0.006, ao: 1.0 },
            ];
            goldBuilder.addSweep(leafPts, circleSection(6, 1.0, 0.7), true);
          }
        }
      }

      // Pointed Gothic Arch Crest & Inscription Hood
      const archSectionOuter = [
        { u: -0.075, v: -0.14, ao: 0.72 },
        { u:  0.075, v: -0.14, ao: 0.76 },
        { u:  0.085, v:  0.06, ao: 0.92 },
        { u:  0.055, v:  0.14, ao: 1.00 },
        { u: -0.020, v:  0.15, ao: 1.00 },
        { u: -0.065, v:  0.10, ao: 0.88 },
        { u: -0.080, v:  0.02, ao: 0.82 },
      ];
      goldBuilder.addSweep(gothicArchPoints(0.76, 2.58, 3.40, 0.02, 40), archSectionOuter, true, [0, 0, 1]);

      const archSectionInner = [
        { u: -0.042, v: -0.06, ao: 0.78 },
        { u:  0.042, v: -0.06, ao: 0.80 },
        { u:  0.045, v:  0.08, ao: 0.98 },
        { u:  0.000, v:  0.11, ao: 1.00 },
        { u: -0.042, v:  0.08, ao: 0.92 },
      ];
      goldBuilder.addSweep(gothicArchPoints(0.585, 2.56, 3.16, 0.04, 36), archSectionInner, true, [0, 0, 1]);

      {
        const segs = 40;
        const innerP = gothicArchPoints(0.59, 2.56, 3.17, 0.075, segs);
        const outerP = gothicArchPoints(0.73, 2.58, 3.37, 0.075, segs);
        const base = goldBuilder.pos.length / 3;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          goldBuilder.addVertex(innerP[i].x, innerP[i].y, innerP[i].z, 0, 0, 1, u, 0, 0.86);
          goldBuilder.addVertex(outerP[i].x, outerP[i].y, outerP[i].z, 0, 0, 1, u, 1, 0.92);
        }
        for (let i = 0; i < segs; i++) {
          const a = base + i * 2;
          goldBuilder.addQuad(a, a + 2, a + 3, a + 1);
        }
      }

      // Sculpted Gothic Crocket Foliage climbing outer arch
      {
        const archPts = gothicArchPoints(0.81, 2.66, 3.45, 0.055, 16);
        for (let i = 1; i < archPts.length - 1; i++) {
          if (i === 8) continue;
          const p = archPts[i];
          const side = p.x < 0 ? -1 : 1;
          const leafPts = [
            { x: p.x - side * 0.02, y: p.y - 0.01, z: p.z, scale: 0.024, ao: 0.85 },
            { x: p.x + side * 0.045, y: p.y + 0.035, z: p.z + 0.015, scale: 0.028, ao: 1.00 },
            { x: p.x + side * 0.015, y: p.y + 0.085, z: p.z + 0.020, scale: 0.007, ao: 1.00 },
          ];
          goldBuilder.addSweep(leafPts, circleSection(7, 1.0, 0.72), true);
        }
      }

      // Central Crown Crest & Apex Finial Spire
      for (const side of [-1, 1]) {
        const vPts = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          vPts.push({
            x: side * (0.20 * (1 - t) + 0.04 * Math.sin(t * Math.PI * 1.5)),
            y: 3.34 + t * 0.16 + 0.03 * Math.sin(t * Math.PI),
            z: 0.075 + 0.02 * Math.sin(t * Math.PI),
            scale: 0.034 * (1 - 0.45 * t),
            ao: 0.90 + 0.10 * t,
          });
        }
        goldBuilder.addSweep(vPts, circleSection(8, 1.0, 0.85), true);
      }

      goldBuilder.addLathe(0, 0.055, [
        { y: 3.38, r: 0.118, ao: 0.88 },
        { y: 3.47, r: 0.086, ao: 0.96 },
        { y: 3.53, r: 0.102, ao: 1.00 },
        { y: 3.58, r: 0.064, ao: 0.94 },
        { y: 3.74, r: 0.034, ao: 1.00 },
        { y: 3.82, r: 0.014, ao: 1.00 },
        { y: 3.855, r: 0.034, ao: 1.00 },
        { y: 3.90, r: 0.004, ao: 1.00 },
      ], 8, 0.06, 8, Math.PI * 0.125);

      goldBuilder.addBox(0, 0.64, 0.04, 1.24, 0.07, 0.16, 0.80, 0.96);

      frameMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAwake: { value: 0 } },
        vertexShader: /* glsl */`
          attribute float aAO;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec3 vNormal;
          varying float vAO;
          void main() {
            vLocalPos = position;
            vAO = aAO;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uAwake;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec3 vNormal;
          varying float vAO;

          float hash(vec3 p) {
            p = fract(p * 0.3183099 + 0.1);
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }
          float noise3(vec3 x) {
            vec3 i = floor(x), f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash(i+vec3(0,0,0)), hash(i+vec3(1,0,0)), f.x),
                  mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
              mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                  mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          void main() {
            vec3 N = normalize(vNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float grain = noise3(vLocalPos * 28.0) * 0.55 + noise3(vLocalPos * 68.0) * 0.45;
            float filigree = sin(vLocalPos.y * 42.0 + sin(vLocalPos.x * 36.0) * 1.4) * 0.5 + 0.5;
            float patina = smoothstep(0.30, 0.76, noise3(vLocalPos * 6.5 + vec3(2.1)));
            vec3 Nbump = normalize(N + vec3(
              (noise3(vLocalPos * 38.0 + vec3(0.2, 0.0, 0.0)) - 0.5),
              (noise3(vLocalPos * 38.0 + vec3(0.0, 0.2, 0.0)) - 0.5),
              0.0
            ) * 0.16);

            vec3 goldBase = mix(vec3(0.38, 0.26, 0.09), vec3(0.84, 0.64, 0.26), grain * 0.55 + filigree * 0.20 + 0.25);
            goldBase = mix(goldBase, vec3(0.18, 0.12, 0.05), patina * 0.46);

            // Z-UP world lighting (cool moonlight from corridor + warm castle sconce glow)
            vec3 Lmoon = normalize(vec3(0.65, -0.45, 0.60));
            vec3 Ltorch = normalize(vec3(-0.35, -0.75, 0.55));
            vec3 Hmoon = normalize(Lmoon + V);
            vec3 Htorch = normalize(Ltorch + V);

            float ndm = max(dot(Nbump, Lmoon), 0.0);
            float ndt = max(dot(Nbump, Ltorch), 0.0);
            float specM = pow(max(dot(Nbump, Hmoon), 0.0), 36.0);
            float specT = pow(max(dot(Nbump, Htorch), 0.0), 24.0);
            float fres = pow(1.0 - max(dot(Nbump, V), 0.0), 3.0);

            float heightAO = smoothstep(0.0, 0.35, vLocalPos.y) * 0.28 + 0.72;
            float ao = vAO * heightAO;

            vec3 col = goldBase * (0.24 + 0.46 * ndm * vec3(0.76, 0.85, 1.0) + 0.56 * ndt * vec3(1.0, 0.86, 0.64));
            col += vec3(0.92, 0.86, 0.74) * specM * 0.34;
            col += vec3(1.0, 0.84, 0.50) * specT * 0.46;
            col += vec3(0.92, 0.76, 0.42) * fres * 0.28;

            vec3 mirrorCenter = vec3(0.0, 1.88, 0.08);
            vec3 toCenter = mirrorCenter - vLocalPos;
            float distM = length(toCenter);
            float innerGlow = (1.0 - smoothstep(0.45, 1.55, distM)) * uAwake;
            col += vec3(1.0, 0.78, 0.34) * innerGlow * 0.68;

            col *= ao;
            col = 1.0 - exp(-col * 1.12);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      mirrorRoot.add(new THREE.Mesh(goldBuilder.build(), frameMat));

      // Solid Dark Oak Backing Panel
      const backBuilder = new MeshBuilder();
      backBuilder.addBox(0, 1.72, -0.145, 1.48, 2.28, 0.06, 0.65, 0.75);
      {
        const segs = 28;
        const ap = gothicArchPoints(0.70, 2.56, 3.32, -0.145, segs);
        const cIdx = backBuilder.addVertex(0, 2.56, -0.175, 0, 0, -1, 0.5, 0, 0.6);
        const ring = [];
        for (let i = 0; i <= segs; i++) {
          ring.push(backBuilder.addVertex(ap[i].x, ap[i].y, -0.175, 0, 0, -1, i / segs, 1, 0.68));
        }
        for (let i = 0; i < segs; i++) backBuilder.addTri(cIdx, ring[i], ring[i + 1]);
      }
      const backMat = new THREE.ShaderMaterial({
        vertexShader: `varying vec3 vN; void main(){ vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vN; void main(){ float l = 0.25 + 0.35*max(dot(vN, normalize(vec3(0.4,0.4,0.8))), 0.0); gl_FragColor=vec4(vec3(0.12,0.08,0.05)*l, 1.0); }`,
        side: THREE.DoubleSide,
      });
      mirrorRoot.add(new THREE.Mesh(backBuilder.build(), backMat));

      // Curved Engraved Backwards Inscription Band on Top Gothic Arch
      const archInscTex = createArchInscriptionTexture('ERISED STRA EHRU OYT UBE CAFRU OYT ON WOHSI');
      const inscGeo = new THREE.BufferGeometry();
      {
        const segs = 48;
        const inP = gothicArchPoints(0.605, 2.57, 3.19, 0.088, segs);
        const outP = gothicArchPoints(0.715, 2.59, 3.35, 0.088, segs);
        const pos = [], uvs = [], idx = [];
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          pos.push(inP[i].x, inP[i].y, inP[i].z);
          uvs.push(u, 0);
          pos.push(outP[i].x, outP[i].y, outP[i].z);
          uvs.push(u, 1);
        }
        for (let i = 0; i < segs; i++) {
          const a = i * 2;
          idx.push(a, a + 2, a + 3, a, a + 3, a + 1);
        }
        inscGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        inscGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
        inscGeo.setIndex(idx);
      }
      inscMat = new THREE.ShaderMaterial({
        uniforms: { uTex: { value: archInscTex }, uAwake: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: /* glsl */`
          uniform sampler2D uTex;
          uniform float uAwake;
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec4 t = texture2D(uTex, vUv);
            float sweep = 0.5 + 0.5 * sin(uTime * 1.4 - vUv.x * 7.0);
            vec3 col = t.rgb * (0.78 + 0.45 * uAwake + 0.25 * uAwake * sweep);
            col += vec3(1.0, 0.80, 0.35) * t.a * uAwake * 0.55;
            col = 1.0 - exp(-col * 1.15);
            gl_FragColor = vec4(col, t.a * 0.96);
          }
        `,
      });
      mirrorRoot.add(new THREE.Mesh(inscGeo, inscMat));

      // --- REAL-TIME PLANAR MIRROR GLASS (Exact Gothic Arch Bevel SDF) ---
      if (THREE.WebGLRenderTarget) {
        reflRT = new THREE.WebGLRenderTarget(1024, 1024);
      }
      reflCam = new THREE.PerspectiveCamera(65, 1, 0.1, 2500);
      reflCam.up.set(0, 0, 1);
      reflTexMatrix = new THREE.Matrix4();

      const glassGeo = new THREE.BufferGeometry();
      {
        const segsX = 32, segsY = 24;
        const pos = [], uvs = [], idx = [];
        const yBot = 0.675, ySpring = 2.56, yApex = 3.15, halfW = 0.575;
        for (let j = 0; j <= segsY; j++) {
          const v = j / segsY;
          for (let i = 0; i <= segsX; i++) {
            const u = i / segsX;
            const s = u * 2 - 1;
            const x = s * halfW;
            const absX = Math.min(1.0, Math.abs(s));
            const uArch = Math.asin(absX) / (Math.PI * 0.5);
            const yTop = ySpring + (yApex - ySpring) * Math.pow(Math.cos(uArch * Math.PI * 0.5), 0.78);
            const y = yBot + (yTop - yBot) * v;
            const vNorm = (y - yBot) / (yApex - yBot);
            pos.push(x, y, 0.035);
            uvs.push(u, vNorm);
          }
        }
        const stride = segsX + 1;
        for (let j = 0; j < segsY; j++) {
          for (let i = 0; i < segsX; i++) {
            const a = j * stride + i;
            idx.push(a, a + 1, a + stride + 1, a, a + stride + 1, a + stride);
          }
        }
        glassGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        glassGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
        glassGeo.setIndex(idx);
        glassGeo.computeVertexNormals();
      }

      glassMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAwake: { value: 0 },
          uRipple: { value: 0 },
          uHasRefl: { value: reflRT ? 1.0 : 0.0 },
          uReflTex: { value: reflRT ? reflRT.texture : null },
          uTexMatrix: { value: reflTexMatrix },
        },
        vertexShader: /* glsl */`
          uniform mat4 uTexMatrix;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec3 vNormal;
          varying vec4 vReflCoord;
          void main() {
            vUv = uv;
            vLocalPos = position;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vNormal = normalize(mat3(modelMatrix) * normal);
            vReflCoord = uTexMatrix * wp;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uAwake;
          uniform float uRipple;
          uniform float uHasRefl;
          uniform sampler2D uReflTex;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying vec3 vLocalPos;
          varying vec3 vNormal;
          varying vec4 vReflCoord;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
              mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float fbm(vec2 p) {
            float v = 0.0, a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * vnoise(p);
              p = p * 2.04 + vec2(1.7, 9.2);
              a *= 0.5;
            }
            return v;
          }

          // Exact pointed gothic arch top boundary Y(ax) in meters
          float archTopY(float ax) {
            float s = clamp(ax / 0.575, 0.0, 0.9995);
            float uArch = asin(s) / 1.5707963;
            return 2.56 + 0.59 * pow(max(0.0001, cos(uArch * 1.5707963)), 0.78);
          }

          void main() {
            vec3 N = normalize(vNormal);
            vec3 V = normalize(cameraPosition - vWorldPos);
            float ndv = max(dot(N, V), 0.0);

            vec2 projUv = vReflCoord.xy / max(0.0001, vReflCoord.w);

            // Exact perpendicular distance (meters) to pointed gothic arch mirror perimeter
            float ax = abs(vLocalPos.x);
            float dSide = max(0.0, 0.575 - ax);
            float dBot  = max(0.0, vLocalPos.y - 0.675);
            float yTop  = archTopY(ax);
            float yTop2 = archTopY(min(0.574, ax + 0.004));
            float slope = (yTop2 - yTop) / 0.004;
            float dArch = max(0.0, (yTop - vLocalPos.y) / sqrt(1.0 + slope * slope));
            float edgeMeters = min(min(dSide, dBot), dArch);
            float edgeDist = clamp(edgeMeters / 0.60, 0.0, 1.0);

            float bevelMask = 1.0 - smoothstep(0.0, 0.042, edgeMeters);
            float bevelStep = exp(-pow((edgeMeters - 0.036) * 145.0, 2.0));
            vec2 bevelDir = normalize(vUv - 0.5 + vec2(0.0001));
            vec2 bevelRefract = bevelDir * bevelMask * 0.026;

            vec2 p = vUv * 2.0 - 1.0;
            float distC = length(p * vec2(0.85, 1.0));
            float ringPos = uAwake * 1.55;
            float ring = exp(-pow((distC - ringPos) * 9.0, 2.0)) * sin(uAwake * 3.14159);
            float microWave = fbm(vUv * 5.0 + vec2(uTime * 0.06, -uTime * 0.04)) - 0.5;
            vec2 ripOffset = normalize(p + vec2(0.0001)) * ring * 0.022
                           + vec2(microWave, fbm(vUv * 8.0 - uTime * 0.05) - 0.5) * (0.0016 + 0.012 * uRipple);

            vec2 sampleUv = clamp(projUv + bevelRefract + ripOffset, vec2(0.002), vec2(0.998));

            vec3 reflCol = vec3(0.09, 0.11, 0.15);
            if (uHasRefl > 0.5) {
              if (bevelMask > 0.02) {
                reflCol.r = texture2D(uReflTex, clamp(sampleUv + bevelDir * 0.0032, vec2(0.002), vec2(0.998))).r;
                reflCol.g = texture2D(uReflTex, sampleUv).g;
                reflCol.b = texture2D(uReflTex, clamp(sampleUv - bevelDir * 0.0032, vec2(0.002), vec2(0.998))).b;
              } else {
                reflCol = texture2D(uReflTex, sampleUv).rgb;
              }
            }

            // Dormant: cold silver antique mirror; Awakened: warm luminous golden mirror-world
            vec3 dormantCol = reflCol * vec3(0.82, 0.88, 0.94) * 0.92;
            float luma = dot(reflCol, vec3(0.299, 0.587, 0.114));
            vec3 warmRefl = mix(reflCol * vec3(1.18, 0.92, 0.54), vec3(1.0, 0.80, 0.40) * (0.24 + luma * 1.32), 0.38);
            float reveal = smoothstep(0.0, 1.0, uAwake * 1.45 - distC * 0.45 + microWave * 0.22);
            vec3 col = mix(dormantCol, warmRefl * 1.18, reveal);

            float mist1 = fbm(vec2(vUv.x * 3.2 + uTime * 0.12, vUv.y * 2.4 - uTime * 0.08));
            float mist2 = fbm(vec2(vUv.x * 5.8 - uTime * 0.09, vUv.y * 4.5 - uTime * 0.14));
            float swirl = smoothstep(0.38, 0.82, mist1 * 0.6 + mist2 * 0.4);
            float edgeBand = 1.0 - smoothstep(0.03, 0.36, edgeDist);
            col += vec3(1.0, 0.78, 0.34) * swirl * (0.14 + 0.30 * edgeBand) * reveal;
            col += vec3(0.95, 0.68, 0.22) * mist1 * (1.0 - smoothstep(0.0, 0.32, vUv.y)) * 0.24 * reveal;

            // Delicate antique silvering foxing ONLY in outermost corners
            float fox = smoothstep(0.62, 0.82, fbm(vUv * 32.0 + vec2(4.2, 1.9))) * (1.0 - smoothstep(0.01, 0.18, edgeDist));
            col = mix(col, vec3(0.03, 0.032, 0.038), fox * 0.58 * (1.0 - reveal * 0.55));

            // Liquid-mercury golden shockwave ring during transition
            col += vec3(1.0, 0.88, 0.52) * ring * 1.10;

            // Optical Fresnel + beveled glass chamfer catchlight (ignites molten gold on Revelio)
            float fres = pow(1.0 - ndv, 3.2);
            col += mix(vec3(0.28, 0.36, 0.48), vec3(1.0, 0.82, 0.42), reveal) * fres * (0.28 + 0.30 * reveal);
            float bevelPulse = 0.84 + 0.16 * sin(uTime * 2.4 + vUv.y * 8.0);
            col += mix(vec3(0.46, 0.54, 0.66), vec3(1.0, 0.84, 0.40) * 1.45 * bevelPulse, reveal) * (bevelStep * 0.48 + bevelMask * 0.14);

            // Soft bloom-safe rolloff (VFX_GUIDELINES §2)
            col = 1.0 - exp(-col * 1.08);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      mirrorRoot.add(new THREE.Mesh(glassGeo, glassMat));

      // --- OPTION A: OPTICAL FLOOR REFLECTION (Explicit BufferGeometry XZ Quad, zero PlaneGeometry dependency) ---
      function createXZQuadGeo(w, h) {
        const hw = w * 0.5, hh = h * 0.5;
        const geo = new THREE.BufferGeometry();
        // In mirrorRoot (Y-UP -> Z-UP): Y=0 is floor, -Z is toward mirror (uv.y=1), +Z is away from mirror (uv.y=0)
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
          -hw, 0,  hh,
           hw, 0,  hh,
           hw, 0, -hh,
          -hw, 0, -hh,
        ]), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([
          0, 0,
          1, 0,
          1, 1,
          0, 1,
        ]), 2));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        geo.computeBoundingSphere();
        return geo;
      }

      const floorReflTex = createFloorReflectionTexture();
      const floorReflGeo = createXZQuadGeo(2.95, 1.55);
      floorReflMat = new THREE.ShaderMaterial({
        uniforms: {
          uTex: { value: floorReflTex },
          uAwake: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          varying vec2 vUv;
          varying vec3 vWp;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWp = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */`
          uniform sampler2D uTex;
          uniform float uAwake;
          uniform float uReveal;
          uniform float uTime;
          varying vec2 vUv;
          varying vec3 vWp;
          void main() {
            vec2 drift = vec2(
              sin(uTime * 1.1 + vUv.y * 8.0) * 0.0020,
              cos(uTime * 0.9 + vUv.x * 7.0) * 0.0016
            ) * uAwake;
            vec4 t = texture2D(uTex, vUv + drift);
            float distFromMirror = 1.0 - vUv.y;
            float waveMask = smoothstep(0.0, 0.35, uReveal * 1.35 - distFromMirror * 0.92);
            vec2 g = vWp.xy * 0.92;
            vec2 f = fract(g);
            float mortar = smoothstep(0.025, 0.075, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
            float stoneTex = 0.80 + 0.20 * mortar;
            float shimmer = 0.88 + 0.12 * sin(uTime * 2.1 - vUv.x * 9.0 + vUv.y * 4.0);
            float edgeFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(0.0, 0.06, 1.0 - vUv.x)
                           * smoothstep(0.0, 0.06, vUv.y) * smoothstep(0.0, 0.06, 1.0 - vUv.y);
            float alpha = t.a * waveMask * uAwake * stoneTex * edgeFade * 0.98;
            vec3 col = vec3(1.0, 0.82, 0.38) * t.rgb * shimmer * stoneTex * 1.45;
            col = 1.0 - exp(-col * 1.18);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const floorReflMesh = new THREE.Mesh(floorReflGeo, floorReflMat);
      floorReflMesh.position.set(0, 0.016, 1.24);
      floorReflMesh.scale.set(1.12, 1.0, 1.12);
      floorReflMesh.frustumCulled = false;
      floorReflMesh.renderOrder = 5;
      mirrorRoot.add(floorReflMesh);

      // Soft warm amber light pool on flagstones
      const poolGeo = createXZQuadGeo(3.4, 2.8);
      poolMat = new THREE.ShaderMaterial({
        uniforms: { uAwake: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: /* glsl */`
          uniform float uAwake;
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv * 2.0 - 1.0;
            float d = length(vec2(p.x * 1.15, (p.y + 0.25) * 0.85));
            float glow = exp(-d * d * 3.2) * (1.0 - smoothstep(0.55, 1.0, d));
            float breath = 0.90 + 0.10 * sin(uTime * 1.8);
            vec3 col = vec3(1.0, 0.74, 0.30) * glow * uAwake * breath * 0.34;
            gl_FragColor = vec4(col, glow * uAwake * 0.45);
          }
        `,
      });
      const poolMesh = new THREE.Mesh(poolGeo, poolMat);
      poolMesh.position.set(0, 0.012, 1.18);
      poolMesh.scale.set(1.10, 1.0, 1.10);
      poolMesh.frustumCulled = false;
      poolMesh.renderOrder = 4;
      mirrorRoot.add(poolMesh);

      // Rising golden dust motes near the frame
      const moteCount = 80;
      const motePos = new Float32Array(moteCount * 3);
      const moteSeed = new Float32Array(moteCount);
      for (let i = 0; i < moteCount; i++) {
        motePos[i * 3] = (Math.random() - 0.5) * 1.85;
        motePos[i * 3 + 1] = 0.25 + Math.random() * 3.35;
        motePos[i * 3 + 2] = 0.10 + Math.random() * 0.75;
        moteSeed[i] = Math.random();
      }
      const moteGeo = new THREE.BufferGeometry();
      moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));
      moteMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAwake: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          attribute float aSeed;
          uniform float uTime;
          uniform float uAwake;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            float t = fract(aSeed + uTime * (0.045 + aSeed * 0.035));
            p.y = 0.25 + t * 3.45;
            p.x += sin(uTime * 0.8 + aSeed * 18.0) * 0.14;
            p.z += cos(uTime * 0.65 + aSeed * 13.0) * 0.09;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (18.0 + aSeed * 20.0) * (1.0 / max(1.0, -mv.z)) * (0.35 + 0.65 * uAwake);
            float life = sin(t * 3.14159);
            vAlpha = life * (0.08 + 0.75 * uAwake) * (0.65 + 0.35 * sin(uTime * 3.2 + aSeed * 25.0));
          }
        `,
        fragmentShader: /* glsl */`
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float g = exp(-d * d * 4.5) * (1.0 - smoothstep(0.75, 1.0, d));
            gl_FragColor = vec4(1.0, 0.84, 0.44, g * vAlpha * 0.82);
          }
        `,
      });
      mirrorRoot.add(new THREE.Points(moteGeo, moteMat));

      // --- MIRROR-WORLD ONLY MAGIC (Visible ONLY in reflCam pass when Revelio is active!) ---
      // Placed in front of the mirror in mirrorRoot's local Y-UP space (+Z = out into the corridor)
      reflCandlesGroup = new THREE.Object3D();
      reflCandlesGroup.position.set(MX, MY, MZ);
      reflCandlesGroup.rotation.z = Math.atan2(NX, -NY);
      scene.add(reflCandlesGroup);

      const reflInner = new THREE.Object3D();
      reflInner.rotation.x = Math.PI * 0.5;
      reflCandlesGroup.add(reflInner);

      const cCount = 52;
      const cPos = new Float32Array(cCount * 3);
      const cSeed = new Float32Array(cCount);
      for (let i = 0; i < cCount; i++) {
        cPos[i * 3] = (Math.random() - 0.5) * 6.8;
        cPos[i * 3 + 1] = 1.4 + Math.random() * 4.4;
        cPos[i * 3 + 2] = 1.0 + Math.random() * 5.6;
        cSeed[i] = Math.random();
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
      cGeo.setAttribute('aSeed', new THREE.BufferAttribute(cSeed, 1));
      candlePtsMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAwake: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
          attribute float aSeed;
          uniform float uTime;
          uniform float uAwake;
          varying float vA;
          void main() {
            vec3 p = position;
            p.y += sin(uTime * 1.1 + aSeed * 19.0) * 0.16 + (1.0 - uAwake) * -0.45;
            p.x += cos(uTime * 0.55 + aSeed * 13.0) * 0.08;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = (62.0 + aSeed * 54.0) * (1.0 / max(1.2, -mv.z)) * smoothstep(0.0, 0.7, uAwake);
            vA = smoothstep(0.0, 0.75, uAwake) * (0.78 + 0.22 * sin(uTime * 6.2 + aSeed * 31.0));
          }
        `,
        fragmentShader: /* glsl */`
          varying float vA;
          void main() {
            vec2 q = gl_PointCoord - vec2(0.5, 0.46);
            float flame = exp(-dot(q * vec2(3.2, 1.6), q * vec2(3.2, 1.6)) * 16.0);
            float stem = exp(-pow(q.x * 16.0, 2.0)) * smoothstep(0.04, 0.10, q.y) * (1.0 - smoothstep(0.24, 0.36, q.y)) * 0.38;
            float halo = exp(-dot(q, q) * 10.0) * 0.65;
            vec3 col = mix(vec3(1.0, 0.68, 0.18), vec3(1.0, 0.96, 0.82), flame);
            col += vec3(0.95, 0.84, 0.64) * stem;
            gl_FragColor = vec4(col, (flame + halo + stem) * vA * 0.92);
          }
        `,
      });
      reflInner.add(new THREE.Points(cGeo, candlePtsMat));

      const ribBuilder = new MeshBuilder();
      ribbonMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uAwake: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */`
          uniform float uTime;
          uniform float uAwake;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.y += sin(uTime * 0.9 + p.x * 1.4 + p.z * 0.8) * 0.22;
            p.x += cos(uTime * 0.6 + p.z * 1.1) * 0.16;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uAwake;
          varying vec2 vUv;
          void main() {
            float across = sin(vUv.x * 3.14159);
            float along = sin(vUv.y * 3.14159);
            float flow = 0.55 + 0.45 * sin(vUv.y * 18.0 - uTime * 2.4);
            float a = pow(across, 1.8) * along * flow * smoothstep(0.1, 0.85, uAwake) * 0.42;
            vec3 col = mix(vec3(1.0, 0.72, 0.22), vec3(1.0, 0.94, 0.68), across);
            gl_FragColor = vec4(col, a);
          }
        `,
      });
      for (let r = 0; r < 3; r++) {
        const pts = [];
        const yBase = 1.25 + r * 0.78;
        const zBase = 2.0 + r * 1.25;
        for (let s = 0; s <= 32; s++) {
          const t = s / 32;
          const ang = (t - 0.5) * 3.2 + r * 0.85;
          pts.push({
            x: Math.sin(ang) * 2.5,
            y: yBase + Math.sin(t * Math.PI * 2.0 + r) * 0.38,
            z: zBase + Math.cos(ang) * 0.95,
            scale: 1.0,
          });
        }
        const sec = [{ u: 0, v: -0.11 }, { u: 0.02, v: 0.0 }, { u: 0, v: 0.11 }];
        ribBuilder.addSweep(pts, sec, false, [0, 1, 0]);
      }
      reflInner.add(new THREE.Mesh(ribBuilder.build(), ribbonMat));
      reflCandlesGroup.visible = false;
    }

    function distToMirror(camPos) {
      return Math.hypot(camPos.x - MX, camPos.y - MY, (camPos.z - (MZ + 1.9)) * 0.6);
    }

    function isNear(camPos) {
      return distToMirror(camPos) < NEAR_R;
    }

    function triggerRevelio() {
      ensureBuilt();
      targetAwake = targetAwake > 0.5 ? 0 : 1;
      rippleVal = 1.0;
      playErisedChord(targetAwake > 0.5);
      return targetAwake > 0.5;
    }

    // Real-time Planar Reflection Pass (Eric Lengyel Oblique Near-Plane Clipping in Z-UP)
    function preRender(renderer, mainCam) {
      if (!built || !isCurrentlyActive || !reflRT || !renderer || !mainCam) return;
      const d = distToMirror(mainCam.position);
      if (d > REFL_R) return;

      anchor.updateMatrixWorld(true);
      // Mirror plane center in world space (Z-UP, accounting for MIRROR_SCALE)
      _mPos.set(MX + NX * (0.035 * MIRROR_SCALE), MY + NY * (0.035 * MIRROR_SCALE), MZ + 1.90 * MIRROR_SCALE);
      _cPos.copy(mainCam.position);

      // Check camera is in front of the mirror face
      _view.subVectors(_mPos, _cPos);
      if (_view.dot(_mNorm) > 0) return;

      // Reflect camera position across mirror plane
      _view.reflect(_mNorm).negate().add(_mPos);

      // Reflect camera look-at point across mirror plane
      _rotMat.extractRotation(mainCam.matrixWorld);
      _look.set(0, 0, -1).applyMatrix4(_rotMat).add(_cPos);
      _target.subVectors(_mPos, _look).reflect(_mNorm).negate().add(_mPos);

      // Reflect camera up vector (Z-UP -> (0,0,1))
      _up.set(0, 1, 0).applyMatrix4(_rotMat).reflect(_mNorm).normalize();

      reflCam.position.copy(_view);
      reflCam.up.copy(_up);
      reflCam.lookAt(_target);
      reflCam.fov = mainCam.fov;
      reflCam.aspect = mainCam.aspect;
      reflCam.near = mainCam.near;
      reflCam.far = mainCam.far;
      reflCam.updateProjectionMatrix();
      reflCam.updateMatrixWorld(true);

      // Texture projection matrix (uses unmodified perspective projection)
      reflTexMatrix.set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0
      );
      reflTexMatrix.multiply(reflCam.projectionMatrix);
      reflTexMatrix.multiply(reflCam.matrixWorldInverse);

      // Apply Eric Lengyel Oblique Near-Plane Clipping so stone wall behind the mirror is 100% clipped!
      _pView.copy(_mPos).applyMatrix4(reflCam.matrixWorldInverse);
      _nView.copy(_mNorm).transformDirection(reflCam.matrixWorldInverse).normalize();
      // Ensure normal points away from reflCam (into corridor, -Z view)
      if (_nView.z > 0) _nView.negate();
      _clipPlane.set(_nView.x, _nView.y, _nView.z, -_nView.dot(_pView));

      const proj = reflCam.projectionMatrix;
      const el = proj.elements;
      _q.x = (Math.sign(_clipPlane.x) + el[8]) / el[0];
      _q.y = (Math.sign(_clipPlane.y) + el[9]) / el[5];
      _q.z = -1.0;
      _q.w = (1.0 + el[10]) / el[14];
      const dotQ = _clipPlane.dot(_q);
      if (Math.abs(dotQ) > 1e-5) {
        _clipPlane.multiplyScalar(2.0 / dotQ);
        el[2] = _clipPlane.x;
        el[6] = _clipPlane.y;
        el[10] = _clipPlane.z + 1.0 - 0.0001;
        el[14] = _clipPlane.w;
      }

      const prevRT = renderer.getRenderTarget();
      anchor.visible = false;
      reflCandlesGroup.visible = awakeVal > 0.01;
      renderer.setRenderTarget(reflRT);
      renderer.clear();
      renderer.render(scene, reflCam);
      renderer.setRenderTarget(prevRT);
      reflCandlesGroup.visible = false;
      anchor.visible = true;
    }

    function update(clock, camPos, reflecting, enabled) {
      const dist = distToMirror(camPos);
      isCurrentlyNear = enabled && dist < NEAR_R;
      isCurrentlyActive = enabled && !reflecting && dist < BUILD_R;

      if (!built) {
        if (!enabled || dist >= BUILD_R) return false;
        ensureBuilt();
      }

      anchor.visible = enabled && !reflecting && dist < BUILD_R;
      if (!anchor.visible) return false;

      const dt = lastClock < 0 ? 0.016 : Math.min(0.05, Math.max(0, clock - lastClock));
      lastClock = clock;

      const rate = targetAwake > 0.5 ? 0.34 : 0.48;
      awakeVal += (targetAwake - awakeVal) * Math.min(1, dt * rate * 3.0);
      const revTarget = targetAwake > 0.5 ? Math.max(0, (awakeVal - 0.25) / 0.75) : 0;
      revealVal += (revTarget - revealVal) * Math.min(1, dt * 1.6);
      rippleVal = Math.max(0, rippleVal - dt * 0.55);

      frameMat.uniforms.uTime.value = clock;
      frameMat.uniforms.uAwake.value = awakeVal;
      inscMat.uniforms.uTime.value = clock;
      inscMat.uniforms.uAwake.value = awakeVal;
      glassMat.uniforms.uTime.value = clock;
      glassMat.uniforms.uAwake.value = awakeVal;
      glassMat.uniforms.uRipple.value = rippleVal;
      floorReflMat.uniforms.uTime.value = clock;
      floorReflMat.uniforms.uAwake.value = awakeVal;
      floorReflMat.uniforms.uReveal.value = revealVal;
      moteMat.uniforms.uTime.value = clock;
      moteMat.uniforms.uAwake.value = awakeVal;
      poolMat.uniforms.uTime.value = clock;
      poolMat.uniforms.uAwake.value = awakeVal;
      candlePtsMat.uniforms.uTime.value = clock;
      candlePtsMat.uniforms.uAwake.value = awakeVal;
      ribbonMat.uniforms.uTime.value = clock;
      ribbonMat.uniforms.uAwake.value = awakeVal;

      return isCurrentlyNear;
    }

    return { isNear, triggerRevelio, preRender, update };
  };
})();
