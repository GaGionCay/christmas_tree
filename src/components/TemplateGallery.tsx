import { useState } from 'react';
import { useStore } from '../store';
import { TEMPLATES, type Template } from '../data/templates';
import { toTemplate, type GeneratedTemplate } from '../lib/generatedTemplate';
import { loadTemplates, removeTemplate, saveTemplate } from '../services/templateService';
import TreePreview from './TreePreview';
import TemplateActions from './TemplateActions';
import AiTemplate from './AiTemplate';

/** Two themes may share a silhouette and palette, so the whole look identifies one. */
const lookKey = (l: Template['look'], c?: Template['colors']) => [l.archetype ?? 'classic_pine', l.style, l.palette, l.lights, l.topper, l.occasion, c?.foliage, c?.lights, c?.ornaments].join();

export function TemplateGrid({ onPick, items = TEMPLATES, selected, active }: {
  onPick: (t: Template) => void;
  items?: Template[];
  selected?: string;
  /** The key of the look on the current tree, which gets a highlighted border. */
  active?: string;
}) {
  const { lang } = useStore();
  const i = lang === 'vi' ? 1 : 0;
  return (
    <ul className="grid grid-cols-2 gap-2">
      {items.map((tpl) => (
        <li key={tpl.id}>
          <button type="button" onClick={() => onPick(tpl)} aria-pressed={selected === undefined ? undefined : selected === tpl.id}
            className={`flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white/5 text-left transition hover:-translate-y-0.5 hover:border-amber-300/60 aria-pressed:border-amber-300 aria-pressed:ring-2 aria-pressed:ring-amber-300 ${active === lookKey(tpl.look, tpl.colors) ? 'border-amber-300' : 'border-white/10'}`}>
            <TreePreview {...tpl.look} colors={tpl.colors} className="w-full" />
            <span className="block p-2">
              <span className="block text-xs font-semibold">{tpl.name[i]}</span>
              <span className="block text-[11px] leading-snug text-slate-400">{tpl.blurb[i]}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function TemplateGallery({ onApply, onCreate }: { onApply: (tpl: Template, replace: boolean) => void; onCreate: (tpl: Template) => void }) {
  const { t, lang, tree } = useStore();
  const i = lang === 'vi' ? 1 : 0;
  const [saved, setSaved] = useState(loadTemplates);
  const [selectedId, setSelectedId] = useState('');
  const mine = saved.map((s) => toTemplate(s, s.id));
  const selected = [...mine, ...TEMPLATES].find((x) => x.id === selectedId);
  const grid = { selected: selectedId, active: lookKey(tree, tree.colors), onPick: (x: Template) => setSelectedId(x.id) };
  const save = (g: GeneratedTemplate) => {
    try { setSaved(saveTemplate(g)); return true; } catch { return false; }
  };

  return (
    <div className="space-y-3">
      <AiTemplate onApply={onApply} onCreate={onCreate} onSave={save} />
      <p className="text-xs text-slate-400">{t('Pick a template, then choose what to do with it.', 'Chọn một mẫu, rồi chọn cách dùng.')}</p>
      <div className="space-y-2">
        {mine.length > 0 && (
          <>
            <h3 className="label">{t('My templates', 'Mẫu của tôi')}</h3>
            <TemplateGrid {...grid} items={mine} />
            <h3 className="label">{t('Built-in', 'Có sẵn')}</h3>
          </>
        )}
        <TemplateGrid {...grid} />
        {selected && (
          <div role="group" aria-label={selected.name[i]} className="glass sticky bottom-0 space-y-2 rounded-2xl !bg-slate-900/95 p-3">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{selected.name[i]}</p>
              {saved.some((s) => s.id === selected.id) && (
                <button type="button" className="btn !py-1 text-xs" aria-label={`${t('Delete template', 'Xóa mẫu')} ${selected.name[i]}`}
                  onClick={() => confirm(t(`Delete the template “${selected.name[i]}”?`, `Xóa mẫu “${selected.name[i]}”?`)) && setSaved(removeTemplate(selected.id))}>🗑</button>
              )}
              <button type="button" className="btn h-7 w-7 !p-0" aria-label={t('Deselect', 'Bỏ chọn')} onClick={() => setSelectedId('')}>✕</button>
            </div>
            <TemplateActions key={selected.id} occasion={selected.look.occasion} gifts={selected.giftBoxes?.length} cards={selected.starters.length} adds={selected.addsCards ? selected.starters.length : 0} onApply={(replace) => onApply(selected, replace)} onCreate={() => onCreate(selected)} />
          </div>
        )}
      </div>
    </div>
  );
}
