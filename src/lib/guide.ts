/** The welcome guide: whether this visitor has had it, and what it may tell them to do. */
import { CAT_NAME } from './cat';

const KEY = 'merryconnect.v1.guide';

/** Without storage nothing is remembered, and the guide greets each visit. */
export const guideSeen = () => { try { return localStorage.getItem(KEY) !== null; } catch { return false; } };
export const markGuideSeen = () => { try { localStorage.setItem(KEY, 'seen'); } catch { /* kept for this visit only */ } };

export interface OnStage {
  /** The 3D view, which alone turns, zooms and takes throws. */
  three: boolean;
  cat: boolean;
  dog: boolean;
  /** What the boxes under the tree are called, where there are any. */
  boxes?: string;
}

/** Only what the tree in front of them really answers to, as [icon, words]. */
export function guideSteps({ three, cat, dog, boxes }: OnStage): [string, string][] {
  const pets = [cat && CAT_NAME, dog && 'chó'].filter(Boolean).join(' và ');
  const throws = [dog && '"Ném xương" cho chó', cat && `"Ném cuộn len" cho ${CAT_NAME}`].filter(Boolean).join(', ');
  return [
    three && ['🔄', 'Kéo để xoay cây 360 độ'],
    three && ['🔍', 'Lăn chuột hoặc chụm hai ngón để phóng to'],
    pets && [[cat && '🐱', dog && '🐶'].filter(Boolean).join(''), `Chạm vào ${pets} để vuốt ve`],
    three && throws && [[dog && '🦴', cat && '🧶'].filter(Boolean).join(''), throws],
    ['💌', boxes ? `Chạm vào thiệp và ${boxes} để mở` : 'Chạm vào thiệp trên cây để đọc lời chúc'],
  ].filter(Boolean) as [string, string][];
}
