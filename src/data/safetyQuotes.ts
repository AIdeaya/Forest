export interface SafetyQuote {
  text: string;
  subtext: string;
}

export const SAFETY_QUOTES: SafetyQuote[] = [
  {
    text: '안전은 타협할 수 없는 최고의 가치입니다.',
    subtext: '산림재난대응단 안전제일 실천 다짐',
  },
  {
    text: '1분의 사전 점검이 평생의 안전을 지킵니다.',
    subtext: '작업 시작 전 보호구와 장비 상태를 먼저 살피십시오.',
  },
  {
    text: '가장 빠른 길은 서두르지 않고 안전하게 가는 길입니다.',
    subtext: '무리한 작업보다 무사 귀가가 최우선입니다.',
  },
  {
    text: '안전모 턱끈 하나가 생명을 지키는 마지막 보루입니다.',
    subtext: '불편함은 잠시지만 안전의 결과는 영원합니다.',
  },
  {
    text: '내 안전은 내가 지키고, 동료의 안전은 우리가 함께 지킵니다.',
    subtext: '현장 투입 시 2인 1조 원칙을 반드시 준수합시다.',
  },
  {
    text: '산에서는 한 걸음 앞을 먼저 보고, 두 손의 안전을 먼저 살피십시오.',
    subtext: '급경사지와 낙엽 위 미끄럼 사고 예방 수칙',
  },
  {
    text: '설마 하는 작은 방심이 가장 큰 사고의 시작입니다.',
    subtext: '익숙한 작업일수록 기본 수칙을 철저히 지킵시다.',
  },
  {
    text: '기계톱의 날보다 더 예리해야 할 것은 작업자의 주의력입니다.',
    subtext: '절단 작업 전 주변 안전거리 확보 필수',
  },
  {
    text: '오늘 흘린 점검의 땀방울이 내일의 무사고 기록을 만듭니다.',
    subtext: '출동 전 5대 안전수칙 자가진단을 생활화합시다.',
  },
  {
    text: '몸이 무겁거나 어지러울 때는 멈추는 것이 가장 큰 용기입니다.',
    subtext: '무리하지 말고 즉시 조장에게 알린 뒤 휴식하십시오.',
  },
  {
    text: '화선 앞에서는 용기보다 퇴로 확보가 먼저입니다.',
    subtext: '진화 작업 전 비상 탈출로 2곳을 먼저 확인하십시오.',
  },
  {
    text: '가정의 행복은 오늘 현장에서 안전하게 집으로 돌아가는 데 있습니다.',
    subtext: '사랑하는 가족이 우리의 무사 귀가를 기다립니다.',
  },
  {
    text: '예방에는 지름길이 없으며, 기본 수칙 준수가 곧 최선의 방책입니다.',
    subtext: '표준 작업 매뉴얼 숙지 및 실천',
  },
  {
    text: '작은 위험 징후도 그냥 지나치지 말고 그 자리에서 바로잡읍시다.',
    subtext: '사소한 부주의 하나가 무재해 기록을 멈추게 합니다.',
  },
];

/**
 * KST(한국 표준시) 날짜 기준으로 매일 자정에 자동으로 다음 안전 명언을 반환합니다.
 */
export function getDailySafetyQuote(date: Date = new Date()): SafetyQuote {
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const kstDate = new Date(date.getTime() + kstOffsetMs);
  const daysSinceEpoch = Math.floor(kstDate.getTime() / (1000 * 60 * 60 * 24));
  const index = ((daysSinceEpoch % SAFETY_QUOTES.length) + SAFETY_QUOTES.length) % SAFETY_QUOTES.length;
  return SAFETY_QUOTES[index];
}
