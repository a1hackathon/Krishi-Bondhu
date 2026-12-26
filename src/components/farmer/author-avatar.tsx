import type { ReactNode } from "react";

/** A person's profile picture when they have one; otherwise the fallback (usually their initials). */
export function AuthorAvatar({ url, fallback, className }: { url: string | null; fallback: ReactNode; className: string }) {
  if (url) {
    // Served by our authenticated route, so next/image optimisation does not apply.
    // eslint-disable-next-line @next/next/no-img-element
    return <img loading="lazy" decoding="async" src={url} alt="" aria-hidden="true" className={`${className} object-cover`} />;
  }
  return <span aria-hidden="true" className={`${className} grid place-items-center`}>{fallback}</span>;
}
