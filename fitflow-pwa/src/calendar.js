import { dateKey } from './utils.js';

export function createCalendarMatrix(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startDay = (first.getDay() + 6) % 7;
  const daysInMonth = last.getDate();

  const cells = [];
  for (let i = 0; i < startDay; i++) {
    const d = new Date(year, month, -(startDay - i - 1));
    cells.push({ date: dateKey(d), day: d.getDate(), currentMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    cells.push({ date: dateKey(d), day, currentMonth: true });
  }
  while (cells.length % 7 !== 0) {
    const idx = cells.length - (startDay + daysInMonth) + 1;
    const d = new Date(year, month + 1, idx);
    cells.push({ date: dateKey(d), day: d.getDate(), currentMonth: false });
  }
  return cells;
}
