import {beforeEach, afterEach, it, vi, expect} from 'vitest';
import {fetchGoogle} from '../src/services/google';
import {fetchTodoist} from '../src/services/todoist';
import {fetchNotion} from '../src/services/notion';
import {buildDashboard} from '../src/dashboard';
import worker from '../src/index';

const env = {TIMEZONE:'America/Chicago', ANTHROPIC_API_KEY:'synthetic',
  TOKENS:{ get:vi.fn(), put:vi.fn() }};
const token = {access_token:'synthetic',expires_at:Date.parse('2027-03-23T16:00Z')};
const mockEvent = {summary:'Private title',start:{dateTime:'2026-08-14T16:00:00Z'}};
const providers = (override = {}) => vi.fn(async input => {
  const url = new URL(input);
  const test = (key,value) => {
    const result = key in override ? override[key] : value;
    if (result === 'fail') return new Response('error',{status:503});
    return Response.json(result);
  };
  if (url.pathname.endsWith('/events')) return test(url.searchParams.get('maxResults') === '10' ? 'preview' : 'today',{items:[mockEvent]});
  if (url.pathname.endsWith('/threads')) return test('inbox',{threads:[{id:'one'},{id:'two'}]});
  if (url.pathname.includes('/threads/')) return test(url.pathname.split('/').pop(),{messages:[{payload:{headers:[{name:'From',value:'A fixture'}]},snippet:'Private text'}]});
  if (url.pathname.endsWith('/files')) return test('files',{files:[]});
  if (url.pathname.endsWith('/search')) return test('notes',{results:[]});
  if (url.pathname.endsWith('/filter')) return test('tasks',{results:[{content:'Synthetic task',priority:4,due:{date:'2026-08-13'}}]});
  if (url.pathname.endsWith('/projects')) return test('projects',{results:[]});
  if (url.pathname.endsWith('currently-playing')) return new Response(null,{status:204});
  if (url.pathname.endsWith('recently-played')) return test('recent',{items:[]});
  throw Error('Unexpected request');
});
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-08-14T12:00:00Z'));
  env.TOKENS.get.mockReset().mockImplementation(async key => key.endsWith('_access') ? token : null);
  env.TOKENS.put.mockReset();
  vi.spyOn(console,'log').mockImplementation(()=>{});
});
afterEach(() => {vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();});

it('preserves successful sources when one thread fails and skips paid synthesis', async () => {
  const calls = providers({one:'fail',preview:'fail'});
  vi.stubGlobal('fetch',calls);
  const result = await buildDashboard(env);
  expect(result.sections).toEqual({calendar:'ok',horizon:'error',emails:'partial',files:'ok',tasks:'ok',notion:'ok',spotify:'ok'});
  expect(result.emails).toHaveLength(1);
  expect(result.glance).toContain('Gmail incomplete');
  expect(result.glance).toContain('Calendar preview unavailable');
  expect(result.glance).toContain('1 timed event today');
  expect(result.glance).toContain('1 overdue');
  expect(result.glance).not.toMatch(/recent primary|Private/);
  expect(calls.mock.calls.some(([url]) => url.includes('anthropic'))).toBe(false);
  expect(JSON.stringify(console.log.mock.calls)).not.toMatch(/Private|Fixture|Synthetic task/);
});
it('recognizes a genuine empty Gmail result and rejects broken empty lists',async () => {
  vi.stubGlobal('fetch',providers({inbox:{resultSizeEstimate:0},today:{items:[]}}));
  expect((await fetchGoogle(env)).ok).toBe(true);
  vi.stubGlobal('fetch',providers({inbox:{},today:{},files:{},tasks:{},notes:{}}));
  expect((await fetchGoogle(env)).sections).toEqual({calendar:'error',horizon:'ok',emails:'error',files:'error'});
  expect((await fetchTodoist(env)).ok).toBe(false);
  expect((await fetchNotion(env)).ok).toBe(false);
});
it('does not mistake a truncated task or calendar window for full coverage',async () => {
  vi.stubGlobal('fetch',providers({tasks:{results:[],next_cursor:'next'},today:{items:[],nextPageToken:'next'}}));
  const result = await buildDashboard(env);
  expect(result.sections.tasks).toBe('partial');
  expect(result.sections.calendar).toBe('partial');
  expect(result.glance).not.toMatch(/0 tasks|0 timed/);
});
it('keeps the preview and files when the current day fails',async () => {
  vi.stubGlobal('fetch',providers({today:'fail',two:{messages:[]}}));
  const result = await fetchGoogle(env);
  expect(result.sections).toEqual({calendar:'error',horizon:'ok',emails:'partial',files:'ok'});
  expect(result.calendar).toHaveLength(0);
  expect(result.horizon).toHaveLength(1);
});

async function scheduled() {
  let pending;
  await worker.scheduled({},env,{waitUntil:p=>{pending=p;}});
  await pending;
}
it('holds a partial build without claiming the day, then permits recovery',async () => {
  vi.stubGlobal('fetch',providers({inbox:'fail'}));
  await scheduled();
  expect(env.TOKENS.put).not.toHaveBeenCalled();
  vi.setSystemTime(new Date('2026-08-14T13:00:00Z'));
  vi.stubGlobal('fetch',providers());
  await scheduled();
  expect(env.TOKENS.put).toHaveBeenCalledWith('digest_last_sent','2026-08-14');
  expect(JSON.stringify(env.TOKENS.put.mock.calls)).not.toContain('Gmail unavailable');
});
it('labels the last permitted degraded digest and never invokes an unconfigured channel', async () => {
  vi.setSystemTime(new Date('2026-08-14T14:00:00Z'));
  const calls = providers({today:'fail'});
  vi.stubGlobal('fetch',calls);
  await scheduled();
  expect(env.TOKENS.put).toHaveBeenCalledWith('digest_last_sent','2026-08-14');
  expect(JSON.stringify(env.TOKENS.put.mock.calls)).toContain('calendar unavailable');
  expect(calls.mock.calls.some(([url]) => /resend|pushover|anthropic/.test(url))).toBe(false);
});
