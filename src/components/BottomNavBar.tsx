import React from 'react';
import { Clock, Users, BookOpen } from 'lucide-react';
import { ActiveTab } from '../types';

interface BottomNavBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  return (
    <nav
      className="bg-green-950 border-2 border-yellow-400 text-white rounded-3xl p-2 shadow-md"
      aria-label="하단 화면 전환 메뉴"
    >
      <div className="grid grid-cols-1 min-[300px]:grid-cols-3 gap-1.5 items-center">
        {/* Tab 1: 무사고 카운터 */}
        <button
          onClick={() => onSelectTab('counter')}
          className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all min-h-[54px] text-center break-keep ${
            activeTab === 'counter'
              ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
              : 'text-white hover:bg-green-900 font-bold'
          }`}
          aria-label="1번 화면: 무사고 카운터 현황판"
          aria-pressed={activeTab === 'counter'}
          aria-current={activeTab === 'counter' ? 'page' : undefined}
        >
          <Clock className={`w-5 h-5 ${activeTab === 'counter' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
          <span className="text-sm mt-1 tracking-tight">무사고 현황</span>
        </button>

        {/* Tab 2: 대응단 소개 */}
        <button
          onClick={() => onSelectTab('intro')}
          className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all min-h-[54px] text-center break-keep ${
            activeTab === 'intro'
              ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
              : 'text-white hover:bg-green-900 font-bold'
          }`}
          aria-label="2번 화면: 산림재난대응단 소개"
          aria-pressed={activeTab === 'intro'}
          aria-current={activeTab === 'intro' ? 'page' : undefined}
        >
          <Users className={`w-5 h-5 ${activeTab === 'intro' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
          <span className="text-sm mt-1 tracking-tight">대응단 소개</span>
        </button>

        {/* Tab 3: 작업 매뉴얼 */}
        <button
          onClick={() => onSelectTab('manual')}
          className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl transition-all min-h-[54px] text-center break-keep ${
            activeTab === 'manual'
              ? 'bg-yellow-400 text-green-950 font-black shadow-sm'
              : 'text-white hover:bg-green-900 font-bold'
          }`}
          aria-label="3번 화면: 작업 안전 매뉴얼"
          aria-pressed={activeTab === 'manual'}
          aria-current={activeTab === 'manual' ? 'page' : undefined}
        >
          <BookOpen className={`w-5 h-5 ${activeTab === 'manual' ? 'text-green-950' : 'text-yellow-400'}`} aria-hidden="true" />
          <span className="text-sm mt-1 tracking-tight">작업 매뉴얼</span>
        </button>
      </div>
    </nav>
  );
};
