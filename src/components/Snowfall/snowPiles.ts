/**
 * Snow that settles on things: letters, cards, buttons, images, the footer…
 *
 * Every element that collects snow gets its own small canvas, placed in a
 * layer inside the page right over that element. Because the canvases live
 * in the page (not in a fixed overlay), the browser scrolls them together
 * with the content, so the snow never lags or drifts off while scrolling.
 *
 * Each element's top edge is split into narrow columns that each hold some
 * depth of snow. For text, each letter is drawn on a hidden canvas to find
 * the real top of its ink, so caps hug curves and never bridge the gaps
 * inside letters. Snow on steep steps slides down or off the edges.
 *
 * Boxes only get a drift or two, not snow along their whole edge, and caps
 * follow their element when it lifts, grows or tilts on hover.
 */

/** Width of one snow column, in CSS pixels */
const COLUMN = 2;
/** Spare room on each side of a cap canvas, so curves aren't clipped */
const MARGIN = 2;
/** Steepest step allowed between neighbouring columns before snow slides */
const MAX_STEP = 1.2;
/** Alpha above which a pixel of the hidden glyph counts as ink */
const INK_ALPHA = 110;
/** Most snow a box (card, button, footer…) can hold */
const BOX_MAX_DEPTH = 9;
/** Width of the buckets used to find surfaces under a flake quickly */
const BUCKET = 48;
/** Keeps measuring cheap on very long pages */
const MAX_BOXES = 250;
/**
 * How long caps keep following an element after the pointer leaves it,
 * so they ride along with its hover transition back to rest
 */
const FOLLOW_AFTER_LEAVE_MS = 800;
/** How one landing flake spreads over neighbouring columns */
const SPREAD = [0.3, 0.6, 1, 0.6, 0.3];

/** Text that collects snow letter by letter */
const TEXT_TARGETS = "h1, h2, h3, [data-snow='text']";
/** Elements that always collect snow on their top edge */
const FORCED_BOXES = "[data-snow='box']";
/** Elements that never collect snow (nor anything inside them) */
const IGNORED = "[data-snow='off'], script, style, noscript, template";

/** Sharp on high-density screens, capped at 2 to keep canvases cheap */
export function getPixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

type Group = {
  /** The element the snow sits on */
  el: Element;
  /** Where the element was when measured, in the same coordinates as `x` */
  restLeft: number;
  restTop: number;
  restWidth: number;
  restHeight: number;
  /** The element's top-left corner inside the canvas box */
  originX: number;
  originY: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Canvas position: page coordinates, or viewport ones when `fixed` */
  x: number;
  y: number;
  width: number;
  height: number;
  fixed: boolean;
  surfaces: Surface[];
  dirty: boolean;
};

type Surface = {
  group: Group;
  /** Left edge, relative to the group canvas */
  x: number;
  /** Reference top, relative to the group canvas */
  y: number;
  /** Where the ground starts in each column, measured down from `y` */
  floor: Float32Array;
  depth: Float32Array;
  /** How much snow each column can hold; uneven, so piles look lumpy */
  capacity: Float32Array;
};

/** Whether an element sits in a fixed or sticky container; memoised per measure */
function isPinned(el: Element, cache: Map<Element, boolean>): boolean {
  const known = cache.get(el);
  if (known !== undefined) return known;
  const { position } = getComputedStyle(el);
  const pinned =
    position === "fixed" ||
    position === "sticky" ||
    (el.parentElement ? isPinned(el.parentElement, cache) : false);
  cache.set(el, pinned);
  return pinned;
}

function isShown(rect: DOMRect, style: CSSStyleDeclaration) {
  return (
    rect.width >= 1 &&
    rect.height >= 1 &&
    style.visibility !== "hidden" &&
    parseFloat(style.opacity) > 0.05
  );
}

/**
 * Whether a computed colour is not (nearly) transparent. Handles both
 * `rgba(r, g, b, a)` and the `/ alpha` syntax of modern colour functions
 * (`oklch(… / 0.3)`, `color(srgb … / 0)`), which Tailwind v4 colours use.
 */
