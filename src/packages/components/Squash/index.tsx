"use client";
import {
  attachSquash,
  impact,
  pressPrimary,
  type SquashHandle,
  tapSecondary,
} from "@/packages/fx";
import React, { useEffect, useRef } from "react";
import { twMerge } from "tailwind-merge";

type Props = {
  children: React.ReactNode;
  /**
   * "primary" plays the Sakuga button's full impact (burst, clouds, ドン!); "secondary" is its small squash
   * with three wedges, for outline and icon buttons.
   */
  variant?: "primary" | "secondary";
  className?: string;
};

/**
 * Wraps one button and makes it react like a Sakuga VFX button: pressing squashes it, letting go springs it back
 * past its size, and a click throws the effects. The outer span holds the canvas the burst is drawn on, behind
 * the button; the inner span is the one that squashes.
 */
const Squash = ({ children, variant = "primary", className }: Props) => {
  const host = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const squash = useRef<SquashHandle | null>(null);
  const primary = variant === "primary";

  useEffect(() => {
    if (!body.current) return;
    const handle = attachSquash(body.current, primary);
    squash.current = handle;
    return handle.detach;
  }, [primary]);

  const button = () =>
    (body.current?.firstElementChild as HTMLElement | null) ?? null;

  const handlePointerDown = (event: React.PointerEvent) => {
    const target = button();
    if (!primary || !target || event.button !== 0) return;
    pressPrimary(target);
  };

  const handleClick = () => {
    const target = button();
    if (!target || !host.current || !squash.current) return;
    if ((target as HTMLButtonElement).disabled) return;
    if (primary) impact(target, host.current, squash.current);
    else tapSecondary(target, squash.current);
  };

  return (
    <span
      ref={host}
      data-sakuga-host=""
      className={twMerge("relative isolate inline-block", className)}
    >
      <span
        ref={body}
        className="block will-change-transform"
        onPointerDown={handlePointerDown}
        // Capture, so the effect still fires when the button inside stops the click from bubbling.
        onClickCapture={handleClick}
      >
        {children}
      </span>
    </span>
  );
};

export default Squash;
