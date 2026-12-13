import type { ComponentProps } from "react";

/** A pulsing placeholder block; compose several into the shape of the widget that is loading. */
export function Skeleton({ className = "", ...props }: ComponentProps<"div">) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-foreground/10 ${className}`} {...props} />;
}
