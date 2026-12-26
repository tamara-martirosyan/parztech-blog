"use client";

import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";

import { getPixelRatio, SnowLayer } from "./snowPiles";
import { useSnowSeason } from "./useSnowSeason";

type Flake = {
  x: number;
  y: number;
  /** 0 (far, small, slow) … 1 (near, big, fast) */
  depth: number;
  radius: number;
  speed: number;
  swayPhase: number;
  swaySpeed: number;
  rotation: number;
  spin: number;
  /** Crystal flakes draw six arms; the rest are soft round dots */
  crystal: boolean;
  /** Extra sideways push from the cursor, eases back to 0 */
  push: number;
};

const CURSOR_RADIUS = 110;
/** Resolution of the pre-drawn soft dot that round flakes are stamped from */
const DOT_SPRITE_SIZE = 32;
/** Far-away flakes fall "behind" the page instead of landing on it */
const MIN_LANDING_DEPTH = 0.3;

function makeFlake(width: number, height: number, anywhere: boolean): Flake {
  const depth = Math.random();
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -10 - Math.random() * 40,
    depth,
    radius: 1 + depth * 2.6,
    speed: 0.35 + depth * 1.1,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 0.006 + Math.random() * 0.012,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.02,
    crystal: depth > 0.6 && Math.random() < 0.45,
    push: 0,
  };
}

/**
 * A soft glowing dot (bright core fading out), drawn once per colour and
 * stamped for every round flake instead of building a gradient per flake
 * per frame
 */
function makeDotSprite(color: string) {
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = DOT_SPRITE_SIZE;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const r = DOT_SPRITE_SIZE / 2;
  const glow = ctx.createRadialGradient(r, r, 0, r, r, r);
  glow.addColorStop(0, `rgba(${color}, 1)`);
  glow.addColorStop(0.45, `rgba(${color}, 0.7)`);
  glow.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, DOT_SPRITE_SIZE, DOT_SPRITE_SIZE);
  return sprite;
}

function drawCrystal(ctx: CanvasRenderingContext2D, flake: Flake) {
  const arm = flake.radius * 2.4;
  ctx.save();
  ctx.translate(flake.x, flake.y);
  ctx.rotate(flake.rotation);
  ctx.lineWidth = Math.max(0.8, flake.radius * 0.38);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, arm);
    // Little V-shaped branches near the tip of each arm
    ctx.moveTo(0, arm * 0.55);
    ctx.lineTo(arm * 0.28, arm * 0.78);
    ctx.moveTo(0, arm * 0.55);
    ctx.lineTo(-arm * 0.28, arm * 0.78);
  }
  ctx.stroke();
  ctx.restore();
}

/** Gentle, decorative snowfall over the whole page */
export default function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const pathname = usePathname();
  const inSeason = useSnowSeason();
  // Kept in refs so switching theme doesn't restart the snow or melt the piles
  const isDarkRef = useRef(false);
  const remeasureRef = useRef<(keepSnow: boolean) => void>(() => {});

  useEffect(() => {
    isDarkRef.current = resolvedTheme === "dark";
  }, [resolvedTheme]);

  // Snowflake mouse cursor (styles in globals.css)
  useEffect(() => {
    if (!inSeason) return;
    const root = document.documentElement;
    root.classList.add("snow-cursor");
    return () => root.classList.remove("snow-cursor");
  }, [inSeason]);

  // A new page has new things to land on, so the old snow caps go away.
  // Measured again a bit later, once entrance animations have finished.
  useEffect(() => {
    const id = requestAnimationFrame(() => remeasureRef.current(false));
    const later = window.setTimeout(() => remeasureRef.current(true), 1200);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(later);
    };
  }, [pathname]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let wind = 0;
    let tick = 0;
    const cursor = { x: -9999, y: -9999 };
    let hoverTarget: Element | null = null;
    const snow = new SnowLayer();
    let remeasureTimer = 0;
    let disposed = false;
    const dotSprites = new Map<string, HTMLCanvasElement | null>();

    remeasureRef.current = (keepSnow) => snow.measure(keepSnow);
    // Layout shifts (images loading, fonts, accordions…) move things around
    const scheduleRemeasure = () => {
      clearTimeout(remeasureTimer);
      remeasureTimer = window.setTimeout(() => snow.measure(true), 150);
    };
    const layoutObserver = new ResizeObserver(scheduleRemeasure);
    layoutObserver.observe(document.body);

    const resize = () => {
      const dpr = getPixelRatio();
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(160, Math.round((width * height) / 11000));
      while (flakes.length < target)
        flakes.push(makeFlake(width, height, true));
      flakes = flakes.slice(0, target);
      scheduleRemeasure();
    };

    const draw = () => {
      tick++;
      // Slowly drifting breeze so the snow doesn't fall in straight lines
      wind = Math.sin(tick * 0.0025) * 0.35;
      ctx.clearRect(0, 0, width, height);
      const isDark = isDarkRef.current;
      // White disappears on the light theme, so use a soft icy blue there
      const color = isDark ? "255, 255, 255" : "147, 186, 230";
      if (!dotSprites.has(color)) dotSprites.set(color, makeDotSprite(color));
      const dotSprite = dotSprites.get(color);

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.swayPhase += f.swaySpeed;
        f.rotation += f.spin;

        // Flakes near the cursor puff gently away from it
        const dx = f.x - cursor.x;
        const dy = f.y - cursor.y;
        const dist = Math.hypot(dx, dy);
        if (dist < CURSOR_RADIUS) {
          f.push += (dx / (dist || 1)) * (1 - dist / CURSOR_RADIUS) * 0.6;
        }
        f.push *= 0.94;

        const prevY = f.y;
        f.y += f.speed;
        f.x +=
          Math.sin(f.swayPhase) * 0.5 * (0.5 + f.depth) +
          wind * f.depth +
          f.push;

        const landed =
          f.depth > MIN_LANDING_DEPTH &&
          snow.tryLand(f.x, prevY, f.y, 0.5 + f.radius * 0.35);
        if (landed || f.y > height + 10 || f.x < -20 || f.x > width + 20) {
          flakes[i] = makeFlake(width, height, false);
          continue;
        }

        const alpha = 0.35 + f.depth * 0.55;
        if (f.crystal) {
          ctx.strokeStyle = `rgba(${color}, ${alpha})`;
          drawCrystal(ctx, f);
        } else if (dotSprite) {
          const size = f.radius * 4;
          ctx.globalAlpha = alpha;
          ctx.drawImage(dotSprite, f.x - size / 2, f.y - size / 2, size, size);
          ctx.globalAlpha = 1;
        }
      }
      snow.setDark(isDark);
      snow.follow(hoverTarget, performance.now());
      snow.render();
      frame = requestAnimationFrame(draw);
    };

    const onPointerMove = (e: PointerEvent) => {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
      hoverTarget = e.target instanceof Element ? e.target : null;
    };
    const onPointerLeave = () => {
      cursor.x = -9999;
      cursor.y = -9999;
      hoverTarget = null;
    };
    // Stop animating in background tabs to save battery
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };

    resize();
    // Letter shapes are only right once the web fonts have loaded
    void document.fonts.ready.then(() => {
      if (disposed) return;
      snow.forgetGlyphs();
      scheduleRemeasure();
    });
    frame = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(remeasureTimer);
      layoutObserver.disconnect();
      snow.destroy();
      remeasureRef.current = () => {};
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener(
        "pointerleave",
        onPointerLeave,
      );
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [inSeason]);

  if (!inSeason) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-snow="off"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
