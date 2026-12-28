import { useEffect, useState } from 'react';
import { useStore } from '../store';
import type { Card, Category, Shape } from '../types';
import { freeSpot } from '../lib/layout';
import { silhouetteOf } from '../lib/archetypes';
import { uid } from '../lib/id';
import { MAX_FILE_BYTES, fileToImage } from '../lib/media';
import { safeImage } from '../lib/share';
import { Choices } from './ui';
import { allTypes, isBuiltin, saveType } from '../lib/cardTypes';
import CardTypeForm from './CardTypeForm';
import CardImage from './CardImage';
import { tetHang } from '../lib/hanging';

const DEFAULT_SHAPE: Record<string, Shape> = { memory: 'star', wish: 'envelope', invite: 'envelope' };
const shapeFor = (category: Category): Shape => DEFAULT_SHAPE[category] ?? 'ornament';

export default function CardEditor({ card, category = 'wish', dirty, onSaved, onCancel }: {
  card?: Card;
  /** Starting category for a new card. */
  category?: Category;
  /** Kept true while closing the form would lose something typed. */
  dirty: { current: boolean };
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const { t, lang, tree, setTree, saveCard } = useStore();
  const types = allTypes(tree, lang);
  const [newType, setNewType] = useState(false);
  const [f, setF] = useState(() => ({
    category: card?.category ?? category,
    shape: card?.shape ?? shapeFor(category),
    title: card?.title ?? '',
    message: card?.message ?? '',
    from: card?.from ?? tree.fromName,
    date: card?.date ?? (category === 'invite' ? '' : new Date().toLocaleDateString('en-CA')),
    image: card?.image,
    invite: card?.invite ?? { time: '', location: '', slots: [] as string[] },
  }));
  const [start] = useState(f);
  useEffect(() => { dirty.current = newType || f !== start; });
  // a closed form has nothing left to lose
  useEffect(() => () => { dirty.current = false; }, [dirty]);
  const tooLarge = () => setError(t('That file is over 25 MB. Please choose a smaller one.', 'Tệp lớn hơn 25 MB. Hãy chọn tệp nhỏ hơn.'));
  const [error, setError] = useState('');
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const imageLink = (value: string) => {
    const v = value.trim();
    if (v && !safeImage(v)) return setError(t('Use an https:// link or a smaller file.', 'Hãy dùng link https:// hoặc tệp nhỏ hơn.'));
    setError('');
    set('image', v || undefined);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.title.trim()) return setError(t('Give your card a title.', 'Hãy đặt tiêu đề cho thiệp.'));
    if (!card && tree.cards.length >= 60) return setError(t('The tree is full (60 cards).', 'Cây đã đầy (60 thiệp).'));
    const id = card?.id ?? uid();
    saveCard({
      ...f,
      imageOf: f.image && f.image === card?.image ? card.imageOf : undefined,
      imageOmitted: f.image ? undefined : card?.imageOmitted,
      // the chosen type may have been deleted while this editor was open
      category: types.some((x) => x.id === f.category) ? f.category : 'wish',
      id,
      invite: f.category === 'invite' ? { ...f.invite, slots: f.invite.slots.map((s) => s.trim()).filter(Boolean).slice(0, 8) } : undefined,
      title: f.title.trim(),
      pos: card?.pos ?? freeSpot(silhouetteOf(tree), tree.cards.map((c) => c.pos)),
    });
    onSaved(id);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Choices label={t('Category', 'Loại thiệp')} value={f.category}
        onChange={(category) => setF((s) => ({ ...s, category, shape: card ? s.shape : shapeFor(category), date: !card && category === 'invite' ? '' : s.date }))}
        options={types.map((x) => ({ value: x.id, label: `${x.icon} ${x.name}` }))} />
      {newType ? (
        <CardTypeForm onCancel={() => setNewType(false)} onSave={(type) => {
          setTree((x) => saveType(x, type));
          setF((s) => ({ ...s, category: type.id, shape: card ? s.shape : shapeFor(type.id) }));
          setNewType(false);
        }} />
      ) : (
        <button type="button" className="btn !py-1 text-xs" onClick={() => setNewType(true)}>＋ {t('New card type', 'Tạo loại thiệp mới')}</button>
      )}
      {/* at Tết the five shapes hang as two things, plus a tag with a photo; a card keeps its own shape unless one is picked */}
      <Choices label={t('Hang it as', 'Hình dạng treo')} value={tree.occasion !== 'tet' || f.shape === 'polaroid' ? f.shape : tetHang(f.shape, 'tet') === 'lixi' ? 'envelope' : 'ornament'} onChange={(v) => set('shape', v)}
        options={tree.occasion === 'tet' ? [
          { value: 'envelope', label: '🧧 Lì xì' },
          { value: 'ornament', label: t('🏮 Lucky card', '🏮 Thẻ lộc') },
          { value: 'polaroid', label: t('🖼️ Photo card', '🖼️ Thẻ ảnh') },
        ] : [
          { value: 'ornament', label: t('🔮 Ornament', '🔮 Quả châu') },
          { value: 'gift', label: t('🎁 Gift box', '🎁 Hộp quà') },
          { value: 'star', label: t('⭐ Star', '⭐ Ngôi sao') },
          { value: 'envelope', label: t('✉️ Envelope', '✉️ Phong thư') },
          { value: 'polaroid', label: t('🖼️ Polaroid', '🖼️ Ảnh polaroid') },
        ]} />
      <label className="block"><span className="label">{t('Title', 'Tiêu đề')}</span>
        <input className="input" maxLength={80} value={f.title} onChange={(e) => set('title', e.target.value)} />
      </label>
      <label className="block"><span className="label">{f.category === 'memory' ? t('Memory story', 'Câu chuyện') : isBuiltin(f.category) ? t('Message', 'Lời nhắn') : t('Your words', 'Điều muốn nói')}</span>
        <textarea className="input min-h-24" maxLength={2000} value={f.message} onChange={(e) => set('message', e.target.value)} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="label">{t('From', 'Người gửi')}</span>
          <input className="input" maxLength={40} value={f.from} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label className="block"><span className="label">{t('Date', 'Ngày')}</span>
          <input className="input" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />
        </label>
      </div>

      {f.category === 'invite' && (
        <fieldset className="space-y-2 rounded-xl border border-purple-300/30 bg-purple-500/10 p-3">
          <legend className="label">{t('Where & when', 'Ở đâu & khi nào')}</legend>
          <label className="block text-xs">{t('Time', 'Giờ')}
            <input type="time" className="input" value={f.invite.time} onChange={(e) => set('invite', { ...f.invite, time: e.target.value })} /></label>
          <label className="block text-xs">{t('Location', 'Địa điểm')}
            <input className="input" maxLength={200} value={f.invite.location} onChange={(e) => set('invite', { ...f.invite, location: e.target.value })} /></label>
          <label className="block text-xs">{t('Suggested time slots (one per line, optional)', 'Gợi ý khung giờ (mỗi dòng một khung, không bắt buộc)')}
            <textarea className="input min-h-16" value={f.invite.slots.join('\n')} onChange={(e) => set('invite', { ...f.invite, slots: e.target.value.split('\n') })} /></label>
        </fieldset>
      )}

      <fieldset className="space-y-2">
        <legend className="label">{t('Photo', 'Ảnh')}</legend>
        <input type="file" accept="image/*" className="input" aria-label={t('Upload photo', 'Tải ảnh lên')}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > MAX_FILE_BYTES) return tooLarge();
            try { set('image', await fileToImage(file)); setError(''); }
            catch { setError(t('This browser cannot show that image (HEIC?). Try JPG or PNG.', 'Trình duyệt không đọc được ảnh này (HEIC?). Hãy dùng JPG hoặc PNG.')); }
          }} />
        <input className="input" placeholder={t('…or paste an https image link', '…hoặc dán link ảnh https')} aria-label={t('Image link', 'Link ảnh')}
          defaultValue={f.image?.startsWith('https') ? f.image : ''} onBlur={(e) => e.target.value && imageLink(e.target.value)} />
        {f.image && <div className="flex items-center gap-2"><div className="min-w-0"><CardImage image={f.image} className="max-h-40 max-w-full rounded-lg object-contain" /></div><button type="button" className="btn" onClick={() => set('image', undefined)}>{t('Remove', 'Xóa')}</button></div>}
      </fieldset>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <div className="flex gap-2">
        <button className="btn btn-gold flex-1">{card ? t('Save changes', 'Lưu thay đổi') : t('Hang on the tree', 'Treo lên cây')}</button>
        <button type="button" className="btn" onClick={onCancel}>{t('Cancel', 'Hủy')}</button>
      </div>
    </form>
  );
}
