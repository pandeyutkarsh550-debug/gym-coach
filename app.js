// app.js — Core logic for Gym Coach (Trainee + Coach PIN/Demo Mode)
import {
  ensureSignedIn,
  db,
  doc,
  setDoc,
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

// App State
const state = {
  uid: null,
  isCoachDevice: false,
  view: 'trainee', // 'trainee' | 'coach'
  coachUnlocked: false,
  coachTab: 'plan', // 'plan' | 'history' | 'settings'
  selectedDate: getTodayKey(),
  settings: { ...DEFAULT_SETTINGS },
  plan: null,       // { title, isRestDay, exercises: [] }
  log: null,        // { status, exercises: [], comment, effort }
  allLogs: {},      // { 'YYYY-MM-DD': logObj }
  focusIndex: null, // index of exercise open in Focus Mode
  // Rest timer (between sets)
  restTimer: null,
  restLeft: 0,
  // Exercise duration timer (for time-based exercises)
  exTimer: null,
  exTimerLeft: 0,
  exTimerStatus: 'idle', // 'idle' | 'running' | 'paused'
  // Coach form state
  editingExIndex: null,
  formExType: 'reps', // 'reps' | 'time'
  showPinModal: false,
  toastTimer: null
};

// Detect YouTube / YouTube Shorts URLs and return { id, isShort }
function parseYouTubeInfo(url = '') {
  const trimmed = String(url).trim();
  if (!trimmed) return null;

  const shortsMatch = trimmed.match(/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i);
  if (shortsMatch) {
    return { id: shortsMatch[1], isShort: true };
  }

  const shortHostMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  if (shortHostMatch) {
    return { id: shortHostMatch[1], isShort: false };
  }

  const watchMatch = trimmed.match(/youtube\.com\/(?:watch\?.*v=|embed\/)([a-zA-Z0-9_-]{11})/i);
  if (watchMatch) {
    return { id: watchMatch[1], isShort: false };
  }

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

// Change active date and resubscribe to Firestore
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

// Friendly badge label for relative dates
function getRelativeDateTag(dateKey) {
  if (dateKey === getTodayKey(0)) return 'Today';
  if (dateKey === getTodayKey(1)) return 'Tomorrow';
  if (dateKey === getTodayKey(-1)) return 'Yesterday';
  return '';
}

// Toast helper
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

// Escape HTML safely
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
  if (sec >= 60 && sec % 60 === 0) {
    return `${sec / 60} min`;
  }
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  }
  return `${sec} sec`;
}

function getExTargetMeta(ex) {
  const sets = ex.sets || 1;
  if (ex.type === 'time') {
    return `${sets} ${Number(sets) === 1 ? 'set' : 'sets'} × ${formatDurationBadge(ex)}${ex.weight ? ' · ' + esc(ex.weight) : ''}`;
  }
  return `${sets} sets × ${esc(ex.reps || '10')}${ex.weight ? ' · ' + esc(ex.weight) : ''}`;
}

// Build working exercise list merged from Plan + Log
function getMergedExercises() {
  const planned = state.plan?.exercises || [];
  const loggedMap = {};
  (state.log?.exercises || []).forEach((item) => {
    loggedMap[item.id] = item;
  });

  // Preserve custom order if trainee tapped "Do Later"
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

// Persist current log to Firestore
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
  const payload = {
    dateKey: state.selectedDate,
    title: state.plan?.title || (isRestDay ? 'Rest Day' : 'Workout'),
    status,
    isRestDay,
    exercises: cleanExercises,
    comment: updates.comment !== undefined ? updates.comment : (state.log?.comment || ''),
    updatedAt: serverTimestamp()
  };

  await setDoc(doc(db, 'logs', state.selectedDate), payload, { merge: true });
}

