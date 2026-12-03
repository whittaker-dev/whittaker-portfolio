"use client";
import { loadSakugaElement } from "@/packages/fx";
import { useMotionPreference } from "@/providers/Motion";
import { t } from "i18next";
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from "motion/react";
import React, { useEffect, useRef, useState } from "react";

// The loader is a deliberate beat on every visit, not a measure of real loading, so the bar is
// timed rather than tied to network progress. With motion off it is a plain one-second count.
const MIN_VISIBLE_MS = 1000;
// Never hold the page hostage to a slow font CDN, or to the effects script failing to load.
const MAX_WAIT_MS = 2400;
const MAX_WAIT_SAKUGA_MS = 5000;
// With motion on, the Sakuga progress bar loads in surges (ms after start, share filled), the way its
// demo does, and its finish (a burst and ドン!) is left on screen this long before the curtain lifts:
// long enough for the ゴゴゴ the bar shouts early on (it lasts 2.9 s) to be gone first.
const SURGES = [
  [150, 0.32],
  [650, 0.58],
  [1100, 0.83],
  [1500, 1],
] as const;
const HOLD_AFTER_DONE_MS = 1300;
const NAME = "MINH TÀI";
const EASE_IN_OUT_QUART = [0.76, 0, 0.24, 1] as const;
const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/**
 * Opening curtain on every page load: the name assembles while a counter runs to 100,
 * then the panel wipes upward and hands over to the hero. It also covers the display
 * face loading, so the hero never shows a font swap.
 */
const Intro = () => {
  const { finishIntro, motionEnabled } = useMotionPreference();
  const [isVisible, setIsVisible] = useState(true);
  const sakugaBar = useRef<HTMLElement & { set: (share: number) => void }>(
    null,
  );
  const progress = useMotionValue(0);
  const percent = useTransform(progress, (value) =>
    String(Math.round(value)).padStart(3, "0"),
  );
  const barScale = useTransform(progress, (value) => value / 100);

  useEffect(() => {
    // Hiding the panel starts its exit wipe; the hero starts in the same frame so the
    // curtain and the hero entrance read as one move.
    if (!isVisible) {
      finishIntro();
      return;
    }

    document.documentElement.style.overflow = "hidden";
    let cancelled = false;
    const hide = () => {
      if (cancelled) return;
      // The bar's cloud and ground are painted on the library's canvas over the whole page, which the
      // curtain's wipe cannot clip. The bar stops painting once it is off screen, so send it there.
      sakugaBar.current?.style.setProperty("translate", "0 -300vh");
      setIsVisible(false);
    };

    if (motionEnabled) {
      const timers: ReturnType<typeof setTimeout>[] = [];
      const bar = sakugaBar.current;
      const finished = new Promise<void>((resolve) =>
        bar?.addEventListener("sakuga:done", () => resolve(), { once: true }),
      );
      loadSakugaElement("progress")
        .then(() => {
          for (const [at, share] of SURGES)
            timers.push(setTimeout(() => sakugaBar.current?.set(share), at));
        })
        .catch(hide);
      Promise.race([
        Promise.all([
          document.fonts.ready,
          finished.then(
            () =>
              new Promise((resolve) => setTimeout(resolve, HOLD_AFTER_DONE_MS)),
          ),
        ]),
        new Promise((resolve) => setTimeout(resolve, MAX_WAIT_SAKUGA_MS)),
      ]).then(hide);
      return () => {
        cancelled = true;
        timers.forEach(clearTimeout);
      };
    }

    const counter = animate(progress, 100, {
      duration: MIN_VISIBLE_MS / 1000,
      ease: EASE_IN_OUT_QUART,
    });
    const minDelay = new Promise((resolve) =>
      setTimeout(resolve, MIN_VISIBLE_MS),
    );
    const maxDelay = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));

    Promise.race([
      Promise.all([document.fonts.ready, minDelay]),
      maxDelay,
    ]).then(hide);

    return () => {
      cancelled = true;
      counter.stop();
    };
  }, [isVisible, finishIntro, progress, motionEnabled]);

  return (
    <AnimatePresence
      onExitComplete={() => {
        document.documentElement.style.overflow = "";
      }}
    >
      {isVisible && (
        <motion.div
          key="intro"
          role="status"
          aria-label={t("intro_label")}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-paper"
          initial={{ clipPath: "inset(0% 0% 0% 0%)" }}
          exit={{
            clipPath: "inset(0% 0% 100% 0%)",
            transition: { duration: 0.85, ease: EASE_IN_OUT_QUART },
          }}
        >
          {/* The mask leaves room above the letters for the accent on the À of TÀI: a quarter of the
              letters' size, which is set on the letters themselves, so it is written out here. */}
          <div className="flex overflow-hidden pt-[clamp(0.625rem,2.25vw,1.875rem)]">
            {NAME.split("").map((letter, index) => (
              <motion.span
                key={index}
                className="display inline-block text-[clamp(2.5rem,9vw,7.5rem)]"
                initial={{ y: "110%" }}
                animate={{ y: "0%" }}
                transition={{
                  duration: 0.7,
                  delay: 0.05 + index * 0.03,
                  ease: EASE_OUT_EXPO,
                }}
              >
                {letter === " " ? " " : letter}
              </motion.span>
            ))}
            <motion.span
              className="display inline-block text-[clamp(2.5rem,9vw,7.5rem)] text-brand-ink"
              initial={{ y: "110%" }}
              animate={{ y: "0%" }}
              transition={{
                duration: 0.7,
                delay: 0.05 + NAME.length * 0.03,
                ease: EASE_OUT_EXPO,
              }}
            >
              .
            </motion.span>
          </div>

          {motionEnabled ? (
            // The Sakuga VFX progress bar itself, from public/assets/sakuga-vfx/progress.js.
            <sakuga-progress
              ref={sakugaBar}
              label={t("intro_label")}
              className="mt-14 block"
              style={
                {
                  "--sk-progress-width": "min(18rem, 70vw)",
                } as React.CSSProperties
              }
            />
          ) : (
            <div className="mt-6 flex w-[min(18rem,60vw)] items-center gap-4">
              <span className="relative h-px flex-1 bg-line-strong">
                <motion.span
                  className="absolute inset-0 origin-left bg-brand-ink"
                  style={{ scaleX: barScale }}
                />
              </span>
              <motion.span
                aria-hidden="true"
                className="font-mono text-[12px] tracking-[0.12em] text-ink-muted tabular-nums"
              >
                {percent}
              </motion.span>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default Intro;
