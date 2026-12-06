import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Shield,
  Clock,
  Flame,
  Wind,
  Droplets,
  ArrowRight,
  Award,
  AlertCircle,
  MapPin,
  Thermometer,
  RefreshCw,
  Mountain,
  Quote,
  Users,
  CheckCircle2,
  LogIn,
} from 'lucide-react';
import { TimeElapsed } from '../types';
import { getDailySafetyQuote } from '../data/safetyQuotes';
import { fetchMasanHappoWeather, MasanWeatherData } from '../utils/weatherService';
import { getCachedWeather, saveCachedWeather } from '../utils/browserStorage';
import { useFirebase } from '../contexts/FirebaseContext';
import { extractDateInputFromIso } from '../utils/firestoreService';

interface AccidentFreeCounterProps {
  onGoToManual: () => void;
  onGoToIntro: () => void;
}

export const AccidentFreeCounter: React.FC<AccidentFreeCounterProps> = ({
  onGoToManual,
  onGoToIntro,
}) => {
  const { user, isAuthReady, safetyBoard, dailySummary, signInWithGoogle, isSigningIn } =
    useFirebase();

  const [elapsed, setElapsed] = useState<TimeElapsed>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalHours: 0,
  });

  const [currentTimeStr, setCurrentTimeStr] = useState<string>('');
  const [todayLabel, setTodayLabel] = useState<string>('');
  const [dailyQuote, setDailyQuote] = useState(() => getDailySafetyQuote());

  const initialCache = getCachedWeather();
  const [weather, setWeather] = useState<MasanWeatherData | null>(
    () => initialCache?.data ?? null
  );
  const [weatherLoading, setWeatherLoading] = useState<boolean>(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [isUsingCachedWeather, setIsUsingCachedWeather] = useState<boolean>(false);
  const [cachedSavedAt, setCachedSavedAt] = useState<string>(
    () => initialCache?.savedAtLabel ?? ''
  );

  const loadWeather = async () => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const data = await fetchMasanHappoWeather();
      const saved = saveCachedWeather(data);
      setWeather(data);
      setIsUsingCachedWeather(false);
      setCachedSavedAt(saved.savedAtLabel);
    } catch (err) {
      const fallback = getCachedWeather();
      if (fallback) {
        setWeather((prev) => prev ?? fallback.data);
        setCachedSavedAt(fallback.savedAtLabel);
        setIsUsingCachedWeather(true);
        setWeatherError(null);
      } else {
        setWeatherError(
          err instanceof Error ? err.message : '실시간 기상 정보를 불러오지 못했습니다.'
        );
      }
    } finally {
      setWeatherLoading(false);
    }
  };

  useEffect(() => {
    loadWeather();
    const intervalId = setInterval(loadWeather, 10 * 60 * 1000);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const baseDateMs = new Date(safetyBoard.baseAccidentDate).getTime();
    const validBaseMs = Number.isFinite(baseDateMs)
      ? baseDateMs
      : new Date('2026-10-30T00:00:00+09:00').getTime();

    const calculateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleDateString('ko-KR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          weekday: 'short',
        }) + ' ' + now.toLocaleTimeString('ko-KR', { hour12: false })
      );
      setTodayLabel(
        now.toLocaleDateString('ko-KR', {
          month: 'long',
          day: 'numeric',
        })
      );
      setDailyQuote(getDailySafetyQuote(now));

      const diffMs = Math.max(0, now.getTime() - validBaseMs);
      const totalSeconds = Math.floor(diffMs / 1000);
      const days = Math.floor(totalSeconds / 86400);
      const hours = Math.floor((totalSeconds % 86400) / 3600);
      const minutes = Math.floor((totalSeconds % 3600) / 60);
      const seconds = totalSeconds % 60;
      const totalHours = Math.floor(totalSeconds / 3600);

      setElapsed({
        days,
        hours,
        minutes,
        seconds,
        totalHours,
      });
    };

    calculateTime();
    const timer = setInterval(calculateTime, 1000);
    return () => clearInterval(timer);
  }, [safetyBoard.baseAccidentDate]);

  const targetGoalDays = Math.max(1, safetyBoard.targetGoalDays || 30);
  const completedPhases = Math.floor(elapsed.days / targetGoalDays);
  const currentPhase = completedPhases + 1;
  const currentPhaseDays = elapsed.days % targetGoalDays;
  const remainingPhaseDays = targetGoalDays - currentPhaseDays;
  const cumulativeGoalDays = currentPhase * targetGoalDays;
  const progressPercent = Math.min(
    100,
    Math.round((currentPhaseDays / targetGoalDays) * 100)
  );
  const rawBaseMs = new Date(safetyBoard.baseAccidentDate).getTime();
  const validBaseDateMs = Number.isFinite(rawBaseMs)
    ? rawBaseMs
    : new Date('2026-10-30T00:00:00+09:00').getTime();
  const phaseStartKst = new Date(
    validBaseDateMs + completedPhases * targetGoalDays * 86_400_000 + 9 * 3_600_000
  );
  const phaseStartShortTag = `${String(phaseStartKst.getUTCFullYear()).slice(-2)}.${String(
    phaseStartKst.getUTCMonth() + 1
  ).padStart(2, '0')}.${String(phaseStartKst.getUTCDate()).padStart(2, '0')}`;

  return (
    <section className="space-y-6">
      {/* 1. Main High-Contrast Electronic Safety Board (안전제일 무재해 현황판) */}
      <div className="bg-gradient-to-b from-green-950 via-green-900 to-green-950 text-white rounded-3xl border-4 border-yellow-400 p-5 sm:p-7 shadow-xl overflow-hidden relative">
        {/* Top Header Badge Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-green-800/80">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-yellow-400 text-green-950 font-black text-xl flex items-center justify-center shrink-0"
            >
              ✚
            </span>
            <span className="text-base sm:text-lg font-black text-yellow-300 tracking-wide">
              무재해 목표 달성 현황판
            </span>
          </div>

          <div className="text-xs sm:text-sm font-semibold text-green-200 tabular-numbers bg-green-900/90 px-3 py-1.5 rounded-lg border border-green-700">
            실시간: {currentTimeStr || '시간 집계 중...'}
          </div>
        </div>

        {/* Safety Title Banner */}
        <div className="mt-4 mb-2 text-center space-y-2">
          <p className="text-sm sm:text-base font-bold text-yellow-200">
            산림재난대응단 무사고 연속 기록
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-green-200">
            <span>
              최근 사고 발생일:{' '}
              <strong className="text-white underline decoration-yellow-400 underline-offset-4">
                {safetyBoard.baseDateLabel}
              </strong>
            </span>
          </div>
        </div>

        {/* Hero Motion Graphic Numbers: Days & Live Ticker */}
        <div className="my-5 bg-gradient-to-b from-[#071f12] to-[#04140b] rounded-2xl p-4 sm:p-6 border border-yellow-400/35 shadow-[inset_0_2px_10px_rgba(0,0,0,0.55),0_12px_28px_-8px_rgba(0,0,0,0.55)] text-center">
          <div className="text-xs sm:text-sm font-bold text-green-200/90 tracking-wide mb-2.5">
            현재 연속 무사고
          </div>

          {/* Giant Days Display with modern matte 3D tactile block */}
          <div className="flex items-center justify-center gap-2.5 sm:gap-3">
            <div className="inline-flex items-center justify-center min-w-[104px] sm:min-w-[132px] px-5 sm:px-7 py-2 sm:py-3 rounded-2xl bg-gradient-to-b from-[#18412a] to-[#0e291a] border border-yellow-400/55 border-b-[6px] border-b-[#6b4f07] shadow-[0_14px_26px_-6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <AnimatePresence mode="popLayout">
                <motion.span
                  key={elapsed.days}
                  initial={{ opacity: 0.6, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.2 }}
                  className="text-6xl sm:text-7xl md:text-8xl font-black text-[#fde047] tracking-tight tabular-numbers leading-none [text-shadow:0_2px_0_#a16207,0_4px_0_#713f12,0_8px_16px_rgba(0,0,0,0.45)]"
                >
                  {elapsed.days}
                </motion.span>
              </AnimatePresence>
            </div>
            <span className="text-3xl sm:text-4xl md:text-5xl font-black text-stone-100 [text-shadow:0_2px_6px_rgba(0,0,0,0.45)]">
              일
            </span>
          </div>

          {/* Real-time Hours / Minutes / Seconds matte 3D segment cards */}
          <div className="mt-5 grid grid-cols-1 min-[240px]:grid-cols-3 gap-2.5 sm:gap-4 max-w-sm mx-auto">
            {/* Hours */}
            <div className="bg-gradient-to-b from-[#18412a] to-[#0e291a] border border-yellow-400/55 border-b-[5px] border-b-[#6b4f07] rounded-2xl p-2.5 sm:p-3.5 text-center shadow-[0_10px_22px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <div className="text-2xl sm:text-3xl font-black text-[#fef08a] tracking-tight tabular-numbers leading-none [text-shadow:0_2px_0_rgba(113,63,18,0.85),0_6px_12px_rgba(0,0,0,0.4)]">
                {String(elapsed.hours).padStart(2, '0')}
              </div>
              <div className="text-xs sm:text-sm font-bold text-green-200/90 mt-1.5">
                시간
              </div>
            </div>

            {/* Minutes */}
            <div className="bg-gradient-to-b from-[#18412a] to-[#0e291a] border border-yellow-400/55 border-b-[5px] border-b-[#6b4f07] rounded-2xl p-2.5 sm:p-3.5 text-center shadow-[0_10px_22px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <div className="text-2xl sm:text-3xl font-black text-[#fef08a] tracking-tight tabular-numbers leading-none [text-shadow:0_2px_0_rgba(113,63,18,0.85),0_6px_12px_rgba(0,0,0,0.4)]">
                {String(elapsed.minutes).padStart(2, '0')}
              </div>
              <div className="text-xs sm:text-sm font-bold text-green-200/90 mt-1.5">
                분
              </div>
            </div>

            {/* Seconds (Animated Motion) */}
            <div className="bg-gradient-to-b from-[#18412a] to-[#0e291a] border border-yellow-400/55 border-b-[5px] border-b-[#6b4f07] rounded-2xl p-2.5 sm:p-3.5 text-center shadow-[0_10px_22px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]">
              <AnimatePresence mode="popLayout">
                <motion.div
                  key={elapsed.seconds}
                  initial={{ opacity: 0.4, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.15 }}
                  className="text-2xl sm:text-3xl font-black text-[#fde047] tracking-tight tabular-numbers leading-none [text-shadow:0_2px_0_rgba(133,77,14,0.9),0_6px_12px_rgba(0,0,0,0.45)]"
                >
                  {String(elapsed.seconds).padStart(2, '0')}
                </motion.div>
              </AnimatePresence>
              <div className="text-xs sm:text-sm font-bold text-yellow-200 mt-1.5">
                초
              </div>
            </div>
          </div>

          {/* Cumulative Safe Hours Ticker */}
          <div className="mt-4 pt-3 border-t border-green-800/80 flex flex-wrap items-center justify-center gap-1.5 text-sm sm:text-base text-green-100">
            <Clock className="w-5 h-5 text-yellow-400 shrink-0" aria-hidden="true" />
            <span>
              총 누적 무재해 시간:{' '}
              <strong className="inline-flex items-center px-2.5 py-0.5 mx-0.5 rounded-lg bg-gradient-to-b from-[#18412a] to-[#0e291a] border border-yellow-400/50 border-b-[3px] border-b-[#6b4f07] shadow-[0_4px_10px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)] text-[#fde047] text-lg font-black tabular-numbers [text-shadow:0_1px_0_#713f12,0_3px_6px_rgba(0,0,0,0.4)]">
                {elapsed.totalHours.toLocaleString()}
              </strong>
              시간 무사고 연속 근무 중
            </span>
          </div>
        </div>

        {/* Milestone Progress (1차, 2차, 3차... sequential phases) */}
        <div className="bg-green-900/80 rounded-2xl p-4 border border-green-700 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:text-base font-bold">
            <span className="flex flex-wrap items-center gap-1.5 text-yellow-300">
              <Award className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {currentPhase}차 무사고 목표 ({cumulativeGoalDays}일)
              </span>
              {completedPhases > 0 && (
                <span className="text-xs font-black bg-yellow-400/20 text-yellow-200 border border-yellow-400/40 px-2 py-0.5 rounded-md">
                  {completedPhases}차 달성 완료
                </span>
              )}
            </span>
            <span className="text-white tabular-numbers">
              {progressPercent}% 달성 ({currentPhaseDays} / {targetGoalDays}일)
            </span>
          </div>

          {/* High visibility progress bar */}
          <div className="w-full bg-green-950 h-5 rounded-full overflow-hidden p-0.5 border border-green-700">
            <motion.div
              className="bg-gradient-to-r from-yellow-500 to-yellow-300 h-full rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>

          <div className="flex flex-wrap justify-between gap-1 text-xs text-green-300 font-semibold">
            <span>{currentPhase}차 시작 ({phaseStartShortTag})</span>
            <span>
              {completedPhases > 0 && currentPhaseDays === 0
                ? `${completedPhases}차 목표 달성! ${currentPhase}차 목표 시작`
                : `${currentPhase}차 목표까지 ${remainingPhaseDays}일 남음`}
            </span>
            <span>{currentPhase}차 목표 ({cumulativeGoalDays}일)</span>
          </div>
        </div>

        {/* Team-Wide Daily Pledge Aggregation Summary (Firebase Realtime) */}
        <div className="mt-4 bg-green-900/75 rounded-2xl p-4 border border-green-700/90 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm sm:text-base font-black text-yellow-300">
              <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>오늘 단원 안전 서약 현황</span>
            </div>
            {isAuthReady && user && user.emailVerified ? (
              <span className="text-xs sm:text-sm font-black bg-yellow-400 text-green-950 px-3 py-1 rounded-full tabular-numbers">
                오늘 총 {dailySummary?.pledgeCount ?? 0}명 완료
              </span>
            ) : (
              <span className="text-xs font-bold text-green-200 bg-green-950/80 px-2.5 py-1 rounded-lg border border-green-700">
                실시간 집계 연동
              </span>
            )}
          </div>

          {isAuthReady && user && user.emailVerified ? (
            dailySummary && dailySummary.recentNames.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {dailySummary.recentNames.map((entry, idx) => {
                  const match = entry.match(/^(.*)\s(\([^)]+\))$/);
                  const formattedEntry = match
                    ? `${match[1].trim().slice(0, 6)} ${match[2]}`
                    : entry.trim().slice(0, 6);
                  return (
                    <span
                      key={`${entry}-${idx}`}
                      className="inline-flex items-center gap-1 text-xs font-bold bg-green-950/90 text-green-100 border border-green-600 px-2.5 py-1 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-yellow-400 shrink-0" aria-hidden="true" />
                      <span>{formattedEntry}</span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-green-100 font-medium">
                아직 오늘 출동 전 서약을 완료한 단원이 없습니다. 작업 매뉴얼 탭에서 첫 번째 서약을 등록해 주세요.
              </p>
            )
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs sm:text-sm text-green-100 font-medium">
                Google 계정으로 로그인하면 오늘 서약한 단원 집계 현황을 실시간으로 확인할 수 있습니다.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-green-950 text-xs sm:text-sm font-black flex items-center gap-1.5 min-h-[44px] shrink-0 disabled:opacity-70"
              >
                <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{isSigningIn ? '로그인 중...' : 'Google 로그인'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Daily Rotating Safety Quote of the Day (오늘의 안전 명언) */}
        <div
          className="mt-5 bg-yellow-400 text-green-950 py-4 px-4 sm:px-5 rounded-2xl shadow-md text-center space-y-1.5"
          aria-label="오늘의 안전 명언"
        >
          <div className="flex items-center justify-center gap-1.5 text-xs sm:text-sm font-black text-green-950">
            <Quote className="w-4 h-4 fill-green-900/20 shrink-0" aria-hidden="true" />
            <span>오늘의 안전 명언{todayLabel ? ` · ${todayLabel}` : ''}</span>
          </div>
          <p className="text-lg sm:text-xl font-black tracking-tight text-green-950 leading-snug break-keep">
            “{dailyQuote.text}”
          </p>
          <p className="text-xs sm:text-sm font-bold text-green-950 break-keep">
            {dailyQuote.subtext}
          </p>
        </div>
      </div>

      {/* 2. Today's Forest Weather & Wildfire Danger Status (실시간 연동 - 창원시 마산합포구) */}
      <div className="bg-white rounded-3xl border-2 border-slate-300 p-5 sm:p-6 shadow-md space-y-4">
        {/* Top Header Row with Location Tag & Dynamic Flame Icon */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <motion.div
              animate={{
                scale: [1, 1.2, 0.96, 1.15, 1],
                rotate: [-4, 6, -3, 5, 0],
                y: [0, -2, 1, -2, 0],
              }}
              transition={{
                duration: 1.8,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                weather?.riskLevel === '경계' || weather?.riskLevel === '주의'
                  ? 'bg-red-100'
                  : 'bg-green-100'
              }`}
            >
              <Flame
                aria-hidden="true"
                className={`w-6 h-6 ${
                  weather?.riskLevel === '경계' || weather?.riskLevel === '주의'
                    ? 'text-red-600 fill-red-500'
                    : 'text-green-700 fill-green-600'
                }`}
              />
            </motion.div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-tight">
                오늘의 산림재난 현장 기상 상태
              </h2>
              <div className="flex items-center gap-1.5 text-xs font-bold text-green-950 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-green-800 shrink-0" aria-hidden="true" />
                <span>창원시 마산합포구 실시간 기상 (무학산·청량산 권역)</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {weather && (
              <span
                className={`text-xs sm:text-sm font-black px-3 py-1.5 rounded-xl border break-keep ${
                  weather.riskLevel === '경계'
                    ? 'bg-red-100 text-red-900 border-red-300'
                    : weather.riskLevel === '주의'
                    ? 'bg-orange-100 text-orange-900 border-orange-300'
                    : weather.riskLevel === '보통'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-green-100 text-green-900 border-green-300'
                }`}
              >
                현장 위험도 [{weather.riskLevel}]
              </span>
            )}

            {/* Weather Refresh Button */}
            <button
              onClick={loadWeather}
              disabled={weatherLoading}
              title="창원시 마산합포구 실시간 기상 새로고침"
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-400 active:scale-95 transition-all flex items-center justify-center gap-1.5 min-h-[44px] disabled:opacity-70 font-black text-xs sm:text-sm shrink-0"
              aria-label="창원시 마산합포구 실시간 기상정보 새로고침"
            >
              <motion.div
                animate={{ rotate: weatherLoading ? 360 : 0 }}
                transition={{
                  duration: 0.7,
                  repeat: weatherLoading ? Infinity : 0,
                  ease: 'linear',
                }}
                aria-hidden="true"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
              </motion.div>
              <span>새로고침</span>
            </button>
          </div>
        </div>

        {/* Loading / Error / Live Data Views */}
        {weatherError ? (
          <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 text-center space-y-2">
            <p className="text-sm font-bold text-red-900">{weatherError}</p>
            <button
              onClick={loadWeather}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-black rounded-xl min-h-[44px]"
            >
              기상 정보 다시 불러오기
            </button>
          </div>
        ) : !weather ? (
          <div className="grid grid-cols-1 min-[260px]:grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="bg-slate-100 border border-slate-200 rounded-2xl p-4 text-center animate-pulse h-32"
              />
            ))}
          </div>
        ) : (
          <>
            {/* 4-Metric Grid with Live Data & Dynamic Animated Icons */}
            <div className="grid grid-cols-1 min-[260px]:grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
              {/* 1. 기온 */}
              <div className="bg-amber-50/70 border-2 border-amber-200/80 rounded-2xl p-3 text-center">
                <motion.div
                  animate={{
                    scale: [1, 1.15, 1],
                    y: [0, -3, 0],
                  }}
                  transition={{
                    duration: 2.0,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center mx-auto mb-1.5 shadow-sm"
                >
                  <Thermometer className="w-5 h-5 text-amber-700 stroke-[2.5]" />
                </motion.div>
                <div className="text-xs text-amber-950 font-bold">기온 (마산합포)</div>
                <div className="text-lg sm:text-xl font-black text-slate-900 tabular-numbers">
                  {weather.temperature.toFixed(1)}°C
                </div>
                <div className="text-xs text-amber-900 font-semibold mt-0.5 tabular-numbers">
                  체감 {weather.apparentTemperature.toFixed(1)}°C
                </div>
              </div>

              {/* 2. 현재 습도 */}
              <div className="bg-blue-50/70 border-2 border-blue-200/80 rounded-2xl p-3 text-center">
                <motion.div
                  animate={{
                    y: [0, -5, 2, 0],
                    scale: [1, 1.2, 0.94, 1],
                    rotate: [0, -8, 8, 0],
                  }}
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-blue-100 border border-blue-300 flex items-center justify-center mx-auto mb-1.5 shadow-sm"
                >
                  <Droplets className="w-5 h-5 text-blue-600 fill-blue-500" />
                </motion.div>
                <div className="text-xs text-blue-950 font-bold">현재 습도</div>
                <div className="text-lg sm:text-xl font-black text-blue-950 tabular-numbers">
                  {weather.humidity}%
                </div>
                <div
                  className={`text-xs font-black mt-0.5 ${
                    weather.humidity < 40 ? 'text-red-700' : 'text-blue-900'
                  }`}
                >
                  {weather.humidityStatus}
                </div>
              </div>

              {/* 3. 풍속 & 풍향 */}
              <div className="bg-teal-50/70 border-2 border-teal-200/80 rounded-2xl p-3 text-center">
                <motion.div
                  animate={{
                    x: [-4, 7, -3, 5, -4],
                    skewX: [-8, 8, -5, 5, -8],
                    scale: [0.95, 1.12, 0.95],
                  }}
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-teal-100 border border-teal-300 flex items-center justify-center mx-auto mb-1.5 shadow-sm"
                >
                  <Wind className="w-5 h-5 text-teal-700 stroke-[2.5]" />
                </motion.div>
                <div className="text-xs text-teal-950 font-bold">
                  풍속 ({weather.windDirectionText})
                </div>
                <div className="text-lg sm:text-xl font-black text-slate-900 tabular-numbers">
                  {weather.windSpeed.toFixed(1)} m/s
                </div>
                <div className="text-xs text-teal-900 font-bold mt-0.5 tabular-numbers">
                  돌풍 {weather.windGusts.toFixed(1)} m/s
                </div>
              </div>

              {/* 4. 현장 위험 참고지수 */}
              <div className="bg-rose-50/70 border-2 border-rose-200/80 rounded-2xl p-3 text-center">
                <motion.div
                  animate={{
                    scale: [1, 1.2, 1],
                    rotate: [0, -10, 10, -5, 5, 0],
                  }}
                  transition={{
                    duration: 1.7,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  aria-hidden="true"
                  className="w-10 h-10 rounded-full bg-rose-100 border border-rose-300 flex items-center justify-center mx-auto mb-1.5 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 text-rose-600 fill-rose-200 stroke-[2.5]" />
                </motion.div>
                <div className="text-xs text-rose-950 font-bold">산불위험 참고</div>
                <div
                  className={`text-lg sm:text-xl font-black tabular-numbers ${
                    weather.riskLevel === '낮음'
                      ? 'text-green-900'
                      : weather.riskLevel === '보통'
                      ? 'text-amber-900'
                      : 'text-rose-800'
                  }`}
                >
                  {weather.riskLevel} ({weather.riskScore}점)
                </div>
                <div className="text-xs text-slate-800 font-bold mt-0.5">
                  기상 기반 자체 산출
                </div>
              </div>
            </div>

            {/* Offline / Cached Fallback Notice */}
            {isUsingCachedWeather && (
              <div
                role="status"
                className="text-xs sm:text-sm font-bold text-amber-950 bg-amber-100 border border-amber-400 rounded-xl px-3 py-2"
              >
                통신 연결이 원활하지 않아 마지막 저장 기상({cachedSavedAt || weather.observedTime})을 표시하고 있습니다.
              </div>
            )}

            {/* Honest Live Data Source Metadata Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 pt-1 px-1">
              <span className="font-semibold">
                {isUsingCachedWeather
                  ? `최근 저장 기상 (${cachedSavedAt || weather.observedTime})`
                  : `실시간 기상 연동 (Open-Meteo · ${weather.observedTime})`}
              </span>
              <span className="text-slate-700 font-semibold">
                ※ 공식 산불경보는 산림청 KFDRS 기준을 따릅니다
              </span>
            </div>

            {/* Masan Happo-gu Dynamic Field Safety Instruction Notice */}
            <div className="text-sm font-medium text-slate-900 bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 font-black text-amber-950 text-sm sm:text-base">
                <Mountain className="w-5 h-5 text-amber-800 shrink-0" aria-hidden="true" />
                <span>창원시 마산합포구 현장 기상별 안전 요령</span>
              </div>
              <p className="text-xs sm:text-sm text-amber-950 font-semibold leading-relaxed">
                {weather.riskAdvisory}
              </p>
              <p className="text-xs sm:text-sm text-slate-900 leading-relaxed font-medium">
                • <strong>무학산·청량산 산악 작업 시:</strong> 해풍과 골바람 영향으로 산 능선부 순간 돌풍({weather.windGusts.toFixed(1)}m/s)이 평지보다 강할 수 있으니 벌목·기계톱 작업 시 안전거리를 확보하십시오.
                <br />
                • <strong>취약 구역(구산면, 진동면, 완월동 등):</strong> 등산로 인화물질 소지 계도 및 휴대전화 비상 연락망을 상시 유지하십시오.
              </p>
            </div>
          </>
        )}
      </div>

      {/* 3. Primary Next Action CTA Banner: "보고 나서 할 일: 작업메뉴얼 숙지" */}
      <div className="bg-gradient-to-r from-yellow-400 to-amber-400 rounded-2xl p-5 shadow-lg border-2 border-yellow-500 text-green-950">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-black bg-green-950 text-yellow-300 px-2.5 py-1 rounded-md w-fit">
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              오늘의 필수 과업 (현장 투입 전)
            </div>
            <h3 className="text-xl sm:text-2xl font-black tracking-tight text-green-950">
              작업 안전 매뉴얼을 숙지하셨습니까?
            </h3>
            <p className="text-sm sm:text-base font-bold text-green-950 leading-snug">
              무사고 기록을 이어가기 위해 매일 출동 전 5대 수칙을 점검하고 확인 서약을 완료해 주십시오.
            </p>
          </div>

          <button
            onClick={onGoToManual}
            className="w-full sm:w-auto px-6 py-4 bg-green-950 hover:bg-green-900 active:scale-95 text-white font-black text-base sm:text-lg rounded-xl shadow-md transition-all flex items-center justify-center gap-2 shrink-0 min-h-[52px]"
          >
            <span>작업매뉴얼 숙지하기</span>
            <ArrowRight className="w-5 h-5 text-yellow-400" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4. Quick Nav Card to Section 2 (소개) */}
      <div className="bg-slate-100 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-xl bg-green-800 text-white flex items-center justify-center font-bold shrink-0"
          >
            숲
          </div>
          <div className="min-w-0">
            <div className="font-bold text-slate-900 text-sm sm:text-base">
              산림재난대응단 조직 및 4대 임무 안내
            </div>
            <div className="text-xs text-slate-700 font-medium">
              우리의 사명, 현장 대응 체계, 안전 3대 철칙 살펴보기
            </div>
          </div>
        </div>
        <button
          onClick={onGoToIntro}
          className="text-sm font-black text-green-950 hover:text-green-900 px-3 py-2 rounded-lg bg-white border border-slate-400 min-h-[44px] flex items-center gap-1 shrink-0"
        >
          <span>소개 보기</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
