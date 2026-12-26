import { useStore } from '../store';

/** The two things a template can do, spelled out. */
export default function TemplateActions({ onApply, onCreate }: { onApply: () => void; onCreate: () => void }) {
  const { t } = useStore();
  return (
    <div className="grid grid-cols-1 gap-2">
      <button type="button" className="btn btn-gold" onClick={onApply}>🎨 {t('Apply style to current tree', 'Áp dụng lên cây hiện tại')}</button>
      <button type="button" className="btn" onClick={onCreate}>🌱 {t('Create new tree from template', 'Tạo cây mới từ mẫu này')}</button>
      <p className="text-xs text-slate-400">
        {t('Apply keeps every card. A new tree starts with the sample cards.', 'Áp dụng giữ nguyên mọi thiệp. Cây mới bắt đầu với thiệp gợi ý.')}
      </p>
    </div>
  );
}
