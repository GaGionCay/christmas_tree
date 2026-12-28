import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { COMFORTABLE_LINK, MAX_LINK_DATA, encodeTree } from '../lib/share';
import { remote, treeStorage } from '../services/treeStorageService';
import { Choices, Modal } from './ui';
import { downloadTree } from './LibraryPanel';
import LiveLink from './LiveLink';
import { liveEnabled } from '../services/liveShare';

export default function ShareModal({ onClose }: { onClose: () => void }) {
  const { t, tree, setTree, saveToLibrary } = useStore();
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
    }, () => { if (live) setStatus(t('Could not make a link. Send the JSON file.', 'Không tạo được link. Hãy gửi file JSON.')); });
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
        <Choices label={t('The recipient can', 'Người nhận được phép')} value={tree.editMode} onChange={(editMode) => setTree((x) => ({ ...x, editMode }))}
          options={[{ value: 'view', label: t('👀 View & open', '👀 Xem & mở thiệp') }, { value: 'collaborative', label: t('✍️ Also edit', '✍️ Cùng chỉnh sửa') }]} />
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
            {tooBig && <li>{t('This tree is too large for a link. Send the JSON file.', 'Cây quá lớn để tạo link. Hãy gửi file JSON.')}</li>}
            {link.resized > 0 && <li>{t(`${link.resized} photo(s) were made smaller to fit in the link. The JSON file keeps full resolution.`, `${link.resized} ảnh đã được thu nhỏ để vừa link. File JSON giữ nguyên độ phân giải.`)}</li>}
            {link.dropped > 0 && <li><strong>{t(`${link.dropped} photo(s) could not fit in the link: links have a size limit${remote ? '' : ' and no photo storage is set up'}. The recipient will see a notice instead. `, `${link.dropped} ảnh không nhét vừa link: link có giới hạn dung lượng${remote ? '' : ' và chưa cấu hình nơi lưu ảnh'}. Người nhận sẽ thấy thông báo thay cho ảnh. `)}{remote ? t('Use the short link below.', 'Hãy dùng link ngắn bên dưới.') : t('Send the JSON file to keep them in full resolution.', 'Hãy gửi file JSON để giữ ảnh đúng độ phân giải.')}</strong></li>}
            {!tooBig && link.url.length > COMFORTABLE_LINK && <li>{t('This link is very long and some chat apps may cut it. If it does not open, send the JSON file.', 'Link rất dài, một số ứng dụng chat có thể cắt mất. Nếu không mở được, hãy gửi file JSON.')}</li>}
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
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => downloadTree(tree)}>⬇ {t('JSON (everything)', 'File JSON (đầy đủ)')}</button>
          <button className="btn" onClick={() => void saveToLibrary().then(
            ({ live }) => setStatus(live === 'failed'
              ? t('Saved to My Trees, but the live link was not updated.', 'Đã lưu vào Cây đã lưu, nhưng link trực tiếp chưa cập nhật.')
              : t('Saved to My Trees.', 'Đã lưu vào Cây đã lưu.')),
            () => setStatus(t('Could not save: storage is full or blocked.', 'Không lưu được: bộ nhớ đầy hoặc bị chặn.')))}>💾 {t('Save to My Trees', 'Lưu vào Cây đã lưu')}</button>
        </div>
        <p role="status" className="text-sm text-amber-200">{status}</p>
      </div>
    </Modal>
  );
}
