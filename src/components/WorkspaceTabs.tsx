import { useStore } from '../store';
import { partnerLabel } from '../lib/workspace';
import type { Role } from '../types';

/** The top-level switch between the tree I build and the gift I received. */
export default function WorkspaceTabs({ onSwitch }: { onSwitch: (role: Role) => void }) {
  const { t, role, partner, unopened } = useStore();
  const tabs = [
    { id: 'mine' as const, icon: '🎄✏️', label: t('My Tree', 'Cây của tôi'), hint: t('Building / Sending', 'Làm & gửi quà'), on: 'border-amber-300 bg-amber-300/15 text-amber-200' },
    { id: 'received' as const, icon: '🎁💗', label: partnerLabel(partner, t), hint: t('Gift for me', 'Quà dành cho mình'), on: 'border-rose-400 bg-rose-500/20 text-rose-200' },
  ];
  return (
    <div role="tablist" aria-label={t('Workspace', 'Không gian')} className="flex min-w-0 flex-1 gap-2">
      {tabs.map((tab) => {
        const count = tab.id === 'received' ? unopened : 0;
        return (
          <button key={tab.id} role="tab" aria-selected={role === tab.id} onClick={() => onSwitch(tab.id)}
            className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-xl border-b-4 px-3 py-1.5 text-left transition ${role === tab.id ? tab.on : 'border-transparent text-slate-400 hover:bg-white/10'}`}>
            <span aria-hidden className="max-sm:hidden">{tab.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{tab.label}</span>
              <span className="block truncate text-[11px] opacity-70 short:sr-only">{tab.hint}</span>
            </span>
            {count > 0 && (
              <span className="shrink-0 rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white" aria-label={t(`${count} unopened cards`, `${count} thiệp chưa mở`)}>{count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
