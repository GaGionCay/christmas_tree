import { cloneElement, useEffect, useRef, useState, type HTMLAttributes, type ReactElement } from 'react';
import { PANEL_MS } from '../lib/panel';
import { reducedMotion } from '../lib/motion';

/**
 * Keeps an element that has been taken away on screen while it leaves: its last render, dressed in
 * `leaving` classes and out of reach, until the transition is over. With reduced motion it goes at once.
 */
export default function Presence({ children, leaving }: { children: ReactElement<HTMLAttributes<HTMLElement>> | null; leaving: string }) {
  const last = useRef(children);
  if (children) last.current = children;
  const [gone, setGone] = useState(!children);
  const present = !!children;
  useEffect(() => {
    if (present) { setGone(false); return; }
    const timer = setTimeout(() => { setGone(true); last.current = null; }, PANEL_MS);
    return () => clearTimeout(timer);
  }, [present]);
  if (children) return children;
  if (gone || !last.current || reducedMotion()) return null;
  return cloneElement(last.current, { className: `${last.current.props.className} ${leaving}`, inert: true, 'aria-hidden': true });
}
