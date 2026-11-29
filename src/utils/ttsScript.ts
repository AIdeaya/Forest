import type { ManualCategory } from '../types.ts';

const ORDINAL_LABELS = ['첫째', '둘째', '셋째', '넷째', '다섯째'];

export const MANUAL_AUDIO_CACHE_PREFIX = 'manual_mp3_v2_';

export function getManualAudioCacheKey(categoryId: string): string {
  return `${MANUAL_AUDIO_CACHE_PREFIX}${categoryId}`;
}

export function buildNaturalKoreanScript(category: ManualCategory): string {
  const cleanTitle = category.title.replace(/^\d+\.\s*/, '');
  const rulesText = category.coreRules
    .map((rule, idx) => `${ORDINAL_LABELS[idx] || `${idx + 1}번`}. ${rule}`)
    .join(' ');
  const prohibitedText = category.prohibitedActions
    .map((item) => item)
    .join(', ');

  return (
    `산림재난대응단 안전 매뉴얼 안내입니다. ` +
    `${cleanTitle} 분야입니다. ${category.shortSummary}. ` +
    `현장에서 꼭 지켜야 할 표준 절차입니다. ${rulesText} ` +
    `현장 긴급 주의 사항입니다. ${category.warningNote.replace(/^주의:\s*/, '')} ` +
    `마지막으로 절대 금지 사항입니다. ${prohibitedText} 등은 사고 위험이 크므로 절대 하지 마십시오. ` +
    `오늘도 안전하게 작업하시기 바랍니다.`
  );
}
