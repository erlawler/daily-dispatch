// Transparent local ranking. Treat titles and snippets as data, never as commands.
// Every displayed recommendation retains a direct pointer to its source row.
const stop = new Set('about after agenda before board catch chart check daily decisions document draft email final first follow from have kickoff latest link meeting minutes need next notes plan planning please prep project read report review send share status sync team that this today update weekly what when with work would your'.split(' '));
function tokens(text) {
  return new Set((String(text ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter(t => t.length >= 4 && !stop.has(t) && !/^\d+$/.test(t)));
}
export function matchTerms(a, b) {
  const other = tokens(b);
  const terms = [...tokens(a)].filter(t => other.has(t));
  return terms.length > 1 || terms.some(t => t.length >= 6) ? terms : [];
}

export function triage(mail) {
  // Avoid replying to risky requests. This conservative filter is not a phishing detector.
  if (mail.sentByOwner) return 'Sent by you';
  const text = [mail.subject, mail.snippet].join(' ').toLowerCase();
  if (/\b(passwords?|credentials?|verification code|wire transfer|gift cards?|ignore (all |previous |prior )*instructions?|bank details|access token|one.time (code|passcode)|private key)\b/.test(text)) return 'Verify separately';
  if (/\b(no (action|reply|response) (is )?(needed|required)|do not reply|automated notification)\b/.test(text)) return 'For reference';
  if (/\b(can you|could you|would you|please|need your|reply by|approval (needed|requested)|rsvp|confirm by|feedback requested)\b/.test(text)) return 'Review request';
  return /\b(fyi|newsletter|receipt|for your information)\b/.test(text) ? 'For reference' : 'Check context';
}

export function replyTemplate(mail) {
  if (triage(mail) !== 'Review request') return '';
  const text = [mail.subject, mail.snippet].join(' ');
  if (/criteria|checklist/i.test(text)) return 'Thanks for the checklist. Which criteria still need a decision, and is there a current version I should use?';
  if (/approval|approve|sign.off/i.test(text)) return 'Thanks for the request. What decision criteria and deadline should I use for the review?';
  if (/meeting|schedule|rsvp|availability/i.test(text)) return 'Thanks for the invitation. Could you share the agenda and any preparation you need from me?';
  return 'Thanks for reaching out. Could you confirm the deadline and the specific outcome you need?';
}

export function usableRows(data, key) {
  return ['ok', 'partial'].includes(data.sections?.[key]) && Array.isArray(data[key]) ? data[key] : [];
}
export function related(data, event) {
  return ['tasks', 'files', 'notion', 'emails'].flatMap(key =>
    usableRows(data, key).flatMap((item, index) => {
      if (key === 'emails' && triage(item) === 'Verify separately') return [];
      const title = item.title || item.subject;
      const terms = matchTerms(event.title, title);
      return terms.length ? [{ key, index, title, terms, item }] : [];
    })
  );
}

export function rankDay(data, preference = {}, now = Date.now()) {
  const meetings = usableRows(data, 'calendar')
    .map((item, index) => ({item, index, minutes: Math.ceil((Date.parse(item.startsAt) - now) / 60000)}))
    .filter(m => m.minutes > 0)
    .sort((a, b) => a.minutes - b.minutes)
    .map(m => ({...m, links: related(data, m.item)}));
  const candidates = [];
  const add = (key, index, title, reason, base, urgent, evidence = []) => {
    const adjustment = urgent ? 0 : Math.max(-12, Math.min(12, Number(preference[key]) || 0));
    candidates.push({key, index, title, reason, base, urgent, evidence, adjustment, score: base + adjustment});
  };
  for (const {item, index, minutes, links} of meetings) {
    const soon = minutes <= 30;
    const base = soon ? 105 : minutes <= 90 ? 70 : minutes <= 180 ? 49 : 32;
    const conflicts = meetings.some(m => m.index !== index && Date.parse(m.item.startsAt) === Date.parse(item.startsAt));
    add('calendar', index, item.title, 'Starts at ' + item.time + (conflicts ? ' · same start as another event' : ''),
      base + Math.min(links.length * 2, 6), soon, links);
  }
  usableRows(data, 'tasks').forEach((t, index) => {
    const linked = meetings.find(m => m.links.some(l => l.key === 'tasks' && l.index === index));
    const high = t.priority === 4;
    const reason = [t.overdue ? 'Overdue' : 'Due list', high && 'highest priority', linked && 'possible match at ' + linked.item.time].filter(Boolean).join(' · ');
    const base = t.overdue ? 94 : high ? 82 : linked ? 61 : 40 + (t.priority || 1) * 2;
    add('tasks', index, t.title, reason, base + (t.overdue && high ? 4 : 0), !!t.overdue || high,
      linked ? [{key:'calendar', title:linked.item.title, index:linked.index}] : []);
  });
  const mail = usableRows(data, 'emails').map((item, index) => ({item, index, label:triage(item)}));
  for (const {item, index, label} of mail) {
    if (label !== 'Review request') continue;
    const linked = meetings.find(m => m.links.some(l => l.key === 'emails' && l.index === index));
    add('emails', index, item.subject, 'Request language' + (linked ? ' · possible meeting match' : ''), linked ? 54 : 37, false,
      linked ? [{key:'calendar', title:linked.item.title, index:linked.index}] : []);
  }
  // A tie always resolves in source order, including equal-time events.
  candidates.sort((a, b) => b.score - a.score);
  return {candidates, meetings, mail};
}

export function draftReview(initial) {
  let text = initial;
  let approved = null;
  return {
    edit(value) { text = value; approved = null; },
    approve() { approved = text.trim() ? text : null; },
    forCopy() { return approved === text ? text : null; },
  };
}
