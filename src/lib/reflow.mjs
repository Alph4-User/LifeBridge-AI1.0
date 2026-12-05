// Smart reflow of personal career tasks.
// Personal tasks carry a suggested date, not a fixed one. Finished tasks gather at today; unfinished tasks keep
// their order and take the earliest slots, so finishing something early pulls everything behind it forward.
export const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);

export function reflowTasks(tasks, done, today) {
  const out = {};
  const all = (tasks || []).filter(t => t.kind === 'personal');
  if (!today || !all.length) return out;
  const slots = all.map(t => t.date).sort();
  all.filter(t => !done[t.id]).forEach((t, i) => {
    // Never schedule into the past, and never push a task later than it was.
    const d = slots[i] >= today && slots[i] <= t.date ? slots[i] : t.date;
    out[t.id] = { date: d, orig: t.date, days: dayDiff(d, t.date) };
  });
  all.filter(t => done[t.id]).forEach(t => { out[t.id] = { date: today, orig: t.date, days: Math.max(0, dayDiff(today, t.date)), done: true }; });
  return out;
}
