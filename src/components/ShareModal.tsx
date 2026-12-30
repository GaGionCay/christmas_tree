import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { COMFORTABLE_LINK, MAX_LINK_DATA, encodeTree } from '../lib/share';
import { remote, treeStorage } from '../services/treeStorageService';
import { Modal } from './ui';
import LiveLink from './LiveLink';
import { liveEnabled } from '../services/liveShare';
import { TREE_FILE_FEATURES } from '../data/settings';

export default function ShareModal({ onClose }: { onClose: () => void }) {
  const { t, tree, setTree } = useStore();
  const [link, setLink] = useState<{ of: typeof tree; url: string; code: string; resized: number; dropped: number } | null>(null);
  const [cloud, setCloud] = useState('');
  const [status, setStatus] = useState('');

  // a shared tree is worth keeping when something else is opened later
  useEffect(() => setTree((x) => x), [setTree]);

  useEffect(() => {
    let live = true;
    setCloud('');
    void encodeTree(tree).then(({ data, resized, droppedMedia }) => {
      if (live) setLink({ of: tree, url: `${location.origin}${location.pathname}#tree=${data}`, code: data, resized, dropped: droppedMedia });
    }, () => { if (live) setStatus(TREE_FILE_FEATURES.json
        ? t('Could not make a link. Save the tree, then send its JSON file from My Trees.', 'Không tạo được link. Hãy lưu cây, rồi gửi file JSON từ Cây đã lưu.')
        : t('Could not make a link. Remove some photos and try again.', 'Không tạo được link. Hãy bớt vài ảnh rồi thử lại.')); });
    return () => { live = false; };
  }, [tree]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setStatus(t('Copied.', 'Đã chép.')); }
    catch { setStatus(t('Could not copy; select the text and copy it.', 'Không chép được; hãy bôi đen rồi chép.')); }
  };
  const drafts = tree.cards.filter((c) => c.placeholder).length;
  /** Shrinking photos takes a moment; an outdated link must not be copied meanwhile. */
  const stale = !!link && link.of !== tree;
  const tooBig = !!link && link.code.length > MAX_LINK_DATA;
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);

  return (
    <Modal label={t('Create & Share Tree', 'Tạo & chia sẻ cây')} onClose={onClose}>
      <div className="space-y-4">
        <h2 className="pr-10 font-serif text-xl font-bold">🎁 {t('Create & Share Tree', 'Tạo & chia sẻ cây')}</h2>
        <label className="block"><span className="label">{t('A note they see first (optional)', 'Lời nhắn hiện đầu tiên (không bắt buộc)')}</span>
          <textarea className="input min-h-16" maxLength={200} value={tree.note ?? ''} onChange={(e) => setTree((x) => ({ ...x, note: e.target.value || undefined }))} />
        </label>
        {drafts > 0 && <p className="text-sm text-amber-200">⚠️ {t(`${drafts} sample card(s) are still unedited.`, `Còn ${drafts} thiệp gợi ý chưa sửa.`)}</p>}
        {(!link || stale) && <p className="animate-pulse text-sm text-slate-400">{t('Preparing the link…', 'Đang chuẩn bị link…')}</p>}
        {liveEnabled() && <LiveLink />}
        {link && !tooBig && (
          <div className="space-y-2">
            <label className="block"><span className="label">{liveEnabled() ? t('Snapshot link (never updates)', 'Link bản chụp (không tự cập nhật)') : t('Link', 'Link')}</span>
              <input readOnly className="input" aria-label="Link" value={link.url} onFocus={(e) => e.target.select()} /></label>
            <div className="flex gap-2">
              <button className="btn btn-gold flex-1" disabled={stale} onClick={() => void copy(link.url)}>🔗 {t('Copy link', 'Chép link')}</button>
              <button className="btn" disabled={stale} onClick={() => void copy(link.code)}>{t('Copy code', 'Chép mã')}</button>
            </div>
          </div>
        )}
        {link && (link.dropped > 0 || link.resized > 0 || tooBig || link.url.length > COMFORTABLE_LINK || local) && (
          <ul className="space-y-1 rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-xs text-amber-100">
            {tooBig && <li>{TREE_FILE_FEATURES.json
              ? t('This tree is too large for a link. Save it, then send its JSON file from My Trees.', 'Cây quá lớn để tạo link. Hãy lưu cây, rồi gửi file JSON từ Cây đã lưu.')
              : liveEnabled()
                ? t('This tree is too large for a link. Use the live link above.', 'Cây quá lớn để tạo link. Hãy dùng link trực tiếp ở trên.')
                : t('This tree is too large for a link. Remove some photos or cards and try again.', 'Cây quá lớn để tạo link. Hãy bớt vài ảnh hoặc thiệp rồi thử lại.')}</li>}
            {link.resized > 0 && <li>{TREE_FILE_FEATURES.json
              ? t(`${link.resized} photo(s) were made smaller to fit in the link. A JSON file saved from My Trees keeps full resolution.`, `${link.resized} ảnh đã được thu nhỏ để vừa link. File JSON xuất từ Cây đã lưu giữ nguyên độ phân giải.`)
              : t(`${link.resized} photo(s) were made smaller to fit in the link.`, `${link.resized} ảnh đã được thu nhỏ để vừa link.`)}</li>}
            {link.dropped > 0 && <li><strong>{t(`${link.dropped} photo(s) could not fit in the link: links have a size limit${remote ? '' : ' and no photo storage is set up'}. The recipient will see a notice instead. `, `${link.dropped} ảnh không nhét vừa link: link có giới hạn dung lượng${remote ? '' : ' và chưa cấu hình nơi lưu ảnh'}. Người nhận sẽ thấy thông báo thay cho ảnh. `)}{remote ? t('Use the short link below.', 'Hãy dùng link ngắn bên dưới.')
              : TREE_FILE_FEATURES.json ? t('Save the tree and send its JSON file from My Trees to keep them in full resolution.', 'Hãy lưu cây rồi gửi file JSON từ Cây đã lưu để giữ ảnh đúng độ phân giải.')
              : liveEnabled() ? t('Use the live link above, or remove some photos.', 'Hãy dùng link trực tiếp ở trên, hoặc bớt vài ảnh.')
              : t('Remove some photos so the rest fit.', 'Hãy bớt vài ảnh để số còn lại vừa link.')}</strong></li>}
            {!tooBig && link.url.length > COMFORTABLE_LINK && <li>{TREE_FILE_FEATURES.json
              ? t('This link is very long and some chat apps may cut it. If it does not open, save the tree and send its JSON file from My Trees.', 'Link rất dài, một số ứng dụng chat có thể cắt mất. Nếu không mở được, hãy lưu cây rồi gửi file JSON từ Cây đã lưu.')
              : liveEnabled()
                ? t('This link is very long and some chat apps may cut it. If it does not open, use the live link above.', 'Link rất dài, một số ứng dụng chat có thể cắt mất. Nếu không mở được, hãy dùng link trực tiếp ở trên.')
                : t('This link is very long and some chat apps may cut it. If it does not open, remove some photos and copy the new link.', 'Link rất dài, một số ứng dụng chat có thể cắt mất. Nếu không mở được, hãy bớt vài ảnh rồi chép link mới.')}</li>}
            {local && <li>{t('This address only works on your own network. Deploy the app before sending links.', 'Địa chỉ này chỉ dùng được trong mạng của bạn. Hãy đưa app lên mạng trước khi gửi link.')}</li>}
          </ul>
        )}
        {remote && (
          <div className="space-y-2">
            <button className="btn w-full" onClick={async () => {
              setStatus(t('Uploading…', 'Đang tải lên…'));
              try { setCloud(`${location.origin}${location.pathname}#share=${await treeStorage.publish(tree)}`); setStatus(''); }
              catch (e) { setStatus((e as Error).message); }
            }}>☁️ {t('Short link with all photos', 'Link ngắn kèm đủ ảnh')}</button>
            {cloud && <div className="flex gap-2"><input readOnly className="input" aria-label="Cloud link" value={cloud} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => void copy(cloud)}>{t('Copy', 'Chép')}</button></div>}
          </div>
        )}
        <p role="status" className="text-sm text-amber-200">{status}</p>
      </div>
    </Modal>
  );
}
