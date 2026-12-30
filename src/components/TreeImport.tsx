import { useRef, useState } from 'react';
import { useStore } from '../store';
import type { Tree } from '../types';
import { decodeTree, sanitizeTree } from '../lib/share';
import { treeStorage } from '../services/treeStorageService';
import { parseShareInput } from '../lib/workspace';
import { readLiveLink } from '../lib/link';
import { TREE_FILE_FEATURES } from '../data/settings';

/** Paste a share link, or pick a JSON file where that is turned on. */
export default function TreeImport({ onImport }: { onImport: (tree: Tree) => void }) {
  const { t } = useStore();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');
  const file = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-2">
      <form className="flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        try {
          const link = parseShareInput(code);
          if (!link) throw new Error('not a link');
          const tree = link.kind === 'tree' ? await decodeTree(link.data)
            : link.kind === 'live' ? await readLiveLink(link.data) : await treeStorage.fetchShared(link.data);
          if (!tree) throw new Error('removed');
          onImport(tree);
          setCode('');
          setStatus('');
        } catch { setStatus(t('That link or code is damaged.', 'Link hoặc mã bị lỗi.')); }
      }}>
        <input className="input" value={code} onChange={(e) => setCode(e.target.value)} aria-label={t('Link or code', 'Link hoặc mã')} placeholder={t('Paste the share link', 'Dán link chia sẻ')} />
        <button className="btn" disabled={!code.trim()}>{t('Open', 'Mở')}</button>
      </form>
      {TREE_FILE_FEATURES.json && (
        <>
          <button className="btn w-full" onClick={() => file.current?.click()}>⬆ {t('Import JSON file', 'Nhập file JSON')}</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try { onImport(sanitizeTree(JSON.parse(await f.text()))); setStatus(''); }
            catch (err) { setStatus(t('Could not import: ', 'Không nhập được: ') + (err instanceof SyntaxError ? t('the file is not valid JSON.', 'file không phải JSON hợp lệ.') : (err as Error).message)); }
          }} />
        </>
      )}
      {status && <p role="alert" className="text-sm text-amber-200">{status}</p>}
    </div>
  );
}
