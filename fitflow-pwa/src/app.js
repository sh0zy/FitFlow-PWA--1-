import { loadState, saveState, resetState } from './storage.js';
import { BODY_PARTS, uid, todayKey, formatDate, formatDateLong, getWeekSummary, calcStreak, getPersonalBests, calcVolume, groupLogsByDate, bodyPartEmoji, escapeHtml } from './utils.js';
import { createCalendarMatrix } from './calendar.js';
import { drawLineChart, drawBarChart } from './charts.js';
import { registerServiceWorker, requestNotificationPermission, scheduleDailyReminder, startRestTimer, clearRestTimer } from './notifications.js';

const state = loadState();

const els = {
  homeView: document.getElementById('homeView'),
  recordView: document.getElementById('recordView'),
  calendarView: document.getElementById('calendarView'),
  statsView: document.getElementById('statsView'),
  settingsView: document.getElementById('settingsView'),
  navBtns: [...document.querySelectorAll('.nav-btn')],
  themeToggle: document.getElementById('themeToggle'),
  toast: document.getElementById('toast'),
  menuDialog: document.getElementById('menuDialog'),
  exerciseDialog: document.getElementById('exerciseDialog'),
  weightDialog: document.getElementById('weightDialog'),
  goalsDialog: document.getElementById('goalsDialog')
};

let selectedBodyPart = 'すべて';
let recordFilterPart = 'すべて';
let recordSearch = '';
let selectedDate = todayKey();
let calendarCursor = new Date();
let statsMetric = 'volume';
let restTick = 0;

function persist() {
  saveState(state);
}

function setTheme() {
  document.body.classList.toggle('light', state.theme === 'light');
  els.themeToggle.textContent = state.theme === 'light' ? '🌞' : '🌙';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.theme === 'light' ? '#f8fbff' : '#0f172a');
}

function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.remove('show'), 2400);
}

function switchView(viewId) {
  [...document.querySelectorAll('.view')].forEach((v) => v.classList.toggle('active', v.id === viewId));
  els.navBtns.forEach((b) => b.classList.toggle('active', b.dataset.view === viewId));
  if (viewId === 'statsView') drawChartsSoon();
}

function weeklyWorkoutCount() {
  return getWeekSummary(state.workoutLogs, state.weightLogs).reduce((acc, cur) => acc + (cur.workouts > 0 ? 1 : 0), 0);
}

function weeklyWeightEntries() {
  return getWeekSummary(state.workoutLogs, state.weightLogs).filter((x) => x.weight !== null).length;
}

function currentWeight() {
  return [...state.weightLogs].sort((a,b) => b.date.localeCompare(a.date))[0]?.weight ?? '-';
}

function targetProgress() {
  const workouts = weeklyWorkoutCount();
  return Math.min(100, Math.round((workouts / Math.max(state.goals.weeklyWorkouts, 1)) * 100));
}

function getTodayLogs() {
  return state.workoutLogs.filter((x) => x.date === todayKey()).sort((a,b) => b.completedAt - a.completedAt);
}

function getLogsBySearch() {
  return state.workoutLogs
    .filter((log) => recordFilterPart === 'すべて' ? true : log.part === recordFilterPart)
    .filter((log) => !recordSearch ? true : `${log.name} ${log.note} ${log.part}`.toLowerCase().includes(recordSearch.toLowerCase()))
    .sort((a,b) => (b.date + b.completedAt).localeCompare(a.date + a.completedAt));
}

function openDialog(dialog, html) {
  dialog.innerHTML = html;
  dialog.showModal();
}

function closeDialog(dialog) {
  dialog.close();
}

