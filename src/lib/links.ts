/** Strip trailing slashes so "/about/" and "/about" compare equal. */
const normalize = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') : path);

/** True when `href` points at the page currently being rendered. */
export function isCurrent(href: string, pathname: string): boolean {
  if (!href.startsWith('/')) return false;
  return normalize(href) === normalize(pathname);
}

/**
 * Attributes Webflow puts on a link to the current page. Spread onto an <a>
 * together with its base class list: `<a {...currentAttrs(url, path, 'cls')}>`.
 */
export function currentAttrs(href: string, pathname: string, className: string) {
  const current = isCurrent(href, pathname);
  return {
    href,
    'aria-current': current ? ('page' as const) : undefined,
    class: current ? `${className} w--current` : className,
  };
}
