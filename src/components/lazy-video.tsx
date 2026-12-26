"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";

/** A <video> that fetches nothing until it is near the screen, so a feed does not download every video at once. */
export function LazyVideo({ src, ...props }: ComponentProps<"video">) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video || near) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, { rootMargin: "200px" });
    observer.observe(video);
    return () => observer.disconnect();
  }, [near]);
  return <video ref={ref} {...props} src={near ? src : undefined} preload={near ? props.preload ?? "metadata" : "none"} />;
}
