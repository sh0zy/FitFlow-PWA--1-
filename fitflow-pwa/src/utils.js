export const BODY_PARTS = ['胸', '背中', '脚', '肩', '腕', '腹筋', '全身'];

export const uid = () => Math.random().toString(36).slice(2, 10);
export const todayKey = () => new Date().toISOString().slice(0, 10);

export function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
}

export function formatDateLong(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}

export function startOfWeek(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0,0,0,0);
  return d;
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function dateKey(date = new Date()) {
  return new Date(date).toISOString().slice(0, 10);
}

export function getLast7DateKeys() {
  const today = new Date();
  return [...Array(7)].map((_, i) => {
    const d = addDays(today, -6 + i);
    return dateKey(d);
  });
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function sum(arr) {
  return arr.reduce((a, b) => a + b, 0);
}

export function calcVolume(entry) {
  return Number(entry.weight || 0) * Number(entry.reps || 0) * Number(entry.sets || 0);
}

export function getTrainingDays(logs) {
  return [...new Set(logs.map((log) => log.date))].sort();
}

export function calcStreak(logs) {
  const days = getTrainingDays(logs);
  if (!days.length) return 0;
  let streak = 0;
  let cursor = new Date();
  cursor.setHours(0,0,0,0);

  for (;;) {
    const key = dateKey(cursor);
    if (days.includes(key)) {
      streak += 1;
      cursor = addDays(cursor, -1);
      continue;
    }
    if (streak === 0) cursor = addDays(cursor, -1);
    else break;

    const prevKey = dateKey(cursor);
    if (days.includes(prevKey)) {
      streak += 1;
      cursor = addDays(cursor, -1);
      continue;
    }
    break;
  }
  return streak;
}

export function groupLogsByDate(logs) {
  return logs.reduce((acc, log) => {
    acc[log.date] ??= [];
    acc[log.date].push(log);
    return acc;
  }, {});
}

export function getWeekSummary(logs, weightLogs) {
  const keys = getLast7DateKeys();
  return keys.map((key) => {
    const dayLogs = logs.filter((l) => l.date === key);
    const dayWeight = weightLogs.find((w) => w.date === key);
    return {
      date: key,
      workouts: dayLogs.length,
      sets: sum(dayLogs.map((l) => Number(l.sets || 0))),
      volume: sum(dayLogs.map(calcVolume)),
      weight: dayWeight ? Number(dayWeight.weight) : null
    };
  });
}

export function getPersonalBests(logs) {
  const map = {};
  for (const log of logs) {
    const prev = map[log.name];
    const weight = Number(log.weight || 0);
    const volume = calcVolume(log);
    if (!prev || weight > prev.weight || (weight === prev.weight && volume > prev.volume)) {
      map[log.name] = { name: log.name, weight, volume, date: log.date, reps: log.reps, sets: log.sets };
    }
  }
  return Object.values(map).sort((a,b) => b.weight - a.weight).slice(0, 8);
}

export function escapeHtml(str = '') {
  return str.replace(/[&<>"']/g, (m) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'": '&#39;' }[m]));
}

export function bodyPartEmoji(part) {
  return ({
    '胸': '🔥',
    '背中': '🧲',
    '脚': '🦵',
    '肩': '🏋️',
    '腕': '💪',
    '腹筋': '⚡',
    '全身': '🚀'
  })[part] || '💪';
}