function hasVisibleColor(color: string) {
  if (color === "transparent") return false;
  const alpha =
    color.match(/\/\s*([\d.]+)(%?)\s*\)$/) ??
    color.match(/^rgba\((?:[^,]+,){3}\s*([\d.]+)()\)$/);
  if (!alpha) return true;
  return parseFloat(alpha[1]) / (alpha[2] ? 100 : 1) > 0.04;
}

/** Whether an element looks like a "thing" snow could sit on */
function isSolidBox(el: Element, rect: DOMRect, style: CSSStyleDeclaration) {
  if (rect.width < 32 || rect.height < 14) return false;
  // Full-width bands, wrappers and dividers would draw a line of snow
  // right across the page; only the footer, at the very bottom, gets one
  const tag = el.tagName;
  if (rect.width > window.innerWidth * 0.9 && tag !== "FOOTER") return false;
  if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS") return true;
  // Gradient text paints its background only inside the letters
  if (style.backgroundClip === "text") return false;
  return (
    hasVisibleColor(style.backgroundColor) ||
    style.backgroundImage !== "none" ||
    (parseFloat(style.borderTopWidth) > 0 &&
      hasVisibleColor(style.borderTopColor)) ||
    style.boxShadow !== "none"
  );
}

/** Columns of ink tops for one glyph; NaN where a column has no ink */
function measureGlyph(
  glyphCache: Map<string, number[]>,
  ctx: CanvasRenderingContext2D,
  font: string,
  char: string,
  width: number,
  baseline: number,
) {
  const w = Math.ceil(width);
  const h = Math.ceil(baseline) + 1;
  const key = `${font}|${char}|${w}|${h}`;
  const cached = glyphCache.get(key);
  if (cached) return cached;

  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.font = font; // resizing the canvas resets its state
  ctx.fillText(char, 0, baseline);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const floors: number[] = [];
  for (let c = 0; c + COLUMN <= w; c += COLUMN) {
    let top = NaN;
    for (let y = 0; y < h && Number.isNaN(top); y++) {
      for (let dx = 0; dx < COLUMN; dx++) {
        if (pixels[(y * w + c + dx) * 4 + 3] > INK_ALPHA) {
          top = y;
          break;
        }
      }
    }
    floors.push(top);
  }
  glyphCache.set(key, floors);
  return floors;
}

/**
 * Small seeded random generator, so an element keeps the same drift shape
 * every time the page is re-measured (and the snow already there still fits)
 */
function seededRandom(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** "full": snow along the whole edge; "drifts": only a pillow or two */
type Shape = "full" | "drifts";

/**
 * How much snow each column can hold. Smooth random bumps make piles lumpy
 * instead of perfectly even; for "drifts", columns outside the chosen
 * pillows hold nothing, so flakes landing there simply slip off.
 */
function makeCapacity(
  columns: number,
  maxDepth: number,
  shape: Shape,
  seed: number,
) {
  const random = seededRandom(seed);
  const slowWave = 0.12 + random() * 0.2;
  const fastWave = 0.35 + random() * 0.4;
  const slowPhase = random() * Math.PI * 2;
  const fastPhase = random() * Math.PI * 2;

  const pillows: { center: number; half: number }[] = [];
  if (shape === "drifts") {
    const width = columns * COLUMN;
    if (width < 90) {
      // Small things (buttons, pills) get one cap that nearly covers them
      pillows.push({
        center: columns * (0.4 + random() * 0.2),
        half: columns * 0.45,
      });
    } else {
      // One or two small pillows (30–70px wide each), never the full edge
      const count = width > 520 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const half = (15 + random() * 20) / COLUMN;
        // Two drifts go to opposite halves so they don't merge into one
        const lo = count === 2 ? (i * columns) / 2 : 0;
        const span = count === 2 ? columns / 2 : columns;
        const center = lo + half + random() * Math.max(0, span - half * 2);
        pillows.push({ center, half });
      }
    }
  }

  const capacity = new Float32Array(columns);
  for (let c = 0; c < columns; c++) {
    const noise =
      0.5 +
      0.3 * Math.sin(c * slowWave + slowPhase) +
      0.2 * Math.sin(c * fastWave + fastPhase);
    let mask = 1;
    if (shape === "drifts") {
      mask = 0;
      for (const p of pillows) {
        const t = Math.abs(c - p.center) / p.half;
        // Rounded pillow: full in the middle, easing to nothing at its ends
        if (t < 1) mask = Math.max(mask, Math.cos((t * Math.PI) / 2) ** 0.7);
      }
    }
    capacity[c] = maxDepth * (0.6 + 0.4 * noise) * mask;
  }
  return capacity;
}

