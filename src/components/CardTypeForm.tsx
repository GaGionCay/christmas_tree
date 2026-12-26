import { useState } from 'react';
import { useStore } from '../store';
import { TYPE_ICONS } from '../lib/cardTypes';
import { uid } from '../lib/id';
import type { CardType } from '../types';
import ColorControl from './ColorControl';
import { tint } from './ui';

/** Creates or edits a card type. Not a <form>: it also sits inside the card editor's form. */
export default function CardTypeForm({ type, cardCount, onSave, onCancel }: {
  type?: CardType;
  /** Shown in the live preview, where the caller knows it. */
  cardCount?: number;
  onSave: (type: CardType) => void;
  onCancel: () => void;
}) {
  const { t } = useStore();
  const [name, setName] = useState(type?.name ?? '');
  const [icon, setIcon] = useState(type?.icon ?? TYPE_ICONS[0]);
  const [color, setColor] = useState(type?.color ?? '#ff7ab6');
  const [error, setError] = useState(false);
  const save = () => {
    if (!name.trim()) return setError(true);
    onSave({ id: type?.id ?? `t-${uid()}`, name: name.trim(), icon: icon.trim() || '🏷️', color });
  };
  return (
    <div role="group" aria-label={type ? t('Edit card type', 'Sửa loại thiệp') : t('New card type', 'Loại thiệp mới')} className="space-y-2 rounded-xl border border-white/15 p-3"
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); save(); } }}>
      <label className="block"><span className="label">{t('Type name', 'Tên loại thiệp')}</span>
        <input className="input" maxLength={24} value={name} onChange={(e) => { setName(e.target.value); setError(false); }}
          placeholder={t('e.g. Goodnight, Secrets', 'vd. Lời yêu, Chúc ngủ ngon, Bí mật')} />
      </label>
      <div>
        <span className="label">{t('Icon', 'Biểu tượng')}</span>
        <div className="flex flex-wrap gap-1">
          {TYPE_ICONS.map((x) => <button type="button" key={x} aria-pressed={x === icon} onClick={() => setIcon(x)} className={`btn !px-2 !py-1 ${x === icon ? 'btn-on' : ''}`}>{x}</button>)}
          <input className="input !w-20 text-center" maxLength={16} aria-label={t('Or type an emoji', 'Hoặc nhập emoji')} value={icon} onChange={(e) => setIcon(e.target.value)} />
        </div>
      </div>
      <div><span className="label">{t('Accent color', 'Màu nhấn')}</span>
        <ColorControl label={t('Accent color', 'Màu nhấn')} value={color} onChange={setColor} />
      </div>
      <p data-testid="type-preview" className="truncate rounded-full border px-3 py-1 text-sm" style={tint(color)}>
        {icon.trim() || '🏷️'} {name.trim() || t('Preview', 'Xem trước')}{cardCount !== undefined && ` · ${t(`${cardCount} card(s)`, `${cardCount} thiệp`)}`}
      </p>
      {error && <p role="alert" className="text-sm text-rose-300">{t('Give the type a name.', 'Hãy đặt tên cho loại thiệp.')}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn btn-gold flex-1" onClick={save}>{t('Save type', 'Lưu loại thiệp')}</button>
        <button type="button" className="btn" onClick={onCancel}>{t('Cancel', 'Hủy')}</button>
      </div>
    </div>
  );
}
