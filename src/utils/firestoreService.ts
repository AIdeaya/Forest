import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { ActiveTab } from '../types';

export const DEFAULT_BASE_ACCIDENT_DATE = '2026-10-30T00:00:00+09:00';
export const DEFAULT_BASE_DATE_LABEL = '2026년 10월 30일 (00시 기준)';
export const DEFAULT_BASE_DATE_SHORT_LABEL = '2026년 10월 30일';
export const DEFAULT_TARGET_GOAL_DAYS = 30;

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const MIN_MEMBER_NAME_LENGTH = 1;
export const MAX_MEMBER_NAME_LENGTH = 6;
export const MAX_BOARD_LABEL_LENGTH = 50;
export const MAX_TARGET_GOAL_DAYS = 3650;
export const VALID_CHECKLIST_IDS = ['check-1', 'check-2', 'check-3', 'check-4', 'check-5'] as const;
export const VALID_MANUAL_IDS = ['chainsaw', 'wildfire', 'logging', 'gear', 'health'] as const;
export const VALID_TABS: readonly ActiveTab[] = ['counter', 'intro', 'manual'] as const;

export interface SafetyBoardConfig {
  baseAccidentDate: string;
  baseDateLabel: string;
  baseDateShortLabel: string;
  targetGoalDays: number;
  updatedByName?: string;
  isDefaultFallback?: boolean;
}

export interface DailySummaryRecord {
  dateKey: string;
  pledgeCount: number;
  recentNames: string[];
  lastMemberName: string;
  lastPledgeTime: string;
}

export interface UserPreferencesRecord {
  memberName: string;
  selectedManualId: string;
  activeTab: ActiveTab;
}

export interface FirestoreDailyPledge {
  memberName: string;
  dateKey: string;
  timeLabel: string;
  checkedIds: string[];
}

export interface MemberRecord {
  uid: string;
  name: string;
  firstLoginAtMs: number;
  firstLoginLabel: string;
  lastLoginAtMs: number;
  lastLoginLabel: string;
}

export interface AdminPledgeRecord {
  id: string;
  uid: string;
  dateKey: string;
  memberName: string;
  timeLabel: string;
  checkedCount: number;
  createdAtMs: number;
  updatedAtLabel: string;
}

export interface UsageStatsRecord {
  dateKey: string;
  pageViews: number;
  counterViews: number;
  introViews: number;
  manualViews: number;
  audioPlays: number;
  updatedAtMs: number;
}

export function formatKstDateInputs(dateInput: string): {
  isoString: string;
  fullLabel: string;
  shortLabel: string;
} {
  const match = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error('올바른 날짜 형식(YYYY-MM-DD)을 입력해 주십시오.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    throw new Error('존재하지 않는 날짜입니다. 달력에서 올바른 날짜를 선택해 주십시오.');
  }
  const isoString = `${match[1]}-${match[2]}-${match[3]}T00:00:00+09:00`;
  const shortLabel = `${year}년 ${month}월 ${day}일`;
  const fullLabel = `${shortLabel} (00시 기준)`.slice(0, MAX_BOARD_LABEL_LENGTH);
  return { isoString, fullLabel, shortLabel };
}

export function extractDateInputFromIso(isoString: string): string {
  const match = isoString.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '2026-10-30';
}

export function extractShortDateLabel(fullLabel: string): string {
  return fullLabel.replace(/\s*\([^)]*\)\s*$/, '').trim() || DEFAULT_BASE_DATE_SHORT_LABEL;
}

function sanitizeCheckedIds(checkedIds: string[]): string[] {
  const validSet = new Set<string>(VALID_CHECKLIST_IDS);
  return Array.from(new Set(checkedIds)).filter((id) => validSet.has(id)).slice(0, 5);
}

function sanitizeManualId(id: string): string {
  return (VALID_MANUAL_IDS as readonly string[]).includes(id) ? id : 'chainsaw';
}

function sanitizeActiveTab(tab: string): 'counter' | 'intro' | 'manual' {
  if (tab === 'counter' || tab === 'intro' || tab === 'manual') {
    return tab;
  }
  return 'counter';
}

export function sanitizeDisplayName(rawName?: string | null, fallback = '대응단원'): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed || trimmed.includes('@')) {
    return fallback;
  }
  return trimmed.slice(0, 80);
}

