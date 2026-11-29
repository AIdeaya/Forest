import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  AlertTriangle,
  Volume2,
  VolumeX,
  ShieldCheck,
  Award,
  FileCheck2,
  Check,
  Wrench,
  Flame,
  Trees,
  HeartPulse,
  Loader2,
  ImageOff,
  LogIn,
  Users,
} from 'lucide-react';
import { MANUAL_DATA, INITIAL_CHECKLIST } from '../data/manualData';
import { ManualCategory } from '../types';
import equipmentManualImg from '../assets/images/forest_equipment_manual_1794133757097.jpg';
import { getManualAudioCacheKey } from '../utils/ttsScript';
import {
  clearDailyPledge,
  clearUserSessionStorage,
  getCachedAudioBlob,
  getSavedChecklistCheckedIds,
  getSavedDailyPledge,
  getSavedManualId,
  getSavedMemberName,
  saveActiveTab,
  saveCachedAudioBlob,
  saveChecklistCheckedIds,
  saveDailyPledge,
  saveMemberName,
  saveSelectedManualId,
} from '../utils/browserStorage';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  MAX_MEMBER_NAME_LENGTH,
  recordUsageEvent,
  saveDailyChecklistToFirestore,
  saveUserPreferences,
  submitDailyPledgeTransaction,
  subscribeDailyChecklist,
  subscribeDailyPledge,
  subscribeUserPreferences,
} from '../utils/firestoreService';

interface SafetyManualProps {
  onBackToCounter: () => void;
}

