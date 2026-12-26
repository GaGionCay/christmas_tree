import { useStore } from '../store';
import { Modal } from './ui';

/** Asked before a tree with changes that are not in My Trees is replaced by a new one. */
export default function UnsavedDialog({ onSave, onDiscard, onCancel }: {
  onSave: () => void;
  /** Leave out to offer no way to drop the changes. */
  onDiscard?: () => void;
  onCancel: () => void;
}) {
  const { t, tree } = useStore();
  const label = t('Unsaved changes', 'Cây có thay đổi chưa lưu');
  return (
    <Modal label={label} onClose={onCancel}>
      <div className="space-y-3">
        <h2 className="pr-10 font-serif text-xl font-bold">{label}</h2>
        <p className="text-sm text-slate-300">
          {t(`“${tree.title}” has changes that are not in My Trees. Save it there before starting the new tree?`,
            `“${tree.title}” có thay đổi chưa có trong Cây đã lưu. Lưu lại trước khi tạo cây mới nhé?`)}
        </p>
        <button type="button" className="btn btn-gold w-full" onClick={onSave}>{t('Save and create', 'Lưu và tạo cây mới')}</button>
        {onDiscard && <button type="button" className="btn w-full" onClick={onDiscard}>{t('Create without saving (changes are lost)', 'Tạo mà không lưu (mất thay đổi)')}</button>}
        <button type="button" className="btn w-full" onClick={onCancel}>{t('Cancel', 'Hủy')}</button>
      </div>
    </Modal>
  );
}
