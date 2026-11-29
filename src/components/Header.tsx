import React from 'react';
import { PhoneCall, Clock, Users, BookOpen, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { ActiveTab } from '../types';
import { useFirebase } from '../contexts/FirebaseContext';
import { sanitizeDisplayName } from '../utils/firestoreService';

interface HeaderProps {
  onOpenEmergency: () => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenEmergency,
  activeTab,
  onSelectTab,
}) => {
  const { user, isAuthReady, isSigningIn, authError, isAdmin, signInWithGoogle, signOutUser, clearAuthError } =
    useFirebase();

  return (
    <div className="max-w-2xl mx-auto px-2 pt-2.5">
      <header className="bg-green-950 text-white rounded-3xl border-2 border-yellow-400 shadow-md">
        <div className="px-3.5 sm:px-5 py-3.5 space-y-3">
          {/* Top Row: Brand Wordmark + Google Auth + Emergency Call */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={() => onSelectTab('counter')}
              className="flex items-center gap-2.5 text-left rounded-lg p-1 min-w-0"
              aria-label="산림재난대응단 무재해 현황판 홈으로 이동"
            >
              <div
                aria-hidden="true"
                className="w-10 h-10 rounded-lg bg-yellow-400 flex items-center justify-center shrink-0 shadow-sm"
              >
                <span className="text-green-950 font-black text-2xl leading-none">✚</span>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-yellow-300 tracking-wider break-keep">
                  안전제일 · 무재해
                </div>
                <h1 className="text-xl font-black tracking-tight text-white leading-tight break-keep">
                  산림재난대응단
                </h1>
              </div>
            </button>

            <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-1.5 min-w-0">
              {isAuthReady && (
                user ? (
                  <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-green-900/95 border border-green-700 rounded-xl px-2.5 py-1 min-h-[44px] min-w-0 flex-1 sm:flex-initial max-w-full">
                    <span className="text-xs sm:text-sm font-black text-yellow-300 min-w-0 flex-1 sm:flex-initial sm:max-w-[110px] truncate">
                      {sanitizeDisplayName(user.displayName, '단원')}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void signOutUser()}
                        className="px-2.5 py-1.5 rounded-lg bg-green-800 hover:bg-green-700 text-white text-xs font-bold flex items-center gap-1 min-h-[40px] whitespace-nowrap"
                        aria-label="Google 계정 로그아웃"
                      >
                        <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>로그아웃</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onSelectTab(activeTab === 'admin' ? 'counter' : 'admin')}
                          title="관리자 페이지"
                          aria-label={activeTab === 'admin' ? '관리자 페이지 닫기' : '관리자 페이지 열기'}
                          aria-pressed={activeTab === 'admin'}
                          className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                            activeTab === 'admin'
                              ? 'bg-yellow-400 text-green-950 shadow-sm'
                              : 'bg-green-800 hover:bg-green-700 text-yellow-300'
                          }`}
                        >
                          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={isSigningIn}
                    className="flex items-center gap-1.5 px-3 py-2.5 bg-white hover:bg-stone-100 active:bg-stone-200 text-green-950 font-black text-xs sm:text-sm rounded-xl transition-all shadow-sm min-h-[44px] shrink-0 break-keep disabled:opacity-70"
                    aria-label="Google 계정으로 로그인하여 Firebase 데이터 동기화"
                  >
                    <LogIn className="w-4 h-4 text-green-900 shrink-0" aria-hidden="true" />
                    <span>{isSigningIn ? '로그인 중...' : 'Google 로그인'}</span>
                  </button>
                )
              )}

              {/* Quick Emergency Direct Call Button */}
              <button
                onClick={onOpenEmergency}
                className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-2 sm:py-2.5 bg-red-600 hover:bg-red-700 active:bg-red-800 text-white font-black text-xs sm:text-sm rounded-xl transition-all shadow-sm min-h-[44px] shrink-0 whitespace-nowrap"
                aria-label="비상 긴급 연락망 열기"
              >
                <PhoneCall className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
                <span>긴급연락</span>
              </button>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 bg-red-950/90 border border-red-400 text-red-100 text-xs font-bold px-3 py-2 rounded-xl"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="px-2 py-1 rounded bg-red-800 hover:bg-red-700 text-white font-black shrink-0"
              >
                닫기
              </button>
            </div>
          )}

          {/* Unfixed 3-Tab Navigation Bar */}
          <nav
            className="grid grid-cols-1 min-[300px]:grid-cols-3 gap-1.5 bg-green-900/90 p-1.5 rounded-2xl border border-green-800"
            aria-label="화면 전환 메뉴"
          >
            <button
              onClick={() => onSelectTab('counter')}
              className={`flex items-center justify-center gap-1 px-1.5 py-2.5 rounded-xl transition-all min-h-[46px] text-center break-keep ${
                activeTab === 'counter'
                  ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
                  : 'text-white hover:bg-green-800/70 font-bold'
              }`}
              aria-pressed={activeTab === 'counter'}
              aria-current={activeTab === 'counter' ? 'page' : undefined}
            >
              <Clock className={`w-4 h-4 shrink-0 ${activeTab === 'counter' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
              <span className="text-sm sm:text-base tracking-tight">무사고 현황</span>
            </button>

            <button
              onClick={() => onSelectTab('intro')}
              className={`flex items-center justify-center gap-1 px-1.5 py-2.5 rounded-xl transition-all min-h-[46px] text-center break-keep ${
                activeTab === 'intro'
                  ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
                  : 'text-white hover:bg-green-800/70 font-bold'
              }`}
              aria-pressed={activeTab === 'intro'}
              aria-current={activeTab === 'intro' ? 'page' : undefined}
            >
              <Users className={`w-4 h-4 shrink-0 ${activeTab === 'intro' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
              <span className="text-sm sm:text-base tracking-tight">대응단 소개</span>
            </button>

            <button
              onClick={() => onSelectTab('manual')}
              className={`flex items-center justify-center gap-1 px-1.5 py-2.5 rounded-xl transition-all min-h-[46px] text-center break-keep ${
                activeTab === 'manual'
                  ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
                  : 'text-white hover:bg-green-800/70 font-bold'
              }`}
              aria-pressed={activeTab === 'manual'}
              aria-current={activeTab === 'manual' ? 'page' : undefined}
            >
              <BookOpen className={`w-4 h-4 shrink-0 ${activeTab === 'manual' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
              <span className="text-sm sm:text-base tracking-tight">작업 매뉴얼</span>
            </button>
          </nav>
        </div>
      </header>
    </div>
  );
};

