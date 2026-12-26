import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { buildRenderRequest, httpRenderAdapter, renderFlatSnapshot, renderLocalSnapshot, type Angle } from '../services/treeRenderService';
import { download } from '../lib/media';
import { webglAvailable } from './Stage';
import { Choices, Modal, Toggle } from './ui';

export default function RenderDialog({ unlocked, onClose }: { unlocked: boolean; onClose: () => void }) {
  const { t, tree, progress } = useStore();
  const [angle, setAngle] = useState<Angle>('threeQuarter');
  const [frame, setFrame] = useState(true);
  const [image, setImage] = useState<{ blob: Blob; url: string; ai: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);
  useEffect(() => setImage(null), [angle, frame]);

  const snapshot = async (withFrame: boolean, photos = true) => {
    const opts = { angle, frame: withFrame, unlocked, photos };
    if (webglAvailable) {
      try { return await renderLocalSnapshot(tree, opts); }
      catch (e) { console.warn('WebGL snapshot failed, drawing flat version', e); }
    }
    return renderFlatSnapshot(tree, withFrame);
  };

  const run = async (ai: boolean) => {
    setError('');
    setBusy(ai ? t('Asking the AI renderer… this can take a minute.', 'Đang gọi AI dựng ảnh… có thể mất một phút.') : t('Rendering…', 'Đang dựng ảnh…'));
    try {
      let blob: Blob;
      let usedAi = false;
      if (ai) {
        try {
          blob = await httpRenderAdapter.render(buildRenderRequest(tree, await snapshot(false, false)));
          usedAi = true;
        } catch (e) {
          setError(t('AI service failed, showing the local render instead. ', 'Dịch vụ AI lỗi, hiển thị ảnh dựng tại máy. ') + (e instanceof Error ? e.message : ''));
          blob = await snapshot(frame);
        }
      } else blob = await snapshot(frame);
      setImage({ blob, url: URL.createObjectURL(blob), ai: usedAi });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <Modal label={t('Generate 3D Image', 'Tạo ảnh 3D')} onClose={onClose} wide>
      <div className="space-y-4">
        <h2 className="pr-10 font-serif text-2xl font-bold">{t('Generate 3D Image', 'Tạo ảnh 3D')}</h2>
        <Choices label={t('Camera angle', 'Góc chụp')} value={angle} onChange={setAngle}
          options={[{ value: 'front', label: t('Front', 'Chính diện') }, { value: 'threeQuarter', label: t('Three-quarter', 'Góc nghiêng') }, { value: 'hero', label: t('Low hero', 'Từ dưới lên') }, { value: 'closeup', label: t('Close-up', 'Cận cảnh') }]} />
        <Toggle label={t('Cozy frame with our names', 'Khung ấm áp có tên hai đứa')} checked={frame} onChange={setFrame} />
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" disabled={!!busy} onClick={() => void run(false)}>📷 {t('Render PNG', 'Dựng ảnh PNG')}</button>
          {httpRenderAdapter.isConfigured() && <button className="btn" disabled={!!busy} onClick={() => void run(true)}>✨ {t('Enhance with AI', 'Làm đẹp bằng AI')}</button>}
        </div>
        <p className="text-xs text-slate-400">
          {httpRenderAdapter.isConfigured()
            ? t('AI mode uploads a picture of the tree and its style settings to your render service, without card text, names or photos.', 'Chế độ AI gửi ảnh cây và kiểu trang trí đến dịch vụ của bạn, không kèm nội dung thiệp, tên hay ảnh.')
            : t('Local mode: rendered entirely in your browser.', 'Chế độ cục bộ: dựng hoàn toàn trên trình duyệt.')}
        </p>
        <div role="status">{busy && <p className="animate-pulse text-sm text-amber-200">{busy}</p>}</div>
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {image && (
          <>
            <img src={image.url} alt={t('Your tree', 'Cây của bạn')} className="mx-auto max-h-[55dvh] rounded-2xl border border-white/10" />
            <button className="btn btn-gold w-full" onClick={() => download(image.blob, `merryconnect-tree${image.ai ? '-ai' : ''}.${image.blob.type.split('/')[1]?.split('+')[0] || 'png'}`)}>⬇ {t('Download image', 'Tải ảnh')}</button>
          </>
        )}
      </div>
    </Modal>
  );
}