/** Splits a row of floors into surfaces wherever there is no ground (NaN) */
function addRuns(
  group: Group,
  floors: number[],
  x: number,
  y: number,
  maxDepth: number,
  shape: Shape = "full",
  seed = 1,
) {
  let start = -1;
  for (let c = 0; c <= floors.length; c++) {
    const solid = c < floors.length && !Number.isNaN(floors[c]);
    if (solid && start < 0) start = c;
    if (!solid && start >= 0) {
      if (c - start >= 2) {
        group.surfaces.push({
          group,
          x: x + start * COLUMN,
          y,
          floor: Float32Array.from(floors.slice(start, c)),
          depth: new Float32Array(c - start),
          capacity: makeCapacity(c - start, maxDepth, shape, seed + start),
        });
      }
      start = -1;
    }
  }
}

/** Lets snow slide down steep steps and off the ends, like a settling pile */
function settle(s: Surface) {
  const { depth, floor, capacity } = s;
  const last = depth.length - 1;
  // Height of the snow surface, larger = higher on screen
  const level = (c: number) => depth[c] - floor[c];

  for (let pass = 0; pass < 4; pass++) {
    for (let c = 0; c <= last; c++) {
      for (let n = c - 1; n <= c + 1; n += 2) {
        // Past either end the snow just falls off, so edges stay tapered
        const neighbour = n < 0 || n > last ? -floor[c] - MAX_STEP : level(n);
        // Overfull columns shed snow too, whatever their neighbours
        const excess = Math.max(
          level(c) - neighbour - MAX_STEP,
          (depth[c] - capacity[c]) * 2,
        );
        if (excess <= 0) continue;
        const move = Math.min(depth[c], excess / 2);
        depth[c] -= move;
        if (n >= 0 && n <= last) depth[n] += move;
      }
    }
  }
}

/** Outlines one snow cap: a smooth top over the snow, back along the ground */
function traceCap(ctx: CanvasRenderingContext2D, s: Surface, offsetY: number) {
  const { depth, floor } = s;
  const last = depth.length - 1;
  const ground = (c: number) => s.y + offsetY + floor[c];
  const top = (c: number) => ground(c) - depth[c];

  ctx.beginPath();
  ctx.moveTo(s.x, ground(0));
  for (let c = 0; c <= last; c++) {
    const x = s.x + c * COLUMN + COLUMN / 2;
    const next = c < last ? top(c + 1) : ground(last);
    ctx.quadraticCurveTo(x, top(c), x + COLUMN / 2, (top(c) + next) / 2);
  }
  // Back along the ground, tucked up to 1px in so no gap shows; bare
  // ground stays bare instead of showing a thin white line
  for (let c = last; c >= 0; c--) {
    ctx.lineTo(
      s.x + c * COLUMN + COLUMN / 2,
      ground(c) + Math.min(1, depth[c]),
    );
  }
  ctx.closePath();
}

export class SnowLayer {
  /** Scrolls with the page: holds caps for normal content */
  private pageLayer: HTMLDivElement;
  /** Stays put: holds caps for things in fixed or sticky headers */
  private fixedLayer: HTMLDivElement;
  private groups: Group[] = [];
  private pageBuckets = new Map<number, Surface[]>();
  private fixedBuckets = new Map<number, Surface[]>();
  private glyphCtx: CanvasRenderingContext2D | null;
  private glyphCache = new Map<string, number[]>();
  private isDark = false;
  /** Groups following a hovered element, with when to stop following */
  private following = new Map<Group, number>();
  private hoverTarget: Element | null = null;

  constructor() {
    const makeLayer = (position: string, zIndex: string) => {
      const layer = document.createElement("div");
      layer.setAttribute("aria-hidden", "true");
      layer.dataset.snow = "off";
      Object.assign(layer.style, {
        position,
        top: "0",
        left: "0",
        width: "0",
        height: "0",
        overflow: "visible",
        pointerEvents: "none",
        zIndex,
      });
      document.body.appendChild(layer);
      return layer;
    };
    // Below the sticky header (z-40), so caps slide under it when scrolling
    this.pageLayer = makeLayer("absolute", "30");
    this.fixedLayer = makeLayer("fixed", "45");
    this.glyphCtx = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
  }