function renderHome() {
  const streak = calcStreak(state.workoutLogs);
  const week = getWeekSummary(state.workoutLogs, state.weightLogs);
  const totalSets = week.reduce((a,b) => a + b.sets, 0);
  const totalVolume = Math.round(week.reduce((a,b) => a + b.volume, 0));
  const pbs = getPersonalBests(state.workoutLogs).slice(0, 3);
  const todayLogs = getTodayLogs();

  els.homeView.innerHTML = `
    <section class="hero-panel">
      <div>
        <h2>継続を、もっと自然に。</h2>
        <p class="card-sub">今日の記録・週間進捗・体重推移を1画面で確認できます。</p>
      </div>
      <div class="pill-row">
        <span class="pill success">🔥 継続 ${streak} 日</span>
        <span class="pill">🎯 今週 ${weeklyWorkoutCount()}/${state.goals.weeklyWorkouts} 回</span>
        <span class="pill warn">⚖️ 最新 ${currentWeight()} kg</span>
      </div>
      <div>
        <div class="card-sub" style="margin-bottom:8px;">今週の目標達成率</div>
        <div class="progress-bar"><span style="width:${targetProgress()}%"></span></div>
      </div>
      <div class="inline-actions">
        <button class="primary-btn" id="quickAddWorkoutBtn">今日の記録を追加</button>
        <button class="secondary-btn" id="quickWeightBtn">体重を記録</button>
      </div>
    </section>

    <section class="kpi-grid">
      <div class="kpi">
        <div class="label">今週の総セット数</div>
        <div class="value">${totalSets}</div>
      </div>
      <div class="kpi">
        <div class="label">今週の総重量</div>
        <div class="value">${totalVolume.toLocaleString()}</div>
      </div>
      <div class="kpi">
        <div class="label">本日の記録数</div>
        <div class="value">${todayLogs.length}</div>
      </div>
      <div class="kpi">
        <div class="label">登録メニュー数</div>
        <div class="value">${state.menuTemplates.length}</div>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>部位別メニュー</h2>
          <p class="card-sub">テンプレートからすぐに今日の記録へ追加できます。</p>
        </div>
        <button class="small-btn" id="openMenuDialogBtn">管理</button>
      </div>
      <div class="pill-row" id="bodyPartFilters">
        ${['すべて', ...BODY_PARTS].map(part => `<button class="chip-btn ${selectedBodyPart === part ? 'active' : ''}" data-part="${part}">${part}</button>`).join('')}
      </div>
      <div class="menu-grid" style="margin-top:12px;">
        ${state.menuTemplates.filter(item => selectedBodyPart === 'すべて' ? true : item.part === selectedBodyPart).map(item => `
          <div class="menu-chip">
            <h3>${bodyPartEmoji(item.part)} ${escapeHtml(item.name)}</h3>
            <small>${item.part} / ${item.sets}セット × ${item.reps}回 / ${item.weight}kg</small>
            <div class="action-row">
              <button class="small-btn" data-use-menu="${item.id}">今日に追加</button>
              <button class="ghost-btn" data-edit-menu="${item.id}">編集</button>
            </div>
          </div>
        `).join('') || `<div class="empty">この部位のメニューがまだありません。</div>`}
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>自己ベスト</h2>
          <p class="card-sub">種目ごとの最高重量を自動で集計します。</p>
        </div>
      </div>
      <div class="list">
        ${pbs.map(pb => `
          <div class="list-item">
            <div class="list-head">
              <div>
                <h3>${escapeHtml(pb.name)}</h3>
                <div class="meta-row"><span class="tag">${pb.weight}kg</span><span>${formatDate(pb.date)}</span></div>
              </div>
              <div class="muted">${pb.sets}セット × ${pb.reps}回</div>
            </div>
          </div>
        `).join('') || `<div class="empty">記録が増えると自己ベストが表示されます。</div>`}
      </div>
    </section>
  `;

  document.getElementById('quickAddWorkoutBtn')?.addEventListener('click', () => openExerciseDialog());
  document.getElementById('quickWeightBtn')?.addEventListener('click', () => openWeightDialog());
  document.getElementById('openMenuDialogBtn')?.addEventListener('click', () => openMenuDialog());
  document.getElementById('bodyPartFilters')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-part]');
    if (!btn) return;
    selectedBodyPart = btn.dataset.part;
    render();
  });
  els.homeView.querySelectorAll('[data-use-menu]').forEach((btn) => btn.addEventListener('click', () => addMenuToToday(btn.dataset.useMenu)));
  els.homeView.querySelectorAll('[data-edit-menu]').forEach((btn) => btn.addEventListener('click', () => openMenuDialog(btn.dataset.editMenu)));
}

