import { useStore } from '../store';
import AudioPanel from './AudioPanel';
import { Modal } from './ui';

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useStore();
  return (
    <Modal label={t('Settings', 'Cài đặt')} onClose={onClose}>
      <div className="space-y-4">
        <h2 className="pr-10 font-serif text-xl font-bold">⚙️ {t('Settings', 'Cài đặt')}</h2>
        <section aria-labelledby="settings-audio" className="space-y-3">
          <h3 id="settings-audio" className="label">{t('Music & Ambiance', 'Âm nhạc & Không gian')}</h3>
          <AudioPanel />
        </section>
      </div>
    </Modal>
  );
}
