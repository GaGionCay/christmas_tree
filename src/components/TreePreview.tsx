import type { Tree } from '../types';
import { BOTTOM_Y, TOP_Y, pointOnTree, radiusAt, yAt } from '../lib/layout';
import { foliageColor, lightColors, ornamentColors } from '../lib/colors';
import { TOPPER_PATHS } from '../lib/toppers';
import { silhouetteOf } from '../lib/archetypes';
import { occasionLook } from '../lib/occasion';
import { flatShapes, flatTones, hasPot, isPine } from '../lib/flat';

/** Small flat drawing of a tree's look, for template and library cards. */
export default function TreePreview({ archetype, style, palette, lights, colors: custom, topper = 'star', occasion, className }: Pick<Tree, 'style' | 'palette' | 'lights' | 'colors'> & { archetype?: Tree['archetype']; topper?: Tree['topper']; occasion?: Tree['occasion']; className?: string }) {
  const shape = silhouetteOf({ archetype, style });
  const px = (x: number) => 50 + x * 19;
  const py = (y: number) => 108 - y * 19;
  const hs = Array.from({ length: 41 }, (_, i) => i / 40);
  const side = (s: number) => hs.map((h) => `${px(s * radiusAt(shape, h))},${py(yAt(h))}`);
  const outline = [...side(-1), ...side(1).reverse()].join(' ');
  const look = { archetype, style, palette, lights, colors: custom };
  const colors = ornamentColors(look), bulbs = lightColors(look);
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden>
      <rect width="100" height="112" rx="10" fill={occasion ? occasionLook(occasion).sky[1] : '#101d33'} />
      {hasPot(shape) && <rect x="42" y={py(BOTTOM_Y)} width="16" height="11" rx="2" fill="#7a1f2b" />}
      {!isPine(shape)
        ? flatShapes(shape, px, py).map((s, i) => <path key={i} d={s.d} fill={flatTones(foliageColor(look), colors[0])[s.fill]} />)
        : shape === 'wood'
        ? Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1={px(-radiusAt(shape, i / 9))} x2={px(radiusAt(shape, i / 9))} y1={py(yAt(i / 9))} y2={py(yAt(i / 9))} stroke={foliageColor(look)} strokeWidth="2.4" strokeLinecap="round" />
          ))
        : <polygon points={outline} fill={foliageColor(look)} />}
      {Array.from({ length: 16 }, (_, i) => {
        const [x, y] = pointOnTree(shape, { h: (i + 0.5) / 18, a: i * 2.4 }, -0.05);
        return occasion === 'tet'
          ? <circle key={`b${i}`} cx={px(x)} cy={py(y)} r="1.8" fill="none" stroke="#e9b949" strokeWidth="1.1" />
          : <circle key={`b${i}`} cx={px(x)} cy={py(y)} r="2.4" fill={colors[i % colors.length]} />;
      })}
      {Array.from({ length: 30 }, (_, i) => {
        const [x, y] = pointOnTree(shape, { h: i / 32, a: i * 1.25 }, -0.02);
        const c = bulbs[i % bulbs.length];
        return <circle key={`l${i}`} cx={px(x)} cy={py(y)} r="1.1" fill={c} style={{ filter: `drop-shadow(0 0 2px ${c})` }} />;
      })}
      <path d={TOPPER_PATHS[topper]} fill="#ffd479" transform={`translate(50 ${py(TOP_Y) - 3}) scale(0.14)`} />
    </svg>
  );
}
