import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store';
import type { Category, Decor, Tree, TreeColors } from '../types';
import { DECOR } from '../lib/share';
import { applyReplacingCards, applyTemplate, newTreeFrom, type Template } from '../data/templates';
import { FOLIAGE_PRESETS, PALETTES, foliageColor, lightColors, ornamentColors } from '../lib/colors';
import { TOPPERS } from '../lib/toppers';
import { Choices } from './ui';
import UnsavedDialog from './UnsavedDialog';
import ColorControl from './ColorControl';
import CardTypeManager from './CardTypeManager';
import CardsOnTree from './CardsOnTree';
import TopperIcon from './TopperIcon';
import TemplateGallery from './TemplateGallery';
import GiftEditor from './GiftEditor';
import { ARCHETYPES, ARCHETYPE_IDS } from '../lib/archetypes';

function Section({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  const [isOpen, setOpen] = useState(!!open);
  useEffect(() => { if (open) setOpen(true); }, [open]);
  return (
    <details open={isOpen} onToggle={(e) => setOpen(e.currentTarget.open)} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

export type CardsTab = 'cards' | 'types';

export default function BuildPanel({ giftSlot, onGiftSlot, onGiftPreview, tab, onTab, selectedId, onSelect, onEdit, onAdd, onShare }: {
  /** The box picked on the tree or in the panel; null until one is. */
  giftSlot: number | null;
  onGiftSlot: (slot: number) => void;
  onGiftPreview: (slot: number) => void;
  tab: CardsTab;
  onTab: (tab: CardsTab) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (id: string) => void;
  onAdd: (category: Category) => void;
  onShare: () => void;
}) {
  const { t, lang, tree, setTree, closeGifts, forgetCards, openTree, saveToLibrary, hasUnsavedChanges } = useStore();
  const patch = (p: Partial<Tree>) => setTree((x) => ({ ...x, ...p }));
  const setColor = (key: keyof TreeColors) => (hex: string) => setTree((x) => ({ ...x, colors: { ...x.colors, [key]: hex } }));
  /** Picking a preset drops the hand-picked colour it would otherwise be hidden behind. */
  const preset = (key: keyof TreeColors, p: Partial<Tree> = {}) => setTree((x) => {
    const colors = { ...x.colors };
    delete colors[key];
    return { ...x, ...p, colors: Object.keys(colors).length ? colors : undefined };
  });
  const custom = tree.colors ?? {};
  /** The template waiting for the unsaved-changes question. */
  const [pending, setPending] = useState<Template | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // a new design is a new surprise: nothing under it has been opened yet
  const applyStyle = (tpl: Template, replace: boolean) => {
    if (replace) { onSelect(null); forgetCards(); }
    setTree((x) => (replace ? applyReplacingCards(x, tpl, lang) : applyTemplate(x, tpl, false, lang)));
    closeGifts();
  };
  const create = async (tpl: Template) => {
    onSelect(null);
    setPending(null);
    if (!(await openTree(newTreeFrom(tree, tpl, lang), 'mine'))) setSaveFailed(true);
  };
  const askCreate = async (tpl: Template) => {
    setSaveFailed(false);
    if (await hasUnsavedChanges()) setPending(tpl);
    else await create(tpl);
  };
  const saveAndCreate = async (tpl: Template) => {
    // saved explicitly: a tree without cards would otherwise not be kept
    try { await saveToLibrary(); }
    catch { setPending(null); setSaveFailed(true); return; }
    await create(tpl);
  };
  const decorLabel: Record<Decor, string> = {
    baubles: t('🔮 Baubles', '🔮 Quả châu'),
    ribbons: t('🎀 Ribbons', '🎀 Ruy băng'),
    gifts: t('🎁 Presents', '🎁 Hộp quà'),
    snowflakes: t('❄️ Snowflakes', '❄️ Bông tuyết'),
  };

  return (
    <div className="space-y-3">
      <button className="btn btn-gold w-full" onClick={onShare}>🎁 {t('Create & Share Tree', 'Tạo & chia sẻ cây')}</button>

      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <div role="tablist" aria-label={t('Card management', 'Quản lý thiệp')} className="flex gap-1">
          {([['cards', `🏷️ ${t('Cards on Tree', 'Thiệp trên cây')} (${tree.cards.length})`], ['types', `🗂️ ${t('Card Types', 'Loại thiệp')}`]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="card-management" aria-selected={tab === id}
              className={`btn min-w-0 flex-1 !px-2 text-xs ${tab === id ? 'btn-on' : ''}`} onClick={() => onTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="card-management" aria-labelledby={`tab-${tab}`}>
          {tab === 'cards'
            ? <CardsOnTree selectedId={selectedId} onSelect={onSelect} onEdit={onEdit} onAdd={onAdd} />
            : <CardTypeManager />}
        </div>
      </div>

      <Section open title={t('✨ Templates', '✨ Mẫu nhanh')}>
        <TemplateGallery onApply={applyStyle} onCreate={(tpl) => void askCreate(tpl)} />
        {saveFailed && <p role="alert" className="text-xs text-rose-300">{t('Could not save your current tree, so nothing was replaced.', 'Không lưu được cây hiện tại nên chưa thay thế gì cả.')}</p>}
      </Section>

      <Section title={t('💞 Names', '💞 Tên cây & hai đứa')}>
        <label className="block"><span className="label">{t('Tree name', 'Tên cây')}</span>
          <input className="input" maxLength={60} value={tree.title} onChange={(e) => patch({ title: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">{t('From (builder)', 'Người làm')}</span>
            <input className="input" maxLength={40} value={tree.fromName} onChange={(e) => patch({ fromName: e.target.value })} /></label>
          <label><span className="label">{t('For', 'Tặng cho')}</span>
            <input className="input" maxLength={40} value={tree.forName} onChange={(e) => patch({ forName: e.target.value })} /></label>
        </div>
      </Section>

      <Section title={t('🎨 Lights & decorations', '🎨 Cây đèn & trang trí')}>
        <Choices label={t('Tree kind', 'Kiểu cây')} value={tree.archetype} onChange={(archetype) => { if (archetype === tree.archetype) return; patch({ archetype }); closeGifts(); }}
          options={ARCHETYPE_IDS.map((id) => ({ value: id, label: `${ARCHETYPES[id].icon} ${t(ARCHETYPES[id].en, ARCHETYPES[id].vi)}` }))} />
        {tree.archetype === 'classic_pine' && (
          <Choices label={t('Silhouette', 'Dáng cây')} value={tree.style} onChange={(style) => patch({ style })}
            options={[{ value: 'pine', label: t('Pine', 'Thông') }, { value: 'frosted', label: t('Frosted', 'Phủ tuyết') }, { value: 'wood', label: t('Wood branch', 'Cành gỗ') }, { value: 'slim', label: t('Slim', 'Thon') }, { value: 'tiered', label: t('Tiered', 'Nhiều tầng') }]} />
        )}
        <div className="space-y-2">
          <span className="label">{t('Foliage / base tone', 'Màu lá / tông cây')}</span>
          <div className="flex flex-wrap gap-2">
            {FOLIAGE_PRESETS.map((c) => (
              <button type="button" key={c} aria-pressed={(custom.foliage ?? '') === c} onClick={() => (c ? setColor('foliage')(c) : preset('foliage'))}
                className={`btn !p-1.5 ${(custom.foliage ?? '') === c ? 'btn-on' : ''}`} aria-label={c ? `${t('Foliage', 'Màu lá')} ${c}` : t('Natural foliage', 'Màu lá tự nhiên')}>
                <i className="h-4 w-4 rounded-full" style={{ background: c || foliageColor({ style: tree.style, archetype: tree.archetype }) }} />
              </button>
            ))}
          </div>
          <ColorControl label={t('Foliage / base tone', 'Màu lá / tông cây')} value={foliageColor(tree)} onChange={setColor('foliage')} />
        </div>

        <div className="space-y-2">
          <Choices label={t('Fairy lights', 'Đèn nhấp nháy')} value={custom.lights ? '' : tree.lights} onChange={(v) => preset('lights', { lights: v as Tree['lights'] })}
            options={[{ value: 'warm', label: t('Golden', 'Vàng ấm') }, { value: 'amber', label: t('Amber', 'Hổ phách') }, { value: 'multi', label: t('Rainbow', 'Nhiều màu') }, { value: 'ice', label: t('Blue glow', 'Xanh băng') }, { value: 'rose', label: t('Rose', 'Hồng') }, { value: 'tealrose', label: t('Teal & rose', 'Ngọc & hồng') }]} />
          <ColorControl label={t('Light glow color', 'Màu đèn')} value={lightColors(tree)[0]} onChange={setColor('lights')} />
        </div>

        <div className="space-y-2">
          <Choices label={t('Ornament palette', 'Tông màu trang trí')} value={custom.ornaments ? '' : tree.palette} onChange={(v) => preset('ornaments', { palette: v as Tree['palette'] })}
            options={(Object.keys(PALETTES) as Tree['palette'][]).map((k) => ({
              value: k as string,
              label: <span className="flex items-center gap-1" title={k}>{PALETTES[k].map((c) => <i key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />)}<span className="sr-only">{k}</span></span>,
            }))} />
          <ColorControl label={t('Accent color', 'Màu nhấn')} value={ornamentColors(tree)[0]} onChange={setColor('ornaments')} />
        </div>

        <Choices label={t('Tree topper', 'Đỉnh cây')} value={tree.topper} onChange={(topper) => patch({ topper })}
          options={TOPPERS.map((x) => ({ value: x.id, label: <span className="flex items-center gap-1"><TopperIcon kind={x.id} className="h-5 w-5 text-amber-300" /><span className="text-xs">{t(x.en, x.vi)}</span></span> }))} />
        <fieldset>
          <legend className="label">{t('Ornaments & props', 'Đồ trang trí')}</legend>
          <div className="flex flex-wrap gap-2">
            {DECOR.map((d) => {
              const on = tree.decor.includes(d);
              return (
                <button key={d} className={`btn ${on ? 'btn-on' : ''}`} aria-pressed={on} onClick={() => patch({ decor: on ? tree.decor.filter((x) => x !== d) : [...tree.decor, d] })}>
                  {decorLabel[d]}
                </button>
              );
            })}
          </div>
        </fieldset>
      </Section>

      <Section open={giftSlot !== null} title={t('🎁 Gift box surprises', '🎁 Bất ngờ trong hộp quà')}>
        <GiftEditor slot={giftSlot ?? 0} onSlot={onGiftSlot} onPreview={onGiftPreview} />
      </Section>

      <Section title={t('⭐ Finale', '⭐ Lời kết')}>
        <label className="block"><span className="label">{t('Message behind the topper', 'Lời nhắn sau đỉnh cây')}</span>
          <textarea className="input min-h-20" maxLength={2000} value={tree.finaleMessage} onChange={(e) => patch({ finaleMessage: e.target.value })} />
        </label>
      </Section>

      {/* outside the panel, whose backdrop blur would trap a fixed dialog */}
      {pending && createPortal(
        <UnsavedDialog onSave={() => void saveAndCreate(pending)} onCancel={() => setPending(null)} />,
        document.body,
      )}
    </div>
  );
}
