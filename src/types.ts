export type FontSizeScale = 'normal' | 'large' | 'xlarge';

export type ActiveTab = 'counter' | 'intro' | 'manual' | 'admin';

export interface TimeElapsed {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalHours: number;
}

export interface SafetyCheckItem {
  id: string;
  title: string;
  description: string;
  checked: boolean;
}

export interface ManualCategory {
  id: string;
  title: string;
  shortSummary: string;
  iconName: string;
  coreRules: string[];
  warningNote: string;
  prohibitedActions: string[];
}
