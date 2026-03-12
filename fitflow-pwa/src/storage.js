import { uid, todayKey } from './utils.js';

const STORAGE_KEY = 'fitflow-state-v1';

function demoState() {
  const today = new Date();
  const d = (offset) => {
    const x = new Date(today);
    x.setDate(x.getDate() + offset);
    return x.toISOString().slice(0, 10);
  };

  return {
    theme: 'dark',
    installedAt: todayKey(),
    settings: {
      reminderEnabled: true,
      reminderTime: '19:00',
      notificationsGranted: false,
      autoStartRestTimer: true
    },
    goals: {
      weeklyWorkouts: 4,
      weeklyWeightEntries: 5,
      targetBodyWeight: 68
    },
    menuTemplates: [
      { id: uid(), part: '胸', name: 'ベンチプレス', reps: 8, sets: 4, weight: 60, restSec: 90, note: '肩甲骨を寄せる' },
      { id: uid(), part: '胸', name: 'インクラインダンベルプレス', reps: 10, sets: 3, weight: 20, restSec: 75, note: '' },
      { id: uid(), part: '背中', name: 'ラットプルダウン', reps: 10, sets: 4, weight: 45, restSec: 75, note: '' },
      { id: uid(), part: '脚', name: 'スクワット', reps: 8, sets: 5, weight: 80, restSec: 120, note: '深くしゃがむ' },
      { id: uid(), part: '肩', name: 'ショルダープレス', reps: 10, sets: 4, weight: 22, restSec: 75, note: '' },
      { id: uid(), part: '腕', name: 'バーベルカール', reps: 12, sets: 3, weight: 25, restSec: 60, note: '' },
      { id: uid(), part: '腹筋', name: 'アブローラー', reps: 12, sets: 3, weight: 0, restSec: 45, note: '' }
    ],
    workoutLogs: [
      { id: uid(), date: d(-6), part: '胸', name: 'ベンチプレス', reps: 8, sets: 4, weight: 57.5, restSec: 90, note: '', completedAt: Date.now() - 1000 * 60 * 60 * 24 * 6 },
      { id: uid(), date: d(-4), part: '背中', name: 'ラットプルダウン', reps: 10, sets: 4, weight: 45, restSec: 75, note: '可動域重視', completedAt: Date.now() - 1000 * 60 * 60 * 24 * 4 },
      { id: uid(), date: d(-3), part: '脚', name: 'スクワット', reps: 8, sets: 5, weight: 80, restSec: 120, note: '', completedAt: Date.now() - 1000 * 60 * 60 * 24 * 3 },
      { id: uid(), date: d(-1), part: '肩', name: 'ショルダープレス', reps: 10, sets: 4, weight: 22, restSec: 75, note: '', completedAt: Date.now() - 1000 * 60 * 60 * 24 },
      { id: uid(), date: d(0), part: '腹筋', name: 'アブローラー', reps: 12, sets: 3, weight: 0, restSec: 45, note: '', completedAt: Date.now() }
    ],
    weightLogs: [
      { id: uid(), date: d(-6), weight: 69.2, note: '朝食前' },
      { id: uid(), date: d(-5), weight: 69.0, note: '' },
      { id: uid(), date: d(-4), weight: 68.9, note: '' },
      { id: uid(), date: d(-3), weight: 68.7, note: '脚トレ翌日' },
      { id: uid(), date: d(-2), weight: 68.8, note: '' },
      { id: uid(), date: d(-1), weight: 68.6, note: '' },
      { id: uid(), date: d(0), weight: 68.5, note: '体調良い' }
    ]
  };
}

export function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const state = demoState();
    saveState(state);
    return state;
  }
  try {
    const parsed = JSON.parse(raw);
    return { ...demoState(), ...parsed };
  } catch {
    const state = demoState();
    saveState(state);
    return state;
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function resetState() {
  const state = demoState();
  saveState(state);
  return state;
}
