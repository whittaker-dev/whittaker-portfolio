/**
 * Anime hit effects from Sakuga VFX (github.com/finktheartist/sakuga-vfx, MIT, licence in public/assets/sakuga-vfx/LICENSE).
 * The library's own files sit untouched in public/assets/sakuga-vfx/ and are loaded on the client the first time an
 * effect is wanted; this module is the only thing that talks to them. Each function below replays the
 * choreography of one of the library's controls, with the same calls and numbers, on the site's own elements.
 *
 * Everything here is fire-and-forget: a click handler calls it and moves on. With motion off on the site, or
 * reduced motion asked for by the OS, nothing is drawn.
 */

import type React from "react";

type Point = { x: number; y: number; w: number; h: number };
type Options = Record<string, unknown>;
type Layer = unknown;
type Handle = { dead?: boolean };

type Spring = {
  x: number;
  v: number;
  to: number;
  step: (dt: number) => number;
};

type Squashy = {
  s: Spring;
  pop: Spring;
  tilt: Spring;
  step: (dt: number) => void;
};

type SakugaFX = {
  calm: boolean;
  /** The drawing context, valid only while an effect is drawing. */
  g: CanvasRenderingContext2D;
  Spring: new (x?: number, k?: number, d?: number) => Spring;
  rnd: (a?: number, b?: number) => number;
  later: (ms: number, run: () => void) => void;
  persist: (draw: (k: number, t: number, dt: number) => void) => Handle;
  at: (element: Element, fx?: number, fy?: number) => Point;
  squashy: (element: HTMLElement, options?: Options) => Squashy;
  puff: (x: number, y: number, options?: Options) => void;
  burst: (x: number, y: number, options?: Options) => void;
  shards: (x: number, y: number, options?: Options) => void;
  lines: (x: number, y: number, options?: Options) => void;
  ticks: (x: number, y: number, options?: Options) => void;
  donut: (x: number, y: number, options?: Options) => void;
  wob: (x: number, y: number, options?: Options) => void;
  kira: (x: number, y: number, options?: Options) => void;
  slash: (x: number, y: number, options?: Options) => void;
  sfx: (word: string, x: number, y: number, options?: Options) => void;
  hollow: () => Options;
  dotted: () => Options;
  /** The library's effect palette; the object is live, so recolouring it recolours every effect. */
  P: {
    fill: string;
    shade: string;
    line: string;
    accent: string;
    ink: string;
    sfx: [string, string];
  };
  Base: { prototype: { backLayer: (this: { root: Element }) => Layer } };
};

declare global {
  interface Window {
    SakugaFX?: SakugaFX;
  }
}

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      /** The library's loading bar; call `set(share)` with 0 to 1. It fires `sakuga:done` at the end. */
      "sakuga-progress": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement>,
        HTMLElement
      > & { label?: string };
    }
  }
}

const loads = new Map<string, Promise<void>>();

