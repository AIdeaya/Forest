import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
  isDailyReadQuota: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      isQuotaError: false,
      isDailyReadQuota: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || '';
    const isDailyReadQuota = raw.includes(
      'Free daily read units per project (free tier database)'
    );
    const isQuotaError = isDailyReadQuota || raw.includes('Quota exceeded');

    let friendlyMessage = '일시적인 데이터 동기화 오류가 발생했습니다.';
    if (isQuotaError) {
      friendlyMessage =
        '오늘의 Firebase 무료 사용량 한도를 초과했습니다. 할당량은 내일 초기화됩니다.';
    } else if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
      friendlyMessage = '데이터 접근 권한을 확인하는 중 문제가 발생했습니다. 다시 로그인해 주세요.';
    }

    return {
      hasError: true,
      errorMessage: friendlyMessage,
      isQuotaError,
      isDailyReadQuota,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
      return (
        <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border-2 border-red-300 shadow-xl p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-8 h-8" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-black text-slate-900">
              안전 포털 연결 안내
            </h1>
            <p className="text-sm font-bold text-slate-700 leading-relaxed">
              {this.state.errorMessage}
            </p>
            {this.state.isDailyReadQuota && (
              <p className="text-xs text-slate-600 break-all">
                프로젝트 업그레이드: {upgradeUrl}
              </p>
            )}
            <button
              onClick={() => window.location.reload()}
              className="w-full py-3.5 px-5 bg-green-950 hover:bg-green-900 text-yellow-300 font-black rounded-xl border-2 border-yellow-400 flex items-center justify-center gap-2 min-h-[48px]"
            >
              <RefreshCw className="w-5 h-5" aria-hidden="true" />
              <span>화면 새로고침</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
