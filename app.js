// app.js — Soft Matcha & Warm Minimal UI for Gym Coach (Workout + Diet + Coach PIN/Demo Mode)
import {
  ensureSignedIn,
  db,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
  getDocs,
  serverTimestamp
} from './firebase.js';
import {
  COACH_UIDS,
  getTodayKey,
  formatDateLabel,
  computeStreak,
  computeWorkoutStatus,
  DEFAULT_SETTINGS
} from './data.js';

const root = document.getElementById('app');

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const WEEKDAY_NAMES = {
  sun: 'Sunday',
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday'
};

// Default 7-day repeating weekly diet template (Mon–Sun)
const DEFAULT_DIET_TEMPLATES = {
  fri: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 Office lunch + 1 cucumber, 1 carrot, 1 orange, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 30 g roasted chana' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🧀 100 g paneer + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🍗 150 g chicken' },
      { id: 'd2', text: '🥣 200 g curd' }
    ],
    bulkGrocery: []
  },
  sat: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 PG food + 1 cucumber, 1 orange, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 30 g roasted chana' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🍗 150 g chicken + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🧀 100 g paneer' },
      { id: 'd2', text: '🥣 200 g curd' }
    ],
    bulkGrocery: []
  },
  sun: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '💧 Rest day: water' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 PG food + 1 cucumber, 1 orange, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🌰 8 almonds' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🧀 100 g paneer + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🍗 150 g chicken' },
      { id: 'd2', text: '🥣 200 g curd' }
    ],
    bulkGrocery: [
      { id: 'b1', text: '🥚 18 eggs' },
      { id: 'b2', text: '🍌 3 bananas' },
      { id: 'b3', text: '🍐 3 guavas' },
      { id: 'b4', text: '🥒 3 cucumbers' },
      { id: 'b5', text: '🥕 3 carrots' },
      { id: 'b6', text: '🍅 3 tomatoes' },
      { id: 'b7', text: '🧅 2 onions' },
      { id: 'b8', text: '🍋 2 lemons' }
    ]
  },
  mon: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 Office lunch + 1 cucumber, 1 carrot, 1 guava, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 30 g roasted chana' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🍗 150 g chicken + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🥣 200 g curd' }
    ],
    bulkGrocery: []
  },
  tue: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 Office lunch + 1 cucumber, 1 carrot, 1 guava, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 25 g peanuts, 5 almonds' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🍳 2 boiled eggs + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🍗 150 g chicken' },
      { id: 'd2', text: '🥣 200 g curd' }
    ],
    bulkGrocery: []
  },
  wed: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 Office lunch + 1 cucumber, 1 carrot, 1 guava, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 30 g roasted chana' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🍗 150 g chicken + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🥣 200 g curd' }
    ],
    bulkGrocery: [
      { id: 'b1', text: '🍌 3 bananas' },
      { id: 'b2', text: '🍊 4 oranges' },
      { id: 'b3', text: '🥒 4 cucumbers' },
      { id: 'b4', text: '🥕 2 carrots' },
      { id: 'b5', text: '🍅 3 tomatoes' },
      { id: 'b6', text: '🧅 2 onions' },
      { id: 'b7', text: '🍋 2 lemons' }
    ]
  },
  thu: {
    meals: [
      { id: 'm1', label: '5:45 AM · Pre-workout', item: '🍌 1 banana' },
      { id: 'm2', label: '9:00 AM · Post-workout breakfast', item: '🍳 2 boiled eggs + PG food' },
      { id: 'm3', label: '2:00 PM · Lunch', item: '🥗 Office lunch + 1 cucumber, 1 carrot, 1 orange, 1 tbsp seed mix' },
      { id: 'm4', label: '5:00 PM · Snack', item: '🥜 25 g peanuts, 5 almonds' },
      { id: 'm5', label: '9:00 PM · Dinner', item: '🍳 2 eggs + 200 g curd + PG food' },
      { id: 'm6', label: 'Before bed', item: '💧 1 tsp isabgol + water' }
    ],
    dailyGrocery: [
      { id: 'd1', text: '🧀 100 g paneer' }
    ],
    bulkGrocery: []
  }
};

// App State
const state = {
  uid: null,
  isCoachDevice: false,
  view: 'trainee', // 'trainee' | 'coach'
  traineeTab: 'workout', // 'workout' | 'diet'
  coachUnlocked: false,
  coachTab: 'plan', // 'plan' | 'diet' | 'history' | 'settings'
  dietEditScope: 'global', // 'global' (weekly template) | 'local' (this date only)
  selectedDate: getTodayKey(),
  settings: { ...DEFAULT_SETTINGS },
  plan: null,
  log: null,
  allLogs: {},
  // Diet state
  dietTemplates: {}, // { mon: {...}, ... } from Firestore
  dietOverrides: {}, // { 'YYYY-MM-DD': {...} } from Firestore
  dietLogs: {},      // { 'YYYY-MM-DD': { mealsDone: {}, dailyDone: {}, bulkDone: {} } }
  // Focus mode & timers
  focusIndex: null,
  restTimer: null,
  restLeft: 0,
  exTimer: null,
  exTimerLeft: 0,
  exTimerStatus: 'idle',
  // Coach workout form state
  editingExIndex: null,
  formExType: 'reps',
  showPinModal: false,
  toastTimer: null
};

// Helper: get weekday key ('sun'..'sat') for YYYY-MM-DD
function getWeekdayKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return WEEKDAYS[dt.getDay()];
}

// Helper: deep clone object
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Get effective diet data for a given date (override > Firestore template > default template)
function getEffectiveDiet(dateKey, forceTemplateOnly = false) {
  const wk = getWeekdayKey(dateKey);
  const base = state.dietTemplates[wk] || DEFAULT_DIET_TEMPLATES[wk] || { meals: [], dailyGrocery: [], bulkGrocery: [] };
  if (!forceTemplateOnly && state.dietOverrides[dateKey]) {
    return {
      source: 'local',
      weekday: wk,
      data: clone(state.dietOverrides[dateKey])
    };
  }
  return {
    source: 'global',
    weekday: wk,
    data: clone(base)
  };
}

// Get diet check-off log for a date
function getDietLog(dateKey) {
  const l = state.dietLogs[dateKey] || {};
  return {
    mealsDone: l.mealsDone || {},
    dailyDone: l.dailyDone || {},
    bulkDone: l.bulkDone || {}
  };
}

// Toggle a meal or grocery checkbox in Firestore
async function toggleDietCheck(section, itemId) {
  const current = getDietLog(state.selectedDate);
  const nextMap = { ...(current[section] || {}) };
  nextMap[itemId] = !nextMap[itemId];
  const payload = {
    dateKey: state.selectedDate,
    mealsDone: section === 'mealsDone' ? nextMap : current.mealsDone,
    dailyDone: section === 'dailyDone' ? nextMap : current.dailyDone,
    bulkDone: section === 'bulkDone' ? nextMap : current.bulkDone,
    updatedAt: serverTimestamp()
  };
  await setDoc(doc(db, 'dietLogs', state.selectedDate), payload, { merge: true });
}

// Save diet template (global) or override (local) from Coach panel
async function saveDietData(dietObj) {
  const wk = getWeekdayKey(state.selectedDate);
  const payload = {
    meals: dietObj.meals || [],
    dailyGrocery: dietObj.dailyGrocery || [],
    bulkGrocery: dietObj.bulkGrocery || [],
    updatedAt: serverTimestamp()
  };
  if (state.dietEditScope === 'local') {
    await setDoc(doc(db, 'dietOverrides', state.selectedDate), payload);
  } else {
    await setDoc(doc(db, 'dietTemplates', wk), payload);
  }
}

