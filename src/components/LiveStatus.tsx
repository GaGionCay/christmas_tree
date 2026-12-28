import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { flushLive, subscribeSync, syncStatus } from '../services/liveShare';

/** Says whether the live link has caught up with the tree. Nothing for a tree without one. */
export default function LiveStatus({ treeId, compact, className = '' }: { treeId: string; compact?: boolean; className?: string }) {
  const { t } = useStore();
  const status = useSyncExternalStore(subscribeSync, () => syncStatus(treeId));
  if (!status) return null;
  const long = compact ? 'max-sm:sr-only' : ''; // on a phone only the sign fits beside the names
  return (
    <p role="status" className={`text-xs ${status === 'failed' || status === 'gone' ? 'text-amber-200' : status === 'synced' ? 'text-emerald-200' : 'text-slate-200'} ${className}`}>
      {status === 'failed' ? (
        <button type="button" className="pointer-events-auto underline" onClick={() => void flushLive(treeId)}>
          ⚠️ <span className={long}>{t('Not synced — ', 'Chưa đồng bộ — ')}</span>{t('try again', 'thử lại')}
        </button>
      ) : (
        <>
          {status === 'syncing' ? '⟳' : status === 'synced' ? '✓' : '⚠️'}{' '}
          <span className={long}>
            {status === 'syncing' ? t('Syncing…', 'Đang đồng bộ...')
              : status === 'synced' ? t('Live link is up to date', 'Đã đồng bộ link trực tiếp')
              : t('The live link no longer exists', 'Link trực tiếp không còn nữa')}
          </span>
        </>
      )}
    </p>
  );
}