function renderRecord() {
  const todayLogs = getTodayLogs();
  const filtered = getLogsBySearch();

  els.recordView.innerHTML = `
    <section class="card">
      <div class="card-title">
        <div>
          <h2>今日のトレーニング記録</h2>
          <p class="card-sub">${formatDateLong(todayKey())}</p>
        </div>
        <button class="primary-btn" id="addWorkoutBtn">追加</button>
      </div>

      <div class="stats-grid" style="margin-bottom:12px;">
        <div class="stat-box"><div class="label">本日の総セット</div><div class="value">${todayLogs.reduce((a,b) => a + Number(b.sets || 0), 0)}</div></div>
        <div class="stat-box"><div class="label">本日の総重量</div><div class="value">${Math.round(todayLogs.reduce((a,b) => a + calcVolume(b), 0)).toLocaleString()}</div></div>
      </div>

      <div class="list">
        ${todayLogs.map(log => workoutCard(log, true)).join('') || `<div class="empty">まだ記録がありません。右上の追加から始めましょう。</div>`}
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>履歴検索・絞り込み</h2>
          <p class="card-sub">部位やキーワードで過去の記録をすばやく確認。</p>
        </div>
      </div>
      <div class="search-bar">
        <input id="recordSearchInput" placeholder="種目名・メモで検索" value="${escapeHtml(recordSearch)}" />
      </div>
      <div class="filter-row" id="recordPartFilter">
        ${['すべて', ...BODY_PARTS].map(part => `<button class="chip-btn ${recordFilterPart === part ? 'active' : ''}" data-rpart="${part}">${part}</button>`).join('')}
      </div>
      <div class="list" style="margin-top:12px;">
        ${filtered.map(log => workoutCard(log, false)).join('') || `<div class="empty">条件に合う履歴がありません。</div>`}
      </div>
    </section>
  `;

  document.getElementById('addWorkoutBtn')?.addEventListener('click', () => openExerciseDialog());
  document.getElementById('recordSearchInput')?.addEventListener('input', (e) => {
    recordSearch = e.target.value;
    renderRecord();
  });
  document.getElementById('recordPartFilter')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rpart]');
    if (!btn) return;
    recordFilterPart = btn.dataset.rpart;
    renderRecord();
  });

  bindWorkoutCardActions(els.recordView);
}

function workoutCard(log, showRest) {
  return `
    <div class="list-item">
      <div class="list-head">
        <div>
          <h3>${bodyPartEmoji(log.part)} ${escapeHtml(log.name)}</h3>
          <div class="meta-row">
            <span class="tag">${log.part}</span>
            <span>${formatDate(log.date)}</span>
            <span>${log.sets}セット × ${log.reps}回</span>
            <span>${log.weight}kg</span>
          </div>
        </div>
        <div class="muted">${Math.round(calcVolume(log)).toLocaleString()} kg</div>
      </div>
      ${log.note ? `<div class="helper">📝 ${escapeHtml(log.note)}</div>` : ''}
      <div class="action-row">
        ${showRest ? `<button class="small-btn" data-rest="${log.restSec}">休憩 ${log.restSec}秒</button>` : ''}
        <button class="ghost-btn" data-edit-log="${log.id}">編集</button>
        <button class="danger-btn" data-delete-log="${log.id}">削除</button>
      </div>
    </div>
  `;
}

function bindWorkoutCardActions(container) {
  container.querySelectorAll('[data-rest]').forEach(btn => btn.addEventListener('click', () => {
    const sec = Number(btn.dataset.rest || 60);
    startRest(sec);
  }));
  container.querySelectorAll('[data-edit-log]').forEach(btn => btn.addEventListener('click', () => openExerciseDialog(btn.dataset.editLog, true)));
  container.querySelectorAll('[data-delete-log]').forEach(btn => btn.addEventListener('click', () => {
    state.workoutLogs = state.workoutLogs.filter(x => x.id !== btn.dataset.deleteLog);
    persist();
    showToast('記録を削除しました');
    render();
  }));
}

