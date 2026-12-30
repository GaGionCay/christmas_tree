import { useStore } from '../store';
import type { LinkError } from '../lib/link';
import type { Tree } from '../types';
import TreeImport from './TreeImport';
import { TREE_FILE_FEATURES } from '../data/settings';

export default function LinkErrorBanner({ error, onImport, onDismiss }: { error: LinkError; onImport: (tree: Tree) => void; onDismiss: () => void }) {
  const { t } = useStore();
  const message: Record<LinkError, string> = {
    damaged: t('This gift link is damaged or incomplete. Ask for the whole link again.', 'Link quà bị lỗi hoặc thiếu. Hãy xin lại link đầy đủ.'),
    'too-large': TREE_FILE_FEATURES.json
      ? t('This gift is too large for a link. Ask for the JSON file.', 'Món quà quá lớn để gửi bằng link. Hãy xin file JSON.')
      : t('This gift is too large for a link. Ask the sender to make it smaller and send a new link.', 'Món quà quá lớn để gửi bằng link. Hãy nhờ người gửi làm cây gọn hơn rồi gửi link mới.'),
    newer: t('This gift was made with a newer MerryConnect. Reload the page and open the link again.', 'Món quà được làm bằng bản MerryConnect mới hơn. Tải lại trang rồi mở link lần nữa.'),
    gone: t('This gift link has expired or was removed. Ask for a new one.', 'Link quà đã hết hạn hoặc bị xóa. Hãy xin link mới.'),
    unreachable: t('Could not download the gift. Check the connection and open the link again.', 'Không tải được món quà. Kiểm tra mạng rồi mở link lần nữa.'),
    'no-cloud': TREE_FILE_FEATURES.json
      ? t('This app cannot open cloud links. Ask for a full link or the JSON file.', 'App này không mở được link đám mây. Hãy xin link đầy đủ hoặc file JSON.')
      : t('This app cannot open cloud links. Ask for a full link.', 'App này không mở được link đám mây. Hãy xin link đầy đủ.'),
  };
  return (
    <section aria-label={t('Link problem', 'Lỗi link')} className="max-h-[50%] shrink-0 space-y-2 overflow-y-auto border-b border-rose-400/50 bg-rose-950/90 p-3">
      <p role="alert" className="text-sm font-semibold text-rose-100">⚠️ {message[error]}</p>
      <div className="max-w-md"><TreeImport onImport={onImport} /></div>
      <button className="btn" onClick={onDismiss}>{t('Continue to My Tree', 'Vào Cây của tôi')}</button>
    </section>
  );
}
