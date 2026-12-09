/**
 * The field: a canvas of a couple of thousand nodes behind the page, ported from Thousandfold.
 *
 * - Idle: the mesh breathes with a slow, low wave.
 * - Pointer (mouse or finger): nearby nodes part like a liquid surface, light up and link to
 *   their neighbours, then spring back once you move on.
 * - Taps and clicks: a ripple rolls out through the field.
 *
 * Node colour comes from the `--field-rgb` CSS variable, so it follows the light/dark theme.
 *
 * Performance: typed arrays, one spring per node, alpha drawn in a few batched buckets, links
 * only between lit neighbours. ≤ 50 fps, DPR ≤ 1.5, paused in background tabs, one still
 * frame with reduced motion.
 */

const FRAME_MS = 1000 / 50;
const ALPHA_BUCKETS = 10;

/** Pointer influence radius (px) and the spring that brings nodes home. */
const POINTER_RADIUS = 150;
const SPRING = 0.075;
const DAMPING = 0.82;

/** Idle mood: wave amplitude (px), wave speed, resting brightness. */
const MOOD = { wave: 1.6, speed: 1, base: 0.1 };

interface Ripple {
  x: number;
  y: number;
  age: number;
  strength: number;
}

function readFieldColour(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue("--field-rgb").trim();
  return value || "143, 244, 253";
}

