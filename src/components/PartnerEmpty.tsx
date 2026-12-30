import { useStore } from '../store';
import type { Tree } from '../types';
import TreeImport from './TreeImport';
import { TREE_FILE_FEATURES } from '../data/settings';

export default function PartnerEmpty({ onImport }: { onImport: (tree: Tree) => void }) {
  const { t } = useStore();
  return (
    <div className="absolute inset-0 flex overflow-y-auto pb-[calc(1rem+var(--sab))] pl-[calc(1rem+var(--sal))] pr-[calc(1rem+var(--sar))] pt-4">
      <div className="glass pop m-auto w-full max-w-md space-y-4 rounded-3xl !border-rose-400/40 p-6 text-center">
        <div aria-hidden className="text-6xl">🎁</div>
        <h2 className="font-serif text-2xl font-bold text-rose-200">{t('No gift here yet', 'Chưa có món quà nào')}</h2>
        <p className="text-sm text-slate-300">
          {TREE_FILE_FEATURES.json
            ? t('When a tree is made for you, paste its link or import its JSON file here. No peeking until you open the cards.',
              'Khi người ấy làm cây tặng bạn, hãy dán link hoặc nhập file JSON vào đây. Mở thiệp rồi mới biết bên trong có gì nhé.')
            : t('When a tree is made for you, paste its link here. No peeking until you open the cards.',
              'Khi người ấy làm cây tặng bạn, hãy dán link vào đây. Mở thiệp rồi mới biết bên trong có gì nhé.')}
        </p>
        <div className="text-left"><TreeImport onImport={onImport} /></div>
      </div>
    </div>
  );
}