function renderCalendar() {
  const year = calendarCursor.getFullYear();
  const month = calendarCursor.getMonth();
  const matrix = createCalendarMatrix(year, month);
  const grouped = groupLogsByDate(state.workoutLogs);
  const weightDates = new Set(state.weightLogs.map(w => w.date));

  els.calendarView.innerHTML = `
    <section class="card">
      <div class="calendar-header">
        <button class="small-btn" id="prevMonthBtn">←</button>
        <div style="text-align:center;">
          <h2>${year}年 ${month + 1}月</h2>
          <p class="card-sub">トレーニング日は緑、体重記録日は黄の印で表示</p>
        </div>
        <button class="small-btn" id="nextMonthBtn">→</button>
      </div>
      <div class="calendar-week">
        ${['月','火','水','木','金','土','日'].map(day => `<span>${day}</span>`).join('')}
      </div>
      <div class="calendar-grid">
        ${matrix.map(cell => {
          const workoutCount = grouped[cell.date]?.length || 0;
          const hasWeight = weightDates.has(cell.date);
          const isToday = cell.date === todayKey();
          const active = cell.date === selectedDate;
          return `
            <button class="calendar-day ${cell.currentMonth ? '' : 'muted-day'} ${isToday ? 'today' : ''} ${active ? 'active-day' : ''}" data-date="${cell.date}">
              <span>${cell.day}</span>
              <span class="dot-row">
                ${workoutCount ? `<span class="dot"></span>` : ''}
                ${hasWeight ? `<span class="dot weight"></span>` : ''}
              </span>
            </button>
          `;
        }).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>${formatDateLong(selectedDate)}</h2>
          <p class="card-sub">選択した日のトレーニング内容と体重メモ</p>
        </div>
      </div>
      <div class="list">
        ${(grouped[selectedDate] || []).map(log => workoutCard(log, false)).join('') || `<div class="empty">この日のトレーニング記録はありません。</div>`}
      </div>
      <hr class="sep" />
      <div style="margin-top:12px;">
        ${renderWeightSummary(selectedDate)}
      </div>
    </section>
  `;

  document.getElementById('prevMonthBtn')?.addEventListener('click', () => {
    calendarCursor.setMonth(calendarCursor.getMonth() - 1);
    renderCalendar();
  });
  document.getElementById('nextMonthBtn')?.addEventListener('click', () => {
    calendarCursor.setMonth(calendarCursor.getMonth() + 1);
    renderCalendar();
  });
  els.calendarView.querySelectorAll('[data-date]').forEach(btn => btn.addEventListener('click', () => {
    selectedDate = btn.dataset.date;
    renderCalendar();
  }));
  bindWorkoutCardActions(els.calendarView);
}

function renderWeightSummary(date) {
  const item = state.weightLogs.find(w => w.date === date);
  if (!item) return `<div class="empty">この日の体重記録はありません。</div>`;
  return `
    <div class="list-item">
      <div class="list-head">
        <div>
          <h3>⚖️ ${item.weight} kg</h3>
          <div class="meta-row"><span>${formatDate(item.date)}</span></div>
        </div>
        <button class="ghost-btn" data-edit-weight="${item.id}">編集</button>
      </div>
      ${item.note ? `<div class="helper">📝 ${escapeHtml(item.note)}</div>` : `<div class="helper">メモなし</div>`}
    </div>
  `;
}

function renderStats() {
  const week = getWeekSummary(state.workoutLogs, state.weightLogs);
  const labels = week.map(d => d.date);
  const metricMap = {
    workouts: week.map(d => d.workouts),
    sets: week.map(d => d.sets),
    volume: week.map(d => Math.round(d.volume)),
    weight: week.map(d => d.weight)
  };

  els.statsView.innerHTML = `
    <section class="card">
      <div class="card-title">
        <div>
          <h2>週ごとのグラフ</h2>
          <p class="card-sub">記録実データと連動して自動更新されます。</p>
        </div>
      </div>
      <div class="metric-tabs" id="metricTabs">
        <button class="chip-btn ${statsMetric === 'workouts' ? 'active' : ''}" data-metric="workouts">回数</button>
        <button class="chip-btn ${statsMetric === 'sets' ? 'active' : ''}" data-metric="sets">総セット</button>
        <button class="chip-btn ${statsMetric === 'volume' ? 'active' : ''}" data-metric="volume">総重量</button>
        <button class="chip-btn ${statsMetric === 'weight' ? 'active' : ''}" data-metric="weight">体重</button>
      </div>
      <div class="chart-wrap" style="margin-top:12px;">
        <canvas id="statsChart" height="220"></canvas>
      </div>
      <div class="stats-grid" style="margin-top:12px;">
        <div class="stat-box"><div class="label">今週トレ日</div><div class="value">${weeklyWorkoutCount()}</div></div>
        <div class="stat-box"><div class="label">今週体重記録</div><div class="value">${weeklyWeightEntries()}</div></div>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>体重推移</h2>
          <p class="card-sub">日別・週別の変化が見やすいシンプル表示。</p>
        </div>
        <button class="primary-btn" id="addWeightBtn">体重を記録</button>
      </div>
      <div class="chart-wrap">
        <canvas id="weightChart" height="220"></canvas>
      </div>
      <div class="list" style="margin-top:12px;">
        ${[...state.weightLogs].sort((a,b) => b.date.localeCompare(a.date)).slice(0,7).map(w => `
          <div class="list-item">
            <div class="list-head">
              <div>
                <h3>${w.weight} kg</h3>
                <div class="meta-row"><span>${formatDate(w.date)}</span></div>
              </div>
              <button class="ghost-btn" data-edit-weight="${w.id}">編集</button>
            </div>
            ${w.note ? `<div class="helper">📝 ${escapeHtml(w.note)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>目標 & 継続管理</h2>
          <p class="card-sub">週間トレ回数と目標体重を設定できます。</p>
        </div>
        <button class="small-btn" id="editGoalsBtn">編集</button>
      </div>
      <div class="three-col">
        <div class="goal-box">
          <div class="label">週間目標</div>
          <div class="value">${weeklyWorkoutCount()} / ${state.goals.weeklyWorkouts}</div>
        </div>
        <div class="goal-box">
          <div class="label">体重記録目標</div>
          <div class="value">${weeklyWeightEntries()} / ${state.goals.weeklyWeightEntries}</div>
        </div>
        <div class="goal-box">
          <div class="label">目標体重</div>
          <div class="value">${state.goals.targetBodyWeight} kg</div>
        </div>
      </div>
    </section>
  `;

  document.getElementById('metricTabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-metric]');
    if (!btn) return;
    statsMetric = btn.dataset.metric;
    renderStats();
    drawChartsSoon();
  });
  document.getElementById('addWeightBtn')?.addEventListener('click', () => openWeightDialog());
  document.getElementById('editGoalsBtn')?.addEventListener('click', () => openGoalsDialog());
  els.statsView.querySelectorAll('[data-edit-weight]').forEach(btn => btn.addEventListener('click', () => openWeightDialog(btn.dataset.editWeight)));
  drawChartsSoon(labels, metricMap);
}

