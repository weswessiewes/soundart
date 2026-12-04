/* Untitled (Droplets)
   Sound from the microphone moves a rainbow "brush" across the screen.
   The brush leaves glowing dots with a soft ring that spreads outward.
   Each dot swells quickly, then slowly shrinks and fades away.
   Louder sound = bigger dots and faster brush. Silence = the brush rests.
   Audio is analyzed live in your browser and never recorded. */

(() => {
  // ---- settings you can tweak ----
  const SENSITIVITY = 9;     // higher = reacts to quieter sound
  const PAPER = '#efeeec';
  const GROW = 0.35;         // seconds for a dot to swell to full size
  const LIFE = 8;            // seconds from appearing to gone
  const END_SIZE = 0.5;      // final size as a fraction of full size
  const RAINBOW_SPEED = 0.22;// degrees of hue per pixel of brush travel
  const MAX_DOTS = 260;

  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');
  const entry = document.getElementById('entry');
  let W, H;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();

  // ---- audio ----
  let analyser, buf, floor = 0.01, level = 0, usingMic = false;
  async function startMic() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      await ac.resume();
      analyser = ac.createAnalyser();
      analyser.fftSize = 1024;
      ac.createMediaStreamSource(stream).connect(analyser); // analysis only, no playback
      buf = new Uint8Array(analyser.fftSize);
      usingMic = true;
    } catch (e) { /* drag with the pointer instead */ }
  }
  function readLevel() {
    if (!analyser) { level *= 0.9; return level; }
    analyser.getByteTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    const rms = Math.sqrt(s / buf.length);
    floor += (Math.min(rms, floor * 1.5 + 0.002) - floor) * 0.002; // adapt to room noise
    const target = Math.min(1, Math.max(0, rms - floor * 1.6 - 0.004) * SENSITIVITY);
    level += (target - level) * (target > level ? 0.4 : 0.08);
    return level;
  }

  // ---- the brush ----
  const brush = { x: W * 0.5, y: H * 0.5, angle: Math.random() * Math.PI * 2, hue: Math.random() * 360, carry: 0 };
  let turnT = Math.random() * 100;
  const dots = [];

  function addDot(x, y, strength) {
    if (dots.length >= MAX_DOTS) dots.shift();
    dots.push({ x, y, hue: brush.hue, age: 0, max: Math.min(W, H) * (0.025 + strength * 0.10) });
  }

  // move the brush a distance, leaving dots along the way so the stroke is continuous
  function paintTo(nx, ny, strength) {
    const dx = nx - brush.x, dy = ny - brush.y;
    const dist = Math.hypot(dx, dy);
    const spacing = Math.max(6, Math.min(W, H) * (0.025 + strength * 0.10) * 0.45);
    let travelled = 0;
    while (brush.carry + (dist - travelled) >= spacing) {
      const step = spacing - brush.carry;
      travelled += step;
      brush.carry = 0;
      const t = dist ? travelled / dist : 0;
      brush.hue = (brush.hue + step * RAINBOW_SPEED) % 360;
      addDot(brush.x + dx * t, brush.y + dy * t, strength);
    }
    brush.carry += dist - travelled;
    brush.x = nx; brush.y = ny;
  }

  // ---- drawing ----
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  function drawDot(d) {
    let size, alpha;
    if (d.age < GROW) { size = easeOut(d.age / GROW); alpha = 1; }
    else {
      const k = (d.age - GROW) / (LIFE - GROW);
      size = 1 - (1 - END_SIZE) * k; alpha = 1 - k;
    }
    const r = d.max * size;
    if (r < 0.5) return;

    // soft glow
    const gr = r * 2;
    const g = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, gr);
    g.addColorStop(0, `hsla(${d.hue},90%,60%,${0.75 * alpha})`);
    g.addColorStop(0.45, `hsla(${d.hue},90%,60%,${0.35 * alpha})`);
    g.addColorStop(1, `hsla(${d.hue},90%,60%,0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(d.x, d.y, gr, 0, Math.PI * 2); ctx.fill();

    // spreading wave ring (first ~3 seconds of the dot's life)
    const rt = d.age / 3;
    if (rt < 1) {
      ctx.strokeStyle = `hsla(${d.hue},90%,55%,${0.5 * (1 - rt) * (1 - rt)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.max * (1 + 2.2 * easeOut(rt)), 0, Math.PI * 2); ctx.stroke();
    }
  }

  let last = performance.now(), dragging = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const lv = readLevel();

    // sound drives the brush: it wanders on a smooth path while there is sound
    if (usingMic && lv > 0.05) {
      turnT += dt * 0.6;
      brush.angle += Math.sin(turnT * 1.7) * dt * 2.2 + Math.cos(turnT * 0.9) * dt * 1.2;
      // steer gently back toward the centre near the edges
      const m = Math.min(W, H) * 0.08;
      if (brush.x < m || brush.x > W - m || brush.y < m || brush.y > H - m) {
        const want = Math.atan2(H / 2 - brush.y, W / 2 - brush.x);
        let diff = ((want - brush.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        brush.angle += diff * Math.min(1, dt * 4);
      }
      const speed = Math.min(W, H) * (0.25 + lv * 0.9);
      paintTo(brush.x + Math.cos(brush.angle) * speed * dt,
              brush.y + Math.sin(brush.angle) * speed * dt, lv);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'multiply'; // overlapping light mixes

    for (let i = dots.length - 1; i >= 0; i--) {
      const d = dots[i];
      d.age += dt;
      if (d.age >= LIFE) { dots.splice(i, 1); continue; }
      drawDot(d);
    }
    ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // pointer: drag to paint with the same rainbow brush (works if the mic is blocked)
  addEventListener('pointerdown', e => {
    if (!entry.classList.contains('gone')) return;
    dragging = true; brush.x = e.clientX; brush.y = e.clientY; brush.carry = 0;
  });
  addEventListener('pointermove', e => { if (dragging) paintTo(e.clientX, e.clientY, 0.5); });
  addEventListener('pointerup', () => { dragging = false; });

  document.getElementById('begin').addEventListener('click', async () => {
    entry.classList.add('gone');
    await startMic();
  });
})();
