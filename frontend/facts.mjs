// Same bounded facts in the Worker and in the offline demonstration.
// Only counts, timers and status flags can influence this text.
export const labels = {
  calendar: 'Today’s calendar', horizon: 'Calendar preview', emails: 'Gmail',
  tasks: 'Todoist', files: 'Drive', notion: 'Notion', spotify: 'Spotify',
};
export function gaps(data) {
  return Object.keys(labels).filter(key => data.sections?.[key] !== 'ok')
    .map(key => labels[key] + (data.sections?.[key] === 'partial' ? ' incomplete' : ' unavailable'));
}
export function counts(data) {
  return {
    calendar: data.calendar.length, tasks: data.tasks.length, emails: data.emails.length,
    overdue: data.tasks.filter(t => t.overdue).length,
    highPriority: data.tasks.filter(t => t.priority === 4).length,
  };
}
const noun = (n, one, many) => n + ' ' + (n === 1 ? one : many);
export function factSummary(data, lead = 'calendar') {
  const warnings = gaps(data);
  const facts = counts(data);
  const copy = {
    calendar: noun(facts.calendar, 'timed event today', 'timed events today'),
    tasks: noun(facts.tasks, 'task due or overdue', 'tasks due or overdue') +
      (facts.overdue ? ' (' + facts.overdue + ' overdue)' : ''),
    emails: noun(facts.emails, 'recent primary thread', 'recent primary threads'),
  };
  const order = [...new Set([lead, 'calendar', 'tasks', 'emails'])];
  const available = order.filter(key => Object.hasOwn(copy, key) && data.sections?.[key] === 'ok');
  return [warnings.length ? warnings.join('. ') + '.' : '',
    available.length ? available.map(key => copy[key]).join(' · ') + '.' : ''].filter(Boolean).join(' ');
}
