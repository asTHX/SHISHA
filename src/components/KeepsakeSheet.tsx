import React, { useEffect, useState } from 'react';
import type { KeepsakeData } from '../types/instrument';
import { CloseIcon, DownloadIcon } from './Icons';
import { triggerHaptic } from '../utils/haptics';

interface KeepsakeSheetProps {
  keepsake: KeepsakeData | null;
  onClose: () => void;
}

export const KeepsakeSheet: React.FC<KeepsakeSheetProps> = ({ keepsake, onClose }) => {
  const [visible, setVisible] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (keepsake) {
      setSavedNotice(false);
      const id = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(id);
    }
    setVisible(false);
  }, [keepsake]);

  if (!keepsake) return null;

  const handleClose = () => {
    triggerHaptic('light');
    setVisible(false);
    window.setTimeout(onClose, 260);
  };

  const handleDownload = () => {
    triggerHaptic('medium');
    const link = document.createElement('a');
    link.href = keepsake.dataUrl;
    link.download = keepsake.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSavedNotice(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="定格留念"
      data-testid="keepsake-sheet"
      className="absolute inset-0 z-40 flex flex-col justify-end transition-opacity duration-300"
      style={{
        opacity: visible ? 1 : 0,
        backgroundColor: 'rgba(26, 31, 30, 0.30)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="w-full bg-[#EAECE8] rounded-t-[28px] border-t border-[#1A1F1E]/12 px-6 pt-4 safe-pb shadow-[0_-12px_40px_rgba(26,31,30,0.12)] will-change-transform"
        style={{
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-baseline gap-2">
            <h2 className="font-serif-poetic text-[19px] font-medium text-[#1A1F1E]">
              定格留念
            </h2>
            <span className="font-mono-precision text-[11px] text-[#1A1F1E]/48">
              9:19.5 · 1170×2532
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭定格预览"
            className="flex items-center justify-center min-w-[44px] min-h-[44px] -mr-2 text-[#1A1F1E]/70 active:scale-95 transition-transform"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Rendered vertical wallpaper preview */}
        <div className="flex justify-center mb-5">
          <div className="relative h-[360px] aspect-[9/19.5] rounded-[18px] overflow-hidden border border-[#1A1F1E]/14 shadow-[0_14px_34px_rgba(26,31,30,0.12)] bg-[#EAECE8]">
            <img
              src={keepsake.dataUrl}
              alt={`Sable ${keepsake.preset.nameZh} ${keepsake.frequencyHz.toFixed(1)} Hz 竖屏壁纸`}
              data-testid="keepsake-preview-image"
              className="w-full h-full object-cover block"
              draggable={false}
            />
          </div>
        </div>

        {/* Metadata line (unboxed typography, zero pills) */}
        <div className="flex items-center justify-center gap-2 font-mono-precision text-[11px] text-[#1A1F1E]/55 mb-5">
          <span>
            {keepsake.preset.indexGlyph}·{keepsake.preset.nameZh}
          </span>
          <span aria-hidden="true">·</span>
          <span>{keepsake.frequencyHz.toFixed(1)} Hz</span>
          <span aria-hidden="true">·</span>
          <span>{keepsake.harmonicRatioLabel}</span>
        </div>

        {/* Thumb actions */}
        <div className="flex items-center gap-3 pb-1">
          <button
            type="button"
            onClick={handleDownload}
            data-testid="keepsake-download-button"
            className="flex-1 min-h-[48px] rounded-full bg-[#1A1F1E] text-[#EAECE8] flex items-center justify-center gap-2 text-[14px] tracking-wide active:scale-[0.98] transition-transform cursor-pointer"
          >
            <DownloadIcon className="w-4 h-4" />
            <span className="font-serif-poetic">
              {savedNotice ? '已保存高清壁纸' : '保存高清壁纸'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
