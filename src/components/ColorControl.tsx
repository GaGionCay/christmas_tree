import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { hexToHsl, isHex, withHue } from '../lib/colors';

const RAINBOW = 'linear-gradient(90deg, #f33, #ff3, #3f3, #3ff, #33f, #f3f, #f33)';

/** Hue slider, native picker and hex field for one colour. */
export default function ColorControl({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const { t } = useStore();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="space-y-1">
      <input type="range" min="0" max="359" step="1" aria-label={`${label}: ${t('hue', 'sắc màu')}`} value={Math.round(hexToHsl(value)[0]) % 360}
        onChange={(e) => onChange(withHue(value, +e.target.value))} className="hue w-full" style={{ background: RAINBOW }} />
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${label}: ${t('color picker', 'chọn màu')}`} value={value} onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-white/10 bg-transparent" />
        <input className="input font-mono" aria-label={`${label}: ${t('hex code', 'mã màu')}`} value={text} maxLength={7} spellCheck={false}
          aria-invalid={!isHex(text)} onBlur={() => setText(value)}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            const hex = v.startsWith('#') ? v : `#${v}`;
            if (isHex(hex)) onChange(hex.toLowerCase());
          }} />
      </div>
    </div>
  );
}
