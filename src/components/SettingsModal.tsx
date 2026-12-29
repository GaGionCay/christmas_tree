import { useSyncExternalStore } from 'react';
import { useStore } from '../store';
import { catVisibility } from '../lib/cat';
import AudioPanel from './AudioPanel';
import BackupPanel from './BackupPanel';
import { Modal, Toggle } from './ui';

export default function SettingsModal({ onClose }: { onClose: () => void }) {
  const { t } = useStore();
  const cat = useSyncExternalStore(catVisibility.subscribe, catVisibility.get);
  return (
    <Modal label={t('Settings', 'Cài đặt')} onClose={onClose}>
      <div className="space-y-4">
        <h2 className="pr-10 font-serif text-xl font-bold">⚙️ {t('Settings', 'Cài đặt')}</h2>
        <section aria-labelledby="settings-audio" className="space-y-3">
          <h3 id="settings-audio" className="label">{t('Music & Ambiance', 'Âm nhạc & Không gian')}</h3>
          <AudioPanel />
        </section>
        <section className="border-t border-white/10 pt-4">
          <Toggle label={t('Cat by the tree 🐈', 'Mèo cạnh cây 🐈')} checked={cat} onChange={(v) => catVisibility.set(v)} />
        </section>
        <section aria-labelledby="settings-backup" className="space-y-3 border-t border-white/10 pt-4">
          <h3 id="settings-backup" className="label">{t('Backup & Reset', 'Sao lưu & Đặt lại')}</h3>
          <BackupPanel />
        </section>
      </div>
    </Modal>
  );
}
