/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { Header } from './components/Header';
import { AccidentFreeCounter } from './components/AccidentFreeCounter';
import { TeamIntroduction } from './components/TeamIntroduction';
import { SafetyManual } from './components/SafetyManual';
import { AdminDashboard } from './components/AdminDashboard';
import { BottomNavBar } from './components/BottomNavBar';
import { EmergencyModal } from './components/EmergencyModal';
import { ActiveTab } from './types';
import { getSavedActiveTab, getSavedManualId, getSavedMemberName, pruneOldDailyRecords, saveActiveTab } from './utils/browserStorage';
import { MANUAL_DATA } from './data/manualData';
import { useFirebase } from './contexts/FirebaseContext';
import { saveUserPreferences, recordUsageEvent } from './utils/firestoreService';

export default function App() {
  const { user, isAdmin, safetyBoard, todayKey } = useFirebase();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => getSavedActiveTab());
  const [isEmergencyOpen, setIsEmergencyOpen] = useState<boolean>(false);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);
  const lastTrackedSessionRef = React.useRef<string>('');

  useEffect(() => {
    pruneOldDailyRecords(7);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 240);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (activeTab === 'admin' && !isAdmin) {
      setActiveTab('counter');
    }
  }, [activeTab, isAdmin]);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const sessionKey = `forest_visit_${todayKey}_${user.uid}`;
    if (lastTrackedSessionRef.current === sessionKey) return;
    lastTrackedSessionRef.current = sessionKey;

    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Ignore storage access errors; ref already prevents duplicate invocation
    }

    const initialTab = activeTab === 'admin' ? undefined : activeTab;
    void recordUsageEvent(todayKey, {
      pageView: true,
      tab: initialTab,
    }).catch((err) => console.warn('Usage stats sync skipped:', err));
  }, [user, todayKey]);

  const handleSelectTab = (tab: ActiveTab) => {
    if (tab === 'admin' && !isAdmin) {
      return;
    }
    const isChangingTab = tab !== activeTab;
    setActiveTab(tab);
    if (tab !== 'admin') {
      saveActiveTab(tab);
      if (user && user.emailVerified) {
        const selectedManualId =
          getSavedManualId(MANUAL_DATA.map((m) => m.id)) || MANUAL_DATA[0].id;
        void saveUserPreferences(user.uid, {
          memberName: getSavedMemberName(),
          selectedManualId,
          activeTab: tab,
        }).catch((err) => console.warn('Tab preference sync error:', err));

        if (isChangingTab) {
          void recordUsageEvent(todayKey, { tab }).catch((err) =>
            console.warn('Tab usage sync skipped:', err)
          );
        }
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 pb-10 text-lg leading-normal [&_h1]:text-2xl [&_h2]:text-2xl [&_h3]:text-xl [&_h4]:text-lg [&_p]:text-base [&_li]:text-base">
      {/* Keyboard Skip Navigation Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-green-950 focus:text-yellow-300 focus:font-black focus:text-base focus:rounded-xl focus:border-2 focus:border-yellow-400 focus:shadow-lg"
      >
        본문 바로가기
      </a>

      {/* Unfixed Top Header with Single-Row Title + Emergency Call + 3-Tab Menu */}
      <Header
        onOpenEmergency={() => setIsEmergencyOpen(true)}
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
      />

      {/* Main Mobile-First Content Container (matches Header width & px-2 alignment across all 3 pages) */}
      <main id="main-content" tabIndex={-1} className="max-w-2xl mx-auto px-2 py-3.5 space-y-5 outline-none">
        {/* Screen 1: 무사고 카운터 (무재해 현황판) */}
        {activeTab === 'counter' && (
          <AccidentFreeCounter
            onGoToManual={() => handleSelectTab('manual')}
            onGoToIntro={() => handleSelectTab('intro')}
          />
        )}

        {/* Screen 2: 소개 (산림재난대응단 소개) */}
        {activeTab === 'intro' && (
          <TeamIntroduction
            onGoToManual={() => handleSelectTab('manual')}
            onGoToCounter={() => handleSelectTab('counter')}
          />
        )}

        {/* Screen 3: 작업메뉴얼 (숙지 및 체크리스트 & 서약) */}
        {activeTab === 'manual' && (
          <SafetyManual onBackToCounter={() => handleSelectTab('counter')} />
        )}

        {/* Screen 4: 관리자 전용 현황 (단일 관리자만 접근 가능) */}
        {activeTab === 'admin' && isAdmin && (
          <AdminDashboard onBackToCounter={() => handleSelectTab('counter')} />
        )}

        {/* Unfixed Bottom Tab Navigation for easy switching at end of page */}
        <BottomNavBar activeTab={activeTab} onSelectTab={handleSelectTab} />

        {/* Footer Notice */}
        <footer className="pt-4 pb-2 text-center text-xs text-stone-700 border-t border-stone-300 space-y-1">
          <p className="font-bold text-stone-900">
            산림청 및 지자체 산림재난대응단 안전보건관리 포털
          </p>
          <p>기준일: {safetyBoard.baseDateShortLabel} · 100% 무재해 달성을 향하여</p>
        </footer>
      </main>

      {/* Scroll-To-Top Floating Button (visible only after scrolling down) */}
      {showScrollTop && (
        <button
          onClick={handleScrollToTop}
          className="fixed bottom-5 right-4 z-40 flex items-center gap-1.5 px-4 py-3 bg-green-950/95 hover:bg-green-900 active:scale-95 text-yellow-300 border-2 border-yellow-400 rounded-full shadow-lg font-black text-sm min-h-[46px] transition-all"
          aria-label="화면 맨 위로 이동"
        >
          <ArrowUp className="w-4 h-4 stroke-[3]" aria-hidden="true" />
          <span>맨위로</span>
        </button>
      )}

      {/* Emergency Contact Direct Modal */}
      <EmergencyModal
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
      />
    </div>
  );
}

