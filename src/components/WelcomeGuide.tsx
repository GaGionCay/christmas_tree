import { useStore } from '../store';
import { catVisibility } from '../lib/cat';
import { dogVisibility } from '../lib/dog';
import { wordsFor } from '../lib/gifts';
import { guideSteps } from '../lib/guide';
import { webglAvailable } from './Stage';
import { Modal } from './ui';

const TITLE = 'Gửi em bé của anh 🎄';
const MESSAGE = 'Anh làm dự án này để tặng em bé của anh nhân dịp Noel. Có hơi chậm trễ, nhưng anh đã dành rất nhiều thời gian vào đây. Mong em enjoy! ❤️';

/** A personal note and a short how-to. In Vietnamese whichever language the app is in: it is a letter. */
export default function WelcomeGuide({ onClose }: { onClose: () => void }) {
  const { tree } = useStore();
  const steps = guideSteps({
    three: webglAvailable, cat: catVisibility.get(), dog: dogVisibility.get(),
    boxes: tree.decor.includes('gifts') ? wordsFor(tree).many[1].toLowerCase() : undefined,
  });
  return (
    <Modal label={TITLE} onClose={onClose} className="guide">
      <div lang="vi" className="space-y-4 text-center">
        <div aria-hidden className="text-5xl short:hidden">🎅🎁✨</div>
        <h2 className="px-6 font-serif text-xl font-bold text-amber-200 sm:text-2xl">{TITLE}</h2>
        <p className="font-serif text-base italic leading-relaxed text-rose-100">{MESSAGE}</p>
        <ul className="space-y-2 rounded-2xl border border-amber-200/20 bg-slate-950/35 p-3 text-left text-sm">
          {steps.map(([icon, words]) => (
            <li key={words} className="flex items-center gap-3">
              <span aria-hidden className="w-12 shrink-0 whitespace-nowrap rounded-lg bg-white/15 py-1 text-center text-base">{icon}</span>
              <span>{words}</span>
            </li>
          ))}
        </ul>
        <button className="btn btn-gold w-full" onClick={onClose}>Khám phá thôi</button>
      </div>
    </Modal>
  );
}
