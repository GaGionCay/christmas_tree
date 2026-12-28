import { useStore } from '../store';

/** My Tree before there is a tree of your own, as for someone who arrived through a gift link. */
export default function MyTreeEmpty({ onNew, onTemplates }: { onNew: () => void; onTemplates: () => void }) {
  const { t } = useStore();
  return (
    <div className="absolute inset-0 flex overflow-y-auto pb-[calc(1rem+var(--sab))] pl-[calc(1rem+var(--sal))] pr-[calc(1rem+var(--sar))] pt-4">
      <div className="glass pop m-auto w-full max-w-md space-y-4 rounded-3xl !border-amber-300/40 p-6 text-center">
        <div aria-hidden className="text-6xl">🎄</div>
        <h2 className="font-serif text-2xl font-bold text-amber-200">{t('No tree of your own yet', 'Bạn chưa có cây của mình')}</h2>
        <p className="text-sm text-slate-300">{t('Start one from scratch, or pick a theme to begin with.', 'Tự trang trí từ đầu, hoặc chọn một mẫu có sẵn để bắt đầu.')}</p>
        <button className="btn btn-gold w-full" onClick={onNew}>＋ {t('New Tree', 'Tạo cây mới')}</button>
        <button className="btn w-full" onClick={onTemplates}>✨ {t('Browse Templates', 'Xem các mẫu')}</button>
      </div>
    </div>
  );
}