function drawChartsSoon() {
  requestAnimationFrame(() => {
    const week = getWeekSummary(state.workoutLogs, state.weightLogs);
    const labels = week.map(d => d.date);
    const metricMap = {
      workouts: week.map(d => d.workouts),
      sets: week.map(d => d.sets),
      volume: week.map(d => Math.round(d.volume)),
      weight: week.map(d => d.weight)
    };
    const statsCanvas = document.getElementById('statsChart');
    const weightCanvas = document.getElementById('weightChart');
    if (statsCanvas) {
      if (statsMetric === 'workouts' || statsMetric === 'sets') drawBarChart(statsCanvas, labels, metricMap[statsMetric]);
      else drawLineChart(statsCanvas, labels, metricMap[statsMetric]);
    }
    if (weightCanvas) drawLineChart(weightCanvas, labels, metricMap.weight);
  });
}

function renderSettings() {
  els.settingsView.innerHTML = `
    <section class="card">
      <div class="card-title">
        <div>
          <h2>通知</h2>
          <p class="card-sub">トレーニング時間の通知と休憩タイマー通知を設定。</p>
        </div>
      </div>
      <div class="form-grid">
        <div class="form-row">
          <label>通知権限</label>
          <div class="inline-actions">
            <button class="primary-btn" id="grantNotifBtn">通知を許可する</button>
            <span class="pill ${state.settings.notificationsGranted ? 'success' : ''}">
              ${state.settings.notificationsGranted ? '許可済み' : '未許可'}
            </span>
          </div>
          <p class="helper">ブラウザ/PWAでは通知権限の許可が必要です。休憩タイマー通知は即時動作、毎日通知はアプリ実行中のスケジュール方式です。</p>
        </div>
        <div class="form-inline">
          <div class="form-row">
            <label>毎日通知する</label>
            <select id="reminderEnabled">
              <option value="true" ${state.settings.reminderEnabled ? 'selected' : ''}>オン</option>
              <option value="false" ${!state.settings.reminderEnabled ? 'selected' : ''}>オフ</option>
            </select>
          </div>
          <div class="form-row">
            <label>通知時刻</label>
            <input id="reminderTime" type="time" value="${state.settings.reminderTime}" />
          </div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>表示設定</h2>
          <p class="card-sub">ダークモード、PWA、オフライン利用に対応。</p>
        </div>
      </div>
      <div class="list">
        <div class="list-item">
          <div class="list-head">
            <div>
              <h3>テーマ</h3>
              <div class="meta-row"><span>${state.theme === 'light' ? 'ライト' : 'ダーク'}</span></div>
            </div>
            <button class="small-btn" id="toggleThemeBtn">${state.theme === 'light' ? 'ダークへ' : 'ライトへ'}</button>
          </div>
        </div>
        <div class="list-item">
          <div class="list-head">
            <div>
              <h3>ホーム画面追加</h3>
              <div class="meta-row"><span>PWA対応済み</span></div>
            </div>
          </div>
          <div class="helper">Chrome/Edge の「ホーム画面に追加」「アプリをインストール」でアプリ化できます。service worker によりオフラインで再起動しやすい構成です。</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-title">
        <div>
          <h2>データ管理</h2>
          <p class="card-sub">localStorage に自動保存。後でバックエンド移行しやすい構成です。</p>
        </div>
      </div>
      <div class="inline-actions">
        <button class="secondary-btn" id="exportBtn">JSONエクスポート</button>
        <label class="small-btn" for="importInput">JSONインポート</label>
        <input id="importInput" type="file" accept="application/json" hidden />
        <button class="danger-btn" id="resetBtn">初期データに戻す</button>
      </div>
    </section>
  `;

  document.getElementById('grantNotifBtn')?.addEventListener('click', async () => {
    const result = await requestNotificationPermission();
    state.settings.notificationsGranted = result === 'granted';
    persist();
    applyReminder();
    renderSettings();
    showToast(result === 'granted' ? '通知を許可しました' : '通知が許可されませんでした');
  });
  document.getElementById('reminderEnabled')?.addEventListener('change', (e) => {
    state.settings.reminderEnabled = e.target.value === 'true';
    persist();
    applyReminder();
    showToast('通知設定を保存しました');
  });
  document.getElementById('reminderTime')?.addEventListener('change', (e) => {
    state.settings.reminderTime = e.target.value;
    persist();
    applyReminder();
    showToast('通知時刻を保存しました');
  });
  document.getElementById('toggleThemeBtn')?.addEventListener('click', toggleTheme);
  document.getElementById('exportBtn')?.addEventListener('click', exportData);
  document.getElementById('importInput')?.addEventListener('change', importData);
  document.getElementById('resetBtn')?.addEventListener('click', () => {
    if (!confirm('データを初期状態に戻しますか？')) return;
    const newState = resetState();
    Object.assign(state, newState);
    persist();
    applyState();
    showToast('初期データに戻しました');
  });
}

