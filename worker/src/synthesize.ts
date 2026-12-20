import { providerFetch } from './http';
import type { Env } from './index';
import { counts, gaps, factSummary, type Briefing, type Lead } from '../../frontend/facts.mjs';

// The model can select emphasis. It cannot supply text, counts, priorities or actions.
export async function synthesizeGlance(data: Briefing, env: Env) {
  const facts = counts(data);
  const choices = (['calendar', 'tasks', 'emails'] as Lead[]).filter(key => facts[key] > 0);
  const fallback = facts.overdue || facts.highPriority ? 'tasks' : (choices[0] ?? 'calendar');
  const result = (mode: 'incomplete' | 'rules' | 'fallback' | 'model', lead: Lead = fallback) =>
    ({ glance: factSummary(data, lead), emphasis: lead, mode });
  if (gaps(data).length) return result('incomplete');
  if (choices.length < 2 || facts.overdue || facts.highPriority || !env.ANTHROPIC_API_KEY) {
    return result('rules');
  }

  try {
    const resp = await providerFetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 12,
        system: 'Choose a lead for a daily briefing. Prefer commitments over inbox volume. ' +
          'Return exactly one token from choices. No explanation.',
        messages: [{ role: 'user', content: JSON.stringify({ choices, facts }) }],
      }),
    });
    if (!resp.ok) return result('fallback');
    const response = await resp.json() as {
      content?: {type?: string; text?: string}[]; stop_reason?: string;
    };
    const content = response?.content;
    if (response?.stop_reason !== 'end_turn' || !Array.isArray(content) ||
        content.length !== 1 || content[0]?.type !== 'text') return result('fallback');
    const lead = choices.find(key => key === content[0].text?.trim());
    return lead ? result('model', lead) : result('fallback');
  } catch {
    return result('fallback');
  }
}