// Detect YouTube / YouTube Shorts URLs
function parseYouTubeInfo(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed) return null;
  const shortsMatch = trimmed.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i);
  if (shortsMatch) return { id: shortsMatch[1], isShort: true };
  const shortHostMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (shortHostMatch) return { id: shortHostMatch[1], isShort: false };
  const watchMatch = trimmed.match(/youtube\.com\/(?:watch\?.*v=|embed\/)([a-zA-Z0-9_-]{11})/i);
  if (watchMatch) return { id: watchMatch[1], isShort: false };
  return null;
}

// Shift a YYYY-MM-DD date string by delta days
function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function changeSelectedDate(newDateKey) {
  if (!newDateKey) return;
  state.selectedDate = newDateKey;
  state.editingExIndex = null;
  state.formExType = 'reps';
  state.focusIndex = null;
  stopRestTimer();
  stopExTimer();
  subscribeSelectedDate();
}

function getRelativeDateTag(dateKey) {
  if (dateKey === getTodayKey(0)) return 'Today';
  if (dateKey === getTodayKey(1)) return 'Tomorrow';
  if (dateKey === getTodayKey(-1)) return 'Yesterday';
  return '';
}

function showToast(msg) {
  let el = document.getElementById('toast-el');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast-el';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { el.style.display = 'none'; }, 3500);
}

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Duration helpers for time-based exercises
function getExDurationSeconds(ex) {
  if (!ex) return 60;
  if (ex.durationSeconds) return Math.max(1, Number(ex.durationSeconds));
  const val = Number(ex.durationValue) || 1;
  return ex.durationUnit === 'sec' ? Math.max(1, val) : Math.max(1, Math.round(val * 60));
}

