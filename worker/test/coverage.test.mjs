import {beforeEach, afterEach, it, vi, expect} from 'vitest';
import {fetchGoogle} from '../src/services/google';
import {fetchTodoist} from '../src/services/todoist';
import {fetchNotion} from '../src/services/notion';
import {buildDashboard} from '../src/dashboard';
import {downSources, emailHTML, pushText} from '../src/digest';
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

it.each([
  ['Gmail', 'emails', {inbox:{threads:[],nextPageToken:'next',resultSizeEstimate:0}}],
  ['Gmail', 'emails', {inbox:{threads:[],resultSizeEstimate:4}}],
  ['Gmail', 'emails', {inbox:{resultSizeEstimate:0,nextPageToken:'next'}}],
  ['Drive', 'files', {files:{files:[],nextPageToken:'next'}}],
  ['Notion', 'notion', {notes:{results:[],has_more:true,next_cursor:'next'}}],
])('withholds an unverified %s zero on an uncertain empty page (case %#)',async (label,key,overrides) => {
  const calls = providers(overrides);
  vi.stubGlobal('fetch',calls);
  const d = await buildDashboard(env);
  expect(d.sections[key]).toBe('partial');
  expect(d.sources[key === 'notion' ? 'notion' : 'google']).toBe('partial');
  expect(d.mode).toBe('incomplete');
  expect(downSources(d)).toEqual([label+' incomplete']);
  for (const text of [d.glance,emailHTML(d,'Friday','https://example.org/'),pushText(d)]) {
    expect(text).toContain(label+' incomplete');
    expect(text).toContain('1 timed event today');
    expect(text).not.toContain('0 recent primary threads');
  }
  expect(calls.mock.calls.some(([url]) => /anthropic|resend|pushover/.test(url))).toBe(false);
});
it('checks the Drive search coverage flag and keeps verified file rows',async () => {
  const calls = providers({files:{files:[{name:'Brief'}],incompleteSearch:true}});
  vi.stubGlobal('fetch',calls);
  const d = await buildDashboard(env);
  expect(d.sections.files).toBe('partial');
  expect(d.files.map(row=>row.title)).toEqual(['Brief']);
  expect(d.glance).toContain('Drive incomplete');
  const query = calls.mock.calls.map(([url])=>new URL(url)).find(u=>u.pathname.endsWith('/files'));
  expect(query.searchParams.get('fields')).toContain('incompleteSearch');
  expect(query.searchParams.get('fields')).toContain('nextPageToken');
});
it('accepts complete bounded previews with additional pages without delaying the digest',async () => {
  const list = (length, make) => Array.from({length},(_,i)=>make(i));
  const calls = providers({
    inbox:{threads:list(8,i=>({id:'t'+i})),resultSizeEstimate:90,nextPageToken:'next'},
    files:{files:list(10,i=>({name:'File '+i})),nextPageToken:'next',incompleteSearch:false},
    notes:{results:list(5,i=>({title:[{plain_text:'Note '+i}]})),has_more:true,next_cursor:'next'},
  });
  vi.stubGlobal('fetch',calls);
  const d = await buildDashboard(env);
  expect(downSources(d)).toEqual([]);
  expect(d.glance).toContain('8 recent primary threads');
  expect(d.glance).not.toContain('90');
  expect(calls.mock.calls.some(([url])=>/pageToken=|start_cursor=/.test(url))).toBe(false);
  await scheduled();
  expect(env.TOKENS.put).toHaveBeenCalledWith('digest_last_sent','2026-08-14');
});
it('holds a suspect empty preview and recovers on a verified empty page',async () => {
  vi.stubGlobal('fetch',providers({inbox:{threads:[],nextPageToken:'next'}}));
  await scheduled();
  expect(env.TOKENS.put).not.toHaveBeenCalled();
  vi.setSystemTime(new Date('2026-08-14T13:00:00Z'));
  vi.stubGlobal('fetch',providers({inbox:{resultSizeEstimate:0}}));
  await scheduled();
  expect(env.TOKENS.put).toHaveBeenCalledWith('digest_last_sent','2026-08-14');
  expect(JSON.stringify(env.TOKENS.put.mock.calls)).toContain('0 recent primary threads');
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
