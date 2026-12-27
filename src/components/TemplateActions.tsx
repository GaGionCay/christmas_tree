import { useStore } from '../store';

/** The two things a template can do, spelled out. */
export default function TemplateActions({ onApply, onCreate, adds = 0, gifts = 0 }: {
  onApply: () => void;
  onCreate: () => void;
  /** How many cards of its own the template hangs when applied. */
  adds?: number;
  /** How many gift boxes it puts under the tree. */
  gifts?: number;
}) {
  const { t } = useStore();
  return (
    <div className="grid grid-cols-1 gap-2">
      <button type="button" className="btn btn-gold" onClick={onApply}>🎨 {t('Apply style to current tree', 'Áp dụng lên cây hiện tại')}</button>
      <button type="button" className="btn" onClick={onCreate}>🌱 {t('Create new tree from template', 'Tạo cây mới từ mẫu này')}</button>
      <p className="text-xs text-slate-400">
        {adds
          ? t(`Apply keeps every card and adds ${adds} themed card(s). A new tree starts with them.`, `Áp dụng giữ nguyên mọi thiệp và treo thêm ${adds} thiệp theo chủ đề. Cây mới bắt đầu với các thiệp này.`)
          : t('Apply keeps every card. A new tree starts with the sample cards.', 'Áp dụng giữ nguyên mọi thiệp. Cây mới bắt đầu với thiệp gợi ý.')}
        {gifts > 0 && ` ${t(`Gift boxes go under the tree; boxes you customised stay as they are.`, `Hộp quà được đặt dưới cây; hộp bạn đã tự chỉnh vẫn giữ nguyên.`)}`}
      </p>
    </div>
  );
}
