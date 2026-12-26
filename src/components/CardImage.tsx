import { useState, type CSSProperties } from 'react';
import { useStore } from '../store';
import { photoSrc } from '../lib/photos';

interface Props {
  /** A card's `image`: bundled key, https link or data URL. */
  image: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  /** A thumbnail: no text, only a placeholder. */
  compact?: boolean;
}

/** A card photo that never shows the browser's broken-image icon. */
export default function CardImage(props: Props) {
  // a new source starts from a clean state
  return <Photo key={props.image} {...props} />;
}

function Photo({ image, alt = '', className = '', style, compact }: Props) {
  const { t } = useStore();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const failed = t('This photo could not be loaded. The link may be broken or private, or you are offline.', 'Không tải được ảnh này. Có thể link đã hỏng, ảnh để riêng tư, hoặc bạn đang mất mạng.');

  if (state === 'error') {
    return compact
      ? <span role="img" aria-label={failed} title={failed} className={`${className} flex items-center justify-center bg-white/10 text-2xl`}>🖼️</span>
      : <p role="alert" className="rounded-2xl border border-white/15 bg-white/5 p-4 text-center text-sm text-slate-300">🖼️ {failed}</p>;
  }
  const img = (
    <img src={photoSrc(image)} alt={alt} referrerPolicy="no-referrer" style={style}
      className={`${className} ${state === 'loading' ? 'animate-pulse bg-white/10 text-transparent' : ''}`}
      onLoad={() => setState('ready')} onError={() => setState('error')} />
  );
  if (compact) return img;
  return (
    <div className="space-y-1">
      {img}
      {state === 'loading' && <p role="status" className="text-center text-xs text-slate-400">{t('Loading photo…', 'Đang tải ảnh…')}</p>}
    </div>
  );
}
