import { ActiveTab } from '../types';
import { MasanWeatherData } from './weatherService';

const ACTIVE_TAB_KEY = 'forest_safety_active_tab_v1';
const SELECTED_MANUAL_KEY = 'forest_safety_selected_manual_v1';
const MEMBER_NAME_KEY = 'forest_safety_member_name_v1';
const CHECKLIST_PREFIX = 'safety_checklist_';
const PLEDGE_PREFIX = 'safety_pledge_';
const WEATHER_CACHE_KEY = 'forest_safety_weather_cache_v1';

const AUDIO_DB_NAME = 'forest_safety_audio_cache_v1';
const AUDIO_STORE_NAME = 'audio_clips';

export interface CachedWeatherRecord {
  data: MasanWeatherData;
  savedAtLabel: string;
}

export interface DailyPledgeRecord {
  name: string;
  date: string;
  time: string;
}

/** Returns local YYYY-MM-DD key so Korean midnight boundaries match user's device clock */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getSavedActiveTab(): ActiveTab {
  try {
    const saved = localStorage.getItem(ACTIVE_TAB_KEY);
    if (saved === 'counter' || saved === 'intro' || saved === 'manual') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'counter';
}

export function saveActiveTab(tab: ActiveTab): void {
  if (tab === 'admin') return;
  try {
    localStorage.setItem(ACTIVE_TAB_KEY, tab);
  } catch {
    // Ignore storage quota/access errors
  }
}

export function getSavedManualId(validIds: string[]): string | null {
  try {
    const saved = localStorage.getItem(SELECTED_MANUAL_KEY);
    if (saved && validIds.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function saveSelectedManualId(manualId: string): void {
  try {
    localStorage.setItem(SELECTED_MANUAL_KEY, manualId);
  } catch {
    // Ignore storage quota/access errors
  }
}

export function getSavedMemberName(): string {
  try {
    return localStorage.getItem(MEMBER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveMemberName(name: string): void {
  try {
    localStorage.setItem(MEMBER_NAME_KEY, name);
  } catch {
    // Ignore storage quota/access errors
  }
}

export function getSavedChecklistCheckedIds(dateKey: string): string[] | null {
  try {
    const raw = localStorage.getItem(`${CHECKLIST_PREFIX}${dateKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return null;
}

export function saveChecklistCheckedIds(dateKey: string, checkedIds: string[]): void {
  try {
    localStorage.setItem(`${CHECKLIST_PREFIX}${dateKey}`, JSON.stringify(checkedIds));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function getSavedDailyPledge(dateKey: string): DailyPledgeRecord | null {
  try {
    const raw = localStorage.getItem(`${PLEDGE_PREFIX}${dateKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        name: typeof parsed.name === 'string' ? parsed.name : '대응단원',
        date: typeof parsed.date === 'string' ? parsed.date : dateKey,
        time: typeof parsed.time === 'string' ? parsed.time : '',
      };
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return null;
}

export function saveDailyPledge(dateKey: string, record: DailyPledgeRecord): void {
  try {
    localStorage.setItem(`${PLEDGE_PREFIX}${dateKey}`, JSON.stringify(record));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function clearDailyPledge(dateKey: string): void {
  try {
    localStorage.removeItem(`${PLEDGE_PREFIX}${dateKey}`);
  } catch {
    // Ignore storage access errors
  }
}

export function pruneOldDailyRecords(daysToKeep = 7): void {
  try {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Math.max(1, daysToKeep));
    const cutoffKey = getLocalDateKey(cutoff);
    const keysToRemove: string[] = [];

    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(CHECKLIST_PREFIX)) {
        const datePart = key.slice(CHECKLIST_PREFIX.length);
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart < cutoffKey) {
          keysToRemove.push(key);
        }
      } else if (key.startsWith(PLEDGE_PREFIX)) {
        const datePart = key.slice(PLEDGE_PREFIX.length);
        if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart < cutoffKey) {
          keysToRemove.push(key);
        }
      }
    }

    keysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore storage access errors
  }
}

export function clearUserSessionStorage(): void {
  try {
    localStorage.removeItem(MEMBER_NAME_KEY);
    const localKeysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(CHECKLIST_PREFIX) || key.startsWith(PLEDGE_PREFIX))) {
        localKeysToRemove.push(key);
      }
    }
    localKeysToRemove.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Ignore localStorage access errors
  }

  try {
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith('forest_visit_')) {
        sessionKeysToRemove.push(key);
      }
    }
    sessionKeysToRemove.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Ignore sessionStorage access errors
  }
}

export function getCachedWeather(): CachedWeatherRecord | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.data && typeof parsed.data.temperature === 'number') {
      return {
        data: parsed.data as MasanWeatherData,
        savedAtLabel: typeof parsed.savedAtLabel === 'string' ? parsed.savedAtLabel : '',
      };
    }
  } catch {
    // Ignore storage parse/access errors
  }
  return null;
}

export function saveCachedWeather(data: MasanWeatherData): CachedWeatherRecord {
  const now = new Date();
  const savedAtLabel =
    now.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) +
    ' ' +
    now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });

  const record: CachedWeatherRecord = { data, savedAtLabel };
  try {
    localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota/access errors
  }
  return record;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }

    const request = indexedDB.open(AUDIO_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        db.createObjectStore(AUDIO_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function getCachedAudioBlob(cacheKey: string): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const req = store.get(cacheKey);
      req.onsuccess = () => {
        const result = req.result;
        if (result instanceof Blob) {
          resolve(result);
        } else if (result && result.buffer instanceof ArrayBuffer) {
          resolve(new Blob([result.buffer], { type: result.type || 'audio/wav' }));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveCachedAudioBlob(cacheKey: string, blob: Blob): Promise<void> {
  try {
    const buffer = await blob.arrayBuffer();
    const db = await openAudioDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      store.put({ buffer, type: blob.type || 'audio/wav', savedAt: Date.now() }, cacheKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore IndexedDB storage errors gracefully
  }
}
