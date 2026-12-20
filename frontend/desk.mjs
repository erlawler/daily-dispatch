import { gaps, labels } from './facts.mjs';
import { rankDay, draftReview, replyTemplate } from './ranking.mjs';

const source = {calendar:'Calendar', tasks:'Todoist', emails:'Gmail', files:'Drive', notion:'Notion'};
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, action, cls = '') {
  const node = el('button', label, cls);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function eyebrow(text) { return el('span', text, 'desk-kicker'); }
function note(text) { return el('p', text, 'desk-note'); }
function notice(text) {
  const p = note(text);
  p.setAttribute('role','status');
  return p;
}
function choose(parent, name, rows, toLabel, render) {
  const slot = el('div');
  if (rows.length > 1) {
    const select = el('select');
    select.setAttribute('aria-label', name);
    rows.forEach((row, i) => select.add(new Option(toLabel(row), String(i))));
    select.addEventListener('change', () => render(rows[select.selectedIndex], slot));
    parent.append(select);
  }
  parent.append(slot);
  render(rows[0], slot);
}

export function mountDesk(root, data, now = Date.now()) {
  root.replaceChildren();
  root.classList.add('desk');
  const incomplete = gaps(data);
  const preference = {};
  const quality = el('div', undefined, 'desk-info');
  if (incomplete.length) quality.append(el('strong', 'Partial briefing. ' + incomplete.join('. ') + '. Recommendations use only available items.'));
  const detail = el('details', undefined, 'desk-disclosure');
  const modes = {rules:'Rules only', incomplete:'Partial briefing', model:'AI selected the lead', fallback:'Rules after model fallback'};
  detail.append(el('summary', (modes[data.mode] || 'Source coverage') + ' · ' + (7 - incomplete.length) + '/7 sections complete'));
  detail.append(note('The model can choose the first count on a complete brief. Counts come from records. Time, due dates and shared title words drive the suggestions below.'));
  const list = el('ul', undefined, 'desk-sources');
  for (const [key, name] of Object.entries(labels)) {
    const state = data.sections?.[key];
    list.append(el('li', name + ' · ' + (state === 'ok' ? 'available' : state === 'partial' ? 'incomplete' : 'unavailable')));
  }
  detail.append(list);
  quality.append(detail);
  root.append(quality);

  const grid = el('div', undefined, 'desk-grid');
  const first = el('section', undefined, 'desk-first');
  const prep = el('section', undefined, 'desk-prep');
  const inbox = el('section', undefined, 'desk-inbox');
  grid.append(first, prep, inbox);
  root.append(grid);
  first.append(eyebrow('01 / Priorities'), el('h2','Where to start'));
  const stack = el('ol', undefined, 'desk-priorities');
  const change = notice('');
  const reset = button('Reset preferences', () => {
    for (const key of Object.keys(preference)) delete preference[key];
    redraw();
    change.textContent = 'Original ranking restored.';
  });
  first.append(stack, change, reset);
  function redraw() {
    const {candidates} = rankDay(data, preference, now);
    stack.replaceChildren();
    if (!candidates.length) stack.append(el('li', 'No suggestion from the available items. Check source coverage.', 'desk-note'));
    for (const [index, item] of candidates.slice(0, 3).entries()) {
      const li = el('li');
      li.append(eyebrow(source[item.key] + (data.sections[item.key] === 'partial' ? ' · partial' : '')), el('h3', item.title), note(item.reason));
      const why = el('details');
      why.append(el('summary', 'Why this rank?'));
      why.append(note('Base ' + item.base + ' points' + (item.urgent ? ' · protected from preferences' : ' · preference ' + (item.adjustment >= 0 ? '+' : '') + item.adjustment) + '.'));
      for (const match of item.evidence.slice(0, 5)) why.append(note(source[match.key] + ' · ' + match.title));
      li.append(why);
      if (!item.urgent) {
        const row = el('div', undefined, 'desk-actions');
        for (const direction of [1,-1]) {
          const label = (direction === 1 ? 'More ' : 'Less ') + source[item.key];
          const b = button(label, () => {
            preference[item.key] = Math.max(-12, Math.min(12, (preference[item.key] || 0) + 6 * direction));
            redraw();
            const rank = rankDay(data, preference, now).candidates.findIndex(c => c.key === item.key && c.index === item.index) + 1;
            change.textContent = source[item.key] + ' preference now ' + preference[item.key] + ' points. ' + (rank === index + 1 ? 'Still ranked ' + rank : 'Moved from rank ' + (index+1) + ' to ' + rank) + '. Applies to this briefing only.';
            (Array.from(stack.querySelectorAll('button')).find(button => !button.disabled && button.getAttribute('aria-label') === label + ' for ' + item.title) || reset).focus();
          });
          b.setAttribute('aria-label', label + ' for ' + item.title);
          b.disabled = (preference[item.key] || 0) * direction >= 12;
          row.append(b);
        }
        li.append(row);
      }
      stack.append(li);
    }
    reset.hidden = !Object.values(preference).some(Boolean);
  }
  redraw();
  const {meetings, mail} = rankDay(data, preference, now);
  prep.append(eyebrow('02 / Meeting prep'), el('h2','Before you join'));
  if (!meetings.length) prep.append(note(data.sections.calendar === 'ok' ? 'No upcoming timed event in today’s schedule.' : 'No upcoming event verified. Check Calendar.'));
  else choose(prep, 'Choose a meeting', meetings, m => m.item.time + ' · ' + m.item.title, ({item, links}, slot) => {
    slot.replaceChildren(eyebrow(item.time), el('h3', item.title));
    if (!links.length) { slot.append(note('No title matches in the available records. Check the invitation for context.')); return; }
    slot.append(note('Possible matches by title. Check the source before relying on a connection.'));
    const group = el('ul', undefined, 'desk-links');
    for (const link of links.slice(0, 8)) {
      const row = el('li');
      const title = el('span', link.title);
      if (/^https:\/\//i.test(link.item.url || '')) {
        const a = el('a', link.title);
        a.href = link.item.url;
        a.target = '_blank';
        a.rel = 'noreferrer noopener';
        title.replaceChildren(a);
      }
      row.append(eyebrow(source[link.key] + ' · ' + link.terms.slice(0, 2).join(', ')), title);
      group.append(row);
    }
    slot.append(group);
  });

  inbox.append(eyebrow('03 / Correspondence'), el('h2','Review the inbox'));
  if (!mail.length) {
    inbox.append(note(data.sections.emails === 'ok' ? 'No recent primary threads returned.' : 'Inbox coverage is incomplete. Check Gmail.'));
    return;
  }
  const drafts = new Map();
  choose(inbox, 'Choose a thread', mail, m => m.label + ' · ' + m.item.subject, ({item, index, label}, slot) => {
    slot.replaceChildren(eyebrow(label), el('h3', item.subject), note(item.from), el('blockquote', item.snippet || 'No snippet provided.'));
    if (!replyTemplate(item)) {
      slot.append(note(label === 'Verify separately' ? 'Verify the sender through a trusted channel. Drafts are disabled here.' : 'Read the thread before deciding whether to respond.'));
      return;
    }
    const initial = drafts.get(index) ?? replyTemplate(item);
    const review = draftReview(initial);
    const edit = el('textarea');
    edit.value = initial;
    edit.rows = 5;
    edit.maxLength = 2000;
    edit.setAttribute('aria-label', 'Edit suggested reply');
    const msg = notice('Nothing is sent or saved to your mailbox.');
    const approve = button('Approve draft', () => {
      review.approve();
      copy.disabled = !review.forCopy();
      msg.textContent = copy.disabled ? 'Enter a reply first.' : 'Approved for copying. Edits require another review.';
    }, 'desk-primary');
    const copy = button('Copy reply', async () => {
      const text = review.forCopy();
      if (!text || edit.value !== text) return;
      try {
        await navigator.clipboard.writeText(text);
        if (review.forCopy() === text) msg.textContent = 'Copied. Nothing was sent.';
      } catch {
        edit.focus();
        edit.select();
        msg.textContent = 'Clipboard unavailable. Use your device’s copy command on the selected text.';
      }
    });
    copy.disabled = true;
    edit.addEventListener('input', () => {
      drafts.set(index, edit.value);
      review.edit(edit.value);
      copy.disabled = true;
      msg.textContent = 'Edited. Review before copying.';
    });
    const actions = el('div', undefined, 'desk-actions');
    actions.append(approve, copy);
    slot.append(eyebrow('Suggested reply · local template'), edit, actions, msg);
  });
}