function formatDurationBadge(ex) {
  const sec = getExDurationSeconds(ex);
  if (sec >= 60 && sec % 60 === 0) return `${sec / 60} min`;
  if (sec >= 60) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${sec} sec`;
}

function getExTargetMeta(ex) {
  const sets = ex.sets || 1;
  const setLabel = Number(sets) === 1 ? 'set' : 'sets';
  if (ex.type === 'time') {
    return `${sets} ${setLabel} × ${formatDurationBadge(ex)}${ex.weight ? ' · ' + esc(ex.weight) : ''}`;
  }
  return `${sets} ${setLabel} × ${esc(ex.reps || '10')}${ex.weight ? ' · ' + esc(ex.weight) : ''}`;
}

function getMergedExercises() {
  const planned = state.plan?.exercises || [];
  const loggedMap = {};
  (state.log?.exercises || []).forEach((item) => { loggedMap[item.id] = item; });

  let list = planned.map((p) => {
    const l = loggedMap[p.id];
    const targetSets = Number(p.sets) || (p.type === 'time' ? 1 : 3);
    const defaultTarget = p.type === 'time' ? formatDurationBadge(p) : (p.reps || '');
    const defaultSets = Array.from({ length: targetSets }, () => ({
      weight: p.weight || '',
      reps: defaultTarget,
      done: false
    }));
    return {
      ...p,
      status: l?.status || 'pending',
      effort: l?.effort || '',
      setsData: l?.setsData?.length ? l.setsData : defaultSets,
      order: typeof l?.order === 'number' ? l.order : 999
    };
  });

  list.sort((a, b) => a.order - b.order);
  return list;
}

async function saveLog(updates = {}) {
  const exercises = updates.exercises || getMergedExercises();
  const isRestDay = !!state.plan?.isRestDay;
  const cleanExercises = exercises.map((ex, idx) => ({
    id: ex.id,
    name: ex.name,
    status: ex.status || 'pending',
    effort: ex.effort || '',
    setsData: ex.setsData || [],
    order: idx
  }));
  const status = updates.status || computeWorkoutStatus(cleanExercises, isRestDay);
  await setDoc(
    doc(db, 'logs', state.selectedDate),
    {
      dateKey: state.selectedDate,
      title: state.plan?.title || (isRestDay ? 'Rest Day' : 'Workout'),
      status,
      isRestDay,
      exercises: cleanExercises,
      comment: updates.comment !== undefined ? updates.comment : (state.log?.comment || ''),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

async function savePlan(planObj) {
  await setDoc(doc(db, 'plans', state.selectedDate), { ...planObj, updatedAt: serverTimestamp() }, { merge: true });
}

// Rest timer controls
function startRestTimer(seconds) {
  stopRestTimer();
  state.restLeft = Number(seconds) || Number(state.settings.restTimerSeconds) || 60;
  render();
  state.restTimer = setInterval(() => {
    state.restLeft -= 1;
    if (state.restLeft <= 0) {
      stopRestTimer();
      render();
      showToast('⏱️ Rest complete — ready for next set');
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } else {
      const el = document.getElementById('timer-val');
      if (el) el.textContent = formatTimer(state.restLeft);
    }
  }, 1000);
}

function stopRestTimer() {
  if (state.restTimer) {
    clearInterval(state.restTimer);
    state.restTimer = null;
  }
  state.restLeft = 0;
}

// Exercise duration timer controls
function startExTimer(totalSeconds) {
  if (state.exTimer) {
    clearInterval(state.exTimer);
    state.exTimer = null;
  }
  if (state.exTimerStatus === 'idle' || state.exTimerLeft <= 0) {
    state.exTimerLeft = Math.max(1, Number(totalSeconds) || 60);
  }
  state.exTimerStatus = 'running';
  render();

  state.exTimer = setInterval(() => {
    state.exTimerLeft -= 1;
    if (state.exTimerLeft <= 0) {
      stopExTimer();
      render();
      showToast('✅ Time complete — great job!');
      if (navigator.vibrate) navigator.vibrate([250, 100, 250, 100, 250]);
    } else {
      const el = document.getElementById('ex-timer-val');
      if (el) el.textContent = formatTimer(state.exTimerLeft);
    }
  }, 1000);
}

function pauseExTimer() {
  if (state.exTimer) {
    clearInterval(state.exTimer);
    state.exTimer = null;
  }
  if (state.exTimerStatus === 'running') {
    state.exTimerStatus = 'paused';
    render();
  }
}

function stopExTimer() {
  if (state.exTimer) {
    clearInterval(state.exTimer);
    state.exTimer = null;
  }
  state.exTimerLeft = 0;
  state.exTimerStatus = 'idle';
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function renderCoachNoteBox(note, extraMargin = '6px 0 0') {
  if (!note || !note.trim()) return '';
  return `<div style="margin:${extraMargin}; padding:8px 12px; border-radius:10px; background:var(--surface-elevated); border-left:3px solid var(--accent-tulip); font-size:var(--text-xs); color:var(--text-main); line-height:1.45; white-space:pre-wrap;">💡 ${esc(note.trim())}</div>`;
}

let unsubPlan = null;
let unsubLog = null;

function subscribeSelectedDate() {
  if (unsubPlan) unsubPlan();
  if (unsubLog) unsubLog();

  unsubPlan = onSnapshot(doc(db, 'plans', state.selectedDate), (snap) => {
    state.plan = snap.exists() ? snap.data() : { title: '', isRestDay: false, exercises: [] };
    render();
  });

  unsubLog = onSnapshot(doc(db, 'logs', state.selectedDate), (snap) => {
    state.log = snap.exists() ? snap.data() : null;
    render();
  });
}

// Render Trainee Diet View (separate checklists for Meals, Daily/Tomorrow Evening Grocery, Bulk Buy)
function renderDietBody() {
  const { source, weekday, data } = getEffectiveDiet(state.selectedDate);
  const log = getDietLog(state.selectedDate);
  const meals = data.meals || [];
  const dailyGrocery = data.dailyGrocery || [];
  const bulkGrocery = data.bulkGrocery || [];

  const mealsDoneCount = meals.filter((m) => log.mealsDone[m.id]).length;
  const totalGrocery = dailyGrocery.length + bulkGrocery.length;
  const groceryDoneCount =
    dailyGrocery.filter((g) => log.dailyDone[g.id]).length +
    bulkGrocery.filter((g) => log.bulkDone[g.id]).length;

  const summaryCard = `
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div>
          <h2 class="card-title">🥗 ${WEEKDAY_NAMES[weekday]} Diet</h2>
          <p class="card-sub">${mealsDoneCount}/${meals.length} meals · ${groceryDoneCount}/${totalGrocery} groceries</p>
        </div>
        <span class="badge ${source === 'local' ? 'amber' : 'olive'}">${source === 'local' ? '✏️ One-time edit' : '🌿 Weekly plan'}</span>
      </div>
    </div>
  `;

  const mealsHtml = meals.length
    ? meals
        .map((m) => {
          const done = !!log.mealsDone[m.id];
          return `
            <div class="diet-row ${done ? 'is-done' : ''}" data-toggle-diet="mealsDone" data-item-id="${esc(m.id)}">
              <button class="check-btn ${done ? 'done' : ''}" type="button">${done ? '✓' : '○'}</button>
              <div class="diet-row-text">
                <div class="diet-meal-label">${esc(m.label)}</div>
                <div class="diet-meal-item">${esc(m.item)}</div>
              </div>
            </div>`;
        })
        .join('')
    : `<div class="card"><p class="card-sub">No meals scheduled for ${WEEKDAY_NAMES[weekday]}.</p></div>`;

  const dailyHtml = dailyGrocery.length
    ? `
      <div class="card grocery-card">
        <div class="grocery-head">
          <span class="grocery-title">🛒 Tomorrow Evening / Buy Today</span>
          <span class="badge tulip">${dailyGrocery.filter((g) => log.dailyDone[g.id]).length}/${dailyGrocery.length}</span>
        </div>
        ${dailyGrocery
          .map((g) => {
            const done = !!log.dailyDone[g.id];
            return `
              <div class="grocery-item ${done ? 'is-done' : ''}" data-toggle-diet="dailyDone" data-item-id="${esc(g.id)}">
                <button class="check-btn ${done ? 'done' : ''}" type="button">${done ? '✓' : '○'}</button>
                <span>${esc(g.text)}</span>
              </div>`;
          })
          .join('')}
      </div>`
    : '';

  const bulkHtml = bulkGrocery.length
    ? `
      <div class="card grocery-card bulk-card">
        <div class="grocery-head">
          <span class="grocery-title bulk-title">📦 Bulk Buy (Stock Up)</span>
          <span class="badge olive">${bulkGrocery.filter((g) => log.bulkDone[g.id]).length}/${bulkGrocery.length}</span>
        </div>
        ${bulkGrocery
          .map((g) => {
            const done = !!log.bulkDone[g.id];
            return `
              <div class="grocery-item ${done ? 'is-done' : ''}" data-toggle-diet="bulkDone" data-item-id="${esc(g.id)}">
                <button class="check-btn ${done ? 'done' : ''}" type="button">${done ? '✓' : '○'}</button>
                <span>${esc(g.text)}</span>
              </div>`;
          })
          .join('')}
      </div>`
    : '';

  return `${summaryCard}${mealsHtml}${dailyHtml}${bulkHtml}`;
}

// Render Trainee View
function renderTrainee() {
  const streak = computeStreak(state.allLogs);
  const isRest = !!state.plan?.isRestDay;
  const exercises = getMergedExercises();
  const workoutStatus = computeWorkoutStatus(exercises, isRest);
  const doneCount = exercises.filter((e) => e.status === 'done').length;
  const relTag = getRelativeDateTag(state.selectedDate);

  let bodyHtml = '';

  if (state.traineeTab === 'diet') {
    bodyHtml = renderDietBody();
  } else if (isRest) {
    bodyHtml = `
      <div class="card" style="text-align:center; padding: 36px 18px;">
        <div style="font-size:2.2rem; margin-bottom:8px;">🧘</div>
        <div class="badge olive" style="margin-bottom:10px;">Rest Day</div>
        <h2 class="card-title">Recovery day</h2>
        <p class="card-sub">Your streak stays safe. Stretch, hydrate, and recharge.</p>
      </div>
    `;
  } else if (!exercises.length) {
    bodyHtml = `
      <div class="card" style="text-align:center; padding: 36px 18px;">
        <div style="font-size:2rem; margin-bottom:8px;">🌿</div>
        <h2 class="card-title">No workout planned yet</h2>
        <p class="card-sub">Once a plan is added for ${esc(formatDateLabel(state.selectedDate))}, it will appear here automatically.</p>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <h2 class="card-title">🏋️ ${esc(state.plan?.title || 'Workout')}</h2>
            <p class="card-sub">${doneCount} of ${exercises.length} completed</p>
          </div>
          <span class="badge ${workoutStatus === 'done' ? 'olive' : workoutStatus === 'partial' ? 'amber' : ''}">
            ${workoutStatus === 'done' ? '✅ Done' : workoutStatus === 'partial' ? '⏳ In progress' : workoutStatus === 'skipped' ? '⏭️ Skipped' : 'Ready'}
          </span>
        </div>
      </div>

      ${exercises
        .map(
          (ex, idx) => `
          <div class="ex-card" data-open-ex="${idx}">
            <div class="ex-left" style="flex:1;">
              <span class="status-dot status-${esc(ex.status)}"></span>
              <div style="min-width:0; flex:1;">
                <div class="ex-name">${esc(ex.name)}</div>
                <div class="ex-meta">${ex.type === 'time' ? '⏱️ ' : '💪 '}${getExTargetMeta(ex)}</div>
              </div>
            </div>
            <span class="badge ${ex.status === 'done' ? 'olive' : ex.status === 'partial' ? 'amber' : ex.status === 'skipped' ? 'danger' : ''}" style="flex-shrink:0;">
              ${ex.status === 'done' ? '✓ Done' : ex.status === 'partial' ? 'Partial' : ex.status === 'skipped' ? 'Skipped' : 'Start →'}
            </span>
          </div>`
        )
        .join('')}

      <div class="card" style="margin-top: var(--space-md);">
        <div class="field" style="margin-bottom:8px;">
          <label for="post-comment">📝 Post-workout note (optional)</label>
          <textarea id="post-comment" class="textarea" placeholder="How did this session feel?">${esc(state.log?.comment || '')}</textarea>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="save-comment-btn">Save Note</button>
          <button class="btn btn-secondary" id="skip-day-btn">Skip Day</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="app-wrap has-bottom-nav">
      <header class="topbar">
        <div class="brand-group">
          <h1>🌿 Gym Coach</h1>
          <div class="subdate">${esc(formatDateLabel(state.selectedDate))}${relTag ? ' · ' + relTag : ''}</div>
        </div>
        <div class="topbar-right">
          <div class="streak-pill">🌿 ${streak} day</div>
          <button class="icon-btn" id="open-coach-btn">Coach</button>
        </div>
      </header>

      <div class="card date-nav-card">
        <button class="icon-btn" id="prev-day-btn" aria-label="Previous day">←</button>
        <div style="text-align:center;">
          <div style="font-size:var(--text-sm); font-weight:700;">${esc(formatDateLabel(state.selectedDate))}</div>
          ${relTag !== 'Today' ? `<button id="jump-today-btn" style="background:none; border:none; color:var(--accent-olive); font-size:var(--text-xs); font-weight:700; cursor:pointer; padding:2px 0;">Back to Today</button>` : `<div style="font-size:var(--text-xs); color:var(--text-muted); font-weight:500;">Today</div>`}
        </div>
        <button class="icon-btn" id="next-day-btn" aria-label="Next day">→</button>
      </div>

      ${bodyHtml}
    </div>

    <nav class="bottom-nav">
      <button class="bottom-nav-btn ${state.traineeTab === 'workout' ? 'active' : ''}" data-trainee-tab="workout">🏋️ Workout</button>
      <button class="bottom-nav-btn ${state.traineeTab === 'diet' ? 'active' : ''}" data-trainee-tab="diet">🥗 Diet</button>
    </nav>
  `;
}

// Render Focus Mode Overlay
function renderFocusMode() {
  const exercises = getMergedExercises();
  const idx = state.focusIndex;
  const ex = exercises[idx];
  if (!ex) return '';

  const isTimeBased = ex.type === 'time';
  const durationSec = isTimeBased ? getExDurationSeconds(ex) : 0;

  const setsHtml = ex.setsData
    .map(
      (s, sIdx) => `
      <div class="set-row">
        <span class="set-label">Set ${sIdx + 1}</span>
        <input class="set-input" type="text" inputmode="decimal" placeholder="kg/spd" value="${esc(s.weight)}" data-set-field="weight" data-set-idx="${sIdx}">
        <input class="set-input" type="text" inputmode="${isTimeBased ? 'text' : 'numeric'}" placeholder="${isTimeBased ? 'time' : 'reps'}" value="${esc(s.reps)}" data-set-field="reps" data-set-idx="${sIdx}">
        <button class="check-btn ${s.done ? 'done' : ''}" data-toggle-set="${sIdx}">${s.done ? '✓' : '○'}</button>
      </div>`
    )
    .join('');

  let videoHtml = '';
  if (ex.videoUrl) {
    const yt = parseYouTubeInfo(ex.videoUrl);
    if (yt) {
      videoHtml = `
        <div class="video-wrap yt-wrap ${yt.isShort ? 'yt-short' : 'yt-landscape'}">
          <iframe
            src="https://www.youtube.com/embed/${esc(yt.id)}?rel=0&modestbranding=1&playsinline=1"
            title="${esc(ex.name)}"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>`;
    } else {
      videoHtml = `<div class="video-wrap"><video src="${esc(ex.videoUrl)}" autoplay loop muted playsinline controls></video></div>`;
    }
  }

  let exTimerHtml = '';
  if (isTimeBased) {
    const displayLeft = state.exTimerStatus === 'idle' ? durationSec : state.exTimerLeft;
    const statusLabel = state.exTimerStatus === 'running' ? 'Running' : state.exTimerStatus === 'paused' ? 'Paused' : 'Ready';
    exTimerHtml = `
      <div class="card" style="border-color:var(--accent-olive); text-align:center; padding:16px; margin-bottom:12px;">
        <div class="card-sub" style="margin-bottom:4px;">⏱️ Exercise Timer · ${statusLabel}</div>
        <div id="ex-timer-val" style="font-size:2.2rem; font-weight:800; color:var(--accent-olive); font-variant-numeric:tabular-nums; margin-bottom:12px;">
          ${formatTimer(displayLeft)}
        </div>
        <div class="btn-row" style="margin-top:0;">
          ${
            state.exTimerStatus === 'running'
              ? `<button class="btn btn-secondary" id="pause-ex-timer-btn">Pause</button>`
              : `<button class="btn btn-primary" id="start-ex-timer-btn">${state.exTimerStatus === 'paused' ? 'Resume' : 'Start'}</button>`
          }
          <button class="btn btn-danger" id="stop-ex-timer-btn" ${state.exTimerStatus === 'idle' ? 'disabled style="opacity:0.45;"' : ''}>Stop</button>
        </div>
      </div>`;
  }

  const timerHtml =
    state.restLeft > 0
      ? `<div class="timer-bar">
           <span class="card-sub" style="color:var(--text-main);">⏱️ Rest timer</span>
           <span class="timer-val" id="timer-val">${formatTimer(state.restLeft)}</span>
           <button class="btn btn-secondary btn-sm" id="stop-timer-btn">Stop</button>
         </div>`
      : `<button class="btn btn-secondary" id="start-timer-btn" style="margin-top:8px;">⏱️ Start ${state.settings.restTimerSeconds || 60}s Rest Timer</button>`;

  return `
    <div class="focus-overlay">
      <div class="focus-inner">
        <div class="focus-head">
          <button class="icon-btn" id="close-focus-btn">← Back</button>
          <span class="badge tulip">🎯 Focus Mode</span>
        </div>

        <h2 class="focus-title">${esc(ex.name)}</h2>
        ${renderCoachNoteBox(ex.note, '4px 0 8px')}
        <p class="card-sub" style="margin-bottom:8px;">Target: ${getExTargetMeta(ex)}</p>

        ${videoHtml}
        ${exTimerHtml}
        <div style="margin-bottom:8px;">${setsHtml}</div>
        ${timerHtml}

        <div style="margin-top: var(--space-md);">
          <div class="card-sub" style="margin-bottom:4px;">How did this feel?</div>
          <div class="effort-row">
            ${['Easy', 'Just Right', 'Tough']
              .map((label) => `<button class="effort-chip ${ex.effort === label ? 'active' : ''}" data-effort="${label}">${label}</button>`)
              .join('')}
          </div>
        </div>

        <div class="btn-row" style="margin-top:auto; padding-top: var(--space-md);">
          <button class="btn btn-primary" id="mark-done-btn">✓ Done</button>
          <button class="btn btn-secondary" id="do-later-btn">Do Later</button>
          <button class="btn btn-danger" id="skip-ex-btn" style="width:auto;">Skip</button>
        </div>
      </div>
    </div>
  `;
}

// Render Coach → Diet Editor Tab
function renderCoachDiet() {
  const wk = getWeekdayKey(state.selectedDate);
  const relTag = getRelativeDateTag(state.selectedDate);
  const hasOverride = !!state.dietOverrides[state.selectedDate];
  const { data } = getEffectiveDiet(state.selectedDate, state.dietEditScope === 'global');

  const meals = data.meals || [];
  const dailyGrocery = data.dailyGrocery || [];
  const bulkGrocery = data.bulkGrocery || [];

  const scopeNotice =
    state.dietEditScope === 'global'
      ? `Editing the repeating template for <strong>every ${WEEKDAY_NAMES[wk]}</strong>.`
      : `Editing <strong>${esc(formatDateLabel(state.selectedDate))} only</strong> — next ${WEEKDAY_NAMES[wk]} stays unchanged.`;

  return `
    <div class="card">
      <div class="field">
        <label for="coach-date">📅 Select Date ${relTag ? `(${relTag})` : ''}</label>
        <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
          <button class="icon-btn" id="coach-prev-day-btn">← Prev</button>
          <button class="icon-btn" id="coach-today-btn" style="flex:1;">Today</button>
          <button class="icon-btn" id="coach-next-day-btn">Next →</button>
        </div>
        <input id="coach-date" class="input" type="date" value="${esc(state.selectedDate)}">
      </div>

      <div class="field" style="margin-bottom:6px;">
        <label>Edit Mode</label>
        <div class="tabs" style="margin-bottom:6px;">
          <button class="tab ${state.dietEditScope === 'global' ? 'active' : ''}" data-diet-scope="global">Every ${WEEKDAY_NAMES[wk]}</button>
          <button class="tab ${state.dietEditScope === 'local' ? 'active' : ''}" data-diet-scope="local">This Date Only</button>
        </div>
        <p class="card-sub">${scopeNotice}</p>
      </div>

      ${
        hasOverride
          ? `<div style="margin-top:10px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
               <span class="badge amber">Custom override active</span>
               <button class="btn btn-secondary btn-sm" id="reset-diet-override-btn">Reset to Weekly Plan</button>
             </div>`
          : ''
      }
    </div>

    <div class="card">
      <h3 class="card-title" style="margin-bottom:10px;">🍽️ Meals (${meals.length})</h3>
      ${meals
        .map(
          (m, idx) => `
          <div style="padding:8px 0; border-bottom:1px solid var(--border); display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; gap:6px; align-items:center;">
              <input class="input" style="min-height:36px; font-size:var(--text-xs);" data-meal-label="${idx}" value="${esc(m.label)}" placeholder="Time & label">
              <button class="icon-btn" style="min-height:36px; color:var(--status-skipped);" data-del-meal="${idx}">✕</button>
            </div>
            <input class="input" style="min-height:38px;" data-meal-item="${idx}" value="${esc(m.item)}" placeholder="Food item">
          </div>`
        )
        .join('')}
      <div class="btn-row">
        <button class="btn btn-secondary btn-sm" id="add-meal-btn">+ Add Meal</button>
        <button class="btn btn-primary btn-sm" id="save-diet-btn">Save Changes</button>
      </div>
    </div>

    <div class="card grocery-card">
      <h3 class="card-title" style="margin-bottom:10px; color:var(--accent-tulip);">🛒 Tomorrow Evening / Buy Today</h3>
      ${dailyGrocery
        .map(
          (g, idx) => `
          <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
            <input class="input" style="min-height:38px;" data-daily-item="${idx}" value="${esc(g.text)}" placeholder="e.g., 150 g chicken">
            <button class="icon-btn" style="min-height:38px; color:var(--status-skipped);" data-del-daily="${idx}">✕</button>
          </div>`
        )
        .join('')}
      <div class="field" style="display:flex; gap:6px; margin-bottom:8px;">
        <input id="new-daily-input" class="input" style="min-height:38px;" placeholder="Add new item (e.g., 1 L milk)">
        <button class="btn btn-secondary btn-sm" id="add-daily-btn">Add</button>
      </div>
    </div>

    <div class="card grocery-card bulk-card">
      <h3 class="card-title" style="margin-bottom:10px; color:var(--accent-olive);">📦 Bulk Buy (Stock Up)</h3>
      ${bulkGrocery
        .map(
          (g, idx) => `
          <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
            <input class="input" style="min-height:38px;" data-bulk-item="${idx}" value="${esc(g.text)}" placeholder="e.g., 18 eggs">
            <button class="icon-btn" style="min-height:38px; color:var(--status-skipped);" data-del-bulk="${idx}">✕</button>
          </div>`
        )
        .join('')}
      <div class="field" style="display:flex; gap:6px; margin-bottom:8px;">
        <input id="new-bulk-input" class="input" style="min-height:38px;" placeholder="Add bulk item (e.g., 1 kg oats)">
        <button class="btn btn-secondary btn-sm" id="add-bulk-btn">Add</button>
      </div>
    </div>

    <button class="btn btn-primary" id="save-diet-bottom-btn">Save Diet & Groceries (${state.dietEditScope === 'local' ? 'This Date Only' : 'Every ' + WEEKDAY_NAMES[wk]})</button>
  `;
}

// Render Coach View
function renderCoach() {
  const streak = computeStreak(state.allLogs);
  const exercises = state.plan?.exercises || [];
  const isRest = !!state.plan?.isRestDay;
  const relTag = getRelativeDateTag(state.selectedDate);

  let tabHtml = '';

  if (state.coachTab === 'plan') {
    const listHtml = exercises.length
      ? exercises
          .map(
            (ex, idx) => `
          <div class="card" style="padding:12px 14px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <div style="flex:1; min-width:0;">
                <div class="ex-name">${esc(ex.name)}</div>
                <div class="ex-meta">${getExTargetMeta(ex)}${ex.type === 'time' ? ' · Timed' : ''}${ex.videoUrl ? (parseYouTubeInfo(ex.videoUrl) ? ' · YouTube' : ' · Video') : ''}</div>
                ${renderCoachNoteBox(ex.note, '6px 0 0')}
              </div>
              <div style="display:flex; gap:6px; flex-shrink:0;">
                <button class="icon-btn" data-edit-ex="${idx}">Edit</button>
                <button class="icon-btn" data-del-ex="${idx}" style="color:var(--status-skipped);">✕</button>
              </div>
            </div>
          </div>`
          )
          .join('')
      : `<div class="card"><p class="card-sub">No exercises planned for ${esc(formatDateLabel(state.selectedDate))} yet.</p></div>`;

    const editing = state.editingExIndex !== null ? exercises[state.editingExIndex] : null;
    const activeType = state.formExType;

    tabHtml = `
      <div class="card">
        <div class="field">
          <label for="coach-date">📅 Workout Date ${relTag ? `(${relTag})` : ''}</label>
          <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
            <button class="icon-btn" id="coach-prev-day-btn">← Prev</button>
            <button class="icon-btn" id="coach-today-btn" style="flex:1;">Today</button>
            <button class="icon-btn" id="coach-next-day-btn">Next →</button>
          </div>
          <input id="coach-date" class="input" type="date" value="${esc(state.selectedDate)}">
        </div>
        <div class="field">
          <label for="plan-title">Day Title</label>
          <input id="plan-title" class="input" type="text" placeholder="e.g., Lower Body & Core" value="${esc(state.plan?.title || '')}">
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="save-title-btn">Save Title</button>
          <button class="btn ${isRest ? 'btn-tulip' : 'btn-secondary'}" id="toggle-rest-btn">${isRest ? '🧘 Rest Day: ON' : 'Mark Rest Day'}</button>
        </div>
      </div>

      ${listHtml}

      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">${editing ? '✏️ Edit Exercise' : '➕ Add Exercise'}</h3>
        <div class="field">
          <label for="ex-name">Exercise Name</label>
          <input id="ex-name" class="input" type="text" placeholder="${activeType === 'time' ? 'e.g., Treadmill Walk' : 'e.g., Goblet Squat'}" value="${esc(editing?.name || '')}">
        </div>
        <div class="field">
          <label for="ex-type">Exercise Type</label>
          <select id="ex-type" class="select">
            <option value="reps" ${activeType === 'reps' ? 'selected' : ''}>Reps-based (Sets × Reps · Weight)</option>
            <option value="time" ${activeType === 'time' ? 'selected' : ''}>Time-based (Sets × Time · Weight)</option>
          </select>
        </div>
        <div class="field">
          <label for="ex-note">Coach Instructions / Note (optional)</label>
          <textarea id="ex-note" class="textarea" style="min-height:60px;" placeholder="e.g., Incline 2, steady brisk walk">${esc(editing?.note || '')}</textarea>
        </div>
        ${
          activeType === 'time'
            ? `<div class="grid-3">
                 <div class="field">
                   <label for="ex-sets">Sets</label>
                   <input id="ex-sets" class="input" type="number" min="1" value="${esc(editing?.sets || 1)}">
                 </div>
                 <div class="field">
                   <label for="ex-dur-val">Duration</label>
                   <input id="ex-dur-val" class="input" type="number" min="1" step="0.5" value="${esc(editing?.durationValue || 10)}">
                 </div>
                 <div class="field">
                   <label for="ex-dur-unit">Unit</label>
                   <select id="ex-dur-unit" class="select">
                     <option value="min" ${(editing?.durationUnit || 'min') === 'min' ? 'selected' : ''}>Min</option>
                     <option value="sec" ${editing?.durationUnit === 'sec' ? 'selected' : ''}>Sec</option>
                   </select>
                 </div>
               </div>
               <div class="field">
                 <label for="ex-weight">Weight / Speed / Incline (optional)</label>
                 <input id="ex-weight" class="input" type="text" placeholder="e.g., 5 km/h or 8 kg" value="${esc(editing?.weight || '')}">
               </div>`
            : `<div class="grid-3">
                 <div class="field">
                   <label for="ex-sets">Sets</label>
                   <input id="ex-sets" class="input" type="number" min="1" value="${esc(editing?.sets || 3)}">
                 </div>
                 <div class="field">
                   <label for="ex-reps">Reps</label>
                   <input id="ex-reps" class="input" type="text" placeholder="10-12" value="${esc(editing?.reps || '10')}">
                 </div>
                 <div class="field">
                   <label for="ex-weight">Weight</label>
                   <input id="ex-weight" class="input" type="text" placeholder="8 kg" value="${esc(editing?.weight || '')}">
                 </div>
               </div>`
        }
        <div class="field">
          <label for="ex-video">Video Link — YouTube, Shorts, or Cloudinary MP4 (optional)</label>
          <input id="ex-video" class="input" type="url" placeholder="https://youtube.com/shorts/... or MP4 URL" value="${esc(editing?.videoUrl || '')}">
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="save-ex-btn">${editing ? 'Update Exercise' : 'Add Exercise'}</button>
          ${editing ? `<button class="btn btn-secondary" id="cancel-edit-btn">Cancel</button>` : ''}
        </div>
      </div>
    `;
  } else if (state.coachTab === 'diet') {
    tabHtml = renderCoachDiet();
  } else if (state.coachTab === 'history') {
    const allDates = Array.from(
      new Set([...Object.keys(state.allLogs), ...Object.keys(state.dietLogs)])
    ).sort().reverse();

    tabHtml = allDates.length
      ? allDates
          .map((k) => {
            const l = state.allLogs[k];
            const dl = state.dietLogs[k];
            const dietData = getEffectiveDiet(k).data;

            const mealsDone = dl ? (dietData.meals || []).filter((m) => dl.mealsDone?.[m.id]).length : 0;
            const dailyDone = dl ? (dietData.dailyGrocery || []).filter((g) => dl.dailyDone?.[g.id]).length : 0;
            const bulkDone = dl ? (dietData.bulkGrocery || []).filter((g) => dl.bulkDone?.[g.id]).length : 0;
            const totalGrocery = (dietData.dailyGrocery || []).length + (dietData.bulkGrocery || []).length;

            const exSummary = l
              ? (l.exercises || []).map((e) => `${esc(e.name)} (${esc(e.status)}${e.effort ? ', ' + esc(e.effort) : ''})`).join(' · ')
              : '';

            return `
              <div class="card">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                  <strong>${esc(formatDateLabel(k))}${l?.title ? ' — ' + esc(l.title) : ''}</strong>
                  ${l ? `<span class="badge ${l.status === 'done' ? 'olive' : l.status === 'partial' ? 'amber' : l.status === 'skipped' ? 'danger' : ''}">${esc(l.status || 'pending')}</span>` : `<span class="badge">No workout log</span>`}
                </div>
                ${exSummary ? `<p class="card-sub" style="margin-top:6px;">${exSummary}</p>` : ''}
                ${l?.comment ? `<p style="margin:6px 0 0; font-size:var(--text-xs); color:var(--accent-tulip);">Workout note: “${esc(l.comment)}”</p>` : ''}
                ${dl ? `<p class="card-sub" style="margin-top:8px; color:var(--accent-olive);">🥗 Diet: ${mealsDone}/${(dietData.meals || []).length} meals · 🛒 Groceries: ${dailyDone + bulkDone}/${totalGrocery} bought</p>` : ''}
              </div>`;
          })
          .join('')
      : `<div class="card"><p class="card-sub">No workout or diet logs recorded yet.</p></div>`;
  } else if (state.coachTab === 'settings') {
    tabHtml = `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">⚙️ Coach Settings</h3>
        <div class="field">
          <label for="set-pin">Coach PIN</label>
          <input id="set-pin" class="input" type="text" inputmode="numeric" value="${esc(state.settings.coachPin || '1234')}">
        </div>
        <div class="field">
          <label for="set-rest">Default Rest Timer (seconds)</label>
          <input id="set-rest" class="input" type="number" min="15" value="${esc(state.settings.restTimerSeconds || 60)}">
        </div>
        <button class="btn btn-primary" id="save-settings-btn">Save Settings</button>
      </div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom:6px;">💾 One-Click Backup</h3>
        <p class="card-sub" style="margin-bottom:12px;">Download all plans, logs, diet templates, and settings as a JSON file.</p>
        <button class="btn btn-secondary" id="export-btn">Download JSON Backup</button>
      </div>
    `;
  }

  return `
    <div class="app-wrap">
      <header class="topbar">
        <div class="brand-group">
          <h1>🌿 Coach Panel</h1>
          <div class="subdate">${streak} day streak · Editing ${esc(formatDateLabel(state.selectedDate))}</div>
        </div>
        <div class="topbar-right">
          <button class="icon-btn" id="preview-trainee-btn">Demo View</button>
        </div>
      </header>

      <div class="tabs">
        <button class="tab ${state.coachTab === 'plan' ? 'active' : ''}" data-tab="plan">Plan</button>
        <button class="tab ${state.coachTab === 'diet' ? 'active' : ''}" data-tab="diet">Diet</button>
        <button class="tab ${state.coachTab === 'history' ? 'active' : ''}" data-tab="history">History</button>
        <button class="tab ${state.coachTab === 'settings' ? 'active' : ''}" data-tab="settings">Settings</button>
      </div>

      ${tabHtml}
    </div>
  `;
}

function renderPinModal() {
  return `
    <div class="modal-backdrop" id="pin-backdrop">
      <div class="modal-card">
        <h3 class="card-title" style="margin-bottom:6px;">🔒 Coach PIN</h3>
        <p class="card-sub" style="margin-bottom:12px;">Enter your PIN to open the planner (default: 1234).</p>
        <div class="field">
          <input id="pin-input" class="input" type="password" inputmode="numeric" placeholder="••••" autofocus>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="pin-submit-btn">Unlock</button>
          <button class="btn btn-secondary" id="pin-cancel-btn">Cancel</button>
        </div>
      </div>
    </div>
  `;
}

function render() {
  let html = state.view === 'coach' ? renderCoach() : renderTrainee();
  if (state.focusIndex !== null) html += renderFocusMode();
  if (state.showPinModal) html += renderPinModal();
  root.innerHTML = html;
  bindEvents();
}

// Read current values from Coach Diet inputs
function readCoachDietForm() {
  const base = getEffectiveDiet(state.selectedDate, state.dietEditScope === 'global').data;
  const meals = (base.meals || []).map((m, idx) => ({
    id: m.id,
    label: document.querySelector(`[data-meal-label="${idx}"]`)?.value?.trim() || m.label,
    item: document.querySelector(`[data-meal-item="${idx}"]`)?.value?.trim() || m.item
  }));
  const dailyGrocery = (base.dailyGrocery || []).map((g, idx) => ({
    id: g.id,
    text: document.querySelector(`[data-daily-item="${idx}"]`)?.value?.trim() || g.text
  }));
  const bulkGrocery = (base.bulkGrocery || []).map((g, idx) => ({
    id: g.id,
    text: document.querySelector(`[data-bulk-item="${idx}"]`)?.value?.trim() || g.text
  }));
  return { meals, dailyGrocery, bulkGrocery };
}

function bindEvents() {
  document.getElementById('open-coach-btn')?.addEventListener('click', () => {
    if (state.coachUnlocked) {
      state.view = 'coach';
      render();
    } else {
      state.showPinModal = true;
      render();
    }
  });

  document.getElementById('preview-trainee-btn')?.addEventListener('click', () => {
    state.view = 'trainee';
    render();
  });

  // Trainee bottom nav
  document.querySelectorAll('[data-trainee-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.traineeTab = btn.dataset.traineeTab;
      render();
    });
  });

  // Trainee meal & grocery checkboxes
  document.querySelectorAll('[data-toggle-diet]').forEach((el) => {
    el.addEventListener('click', async () => {
      const section = el.dataset.toggleDiet;
      const itemId = el.dataset.itemId;
      await toggleDietCheck(section, itemId);
    });
  });

  // Trainee date nav
  document.getElementById('prev-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, -1));
  });
  document.getElementById('next-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, 1));
  });
  document.getElementById('jump-today-btn')?.addEventListener('click', () => {
    changeSelectedDate(getTodayKey());
  });

  // Coach date nav
  document.getElementById('coach-prev-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, -1));
  });
  document.getElementById('coach-today-btn')?.addEventListener('click', () => {
    changeSelectedDate(getTodayKey());
  });
  document.getElementById('coach-next-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, 1));
  });
  document.getElementById('coach-date')?.addEventListener('change', (e) => {
    changeSelectedDate(e.target.value || getTodayKey());
  });

  // Coach Diet Scope toggle
  document.querySelectorAll('[data-diet-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dietEditScope = btn.dataset.dietScope;
      render();
    });
  });

  // Coach Diet: Reset override
  document.getElementById('reset-diet-override-btn')?.addEventListener('click', async () => {
    await deleteDoc(doc(db, 'dietOverrides', state.selectedDate));
    showToast('Reset to weekly plan');
  });

  // Coach Diet: Save button(s)
  const handleSaveDiet = async () => {
    const updated = readCoachDietForm();
    await saveDietData(updated);
    showToast(state.dietEditScope === 'local' ? 'Saved for this date only' : 'Weekly template updated');
  };
  document.getElementById('save-diet-btn')?.addEventListener('click', handleSaveDiet);
  document.getElementById('save-diet-bottom-btn')?.addEventListener('click', handleSaveDiet);

  // Coach Diet: Add / Delete meals
  document.getElementById('add-meal-btn')?.addEventListener('click', async () => {
    const updated = readCoachDietForm();
    updated.meals.push({ id: 'm_' + Date.now(), label: 'New meal', item: '' });
    await saveDietData(updated);
  });
  document.querySelectorAll('[data-del-meal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const updated = readCoachDietForm();
      updated.meals.splice(Number(btn.dataset.delMeal), 1);
      await saveDietData(updated);
    });
  });

  // Coach Diet: Add / Delete daily grocery items
  document.getElementById('add-daily-btn')?.addEventListener('click', async () => {
    const val = document.getElementById('new-daily-input')?.value?.trim();
    if (!val) return showToast('Enter a grocery item');
    const updated = readCoachDietForm();
    updated.dailyGrocery.push({ id: 'd_' + Date.now(), text: val });
    await saveDietData(updated);
    showToast('Added to Tomorrow Evening');
  });
  document.querySelectorAll('[data-del-daily]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const updated = readCoachDietForm();
      updated.dailyGrocery.splice(Number(btn.dataset.delDaily), 1);
      await saveDietData(updated);
    });
  });

  // Coach Diet: Add / Delete bulk grocery items
  document.getElementById('add-bulk-btn')?.addEventListener('click', async () => {
    const val = document.getElementById('new-bulk-input')?.value?.trim();
    if (!val) return showToast('Enter a bulk item');
    const updated = readCoachDietForm();
    updated.bulkGrocery.push({ id: 'b_' + Date.now(), text: val });
    await saveDietData(updated);
    showToast('Added to Bulk Buy');
  });
  document.querySelectorAll('[data-del-bulk]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const updated = readCoachDietForm();
      updated.bulkGrocery.splice(Number(btn.dataset.delBulk), 1);
      await saveDietData(updated);
    });
  });

  // PIN modal
  document.getElementById('pin-cancel-btn')?.addEventListener('click', () => {
    state.showPinModal = false;
    render();
  });
  document.getElementById('pin-submit-btn')?.addEventListener('click', () => {
    const val = document.getElementById('pin-input')?.value?.trim();
    if (val === String(state.settings.coachPin || '1234')) {
      state.coachUnlocked = true;
      state.showPinModal = false;
      state.view = 'coach';
      render();
    } else {
      showToast('Wrong PIN');
    }
  });

  // Open Focus Mode
  document.querySelectorAll('[data-open-ex]').forEach((el) => {
    el.addEventListener('click', () => {
      state.focusIndex = Number(el.dataset.openEx);
      stopRestTimer();
      stopExTimer();
      render();
    });
  });

  document.getElementById('save-comment-btn')?.addEventListener('click', async () => {
    const comment = document.getElementById('post-comment')?.value || '';
    await saveLog({ comment });
    showToast('Note saved');
  });

  document.getElementById('skip-day-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises().map((e) => ({ ...e, status: 'skipped' }));
    await saveLog({ exercises, status: 'skipped' });
    showToast('Marked as skipped');
  });

  document.getElementById('close-focus-btn')?.addEventListener('click', () => {
    state.focusIndex = null;
    stopRestTimer();
    stopExTimer();
    render();
  });

  document.getElementById('start-ex-timer-btn')?.addEventListener('click', () => {
    const ex = getMergedExercises()[state.focusIndex];
    if (ex) startExTimer(getExDurationSeconds(ex));
  });
  document.getElementById('pause-ex-timer-btn')?.addEventListener('click', () => pauseExTimer());
  document.getElementById('stop-ex-timer-btn')?.addEventListener('click', () => {
    stopExTimer();
    render();
  });

  document.querySelectorAll('[data-set-field]').forEach((input) => {
    input.addEventListener('change', async () => {
      const exercises = getMergedExercises();
      const ex = exercises[state.focusIndex];
      ex.setsData[Number(input.dataset.setIdx)][input.dataset.setField] = input.value;
      await saveLog({ exercises });
    });
  });

  document.querySelectorAll('[data-toggle-set]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exercises = getMergedExercises();
      const ex = exercises[state.focusIndex];
      const sIdx = Number(btn.dataset.toggleSet);
      const nowDone = !ex.setsData[sIdx].done;
      ex.setsData[sIdx].done = nowDone;
      const doneCount = ex.setsData.filter((s) => s.done).length;
      ex.status = doneCount === ex.setsData.length ? 'done' : doneCount > 0 ? 'partial' : 'pending';
      await saveLog({ exercises });
      if (nowDone && doneCount < ex.setsData.length) startRestTimer(state.settings.restTimerSeconds);
    });
  });

  document.querySelectorAll('[data-effort]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exercises = getMergedExercises();
      exercises[state.focusIndex].effort = btn.dataset.effort;
      await saveLog({ exercises });
    });
  });

  document.getElementById('start-timer-btn')?.addEventListener('click', () => startRestTimer(state.settings.restTimerSeconds));
  document.getElementById('stop-timer-btn')?.addEventListener('click', () => { stopRestTimer(); render(); });

  document.getElementById('mark-done-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises();
    const ex = exercises[state.focusIndex];
    ex.status = 'done';
    ex.setsData = ex.setsData.map((s) => ({ ...s, done: true }));
    stopRestTimer();
    stopExTimer();
    state.focusIndex = null;
    await saveLog({ exercises });
    showToast('✅ Exercise done');
  });

  document.getElementById('do-later-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises();
    const [moved] = exercises.splice(state.focusIndex, 1);
    exercises.push(moved);
    stopRestTimer();
    stopExTimer();
    state.focusIndex = null;
    await saveLog({ exercises });
    showToast('Moved to end of list');
  });

  document.getElementById('skip-ex-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises();
    exercises[state.focusIndex].status = 'skipped';
    stopRestTimer();
    stopExTimer();
    state.focusIndex = null;
    await saveLog({ exercises });
    showToast('Exercise skipped');
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.coachTab = btn.dataset.tab;
      render();
    });
  });

  document.getElementById('ex-type')?.addEventListener('change', (e) => {
    state.formExType = e.target.value === 'time' ? 'time' : 'reps';
    render();
  });

  document.getElementById('save-title-btn')?.addEventListener('click', async () => {
    const title = document.getElementById('plan-title')?.value?.trim() || '';
    await savePlan({ title, isRestDay: !!state.plan?.isRestDay, exercises: state.plan?.exercises || [] });
    showToast('Title saved');
  });

  document.getElementById('toggle-rest-btn')?.addEventListener('click', async () => {
    const nextRest = !state.plan?.isRestDay;
    await savePlan({ title: state.plan?.title || (nextRest ? 'Rest Day' : ''), isRestDay: nextRest, exercises: state.plan?.exercises || [] });
    await saveLog({ status: nextRest ? 'rest' : 'pending' });
    showToast(nextRest ? 'Rest Day enabled' : 'Rest Day turned off');
  });

  document.getElementById('save-ex-btn')?.addEventListener('click', async () => {
    const name = document.getElementById('ex-name')?.value?.trim();
    if (!name) return showToast('Enter an exercise name');
    const type = state.formExType === 'time' ? 'time' : 'reps';
    const note = document.getElementById('ex-note')?.value?.trim() || '';
    const sets = Number(document.getElementById('ex-sets')?.value) || (type === 'time' ? 1 : 3);
    const weight = document.getElementById('ex-weight')?.value?.trim() || '';
    const videoUrl = document.getElementById('ex-video')?.value?.trim() || '';

    const exData = { name, type, note, sets, weight, videoUrl };
    if (type === 'time') {
      const durationValue = Number(document.getElementById('ex-dur-val')?.value) || 10;
      const durationUnit = document.getElementById('ex-dur-unit')?.value === 'sec' ? 'sec' : 'min';
      exData.durationValue = durationValue;
      exData.durationUnit = durationUnit;
      exData.durationSeconds = durationUnit === 'sec' ? Math.max(1, Math.round(durationValue)) : Math.max(1, Math.round(durationValue * 60));
      exData.reps = formatDurationBadge(exData);
    } else {
      exData.reps = document.getElementById('ex-reps')?.value?.trim() || '10';
    }

    const exercises = [...(state.plan?.exercises || [])];
    if (state.editingExIndex !== null) {
      exercises[state.editingExIndex] = { ...exercises[state.editingExIndex], ...exData };
    } else {
      exercises.push({ id: 'ex_' + Date.now(), ...exData });
    }
    state.editingExIndex = null;
    state.formExType = 'reps';
    await savePlan({ title: document.getElementById('plan-title')?.value?.trim() || state.plan?.title || 'Workout', isRestDay: false, exercises });
    showToast('Exercise saved');
  });

  document.getElementById('cancel-edit-btn')?.addEventListener('click', () => {
    state.editingExIndex = null;
    state.formExType = 'reps';
    render();
  });

  document.querySelectorAll('[data-edit-ex]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.editEx);
      state.editingExIndex = idx;
      state.formExType = state.plan?.exercises?.[idx]?.type === 'time' ? 'time' : 'reps';
      render();
    });
  });

  document.querySelectorAll('[data-del-ex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exercises = [...(state.plan?.exercises || [])];
      exercises.splice(Number(btn.dataset.delEx), 1);
      await savePlan({ title: state.plan?.title || '', isRestDay: !!state.plan?.isRestDay, exercises });
      showToast('Exercise removed');
    });
  });

  document.getElementById('save-settings-btn')?.addEventListener('click', async () => {
    const coachPin = document.getElementById('set-pin')?.value?.trim() || '1234';
    const restTimerSeconds = Number(document.getElementById('set-rest')?.value) || 60;
    await setDoc(doc(db, 'settings', 'main'), { coachPin, restTimerSeconds }, { merge: true });
    showToast('Settings saved');
  });

  document.getElementById('export-btn')?.addEventListener('click', async () => {
    const plansSnap = await getDocs(collection(db, 'plans'));
    const logsSnap = await getDocs(collection(db, 'logs'));
    const backup = {
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      plans: {},
      logs: {},
      dietTemplates: state.dietTemplates,
      dietOverrides: state.dietOverrides,
      dietLogs: state.dietLogs
    };
    plansSnap.forEach((d) => { backup.plans[d.id] = d.data(); });
    logsSnap.forEach((d) => { backup.logs[d.id] = d.data(); });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gym-coach-backup-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
  });
}

// Boot
ensureSignedIn()
  .then((user) => {
    state.uid = user.uid;
    state.isCoachDevice = COACH_UIDS.includes(user.uid);

    onSnapshot(doc(db, 'settings', 'main'), (snap) => {
      if (snap.exists()) state.settings = { ...DEFAULT_SETTINGS, ...snap.data() };
      render();
    });

    onSnapshot(collection(db, 'logs'), (snap) => {
      const map = {};
      snap.forEach((d) => { map[d.id] = d.data(); });
      state.allLogs = map;
      render();
    });

    onSnapshot(collection(db, 'dietTemplates'), (snap) => {
      const map = {};
      snap.forEach((d) => { map[d.id] = d.data(); });
      state.dietTemplates = map;
      render();
    });

    onSnapshot(collection(db, 'dietOverrides'), (snap) => {
      const map = {};
      snap.forEach((d) => { map[d.id] = d.data(); });
      state.dietOverrides = map;
      render();
    });

    onSnapshot(collection(db, 'dietLogs'), (snap) => {
      const map = {};
      snap.forEach((d) => { map[d.id] = d.data(); });
      state.dietLogs = map;
      render();
    });

    subscribeSelectedDate();
  })
  .catch((err) => {
    root.innerHTML = `<div class="app-wrap"><div class="card"><h2 class="card-title">Connection error</h2><p class="card-sub">${esc(err.message)}</p></div></div>`;
  });