// Persist plan to Firestore (Coach only)
async function savePlan(planObj) {
  await setDoc(
    doc(db, 'plans', state.selectedDate),
    {
      ...planObj,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

// Rest timer controls (between sets)
function startRestTimer(seconds) {
  stopRestTimer();
  state.restLeft = Number(seconds) || Number(state.settings.restTimerSeconds) || 60;
  render();
  state.restTimer = setInterval(() => {
    state.restLeft -= 1;
    if (state.restLeft <= 0) {
      stopRestTimer();
      render();
      showToast('Rest complete — ready for next set');
      if (navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
      }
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

// Exercise duration timer controls (for time-based exercises)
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
      showToast('Time complete — great job!');
      if (navigator.vibrate) {
        navigator.vibrate([250, 100, 250, 100, 250]);
      }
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

// Reusable compact Coach Note display box
function renderCoachNoteBox(note, extraMargin = '6px 0 0') {
  if (!note || !note.trim()) return '';
  return `<div style="margin:${extraMargin}; padding:6px 10px; border-radius:8px; background:var(--bg); border-left:3px solid var(--accent-tulip); font-size:var(--text-xs); color:var(--text-main); line-height:1.4; white-space:pre-wrap;">${esc(note.trim())}</div>`;
}

// Subscribe to selected date plan & log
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

// Render Trainee View
function renderTrainee() {
  const streak = computeStreak(state.allLogs);
  const isRest = !!state.plan?.isRestDay;
  const exercises = getMergedExercises();
  const workoutStatus = computeWorkoutStatus(exercises, isRest);
  const doneCount = exercises.filter((e) => e.status === 'done').length;
  const relTag = getRelativeDateTag(state.selectedDate);

  let bodyHtml = '';

  if (isRest) {
    bodyHtml = `
      <div class="card" style="text-align:center; padding: 32px 18px;">
        <div class="badge olive" style="margin-bottom:10px;">Rest Day</div>
        <h2 class="card-title">Recovery day</h2>
        <p class="card-sub">Your streak stays safe. Take it easy and hydrate.</p>
      </div>
    `;
  } else if (!exercises.length) {
    bodyHtml = `
      <div class="card" style="text-align:center; padding: 32px 18px;">
        <h2 class="card-title">No workout planned yet</h2>
        <p class="card-sub">Once a plan is added for ${esc(formatDateLabel(state.selectedDate))}, it will show up here automatically.</p>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <h2 class="card-title">${esc(state.plan?.title || "Workout")}</h2>
            <p class="card-sub">${doneCount} of ${exercises.length} completed</p>
          </div>
          <span class="badge ${workoutStatus === 'done' ? 'olive' : workoutStatus === 'partial' ? 'amber' : ''}">
            ${workoutStatus === 'done' ? 'Done' : workoutStatus === 'partial' ? 'In progress' : workoutStatus === 'skipped' ? 'Skipped' : 'Ready'}
          </span>
        </div>
      </div>

      ${exercises
        .map(
          (ex, idx) => `
          <div class="ex-card" data-open-ex="${idx}" style="align-items:flex-start;">
            <div class="ex-left" style="flex:1;">
              <span class="status-dot status-${esc(ex.status)}" style="margin-top:6px;"></span>
              <div style="min-width:0; flex:1;">
                <div class="ex-name">${esc(ex.name)}</div>
                <div class="ex-meta">${getExTargetMeta(ex)}</div>
                ${renderCoachNoteBox(ex.note, '6px 0 0')}
              </div>
            </div>
            <span class="badge ${ex.status === 'done' ? 'olive' : ex.status === 'partial' ? 'amber' : ex.status === 'skipped' ? 'danger' : ''}" style="flex-shrink:0;">
              ${ex.status === 'done' ? 'Done' : ex.status === 'partial' ? 'Partial' : ex.status === 'skipped' ? 'Skipped' : 'Start'}
            </span>
          </div>`
        )
        .join('')}

      <div class="card" style="margin-top: var(--space-md);">
        <div class="field" style="margin-bottom:8px;">
          <label for="post-comment">Post-workout note (optional)</label>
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
    <div class="app-wrap">
      <header class="topbar">
        <div class="brand-group">
          <h1>Gym Coach</h1>
          <div class="subdate">${esc(formatDateLabel(state.selectedDate))}${relTag ? ' · ' + relTag : ''}</div>
        </div>
        <div class="topbar-right">
          <div class="streak-pill">${streak} day streak</div>
          <button class="icon-btn" id="open-coach-btn">Coach</button>
        </div>
      </header>

      <div class="card" style="padding:8px 10px; display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:var(--space-md);">
        <button class="icon-btn" id="prev-day-btn" aria-label="Previous day">←</button>
        <div style="text-align:center;">
          <div style="font-size:var(--text-sm); font-weight:600;">${esc(formatDateLabel(state.selectedDate))}</div>
          ${relTag !== 'Today' ? `<button id="jump-today-btn" style="background:none; border:none; color:var(--accent-olive); font-size:var(--text-xs); font-weight:600; cursor:pointer; padding:2px 0;">Back to Today</button>` : `<div style="font-size:var(--text-xs); color:var(--text-muted);">Today</div>`}
        </div>
        <button class="icon-btn" id="next-day-btn" aria-label="Next day">→</button>
      </div>

      ${bodyHtml}
    </div>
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

  // Dedicated Exercise Timer for time-based exercises
  let exTimerHtml = '';
  if (isTimeBased) {
    const displayLeft = state.exTimerStatus === 'idle' ? durationSec : state.exTimerLeft;
    const statusLabel =
      state.exTimerStatus === 'running'
        ? 'Running'
        : state.exTimerStatus === 'paused'
        ? 'Paused'
        : 'Ready';

    exTimerHtml = `
      <div class="card" style="border-color:var(--accent-olive); text-align:center; padding:14px; margin-bottom:12px;">
        <div class="card-sub" style="margin-bottom:4px;">Exercise Timer · ${statusLabel}</div>
        <div id="ex-timer-val" style="font-size:2rem; font-weight:700; color:var(--accent-olive); font-variant-numeric:tabular-nums; margin-bottom:12px;">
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
           <span class="card-sub" style="color:var(--text-main);">Rest timer</span>
           <span class="timer-val" id="timer-val">${formatTimer(state.restLeft)}</span>
           <button class="btn btn-secondary btn-sm" id="stop-timer-btn">Stop</button>
         </div>`
      : `<button class="btn btn-secondary" id="start-timer-btn" style="margin-top:8px;">Start ${state.settings.restTimerSeconds || 60}s Rest Timer</button>`;

  return `
    <div class="focus-overlay">
      <div class="focus-inner">
        <div class="focus-head">
          <button class="icon-btn" id="close-focus-btn">← Back</button>
          <span class="badge tulip">Focus Mode</span>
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
              .map(
                (label) =>
                  `<button class="effort-chip ${ex.effort === label ? 'active' : ''}" data-effort="${label}">${label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="btn-row" style="margin-top:auto; padding-top: var(--space-md);">
          <button class="btn btn-primary" id="mark-done-btn">Done</button>
          <button class="btn btn-secondary" id="do-later-btn">Do Later</button>
          <button class="btn btn-danger" id="skip-ex-btn" style="width:auto;">Skip</button>
        </div>
      </div>
    </div>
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
                <button class="icon-btn" data-del-ex="${idx}" style="color:var(--status-danger);">✕</button>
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
          <label for="coach-date">Workout Date ${relTag ? `(${relTag})` : ''}</label>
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
          <button class="btn ${isRest ? 'btn-tulip' : 'btn-secondary'}" id="toggle-rest-btn">${isRest ? 'Rest Day: ON' : 'Mark Rest Day'}</button>
        </div>
      </div>

      ${listHtml}

      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">${editing ? 'Edit Exercise' : 'Add Exercise'}</h3>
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
  } else if (state.coachTab === 'history') {
    const keys = Object.keys(state.allLogs).sort().reverse();
    tabHtml = keys.length
      ? keys
          .map((k) => {
            const l = state.allLogs[k];
            const exSummary = (l.exercises || [])
              .map((e) => `${esc(e.name)} (${esc(e.status)}${e.effort ? ', ' + esc(e.effort) : ''})`)
              .join(' · ');
            return `
              <div class="card">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <strong>${esc(formatDateLabel(k))} — ${esc(l.title || 'Workout')}</strong>
                  <span class="badge ${l.status === 'done' ? 'olive' : l.status === 'partial' ? 'amber' : l.status === 'skipped' ? 'danger' : ''}">${esc(l.status || 'pending')}</span>
                </div>
                ${exSummary ? `<p class="card-sub" style="margin-top:6px;">${exSummary}</p>` : ''}
                ${l.comment ? `<p style="margin:8px 0 0; font-size:var(--text-xs); color:var(--accent-tulip);">Note: “${esc(l.comment)}”</p>` : ''}
              </div>`;
          })
          .join('')
      : `<div class="card"><p class="card-sub">No workout logs recorded yet.</p></div>`;
  } else if (state.coachTab === 'settings') {
    tabHtml = `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px;">Coach Settings</h3>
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
        <h3 class="card-title" style="margin-bottom:6px;">One-Click Backup</h3>
        <p class="card-sub" style="margin-bottom:12px;">Download all plans, logs, and settings as a JSON file.</p>
        <button class="btn btn-secondary" id="export-btn">Download JSON Backup</button>
      </div>
    `;
  }

  return `
    <div class="app-wrap">
      <header class="topbar">
        <div class="brand-group">
          <h1>Coach Panel</h1>
          <div class="subdate">${streak} day streak · Editing ${esc(formatDateLabel(state.selectedDate))}</div>
        </div>
        <div class="topbar-right">
          <button class="icon-btn" id="preview-trainee-btn">Demo View</button>
        </div>
      </header>

      <div class="tabs">
        <button class="tab ${state.coachTab === 'plan' ? 'active' : ''}" data-tab="plan">Plan</button>
        <button class="tab ${state.coachTab === 'history' ? 'active' : ''}" data-tab="history">History</button>
        <button class="tab ${state.coachTab === 'settings' ? 'active' : ''}" data-tab="settings">Settings</button>
      </div>

      ${tabHtml}
    </div>
  `;
}

// Render Coach PIN Modal
function renderPinModal() {
  return `
    <div class="modal-backdrop" id="pin-backdrop">
      <div class="modal-card">
        <h3 class="card-title" style="margin-bottom:6px;">Coach PIN</h3>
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

// Main Render
function render() {
  let html = state.view === 'coach' ? renderCoach() : renderTrainee();
  if (state.focusIndex !== null) html += renderFocusMode();
  if (state.showPinModal) html += renderPinModal();
  root.innerHTML = html;
  bindEvents();
}

// Bind all interactions
function bindEvents() {
  // Open Coach modal
  document.getElementById('open-coach-btn')?.addEventListener('click', () => {
    if (state.coachUnlocked) {
      state.view = 'coach';
      render();
    } else {
      state.showPinModal = true;
      render();
    }
  });

  // Switch back to Trainee Demo View
  document.getElementById('preview-trainee-btn')?.addEventListener('click', () => {
    state.view = 'trainee';
    render();
  });

  // Trainee date navigation
  document.getElementById('prev-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, -1));
  });
  document.getElementById('next-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, 1));
  });
  document.getElementById('jump-today-btn')?.addEventListener('click', () => {
    changeSelectedDate(getTodayKey());
  });

  // Coach date navigation
  document.getElementById('coach-prev-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, -1));
  });
  document.getElementById('coach-today-btn')?.addEventListener('click', () => {
    changeSelectedDate(getTodayKey());
  });
  document.getElementById('coach-next-day-btn')?.addEventListener('click', () => {
    changeSelectedDate(shiftDateKey(state.selectedDate, 1));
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

  // Trainee: Save post-workout comment
  document.getElementById('save-comment-btn')?.addEventListener('click', async () => {
    const comment = document.getElementById('post-comment')?.value || '';
    await saveLog({ comment });
    showToast('Note saved');
  });

  // Trainee: Skip Day
  document.getElementById('skip-day-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises().map((e) => ({ ...e, status: 'skipped' }));
    await saveLog({ exercises, status: 'skipped' });
    showToast('Marked as skipped');
  });

  // Focus Mode: Close
  document.getElementById('close-focus-btn')?.addEventListener('click', () => {
    state.focusIndex = null;
    stopRestTimer();
    stopExTimer();
    render();
  });

  // Focus Mode: Exercise Duration Timer controls
  document.getElementById('start-ex-timer-btn')?.addEventListener('click', () => {
    const ex = getMergedExercises()[state.focusIndex];
    if (ex) startExTimer(getExDurationSeconds(ex));
  });
  document.getElementById('pause-ex-timer-btn')?.addEventListener('click', () => {
    pauseExTimer();
  });
  document.getElementById('stop-ex-timer-btn')?.addEventListener('click', () => {
    stopExTimer();
    render();
  });

  // Focus Mode: Edit set fields
  document.querySelectorAll('[data-set-field]').forEach((input) => {
    input.addEventListener('change', async () => {
      const exercises = getMergedExercises();
      const ex = exercises[state.focusIndex];
      const sIdx = Number(input.dataset.setIdx);
      const field = input.dataset.setField;
      ex.setsData[sIdx][field] = input.value;
      await saveLog({ exercises });
    });
  });

  // Focus Mode: Toggle set done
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
      if (nowDone && doneCount < ex.setsData.length) {
        startRestTimer(state.settings.restTimerSeconds);
      }
    });
  });

  // Focus Mode: Effort rating
  document.querySelectorAll('[data-effort]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const exercises = getMergedExercises();
      exercises[state.focusIndex].effort = btn.dataset.effort;
      await saveLog({ exercises });
    });
  });

  // Focus Mode: Rest Timers
  document.getElementById('start-timer-btn')?.addEventListener('click', () => {
    startRestTimer(state.settings.restTimerSeconds);
  });
  document.getElementById('stop-timer-btn')?.addEventListener('click', () => {
    stopRestTimer();
    render();
  });

  // Focus Mode: Done
  document.getElementById('mark-done-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises();
    const ex = exercises[state.focusIndex];
    ex.status = 'done';
    ex.setsData = ex.setsData.map((s) => ({ ...s, done: true }));
    stopRestTimer();
    stopExTimer();
    state.focusIndex = null;
    await saveLog({ exercises });
    showToast('Exercise done');
  });

  // Focus Mode: Do Later (moves exercise to end of today's list)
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

  // Focus Mode: Skip Exercise
  document.getElementById('skip-ex-btn')?.addEventListener('click', async () => {
    const exercises = getMergedExercises();
    exercises[state.focusIndex].status = 'skipped';
    stopRestTimer();
    stopExTimer();
    state.focusIndex = null;
    await saveLog({ exercises });
    showToast('Exercise skipped');
  });

  // Coach Tabs
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.coachTab = btn.dataset.tab;
      render();
    });
  });

  // Coach: Date change
  document.getElementById('coach-date')?.addEventListener('change', (e) => {
    changeSelectedDate(e.target.value || getTodayKey());
  });

  // Coach: Exercise type toggle (preserves typed fields when switching)
  document.getElementById('ex-type')?.addEventListener('change', (e) => {
    state.formExType = e.target.value === 'time' ? 'time' : 'reps';
    render();
  });

  // Coach: Save Title
  document.getElementById('save-title-btn')?.addEventListener('click', async () => {
    const title = document.getElementById('plan-title')?.value?.trim() || '';
    await savePlan({
      title,
      isRestDay: !!state.plan?.isRestDay,
      exercises: state.plan?.exercises || []
    });
    showToast('Title saved');
  });

  // Coach: Toggle Rest Day
  document.getElementById('toggle-rest-btn')?.addEventListener('click', async () => {
    const nextRest = !state.plan?.isRestDay;
    await savePlan({
      title: state.plan?.title || (nextRest ? 'Rest Day' : ''),
      isRestDay: nextRest,
      exercises: state.plan?.exercises || []
    });
    await saveLog({ status: nextRest ? 'rest' : 'pending' });
    showToast(nextRest ? 'Rest Day enabled' : 'Rest Day turned off');
  });

  // Coach: Add / Update Exercise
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
      const durationSeconds = durationUnit === 'sec'
        ? Math.max(1, Math.round(durationValue))
        : Math.max(1, Math.round(durationValue * 60));
      exData.durationValue = durationValue;
      exData.durationUnit = durationUnit;
      exData.durationSeconds = durationSeconds;
      exData.reps = formatDurationBadge(exData);
    } else {
      exData.reps = document.getElementById('ex-reps')?.value?.trim() || '10';
    }

    const exercises = [...(state.plan?.exercises || [])];
    if (state.editingExIndex !== null) {
      exercises[state.editingExIndex] = {
        ...exercises[state.editingExIndex],
        ...exData
      };
    } else {
      exercises.push({
        id: 'ex_' + Date.now(),
        ...exData
      });
    }

    state.editingExIndex = null;
    state.formExType = 'reps';
    await savePlan({
      title: document.getElementById('plan-title')?.value?.trim() || state.plan?.title || "Workout",
      isRestDay: false,
      exercises
    });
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
      const ex = state.plan?.exercises?.[idx];
      state.formExType = ex?.type === 'time' ? 'time' : 'reps';
      render();
    });
  });

  document.querySelectorAll('[data-del-ex]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.delEx);
      const exercises = [...(state.plan?.exercises || [])];
      exercises.splice(idx, 1);
      await savePlan({
        title: state.plan?.title || '',
        isRestDay: !!state.plan?.isRestDay,
        exercises
      });
      showToast('Exercise removed');
    });
  });

  // Coach: Save Settings
  document.getElementById('save-settings-btn')?.addEventListener('click', async () => {
    const coachPin = document.getElementById('set-pin')?.value?.trim() || '1234';
    const restTimerSeconds = Number(document.getElementById('set-rest')?.value) || 60;
    await setDoc(doc(db, 'settings', 'main'), { coachPin, restTimerSeconds }, { merge: true });
    showToast('Settings saved');
  });

  // Coach: Export JSON backup
  document.getElementById('export-btn')?.addEventListener('click', async () => {
    const plansSnap = await getDocs(collection(db, 'plans'));
    const logsSnap = await getDocs(collection(db, 'logs'));
    const backup = {
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      plans: {},
      logs: {}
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

    subscribeSelectedDate();
  })
  .catch((err) => {
    root.innerHTML = `<div class="app-wrap"><div class="card"><h2 class="card-title">Connection error</h2><p class="card-sub">${esc(err.message)}</p></div></div>`;
  });
