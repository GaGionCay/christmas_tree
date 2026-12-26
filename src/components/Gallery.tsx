import { useState } from 'react';
import { useStore } from '../store';
import { Choices, tint, tintText } from './ui';
import { allTypes, typeOf } from '../lib/cardTypes';
import type { Card } from '../types';
import { photoSrc } from '../lib/photos';

/** 'all', 'unopened' or a card type id. */
type Filter = string;

export default function Gallery({ onOpen, onExplore }: { onOpen: (id: string) => void; onExplore: () => void }) {
  const { t, lang, tree, role, progress } = useStore();
  const [picked, setFilter] = useState<Filter>('all');
  const gift = role === 'received';
  const opened = (c: Card) => progress.opened.includes(c.id);
  // in a gift, unopened cards do not exist here: not in the list, the filters or the counts
  const visible = gift ? tree.cards.filter(opened) : tree.cards;
  const matching = (f: Filter) => visible.filter((c) =>
    f === 'all' ? true : f === 'unopened' ? !opened(c) : c.category === f);
  const types = allTypes(tree, lang);
  const known = picked === 'all' || (!gift && picked === 'unopened') || types.some((x) => x.id === picked);
  const filter: Filter = known ? picked : 'all';
  const list = matching(filter);
  const count = tree.cards.filter(opened).length;

  const counter = gift && (
    <p role="status" className="text-sm font-semibold text-rose-200">
      {t(`Opened ${count} / ${tree.cards.length} cards`, `Đã mở ${count} / ${tree.cards.length} thiệp`)}
    </p>
  );
  if (gift && !visible.length) {
    return (
      <div className="space-y-4 text-center">
        {counter}
        <div className="space-y-3 rounded-3xl border border-rose-400/40 bg-rose-500/10 p-6">
          <div aria-hidden className="text-5xl">🎁✨</div>
          <p className="font-serif text-lg">{t('No gifts opened yet. Click any glowing tag on the tree to reveal your first surprise!', 'Chưa mở món quà nào. Chạm vào một tấm thiệp đang sáng trên cây để khám phá bất ngờ đầu tiên nhé!')}</p>
          <button className="btn btn-gold" onClick={onExplore}>💌 {t('Open Cards', 'Mở thiệp')}</button>
        </div>
      </div>
    );
  }

  const option = (value: Filter, label: string) => ({ value, label: `${label} (${matching(value).length})` });
  return (
    <div className="space-y-4">
      {counter}
      <Choices label={t('Filter', 'Lọc')} value={filter} onChange={setFilter}
        options={[
          option('all', t('All', 'Tất cả')),
          ...types.map((x) => option(x.id, `${x.icon} ${x.name}`)),
          ...(gift ? [] : [option('unopened', t('✨ Unopened', '✨ Chưa mở'))]),
        ]} />
      {list.length === 0 && <p className="text-sm text-slate-400">{t('Nothing here yet.', 'Chưa có gì ở đây.')}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((c) => {
          const m = typeOf(tree, c.category, lang);
          return (
            <li key={c.id}>
              <button onClick={() => onOpen(c.id)} className="h-full w-full cursor-pointer overflow-hidden rounded-2xl border text-left transition hover:-translate-y-0.5" style={tint(m.color)}>
                {c.image && <img src={photoSrc(c.image)} alt="" className="h-28 w-full object-cover object-[center_52%]" />}
                <span className="block p-3">
                  <span className="text-xs" style={tintText(m.color)}>{m.icon} {m.name}{c.audio && ' · 🎙️'}</span>
                  <span className="block font-semibold">{c.title}</span>
                  <span className="line-clamp-2 text-xs text-slate-300">{c.message}</span>
                  <span className="mt-1 block text-[11px] text-slate-400">
                    {[c.from, c.date].filter(Boolean).join(' · ')}
                    {!gift && !opened(c) && ` · ${t('not opened', 'chưa mở')}`}
                    {progress.rsvp[c.id] && (progress.rsvp[c.id].status === 'accepted' ? t(' · 💜 accepted', ' · 💜 đã nhận lời') : t(' · declined', ' · đã từ chối'))}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
