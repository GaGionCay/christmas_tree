import type { ReactNode } from 'react';
import { useStore } from '../store';
import type { Category, TreePos } from '../types';
import CardTypeManager from './CardTypeManager';
import CardsOnTree from './CardsOnTree';

export type CardsTab = 'cards' | 'types';

/** Edit Cards: the cards hanging on the tree, and the types they come in. */
export default function CardsPanel({ tab, onTab, selectedId, onSelect, editor, onAdd, onMove }: {
  tab: CardsTab;
  onTab: (tab: CardsTab) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  editor: ReactNode;
  onAdd: (category: Category) => void;
  onMove: (id: string, pos: TreePos) => void;
}) {
  const { t, tree } = useStore();
  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={t('Card management', 'Quản lý thiệp')} className="flex gap-1">
        {([['cards', `🏷️ ${t('Cards on Tree', 'Thiệp trên cây')} (${tree.cards.length})`], ['types', `🗂️ ${t('Card Types', 'Loại thiệp')}`]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="card-management" aria-selected={tab === id}
            className={`btn min-w-0 flex-1 !px-2 text-xs ${tab === id ? 'btn-on' : ''}`} onClick={() => onTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="card-management" aria-labelledby={`tab-${tab}`}>
        {tab === 'cards'
          ? <CardsOnTree selectedId={selectedId} onSelect={onSelect} editor={editor} onAdd={onAdd} onMove={onMove} />
          : <CardTypeManager />}
      </div>
    </div>
  );
}
