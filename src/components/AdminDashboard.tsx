import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  Users,
  FileCheck2,
  RefreshCw,
  Clock,
  Calendar,
  Lock,
  ArrowLeft,
  CheckCircle2,
  Trash2,
  UserX,
  AlertTriangle,
  Search,
  BarChart3,
  Eye,
  TrendingUp,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { getLocalDateKey } from '../utils/browserStorage';
import {
  AdminPledgeRecord,
  deleteMemberAndPledgesAsAdmin,
  deleteMemberRecordOnlyAsAdmin,
  deleteSinglePledgeAsAdmin,
  extractDateInputFromIso,
  fetchAllPledgesForAdmin,
  MemberRecord,
  subscribeAdminSummaries,
  subscribeAllMembers,
  subscribeUsageStats,
  updateSafetyBoardConfig,
  UsageStatsRecord,
} from '../utils/firestoreService';

interface AdminDashboardProps {
  onBackToCounter: () => void;
}

type PendingDeleteAction =
  | { kind: 'member-only'; uid: string; label: string }
  | { kind: 'member-with-pledges'; uid: string; label: string }
  | { kind: 'pledge'; uid: string; dateKey: string; label: string };

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToCounter }) => {
  const { user, isAuthReady, isAdmin, safetyBoard, todayKey } = useFirebase();

  const canAccessAdmin = Boolean(isAuthReady && user && user.emailVerified && isAdmin);

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [pledges, setPledges] = useState<AdminPledgeRecord[]>([]);
  const [usageStats, setUsageStats] = useState<UsageStatsRecord[]>([]);
  const [membersLoading, setMembersLoading] = useState<boolean>(true);
  const [pledgesLoading, setPledgesLoading] = useState<boolean>(true);
  const [statsLoading, setStatsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionStatus, setActionStatus] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteAction | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [memberSearch, setMemberSearch] = useState<string>('');
  const [pledgeSearch, setPledgeSearch] = useState<string>('');
  const [visiblePledgesLimit, setVisiblePledgesLimit] = useState<number>(20);
  const [draftBaseDate, setDraftBaseDate] = useState<string>(() =>
    extractDateInputFromIso(safetyBoard.baseAccidentDate)
  );
  const [draftGoalDays, setDraftGoalDays] = useState<string>(() =>
    String(safetyBoard.targetGoalDays)
  );
  const [isSavingBoard, setIsSavingBoard] = useState<boolean>(false);
  const [boardSaveError, setBoardSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDraftBaseDate(extractDateInputFromIso(safetyBoard.baseAccidentDate));
    setDraftGoalDays(String(safetyBoard.targetGoalDays));
  }, [safetyBoard.baseAccidentDate, safetyBoard.targetGoalDays]);

  useEffect(() => {
    if (!pendingDelete) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        e.preventDefault();
        setPendingDelete(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pendingDelete, isDeleting]);

  const loadPledges = useCallback(async () => {
    if (!canAccessAdmin) return;
    setPledgesLoading(true);
    setLoadError(null);
    try {
      const records = await fetchAllPledgesForAdmin();
      setPledges(records);
    } catch {
      setLoadError('전체 서약 목록을 불러오는 중 권한 또는 네트워크 오류가 발생했습니다.');
    } finally {
      setPledgesLoading(false);
    }
  }, [canAccessAdmin]);

  useEffect(() => {
    if (!canAccessAdmin) {
      setMembers([]);
      setPledges([]);
      setUsageStats([]);
      return;
    }

    setMembersLoading(true);
    setStatsLoading(true);
    setLoadError(null);

    const unsubMembers = subscribeAllMembers(
      (list) => {
        setMembers(list);
        setMembersLoading(false);
      },
      () => {
        setLoadError('회원 목록을 불러오는 중 권한 오류가 발생했습니다.');
        setMembersLoading(false);
      }
    );

    const unsubSummaries = subscribeAdminSummaries(
      () => {
        void loadPledges();
      },
      () => {
        setLoadError('전체 서약 목록을 조회할 수 없습니다.');
        setPledgesLoading(false);
      }
    );

    const unsubUsageStats = subscribeUsageStats(
      (stats) => {
        setUsageStats(stats);
        setStatsLoading(false);
      },
      () => {
        setStatsLoading(false);
      }
    );

    return () => {
      unsubMembers();
      unsubSummaries();
      unsubUsageStats();
    };
  }, [canAccessAdmin, loadPledges]);

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !canAccessAdmin || isDeleting) return;
    if (pendingDelete.kind !== 'pledge' && user && pendingDelete.uid === user.uid) {
      setLoadError('관리자 계정은 삭제할 수 없습니다.');
      setPendingDelete(null);
      return;
    }
    setIsDeleting(true);
    setLoadError(null);
    setActionStatus(null);

    try {
      if (pendingDelete.kind === 'member-only') {
        await deleteMemberRecordOnlyAsAdmin(pendingDelete.uid);
        setActionStatus(`"${pendingDelete.label}" 회원 문서를 데이터베이스에서 삭제했습니다.`);
      } else if (pendingDelete.kind === 'member-with-pledges') {
        await deleteMemberAndPledgesAsAdmin(pendingDelete.uid);
        await loadPledges();
        setActionStatus(`"${pendingDelete.label}" 회원 정보와 작성한 서약을 모두 삭제했습니다.`);
      } else {
        await deleteSinglePledgeAsAdmin(pendingDelete.dateKey, pendingDelete.uid);
        await loadPledges();
        setActionStatus(`"${pendingDelete.label}" 서약 문서를 데이터베이스에서 삭제했습니다.`);
      }
      setPendingDelete(null);
    } catch {
      setLoadError('삭제 처리 중 권한 또는 네트워크 오류가 발생했습니다.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveSafetyBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canAccessAdmin || isSavingBoard) return;
    setBoardSaveError(null);
    setActionStatus(null);
    setIsSavingBoard(true);
    try {
      const cleanDate = draftBaseDate.trim();
      if (!cleanDate) {
        throw new Error('기준일을 선택해 주십시오.');
      }
      if (cleanDate > todayKey) {
        throw new Error('미래 날짜는 기준일로 설정할 수 없습니다. 오늘 또는 이전 날짜를 선택해 주세요.');
      }
      const goalNum = Number(draftGoalDays);
      if (!Number.isFinite(goalNum) || goalNum < 1 || goalNum > 3650) {
        throw new Error('목표 일수는 1일에서 3,650일 사이로 입력해 주십시오.');
      }
      await updateSafetyBoardConfig(user, cleanDate, goalNum);
      setActionStatus('무사고 기준일과 목표 일수가 Firebase에 저장되었습니다.');
    } catch (err) {
      setBoardSaveError(
        err instanceof Error ? err.message : '기준일 저장 중 오류가 발생했습니다.'
      );
    } finally {
      setIsSavingBoard(false);
    }
  };

  if (!canAccessAdmin) {
    return (
      <section className="bg-white rounded-3xl border-2 border-red-300 p-6 shadow-md text-center space-y-4">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto"
        >
          <Lock className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">
            관리자 전용 화면입니다
          </h2>
          <p className="text-sm sm:text-base text-slate-700 font-medium">
            지정된 관리자 계정으로 로그인한 경우에만 열람할 수 있습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToCounter}
          className="inline-flex items-center gap-2 px-5 py-3 bg-green-950 hover:bg-green-900 text-yellow-300 font-black rounded-xl text-sm sm:text-base min-h-[46px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>무사고 현황판으로 돌아가기</span>
        </button>
      </section>
    );
  }

  const pledgeCountByUid = pledges.reduce<Record<string, number>>((acc, item) => {
    acc[item.uid] = (acc[item.uid] || 0) + 1;
    return acc;
  }, {});

  const pledgeCountByDate = pledges.reduce<Record<string, number>>((acc, item) => {
    acc[item.dateKey] = (acc[item.dateKey] || 0) + 1;
    return acc;
  }, {});

  const usageByDate = usageStats.reduce<Record<string, UsageStatsRecord>>((acc, item) => {
    acc[item.dateKey] = item;
    return acc;
  }, {});

  const todayActiveMembers = members.filter(
    (m) => m.lastLoginAtMs > 0 && getLocalDateKey(new Date(m.lastLoginAtMs)) === todayKey
  ).length;
  const todayNewMembers = members.filter(
    (m) => m.firstLoginAtMs > 0 && getLocalDateKey(new Date(m.firstLoginAtMs)) === todayKey
  ).length;
  const todayPledgesCount = pledgeCountByDate[todayKey] || 0;
  const uniquePledgeMembers = new Set(pledges.map((p) => p.uid)).size;
  const participationRate =
    members.length > 0 ? Math.min(100, Math.round((uniquePledgeMembers / members.length) * 100)) : 0;
  const avgPledgesPerMember =
    members.length > 0 ? (pledges.length / members.length).toFixed(1) : '0.0';

  const todayUsage = usageByDate[todayKey] || {
    dateKey: todayKey,
    pageViews: 0,
    counterViews: 0,
    introViews: 0,
    manualViews: 0,
    audioPlays: 0,
    updatedAtMs: 0,
  };

  const totals = usageStats.reduce(
    (acc, item) => ({
      pageViews: acc.pageViews + item.pageViews,
      counterViews: acc.counterViews + item.counterViews,
      introViews: acc.introViews + item.introViews,
      manualViews: acc.manualViews + item.manualViews,
      audioPlays: acc.audioPlays + item.audioPlays,
    }),
    { pageViews: 0, counterViews: 0, introViews: 0, manualViews: 0, audioPlays: 0 }
  );

  // Build last 7 days real trend (oldest -> today)
  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const dateKey = getLocalDateKey(d);
    const shortLabel = `${d.getMonth() + 1}/${d.getDate()}`;
    const stat = usageByDate[dateKey];
    return {
      dateKey,
      shortLabel,
      isToday: dateKey === todayKey,
      pageViews: stat?.pageViews || 0,
      pledges: pledgeCountByDate[dateKey] || 0,
    };
  });

  const maxTrendValue = Math.max(
    1,
    ...last7Days.map((d) => Math.max(d.pageViews, d.pledges))
  );

  const featureBreakdown = [
    {
      label: '무사고 현황판 조회',
      count: totals.counterViews,
      barColor: 'bg-green-800',
    },
    {
      label: '대응단 소개 조회',
      count: totals.introViews,
      barColor: 'bg-emerald-700',
    },
    {
      label: '작업 매뉴얼 조회',
      count: totals.manualViews,
      barColor: 'bg-teal-700',
    },
    {
      label: 'AI 음성 안내 재생',
      count: totals.audioPlays,
      barColor: 'bg-amber-500',
    },
    {
      label: '안전 서약 제출 완료',
      count: pledges.length,
      barColor: 'bg-yellow-500',
    },
  ];
  const maxFeatureCount = Math.max(1, ...featureBreakdown.map((f) => f.count));

  const trimmedQuery = memberSearch.trim().toLowerCase();
  const filteredMembers = trimmedQuery
    ? members.filter((m) => m.name.toLowerCase().includes(trimmedQuery))
    : members;

  const trimmedPledgeQuery = pledgeSearch.trim().toLowerCase();
  const filteredPledges = trimmedPledgeQuery
    ? pledges.filter(
        (p) =>
          p.memberName.toLowerCase().includes(trimmedPledgeQuery) ||
          p.dateKey.toLowerCase().includes(trimmedPledgeQuery)
      )
    : pledges;
  const visiblePledges = filteredPledges.slice(0, visiblePledgesLimit);
  const hasMorePledges = filteredPledges.length > visiblePledgesLimit;

  return (
    <section className="space-y-6">
      {/* 1. Admin Header Banner */}
      <div className="bg-green-950 text-white rounded-3xl p-5 sm:p-7 border-2 border-yellow-400 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-yellow-400 font-bold text-sm mb-1">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              <span>관리자 전용 통합 현황</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              통계 · 회원 · 서약 관리
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void loadPledges()}
            disabled={pledgesLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-yellow-400 hover:bg-yellow-300 text-green-950 font-black text-sm rounded-xl shadow-sm min-h-[44px] disabled:opacity-70"
            aria-label="관리자 현황 새로고침"
          >
            <RefreshCw className={`w-4 h-4 ${pledgesLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>새로고침</span>
          </button>
        </div>

        <p className="mt-2 text-sm sm:text-base text-green-100 font-medium leading-relaxed">
          페이지 사용자 통계와 이용 건수, 단원 목록, 안전 서약 내역을 실시간으로 확인하고 관리합니다. 화면에는 단원 이름만 표시됩니다.
        </p>

        {/* Summary KPI Grid (4 Real-Time Cards) */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
          <div className="bg-green-900/90 border border-green-700 rounded-2xl p-3.5 sm:p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-green-200">등록 단원</span>
              <Users className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-yellow-300 tabular-numbers">
              {members.length}
              <span className="text-sm sm:text-base text-white ml-1">명</span>
            </div>
            <div className="text-xs font-semibold text-green-100 tabular-numbers">
              오늘 접속 {todayActiveMembers}명 · 신규 {todayNewMembers}명
            </div>
          </div>

          <div className="bg-green-900/90 border border-green-700 rounded-2xl p-3.5 sm:p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-green-200">누적 안전 서약</span>
              <FileCheck2 className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-yellow-300 tabular-numbers">
              {pledges.length}
              <span className="text-sm sm:text-base text-white ml-1">건</span>
            </div>
            <div className="text-xs font-semibold text-green-100 tabular-numbers">
              오늘 완료 {todayPledgesCount}건
            </div>
          </div>

          <div className="bg-green-900/90 border border-green-700 rounded-2xl p-3.5 sm:p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-green-200">페이지 이용</span>
              <Eye className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-yellow-300 tabular-numbers">
              {totals.pageViews.toLocaleString()}
              <span className="text-sm sm:text-base text-white ml-1">회</span>
            </div>
            <div className="text-xs font-semibold text-green-100 tabular-numbers">
              오늘 방문 {todayUsage.pageViews.toLocaleString()}회
            </div>
          </div>

          <div className="bg-green-900/90 border border-green-700 rounded-2xl p-3.5 sm:p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-green-200">서약 참여 · 음성</span>
              <TrendingUp className="w-4 h-4 text-yellow-300 shrink-0" aria-hidden="true" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-yellow-300 tabular-numbers">
              {participationRate}
              <span className="text-sm sm:text-base text-white ml-0.5">%</span>
            </div>
            <div className="text-xs font-semibold text-green-100 tabular-numbers">
              회원당 {avgPledgesPerMember}건 · 음성 {totals.audioPlays}회
            </div>
          </div>
        </div>
      </div>

      {/* 1.2 User Statistics & Usage Metrics Dashboard */}
      <div className="bg-white rounded-3xl border-2 border-slate-300 p-5 sm:p-6 shadow-md space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-green-900" aria-hidden="true" />
            <h3 className="text-xl font-black text-slate-900">사용자 통계 및 이용 현황</h3>
          </div>
          <span className="text-xs font-black bg-green-100 text-green-950 border border-green-300 px-3 py-1 rounded-full tabular-numbers">
            실시간 집계 ({usageStats.length}일 기록)
          </span>
        </div>

        {/* 7-Day Daily Trend Chart */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              최근 7일 일별 이용 및 서약 추이
            </h4>
            <div className="flex items-center gap-3 text-xs font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-green-800 inline-block" aria-hidden="true" />
                <span>페이지 이용</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-amber-400 inline-block" aria-hidden="true" />
                <span>서약 완료</span>
              </span>
            </div>
          </div>

          {statsLoading ? (
            <div className="h-36 rounded-2xl bg-slate-100 animate-pulse" />
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-4">
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 items-end h-36 pt-5">
                {last7Days.map((day) => {
                  const viewHeightPct =
                    day.pageViews > 0 ? Math.max(10, Math.round((day.pageViews / maxTrendValue) * 100)) : 4;
                  const pledgeHeightPct =
                    day.pledges > 0 ? Math.max(10, Math.round((day.pledges / maxTrendValue) * 100)) : 4;
                  return (
                    <div
                      key={day.dateKey}
                      className="flex flex-col items-center justify-end h-full gap-1.5"
                    >
                      <div className="flex items-end justify-center gap-1 w-full flex-1">
                        <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[18px]">
                          <span className="text-xs font-black text-green-950 tabular-numbers mb-0.5 leading-none">
                            {day.pageViews > 0 ? day.pageViews : ''}
                          </span>
                          <motion.div
                            initial={false}
                            animate={{ height: `${viewHeightPct}%` }}
                            transition={{ duration: 0.35 }}
                            className={`w-full rounded-t-md ${
                              day.pageViews > 0 ? 'bg-green-800' : 'bg-slate-200'
                            }`}
                            title={`${day.dateKey} 페이지 이용 ${day.pageViews}회`}
                          />
                        </div>
                        <div className="flex flex-col items-center justify-end h-full flex-1 max-w-[18px]">
                          <span className="text-xs font-black text-amber-900 tabular-numbers mb-0.5 leading-none">
                            {day.pledges > 0 ? day.pledges : ''}
                          </span>
                          <motion.div
                            initial={false}
                            animate={{ height: `${pledgeHeightPct}%` }}
                            transition={{ duration: 0.35 }}
                            className={`w-full rounded-t-md ${
                              day.pledges > 0 ? 'bg-amber-400' : 'bg-slate-200'
                            }`}
                            title={`${day.dateKey} 서약 완료 ${day.pledges}건`}
                          />
                        </div>
                      </div>
                      <span
                        className={`text-xs font-black tabular-numbers leading-none ${
                          day.isToday
                            ? 'text-green-950 bg-yellow-300 px-1.5 py-0.5 rounded'
                            : 'text-slate-700'
                        }`}
                      >
                        {day.isToday ? '오늘' : day.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Feature Breakdown Bars */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm sm:text-base font-black text-slate-900">
              기능별 누적 이용 건수
            </h4>
            <span className="text-xs font-bold text-slate-600 tabular-numbers">
              오늘 탭 조회: 현황 {todayUsage.counterViews} · 소개 {todayUsage.introViews} · 매뉴얼 {todayUsage.manualViews}
            </span>
          </div>

          <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-4">
            {featureBreakdown.map((item) => {
              const widthPct = item.count > 0 ? Math.max(4, Math.round((item.count / maxFeatureCount) * 100)) : 0;
              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs sm:text-sm font-black text-slate-800">
                    <span>{item.label}</span>
                    <span className="tabular-numbers text-green-950">
                      {item.count.toLocaleString()}건
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ duration: 0.4 }}
                      className={`h-full rounded-full ${item.barColor}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {actionStatus && (
        <div
          role="status"
          className="bg-green-50 border-2 border-green-400 text-green-950 text-sm font-bold px-4 py-3 rounded-2xl flex items-center justify-between gap-2"
        >
          <span>{actionStatus}</span>
          <button
            type="button"
            onClick={() => setActionStatus(null)}
            className="text-xs font-black px-3 py-2 rounded-lg bg-green-200 hover:bg-green-300 text-green-950 shrink-0 min-h-[44px]"
          >
            닫기
          </button>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="bg-red-50 border-2 border-red-300 text-red-900 text-sm font-bold px-4 py-3 rounded-2xl"
        >
          {loadError}
        </div>
      )}

      {/* 1.5 Accident-Free Base Date & Goal Configuration Card */}
      <form
        onSubmit={handleSaveSafetyBoard}
        className="bg-white rounded-3xl border-2 border-slate-300 p-5 sm:p-6 shadow-md space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-green-900" aria-hidden="true" />
            <h3 className="text-xl font-black text-slate-900">무사고 기준일 변경</h3>
          </div>
          <span className="text-xs sm:text-sm font-black bg-yellow-100 text-amber-950 border border-yellow-300 px-3 py-1 rounded-full">
            현재: {safetyBoard.baseDateLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="adminBaseDateInput" className="block text-xs sm:text-sm font-black text-slate-800 mb-1">
              기준일 (00시 기준)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="adminBaseDateInput"
                type="date"
                required
                max={todayKey}
                value={draftBaseDate}
                onChange={(e) => {
                  setDraftBaseDate(e.target.value);
                  setBoardSaveError(null);
                }}
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-slate-50 text-slate-900 font-bold text-sm border-2 border-slate-300 focus:border-green-800 min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => {
                  setDraftBaseDate(todayKey);
                  setBoardSaveError(null);
                }}
                className="px-3 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black text-xs sm:text-sm min-h-[44px] shrink-0"
              >
                오늘로 리셋
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="adminGoalDaysInput" className="block text-xs sm:text-sm font-black text-slate-800 mb-1">
              차수별 목표 주기 (일)
            </label>
            <input
              id="adminGoalDaysInput"
              type="number"
              min={1}
              max={3650}
              required
              value={draftGoalDays}
              onChange={(e) => {
                setDraftGoalDays(e.target.value);
                setBoardSaveError(null);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 text-slate-900 font-bold text-sm border-2 border-slate-300 focus:border-green-800 min-h-[44px]"
            />
          </div>
        </div>

        {boardSaveError && (
          <p role="alert" className="text-xs sm:text-sm font-bold text-red-800 bg-red-50 border border-red-300 rounded-xl px-3 py-2">
            {boardSaveError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs font-semibold text-slate-600">
            기준일을 리셋·저장하면 1차 목표부터 다시 시작하며, 목표 주기 달성 시 2차·3차로 자동 이어집니다.
          </p>
          <button
            type="submit"
            disabled={isSavingBoard}
            className="px-5 py-2.5 rounded-xl bg-green-950 hover:bg-green-900 text-yellow-300 font-black text-sm min-h-[44px] shadow-sm disabled:opacity-60"
          >
            {isSavingBoard ? '저장 중...' : '기준일 저장'}
          </button>
        </div>
      </form>

      {/* 2. Member List Card (회원 목록 - 이름만 표시) */}
      <div className="bg-white rounded-3xl border-2 border-slate-300 p-5 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-green-900" aria-hidden="true" />
            <h3 className="text-xl font-black text-slate-900">회원 목록</h3>
          </div>
          <span className="text-sm font-black bg-green-100 text-green-950 border border-green-300 px-3 py-1 rounded-full tabular-numbers">
            총 {members.length}명
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="회원 이름 검색..."
              aria-label="회원 이름 검색"
              className="w-full pl-9 pr-3 py-2 text-sm font-bold rounded-xl border border-slate-300 focus:border-green-800 bg-slate-50 text-slate-900 placeholder:text-slate-500 min-h-[44px]"
            />
          </div>
          <p className="text-xs font-semibold text-slate-600 break-keep">
            회원 지우기: 회원 정보와 작성한 서약을 함께 삭제
          </p>
        </div>

        {membersLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center text-sm font-bold text-slate-700">
            {members.length === 0
              ? '아직 로그인 기록이 저장된 회원이 없습니다.'
              : '검색 결과에 해당하는 회원이 없습니다.'}
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filteredMembers.map((member, idx) => {
              const memberPledgeCount = pledgeCountByUid[member.uid] || 0;
              const isProtectedAdmin = Boolean(user && member.uid === user.uid);
              return (
              <li
                key={member.uid}
                className={`border rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 ${
                  isProtectedAdmin
                    ? 'bg-green-50/70 border-green-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-green-900 text-yellow-300 font-black text-sm flex items-center justify-center shrink-0 tabular-numbers">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base sm:text-lg font-black text-slate-900 truncate">
                        {member.name}
                      </span>
                      {isProtectedAdmin && (
                        <span className="inline-flex items-center gap-1 text-xs font-black bg-green-950 text-yellow-300 border border-yellow-400 px-2 py-0.5 rounded-md">
                          <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>관리자</span>
                        </span>
                      )}
                      <span className="text-xs font-black bg-green-100 text-green-900 border border-green-300 px-2 py-0.5 rounded-md tabular-numbers">
                        서약 {memberPledgeCount}건
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-700 font-semibold mt-0.5 tabular-numbers">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-green-800 shrink-0" aria-hidden="true" />
                        <span>처음 로그인: {member.firstLoginLabel}</span>
                      </span>
                      <span>최근 접속: {member.lastLoginLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {isProtectedAdmin ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      aria-label="관리자 계정은 삭제할 수 없습니다"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 text-slate-700 border border-slate-300 text-xs font-black min-h-[44px] cursor-not-allowed"
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                      <span>관리자 삭제 잠금</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: 'member-only',
                            uid: member.uid,
                            label: member.name,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-red-50 text-red-700 border border-red-300 text-xs font-black min-h-[44px]"
                        aria-label={`${member.name} 회원 문서 지우기`}
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>지우기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: 'member-with-pledges',
                            uid: member.uid,
                            label: member.name,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black min-h-[44px] shadow-sm"
                        aria-label={`${member.name} 회원 정보와 서약 모두 지우기`}
                      >
                        <UserX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>회원 지우기</span>
                      </button>
                    </>
                  )}
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 3. All Safety Pledges List Card (전체 서약 목록 - 이름만 표시) */}
      <div className="bg-white rounded-3xl border-2 border-slate-300 p-5 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-5 h-5 text-green-900" aria-hidden="true" />
            <h3 className="text-xl font-black text-slate-900">전체 서약(점검) 목록</h3>
          </div>
          <span className="text-sm font-black bg-amber-100 text-amber-950 border border-amber-300 px-3 py-1 rounded-full tabular-numbers">
            총 {pledges.length}건
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            value={pledgeSearch}
            onChange={(e) => {
              setPledgeSearch(e.target.value);
              setVisiblePledgesLimit(20);
            }}
            placeholder="이름 또는 날짜(예: 2026-11-29) 검색..."
            aria-label="서약 이름 또는 날짜 검색"
            className="w-full pl-9 pr-3 py-2 text-sm font-bold rounded-xl border border-slate-300 focus:border-green-800 bg-slate-50 text-slate-900 placeholder:text-slate-500 min-h-[44px]"
          />
        </div>

        {pledgesLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filteredPledges.length === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center text-sm font-bold text-slate-700">
            {pledges.length === 0
              ? '아직 등록된 안전 서약 내역이 없습니다.'
              : '검색 결과에 해당하는 서약 내역이 없습니다.'}
          </div>
        ) : (
          <div className="space-y-3">
            <ul className="space-y-2.5">
              {visiblePledges.map((pledge, idx) => (
                <li
                  key={pledge.id}
                  className="bg-green-50/60 border border-green-200 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-yellow-400 text-green-950 font-black text-sm flex items-center justify-center shrink-0 tabular-numbers">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base sm:text-lg font-black text-slate-900">
                          {pledge.memberName}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-black bg-green-900 text-yellow-300 px-2 py-0.5 rounded-md">
                          <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>5대 수칙 {pledge.checkedCount}/5 완료</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 font-semibold mt-1 tabular-numbers">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-green-800 shrink-0" aria-hidden="true" />
                          <span>{pledge.dateKey}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-green-800 shrink-0" aria-hidden="true" />
                          <span>확인 시각: {pledge.timeLabel || pledge.updatedAtLabel}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setPendingDelete({
                        kind: 'pledge',
                        uid: pledge.uid,
                        dateKey: pledge.dateKey,
                        label: `${pledge.memberName} (${pledge.dateKey})`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-red-50 text-red-700 border border-red-300 text-xs font-black min-h-[44px] shrink-0"
                    aria-label={`${pledge.memberName} ${pledge.dateKey} 서약 지우기`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>지우기</span>
                  </button>
                </li>
              ))}
            </ul>

            {hasMorePledges && (
              <button
                type="button"
                onClick={() => setVisiblePledgesLimit((prev) => prev + 20)}
                className="w-full py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-sm border border-slate-300 min-h-[44px]"
              >
                더 보기 ({visiblePledges.length} / {filteredPledges.length}건 표시 중)
              </button>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={() => {
            if (!isDeleting) setPendingDelete(null);
          }}
        >
          <div className="w-full max-w-2xl mx-auto px-2 h-full flex items-stretch">
            <div className="w-full h-full bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-white rounded-3xl border-4 border-red-500 p-5 sm:p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="w-12 h-12 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center shrink-0"
                  >
                    <AlertTriangle className="w-7 h-7" />
                  </div>
                  <div>
                    <h4
                      id="delete-confirm-title"
                      className="text-lg sm:text-xl font-black text-slate-900 leading-snug"
                    >
                      정말 지울까요? 되돌릴 수 없어요
                    </h4>
                    <p className="text-xs sm:text-sm font-bold text-slate-700 mt-1">
                      {pendingDelete.kind === 'member-only'
                        ? `대상: ${pendingDelete.label} (회원 기록 문서)`
                        : pendingDelete.kind === 'member-with-pledges'
                        ? `대상: ${pendingDelete.label} (회원 정보 + 작성한 모든 서약)`
                        : `대상: ${pendingDelete.label} 서약 기록`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => setPendingDelete(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-sm min-h-[44px] disabled:opacity-60"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={() => void handleConfirmDelete()}
                    className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-sm min-h-[44px] shadow-sm disabled:opacity-60"
                  >
                    {isDeleting ? '삭제 중...' : '지우기'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
