import { useId, useState } from 'react';
import { useStore } from '../store';
import type { Occasion } from '../types';

/** The two things a template can do, spelled out. */
export default function TemplateActions({ onApply, onCreate, cards = 0, adds = 0, gifts = 0, occasion }: {
  /** `replace`: the cards on the tree are to give way to the template's. */
  onApply: (replace: boolean) => void;
  onCreate: () => void;
  /** How many cards the template has. */
  cards?: number;
  /** How many of them it hangs next to the cards already there. */
  adds?: number;
  /** How many gift boxes it puts under the tree. */
  gifts?: number;
  /** The template's: at Tết the boxes are lì xì. */
  occasion?: Occasion;
}) {
  const { t, tree } = useStore();
  const name = useId();
  const [replace, setReplace] = useState(false);
  const old = tree.cards.length, types = tree.cardTypes.length;

  const apply = () => {
    // cards and their photos cannot be brought back
    if (replace && old > 0 && !confirm(t(`Delete the ${old} card(s) on this tree? This cannot be undone.`, `Xóa ${old} thiệp đang có trên cây? Không hoàn tác được.`))) return;
    onApply(replace);
    setReplace(false);
  };

  return (
    <div className="grid grid-cols-1 gap-2">
      <fieldset>
        <legend className="label">{t('Cards when applying', 'Thiệp khi áp dụng')}</legend>
        {([[false, t('Keep existing cards', 'Giữ thiệp hiện tại')], [true, t('Replace existing cards', 'Xóa thiệp cũ & dùng thiệp mới')]] as const).map(([value, label]) => (
          <label key={label} className="flex cursor-pointer items-center gap-2 py-1 text-sm pointer-coarse:min-h-11">
            <input type="radio" name={name} className="accent-amber-400" checked={replace === value} onChange={() => setReplace(value)} />
            {label}
          </label>
        ))}
      </fieldset>
      {replace && (old > 0 || types > 0) && (
        <p role="status" className="text-xs text-rose-300">
          {t(`⚠️ Removes ${old} card(s) and ${types} custom card type(s) from this tree, then hangs ${cards} from the template.`,
            `⚠️ Xóa ${old} thiệp và ${types} loại thiệp tự tạo trên cây, rồi treo ${cards} thiệp của mẫu.`)}
        </p>
      )}
      <button type="button" className="btn btn-gold" onClick={apply}>🎨 {t('Apply style to current tree', 'Áp dụng lên cây hiện tại')}</button>
      <button type="button" className="btn" onClick={onCreate}>🌱 {t('Create new tree from template', 'Tạo cây mới từ mẫu này')}</button>
      <p className="text-xs text-slate-400">
        {replace
          ? t(`Apply hangs only the template’s cards (${cards}).`, `Khi áp dụng, cây chỉ còn thiệp của mẫu (${cards}).`)
          : adds
          ? t(`Apply keeps every card and adds ${adds} themed card(s).`, `Áp dụng giữ nguyên mọi thiệp và treo thêm ${adds} thiệp theo chủ đề.`)
          : t('Apply keeps every card.', 'Áp dụng giữ nguyên mọi thiệp.')}
        {' '}
        {adds
          ? t('A new tree starts with the themed cards.', 'Cây mới bắt đầu với các thiệp này.')
          : t('A new tree starts with the sample cards.', 'Cây mới bắt đầu với thiệp gợi ý.')}
        {gifts > 0 && ` ${occasion === 'tet'
          ? t('Lì xì go under the tree; ones you customised stay as they are.', 'Lì xì được đặt dưới cây; bao bạn đã tự chỉnh vẫn giữ nguyên.')
          : t('Gift boxes go under the tree; boxes you customised stay as they are.', 'Hộp quà được đặt dưới cây; hộp bạn đã tự chỉnh vẫn giữ nguyên.')}`}
      </p>
    </div>
  );
}
