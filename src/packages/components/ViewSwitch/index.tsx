"use client";
import { tabLanding } from "@/packages/fx";
import { useMotionPreference } from "@/providers/Motion";
import { Icon } from "@iconify/react";
import { motion, useSpring, useTransform, useVelocity } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import { twMerge } from "tailwind-merge";

export type ViewOption<T extends string> = {
  id: T;
  icon: string;
  label: string;
};

type Props<T extends string> = {
  value: T;
  options: ViewOption<T>[];
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Project view". */
  label: string;
};

const SLIDE = { stiffness: 320, damping: 23 };
const RESIZE = { stiffness: 320, damping: 26 };
const HOP = { stiffness: 420, damping: 13 };
// How far the fill stretches per px/s of speed, and the most it ever stretches, so a fast slide reads as a smear.
const SMEAR_PER_SPEED = 0.06;
const MAX_SMEAR = 40;
// Within this many px of its target, the fill counts as landed.
const LANDED = 3;

/**
 * Segmented control for switching how a section lays out its items. The fill slides to the picked option on a
 * spring, stretching behind itself as it goes, and lands with a fan of wedges above the option.
 */
const ViewSwitch = <T extends string>({
  value,
  options,
  onChange,
  label,
}: Props<T>) => {
  const { motionEnabled } = useMotionPreference();
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const target = useRef<{ left: number; travel: number } | null>(null);
  // The inside of the frame, from the first option's left edge to the last one's right edge.
  const track = useRef({ start: 0, end: Infinity });

  const left = useSpring(0, SLIDE);
  const width = useSpring(0, RESIZE);
  // A small hop as the fill leaves and again as it lands, from the Sakuga tabs.
  const hop = useSpring(0, HOP);
  const speed = useVelocity(left);
  const smear = useTransform(() =>
    Math.min(MAX_SMEAR, Math.abs(speed.get()) * SMEAR_PER_SPEED),
  );
  // The stretch trails the fill: moving right it grows back to the left, moving left it grows to the right.
  // Both ends stay inside the frame, so the overshoot at the far end reads as the fill squashing against it.
  const fillStart = useTransform(() =>
    Math.max(
      track.current.start,
      left.get() - (speed.get() > 0 ? smear.get() : 0),
    ),
  );
  const fillWidth = useTransform(
    () =>
      Math.min(
        track.current.end,
        left.get() + width.get() + (speed.get() < 0 ? smear.get() : 0),
      ) - fillStart.get(),
  );

  useLayoutEffect(() => {
    const button = buttons.current.get(value);
    if (!button) return;
    const place = (animate: boolean) => {
      const all = [...buttons.current.values()];
      track.current = {
        start: Math.min(...all.map((item) => item.offsetLeft)),
        end: Math.max(...all.map((item) => item.offsetLeft + item.offsetWidth)),
      };
      const travel = button.offsetLeft - left.get();
      if (animate && motionEnabled && Math.abs(travel) > 1) {
        target.current = { left: button.offsetLeft, travel };
        hop.jump(-5);
        hop.set(0);
        left.set(button.offsetLeft);
        width.set(button.offsetWidth);
      } else {
        left.jump(button.offsetLeft);
        width.jump(button.offsetWidth);
      }
    };
    // The first placement and any re-layout jump there; only a change of option slides.
    place(width.get() > 0);
    // An observer reports once as soon as it starts; skip that, or it would cut the slide short.
    let started = false;
    const observer = new ResizeObserver(() => {
      if (started) place(false);
      started = true;
    });
    observer.observe(button.parentElement ?? button);
    return () => observer.disconnect();
  }, [value, motionEnabled, left, width, hop]);

  // The landing: once the slide is within reach of the option, mark it.
  useLayoutEffect(
    () =>
      left.on("change", (latest) => {
        const landing = target.current;
        if (!landing || Math.abs(latest - landing.left) > LANDED) return;
        target.current = null;
        const button = buttons.current.get(value);
        if (!button) return;
        // The Sakuga tab's landing: the fill hops, and wedges, puffs and speed lines go off around the option.
        hop.jump(-7);
        hop.set(0);
        tabLanding(button, Math.sign(landing.travel));
      }),
    [left, hop, value],
  );

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="relative inline-flex border border-line-strong p-1"
    >
      <motion.span
        aria-hidden="true"
        className="absolute inset-y-1 left-0 bg-ink"
        style={{ x: fillStart, y: hop, width: fillWidth }}
      />
      {options.map((option) => {
        const isSelected = value === option.id;
        return (
          <button
            key={option.id}
            ref={(element) => {
              if (element) buttons.current.set(option.id, element);
              else buttons.current.delete(option.id);
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(option.id)}
            className={twMerge(
              "relative flex h-9 items-center gap-2 px-4 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink",
              isSelected && "text-paper hover:text-paper",
            )}
          >
            <Icon icon={option.icon} className="size-4" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
};

export default ViewSwitch;
