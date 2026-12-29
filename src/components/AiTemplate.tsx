import { createPortal } from 'react-dom';
import { audioEngine, musicThemeOf } from '../services/audioEngine';
import { useState, type FormEvent } from 'react';
import { useStore } from '../store';
import { typeOf } from '../lib/cardTypes';
import { Modal, tint } from './ui';
import type { Template } from '../data/templates';
import { MAX_PROMPT, toTemplate, type GeneratedTemplate, type Provider } from '../lib/generatedTemplate';
import { generateTemplate, type GenerateError } from '../services/templateService';
import TreePreview from './TreePreview';
import TemplateActions from './TemplateActions';
import { ARCHETYPES } from '../lib/archetypes';
import { SURPRISES } from '../lib/gifts';
import { OCCASIONS, occasionLook, themeMismatch, type OccasionId } from '../lib/occasion';

const ERRORS: Record<GenerateError, [en: string, vi: string]> = {
  no_keys: ['AI is not set up: add OPENROUTER_API_KEY or GEMINI_API_KEY on the server (see README).', 'Chưa cấu hình AI: hãy thêm OPENROUTER_API_KEY hoặc GEMINI_API_KEY ở máy chủ (xem README).'],
  rate_limited: ['The AI is busy or out of quota. Try again in a few minutes.', 'AI đang bận hoặc hết hạn mức. Thử lại sau vài phút nhé.'],
  unavailable: ['Could not reach the AI. Check your connection and try again.', 'Không kết nối được với AI. Kiểm tra mạng rồi thử lại.'],
  provider_error: ['The AI service rejected the request. Check the API key and model on the server.', 'Dịch vụ AI từ chối yêu cầu. Kiểm tra khóa API và tên model ở máy chủ.'],
  bad_request: ['That description could not be sent. Keep it short.', 'Không gửi được mô tả này. Hãy viết ngắn lại.'],
  no_endpoint: ['This site has no AI endpoint. It needs a host that runs api/generate-template.', 'Trang này chưa có máy chủ AI. Cần nơi chạy được api/generate-template.'],
};

