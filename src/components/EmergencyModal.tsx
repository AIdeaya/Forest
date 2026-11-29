import React, { useEffect, useRef } from 'react';
import { PhoneCall, X, AlertTriangle, ShieldAlert } from 'lucide-react';

interface EmergencyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EmergencyModal: React.FC<EmergencyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-modal-title"
      className="fixed inset-0 z-50 flex justify-center animate-fade-in"
      onClick={onClose}
    >
      <div className="w-full max-w-2xl mx-auto px-2 h-full flex items-stretch">
        <div className="w-full h-full bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
          <div
            ref={dialogRef}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl sm:rounded-3xl max-w-md w-full border-4 border-red-600 shadow-2xl overflow-hidden max-h-[94dvh] flex flex-col"
          >
        {/* Modal Header */}
        <div className="bg-red-700 text-white px-4 py-3.5 sm:p-4 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-6 h-6 text-yellow-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 id="emergency-modal-title" className="text-lg sm:text-xl font-black leading-tight">
                비상 긴급 연락망
              </h3>
              <p className="text-xs text-white font-semibold truncate">
                사고·산불 발생 시 즉시 신고
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="px-3 py-1.5 rounded-full bg-red-900 hover:bg-red-950 flex items-center justify-center gap-1 text-white font-black text-xs min-h-[40px] shrink-0 border border-red-300/60"
            aria-label="비상 긴급 연락망 창 닫기"
          >
            <X className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>닫기</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-3.5 sm:p-4 space-y-2.5 sm:space-y-3 bg-slate-50 overflow-y-auto">
          <p className="text-xs sm:text-sm font-bold text-slate-900 leading-snug break-keep">
            사고 시 즉시 작업을 멈추고 조장 보고 후 아래로 신고하세요.
          </p>

          <div className="space-y-2.5">
            {/* 119 */}
            <a
              href="tel:119"
              aria-label="119 소방청 산악구조 및 응급의료 전화 걸기"
              className="flex items-center justify-between gap-2.5 p-3 sm:p-3.5 bg-white hover:bg-red-50 border-2 border-red-600 rounded-2xl shadow-sm transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-xl bg-red-700 text-white flex items-center justify-center font-black text-lg shrink-0">
                  119
                </div>
                <div className="min-w-0">
                  <div className="font-black text-base sm:text-lg text-slate-900 group-hover:text-red-700 leading-tight break-keep">
                    소방청 산악·응급
                  </div>
                  <div className="text-xs text-slate-700 font-bold truncate">
                    부상·조난·화재 긴급 구조
                  </div>
                </div>
              </div>
              <span className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-black text-red-700 shrink-0 whitespace-nowrap">
                <PhoneCall className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                <span>전화</span>
              </span>
            </a>

            {/* 산림청 중앙산불상황실 */}
            <a
              href="tel:0424814119"
              aria-label="산림청 중앙산불상황실 042-481-4119 전화 걸기"
              className="flex items-center justify-between gap-2.5 p-3 sm:p-3.5 bg-white hover:bg-green-50 border-2 border-green-700 rounded-2xl shadow-sm transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-xl bg-green-800 text-yellow-300 flex items-center justify-center font-black text-xs text-center leading-tight shrink-0">
                  산림청
                </div>
                <div className="min-w-0">
                  <div className="font-black text-base sm:text-lg text-slate-900 group-hover:text-green-900 leading-tight break-keep">
                    중앙산불상황실
                  </div>
                  <div className="text-xs font-bold text-green-800 truncate">
                    042-481-4119 (24시간)
                  </div>
                </div>
              </div>
              <span className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-green-50 border border-green-200 text-xs font-black text-green-800 shrink-0 whitespace-nowrap">
                <PhoneCall className="w-4 h-4 text-green-800 shrink-0" aria-hidden="true" />
                <span>전화</span>
              </span>
            </a>

            {/* 현장 긴급 상황 보고 요령 */}
            <div className="p-2.5 sm:p-3 bg-yellow-50 rounded-xl border border-yellow-400 text-xs text-slate-800 space-y-0.5">
              <div className="font-black text-green-950 flex items-center gap-1.5 text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>신고 전달 요령</span>
              </div>
              <p className="font-bold text-slate-900 leading-snug break-keep">
                “비상! [위치], [사고 유형], [부상자], [대피 상태]”
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 sm:py-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-sm sm:text-base rounded-xl transition-colors min-h-[44px]"
          >
            창 닫기
          </button>
        </div>
      </div>
        </div>
      </div>
    </div>
  );
};