function openMenuDialog(editId = null) {
  const item = state.menuTemplates.find(x => x.id === editId);
  openDialog(els.menuDialog, `
    <form method="dialog" class="modal-body" id="menuForm">
      <div class="modal-head">
        <h3>${item ? 'メニュー編集' : 'メニュー追加'}</h3>
        <button type="button" class="icon-btn" id="closeMenuDialog">✕</button>
      </div>
      <div class="form-grid">
        <div class="form-row">
          <label>部位</label>
          <select name="part">${BODY_PARTS.map(part => `<option value="${part}" ${item?.part === part ? 'selected' : ''}>${part}</option>`).join('')}</select>
        </div>
        <div class="form-row">
          <label>種目名</label>
          <input name="name" required value="${item?.name ?? ''}" placeholder="例: ベンチプレス" />
        </div>
        <div class="form-inline three">
          <div class="form-row"><label>回数</label><input name="reps" type="number" min="1" value="${item?.reps ?? 10}" /></div>
          <div class="form-row"><label>セット</label><input name="sets" type="number" min="1" value="${item?.sets ?? 3}" /></div>
          <div class="form-row"><label>重量(kg)</label><input name="weight" type="number" min="0" step="0.5" value="${item?.weight ?? 0}" /></div>
        </div>
        <div class="form-row">
          <label>休憩秒数</label>
          <input name="restSec" type="number" min="10" step="5" value="${item?.restSec ?? 60}" />
        </div>
        <div class="form-row">
          <label>メモ</label>
          <textarea name="note" placeholder="フォームの意識や注意点">${item?.note ?? ''}</textarea>
        </div>
      </div>
      <div class="modal-foot">
        ${item ? `<button type="button" class="danger-btn" id="deleteMenuBtn">削除</button>` : ''}
        <button type="button" class="ghost-btn" id="cancelMenuBtn">キャンセル</button>
        <button type="submit" class="primary-btn">保存</button>
      </div>
    </form>
  `);

  document.getElementById('closeMenuDialog').onclick =
  document.getElementById('cancelMenuBtn').onclick = () => closeDialog(els.menuDialog);

  document.getElementById('deleteMenuBtn')?.addEventListener('click', () => {
    state.menuTemplates = state.menuTemplates.filter(x => x.id !== editId);
    persist();
    closeDialog(els.menuDialog);
    render();
    showToast('メニューを削除しました');
  });

  document.getElementById('menuForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      id: item?.id ?? uid(),
      part: fd.get('part'),
      name: fd.get('name').trim(),
      reps: Number(fd.get('reps')),
      sets: Number(fd.get('sets')),
      weight: Number(fd.get('weight')),
      restSec: Number(fd.get('restSec')),
      note: fd.get('note').trim()
    };
    if (item) {
      const idx = state.menuTemplates.findIndex(x => x.id === item.id);
      state.menuTemplates[idx] = payload;
    } else {
      state.menuTemplates.unshift(payload);
    }
    persist();
    closeDialog(els.menuDialog);
    render();
    showToast(item ? 'メニューを更新しました' : 'メニューを追加しました');
  });
}