  destroy() {
    this.pageLayer.remove();
    this.fixedLayer.remove();
  }

  /** Drops letter shapes drawn before the web fonts were ready */
  forgetGlyphs() {
    this.glyphCache.clear();
  }

  setDark(isDark: boolean) {
    if (isDark === this.isDark) return;
    this.isDark = isDark;
    for (const g of this.groups) g.dirty = true;
  }

  /** Finds everything snow can sit on; `keepSnow` keeps caps already built */
  measure(keepSnow: boolean) {
    const previous = this.groups;
    const { scrollX, scrollY } = window;
    const dpr = getPixelRatio();
    const next: Group[] = [];
    const pinnedCache = new Map<Element, boolean>();

    const makeGroup = (el: Element, rect: DOMRect, pad: number) => {
      const fixed = isPinned(el, pinnedCache);
      // Things pinned to the very top would only collect off-screen snow
      if (fixed && rect.top < 4) return null;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      const width = Math.ceil(rect.width) + MARGIN * 2;
      const height = Math.ceil(rect.height + pad);
      // Keep the canvas inside the page so it never adds a sideways scroll
      const pageLeft = fixed ? 0 : scrollX;
      const pageTop = fixed ? 0 : scrollY;
      const pageRight = pageLeft + document.documentElement.clientWidth;
      const left = rect.left - MARGIN + pageLeft;
      const drawLeft = Math.max(left, pageLeft);
      const drawWidth = Math.min(left + width, pageRight) - drawLeft;
      if (drawWidth < 4) return null;
      const restLeft = rect.left + pageLeft;
      const group: Group = {
        el,
        restLeft,
        restTop: rect.top + pageTop,
        restWidth: rect.width,
        restHeight: rect.height,
        originX: restLeft - drawLeft,
        originY: pad,
        canvas,
        ctx,
        x: left,
        y: rect.top - pad + pageTop,
        width,
        height,
        fixed,
        surfaces: [],
        dirty: true,
      };
      canvas.width = drawWidth * dpr;
      canvas.height = height * dpr;
      // Draw in group coordinates even when the canvas edge was trimmed
      ctx.setTransform(dpr, 0, 0, dpr, (left - drawLeft) * dpr, 0);
      Object.assign(canvas.style, {
        position: "absolute",
        left: `${drawLeft}px`,
        top: `${group.y}px`,
        width: `${drawWidth}px`,
        height: `${height}px`,
      });
      return group;
    };

    // Boxes: anything solid-looking, plus anything marked data-snow="box"
    let boxes = 0;
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT,
      {
        // Icons are skipped whole: their box is mostly empty, so snow
        // would float above the ink
        acceptNode: (node) =>
          (node as Element).matches(`${IGNORED}, svg`)
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      },
    );
    for (
      let node = walker.nextNode();
      node && boxes < MAX_BOXES;
      node = walker.nextNode()
    ) {
      const el = node as Element;
      // Headings collect snow per letter instead (see below)
      if (el.closest(TEXT_TARGETS)) continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const forced = el.matches(FORCED_BOXES);
      if (!forced && !isSolidBox(el, rect, style)) continue;
      if (!isShown(rect, style)) continue;

      const maxDepth = forced
        ? rect.height * 0.22
        : Math.min(BOX_MAX_DEPTH, rect.height * 0.3);
      const pad = Math.ceil(maxDepth) + 4;
      const group = makeGroup(el, rect, pad);
      if (!group) continue;
      // Skip rounded corners so snow only sits on the flat part
      const radius = parseFloat(style.borderTopLeftRadius) || 0;
      const inset = Math.min(radius * 0.6, rect.width / 3);
      const columns = Math.floor((rect.width - inset * 2) / COLUMN);
      const seed =
        Math.round(rect.width) * 73856093 + Math.round(rect.height) * 19349663;
      addRuns(
        group,
        new Array(columns).fill(1),
        MARGIN + inset,
        pad,
        maxDepth,
        el.tagName === "FOOTER" ? "full" : "drifts",
        seed,
      );
      next.push(group);
      boxes++;
    }

