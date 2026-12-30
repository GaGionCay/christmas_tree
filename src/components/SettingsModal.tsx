import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { catVisibility } from '../lib/cat';
import { dogVisibility } from '../lib/dog';
import AudioPanel from './AudioPanel';
import BackupPanel from './BackupPanel';
import { SETTINGS_FEATURES } from '../data/settings';
import { Modal, Toggle } from './ui';

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useStore();
  const cat = useSyncExternalStore(catVisibility.subscribe, catVisibility.get);
  const dog = useSyncExternalStore(dogVisibility.subscribe, dogVisibility.get);
  return (
    <Modal label={t('Settings', 'Cài đặt')} onClose={onClose}>
      <div className="space-y-4">
        <h2 className="pr-10 font-serif text-xl font-bold">⚙️ {t('Settings', 'Cài đặt')}</h2>
        <section aria-labelledby="settings-audio" className="space-y-3">
          <h3 id="settings-audio" className="label">{t('Music & Ambiance', 'Âm nhạc & Không gian')}</h3>
          <AudioPanel />
        </section>
        <section className="space-y-3 border-t border-white/10 pt-4">
          <Toggle label={t('Cat by the tree 🐈', 'Nhím cạnh cây 🐈')} checked={cat} onChange={(v) => catVisibility.set(v)} />
          <Toggle label={t('Corgi by the tree 🐕', 'Chó cạnh cây 🐕')} checked={dog} onChange={(v) => dogVisibility.set(v)} />
        </section>
        <section aria-labelledby="settings-backup" className="space-y-3 border-t border-white/10 pt-4">
          <h3 id="settings-backup" className="label">{SETTINGS_FEATURES.backup ? t('Backup & Reset', 'Sao lưu & Đặt lại') : t('Reset', 'Đặt lại')}</h3>
          <BackupPanel />
        </section>
      </div>
    </Modal>
  );
}