function addMenuToToday(menuId) {
  const menu = state.menuTemplates.find(x => x.id === menuId);
  if (!menu) return;
  state.workoutLogs.unshift({
    ...menu,
    id: uid(),
    date: todayKey(),
    completedAt: Date.now()
  });
  persist();
  render();
  showToast('今日の記録に追加しました');
  if (state.settings.autoStartRestTimer) startRest(menu.restSec);
}

function openExerciseDialog(editId = null, isLogEdit = false) {
  const item = editId ? state.workoutLogs.find(x => x.id === editId) : null;
  openDialog(els.exerciseDialog, `
    <form method="dialog" class="modal-body" id="exerciseForm">
      <div class="modal-head">
        <h3>${item ? 'トレーニング記録編集' : 'トレーニング記録追加'}</h3>
        <button type="button" class="icon-btn" id="closeExerciseDialog">✕</button>
      </div>
      <div class="form-grid">
        <div class="form-inline">
          <div class="form-row">
            <label>日付</label>
            <input name="date" type="date" value="${item?.date ?? todayKey()}" />
          </div>
          <div class="form-row">
            <label>部位</label>
            <select name="part">${BODY_PARTS.map(part => `<option value="${part}" ${item?.part === part ? 'selected' : ''}>${part}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <label>種目名</label>
          <input name="name" required value="${item?.name ?? ''}" placeholder="例: スクワット" />
        </div>
        <div class="form-inline three">
          <div class="form-row"><label>回数</label><input name="reps" type="number" min="1" value="${item?.reps ?? 10}" /></div>
          <div class="form-row"><label>セット</label><input name="sets" type="number" min="1" value="${item?.sets ?? 3}" /></div>
          <div class="form-row"><label>重量(kg)</label><input name="weight" type="number" min="0" step="0.5" value="${item?.weight ?? 0}" /></div>
        </div>
        <div class="form-row">
          <label>休憩秒数</label>
          <input name="restSec" type="number" min="10" step="5" value="${item?.restSec ?? 60}" />
        </div>
        <div class="form-row">
          <label>メモ</label>
          <textarea name="note">${item?.note ?? ''}</textarea>
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="ghost-btn" id="cancelExerciseBtn">キャンセル</button>
        <button type="submit" class="primary-btn">保存</button>
      </div>
    </form>
  `);

  document.getElementById('closeExerciseDialog').onclick =
  document.getElementById('cancelExerciseBtn').onclick = () => closeDialog(els.exerciseDialog);

  document.getElementById('exerciseForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      id: item?.id ?? uid(),
      date: fd.get('date'),
      part: fd.get('part'),
      name: fd.get('name').trim(),
      reps: Number(fd.get('reps')),
      sets: Number(fd.get('sets')),
      weight: Number(fd.get('weight')),
      restSec: Number(fd.get('restSec')),
      note: fd.get('note').trim(),
      completedAt: item?.completedAt ?? Date.now()
    };
    if (item) {
      const idx = state.workoutLogs.findIndex(x => x.id === item.id);
      state.workoutLogs[idx] = payload;
    } else {
      state.workoutLogs.unshift(payload);
    }
    persist();
    closeDialog(els.exerciseDialog);
    render();
    showToast(item ? 'トレーニング記録を更新しました' : 'トレーニング記録を追加しました');
    if (!item || payload.date === todayKey()) {
      if (state.settings.autoStartRestTimer) startRest(payload.restSec);
    }
  });
}

function openWeightDialog(editId = null) {
  const item = editId ? state.weightLogs.find(x => x.id === editId) : state.weightLogs.find(x => x.date === todayKey());
  openDialog(els.weightDialog, `
    <form method="dialog" class="modal-body" id="weightForm">
      <div class="modal-head">
        <h3>${editId || item ? '体重記録編集' : '体重記録追加'}</h3>
        <button type="button" class="icon-btn" id="closeWeightDialog">✕</button>
      </div>
      <div class="form-grid">
        <div class="form-inline">
          <div class="form-row">
            <label>日付</label>
            <input name="date" type="date" value="${item?.date ?? todayKey()}" />
          </div>
          <div class="form-row">
            <label>体重(kg)</label>
            <input name="weight" type="number" step="0.1" min="0" value="${item?.weight ?? 68.0}" />
          </div>
        </div>
        <div class="form-row">
          <label>メモ</label>
          <textarea name="note">${item?.note ?? ''}</textarea>
        </div>
      </div>
      <div class="modal-foot">
        ${item ? `<button type="button" class="danger-btn" id="deleteWeightBtn">削除</button>` : ''}
        <button type="button" class="ghost-btn" id="cancelWeightBtn">キャンセル</button>
        <button type="submit" class="primary-btn">保存</button>
      </div>
    </form>
  `);

  document.getElementById('closeWeightDialog').onclick =
  document.getElementById('cancelWeightBtn').onclick = () => closeDialog(els.weightDialog);

  document.getElementById('deleteWeightBtn')?.addEventListener('click', () => {
    state.weightLogs = state.weightLogs.filter(x => x.id !== item.id);
    persist();
    closeDialog(els.weightDialog);
    render();
    showToast('体重記録を削除しました');
  });

  document.getElementById('weightForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      id: item?.id ?? uid(),
      date: fd.get('date'),
      weight: Number(fd.get('weight')),
      note: fd.get('note').trim()
    };
    const existingIdx = state.weightLogs.findIndex(x => x.id === payload.id || x.date === payload.date);
    if (existingIdx >= 0) state.weightLogs[existingIdx] = payload;
    else state.weightLogs.unshift(payload);
    persist();
    closeDialog(els.weightDialog);
    render();
    showToast('体重記録を保存しました');
  });
}

function openGoalsDialog() {
  openDialog(els.goalsDialog, `
    <form method="dialog" class="modal-body" id="goalsForm">
      <div class="modal-head">
        <h3>目標設定</h3>
        <button type="button" class="icon-btn" id="closeGoalsDialog">✕</button>
      </div>
      <div class="form-grid">
        <div class="form-row"><label>週間トレーニング回数</label><input name="weeklyWorkouts" type="number" min="1" value="${state.goals.weeklyWorkouts}" /></div>
        <div class="form-row"><label>週間体重記録回数</label><input name="weeklyWeightEntries" type="number" min="1" value="${state.goals.weeklyWeightEntries}" /></div>
        <div class="form-row"><label>目標体重(kg)</label><input name="targetBodyWeight" type="number" step="0.1" min="0" value="${state.goals.targetBodyWeight}" /></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="ghost-btn" id="cancelGoalsBtn">キャンセル</button>
        <button type="submit" class="primary-btn">保存</button>
      </div>
    </form>
  `);

  document.getElementById('closeGoalsDialog').onclick =
  document.getElementById('cancelGoalsBtn').onclick = () => closeDialog(els.goalsDialog);

  document.getElementById('goalsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.goals = {
      weeklyWorkouts: Number(fd.get('weeklyWorkouts')),
      weeklyWeightEntries: Number(fd.get('weeklyWeightEntries')),
      targetBodyWeight: Number(fd.get('targetBodyWeight'))
    };
    persist();
    closeDialog(els.goalsDialog);
    render();
    showToast('目標を保存しました');
  });
}

function startRest(seconds) {
  startRestTimer(seconds, (remain) => {
    restTick = remain;
    showToast(remain > 0 ? `休憩タイマー: ${remain}秒` : '休憩終了');
  }, () => {
    restTick = 0;
    showToast('休憩終了です');
  });
}

function applyReminder() {
  scheduleDailyReminder(state.settings);
}

function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  persist();
  setTheme();
  render();
}

function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fitflow-backup-${todayKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importData(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      Object.assign(state, parsed);
      persist();
      applyState();
      showToast('データをインポートしました');
    } catch {
      showToast('JSONの読み込みに失敗しました');
    }
  };
  reader.readAsText(file);
}

function applyState() {
  setTheme();
  applyReminder();
  render();
}

function render() {
  renderHome();
  renderRecord();
  renderCalendar();
  renderStats();
  renderSettings();
}

function bindGlobalEvents() {
  els.navBtns.forEach((btn) => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  els.themeToggle.addEventListener('click', toggleTheme);

  window.addEventListener('resize', () => {
    if (document.getElementById('statsChart')) drawChartsSoon();
  });

  document.body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-edit-weight]');
    if (btn) openWeightDialog(btn.dataset.editWeight);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') applyReminder();
  });
}

async function init() {
  await registerServiceWorker();
  state.settings.notificationsGranted = ('Notification' in window) && Notification.permission === 'granted';
  bindGlobalEvents();
  applyState();
  switchView('homeView');
}

init();