export default function AiTemplate({ onApply, onCreate, onSave }: {
  onApply: (tpl: Template, replace: boolean) => void;
  onCreate: (tpl: Template) => void;
  /** False when the library could not be written. */
  onSave: (g: GeneratedTemplate) => boolean;
}) {
  const { t, lang, tree, setTree } = useStore();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<GenerateError | null>(null);
  const [result, setResult] = useState<{ template: GeneratedTemplate; provider: Provider } | null>(null);
  const [saved, setSaved] = useState<boolean | null>(null);
  // the holiday the prompt asks for while the tree is in another; and whether the answer was to stay
  const [ask, setAsk] = useState<OccasionId | null>(null);
  const [stay, setStay] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || !prompt.trim()) return;
    setLoading(true);
    setError(null);
    const out = await generateTemplate(prompt.trim(), lang);
    setLoading(false);
    if ('error' in out) setError(out.error);
    else {
      setResult(out);
      setSaved(null);
      setStay(false);
      setAsk(themeMismatch(prompt, tree.occasion) ?? null);
    }
  };
  const decline = () => { setStay(true); setAsk(null); };
  const change = (occasion: OccasionId) => {
    // within this tap, which is what lets the browser start the music
    audioEngine.setTheme(musicThemeOf(occasion === 'noel' ? undefined : occasion));
    if (!audioEngine.getSnapshot().playing) void audioEngine.toggle();
    setTree((x) => ({ ...x, occasion: occasion === 'noel' ? undefined : occasion }));
    setAsk(null);
  };
  const generated = result && toTemplate(result.template, 'ai-preview');
  // told to stay, applying the look must not move the tree after all
  const tpl = generated && stay ? { ...generated, keepsOccasion: true } : generated;
  const boxesName = result?.template.occasion === 'tet' && !result.template.boxStyle ? 'Lì xì' : t('Gift boxes', 'Hộp quà');

  return (
    <section className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <form onSubmit={(e) => void submit(e)} className="space-y-2">
        <label className="block"><span className="label">{t('Generate with AI', 'Tạo mẫu bằng AI')}</span>
          <textarea className="input min-h-16" maxLength={MAX_PROMPT} value={prompt} onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('e.g. a snowy night in Dalat, lilac and silver', 'vd: đêm sương ở Đà Lạt, tím nhạt và bạc')} />
        </label>
        <button type="submit" className="btn w-full" disabled={loading || !prompt.trim()}>
          {loading ? t('⏳ Generating…', '⏳ Đang tạo…') : t('✨ Generate', '✨ Tạo mẫu')}
        </button>
      </form>
      {ask && createPortal(
        <Modal label={t('Change theme?', 'Đổi chủ đề?')} onClose={decline}>
          <div className="space-y-3">
            <h2 className="pr-10 font-serif text-xl font-bold">{OCCASIONS[ask].icon} {t(`Switch to ${OCCASIONS[ask].en}?`, `Chuyển sang ${OCCASIONS[ask].vi}?`)}</h2>
            <p className="text-sm text-slate-300">{t(`Your description suits ${OCCASIONS[ask].en}, but the tree is in ${occasionLook(tree.occasion).en}. Switch the theme and play its music?`, `Mô tả của bạn hợp với ${OCCASIONS[ask].vi}, còn cây đang ở ${occasionLook(tree.occasion).vi}. Đổi chủ đề và phát nhạc theo nhé?`)}</p>
            <button type="button" className="btn btn-gold w-full" onClick={() => change(ask)}>{t('Switch and play music', 'Đổi và phát nhạc')}</button>
            <button type="button" className="btn w-full" onClick={decline}>{t(`Stay with ${occasionLook(tree.occasion).en}`, `Giữ ${occasionLook(tree.occasion).vi}`)}</button>
          </div>
        </Modal>, document.body)}
      {error && <p role="alert" className="text-xs text-rose-300">{t(...ERRORS[error])}</p>}
      {result && tpl && (
        <div role="region" aria-label={t('Generated template', 'Mẫu vừa tạo')} className="space-y-2">
          <div className="flex gap-3">
            <TreePreview {...tpl.look} colors={tpl.colors} className="w-24 shrink-0 self-start" />
            <div className="min-w-0 text-xs">
              <p className="text-sm font-semibold">{result.template.name}</p>
              <p className="text-slate-400">{result.template.description}</p>
              <p className="mt-1 text-amber-200">{t('Tree kind', 'Kiểu cây')}: {ARCHETYPES[result.template.archetype].icon} {t(ARCHETYPES[result.template.archetype].en, ARCHETYPES[result.template.archetype].vi)}</p>
              {result.template.occasion && <p>{t('Occasion', 'Dịp lễ')}: {OCCASIONS[result.template.occasion].icon} {t(OCCASIONS[result.template.occasion].en, OCCASIONS[result.template.occasion].vi)}</p>}
              {result.template.treeTitle && <p>{t('Tree title', 'Tên cây')}: {result.template.treeTitle}</p>}
              <p className="mt-1 text-slate-500">{t('Made by', 'Tạo bởi')} {{ openrouter: 'OpenRouter', gemini: 'Gemini', mock: 'mock' }[result.provider]}</p>
            </div>
          </div>
          {result.template.customCardTypes && (
            <div className="text-xs">
              <p className="label">{t('New card types', 'Loại thiệp mới')} ({result.template.customCardTypes.length})</p>
              <ul aria-label={t('New card types', 'Loại thiệp mới')} className="flex flex-wrap gap-1">
                {result.template.customCardTypes.map((x) => <li key={x.id} className="rounded-full border px-2 py-0.5" style={tint(x.color)}>{x.icon} {x.name}</li>)}
              </ul>
            </div>
          )}
          <div className="text-xs">
            <p className="label">{t('Cards', 'Thiệp')} ({tpl.starters.length})</p>
            <ul aria-label={t('Cards', 'Thiệp')} className="max-h-40 overflow-y-auto text-slate-300">
              {tpl.starters.map((c, i) => (
                <li key={i} className="truncate">
                  {typeOf({ cardTypes: tpl.cardTypes ?? [] }, c.category, lang).icon} {c.title[0]}{c.from && <span className="text-slate-500"> · {c.from}</span>}
                </li>
              ))}
            </ul>
          </div>
          {tpl.giftBoxes && (
            <div className="text-xs">
              <p className="label">{boxesName} ({tpl.giftBoxes.length})</p>
              <ul aria-label={boxesName} className="flex flex-wrap gap-1">
                {tpl.giftBoxes.map((b, i) => (
                  <li key={i} className="rounded-full border px-2 py-0.5" style={tint(b.color ?? SURPRISES[b.surprise].color)}>
                    {SURPRISES[b.surprise].icon} {t(...SURPRISES[b.surprise].name)}{b.label && ` · ${b.label}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <TemplateActions occasion={tpl.boxes ? undefined : tpl.look.occasion} gifts={tpl.giftBoxes?.length} cards={tpl.starters.length} adds={tpl.addsCards ? tpl.starters.length : 0} onApply={(replace) => onApply(tpl, replace)} onCreate={() => onCreate(tpl)} />
          <button type="button" className="btn w-full" disabled={saved === true} onClick={() => setSaved(onSave(result.template))}>
            {saved ? t('✓ Saved to my templates', '✓ Đã lưu vào mẫu của tôi') : t('💾 Save to my templates', '💾 Lưu vào mẫu của tôi')}
          </button>
          {saved === false && <p role="alert" className="text-xs text-rose-300">{t('Could not save: storage is full or blocked.', 'Không lưu được: bộ nhớ đầy hoặc bị chặn.')}</p>}
        </div>
      )}
    </section>
  );
}