    // Text: letter by letter, following the real shape of each glyph
    const range = document.createRange();
    const glyphCtx = this.glyphCtx;
    const textTargets = glyphCtx
      ? document.querySelectorAll<HTMLElement>(TEXT_TARGETS)
      : [];
    for (const el of textTargets) {
      if (!glyphCtx || el.closest(IGNORED)) continue;
      const elRect = el.getBoundingClientRect();
      const elStyle = getComputedStyle(el);
      if (!isShown(elRect, elStyle)) continue;
      const pad = Math.ceil(parseFloat(elStyle.fontSize) * 0.15) + 4;
      const group = makeGroup(el, elRect, pad);
      if (!group) continue;
      const originX = elRect.left - MARGIN;
      const originY = elRect.top - pad;

      const textWalker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (
        let text = textWalker.nextNode();
        text;
        text = textWalker.nextNode()
      ) {
        const content = text.textContent ?? "";
        const parent = text.parentElement;
        if (!parent || !content.trim()) continue;
        const style = getComputedStyle(parent);
        const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        glyphCtx.font = font;
        const metrics = glyphCtx.measureText("H");
        const fontHeight =
          metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent || 1;
        const maxDepth = parseFloat(style.fontSize) * 0.13;

        for (let i = 0; i < content.length; i++) {
          const char = content[i];
          if (!char.trim()) continue;
          range.setStart(text, i);
          range.setEnd(text, i + 1);
          const rect = range.getBoundingClientRect();
          if (rect.width < 1 || rect.height < 1) continue;
          // The range box spans the font's full ascent + descent, so the
          // baseline sits at the same proportion inside it
          const baseline =
            (rect.height * metrics.fontBoundingBoxAscent) / fontHeight;
          const floors = measureGlyph(
            this.glyphCache,
            glyphCtx,
            font,
            char,
            rect.width,
            baseline,
          );
          addRuns(
            group,
            floors,
            rect.left - originX,
            rect.top - originY,
            maxDepth,
          );
        }
      }
      if (group.surfaces.length) next.push(group);
    }

    // Matched by element, so things appearing or leaving elsewhere on the
    // page don't melt the snow on everything else
    if (keepSnow) {
      const previousByElement = new Map(previous.map((g) => [g.el, g]));
      for (const { el, surfaces } of next) {
        const old = previousByElement.get(el)?.surfaces;
        if (old?.length !== surfaces.length) continue;
        surfaces.forEach(({ depth }, i) => {
          if (old[i].depth.length === depth.length) depth.set(old[i].depth);
        });
      }
    }