const loadScript = (src: string) => {
  let load = loads.get(src);
  if (!load) {
    load = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Could not load ${src}`));
      document.head.append(script);
    });
    loads.set(src, load);
  }
  return load;
};

/**
 * The library draws in lavender, violet and pink. The site is blue, so its effects take the brand colours
 * instead: white highlights, a pale brand tint for shading, the brand ink for lines and accents, and deep
 * navy letters. Read from the theme each time, so a theme switch recolours the next effect.
 */
const syncPalette = (fx: SakugaFX) => {
  const brandInk =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--brand-ink")
      .trim() || "#0a21c0";
  Object.assign(fx.P, {
    fill: "#ffffff",
    shade: `color-mix(in oklch, ${brandInk} 42%, white)`,
    line: brandInk,
    accent: brandInk,
    ink: NAVY,
    sfx: [NAVY, "#ffffff"],
  });
};
const NAVY = "#0a1450";

/** The effects core. Safe to call many times; it loads once. */
export const loadSakuga = () =>
  loadScript("/assets/sakuga-vfx/core.js").then(() => {
    if (window.SakugaFX) syncPalette(window.SakugaFX);
    return window.SakugaFX ?? null;
  });

/** One of the library's ready-made elements, such as `<sakuga-progress>`; it reuses the core already loaded. */
export const loadSakugaElement = (name: "progress") =>
  loadSakuga().then(() => loadScript(`/assets/sakuga-vfx/${name}.js`));

const enabled = () =>
  document.documentElement.dataset.motion !== "off" && !window.SakugaFX?.calm;

/** Runs an effect now if the core is ready, or as soon as it is; skipped entirely while motion is off. */
const withFx = (run: (fx: SakugaFX) => void) => {
  if (typeof window === "undefined" || !enabled()) return;
  if (window.SakugaFX) {
    syncPalette(window.SakugaFX);
    run(window.SakugaFX);
  } else
    void loadSakuga()
      .then((fx) => fx && enabled() && run(fx))
      .catch(() => {
        // Effects are decoration; without them the page still works.
      });
};

// ───────── buttons ─────────

/**
 * Springs that squash and pop an element, stepped on the library's clock only while they move. The press
 * itself is wired by the library: pointer down squashes, pointer up lets go.
 */
export const attachSquash = (element: HTMLElement, primary: boolean) => {
  let squash: Squashy | null = null;
  let driver: Handle | null = null;
  const settled = () =>
    !squash ||
    (squash.s.to === 1 &&
      Math.abs(squash.s.x - 1) < 0.001 &&
      Math.abs(squash.s.v) < 0.01 &&
      Math.abs(squash.pop.x - 1) < 0.001 &&
      Math.abs(squash.tilt.x) < 0.02);
  const drive = () =>
    withFx((fx) => {
      if (!squash || driver) return;
      const handle = fx.persist((_k, _t, dt) => {
        squash?.step(dt);
        if (settled()) {
          handle.dead = true;
          driver = null;
        }
      });
      driver = handle;
    });

  void loadSakuga()
    .catch(() => null)
    .then((fx) => {
      if (!fx || !element.isConnected) return;
      squash = fx.squashy(
        element,
        primary ? { low: 0.5, wide: 0.24 } : { low: 0.72, wide: 0.3 },
      );
    });
  element.addEventListener("pointerdown", drive);
  return {
    get squash() {
      return squash;
    },
    drive,
    detach: () => {
      element.removeEventListener("pointerdown", drive);
      if (driver) driver.dead = true;
      element.style.transform = "";
    },
  };
};

export type SquashHandle = ReturnType<typeof attachSquash>;

/** Primary press: wedges above, a bracket either side, lines under. From the library's button. */
export const pressPrimary = (button: Element) =>
  withFx((fx) => {
    const c = fx.at(button);
    fx.ticks(c.x, c.y - c.h / 2 - 6, {
      dir: -Math.PI / 2,
      n: 3,
      r: 4,
      len: 14,
      fan: 0.5,
    });
    fx.wob(c.x - c.w / 2 - 6, c.y, { dir: -1, r: 10, life: 0.3 });
    fx.wob(c.x + c.w / 2 + 6, c.y, { dir: 1, r: 10, life: 0.3 });
    fx.lines(c.x, c.y + c.h / 2 + 10, {
      n: 3,
      dir: 0,
      len: 16,
      spread: 0.1,
      life: 0.25,
    });
  });

const backLayers = new WeakMap<Element, Layer>();

/**
 * The library's primary button impact: the button inverts for one frame and tilts, a spiky burst goes off behind
 * it with crystals and four clouds, ドン! lands above it, then it springs tall and smoke rings drift off.
 * `host` holds the canvas the burst is drawn on, behind the button.
 */
export const impact = (
  button: HTMLElement,
  host: HTMLElement,
  squash: SquashHandle,
) =>
  withFx((fx) => {
    const c = fx.at(button);
    const sq = squash.squash;
    if (sq) {
      sq.s.x = Math.min(sq.s.x, 0.6);
      sq.pop.x = 1.24;
      sq.tilt.x = -5;
      squash.drive();
    }
    button.classList.add("sakuga-inv");
    fx.later(190, () => button.classList.remove("sakuga-inv"));

    let back = backLayers.get(host);
    if (!back) {
      back = fx.Base.prototype.backLayer.call({ root: host });
      backLayers.set(host, back);
    }
    fx.burst(c.x, c.y, { r: 98, spikes: 17, life: 0.48, layer: back });
    fx.shards(c.x, c.y, {
      n: 11,
      speed: 260,
      size: 9,
      life: 0.95,
      arc: 6.28,
      grav: 300,
    });
    for (const [dx, dy] of [
      [-1, -0.5],
      [1, -1],
      [-1, 0.9],
      [1, 1],
    ])
      fx.puff(c.x + dx * (c.w / 2 + 6), c.y + dy * 26, {
        size: fx.rnd(12, 16),
        n: 5,
        vx: dx * 46,
        vy: dy * 30 - 6,
        life: fx.rnd(0.75, 1.05),
      });
    fx.sfx("don", c.x + 10, c.y - 84, { size: 176, rot: -0.12, life: 1.05 });
    fx.ticks(c.x - 96, c.y - 70, {
      dir: -2.4,
      n: 2,
      r: 4,
      len: 22,
      life: 0.45,
    });
    fx.ticks(c.x + 110, c.y - 60, {
      dir: -0.7,
      n: 2,
      r: 4,
      len: 22,
      life: 0.45,
    });

    fx.later(200, () => {
      if (sq) {
        sq.s.x = 1.22;
        squash.drive();
      }
      fx.wob(c.x - c.w / 2 - 8, c.y, { dir: -1 });
      fx.wob(c.x + c.w / 2 + 8, c.y, { dir: 1 });
      fx.donut(c.x + 6, c.y - 44, { r: 30, vx: 22, vy: -52, life: 1.25 });
      fx.later(90, () =>
        fx.donut(c.x + 54, c.y - 50, { r: 18, vx: 34, vy: -40, life: 1.1 }),
      );
      fx.later(170, () =>
        fx.donut(c.x + 86, c.y - 46, { r: 10, vx: 40, vy: -30, life: 0.95 }),
      );
      for (const dx of [-30, 34])
        fx.shards(c.x + dx, c.y + 30, {
          n: 2,
          speed: 20,
          size: 6,
          dir: Math.PI / 2,
          arc: 1,
          grav: 380,
        });
    });
  });

/** The library's secondary button: a small squash and three wedges at the top-right corner. */
export const tapSecondary = (button: Element, squash: SquashHandle) =>
  withFx((fx) => {
    const sq = squash.squash;
    if (sq) {
      sq.s.x = Math.min(sq.s.x, 0.8);
      sq.s.v += 4;
      squash.drive();
    }
    const c = fx.at(button, 1, 0);
    fx.ticks(c.x - 8, c.y - 4, {
      dir: -1.05,
      n: 3,
      r: 5,
      len: 17,
      fan: 0.36,
      life: 0.5,
    });
  });

/** The library's button done(): a glint and two wedges on the button that just succeeded. */
export const done = (button: Element) =>
  withFx((fx) => {
    const q = fx.at(button, 1, 0);
    fx.kira(q.x - 16, q.y + 2, { r: 15, life: 1 });
    fx.ticks(q.x - 2, q.y - 12, { dir: -0.8, n: 2, r: 6, len: 12 });
  });

// ───────── other controls ─────────

/**
 * Where lettering placed `rise` px above a point should go: there if it fits on screen, mirrored below the
 * point if the control sits too close to the top (the header), where the word would be cut off.
 */
const letteringY = (y: number, rise: number) =>
  y - rise - window.scrollY > 40 ? y - rise : y + rise;

/**
 * The library's tab landing: wedges above the tab, a puff at the side it came from, a second smaller one, and
 * speed lines behind it. `direction` is 1 when the selection moved right, -1 when it moved left.
 */
export const tabLanding = (tab: Element, direction: number) =>
  withFx((fx) => {
    const c = fx.at(tab);
    fx.ticks(c.x, c.y - c.h / 2 - 12, {
      dir: -Math.PI / 2,
      n: 3,
      r: 4,
      len: 15,
      fan: 0.5,
      life: 0.5,
    });
    fx.puff(c.x - direction * (c.w / 2 + 12), c.y - 6, {
      size: 9,
      n: 4,
      vx: -direction * 20,
      vy: -12,
      life: 0.7,
    });
    fx.later(90, () =>
      fx.puff(c.x - direction * (c.w / 2 + 20), c.y + 14, {
        size: 6,
        n: 3,
        vx: -direction * 14,
        life: 0.55,
      }),
    );
    fx.lines(c.x - (direction * c.w) / 2, c.y, {
      n: 4,
      dir: direction > 0 ? Math.PI : 0,
      len: 34,
      spread: 10,
    });
  });

/** The library's radio pick: a fan of wedges, speed lines, two puffs and a hollow ポン. Used on the toggles. */
export const pick = (control: Element) =>
  withFx((fx) => {
    const c = fx.at(control);
    fx.ticks(c.x, c.y, {
      dir: -2.3,
      n: 4,
      r: 20,
      len: 15,
      fan: 0.36,
      life: 0.5,
    });
    fx.lines(c.x - 26, c.y + 18, { n: 3, dir: 2.6, len: 26, spread: 6 });
    fx.puff(c.x + 26, c.y - 22, { size: 8, n: 3, vx: 16, vy: -14, life: 0.7 });
    fx.later(120, () =>
      fx.puff(c.x + 78, c.y + 2, { size: 7, n: 3, vx: 10, vy: -10, life: 0.6 }),
    );
    fx.sfx("pon", c.x + 70, letteringY(c.y, 76), {
      size: 86,
      rot: 0.06,
      life: 0.8,
      ...fx.hollow(),
    });
  });

/** The library's input focus: three wedges off the top-right corner. */
export const fieldFocus = (field: Element) =>
  withFx((fx) => {
    const c = fx.at(field, 1, 0);
    fx.ticks(c.x - 6, c.y - 4, {
      dir: -1.05,
      n: 3,
      r: 5,
      len: 17,
      fan: 0.36,
      life: 0.5,
    });
  });

let measure: CanvasRenderingContext2D | null = null;

/**
 * The library's input keystroke: a little dust where the caret is, and now and then two chips. In a textarea
 * the caret's line is found by counting line breaks, so on a line that wraps the dust sits at the right edge.
 */
export const fieldType = (field: HTMLInputElement | HTMLTextAreaElement) =>
  withFx((fx) => {
    measure ??= document.createElement("canvas").getContext("2d");
    if (!measure) return;
    const style = getComputedStyle(field);
    measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const caret = field.selectionStart ?? field.value.length;
    const lines = field.value.slice(0, caret).split("\n");
    const box = fx.at(field, 0, 0);
    const padLeft = parseFloat(style.paddingLeft) || 0;
    const padTop = parseFloat(style.paddingTop) || 0;
    const lineHeight =
      parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.4;
    const x =
      box.x +
      padLeft +
      Math.min(
        box.w - padLeft * 2,
        measure.measureText(lines[lines.length - 1]).width,
      );
    const y =
      field instanceof HTMLTextAreaElement
        ? box.y +
          Math.min(
            box.h - padTop,
            padTop + (lines.length - 0.5) * lineHeight - field.scrollTop,
          )
        : box.y + box.h / 2;
    fx.puff(x, y + 10, {
      size: fx.rnd(4, 6),
      n: 2,
      vy: -22,
      vx: fx.rnd(-10, 10),
      life: 0.4,
    });
    if (Math.random() < 0.35)
      fx.shards(x, y + 6, { n: 2, speed: 110, size: 3, life: 0.5 });
  });

/**
 * Springs an element from `from` back to 1 on the library's clock, letting `render` place it each frame.
 * Used for the pops of the rating stars and the checkbox box.
 */
const springBack = (
  fx: SakugaFX,
  element: HTMLElement,
  from: number,
  [stiffness, damping]: [number, number],
  render: (value: number) => string,
) => {
  const spring = new fx.Spring(1, stiffness, damping);
  spring.x = from;
  const handle = fx.persist((_k, _t, dt) => {
    const value = spring.step(dt);
    const still = Math.abs(value - 1) < 0.001 && Math.abs(spring.v) < 0.01;
    element.style.transform = still ? "" : render(value);
    if (still) handle.dead = true;
  });
};

/**
 * The library's checkbox tick: the box springs and turns, two crescents swing round it, crystals fly, a glint,
 * and ズザッ in dotted letters. Turning it off is just a small puff. Used on the theme switch.
 */
export const check = (box: HTMLElement, on: boolean) =>
  withFx((fx) => {
    const c = fx.at(box);
    springBack(
      fx,
      box,
      0.6,
      [600, 13],
      (y) => `scale(${y}) rotate(${(1 - y) * 20}deg)`,
    );
    if (!on) {
      fx.puff(c.x, c.y, { size: 7, n: 3, life: 0.4 });
      return;
    }
    fx.slash(c.x + 8, c.y + 2, { len: 150, ang: -0.42, thick: 13, life: 0.5 });
    fx.slash(c.x - 6, c.y + 12, { len: 110, ang: 2.72, thick: 7, life: 0.55 });
    fx.lines(c.x - 34, c.y + 26, { n: 6, dir: 2.75, len: 60, spread: 14 });
    fx.shards(c.x, c.y, { n: 6, speed: 190, size: 6, arc: 6.28, grav: 260 });
    fx.later(380, () => fx.kira(c.x + 24, c.y - 22, { r: 9 }));
    fx.sfx("zuza", c.x + 30, letteringY(c.y, 62), {
      size: 112,
      rot: -0.12,
      ...fx.dotted(),
    });
  });

const shouts = new Map<string, HTMLCanvasElement>();

/**
 * Any word as sound-effect lettering: the site's display face in the library's ドン! style (dark letters, a fat
 * white edge), baked once per word and colour. The library only letters its six traced words.
 */
const bakeShout = (text: string, fill: string, edge: string) => {
  const key = text + fill + edge;
  const cached = shouts.get(key);
  if (cached) return cached;
  const size = 120;
  const sample = document.querySelector(".display");
  const family = sample
    ? getComputedStyle(sample).fontFamily
    : "Impact, sans-serif";
  const font = `${size}px ${family}`;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const pad = 28;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width + pad * 2);
  canvas.height = Math.ceil(size * 1.25 + pad * 2);
  // Resizing a canvas resets its state, so the font is set again.
  context.font = font;
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.strokeStyle = edge;
  context.lineWidth = size * 0.2;
  context.strokeText(text, pad, canvas.height / 2);
  context.fillStyle = fill;
  context.fillText(text, pad, canvas.height / 2);
  shouts.set(key, canvas);
  return canvas;
};

/** The library's sfx() for any word: it lands a size too big, wobbles while it stays and shrinks away. */
const shout = (
  fx: SakugaFX,
  text: string,
  x: number,
  y: number,
  { width = 240, rot = -0.12, life = 0.95 } = {},
) => {
  if (!text) return;
  const baked = bakeShout(text.toUpperCase(), fx.P.sfx[0], fx.P.sfx[1]);
  const scale = width / baked.width;
  const spring = new fx.Spring(0.2, 520, 17);
  spring.to = 1;
  let last = 0;
  const handle = fx.persist((_k, t) => {
    if (t >= life) {
      handle.dead = true;
      return;
    }
    const leave = 1 - Math.min(1, Math.max(0, (t / life - 0.86) / 0.14)) ** 3;
    const size = spring.step(t - last) * leave * scale;
    last = t;
    const g = fx.g;
    g.translate(x + Math.sin(t * 31) * 0.8, y + Math.cos(t * 27) * 0.8);
    g.rotate(rot + Math.sin(t * 6) * 0.03);
    g.drawImage(
      baked,
      (-baked.width / 2) * size,
      (-baked.height / 2) * size,
      baked.width * size,
      baked.height * size,
    );
  });
};

/**
 * The library's rating star, on a badge: it pops from small with a twist, a fan of nine wedges goes up, the
 * badge's own name lands in big lettering (where the star has ポン), and a glint. `big` is the five-star
 * version, with a burst and crystals as well.
 */
export const pop = (star: HTMLElement, big = false) =>
  withFx((fx) => {
    const c = fx.at(star);
    springBack(
      fx,
      star,
      0.35,
      [560, 12],
      (y) => `scale(${y}) rotate(${(1 - y) * -34}deg)`,
    );
    fx.puff(c.x, c.y + 14, { size: 5, n: 2, life: 0.4 });
    fx.ticks(c.x, c.y, {
      dir: -Math.PI / 2,
      n: 9,
      r: 20,
      len: big ? 26 : 17,
      fan: 0.698,
      life: 0.55,
    });
    if (big) {
      fx.burst(c.x, c.y, { r: 46, life: 0.4 });
      fx.shards(c.x, c.y, { n: 6, size: 5, arc: 6.28 });
    }
    // Where the star gets ポン, a badge shouts its own name.
    shout(fx, star.textContent?.trim() ?? "", c.x + 10, letteringY(c.y, 64), {
      width: big ? 300 : 230,
    });
    fx.later(300, () => fx.kira(c.x - 22, c.y - 30, { r: 8 }));
  });

/**
 * The library's toast landing: speed lines behind it, dust under it, chips, a bracket, and ズザッ in dotted
 * letters. The toast itself is react-hot-toast's; this only adds the hit as it arrives.
 */
export const toastLanding = (toast: Element) =>
  withFx((fx) => {
    const c = fx.at(toast);
    fx.lines(c.x - c.w / 2 - 4, c.y, {
      n: 9,
      dir: Math.PI,
      len: 70,
      spread: 18,
      life: 0.4,
    });
    for (const u of [-0.5, -0.36, -0.2])
      fx.puff(c.x + c.w * u, c.y + c.h / 2 + 4, {
        size: fx.rnd(8, 12),
        n: 4,
        vx: -fx.rnd(10, 30),
        vy: -8,
        life: fx.rnd(0.7, 1),
      });
    fx.puff(c.x + c.w / 2 + 8, c.y + 10, { size: 7, n: 3, vx: 20, life: 0.6 });
    fx.shards(c.x - c.w / 2, c.y + 12, {
      n: 4,
      size: 4,
      dir: Math.PI + 0.5,
      arc: 1.6,
    });
    fx.ticks(c.x + 30, c.y + c.h / 2 + 12, { dir: 0.5, n: 2, r: 4, len: 16 });
    fx.sfx("zuza", c.x - 34, c.y - 58, {
      size: 124,
      rot: -0.1,
      ...fx.dotted(),
    });
    fx.wob(c.x + c.w / 2 + 6, c.y, { dir: 1 });
  });

/**
 * The library's slider, moving fast: a bank of cloud rolls up behind the point being dragged, with speed lines
 * and chips, and シュッ now and then. Call it on every pointer move with the speed in px per ms.
 */
let lastShu = 0;
export const dragging = (x: number, y: number, speed: number) =>
  withFx((fx) => {
    const fast = Math.abs(speed);
    // Pointer moves come far faster than the library's own spawn rate; most of them add nothing.
    if (fast < 0.35 || Math.random() > 0.4) return;
    const dir = Math.sign(speed);
    const big = Math.min(1, (fast - 0.35) / 2);
    const px = x + window.scrollX;
    const py = y + window.scrollY;
    if (Math.random() < 0.5)
      fx.puff(px - dir * fx.rnd(14, 30), py - fx.rnd(2, 12) - big * 8, {
        size: fx.rnd(6, 9) + big * 9,
        n: 4,
        vx: -dir * fx.rnd(26, 70),
        vy: -fx.rnd(22, 58) * (0.5 + big),
        life: fx.rnd(0.7, 1.15),
      });
    fx.lines(px - dir * 16, py + fx.rnd(-4, 12), {
      n: 1,
      dir: dir > 0 ? Math.PI : 0,
      len: 50 + big * 50,
      spread: 2,
      life: 0.24,
    });
    if (Math.random() < 0.3)
      fx.shards(px - dir * 20, py + 6, {
        n: 1,
        size: 3.5,
        speed: 120,
        dir: dir > 0 ? Math.PI + 0.5 : -0.5,
        arc: 1,
      });
    const now = performance.now();
    if (fast > 1.5 && now - lastShu > 1100) {
      lastShu = now;
      fx.sfx("shu", px - dir * 6, py - 78, {
        size: 104,
        life: 0.75,
        rot: -0.16,
        col: fx.P.line,
        edge: "#ffffff",
      });
    }
  });

/**
 * The library's slider, let go at speed: a crescent flies on ahead with a small burst, and two puffs are left
 * behind a moment later. `speed` is in px per ms, as for `dragging`.
 */
export const fling = (x: number, y: number, speed: number) =>
  withFx((fx) => {
    if (Math.abs(speed) <= 1.3) return;
    const dir = Math.sign(speed);
    const px = x + window.scrollX;
    const py = y + window.scrollY;
    fx.slash(px + dir * 34, py, {
      len: 150,
      ang: dir > 0 ? 0 : Math.PI,
      thick: 12,
      life: 0.5,
      col: fx.P.shade,
    });
    fx.burst(px + dir * 4, py, { r: 24, spikes: 11, life: 0.28 });
    fx.shards(px + dir * 10, py, {
      n: 4,
      size: 4,
      dir: dir > 0 ? 0 : Math.PI,
      arc: 2.4,
    });
    fx.ticks(px + dir * 52, py - 30, {
      dir: dir > 0 ? -0.6 : -2.5,
      n: 3,
      r: 4,
      len: 10,
    });
    fx.later(520, () => {
      fx.puff(px - dir * 60, py - 34, { size: 11, n: 4, vy: -10, life: 0.8 });
      fx.puff(px - dir * 22, py - 22, { size: 6, n: 3, vy: -8, life: 0.6 });
      fx.wob(px - dir * 82, py - 34, { dir: -1, r: 9 });
    });
  });
