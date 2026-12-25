import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Heart, X } from 'lucide-react';
import { TRANSLATIONS, type AppLanguage } from '../utils/i18n';

export const SOCIABUZZ_DONATE_URL = 'https://sociabuzz.com/adhy0088/tribe';

interface DonateModalProps {
  isOpen: boolean;
  lang?: AppLanguage;
  onClose: () => void;
}

export const DonateModal: React.FC<DonateModalProps> = ({
  isOpen,
  lang = 'en',
  onClose,
}) => {
  const t = TRANSLATIONS[lang];
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SOCIABUZZ_DONATE_URL);
      setCopyError(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError(t.copyError);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#262421] border border-[#3f3c37] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="donate-modal-title"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#383632]">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#e0a838] fill-[#e0a838]/20" />
            <h2 id="donate-modal-title" className="text-sm font-semibold text-[#f2efe9]">
              {t.donateModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#9b968e] hover:text-white rounded-[3px] hover:bg-[#36332f] transition-colors cursor-pointer"
            aria-label={t.closeDialog}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <p className="text-xs leading-relaxed text-[#cfcbc3]">{t.donateModalDesc}</p>

          {copyError && (
            <div className="px-3 py-2 rounded-[3px] bg-[#6b2626]/35 border border-[#a83e3e]/60 text-xs text-[#f2b3ab]">
              {copyError}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#cfcbc3]">{t.donateLinkLabel}</label>
              <button
                type="button"
                onClick={handleCopy}
                className="text-[11px] text-[#8ab4d8] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? t.copied : t.copy}</span>
              </button>
            </div>
            <input
              type="text"
              readOnly
              value={SOCIABUZZ_DONATE_URL}
              onClick={(e) => e.currentTarget.select()}
              className="w-full bg-[#181715] border border-[#3a3733] rounded-[3px] px-2.5 py-1.5 text-xs font-mono text-[#c5c1b9]"
            />
          </div>

          <p className="text-[11px] text-[#9b968e]">{t.donateMethodsHint}</p>

          <div className="pt-1 flex items-center gap-2">
            <a
              href={SOCIABUZZ_DONATE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-[4px] bg-[#e0a838] hover:bg-[#eab64d] text-[#161512] text-xs font-semibold transition-colors"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              <span>{t.donateOpenBtn}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-[4px] bg-[#2c2a26] hover:bg-[#3a3732] border border-[#423f39] text-xs font-medium text-[#dcd8d0] transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
