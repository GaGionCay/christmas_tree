import { useRef, useState } from 'react';
import { useStore } from '../store';
import { readLive } from '../lib/liveKeys';
import { BackupError, backupSize, parseBackup, type Backup, type RestoreMode } from '../lib/backup';
import { download } from '../lib/media';
import { seedTree } from '../data/seed';
import { SETTINGS_FEATURES } from '../data/settings';

/** Accents are optional: not every keyboard can type "XÓA". */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase();

export default function BackupPanel() {
  const { t, lang, canEdit, mineEmpty, openTree, resetProgress, exportBackup, restoreBackup, resetData } = useStore();
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Backup | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [typed, setTyped] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const word = t('DELETE', 'XÓA');

  const say = (text: string, error = false) => setStatus({ text, error });
  const cancel = () => { setPicked(null); setReplacing(false); setResetting(false); setTyped(''); };
  const run = async (fn: () => Promise<void>, failed: string) => {
    setBusy(true);
    setStatus(null);
    try { await fn(); }
    catch { say(failed, true); }
    finally { setBusy(false); }
  };

  const save = () => run(async () => {
    const { backup, unreadable } = await exportBackup();
    const day = backup.exportedAt.slice(0, 10);
    download(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `merryconnect-backup-${day}.json`);
    const n = backupSize(backup);
    const skipped = unreadable
      ? t(` ${unreadable} damaged tree(s) could not be included.`, ` Có ${unreadable} cây bị hỏng không đưa vào được.`)
      : '';
    say(t(
      `Backup of ${n} tree(s) created. On iPhone or iPad, tap Download when asked, then look in Files → Downloads.`,
      `Đã tạo bản sao lưu gồm ${n} cây. Trên iPhone hoặc iPad, hãy chọn Tải về khi được hỏi, rồi xem trong Tệp → Tải về.`,
    ) + skipped, !!unreadable);
  }, t('Could not create the backup: browser storage failed, or there is not enough memory.', 'Không tạo được bản sao lưu: lỗi bộ nhớ trình duyệt hoặc không đủ bộ nhớ.'));

  const pick = async (f: File) => {
    cancel();
    setStatus(null);
    try { setPicked(parseBackup(await f.text())); }
    catch (e) {
      const why = {
        json: t('the file is not valid JSON.', 'file không phải JSON hợp lệ.'),
        'not-backup': t('this is not a MerryConnect backup.', 'đây không phải bản sao lưu MerryConnect.'),
        newer: t('it was made with a newer version of MerryConnect.', 'file được tạo bằng phiên bản MerryConnect mới hơn.'),
        tree: t('a tree inside it is damaged.', 'có một cây trong file bị hỏng.'),
      }[e instanceof BackupError ? e.code : 'json'];
      say(`${t('Could not import: ', 'Không nhập được: ')}${why} ${t('Nothing was changed.', 'Dữ liệu hiện tại vẫn giữ nguyên.')}`, true);
    }
  };

  const restore = (mode: RestoreMode) => run(async () => {
    const { added, copied } = await restoreBackup(picked!, mode);
    cancel();
    if (mode === 'replace') say(t(`Restored: ${added} saved tree(s) from the backup.`, `Đã khôi phục ${added} cây từ bản sao lưu.`));
    else if (!added && !copied) say(t('Everything in this backup is already here.', 'Mọi cây trong bản sao lưu đã có sẵn.'));
    else say(t(`Added ${added} tree(s) and ${copied} copy(ies) of trees that differ. Find them in My Trees.`, `Đã thêm ${added} cây và ${copied} bản sao của cây khác nội dung. Xem trong Cây đã lưu.`));
  }, t('Could not restore: storage is full or blocked. Nothing was changed.', 'Không khôi phục được: bộ nhớ đầy hoặc bị chặn. Dữ liệu vẫn giữ nguyên.'));

  const reset = () => run(async () => {
    await resetData();
    cancel();
    say(t('All trees on this device were deleted.', 'Đã xóa toàn bộ cây trên thiết bị này.'));
  }, t('Could not reset: browser storage is blocked. Nothing was changed.', 'Không đặt lại được: bộ nhớ trình duyệt bị chặn. Dữ liệu vẫn giữ nguyên.'));

  const openSample = () => run(async () => {
    cancel();
    // the tree on screen is kept in My Trees first
    if (!(await openTree(seedTree(lang), 'mine'))) throw new Error('not kept');
    say(t('The sample tree is open.', 'Đã mở cây mẫu.'));
  }, t('Could not save your current tree, so nothing was replaced.', 'Không lưu được cây hiện tại nên chưa thay thế gì cả.'));

  const forgetOpened = () => {
    if (!confirm(t('Forget which cards and gift boxes were opened, and the replies?', 'Xóa trạng thái đã mở của thiệp và hộp quà, cùng các câu trả lời?'))) return;
    resetProgress();
    say(t('Cards and gift boxes are unopened again.', 'Thiệp và hộp quà đã trở lại chưa mở.'));
  };

  return (
    <div className="space-y-3">
      {SETTINGS_FEATURES.backup && (
        <>
          <p className="text-xs text-slate-400">
            {t(
              'Your trees are stored only in this browser. Safari can clear the data of a site you have not visited for a while, so keep a JSON copy.',
              'Cây của bạn chỉ lưu trong trình duyệt này. Safari có thể xóa dữ liệu của trang lâu không truy cập, nên hãy giữ một bản JSON.',
            )}
          </p>
          {Object.keys(readLive().own).length > 0 && (
            <p className="text-xs text-amber-200">{t('A backup holds the edit keys of your live links: anyone with the file can change them.', 'Bản sao lưu có chứa khóa sửa link trực tiếp: ai có file đều sửa được link.')}</p>
          )}
          <button type="button" className="btn w-full" disabled={busy} onClick={() => void save()}>⬇ {t('Export Backup (JSON)', 'Xuất bản sao lưu (JSON)')}</button>
          <button type="button" className="btn w-full" disabled={busy} onClick={() => file.current?.click()}>⬆ {t('Import / Restore Backup (JSON)', 'Nhập / Khôi phục bản sao lưu (JSON)')}</button>
          <input ref={file} type="file" accept="application/json,.json" hidden data-testid="backup-file" onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }} />

          {picked && (
            <div role="group" aria-label={t('Restore backup', 'Khôi phục bản sao lưu')} className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-sm">
                {t(`This file holds ${backupSize(picked)} tree(s)`, `File này có ${backupSize(picked)} cây`)}
                {picked.exportedAt && `, ${t('saved', 'sao lưu ngày')} ${new Date(picked.exportedAt).toLocaleDateString(lang)}`}.
              </p>
              {replacing ? (
                <>
                  <p className="text-sm text-rose-300">{t('Every tree, draft and opened card on this device will be replaced by this file.', 'Mọi cây, bản nháp và trạng thái mở thiệp trên thiết bị này sẽ được thay bằng file này.')}</p>
                  <button type="button" className="btn w-full !border-rose-400/60 !text-rose-200" disabled={busy} onClick={() => void restore('replace')}>{t('Yes, replace everything', 'Đồng ý, thay thế toàn bộ')}</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-gold w-full" disabled={busy} onClick={() => void restore('merge')}>{t('Add to my trees', 'Thêm vào cây hiện có')}</button>
                  <button type="button" className="btn w-full" disabled={busy} onClick={() => setReplacing(true)}>{t('Replace my trees…', 'Thay thế cây hiện có…')}</button>
                </>
              )}
              <button type="button" className="btn w-full" disabled={busy} onClick={cancel}>{t('Cancel', 'Hủy')}</button>
            </div>
          )}
        </>
      )}

      {/* these act on your own tree, so not on a received one */}
      {canEdit && !mineEmpty && (
        <>
          {SETTINGS_FEATURES.sampleTree && <button type="button" className="btn w-full" disabled={busy} onClick={() => void openSample()}>🎄 {t('Open the sample tree', 'Mở cây mẫu')}</button>}
          <button type="button" className="btn w-full" disabled={busy} onClick={forgetOpened}>↺ {t('Reset opened cards', 'Đặt lại trạng thái đã mở')}</button>
        </>
      )}

      {resetting ? (
        <form className="space-y-2 rounded-xl border border-rose-400/40 bg-rose-400/10 p-3" onSubmit={(e) => { e.preventDefault(); if (plain(typed) === plain(word)) void reset(); }}>
          <p className="text-sm">
            {SETTINGS_FEATURES.backup ? t(
              'This deletes all saved trees, received gifts, drafts and opened cards on this device. Language and music settings stay. Links already sent and cloud copies are not deleted. This cannot be undone without a backup.',
              'Thao tác này xóa mọi cây đã lưu, quà đã nhận, bản nháp và trạng thái mở thiệp trên thiết bị này. Ngôn ngữ và cài đặt nhạc được giữ lại. Link đã gửi và bản trên đám mây không bị xóa. Không thể hoàn tác nếu không có bản sao lưu.',
            ) : t(
              'This deletes all saved trees, received gifts, drafts and opened cards on this device. Language and music settings stay. Links already sent and cloud copies are not deleted. This cannot be undone.',
              'Thao tác này xóa mọi cây đã lưu, quà đã nhận, bản nháp và trạng thái mở thiệp trên thiết bị này. Ngôn ngữ và cài đặt nhạc được giữ lại. Link đã gửi và bản trên đám mây không bị xóa. Không thể hoàn tác.',
            )}
          </p>
          <label className="block">
            <span className="label">{t(`Type ${word} to confirm`, `Gõ ${word} để xác nhận`)}</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} />
          </label>
          <button className="btn w-full !border-rose-400/60 !text-rose-200" disabled={busy || plain(typed) !== plain(word)}>{t('Delete everything', 'Xóa toàn bộ')}</button>
          <button type="button" className="btn w-full" disabled={busy} onClick={cancel}>{t('Cancel', 'Hủy')}</button>
        </form>
      ) : (
        <button type="button" className="btn w-full !text-rose-300" disabled={busy} onClick={() => { cancel(); setStatus(null); setResetting(true); }}>🗑 {t('Reset Data…', 'Đặt lại dữ liệu…')}</button>
      )}

      {status && <p role={status.error ? 'alert' : 'status'} className={`text-sm ${status.error ? 'text-rose-300' : 'text-amber-200'}`}>{status.text}</p>}
    </div>
  );
}
