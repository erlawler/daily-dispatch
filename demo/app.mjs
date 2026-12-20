import { scenario, sampleTime } from './scenarios.mjs';
import { mountDesk } from '../frontend/desk.mjs';

const editions = {
  normal: ['What needs attention before nine?', 'Check why the launch review ranks first. Open its source matches, then edit and approve a reply.', 'Prepare for the Orchard review', 'The first meeting is an hour away and has a matching task, two documents and a request.'],
  deadline: ['What changes when a task slips?', 'Compare the first two priorities. Check the schedule for a conflict and try changing a preference.', 'Resolve the overdue invoice', 'The overdue, highest-priority task outranks the two meetings at nine.'],
  outage: ['Can you trust an empty calendar?', 'Today’s schedule failed and only some mail loaded. Compare this edition with Quiet day.', 'Verify missing sources', 'The schedule is unknown. A partial inbox cannot establish a complete count.'],
  quiet: ['What does a verified zero look like?', 'Every source responded. Compare the counts with a source outage.', 'No immediate item shown', 'The defined time windows returned no items. That says nothing about commitments outside them.'],
};
const section = id => document.getElementById(id);
const controls = Array.from(document.querySelectorAll('[data-case]'));
let current;
function show(name) {
  current = name;
  const data = scenario(name);
  for (const target of controls) target.setAttribute('aria-pressed', String(target.dataset.case === name));
  section('question').textContent = editions[name][0];
  section('guide').textContent = editions[name][1];
  section('glance').textContent = data.glance;
  mountDesk(section('desk'), data, sampleTime);
  section('exercise').open = false;
  section('verdict').textContent = '';
  section('choices').replaceChildren();
  section('begin').hidden = false;
}
for (const target of controls) target.addEventListener('click', () => show(target.dataset.case));
section('reset').addEventListener('click', () => show('normal'));
section('begin').addEventListener('click', () => {
  const start = performance.now();
  section('begin').hidden = true;
  section('verdict').textContent = 'Which response fits this edition?';
  for (const [id, [, , answer]] of Object.entries(editions)) {
    const choice = document.createElement('button');
    choice.textContent = answer;
    choice.addEventListener('click', () => {
      const seconds = ((performance.now() - start) / 1000).toFixed(1);
      section('verdict').textContent = (current === id ? 'Correct. ' : 'Try again. ') + seconds + ' seconds from start. ' + editions[current][3];
      section('choices').replaceChildren();
      section('begin').hidden = false;
      section('begin').focus();
    });
    section('choices').append(choice);
  }
  section('choices').firstElementChild.focus();
});
show('normal');
