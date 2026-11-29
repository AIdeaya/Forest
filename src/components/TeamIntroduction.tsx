import React, { useState } from 'react';
import { ShieldCheck, ArrowRight, CheckCircle2, ImageOff } from 'lucide-react';
import teamSafetyImg from '../assets/images/forest_safety_team_1794133757154.jpg';

interface TeamIntroductionProps {
  onGoToManual: () => void;
  onGoToCounter: () => void;
}

export const TeamIntroduction: React.FC<TeamIntroductionProps> = ({
  onGoToManual,
  onGoToCounter,
}) => {
  const [teamImgError, setTeamImgError] = useState(false);

  return (
    <section className="space-y-6">
      {/* 1. Header Banner */}
      <div className="bg-green-950 text-white rounded-3xl p-5 sm:p-7 border-2 border-yellow-400 shadow-md">
        <div className="flex items-center gap-2 text-yellow-400 font-bold text-sm mb-1">
          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          <span>산림청 · 지자체 합동 산림 안전 조직</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          산림재난대응단 소개
        </h2>
        <p className="mt-2 text-base sm:text-lg text-green-100 font-medium leading-relaxed">
          산림재난대응단은 산불·산사태 등 각종 산림재난의 최일선에서 신속한 초동 대처와 예찰 활동을 펼치는 전문 기동 안전 조직입니다.
        </p>
      </div>

      {/* 2. Team Photo Card with Accessible Fallback Integrity */}
      <div className="rounded-3xl overflow-hidden border-2 border-slate-300 shadow-md bg-white">
        <div className="relative aspect-[4/3] w-full bg-green-900">
          {teamImgError ? (
            <div
              role="img"
              aria-label="산림재난대응단 단원들이 안전모와 안전조끼를 착용하고 산림 현장에서 당당하게 서 있는 모습"
              className="w-full h-full flex flex-col items-center justify-center p-6 pb-28 text-center bg-green-950 text-green-100"
            >
              <ImageOff className="w-10 h-10 text-yellow-300 mb-2" aria-hidden="true" />
              <p className="text-sm sm:text-base font-bold text-yellow-300">
                현장 사진을 불러오지 못했습니다
              </p>
              <p className="text-xs sm:text-sm text-white mt-1">
                안전모와 안전조끼를 착용하고 산림 현장에서 당당하게 서 있는 대응단원 모습
              </p>
            </div>
          ) : (
            <img
              src={teamSafetyImg}
              alt="산림재난대응단 단원들이 안전모와 안전조끼를 착용하고 산림 현장에서 당당하게 서 있는 모습"
              className="w-full h-full object-cover"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setTeamImgError(true)}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent flex items-end p-5 pointer-events-none">
            <div className="text-white space-y-1">
              <span className="text-xs font-black bg-yellow-400 text-green-950 px-2.5 py-1 rounded-md">
                현장 정예 대응단원
              </span>
              <p className="text-lg sm:text-xl font-black text-white leading-tight">
                "푸른 숲의 수호자, 우리의 안전이 곧 국민의 안전입니다"
              </p>
              <p className="text-xs sm:text-sm text-white font-medium">
                2인 1조 상호 안전 확인 및 철저한 보호구 착용 실천
              </p>
            </div>
          </div>
        </div>

        {/* Core Vision & Mission Overview */}
        <div className="p-5 sm:p-6 bg-yellow-50/50 border-t border-slate-200">
          <h3 className="text-lg sm:text-xl font-black text-green-950 mb-2">
            설립 목적 및 운영 방향
          </h3>
          <p className="text-base text-slate-800 leading-relaxed font-medium">
            최근 기후변화로 인해 산불이 연중 발생하고 대형화됨에 따라, 초동 진화 골든타임을 사수하고 산사태 취약지와 생활권 위험 수목을 사전에 제거하여 산림 재난으로부터 국민의 소중한 생명과 재산을 지키기 위해 운영되고 있습니다.
          </p>
        </div>
      </div>

      {/* 3. Four Core Responsibilities (4대 핵심 임무) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border-2 border-slate-200 shadow-sm space-y-4">
        <div className="border-b border-slate-200 pb-3">
          <span className="text-xs font-black text-green-950 bg-green-100 px-2 py-0.5 rounded">
            ROLES & DUTIES
          </span>
          <h3 className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            산림재난대응단 4대 주요 임무
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Duty 1 */}
          <div className="p-4 rounded-2xl bg-green-50 border-2 border-green-200 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-green-900 text-yellow-300 font-black text-sm flex items-center justify-center shrink-0">
                1
              </span>
              <h4 className="text-lg font-black text-green-950">
                생활권 위험목(풍도목) 사전제거
              </h4>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-snug font-medium">
              주택, 도로, 전신주에 인접하여 강풍이나 폭설에 쓰러질 위험이 있는 고사목과 풍도목을 전문 장비로 안전하게 벌채·정리합니다.
            </p>
          </div>

          {/* Duty 2 */}
          <div className="p-4 rounded-2xl bg-green-50 border-2 border-green-200 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-green-900 text-yellow-300 font-black text-sm flex items-center justify-center shrink-0">
                2
              </span>
              <h4 className="text-lg font-black text-green-950">
                산림 병해충 예찰 및 방제
              </h4>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-snug font-medium">
              소나무재선충병 등 주요 산림 병해충 발생 현황을 상시 예찰하고, 감염목 제거 및 적기 방제 작업을 체계적으로 수행합니다.
            </p>
          </div>

          {/* Duty 3 */}
          <div className="p-4 rounded-2xl bg-green-50 border-2 border-green-200 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-green-900 text-yellow-300 font-black text-sm flex items-center justify-center shrink-0">
                3
              </span>
              <h4 className="text-lg font-black text-green-950">
                산불 초동 진화 & 야간 잔불 감시
              </h4>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-snug font-medium">
              신고 접수 즉시 출동하여 골든타임 내 초동 진화선을 구축하고, 주불 진화 후 지하 훈소 잔불을 정리하여 야간 재발화를 완벽히 차단합니다.
            </p>
          </div>

          {/* Duty 4 */}
          <div className="p-4 rounded-2xl bg-green-50 border-2 border-green-200 space-y-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-green-900 text-yellow-300 font-black text-sm flex items-center justify-center shrink-0">
                4
              </span>
              <h4 className="text-lg font-black text-green-950">
                산사태 취약지 상시 예찰 & 점검
              </h4>
            </div>
            <p className="text-sm sm:text-base text-slate-800 leading-snug font-medium">
              장마철, 집중호우 및 해빙기 급경사지 배수로 막힘, 붕괴 징후, 사방댐 퇴적 상태를 사전 점검하고 위험 시 주민 대피를 지원합니다.
            </p>
          </div>
        </div>
      </div>

      {/* 4. Safety First 3 Golden Rules (현장 안전 3대 절대 원칙) */}
      <div className="bg-yellow-400 rounded-3xl p-5 sm:p-6 text-green-950 border-2 border-yellow-500 shadow-md">
        <div className="flex items-center gap-2 mb-2">
          <span className="bg-green-950 text-yellow-400 font-black px-2 py-0.5 rounded text-xs">
            MUST FOLLOW
          </span>
          <h3 className="text-xl sm:text-2xl font-black">
            단원 현장 안전 3대 절대 원칙
          </h3>
        </div>
        <p className="text-sm sm:text-base font-bold text-green-950 mb-4">
          어떠한 긴급 상황에서도 아래 3대 수칙을 어기고 무리하게 진입해서는 안 됩니다.
        </p>

        <div className="space-y-3">
          <div className="bg-white/95 rounded-xl p-3.5 flex items-start gap-3 border border-yellow-600/30">
            <CheckCircle2 className="w-6 h-6 text-green-800 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-black text-base sm:text-lg text-green-950">
                제1원칙 : 2인 1조 상호 안전 확인
              </div>
              <p className="text-sm text-slate-800 font-medium">
                숲속에서는 혼자 있으면 부상 시 구조가 불가능합니다. 항상 조원과 시야 내에서 함께 이동하십시오.
              </p>
            </div>
          </div>

          <div className="bg-white/95 rounded-xl p-3.5 flex items-start gap-3 border border-yellow-600/30">
            <CheckCircle2 className="w-6 h-6 text-green-800 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-black text-base sm:text-lg text-green-950">
                제2원칙 : 비상 탈출로(퇴로) 2곳 우선 확보
              </div>
              <p className="text-sm text-slate-800 font-medium">
                화선이나 급경사지에 진입하기 전, 바람 변화 시 피할 안전지대와 도보 퇴로를 반드시 사전에 합의하십시오.
              </p>
            </div>
          </div>

          <div className="bg-white/95 rounded-xl p-3.5 flex items-start gap-3 border border-yellow-600/30">
            <CheckCircle2 className="w-6 h-6 text-green-800 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-black text-base sm:text-lg text-green-950">
                제3원칙 : 안전보호구 100% 착용 전 작업 금지
              </div>
              <p className="text-sm text-slate-800 font-medium">
                안전모 턱끈 체결, 방진 안전화, 방진장갑, 보안경 미착용 시 어떤 장비도 가동하지 않습니다.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Navigation Link to Next Action: Step 3 Manual */}
      <div className="bg-green-900 rounded-2xl p-5 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold text-yellow-300">
            [보고 나서 할 일] 필수 코스
          </div>
          <div className="text-lg sm:text-xl font-black text-white mt-0.5">
            지금 바로 작업메뉴얼을 숙지해 주세요
          </div>
          <p className="text-sm text-green-100 mt-1">
            기계톱 작업, 벌목, 산불 진화 안전 수칙을 읽고 5대 수칙 체크리스트를 완료하십시오.
          </p>
        </div>

        <button
          onClick={onGoToManual}
          className="w-full sm:w-auto px-6 py-3.5 bg-yellow-400 hover:bg-yellow-300 active:scale-95 text-green-950 font-black text-base rounded-xl transition-all flex items-center justify-center gap-2 shrink-0 min-h-[50px] shadow-md"
        >
          <span>작업메뉴얼 숙지하기</span>
          <ArrowRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
