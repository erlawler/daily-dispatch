// Shared data builder used by both the /api/dashboard route and the cron digest.
import type { Env } from './index';
import { fetchGoogle } from './services/google';
import { fetchNotion } from './services/notion';
import { fetchTodoist } from './services/todoist';
import { fetchSpotify } from './services/spotify';
import { synthesizeGlance } from './synthesize';

export type SourceStatus = 'ok' | 'partial' | 'error';
export type Sections = Record<
  'calendar' | 'horizon' | 'emails' | 'files' | 'tasks' | 'notion' | 'spotify',
  SourceStatus
>;
export interface Sources {
  google: SourceStatus;
  notion: SourceStatus;
  todoist: SourceStatus;
  spotify: SourceStatus;
}

export async function buildDashboard(env: Env) {
  const start = Date.now();
  const [google, notion, todoist, spotify] = await Promise.all([
    fetchGoogle(env),
    fetchNotion(env),
    fetchTodoist(env),
    fetchSpotify(env),
  ]);

  // Per-source health, so a dead token renders as "needs attention" instead of
  // being indistinguishable from a genuinely quiet day.
  const sources: Sources = {
    google: google.ok ? 'ok' : Object.values(google.sections).every(s => s === 'error') ? 'error' : 'partial',
    notion: !notion.ok ? 'error' : notion.partial ? 'partial' : 'ok',
    todoist: !todoist.ok ? 'error' : todoist.partial ? 'partial' : 'ok',
    spotify: spotify.ok ? 'ok' : 'error',
  };

  const sections: Sections = {
    ...google.sections, tasks: sources.todoist, notion: sources.notion, spotify: sources.spotify,
  };
  const data = {
    sections,
    calendar: google.calendar,
    horizon: google.horizon,
    emails: google.emails,
    tasks: todoist.items,
    notion: notion.items,
    files: google.files,
    spotify: { playing: spotify.playing, recent: spotify.recent },
  };

  const summary = await synthesizeGlance(data, env);
  const elapsedMs = Math.max(0, Date.now() - start);
  // One event per fresh build. No provider content, links, identities or tokens.
  console.log(JSON.stringify({ event: 'briefing_build', mode: summary.mode, elapsedMs,
    calledModel: ['model', 'fallback'].includes(summary.mode),
    incomplete: Object.values(sections).filter(s => s !== 'ok').length }));
  return { ...summary, ...data, sources, generated_at: new Date().toISOString(), elapsedMs };
}

export type DashboardData = Awaited<ReturnType<typeof buildDashboard>>;
