import { TOPPER_PATHS } from '../lib/toppers';
import type { Topper } from '../types';

export default function TopperIcon({ kind, className }: { kind: Topper; className?: string }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden fill="currentColor">
      <path d={TOPPER_PATHS[kind]} />
    </svg>
  );
}
