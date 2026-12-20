import { providerFetch } from '../http';
// Calendar (today + horizon), Gmail (recent threads), Drive (recent files).
import type { SourceStatus } from '../dashboard';
import type { Env } from '../index';
import { getGoogleAccessToken } from '../auth';
import { dayBounds, formatTime, dayAndDate, shortDate, weekdayIndex } from '../time';

export interface CalendarItem {
  startsAt: string;
  time: string;
  title: string;
  sub: string;
}
export interface HorizonItem {
  when: string;
  time: string;
  title: string;
  sub: string;
}
export interface EmailItem {
  from: string;
  subject: string;
  snippet: string;
  sentByOwner: boolean;
}
export interface FileItem {
  title: string;
  sub: string;
  url: string;
}
export interface GoogleData {
  sections: Record<'calendar' | 'horizon' | 'emails' | 'files', SourceStatus>;
  ok: boolean;
  calendar: CalendarItem[];
  horizon: HorizonItem[];
  emails: EmailItem[];
  files: FileItem[];
}

interface GEvent {
  summary?: string;
  location?: string;
  transparency?: string;
  start?: { dateTime?: string; date?: string };
}

async function gFetch(url: string, token: string): Promise<any> {
  const resp = await providerFetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!resp.ok) throw new Error(`Google ${resp.status} for ${new URL(url).pathname}`);
  return resp.json();
}

function timedEvents(items: GEvent[]): GEvent[] {
  // Drop all-day events (no dateTime) and ones marked free/transparent.
  return items.filter((e) => e.start?.dateTime && e.transparency !== 'transparent');
}

async function fetchCalendar(token: string, tz: string, upcoming: boolean) {
  const b = dayBounds(tz);
  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.search = new URLSearchParams({
    singleEvents: 'true', orderBy: 'startTime',
    timeMin: upcoming ? b.horizonStart : b.todayStart,
    timeMax: upcoming ? b.horizonEnd : b.todayEnd,
    maxResults: upcoming ? '10' : '250',
  }).toString();
  const result = await gFetch(url.toString(), token);
  if (!Array.isArray(result.items) || result.items.some((e: GEvent) => !e?.start?.dateTime && !e?.start?.date)) {
    throw new Error('Missing calendar data');
  }
  const rows = timedEvents(result.items).map((e) => ({
    startsAt: e.start!.dateTime!,
    when: dayAndDate(e.start!.dateTime!, tz),
    time: formatTime(e.start!.dateTime!, tz),
    title: e.summary ?? '(no title)',
    sub: e.location ?? '',
  }));
  // Horizon is a limited preview by design. Never represent a truncated day as complete.
  return { items: upcoming ? rows.slice(0, 5) : rows, partial: !!result.nextPageToken && (!upcoming || rows.length < 5) };
}

function header(headers: any[], name: string): string {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function cleanFrom(raw: string): string {
  // "Jane Doe <jane@x.com>" -> "Jane Doe"; bare address -> address.
  const m = raw.match(/^\s*"?([^"<]+?)"?\s*<.*>$/);
  return (m ? m[1] : raw).trim();
}

// How far back Correspondence looks. A 1-day window read on a Monday morning
// starts at Sunday morning, so Friday evening and all of Saturday fall off the
// briefing entirely. Monday reaches back across the weekend instead, with a little
// more headroom for the extra days.
export function inboxWindow(
  tz: string,
  now = new Date()
): { days: number; maxResults: number } {
  return weekdayIndex(tz, now) === 1
    ? { days: 3, maxResults: 12 }
    : { days: 1, maxResults: 8 };
}

async function fetchEmails(token: string, tz: string) {
  const { days, maxResults } = inboxWindow(tz);
  // category:primary keeps marketing/newsletter mail out of Correspondence.
  const q = `in:inbox newer_than:${days}d category:primary`;
  const list = await gFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/threads?q=${encodeURIComponent(q)}&maxResults=${maxResults}`,
    token
  );
  if (!Array.isArray(list.threads) && !(list.threads == null && list.resultSizeEstimate === 0)) {
    throw new Error('Missing inbox data');
  }
  const threads: { id: string }[] = list.threads ?? [];

  const detailed = await Promise.all(
    threads.map((t) =>
      gFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(t.id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`,
        token
      ).catch(() => null)
    )
  );

  const items = detailed
    .filter((d): d is any => Array.isArray(d?.messages) && Array.isArray(d.messages.at(-1)?.payload?.headers))
    .map((d) => {
      const last = d.messages[d.messages.length - 1];
      const headers = last.payload?.headers ?? [];
      return {
        from: cleanFrom(header(headers, 'From')),
        subject: header(headers, 'Subject') || '(no subject)',
        snippet: last.snippet ?? '',
        sentByOwner: Array.isArray(last.labelIds) && last.labelIds.includes('SENT'),
      };
    });
  // A preview can have more pages. An empty page with contradictory evidence
  // cannot establish a quiet inbox. Never use the service estimate as a count.
  const uncertainEmpty = threads.length === 0 &&
    (!!list.nextPageToken || (list.resultSizeEstimate != null && list.resultSizeEstimate !== 0));
  return { items, partial: items.length !== threads.length || uncertainEmpty };
}

async function fetchFiles(token: string, tz: string): Promise<{items: FileItem[]; partial: boolean}> {
  const url =
    'https://www.googleapis.com/drive/v3/files?orderBy=modifiedByMeTime desc&pageSize=10' +
    '&fields=nextPageToken,incompleteSearch,files(id,name,mimeType,modifiedTime,webViewLink)';
  const res = await gFetch(url, token);
  if (!Array.isArray(res.files) || res.files.some((f: any) => typeof f?.name !== 'string')) {
    throw new Error('Missing file data');
  }
  const items = res.files.map((f: any) => ({
    title: f.name,
    sub: f.modifiedTime ? `Modified ${shortDate(f.modifiedTime, tz)}` : '',
    url: f.webViewLink ?? '',
  }));
  return { items, partial: !!res.incompleteSearch || (items.length === 0 && !!res.nextPageToken) };
}

const EMPTY: GoogleData = {
  sections: {calendar: 'error', horizon: 'error', emails: 'error', files: 'error'},
  ok: false, calendar: [], horizon: [], emails: [], files: [] };

export async function fetchGoogle(env: Env): Promise<GoogleData> {
  let token: string;
  try {
    token = await getGoogleAccessToken(env);
  } catch {
    return EMPTY; // Auth failure: report unhealthy instead of a fake quiet day.
  }
  const tz = env.TIMEZONE;

  const [today, upcoming, inbox, drive] = await Promise.allSettled([
    fetchCalendar(token, tz, false),
    fetchCalendar(token, tz, true),
    fetchEmails(token, tz),
    fetchFiles(token, tz),
  ]);
  function status(result: PromiseSettledResult<{partial: boolean}>): SourceStatus {
    return result.status === 'rejected' ? 'error' : result.value.partial ? 'partial' : 'ok';
  }
  const sections: GoogleData['sections'] = {
    calendar: status(today), horizon: status(upcoming), emails: status(inbox),
    files: status(drive),
  };
  return {
    ok: Object.values(sections).every((state) => state === 'ok'),
    sections,
    calendar: today.status === 'fulfilled' ? today.value.items : [],
    horizon: upcoming.status === 'fulfilled' ? upcoming.value.items : [],
    emails: inbox.status === 'fulfilled' ? inbox.value.items : [],
    files: drive.status === 'fulfilled' ? drive.value.items : [],
  };
}
