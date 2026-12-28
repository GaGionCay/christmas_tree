import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { readLive } from '../lib/liveKeys';
import { createLive, flushLive, liveUrl, scheduleLive, stopLive, subscribeSync, syncStatus } from '../services/liveShare';
import LiveStatus from './LiveStatus';

/** The Share dialog's link that stays the same while the tree behind it changes. */
export default function LiveLink() {
  const { t, tree, myTree } = useStore();
  const latest = useRef(myTree);
  latest.current = myTree;
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  // opening this window means "share what I see": anything still waiting goes now
  useEffect(() => { void flushLive(tree.id); }, [tree.id]);
  // the link disappears from here if the server says it is gone
  useSyncExternalStore(subscribeSync, () => syncStatus(tree.id));
  const id = readLive().own[tree.id]?.id;

  const run = async (fn: () => Promise<void>, failed: string) => {
    setBusy(true);
    setStatus('');
    try { await fn(); }
    catch (e) { console.warn(e); setStatus(failed); }
    finally { setBusy(false); }
  };
  const create = () => run(async () => {
    const made = await createLive(myTree);
    scheduleLive(latest.current); // edited while it was uploading
    if (made.dropped) setStatus(t(`${made.dropped} photo(s) were too large to share.`, `${made.dropped} ảnh quá lớn nên không chia sẻ được.`));
  }, t('Could not create the live link. Check the connection and try again.', 'Không tạo được link trực tiếp. Kiểm tra mạng rồi thử lại.'));
  const stop = () => {
    if (!confirm(t('Stop sharing? The link stops working. People who already opened it keep their last copy.', 'Ngừng chia sẻ? Link sẽ không dùng được nữa. Ai đã mở vẫn giữ bản cuối cùng.'))) return;
    void run(() => stopLive(tree.id), t('Could not stop sharing. Check the connection and try again.', 'Không ngừng chia sẻ được. Kiểm tra mạng rồi thử lại.'));
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setStatus(t('Copied.', 'Đã chép.')); }
    catch { setStatus(t('Could not copy; select the text and copy it.', 'Không chép được; hãy bôi đen rồi chép.')); }
  };

  return (
    <section aria-label={t('Live link', 'Link trực tiếp')} className="space-y-2 rounded-xl border border-emerald-300/30 bg-emerald-400/5 p-3">
      <span className="label">🔄 {t('Live link', 'Link trực tiếp')}</span>
      <p className="text-xs text-slate-300">
        {t('One link that follows your changes: they are sent by themselves a moment after you make them. The tree, photos included, is stored online.',
          'Một link luôn theo bản mới nhất: thay đổi được tự gửi ngay sau khi bạn sửa. Cây, kể cả ảnh, được lưu trên mạng.')}
      </p>
      {id ? (
        <>
          <input readOnly className="input" aria-label={t('Live link address', 'Địa chỉ link trực tiếp')} value={liveUrl(id)} onFocus={(e) => e.target.select()} />
          <div className="flex gap-2">
            <button type="button" className="btn btn-gold flex-1" onClick={() => void copy(liveUrl(id))}>🔗 {t('Copy live link', 'Chép link trực tiếp')}</button>
            <button type="button" className="btn" disabled={busy} onClick={stop}>{t('Stop sharing', 'Ngừng chia sẻ')}</button>
          </div>
          <LiveStatus treeId={tree.id} />
        </>
      ) : (
        <button type="button" className="btn w-full" disabled={busy} onClick={() => void create()}>
          {busy ? t('Uploading…', 'Đang tải lên…') : t('Create live link', 'Tạo link trực tiếp')}
        </button>
      )}
      {!id && <LiveStatus treeId={tree.id} />}
      {status && <p role="status" className="text-xs text-amber-200">{status}</p>}
    </section>
  );
}
