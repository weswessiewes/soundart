/* Untitled (Droplets)
   Sound from the microphone makes flat circles of green, pink, blue and yellow.
   Each circle swells quickly, then slowly shrinks and fades away.
   Louder sound = larger circle. Audio is analyzed live, never recorded. */

(() => {
  // ---- settings you can tweak ----
  const SHOW_LINES  = true;     // two thin black lines, after Mondrian
  const SENSITIVITY = 9;        // higher = reacts to quieter sound
  const COLORS = ['#19a05a', '#ff4f9a', '#1d3fd8', '#ffc20e']; // green, pink, blue, yellow
  const PAPER = '#efeeec', INK = '#1a1a1a';
  const GROW = 0.35;            // seconds to swell to full size
  const LIFE = 8;               // seconds from appearing to gone
  const END_SIZE = 0.5;         // final size as a fraction of full size
  const MAX_CIRCLES = 60;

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
  let analyser, buf, floor = 0.01, level = 0, cooldown = 0, usingMic = false;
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
    } catch (e) { /* pointer fallback stays active */ }
  }
  function readLevel() {
    if (!analyser) return 0;
    analyser.getByteTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    const rms = Math.sqrt(s / buf.length);
    floor += (Math.min(rms, floor * 1.5 + 0.002) - floor) * 0.002; // adapt to room noise
    const target = Math.min(1, Math.max(0, rms - floor * 1.6 - 0.004) * SENSITIVITY);
    level += (target - level) * (target > level ? 0.4 : 0.08);
    return level;
  }

  // ---- circles ----
  const circles = [];
  let lastColor = -1;
  function spawn(x, y, strength) {
    let c; do { c = Math.floor(Math.random() * COLORS.length); } while (c === lastColor);
    lastColor = c;
    if (circles.length >= MAX_CIRCLES) circles.shift();
    circles.push({
      x, y, color: COLORS[c], age: 0,
      max: Math.min(W, H) * (0.03 + strength * 0.13)
    });
  }
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;

    const lv = readLevel();
    cooldown -= dt;
    if (usingMic && lv > 0.05 && cooldown <= 0) {
      spawn(Math.random() * W, Math.random() * H, lv);
      cooldown = 0.4 - lv * 0.3;
    }

    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

    if (SHOW_LINES) {
      ctx.fillStyle = INK;
      ctx.fillRect(W * 0.68, 0, 3, H);   // vertical
      ctx.fillRect(0, H * 0.34, W, 3);   // horizontal
    }

    for (let i = circles.length - 1; i >= 0; i--) {
      const c = circles[i];
      c.age += dt;
      if (c.age >= LIFE) { circles.splice(i, 1); continue; }
      let size, alpha;
      if (c.age < GROW) {                       // quick swell
        size = easeOut(c.age / GROW); alpha = 0.95;
      } else {                                  // slow shrink and fade
        const k = (c.age - GROW) / (LIFE - GROW);
        size = 1 - (1 - END_SIZE) * k; alpha = 0.95 * (1 - k);
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.arc(c.x, c.y, c.max * size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // pointer works as a fallback if the mic is blocked
  addEventListener('pointerdown', e => {
    if (entry.classList.contains('gone') && !usingMic) spawn(e.clientX, e.clientY, 0.5);
  });

  document.getElementById('begin').addEventListener('click', async () => {
    entry.classList.add('gone');
    await startMic();
  });
})();
