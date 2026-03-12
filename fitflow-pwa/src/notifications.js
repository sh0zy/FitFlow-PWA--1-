let reminderTimer = null;
let restTimer = null;

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.register('./sw.js');
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

export async function showAppNotification(title, body, tag = 'fitflow-alert') {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.ready;
  if (Notification.permission === 'granted') {
    await reg.active?.postMessage({ type: 'SHOW_NOTIFICATION', title, body, tag });
  }
}

export function clearReminderTimer() {
  if (reminderTimer) clearTimeout(reminderTimer);
}

export function scheduleDailyReminder(settings) {
  clearReminderTimer();
  if (!settings.reminderEnabled || !settings.reminderTime) return;

  const [h, m] = settings.reminderTime.split(':').map(Number);
  const now = new Date();
  const target = new Date();
  target.setHours(h, m, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);

  const ms = target - now;
  reminderTimer = setTimeout(async () => {
    await showAppNotification('FitFlow', `トレーニングの時間です。今日も1セットから始めましょう。`, 'daily-workout');
    scheduleDailyReminder(settings);
  }, ms);
}

export function startRestTimer(seconds, onTick, onDone) {
  clearRestTimer();
  let remain = Number(seconds || 0);
  onTick?.(remain);

  restTimer = setInterval(async () => {
    remain -= 1;
    onTick?.(remain);
    if (remain <= 0) {
      clearRestTimer();
      await showAppNotification('休憩終了', '次のセットを始めましょう。', 'rest-finished');
      onDone?.();
    }
  }, 1000);
}

export function clearRestTimer() {
  if (restTimer) {
    clearInterval(restTimer);
    restTimer = null;
  }
}