    for (const g of previous) g.canvas.remove();
    this.groups = next;
    this.following.clear();
    this.hoverTarget = null;
    this.pageBuckets.clear();
    this.fixedBuckets.clear();
    for (const g of next) {
      (g.fixed ? this.fixedLayer : this.pageLayer).appendChild(g.canvas);
      const buckets = g.fixed ? this.fixedBuckets : this.pageBuckets;
      for (const s of g.surfaces) {
        const from = Math.floor((g.x + s.x) / BUCKET);
        const to = Math.floor((g.x + s.x + s.depth.length * COLUMN) / BUCKET);
        for (let b = from; b <= to; b++) {
          const list = buckets.get(b);
          if (list) list.push(s);
          else buckets.set(b, [s]);
        }
      }
    }
  }

  /**
   * Checks whether a flake moving from `prevY` to `y` (viewport
   * coordinates) lands on something, and if so adds its snow there.
   */
  tryLand(x: number, prevY: number, y: number, amount: number) {
    const { scrollX, scrollY } = window;
    return (
      this.landIn(this.fixedBuckets, x, prevY, y, amount) ||
      this.landIn(
        this.pageBuckets,
        x + scrollX,
        prevY + scrollY,
        y + scrollY,
        amount,
      )
    );
  }

  private landIn(
    buckets: Map<number, Surface[]>,
    x: number,
    prevY: number,
    y: number,
    amount: number,
  ) {
    const list = buckets.get(Math.floor(x / BUCKET));
    if (!list) return false;
    // When several things overlap, the snow lands on the highest one
    let best: Surface | null = null;
    let bestColumn = 0;
    let bestTop = Infinity;
    for (const s of list) {
      const column = Math.floor((x - s.group.x - s.x) / COLUMN);
      if (column < 0 || column >= s.depth.length) continue;
      const top = s.group.y + s.y + s.floor[column] - s.depth[column];
      if (prevY <= top && y >= top && top < bestTop) {
        best = s;
        bestColumn = column;
        bestTop = top;
      }
    }
    if (!best) return false;
    // A full pile lets flakes slip off and keep falling
    if (best.depth[bestColumn] >= best.capacity[bestColumn]) return false;

    const half = (SPREAD.length - 1) / 2;
    for (let i = 0; i < SPREAD.length; i++) {
      const c = bestColumn + i - half;
      if (c >= 0 && c < best.depth.length) best.depth[c] += amount * SPREAD[i];
    }
    settle(best);
    best.group.dirty = true;
    return true;
  }

  /**
   * Keeps caps on hovered things attached while those things lift, grow or
   * tilt. `target` is the element under the pointer (null when none).
   */
  follow(target: Element | null, now: number) {
    if (target !== this.hoverTarget) {
      this.hoverTarget = target;
      // Let the previous ones ride along with their transition back to rest
      for (const [g, until] of this.following) {
        if (until === Infinity)
          this.following.set(g, now + FOLLOW_AFTER_LEAVE_MS);
      }
      if (target) {
        // Hovering a card can move it and everything inside it
        const hosts = this.groups.filter((g) => g.el.contains(target));
        for (const g of this.groups) {
          if (hosts.some((h) => h.el.contains(g.el))) {
            this.following.set(g, Infinity);
          }
        }
      }
    }

    for (const [g, until] of this.following) {
      this.place(g);
      if (now > until) this.following.delete(g);
    }
  }

  /** Moves a group's canvas to match where its element is drawn right now */
  private place(g: Group) {
    const { style } = g.canvas;
    const own = getComputedStyle(g.el);

    if (own.rotate !== "none") {
      // The element itself is tilted (like the logo badge): apply the same
      // transforms around the same point, its centre. Tailwind sets these as
      // separate properties rather than through `transform`.
      style.transformOrigin = `${g.originX + g.restWidth / 2}px ${g.originY + g.restHeight / 2}px`;
      style.translate = own.translate;
      style.rotate = own.rotate;
      style.scale = own.scale;
      style.transform = own.transform;
      return;
    }
    style.translate = style.rotate = style.scale = "";

    // Otherwise follow its box: lifted, shifted or scaled (also when the
    // movement comes from a parent, like a card lifting with its heading)
    const rect = g.el.getBoundingClientRect();
    const dx = rect.left - (g.fixed ? g.restLeft : g.restLeft - window.scrollX);
    const dy = rect.top - (g.fixed ? g.restTop : g.restTop - window.scrollY);
    const sx = rect.width / g.restWidth;
    const sy = rect.height / g.restHeight;
    const still =
      Math.abs(dx) < 0.05 &&
      Math.abs(dy) < 0.05 &&
      Math.abs(sx - 1) < 1e-3 &&
      Math.abs(sy - 1) < 1e-3;
    style.transformOrigin = `${g.originX}px ${g.originY}px`;
    style.transform = still
      ? ""
      : `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
  }

  /** Redraws only the caps that changed since the last frame */
  render() {
    // Snow is white in both themes; a soft blue shade underneath keeps it
    // visible on white letters (dark theme) and white pages (light theme)
    const shade = this.isDark
      ? "rgba(147, 197, 253, 0.6)"
      : "rgba(100, 140, 200, 0.45)";
    for (const g of this.groups) {
      if (!g.dirty) continue;
      g.dirty = false;
      const { ctx } = g;
      ctx.clearRect(0, 0, g.width, g.height);
      for (const s of g.surfaces) {
        if (!s.depth.some((d) => d > 0.3)) continue;
        traceCap(ctx, s, 1);
        ctx.fillStyle = shade;
        ctx.fill();
        traceCap(ctx, s, 0);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
    }
  }
}
