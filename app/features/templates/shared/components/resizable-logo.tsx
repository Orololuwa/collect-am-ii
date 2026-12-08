import { useRef, useState } from "react";

import {
  clampLogoHeight,
  LOGO_HEIGHT_DEFAULT,
  LOGO_HEIGHT_MAX,
  LOGO_HEIGHT_MIN,
  readLogoHeight,
} from "../utils/logo-size";

interface ResizableLogoProps {
  src: string;
  alt: string;
  /** Saved height in pixels; falls back to the default when unset. */
  height?: unknown;
  /** Called once when a resize finishes (pointer up or keyboard step). */
  onHeightChange: (height: number) => void;
  onClick: (e: React.MouseEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}

interface DragState {
  startX: number;
  startY: number;
  startHeight: number;
  /** Rendered width / height, so horizontal drags scale proportionally. */
  aspect: number;
  /** Canvas zoom factor (rendered px per CSS px). */
  scale: number;
}

const KEY_STEP = 4;
const KEY_STEP_LARGE = 16;

/**
 * Logo with a corner handle that resizes the box it sits in. The image keeps
 * its aspect ratio and fills the box's height, so dragging the box reads as
 * resizing the logo itself.
 */
export function ResizableLogo({
  src,
  alt,
  height,
  onHeightChange,
  onClick,
  onKeyDown,
}: ResizableLogoProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const latestHeightRef = useRef<number | null>(null);
  const [dragHeight, setDragHeight] = useState<number | null>(null);

  const savedHeight = readLogoHeight(height) ?? LOGO_HEIGHT_DEFAULT;
  const currentHeight = dragHeight ?? savedHeight;
  const isDragging = dragHeight !== null;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const img = imgRef.current;
    if (!img || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const rect = img.getBoundingClientRect();
    const startHeight = img.offsetHeight || currentHeight;
    dragRef.current = {
      aspect: rect.height > 0 ? rect.width / rect.height : 1,
      scale: img.offsetHeight > 0 ? rect.height / img.offsetHeight : 1,
      startHeight,
      startX: e.clientX,
      startY: e.clientY,
    };
    latestHeightRef.current = startHeight;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragHeight(startHeight);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startX) / drag.scale;
    const dy = (e.clientY - drag.startY) / drag.scale;
    // Follow whichever axis moved further, so diagonal drags feel natural.
    const fromX = dx / drag.aspect;
    const delta = Math.abs(fromX) > Math.abs(dy) ? fromX : dy;
    const next = clampLogoHeight(drag.startHeight + delta);
    latestHeightRef.current = next;
    setDragHeight(next);
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalHeight = latestHeightRef.current;
    latestHeightRef.current = null;
    if (finalHeight !== null && finalHeight !== savedHeight) {
      onHeightChange(finalHeight);
    }
    setDragHeight(null);
  };

  const handleHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    let next: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight")
      next = savedHeight + step;
    if (e.key === "ArrowDown" || e.key === "ArrowLeft")
      next = savedHeight - step;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    onHeightChange(clampLogoHeight(next));
  };

  return (
    <div className="group/logo relative inline-block max-w-full align-top">
      <button
        className="block max-w-full cursor-pointer transition-opacity hover:opacity-80"
        onClick={onClick}
        onKeyDown={onKeyDown}
        type="button"
      >
        <img
          alt={alt}
          className="block max-w-full object-contain"
          draggable={false}
          ref={imgRef}
          src={src}
          style={{ height: currentHeight, width: "auto" }}
        />
      </button>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-1 rounded border border-dashed border-blue-400 transition-opacity group-hover/logo:opacity-100 ${
          isDragging ? "opacity-100" : "opacity-0"
        }`}
      />
      <button
        aria-label={`Resize logo (${currentHeight}px tall). Use arrow keys to adjust.`}
        className={`absolute -right-2.5 -bottom-2.5 size-3 cursor-nwse-resize touch-none rounded-sm border border-blue-500 bg-white shadow-sm transition-opacity group-hover/logo:opacity-100 focus-visible:opacity-100 ${
          isDragging ? "opacity-100" : "opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleHandleKeyDown}
        onLostPointerCapture={finishDrag}
        onPointerCancel={finishDrag}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        title="Drag to resize"
        type="button"
      />
      {isDragging && (
        <span className="pointer-events-none absolute top-full left-0 mt-2 rounded bg-gray-900 px-1.5 py-0.5 text-[10px] text-white tabular-nums">
          {currentHeight}px
        </span>
      )}
    </div>
  );
}

interface LogoSizeControlProps {
  id: string;
  value: unknown;
  onChange: (height: number | undefined) => void;
}

/** Properties-panel slider for the same `logoHeight` the canvas handle sets. */
export function LogoSizeControl({ id, value, onChange }: LogoSizeControlProps) {
  const saved = readLogoHeight(value);
  const height = saved ?? LOGO_HEIGHT_DEFAULT;
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium" htmlFor={id}>
          Logo size
        </label>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">{height}px</span>
          {saved !== undefined && (
            <button
              className="underline-offset-2 hover:underline"
              onClick={() => onChange(undefined)}
              type="button"
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <input
        className="mt-2 w-full accent-primary"
        id={id}
        max={LOGO_HEIGHT_MAX}
        min={LOGO_HEIGHT_MIN}
        onChange={(e) => onChange(clampLogoHeight(Number(e.target.value)))}
        step={1}
        type="range"
        value={height}
      />
      <p className="mt-1 text-xs text-muted-foreground">
        You can also drag the logo's corner on the canvas.
      </p>
    </div>
  );
}
