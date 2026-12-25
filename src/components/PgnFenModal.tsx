import React, { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { TRANSLATIONS, type AppLanguage } from '../utils/i18n';

interface PgnFenModalProps {
  isOpen: boolean;
  currentFen: string;
  currentPgn: string;
  lang?: AppLanguage;
  onClose: () => void;
  onImportFen: (fen: string) => string | null;
  onImportPgn: (pgn: string) => string | null;
}

export const PgnFenModal: React.FC<PgnFenModalProps> = ({
  isOpen,
  currentFen,
  currentPgn,
  lang = 'en',
  onClose,
  onImportFen,
  onImportPgn,
}) => {
  const t = TRANSLATIONS[lang];
  const [fenInput, setFenInput] = useState('');
  const [pgnInput, setPgnInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);

  if (!isOpen) return null;

  const handleCopy = async (text: string, field: 'fen' | 'pgn') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      setError(t.copyError);
    }
  };

  const submitFen = () => {
    const err = onImportFen(fenInput.trim());
    if (err) {
      setError(err);
    } else {
      setError(null);
      setFenInput('');
      onClose();
    }
  };

  const submitPgn = () => {
    const err = onImportPgn(pgnInput.trim());
    if (err) {
      setError(err);
    } else {
      setError(null);
      setPgnInput('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#262421] border border-[#3f3c37] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#383632]">
          <h2 className="text-sm font-semibold text-[#f2efe9]">{t.pgnModalTitle}</h2>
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
          {error && (
            <div className="px-3 py-2 rounded-[3px] bg-[#6b2626]/35 border border-[#a83e3e]/60 text-xs text-[#f2b3ab]">
              {error}
            </div>
          )}

          {/* Current FEN export */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#cfcbc3]">{t.currentFenLabel}</label>
              <button
                type="button"
                onClick={() => handleCopy(currentFen, 'fen')}
                className="text-[11px] text-[#8ab4d8] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {copiedField === 'fen' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedField === 'fen' ? t.copied : t.copy}</span>
              </button>
            </div>
            <input
              type="text"
              readOnly
              value={currentFen}
              className="w-full bg-[#181715] border border-[#3a3733] rounded-[3px] px-2.5 py-1.5 text-xs font-mono text-[#c5c1b9]"
            />
          </div>

          {/* Current PGN export */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#cfcbc3]">{t.currentPgnLabel}</label>
              <button
                type="button"
                onClick={() => handleCopy(currentPgn || '*', 'pgn')}
                className="text-[11px] text-[#8ab4d8] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {copiedField === 'pgn' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedField === 'pgn' ? t.copied : t.copy}</span>
              </button>
            </div>
            <textarea
              readOnly
              rows={2}
              value={currentPgn || '*'}
              className="w-full bg-[#181715] border border-[#3a3733] rounded-[3px] px-2.5 py-1.5 text-xs font-mono text-[#c5c1b9] resize-none"
            />
          </div>

          <div className="border-t border-[#383632] pt-3 space-y-3">
            {/* Import FEN */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#cfcbc3]">{t.loadFromFen}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  placeholder="rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1"
                  className="flex-1 bg-[#181715] border border-[#3a3733] rounded-[3px] px-2.5 py-1.5 text-xs font-mono text-[#e5e2dc] placeholder:text-[#66625b] focus:outline-none focus:border-[#8c9198]"
                />
                <button
                  type="button"
                  onClick={submitFen}
                  disabled={!fenInput.trim()}
                  className="px-3 py-1.5 rounded-[3px] bg-[#366b96] hover:bg-[#417dab] disabled:opacity-40 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.loadFenBtn}
                </button>
              </div>
            </div>

            {/* Import PGN */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#cfcbc3]">{t.loadFromPgn}</label>
              <textarea
                rows={3}
                value={pgnInput}
                onChange={(e) => setPgnInput(e.target.value)}
                placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 ..."
                className="w-full bg-[#181715] border border-[#3a3733] rounded-[3px] px-2.5 py-1.5 text-xs font-mono text-[#e5e2dc] placeholder:text-[#66625b] focus:outline-none focus:border-[#8c9198] resize-none"
              />
              <button
                type="button"
                onClick={submitPgn}
                disabled={!pgnInput.trim()}
                className="w-full py-2 rounded-[3px] bg-[#366b96] hover:bg-[#417dab] disabled:opacity-40 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                {t.importPgnBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
