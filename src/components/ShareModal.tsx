import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { COMFORTABLE_LINK, MAX_LINK_DATA, encodeTree } from '../lib/share';
import { remote, treeStorage } from '../services/treeStorageService';
import { Choices, Modal } from './ui';
import { downloadTree } from './LibraryPanel';

export default function ShareModal({ onClose }: { onClose: () => void }) {
  const { t, tree, setTree, saveToLibrary } = useStore();
  const [link, setLink] = useState<{ url: string; code: string; dropped: number; voices: number } | null>(null);
  const [cloud, setCloud] = useState('');
  const [status, setStatus] = useState('');

  // a shared tree is worth keeping when something else is opened later
  useEffect(() => setTree((x) => x), [setTree]);

  useEffect(() => {
    let live = true;
    setCloud('');
    void encodeTree(tree).then(({ data, droppedMedia, droppedAudio }) => {
      if (live) setLink({ url: `${location.origin}${location.pathname}#tree=${data}`, code: data, dropped: droppedMedia, voices: droppedAudio });
    });
    return () => { live = false; };
  }, [tree]);

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setStatus(t('Copied.', 'Đã chép.')); }
    catch { setStatus(t('Could not copy; select the text and copy it.', 'Không chép được; hãy bôi đen rồi chép.')); }
  };
  const drafts = tree.cards.filter((c) => c.placeholder).length;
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
        {link && !tooBig && (
          <div className="space-y-2">
            <label className="block"><span className="label">{t('Link', 'Link')}</span>
              <input readOnly className="input" aria-label="Link" value={link.url} onFocus={(e) => e.target.select()} /></label>
            <div className="flex gap-2">
              <button className="btn btn-gold flex-1" onClick={() => void copy(link.url)}>🔗 {t('Copy link', 'Chép link')}</button>
              <button className="btn" onClick={() => void copy(link.code)}>{t('Copy code', 'Chép mã')}</button>
            </div>
          </div>
        )}
        {link && (link.dropped > 0 || tooBig || link.url.length > COMFORTABLE_LINK || local) && (
          <ul className="space-y-1 rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-xs text-amber-100">
            {tooBig && <li>{t('This tree is too large for a link. Send the JSON file.', 'Cây quá lớn để tạo link. Hãy gửi file JSON.')}</li>}
            {link.dropped > 0 && <li>{t(`The link leaves out ${link.dropped} uploaded photo/audio file(s). Send the JSON file to keep them.`, `Link không chứa ${link.dropped} ảnh/âm thanh tải lên. Gửi file JSON để giữ đủ.`)}</li>}
            {link.voices > 0 && <li><strong>{t(`${link.voices} voice note(s) will NOT play from this link.`, `${link.voices} lời nhắn thoại sẽ KHÔNG nghe được qua link này.`)}</strong></li>}
            {!tooBig && link.url.length > COMFORTABLE_LINK && <li>{t('This link is very long and some chat apps may cut it.', 'Link rất dài, một số ứng dụng chat có thể cắt mất.')}</li>}
            {local && <li>{t('This address only works on your own network. Deploy the app before sending links.', 'Địa chỉ này chỉ dùng được trong mạng của bạn. Hãy đưa app lên mạng trước khi gửi link.')}</li>}
          </ul>
        )}
        {remote && (
          <div className="space-y-2">
            <button className="btn w-full" onClick={async () => {
              setStatus(t('Uploading…', 'Đang tải lên…'));
              try { setCloud(`${location.origin}${location.pathname}#share=${await treeStorage.publish(tree)}`); setStatus(''); }
              catch (e) { setStatus((e as Error).message); }
            }}>☁️ {t('Short link with all photos & audio', 'Link ngắn kèm đủ ảnh & âm thanh')}</button>
            {cloud && <div className="flex gap-2"><input readOnly className="input" aria-label="Cloud link" value={cloud} onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => void copy(cloud)}>{t('Copy', 'Chép')}</button></div>}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" onClick={() => downloadTree(tree)}>⬇ {t('JSON (everything)', 'File JSON (đầy đủ)')}</button>
          <button className="btn" onClick={() => void saveToLibrary().then(
            () => setStatus(t('Saved to My Trees.', 'Đã lưu vào Cây đã lưu.')),
            () => setStatus(t('Could not save: storage is full or blocked.', 'Không lưu được: bộ nhớ đầy hoặc bị chặn.')))}>💾 {t('Save to My Trees', 'Lưu vào Cây đã lưu')}</button>
        </div>
        <p role="status" className="text-sm text-amber-200">{status}</p>
      </div>
    </Modal>
  );
}