function formatTimestampLabel(value: unknown): { ms: number; label: string } {
  if (value instanceof Timestamp) {
    const date = value.toDate();
    return {
      ms: date.getTime(),
      label: date.toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
    };
  }
  return { ms: 0, label: '기록 중...' };
}

export async function upsertUserProfile(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');

  try {
    const snap = await getDoc(ref);
    const email = user.email.slice(0, 200);
    const displayName = sanitizeDisplayName(user.displayName, '대응단원');

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        role: 'member',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        role: 'member',
        createdAt: existing.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertMemberRecord(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const path = `members/${user.uid}`;
  const ref = doc(db, 'members', user.uid);
  const name = sanitizeDisplayName(user.displayName, '대응단원');

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const nowTs = serverTimestamp();
      if (!snap.exists()) {
        tx.set(ref, {
          uid: user.uid,
          name,
          firstLoginAt: nowTs,
          lastLoginAt: nowTs,
        });
      } else {
        tx.update(ref, {
          name,
          lastLoginAt: nowTs,
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeAllMembers(
  onData: (members: MemberRecord[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = 'members';
  const ref = collection(db, 'members');

  return onSnapshot(
    ref,
    (snapshot) => {
      const list: MemberRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const first = formatTimestampLabel(data.firstLoginAt);
        const last = formatTimestampLabel(data.lastLoginAt);
        return {
          uid: typeof data.uid === 'string' ? data.uid : docSnap.id,
          name: sanitizeDisplayName(typeof data.name === 'string' ? data.name : '', '대응단원'),
          firstLoginAtMs: first.ms,
          firstLoginLabel: first.label,
          lastLoginAtMs: last.ms,
          lastLoginLabel: last.label,
        };
      });

      list.sort((a, b) => b.firstLoginAtMs - a.firstLoginAtMs);
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function fetchAllPledgesForAdmin(): Promise<AdminPledgeRecord[]> {
  const summariesPath = 'dailySummaries';
  let summaryDateKeys: string[] = [];

  try {
    const summarySnap = await getDocs(collection(db, 'dailySummaries'));
    summaryDateKeys = summarySnap.docs
      .map((docSnap) => docSnap.id)
      .filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, summariesPath);
  }

  const perDateResults = await Promise.all(
    summaryDateKeys.map(async (dateKey) => {
      const pledgesPath = `dailySummaries/${dateKey}/pledges`;
      try {
        const snap = await getDocs(collection(db, 'dailySummaries', dateKey, 'pledges'));
        return snap.docs.map((docSnap) => {
          const data = docSnap.data();
          const created = formatTimestampLabel(data.createdAt);
          const updated = formatTimestampLabel(data.updatedAt);
          return {
            id: `${dateKey}_${docSnap.id}`,
            uid: typeof data.uid === 'string' ? data.uid : docSnap.id,
            dateKey: typeof data.dateKey === 'string' ? data.dateKey : dateKey,
            memberName: sanitizeDisplayName(
              typeof data.memberName === 'string' ? data.memberName : '',
              '대응단원'
            ).slice(0, MAX_MEMBER_NAME_LENGTH),
            timeLabel: typeof data.timeLabel === 'string' ? data.timeLabel : '',
            checkedCount: Array.isArray(data.checkedIds) ? data.checkedIds.length : 5,
            createdAtMs: created.ms || updated.ms,
            updatedAtLabel: updated.label,
          } satisfies AdminPledgeRecord;
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, pledgesPath);
        return [];
      }
    })
  );

  const merged = perDateResults.flat();
  merged.sort((a, b) => {
    if (a.dateKey !== b.dateKey) {
      return b.dateKey.localeCompare(a.dateKey);
    }
    return b.createdAtMs - a.createdAtMs;
  });
  return merged;
}

export function subscribeAdminSummaries(
  onUpdate: () => void,
  onError?: (error: Error) => void
): () => void {
  const path = 'dailySummaries';
  return onSnapshot(
    collection(db, 'dailySummaries'),
    () => {
      onUpdate();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

async function reconcileDailySummaryForDate(dateKey: string): Promise<void> {
  const pledgesPath = `dailySummaries/${dateKey}/pledges`;
  const summaryPath = `dailySummaries/${dateKey}`;
  const summaryRef = doc(db, 'dailySummaries', dateKey);

  let remainingDocs: Array<{
    memberName: string;
    timeLabel: string;
    sortMs: number;
  }> = [];

  try {
    const snap = await getDocs(collection(db, 'dailySummaries', dateKey, 'pledges'));
    remainingDocs = snap.docs.map((docSnap) => {
      const data = docSnap.data();
      const updated = formatTimestampLabel(data.updatedAt);
      const created = formatTimestampLabel(data.createdAt);
      const memberName = sanitizeDisplayName(
        typeof data.memberName === 'string' ? data.memberName : '',
        '대응단원'
      ).slice(0, MAX_MEMBER_NAME_LENGTH);
      const timeLabel =
        (typeof data.timeLabel === 'string' ? data.timeLabel.trim() : '').slice(0, 20) || '방금';
      return {
        memberName,
        timeLabel,
        sortMs: updated.ms || created.ms,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, pledgesPath);
  }

  if (remainingDocs.length === 0) {
    try {
      await deleteDoc(summaryRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, summaryPath);
    }
    return;
  }

  remainingDocs.sort((a, b) => b.sortMs - a.sortMs);
  const latest = remainingDocs[0];
  const recentNames = remainingDocs
    .slice(0, 20)
    .map((item) => `${item.memberName} (${item.timeLabel})`.slice(0, 29));

  try {
    await setDoc(summaryRef, {
      dateKey,
      pledgeCount: Math.min(500, remainingDocs.length),
      recentNames,
      lastMemberName: latest.memberName,
      lastPledgeTime: latest.timeLabel,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, summaryPath);
  }
}

export async function deleteSinglePledgeAsAdmin(dateKey: string, uid: string): Promise<void> {
  const teamPledgePath = `dailySummaries/${dateKey}/pledges/${uid}`;
  const userPledgePath = `users/${uid}/dailyPledges/${dateKey}`;

  try {
    await deleteDoc(doc(db, 'dailySummaries', dateKey, 'pledges', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, teamPledgePath);
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'dailyPledges', dateKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, userPledgePath);
  }

  await reconcileDailySummaryForDate(dateKey);
}

export async function deleteMemberRecordOnlyAsAdmin(uid: string): Promise<void> {
  if (auth.currentUser && auth.currentUser.uid === uid) {
    throw new Error('관리자 계정은 삭제할 수 없습니다.');
  }
  const memberPath = `members/${uid}`;
  try {
    await deleteDoc(doc(db, 'members', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, memberPath);
  }
}

export async function deleteMemberAndPledgesAsAdmin(uid: string): Promise<void> {
  if (auth.currentUser && auth.currentUser.uid === uid) {
    throw new Error('관리자 계정은 삭제할 수 없습니다.');
  }
  const summariesPath = 'dailySummaries';
  let summaryDateKeys: string[] = [];

  try {
    const summarySnap = await getDocs(collection(db, 'dailySummaries'));
    summaryDateKeys = summarySnap.docs
      .map((docSnap) => docSnap.id)
      .filter((id) => /^\d{4}-\d{2}-\d{2}$/.test(id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, summariesPath);
  }

  for (const dateKey of summaryDateKeys) {
    const teamPledgePath = `dailySummaries/${dateKey}/pledges/${uid}`;
    const teamPledgeRef = doc(db, 'dailySummaries', dateKey, 'pledges', uid);

    let existsForMember = false;
    try {
      const snap = await getDoc(teamPledgeRef);
      existsForMember = snap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, teamPledgePath);
    }

    if (existsForMember) {
      await deleteSinglePledgeAsAdmin(dateKey, uid);
    } else {
      const userPledgePath = `users/${uid}/dailyPledges/${dateKey}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'dailyPledges', dateKey));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, userPledgePath);
      }
    }
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'private', 'profile'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/private/profile`);
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'preferences', 'settings'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/preferences/settings`);
  }

  await deleteMemberRecordOnlyAsAdmin(uid);
}

export function subscribeSafetyBoard(
  onData: (config: SafetyBoardConfig) => void,
  onError?: (error: Error) => void
): () => void {
  const path = 'safetyBoard/current';
  const ref = doc(db, 'safetyBoard', 'current');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          baseAccidentDate: DEFAULT_BASE_ACCIDENT_DATE,
          baseDateLabel: DEFAULT_BASE_DATE_LABEL,
          baseDateShortLabel: DEFAULT_BASE_DATE_SHORT_LABEL,
          targetGoalDays: DEFAULT_TARGET_GOAL_DAYS,
          isDefaultFallback: true,
        });
        return;
      }
      const data = snap.data();
      const baseDateLabel =
        typeof data.baseDateLabel === 'string' && data.baseDateLabel.trim()
          ? data.baseDateLabel
          : DEFAULT_BASE_DATE_LABEL;

      onData({
        baseAccidentDate:
          typeof data.baseAccidentDate === 'string'
            ? data.baseAccidentDate
            : DEFAULT_BASE_ACCIDENT_DATE,
        baseDateLabel,
        baseDateShortLabel: extractShortDateLabel(baseDateLabel),
        targetGoalDays:
          typeof data.targetGoalDays === 'number' && data.targetGoalDays >= 1
            ? data.targetGoalDays
            : DEFAULT_TARGET_GOAL_DAYS,
        updatedByName: typeof data.updatedByName === 'string' ? data.updatedByName : undefined,
        isDefaultFallback: false,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function updateSafetyBoardConfig(
  user: User,
  dateInput: string,
  targetGoalDays: number
): Promise<void> {
  const path = 'safetyBoard/current';
  const ref = doc(db, 'safetyBoard', 'current');
  const { isoString, fullLabel } = formatKstDateInputs(dateInput);
  const clampedDays = Math.min(
    MAX_TARGET_GOAL_DAYS,
    Math.max(1, Math.round(Number.isFinite(targetGoalDays) ? targetGoalDays : DEFAULT_TARGET_GOAL_DAYS))
  );
  const updatedByName = sanitizeDisplayName(user.displayName, '관리자').slice(0, 40);

  try {
    await setDoc(ref, {
      baseAccidentDate: isoString,
      baseDateLabel: fullLabel,
      targetGoalDays: clampedDays,
      updatedByUid: user.uid,
      updatedByName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeDailySummary(
  dateKey: string,
  onData: (summary: DailySummaryRecord | null) => void,
  onError?: (error: Error) => void
): () => void {
  const path = `dailySummaries/${dateKey}`;
  const ref = doc(db, 'dailySummaries', dateKey);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({
          dateKey,
          pledgeCount: 0,
          recentNames: [],
          lastMemberName: '',
          lastPledgeTime: '',
        });
        return;
      }
      const data = snap.data();
      onData({
        dateKey,
        pledgeCount: typeof data.pledgeCount === 'number' ? data.pledgeCount : 0,
        recentNames: Array.isArray(data.recentNames)
          ? data.recentNames.filter((item): item is string => typeof item === 'string')
          : [],
        lastMemberName: typeof data.lastMemberName === 'string' ? data.lastMemberName : '',
        lastPledgeTime: typeof data.lastPledgeTime === 'string' ? data.lastPledgeTime : '',
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export function subscribeUserPreferences(
  uid: string,
  onData: (prefs: UserPreferencesRecord | null) => void
): () => void {
  const path = `users/${uid}/preferences/settings`;
  const ref = doc(db, 'users', uid, 'preferences', 'settings');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        memberName:
          typeof data.memberName === 'string'
            ? data.memberName.slice(0, MAX_MEMBER_NAME_LENGTH)
            : '',
        selectedManualId:
          typeof data.selectedManualId === 'string'
            ? sanitizeManualId(data.selectedManualId)
            : 'chainsaw',
        activeTab:
          typeof data.activeTab === 'string' ? sanitizeActiveTab(data.activeTab) : 'counter',
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function saveUserPreferences(
  uid: string,
  prefs: UserPreferencesRecord
): Promise<void> {
  const path = `users/${uid}/preferences/settings`;
  const ref = doc(db, 'users', uid, 'preferences', 'settings');

  try {
    await setDoc(ref, {
      uid,
      memberName: prefs.memberName.trim().slice(0, MAX_MEMBER_NAME_LENGTH),
      selectedManualId: sanitizeManualId(prefs.selectedManualId),
      activeTab: sanitizeActiveTab(prefs.activeTab),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeDailyChecklist(
  uid: string,
  dateKey: string,
  onData: (checkedIds: string[] | null) => void
): () => void {
  const path = `users/${uid}/dailyChecklists/${dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyChecklists', dateKey);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      if (Array.isArray(data.checkedIds)) {
        onData(
          sanitizeCheckedIds(
            data.checkedIds.filter((item): item is string => typeof item === 'string')
          )
        );
      } else {
        onData(null);
      }
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function saveDailyChecklistToFirestore(
  uid: string,
  dateKey: string,
  checkedIds: string[]
): Promise<void> {
  const path = `users/${uid}/dailyChecklists/${dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyChecklists', dateKey);

  try {
    await setDoc(ref, {
      uid,
      dateKey,
      checkedIds: sanitizeCheckedIds(checkedIds),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeDailyPledge(
  uid: string,
  dateKey: string,
  onData: (pledge: FirestoreDailyPledge | null) => void
): () => void {
  const path = `users/${uid}/dailyPledges/${dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyPledges', dateKey);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        memberName:
          typeof data.memberName === 'string'
            ? data.memberName.slice(0, MAX_MEMBER_NAME_LENGTH)
            : '대응단원',
        dateKey,
        timeLabel: typeof data.timeLabel === 'string' ? data.timeLabel : '',
        checkedIds: Array.isArray(data.checkedIds)
          ? sanitizeCheckedIds(data.checkedIds.filter((x): x is string => typeof x === 'string'))
          : [...VALID_CHECKLIST_IDS],
      });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export async function submitDailyPledgeTransaction(params: {
  uid: string;
  dateKey: string;
  memberName: string;
  timeLabel: string;
  checkedIds: string[];
}): Promise<void> {
  const { uid, dateKey, memberName, timeLabel, checkedIds } = params;
  const cleanCheckedIds = sanitizeCheckedIds(checkedIds);
  if (cleanCheckedIds.length !== 5) {
    throw new Error('5대 안전수칙을 모두 체크한 후 서약할 수 있습니다.');
  }

  const trimmedName = memberName.trim();
  if (trimmedName.length < MIN_MEMBER_NAME_LENGTH || trimmedName.length > MAX_MEMBER_NAME_LENGTH) {
    throw new Error('단원 성명(이름)은 1~6자 이내로 입력해 주십시오.');
  }
  const cleanMemberName = trimmedName.slice(0, MAX_MEMBER_NAME_LENGTH);
  const cleanTimeLabel = (timeLabel.trim() || '방금').slice(0, 20);
  const newBadge = `${cleanMemberName} (${cleanTimeLabel})`.slice(0, 29);

  const summaryPath = `dailySummaries/${dateKey}`;
  const summaryRef = doc(db, 'dailySummaries', dateKey);
  const teamPledgeRef = doc(db, 'dailySummaries', dateKey, 'pledges', uid);
  const userPledgeRef = doc(db, 'users', uid, 'dailyPledges', dateKey);

  try {
    await runTransaction(db, async (tx) => {
      const [summarySnap, teamPledgeSnap, userPledgeSnap] = await Promise.all([
        tx.get(summaryRef),
        tx.get(teamPledgeRef),
        tx.get(userPledgeRef),
      ]);

      const nowTs = serverTimestamp();

      const teamCreatedAt = teamPledgeSnap.exists() ? teamPledgeSnap.data().createdAt : nowTs;
      tx.set(teamPledgeRef, {
        uid,
        dateKey,
        memberName: cleanMemberName,
        timeLabel: cleanTimeLabel,
        checkedIds: cleanCheckedIds,
        createdAt: teamCreatedAt,
        updatedAt: nowTs,
      });

      const userCreatedAt = userPledgeSnap.exists() ? userPledgeSnap.data().createdAt : nowTs;
      tx.set(userPledgeRef, {
        uid,
        dateKey,
        memberName: cleanMemberName,
        timeLabel: cleanTimeLabel,
        checkedIds: cleanCheckedIds,
        createdAt: userCreatedAt,
        updatedAt: nowTs,
      });

      if (!summarySnap.exists()) {
        tx.set(summaryRef, {
          dateKey,
          pledgeCount: 1,
          recentNames: [newBadge],
          lastMemberName: cleanMemberName,
          lastPledgeTime: cleanTimeLabel,
          updatedAt: nowTs,
        });
      } else {
        const existingData = summarySnap.data();
        const currentCount =
          typeof existingData.pledgeCount === 'number' && existingData.pledgeCount >= 1
            ? existingData.pledgeCount
            : 0;
        const alreadyPledged = teamPledgeSnap.exists();
        const nextCount = alreadyPledged ? Math.max(1, currentCount) : Math.min(500, currentCount + 1);

        let existingBadges: string[] = Array.isArray(existingData.recentNames)
          ? existingData.recentNames.filter((item): item is string => typeof item === 'string')
          : [];

        if (alreadyPledged) {
          const prevName =
            typeof teamPledgeSnap.data().memberName === 'string'
              ? teamPledgeSnap.data().memberName
              : '';
          const prevTime =
            typeof teamPledgeSnap.data().timeLabel === 'string'
              ? teamPledgeSnap.data().timeLabel
              : '';
          const oldBadge = `${prevName} (${prevTime})`.slice(0, 45);
          const idx = existingBadges.indexOf(oldBadge);
          if (idx !== -1) {
            existingBadges = [...existingBadges.slice(0, idx), ...existingBadges.slice(idx + 1)];
          }
        }

        const nextRecentNames = [newBadge, ...existingBadges.filter((b) => b !== newBadge)]
          .map((b) => b.slice(0, 29))
          .slice(0, 20);
        tx.set(summaryRef, {
          dateKey,
          pledgeCount: nextCount,
          recentNames: nextRecentNames,
          lastMemberName: cleanMemberName,
          lastPledgeTime: cleanTimeLabel,
          updatedAt: nowTs,
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, summaryPath);
  }
}

function clampUsageMetric(value: unknown): number {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return Math.min(1000000, value);
  }
  return 0;
}

export async function recordUsageEvent(
  dateKey: string,
  event: { pageView?: boolean; tab?: 'counter' | 'intro' | 'manual'; audioPlay?: boolean }
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  if (!event.pageView && !event.tab && !event.audioPlay) return;

  const path = `usageStats/${dateKey}`;
  const ref = doc(db, 'usageStats', dateKey);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const nowTs = serverTimestamp();

      if (!snap.exists()) {
        tx.set(ref, {
          dateKey,
          pageViews: event.pageView ? 1 : 0,
          counterViews: event.tab === 'counter' ? 1 : 0,
          introViews: event.tab === 'intro' ? 1 : 0,
          manualViews: event.tab === 'manual' ? 1 : 0,
          audioPlays: event.audioPlay ? 1 : 0,
          updatedAt: nowTs,
        });
        return;
      }

      const data = snap.data();
      const bump = (current: number, increment: boolean) =>
        increment ? Math.min(1000000, current + 1) : current;

      tx.update(ref, {
        pageViews: bump(clampUsageMetric(data.pageViews), Boolean(event.pageView)),
        counterViews: bump(clampUsageMetric(data.counterViews), event.tab === 'counter'),
        introViews: bump(clampUsageMetric(data.introViews), event.tab === 'intro'),
        manualViews: bump(clampUsageMetric(data.manualViews), event.tab === 'manual'),
        audioPlays: bump(clampUsageMetric(data.audioPlays), Boolean(event.audioPlay)),
        updatedAt: nowTs,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeUsageStats(
  onData: (stats: UsageStatsRecord[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = 'usageStats';
  const ref = collection(db, 'usageStats');

  return onSnapshot(
    ref,
    (snapshot) => {
      const records: UsageStatsRecord[] = snapshot.docs
        .filter((docSnap) => /^\d{4}-\d{2}-\d{2}$/.test(docSnap.id))
        .map((docSnap) => {
          const data = docSnap.data();
          const updated = formatTimestampLabel(data.updatedAt);
          return {
            dateKey: typeof data.dateKey === 'string' ? data.dateKey : docSnap.id,
            pageViews: clampUsageMetric(data.pageViews),
            counterViews: clampUsageMetric(data.counterViews),
            introViews: clampUsageMetric(data.introViews),
            manualViews: clampUsageMetric(data.manualViews),
            audioPlays: clampUsageMetric(data.audioPlays),
            updatedAtMs: updated.ms,
          };
        });

      records.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      onData(records);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