export function startBackdrop(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let colour = readFieldColour();
  let width = 0;
  let height = 0;
  let columns = 0;
  let rows = 0;
  let spacing = 24;

  // Struct-of-arrays: home position, offset, velocity, energy (brightness).
  let homeX = new Float32Array(0);
  let homeY = new Float32Array(0);
  let offsetX = new Float32Array(0);
  let offsetY = new Float32Array(0);
  let velocityX = new Float32Array(0);
  let velocityY = new Float32Array(0);
  let energy = new Float32Array(0);

  const ripples: Ripple[] = [];
  const pointer = { x: -9999, y: -9999, active: false };

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    // Aim for ~2,000 nodes on large screens, never denser than 18 px or sparser than 34 px.
    spacing = Math.min(34, Math.max(18, Math.sqrt((width * height) / 2000)));
    columns = Math.ceil(width / spacing) + 1;
    rows = Math.ceil(height / spacing) + 1;
    const count = columns * rows;
    homeX = new Float32Array(count);
    homeY = new Float32Array(count);
    offsetX = new Float32Array(count);
    offsetY = new Float32Array(count);
    velocityX = new Float32Array(count);
    velocityY = new Float32Array(count);
    energy = new Float32Array(count);
    const marginX = (width - (columns - 1) * spacing) / 2;
    const marginY = (height - (rows - 1) * spacing) / 2;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * columns + column;
        homeX[index] = marginX + column * spacing;
        homeY[index] = marginY + row * spacing;
      }
    }
  };

  const step = (seconds: number, time: number) => {
    for (const ripple of ripples) ripple.age += seconds;
    while (ripples.length > 0 && ripples[0]!.age > 2.6) ripples.shift();

    const phase = time * 0.00045 * MOOD.speed;
    const count = homeX.length;
    const radiusSquared = POINTER_RADIUS * POINTER_RADIUS;
    const decay = Math.exp(-seconds * 2.4);

    for (let index = 0; index < count; index++) {
      const nodeX = homeX[index]!;
      const nodeY = homeY[index]!;

      // Idle breathing: a slow, low interference wave.
      const waveX = Math.sin(nodeY * 0.011 + phase * 1.3) * MOOD.wave;
      const waveY = Math.cos(nodeX * 0.009 + phase) * MOOD.wave;

      let forceX = (waveX - offsetX[index]!) * SPRING;
      let forceY = (waveY - offsetY[index]!) * SPRING;
      let glow = energy[index]! * decay;

      // The pointer parts the field like a surface and lights it up.
      if (pointer.active) {
        const deltaX = nodeX - pointer.x;
        const deltaY = nodeY - pointer.y;
        const distanceSquared = deltaX * deltaX + deltaY * deltaY;
        if (distanceSquared < radiusSquared) {
          const distance = Math.sqrt(distanceSquared) || 1;
          const falloff = 1 - distance / POINTER_RADIUS;
          const push = falloff * falloff * 1.8;
          forceX += (deltaX / distance) * push;
          forceY += (deltaY / distance) * push;
          glow = Math.max(glow, falloff * 0.9);
        }
      }

      // Ripples: a ring travelling outwards kicks the nodes it passes.
      for (const ripple of ripples) {
        const radius = ripple.age * 420;
        const deltaX = nodeX - ripple.x;
        const deltaY = nodeY - ripple.y;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY) || 1;
        const band = Math.abs(distance - radius);
        if (band < 36) {
          const strength = (1 - band / 36) * (1 - ripple.age / 2.6) * ripple.strength;
          forceX += (deltaX / distance) * strength * 2.2;
          forceY += (deltaY / distance) * strength * 2.2;
          glow = Math.max(glow, strength * 0.75);
        }
      }

      velocityX[index] = (velocityX[index]! + forceX) * DAMPING;
      velocityY[index] = (velocityY[index]! + forceY) * DAMPING;
      offsetX[index] = offsetX[index]! + velocityX[index]!;
      offsetY[index] = offsetY[index]! + velocityY[index]!;
      energy[index] = glow;
    }
  };

  // Reused buckets: node indices grouped by brightness, so fillStyle changes ~10 times a frame.
  const buckets: number[][] = Array.from({ length: ALPHA_BUCKETS }, () => []);

  const draw = () => {
    context.clearRect(0, 0, width, height);
    const count = homeX.length;
    for (const bucket of buckets) bucket.length = 0;

    for (let index = 0; index < count; index++) {
      const alpha = Math.max(0.03, MOOD.base + energy[index]! * 0.8);
      buckets[Math.min(ALPHA_BUCKETS - 1, Math.floor(alpha * ALPHA_BUCKETS))]!.push(index);
    }

    // Links between lit neighbours (right and below): a mesh that forms around activity.
    context.lineWidth = 0.8;
    for (let index = 0; index < count; index++) {
      const glow = energy[index]!;
      if (glow < 0.22) continue;
      const column = index % columns;
      const x = homeX[index]! + offsetX[index]!;
      const y = homeY[index]! + offsetY[index]!;
      for (const neighbour of [column < columns - 1 ? index + 1 : -1, index + columns < count ? index + columns : -1]) {
        if (neighbour < 0) continue;
        const neighbourGlow = energy[neighbour]!;
        if (neighbourGlow < 0.22) continue;
        context.strokeStyle = `rgba(${colour}, ${Math.min(glow, neighbourGlow) * 0.32})`;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(homeX[neighbour]! + offsetX[neighbour]!, homeY[neighbour]! + offsetY[neighbour]!);
        context.stroke();
      }
    }

    for (let bucketIndex = 0; bucketIndex < ALPHA_BUCKETS; bucketIndex++) {
      const bucket = buckets[bucketIndex]!;
      if (bucket.length === 0) continue;
      const alpha = (bucketIndex + 0.5) / ALPHA_BUCKETS;
      context.fillStyle = `rgba(${colour}, ${alpha})`;
      const size = bucketIndex >= 4 ? 2 : 1.4;
      const half = size / 2;
      for (const index of bucket) {
        context.fillRect(homeX[index]! + offsetX[index]! - half, homeY[index]! + offsetY[index]! - half, size, size);
      }
    }
  };

  // Re-read the node colour when the theme toggle flips data-theme on <html>.
  new MutationObserver(() => {
    colour = readFieldColour();
    if (reducedMotion) draw();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  resize();
  if (reducedMotion) {
    draw();
    window.addEventListener("resize", () => {
      resize();
      draw();
    });
    return;
  }

  window.addEventListener("resize", resize);
  window.addEventListener(
    "pointermove",
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
    },
    { passive: true },
  );
  document.addEventListener("pointerleave", () => (pointer.active = false));
  window.addEventListener("blur", () => (pointer.active = false));
  // Touch: the finger lifts, the field settles.
  window.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "mouse") pointer.active = false;
  });
  window.addEventListener(
    "pointerdown",
    (event) => {
      ripples.push({ x: event.clientX, y: event.clientY, age: 0, strength: 0.55 });
      if (ripples.length > 8) ripples.shift();
    },
    { passive: true },
  );

  let last = performance.now();
  let accumulated = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (document.hidden) {
      last = now;
      return;
    }
    accumulated += now - last;
    last = now;
    if (accumulated < FRAME_MS) return;
    // Wall-clock time keeps the breathing wave continuous across page navigations.
    step(Math.min(accumulated, 80) / 1000, performance.timeOrigin + now);
    accumulated = 0;
    draw();
  };
  requestAnimationFrame(loop);
}