export const SafetyManual: React.FC<SafetyManualProps> = ({ onBackToCounter }) => {
  const { user, isAuthReady, dailySummary, todayKey, signInWithGoogle, isSigningIn } =
    useFirebase();

  const [selectedManualId, setSelectedManualId] = useState<string>(
    () => getSavedManualId(MANUAL_DATA.map((m) => m.id)) || 'chainsaw'
  );
  const [checklist, setChecklist] = useState(INITIAL_CHECKLIST);
  const [pledgeName, setPledgeName] = useState<string>(() =>
    getSavedMemberName().slice(0, MAX_MEMBER_NAME_LENGTH)
  );
  const [isPledged, setIsPledged] = useState<boolean>(false);
  const [pledgeTimestamp, setPledgeTimestamp] = useState<string>('');
  const [isSubmittingPledge, setIsSubmittingPledge] = useState<boolean>(false);
  const [pledgeSyncInfo, setPledgeSyncInfo] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [equipmentImgError, setEquipmentImgError] = useState<boolean>(false);
  const [pledgeError, setPledgeError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Record<string, string>>({});
  const activeRequestIdRef = useRef<number>(0);
  const nameSyncTimerRef = useRef<number | null>(null);
  const prevUidRef = useRef<string | null>(null);
  const syncedFromFirestoreRef = useRef<boolean>(false);

  const stopAudio = () => {
    activeRequestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore speechSynthesis cancel errors
    }
    setIsSpeaking(false);
    setIsLoadingAudio(false);
  };

  const speakBrowserFallback = (text: string, requestId: number): boolean => {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return false;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ko-KR';
      utterance.rate = 0.95;
      utterance.onstart = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(true);
        }
      };
      utterance.onend = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(false);
        }
      };
      utterance.onerror = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(false);
        }
      };
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    return () => {
      stopAudio();
      // Revoke created Object URLs on unmount
      Object.values(audioCacheRef.current).forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
    };
  }, []);

  // Restore saved member name, daily checklist progress, and pledge status (re-runs cleanly across midnight)
  useEffect(() => {
    const savedName = getSavedMemberName().slice(0, MAX_MEMBER_NAME_LENGTH);
    const savedPledge = getSavedDailyPledge(todayKey);

    setPledgeSyncInfo(null);
    setPledgeError(null);

    if (savedPledge) {
      setIsPledged(true);
      setPledgeName(savedPledge.name || savedName || '대응단원');
      setPledgeTimestamp(savedPledge.time || '');
      setChecklist(INITIAL_CHECKLIST.map((item) => ({ ...item, checked: true })));
    } else {
      setIsPledged(false);
      setPledgeTimestamp('');
      if (savedName) {
        setPledgeName(savedName);
      }

      const savedCheckedIds = getSavedChecklistCheckedIds(todayKey);
      if (savedCheckedIds) {
        setChecklist(
          INITIAL_CHECKLIST.map((item) => ({
            ...item,
            checked: savedCheckedIds.includes(item.id),
          }))
        );
      } else {
        setChecklist(INITIAL_CHECKLIST.map((item) => ({ ...item, checked: false })));
      }
    }
  }, [todayKey]);

  const fetchManualAudio = async (manualId: string): Promise<Response> => {
    const safeId = encodeURIComponent(manualId);
    try {
      const apiRes = await fetch(`/api/tts/manual/${safeId}`);
      const contentType = apiRes.headers.get('content-type') || '';
      if (apiRes.ok && !contentType.includes('text/html')) {
        return apiRes;
      }
    } catch {
      // Fall back to static bundled MP3 when no backend server is running
    }
    return fetch(`./audio/manuals/${safeId}.mp3`);
  };

  // Silently prefetch missing compressed MP3 manuals into IndexedDB for instant offline playback
  useEffect(() => {
    let cancelled = false;
    const prefetchTimer = window.setTimeout(async () => {
      for (const item of MANUAL_DATA) {
        if (cancelled) break;
        const key = getManualAudioCacheKey(item.id);
        try {
          const cached = await getCachedAudioBlob(key);
          if (cached || cancelled) continue;
          const res = await fetchManualAudio(item.id);
          const contentType = res.headers.get('content-type') || '';
          if (!res.ok || contentType.includes('text/html') || cancelled) continue;
          const blob = await res.blob();
          if (blob.size > 0 && !cancelled) {
            await saveCachedAudioBlob(key, blob);
          }
        } catch {
          // Ignore background prefetch errors when offline
        }
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(prefetchTimer);
      if (nameSyncTimerRef.current) {
        window.clearTimeout(nameSyncTimerRef.current);
      }
    };
  }, []);

  // Clear personal local data and reset form/pledge state when logging out or switching accounts
  useEffect(() => {
    if (!isAuthReady) return;
    const nextUid = user && user.emailVerified ? user.uid : null;
    const prevUid = prevUidRef.current;

    if (prevUid !== null && prevUid !== nextUid) {
      if (nameSyncTimerRef.current) {
        window.clearTimeout(nameSyncTimerRef.current);
        nameSyncTimerRef.current = null;
      }
      clearUserSessionStorage();
      setPledgeName('');
      setIsPledged(false);
      setPledgeTimestamp('');
      setPledgeSyncInfo(null);
      setPledgeError(null);
      setChecklist(INITIAL_CHECKLIST.map((item) => ({ ...item, checked: false })));
    }

    prevUidRef.current = nextUid;
  }, [isAuthReady, user]);

  // Firestore real-time sync for preferences, today's checklist, and today's pledge when authenticated
  useEffect(() => {
    if (!isAuthReady || !user || !user.emailVerified) return;

    const unsubPrefs = subscribeUserPreferences(user.uid, (prefs) => {
      if (prefs) {
        if (prefs.memberName) {
          setPledgeName(prefs.memberName);
          saveMemberName(prefs.memberName);
        }
        if (prefs.selectedManualId && MANUAL_DATA.some((m) => m.id === prefs.selectedManualId)) {
          setSelectedManualId(prefs.selectedManualId);
          saveSelectedManualId(prefs.selectedManualId);
        }
        saveActiveTab(prefs.activeTab);
      } else if (!getSavedMemberName() && user.displayName) {
        const cleanGoogleName = user.displayName.trim().slice(0, MAX_MEMBER_NAME_LENGTH);
        setPledgeName(cleanGoogleName);
        saveMemberName(cleanGoogleName);
      }
    });

    const unsubChecklist = subscribeDailyChecklist(user.uid, todayKey, (checkedIds) => {
      if (checkedIds) {
        saveChecklistCheckedIds(todayKey, checkedIds);
        setChecklist((prev) =>
          prev.map((item) => ({ ...item, checked: checkedIds.includes(item.id) }))
        );
      }
    });

    syncedFromFirestoreRef.current = false;

    const unsubPledge = subscribeDailyPledge(user.uid, todayKey, (pledge) => {
      if (pledge) {
        syncedFromFirestoreRef.current = true;
        setIsPledged(true);
        setPledgeName(pledge.memberName);
        setPledgeTimestamp(pledge.timeLabel);
        setPledgeSyncInfo('Firebase에 오늘의 서약이 동기화되었습니다.');
        saveDailyPledge(todayKey, {
          name: pledge.memberName,
          date: pledge.dateKey,
          time: pledge.timeLabel,
        });
        setChecklist((prev) => prev.map((item) => ({ ...item, checked: true })));
      } else if (syncedFromFirestoreRef.current) {
        syncedFromFirestoreRef.current = false;
        clearDailyPledge(todayKey);
        setIsPledged(false);
        setPledgeTimestamp('');
        setPledgeSyncInfo(null);
      }
    });

    return () => {
      unsubPrefs();
      unsubChecklist();
      unsubPledge();
    };
  }, [isAuthReady, user, todayKey]);

  const toggleCheck = (id: string) => {
    setPledgeError(null);
    let updatedIds: string[] = [];
    setChecklist((prev) => {
      const updated = prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item
      );
      updatedIds = updated.filter((item) => item.checked).map((item) => item.id);
      saveChecklistCheckedIds(todayKey, updatedIds);
      return updated;
    });

    if (user && user.emailVerified) {
      void saveDailyChecklistToFirestore(user.uid, todayKey, updatedIds).catch((err) =>
        console.warn('Checklist Firestore sync warning:', err)
      );
    }
  };

  const allChecked = checklist.every((item) => item.checked);

  const playAiVoice = async (
    cacheKey: string,
    fetchAudio: () => Promise<Response>,
    options?: { fallbackText?: string; silentOnFallback?: boolean }
  ) => {
    const requestId = ++activeRequestIdRef.current;
    setAudioError(null);

    try {
      let audioUrl = audioCacheRef.current[cacheKey];

      // Check persistent IndexedDB offline cache before calling TTS API
      if (!audioUrl) {
        const offlineBlob = await getCachedAudioBlob(cacheKey);
        if (requestId !== activeRequestIdRef.current) return;
        if (offlineBlob) {
          audioUrl = URL.createObjectURL(offlineBlob);
          audioCacheRef.current[cacheKey] = audioUrl;
        }
      }

      if (!audioUrl) {
        setIsLoadingAudio(true);
        const response = await fetchAudio();
        if (requestId !== activeRequestIdRef.current) return;

        if (!response.ok) {
          let errorMessage = '음성을 생성하지 못했습니다.';
          try {
            const errJson = await response.json();
            if (errJson?.error) errorMessage = errJson.error;
          } catch {
            // Ignore non-JSON error body
          }
          throw new Error(errorMessage);
        }

        const blob = await response.blob();
        if (requestId !== activeRequestIdRef.current) return;
        if (blob.size === 0) {
          throw new Error('수신된 음성 데이터가 비어 있습니다.');
        }

        void saveCachedAudioBlob(cacheKey, blob);
        audioUrl = URL.createObjectURL(blob);
        audioCacheRef.current[cacheKey] = audioUrl;
      }

      if (requestId !== activeRequestIdRef.current) return;

      setIsLoadingAudio(false);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      audio.onplay = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(true);
        }
      };
      audio.onended = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(false);
          audioRef.current = null;
        }
      };
      audio.onerror = () => {
        if (requestId === activeRequestIdRef.current) {
          setIsSpeaking(false);
          setAudioError('음성 파일 재생 중 오류가 발생했습니다.');
          audioRef.current = null;
        }
      };

      await audio.play();
    } catch (err) {
      if (requestId === activeRequestIdRef.current) {
        setIsLoadingAudio(false);
        setIsSpeaking(false);

        if (options?.fallbackText && speakBrowserFallback(options.fallbackText, requestId)) {
          return;
        }
        if (options?.silentOnFallback) {
          return;
        }

        setAudioError(
          err instanceof Error ? err.message : '부드러운 AI 음성을 재생할 수 없습니다.'
        );
      }
    }
  };

  const handlePledgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allChecked) {
      setPledgeError('출동 전 5대 안전수칙 항목을 모두 확인하고 체크해 주십시오.');
      return;
    }
    setPledgeError(null);
    setPledgeSyncInfo(null);

    const nowTime = new Date().toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const cleanInputName = pledgeName.trim();
    if (cleanInputName.length < 1 || cleanInputName.length > MAX_MEMBER_NAME_LENGTH) {
      setPledgeError('서약 단원 이름(또는 별칭)은 1~6자 이내로 입력해 주십시오.');
      return;
    }
    const finalName = cleanInputName.slice(0, MAX_MEMBER_NAME_LENGTH);

    const pledgeRecord = {
      name: finalName,
      date: todayKey,
      time: nowTime,
    };

    const allIds = checklist.map((item) => item.id);
    saveMemberName(cleanInputName);
    saveChecklistCheckedIds(todayKey, allIds);
    saveDailyPledge(todayKey, pledgeRecord);

    if (user && user.emailVerified) {
      setIsSubmittingPledge(true);
      try {
        await submitDailyPledgeTransaction({
          uid: user.uid,
          dateKey: todayKey,
          memberName: finalName,
          timeLabel: nowTime,
          checkedIds: allIds,
        });
        await saveUserPreferences(user.uid, {
          memberName: cleanInputName,
          selectedManualId,
          activeTab: 'manual',
        });
        setPledgeSyncInfo('Firebase에 오늘의 서약 및 단원 집계가 저장되었습니다.');
      } catch (err) {
        setPledgeError(
          err instanceof Error
            ? '서약은 이 기기에 저장되었으나 Firebase 동기화 중 오류가 발생했습니다.'
            : 'Firebase 서약 동기화 중 오류가 발생했습니다.'
        );
      } finally {
        setIsSubmittingPledge(false);
      }
    } else {
      setPledgeSyncInfo('이 기기에 저장되었습니다. (Google 로그인 시 단원 전체 집계에 반영)');
    }

    setIsPledged(true);
    setPledgeName(finalName);
    setPledgeTimestamp(nowTime);

    stopAudio();
    const affirmText = `${finalName}님, 오늘의 안전수칙 숙지 서약이 완료되었습니다. 오늘도 무사고로 안전하게 복귀하십시오.`;
    const pledgeCacheKey = `pledge_mp3_v2_${finalName}`;
    void playAiVoice(
      pledgeCacheKey,
      () =>
        fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cacheKey: pledgeCacheKey, text: affirmText }),
        }),
      { fallbackText: affirmText, silentOnFallback: true }
    );
  };

  // Warm Human AI Text-To-Speech for all 5 manuals (Compressed MP3 binary stream)
  const handleReadManual = (category: ManualCategory) => {
    if (isSpeaking || isLoadingAudio) {
      stopAudio();
      return;
    }

    if (user && user.emailVerified) {
      void recordUsageEvent(todayKey, { audioPlay: true }).catch((err) =>
        console.warn('Audio usage sync skipped:', err)
      );
    }

    const cacheKey = getManualAudioCacheKey(category.id);
    void playAiVoice(cacheKey, () => fetchManualAudio(category.id));
  };

  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Tool':
        return <Wrench className="w-5 h-5 text-yellow-400" />;
      case 'Flame':
        return <Flame className="w-5 h-5 text-yellow-400" />;
      case 'Trees':
        return <Trees className="w-5 h-5 text-yellow-400" />;
      case 'ShieldCheck':
        return <ShieldCheck className="w-5 h-5 text-yellow-400" />;
      case 'HeartPulse':
        return <HeartPulse className="w-5 h-5 text-yellow-400" />;
      default:
        return <BookOpen className="w-5 h-5 text-yellow-400" />;
    }
  };

  const currentManual =
    MANUAL_DATA.find((m) => m.id === selectedManualId) || MANUAL_DATA[0];

  return (
    <section className="space-y-6">
      {/* 1. Header Banner */}
      <div className="bg-green-950 text-white rounded-3xl p-5 sm:p-7 border-2 border-yellow-400 shadow-md">
        <div className="flex items-center gap-2 text-yellow-400 font-bold text-sm mb-1">
          <BookOpen className="w-5 h-5" aria-hidden="true" />
          <span>현장 표준 안전 작업 지침</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          작업 매뉴얼 숙지 & 안전 서약
        </h2>
        <p className="mt-2 text-base sm:text-lg text-green-100 font-medium leading-relaxed">
          대응단원의 안전은 스스로 수칙을 지키는 것에서 시작됩니다. 작업 유형별 표준 지침을 확인하고 오늘 출동 전 서약을 완료하십시오.
        </p>
      </div>

      {/* 2. Safety Equipment Photo Card */}
      <div className="rounded-3xl overflow-hidden border-2 border-slate-300 shadow-sm bg-white">
        <div className="relative aspect-[4/3] w-full bg-green-900">
          {equipmentImgError ? (
            <div
              role="img"
              aria-label="안전모, 산림화, 방진장갑, 휴대용 소화기, 기계톱 보호대 등 필수 점검 장비"
              className="w-full h-full flex flex-col items-center justify-center p-6 pb-24 text-center bg-green-950 text-green-100"
            >
              <ImageOff className="w-10 h-10 text-yellow-300 mb-2" aria-hidden="true" />
              <p className="text-sm sm:text-base font-bold text-yellow-300">
                장비 사진을 불러오지 못했습니다
              </p>
              <p className="text-xs sm:text-sm text-white mt-1">
                안전모, 산림화, 방진장갑, 휴대용 소화기, 기계톱 보호대 등 필수 점검 장비
              </p>
            </div>
          ) : (
            <img
              src={equipmentManualImg}
              alt="안전모, 산림화, 방진장갑, 휴대용 소화기, 기계톱 보호대 등 필수 점검 장비"
              className="w-full h-full object-cover"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setEquipmentImgError(true)}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-end p-5 pointer-events-none">
            <div className="text-white space-y-1">
              <span className="text-xs font-black bg-yellow-400 text-green-950 px-2 py-0.5 rounded">
                장비 점검 필수
              </span>
              <p className="text-base sm:text-lg font-black text-white">
                "안전장비는 불편함이 아닌 생명을 지키는 갑옷입니다"
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Interactive Manual Category Selector (Large Touch Targets for Seniors) */}
      <div className="bg-white rounded-3xl p-5 border-2 border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl sm:text-2xl font-black text-slate-900">
            분야별 핵심 작업 안전 수칙
          </h3>
          <span className="text-xs font-bold text-slate-700">
            총 {MANUAL_DATA.length}개 분야
          </span>
        </div>

        {/* Category Buttons Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {MANUAL_DATA.map((item) => {
            const isSelected = item.id === selectedManualId;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSelectedManualId(item.id);
                  saveSelectedManualId(item.id);
                  if (user && user.emailVerified) {
                    void saveUserPreferences(user.uid, {
                      memberName: pledgeName.trim().slice(0, MAX_MEMBER_NAME_LENGTH),
                      selectedManualId: item.id,
                      activeTab: 'manual',
                    }).catch((err) => console.warn('Manual preference sync error:', err));
                  }
                  setAudioError(null);
                  if (isSpeaking || isLoadingAudio) {
                    stopAudio();
                  }
                }}
                className={`p-3.5 rounded-2xl text-left transition-all border-2 flex items-center justify-between min-h-[58px] ${
                  isSelected
                    ? 'bg-green-950 text-white border-yellow-400 shadow-md ring-2 ring-yellow-400/40'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                }`}
                aria-pressed={isSelected}
              >
                <div className="flex items-center gap-3">
                  <div
                    aria-hidden="true"
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-green-900 text-yellow-300' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {getCategoryIcon(item.iconName)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-black text-base sm:text-lg leading-tight break-keep">
                      {item.title}
                    </div>
                    <div
                      className={`text-xs mt-0.5 font-medium line-clamp-1 ${
                        isSelected ? 'text-green-100' : 'text-slate-700'
                      }`}
                    >
                      {item.shortSummary}
                    </div>
                  </div>
                </div>
                {isSelected && (
                  <Check className="w-5 h-5 text-yellow-400 shrink-0 ml-2" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Manual Detail Card */}
        <div className="mt-4 pt-4 border-t-2 border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-black text-green-950 bg-green-100 px-2.5 py-1 rounded-md">
                상세 안전 기준
              </span>
              <h4 className="text-xl sm:text-2xl font-black text-green-950 mt-1">
                {currentManual.title}
              </h4>
            </div>

            {/* Read Aloud Button for Seniors (Natural AI Voice) */}
            <button
              onClick={() => handleReadManual(currentManual)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm sm:text-base font-black border-2 transition-all min-h-[46px] ${
                isSpeaking
                  ? 'bg-red-50 text-red-800 border-red-400'
                  : isLoadingAudio
                  ? 'bg-amber-50 text-amber-950 border-amber-400'
                  : 'bg-yellow-200 hover:bg-yellow-300 text-green-950 border-yellow-400 shadow-sm'
              }`}
              title="부드러운 AI 사람 음성으로 매뉴얼 듣기"
            >
              {isLoadingAudio ? (
                <>
                  <Loader2 className="w-5 h-5 text-amber-800 animate-spin" aria-hidden="true" />
                  <span>AI 음성 준비 중...</span>
                </>
              ) : isSpeaking ? (
                <>
                  <VolumeX className="w-5 h-5 text-red-700" aria-hidden="true" />
                  <span>듣기 중지</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 text-green-950" aria-hidden="true" />
                  <span>음성으로 듣기</span>
                </>
              )}
            </button>
          </div>

          {audioError && (
            <div role="alert" className="bg-red-50 border border-red-300 text-red-900 text-sm font-bold px-3.5 py-2.5 rounded-xl">
              {audioError}
            </div>
          )}

          {/* Core Rules List */}
          <div className="bg-green-50/70 border-2 border-green-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="text-sm sm:text-base font-black text-green-950 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-green-800" aria-hidden="true" />
              <span>반드시 실천해야 할 표준 작업 절차</span>
            </div>
            <ul className="space-y-3 text-slate-900 font-medium">
              {currentManual.coreRules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2.5 text-base sm:text-lg leading-relaxed">
                  <span
                    aria-hidden="true"
                    className="w-6 h-6 rounded-full bg-green-800 text-yellow-300 text-xs font-black flex items-center justify-center shrink-0 mt-0.5"
                  >
                    {idx + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Warning Callout Box */}
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex items-start gap-3 text-amber-950">
            <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-black text-base sm:text-lg text-amber-950">
                현장 긴급 주의 사항
              </div>
              <p className="text-sm sm:text-base font-bold mt-0.5 text-amber-950 leading-snug">
                {currentManual.warningNote}
              </p>
            </div>
          </div>

          {/* Prohibited Actions (절대 금지 행위) */}
          <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 space-y-2">
            <div className="text-sm sm:text-base font-black text-red-900 flex items-center gap-2">
              <span aria-hidden="true" className="text-red-700 font-black text-lg">✕</span>
              <span>현장 절대 금지 행위 (사고 유발 요인)</span>
            </div>
            <ul className="space-y-1.5 pl-2">
              {currentManual.prohibitedActions.map((item, idx) => (
                <li key={idx} className="text-sm sm:text-base text-red-950 font-bold flex items-start gap-2">
                  <span aria-hidden="true" className="text-red-700 shrink-0">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 4. Pre-Dispatch Self Safety Checklist (출동 전 5대 안전수칙 자가진단표) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <span className="text-xs font-black text-yellow-900 bg-yellow-200 px-2 py-0.5 rounded">
              DAILY CHECKLIST
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
              출동 전 5대 안전수칙 자가진단
            </h3>
          </div>
          <div className="text-sm sm:text-base font-black text-green-950 bg-green-50 px-3 py-1 rounded-xl border border-green-300 tabular-numbers">
            점검 완료: {checklist.filter((c) => c.checked).length} / 5
          </div>
        </div>

        <p className="text-sm sm:text-base text-slate-800 font-medium">
          단원 여러분의 안전한 복귀를 위해, 현장 출발 전 5가지 항목을 직접 손으로 누르며 확인해 주십시오.
        </p>

        {/* Big Touch-Friendly Checklist Rows */}
        <div className="space-y-3">
          {checklist.map((item, index) => {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleCheck(item.id)}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3.5 min-h-[64px] ${
                  item.checked
                    ? 'bg-green-50/80 border-green-600 shadow-sm'
                    : 'bg-slate-50 border-slate-300 hover:border-slate-400'
                }`}
                aria-checked={item.checked}
                role="checkbox"
              >
                {/* Large Checkbox Square */}
                <div
                  aria-hidden="true"
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-colors border-2 ${
                    item.checked
                      ? 'bg-green-800 border-green-800 text-yellow-300'
                      : 'bg-white border-slate-500 text-transparent'
                  }`}
                >
                  <Check className="w-5 h-5 stroke-[3]" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-black bg-slate-200 text-slate-900 px-1.5 py-0.5 rounded">
                      수칙 {index + 1}
                    </span>
                    <h5
                      className={`text-base sm:text-lg font-black leading-tight ${
                        item.checked ? 'text-green-950' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </h5>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-800 mt-1 font-medium">
                    {item.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* 5. Safety Pledge Action Box (숙지 확인 및 서약하기) */}
        <div className="mt-6 pt-5 border-t-2 border-slate-200">
          {isPledged ? (
            /* Already Pledged Card */
            <div className="bg-gradient-to-b from-green-950 to-green-900 text-white rounded-2xl p-6 text-center border-4 border-yellow-400 shadow-xl space-y-3">
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-full bg-yellow-400 text-green-950 flex items-center justify-center mx-auto shadow-md"
              >
                <Award className="w-10 h-10" />
              </div>
              <div>
                <span className="text-xs font-bold text-yellow-300 bg-green-900 px-3 py-1 rounded-full border border-green-700">
                  오늘의 안전 서약 완료
                </span>
                <h4 className="text-2xl font-black text-white mt-2">
                  {pledgeName} 단원님, 무사고 서약 완료!
                </h4>
                <p className="text-sm sm:text-base text-green-100 mt-1">
                  확인 시간: 오늘 {pledgeTimestamp} · 모든 안전수칙 준수 서약 완료
                </p>
                {user && user.emailVerified && dailySummary && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-black bg-green-800/90 text-yellow-300 px-3 py-1 rounded-lg border border-green-600">
                    <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>오늘 단원 전체 서약 집계: {dailySummary.pledgeCount}명 완료</span>
                  </p>
                )}
                {pledgeSyncInfo && (
                  <p className="text-xs text-green-200 mt-1.5 font-medium">{pledgeSyncInfo}</p>
                )}
              </div>

              <div className="bg-black/30 rounded-xl p-3 border border-yellow-400/30 text-yellow-300 text-sm font-bold">
                "가족이 기다립니다. 오늘도 한 걸음 한 걸음 조심하여 안전하게 복귀합시다!"
              </div>

              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <button
                  onClick={onBackToCounter}
                  className="px-5 py-3 bg-yellow-400 hover:bg-yellow-300 text-green-950 font-black rounded-xl text-sm sm:text-base transition-transform active:scale-95 min-h-[44px]"
                >
                  무사고 현황판 보러 가기
                </button>
                <button
                  onClick={() => setIsPledged(false)}
                  className="px-4 py-3 bg-green-900 hover:bg-green-800 text-white font-bold rounded-xl text-xs sm:text-sm border border-green-600 min-h-[44px]"
                >
                  서약 내용 다시 입력
                </button>
              </div>
            </div>
          ) : (
            /* Pledge Form */
            <form onSubmit={handlePledgeSubmit} className="space-y-4">
              <div className="bg-yellow-50 border-2 border-yellow-300 rounded-2xl p-4 sm:p-5">
                <h4 className="text-lg sm:text-xl font-black text-green-950 mb-1">
                  오늘의 안전수칙 숙지 확인 및 무사고 서약
                </h4>
                <p className="text-sm text-slate-800 font-medium mb-3">
                  위 5개 안전수칙을 모두 확인하신 후 단원 성함을 적고 서약 버튼을 눌러주십시오.
                </p>

                {isAuthReady && !(user && user.emailVerified) && (
                  <div className="mb-3 bg-white border border-amber-400 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-800">
                      Google 로그인 시 서약 내용이 Firebase 단원 전체 집계에 실시간 합산됩니다.
                    </span>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      disabled={isSigningIn}
                      className="px-3.5 py-2 rounded-lg bg-green-900 hover:bg-green-950 text-yellow-300 text-xs sm:text-sm font-black flex items-center gap-1.5 min-h-[44px] shrink-0"
                    >
                      <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isSigningIn ? '로그인 중...' : 'Google 로그인'}</span>
                    </button>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="pledgeName"
                        className="block text-sm font-black text-slate-900"
                      >
                        단원 성명 (또는 별칭, 1~6자)
                      </label>
                      <span
                        className={`text-xs font-black tabular-numbers px-2 py-0.5 rounded ${
                          pledgeName.trim().length >= 1 && pledgeName.trim().length <= MAX_MEMBER_NAME_LENGTH
                            ? 'bg-green-100 text-green-900'
                            : 'bg-amber-200 text-amber-950'
                        }`}
                      >
                        {pledgeName.trim().length} / {MAX_MEMBER_NAME_LENGTH}자
                      </span>
                    </div>
                    <input
                      id="pledgeName"
                      type="text"
                      required
                      minLength={1}
                      maxLength={MAX_MEMBER_NAME_LENGTH}
                      value={pledgeName}
                      onChange={(e) => {
                        const value = e.target.value
                          .replace(/\s{2,}/g, ' ')
                          .slice(0, MAX_MEMBER_NAME_LENGTH);
                        setPledgeName(value);
                        setPledgeError(null);
                        saveMemberName(value.trim());
                        if (user && user.emailVerified) {
                          if (nameSyncTimerRef.current) {
                            window.clearTimeout(nameSyncTimerRef.current);
                          }
                          nameSyncTimerRef.current = window.setTimeout(() => {
                            void saveUserPreferences(user.uid, {
                              memberName: value.trim(),
                              selectedManualId,
                              activeTab: 'manual',
                            }).catch((err) => console.warn('Name preference sync warning:', err));
                          }, 500);
                        }
                      }}
                      placeholder="예: 홍길동 (1~6자 필수 입력)"
                      className="w-full px-4 py-3 text-base sm:text-lg font-bold rounded-xl border-2 border-slate-400 focus:border-green-800 bg-white text-slate-900 placeholder:text-slate-600 min-h-[48px]"
                    />
                  </div>

                  {pledgeError && (
                    <p role="alert" className="text-sm font-bold text-red-800 bg-red-50 border border-red-300 rounded-xl px-3 py-2">
                      {pledgeError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!allChecked || isSubmittingPledge}
                    className={`w-full py-4 px-6 rounded-2xl font-black text-lg sm:text-xl transition-all shadow-md min-h-[60px] flex items-center justify-center gap-2 ${
                      allChecked
                        ? 'bg-green-900 hover:bg-green-950 text-yellow-300 border-2 border-yellow-400 active:scale-[0.98]'
                        : 'bg-slate-200 text-slate-800 border-2 border-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <FileCheck2
                      className={`w-6 h-6 shrink-0 ${allChecked ? 'text-yellow-400' : 'text-slate-700'}`}
                      aria-hidden="true"
                    />
                    <span>
                      {isSubmittingPledge
                        ? '서약 기록 저장 중...'
                        : allChecked
                        ? '안전수칙 숙지 완료 및 서약하기'
                        : '5개 수칙을 모두 체크해 주세요'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
