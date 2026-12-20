import { providerFetch } from '../http';
// Today + overdue Todoist tasks, with project names resolved.
import { localDate } from '../time';
import type { Env } from '../index';

export interface TaskItem {
  title: string;
  sub: string;
  overdue: boolean;
  priority: number;
}
export interface TodoistResult {
  ok: boolean;
  partial?: boolean;
  items: TaskItem[];
}

function rows(json: any): any[] {
  // The v1 API wraps results in { results: [...] }; older shapes return a bare array.
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.results)) return json.results;
  throw new Error('Invalid task response');
}

export async function fetchTodoist(env: Env): Promise<TodoistResult> {
  try {
    const headers = { Authorization: `Bearer ${env.TODOIST_TOKEN}` };

    const [tasksRes, projectsRes] = await Promise.all([
      providerFetch(
        'https://api.todoist.com/api/v1/tasks/filter?limit=100&query=' +
          encodeURIComponent('(today | overdue)'),
        { headers }
      ),
      providerFetch('https://api.todoist.com/api/v1/projects', { headers }).catch(() => null),
    ]);

    if (!tasksRes.ok) return { ok: false, items: [] };

    const page = await tasksRes.json() as {next_cursor?: string};
    const tasks = rows(page);
    if (tasks.some((t) => typeof t?.content !== 'string')) throw new Error('Invalid task');
    // Project names are enrichment only. Never assume a missing project is Inbox.
    const projects = projectsRes?.ok ? await projectsRes.json().then(rows).catch(() => []) : [];
    const today = localDate(env.TIMEZONE);
    const projectName = new Map<string, string>(
      projects.map((p: any) => [String(p.id), p.name as string])
    );

    return {
      ok: true,
      partial: !!page.next_cursor,
      items: tasks.map((t: any) => {
        const project = projectName.get(String(t.project_id)) ?? '';
        const due = t.due?.string || t.due?.date || '';
        return {
          title: t.content,
          overdue: typeof t.due?.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(t.due.date) && t.due.date.slice(0, 10) < today,
          priority: [1, 2, 3, 4].includes(t.priority) ? t.priority : 1,
          sub: [project, due].filter(Boolean).join(' · '),
        };
      }),
    };
  } catch {
    return { ok: false, items: [] };
  }
}
