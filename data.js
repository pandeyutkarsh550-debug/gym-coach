// data.js — Dates, streak logic, and starter workout structure

export const COACH_UIDS = [
  'Daxr2EI5dGTGrBZNh4g1uLDj30H2', // HP Pavilion laptop (Coach)
  '3AMFhj87xUVIYRBh3MtcfEeHdPR2'  // Motorola G32 (Coach)
];

// Local date string in YYYY-MM-DD (uses device clock, avoids UTC off-by-one)
export function getTodayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// Format YYYY-MM-DD into a calm readable label like "Thu, 17 Dec"
export function formatDateLabel(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short'
  });
}

// Compute current streak from a map of logs: { '2026-12-17': { status: 'done' | 'partial' | 'rest' | 'skipped' } }
// Rules:
// - 'done' or 'partial' increments the streak
// - 'rest' neither increments nor breaks the streak
// - 'skipped' breaks the streak
// - Today with no log yet does not break yesterday's streak
export function computeStreak(logsMap = {}) {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const key = getTodayKey(-i);
    const entry = logsMap[key];

    if (!entry || !entry.status) {
      if (i === 0) continue; // Today not started yet
      break;
    }

    if (entry.status === 'done' || entry.status === 'partial') {
      streak++;
    } else if (entry.status === 'rest') {
      continue;
    } else if (entry.status === 'skipped') {
      break;
    }
  }
  return streak;
}

// Safe starter settings document
export const DEFAULT_SETTINGS = {
  traineeName: 'Her',
  coachPin: '1234',
  restTimerSeconds: 60
};

// Compute overall workout status from individual exercise statuses
export function computeWorkoutStatus(exercises = [], isRestDay = false) {
  if (isRestDay) return 'rest';
  if (!exercises.length) return 'pending';

  const statuses = exercises.map((ex) => ex.status || 'pending');
  const allDone = statuses.every((s) => s === 'done');
  const allSkipped = statuses.every((s) => s === 'skipped');
  const anyTouched = statuses.some((s) => s === 'done' || s === 'partial');

  if (allDone) return 'done';
  if (allSkipped) return 'skipped';
  if (anyTouched) return 'partial';
  return 'pending';
}
