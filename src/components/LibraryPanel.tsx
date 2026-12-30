import { useCallback, useEffect, useState } from 'react';
import { useStore } from '../store';
import type { Tree } from '../types';
import { remote, treeStorage, type TreeMeta } from '../services/treeStorageService';
import { download } from '../lib/media';
import { uid } from '../lib/id';
import TreePreview from './TreePreview';
import TreeImport from './TreeImport';
import { TREE_FILE_FEATURES } from '../data/settings';

export const downloadTree = (tree: Tree) =>
  download(new Blob([JSON.stringify(tree)], { type: 'application/json' }), `merryconnect-${tree.id}.json`);

export default function LibraryPanel({ onImport, onOpened, onNew }: {
  onImport: (tree: Tree) => void;
  onOpened: () => void;
  onNew: () => void;
}) {
  const { t, lang, tree, role, openTree, saveToLibrary, deleteTree, revision } = useStore();
  const mine = role === 'mine';
  const [list, setList] = useState<TreeMeta[]>([]);
  const [status, setStatus] = useState('');
  const failed = () => setStatus(t('Browser storage failed (full, or blocked in private mode).', 'Lỗi bộ nhớ trình duyệt (đầy, hoặc bị chặn ở chế độ ẩn danh).'));

  const refresh = useCallback(() => treeStorage.list().then(setList, failed), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void refresh(), [refresh, tree.id, role, revision]);
  const shown = list.filter((m) => m.role === role);

  const guard = (fn: () => Promise<void>) => async () => { try { await fn(); await refresh(); } catch { failed(); } };

  const save = guard(async () => {
    const { remoteError, live } = await saveToLibrary();
    if (live === 'failed') return setStatus(t('Saved on this device; the live link was not updated. Press Save again.', 'Đã lưu trên máy; link trực tiếp chưa cập nhật. Hãy bấm Lưu lần nữa.'));
    setStatus(remoteError ? t(`Saved on this device; cloud failed: ${remoteError}`, `Đã lưu trên máy; lưu đám mây lỗi: ${remoteError}`) : t('Saved.', 'Đã lưu.'));
  });

  return (
    <div className="space-y-4">
      {mine && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" onClick={() => void save()}>💾 {t('Save current tree', 'Lưu cây đang mở')}</button>
          <button className="btn" onClick={onNew}>＋ {t('New tree', 'Cây mới')}</button>
        </div>
      )}
      <p className="text-xs text-slate-400">
        {t('Saved in this browser with full-quality photos.', 'Lưu trong trình duyệt này, giữ nguyên chất lượng ảnh.')}
        {remote ? t(' Also mirrored to your cloud.', ' Đồng thời lưu lên đám mây của bạn.') : TREE_FILE_FEATURES.json
          ? t(' Keep a JSON backup: clearing browser data removes it.', ' Nên giữ bản JSON: xóa dữ liệu trình duyệt sẽ mất.')
          : t(' Clearing browser data removes them.', ' Xóa dữ liệu trình duyệt sẽ mất.')}
      </p>
      {status && <p role="status" className="text-sm text-amber-200">{status}</p>}
      {shown.length === 0 && <p className="text-sm text-slate-400">{t('No saved trees yet.', 'Chưa có cây nào được lưu.')}</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {shown.map((m) => (
          <li key={m.id} className={`rounded-2xl border p-2 ${m.id === tree.id ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10 bg-white/5'}`}>
            <div className="flex gap-2">
              <TreePreview archetype={m.archetype} style={m.style} palette={m.palette} lights={m.lights} colors={m.colors} topper={m.topper} className="h-24 shrink-0" />
              <div className="min-w-0 text-xs">
                <p className="truncate text-sm font-semibold">{m.title}</p>
                <p className="truncate text-slate-300">{[m.fromName, m.forName].filter(Boolean).join(' → ')}</p>
                <p className="text-slate-400">{t(`${m.cardCount} cards`, `${m.cardCount} thiệp`)} · {new Date(m.savedAt).toLocaleDateString(lang)}</p>
                {m.id === tree.id && <p className="text-amber-200">{t('• open now', '• đang mở')}</p>}
              </div>
            </div>
            <div className={`mt-2 grid gap-1 ${['grid-cols-2', 'grid-cols-3', 'grid-cols-4'][Number(mine) + Number(TREE_FILE_FEATURES.json)]}`}>
              <button className="btn !px-1 !py-1 text-xs" disabled={m.id === tree.id} onClick={guard(async () => {
                const r = await treeStorage.get(m.id, role);
                if (r && (await openTree(r.tree, role))) onOpened();
              })}>{t('Open', 'Mở')}</button>
              {mine && (
                <button className="btn !px-1 !py-1 text-xs" onClick={guard(async () => {
                  const r = await treeStorage.get(m.id, role);
                  if (r) await treeStorage.save({ ...r.tree, id: uid(), title: `${r.tree.title} ${t('(copy)', '(bản sao)')}`.slice(0, 60) }, role);
                })}>{t('Copy', 'Sao')}</button>
              )}
              {TREE_FILE_FEATURES.json && (
                <button className="btn !px-1 !py-1 text-xs" onClick={guard(async () => { const r = await treeStorage.get(m.id, role); if (r) downloadTree(r.tree); })}>JSON</button>
              )}
              <button className="btn !px-1 !py-1 text-xs" aria-label={`${t('Delete', 'Xóa')} ${m.title}`} onClick={guard(async () => {
                const open = m.id === tree.id;
                const ask = mine
                  ? t(`Delete “${m.title}”?`, `Xóa “${m.title}”?`)
                  : t(`Delete the gift “${m.title}”? Its opened cards and replies are forgotten too.`, `Xóa món quà “${m.title}”? Thiệp đã mở và câu trả lời cũng bị xóa.`);
                if (!confirm(open ? `${ask} ${t('It is the one on screen now.', 'Đây là cây đang mở.')}` : ask)) return;
                const next = await deleteTree(m.id, role);
                if (next && next.cards.length) setStatus(t(`Deleted. Now showing “${next.title}”.`, `Đã xóa. Đang hiển thị “${next.title}”.`));
              })}>🗑</button>
            </div>
          </li>
        ))}
      </ul>

      <section className="space-y-2 border-t border-white/10 pt-3">
        <h3 className="label">{mine ? t('Restore or add a tree', 'Khôi phục hoặc thêm cây') : t('Another gift?', 'Có quà mới?')}</h3>
        <TreeImport onImport={onImport} />
      </section>
    </div>
  );
}
