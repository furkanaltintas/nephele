"use client";

import { useRef } from "react";
import { LAST_BEAT, sceneAt } from "./timeline";

interface Props {
  canvas: React.Ref<HTMLCanvasElement>;
  onSeek: (beat: number) => void;
}

/** The fuse along the bottom: its burning tip shows the place in the story, dragging it goes there. */
export function Fuse({ canvas, onSeek }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const seek = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    onSeek(((e.clientX - r.left) / r.width) * LAST_BEAT);
  };
  return (
    <div
      ref={box}
      data-own-drag
      data-fuse
      role="slider"
      tabIndex={0}
      aria-label="Your place in the story"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
      aria-valuetext={sceneAt(0).label}
      className="h-9 cursor-pointer touch-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e);
      }}
      onPointerMove={(e) => e.buttons > 0 && seek(e)}
    >
      <canvas ref={canvas} aria-hidden className="block h-full w-full" />
    </div>
  );
}
