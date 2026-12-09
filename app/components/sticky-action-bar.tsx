import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

/**
 * Classes for a form's action area that floats at the bottom of the screen
 * while the form is in view, so its buttons never need scrolling to. Use on
 * a direct child of the form (or of the card around it), as its last item.
 */
export const stickyActionBarClassName =
  "sticky bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/80 mb-[env(safe-area-inset-bottom)]";

/** A form's action area, floating at the bottom of the screen. */
export function StickyActionBar({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(stickyActionBarClassName, className)}
      data-slot="sticky-action-bar"
      {...props}
    />
  );
}
