import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Feed a local stream of the two aggregate event types only. Never ingest payloads.
export function report(events, spend = null, weekdays = null) {
  const builds = events.filter(event => event.event === 'briefing_build' &&
    ['incomplete','model','rules','fallback'].includes(event.mode) && Number.isFinite(event.elapsedMs) && event.elapsedMs >= 0);
  const durations = builds.map(row => row.elapsedMs).sort((a,b)=>a-b);
  const n = durations.length;
  const complete = builds.filter(row => row.incomplete === 0).length;
  const modelCalls = builds.filter(row => row.calledModel).length;
  const days = events.filter(row => row.event === 'digest_result' && /^\d{4}-\d{2}-\d{2}$/.test(row.date));
  const accepted = new Set(days.filter(row => row.email === 'email sent' || row.push === 'push sent').map(row => row.date));
  const deliveryCoverage = Number.isInteger(weekdays) && weekdays > 0 && weekdays >= accepted.size ? accepted.size / weekdays : null;
  return {
    freshBuilds:n, complete, modelCalls,
    modelFallbacks:builds.filter(row => row.mode === 'fallback').length,
    medianMs:n ? (durations[Math.floor((n-1)/2)] + durations[Math.floor(n/2)]) / 2 : null,
    p95Ms:n >= 30 ? durations[Math.ceil(0.95*n)-1] : null,
    usdPerCompleteBuild:complete && Number.isFinite(spend) && spend >= 0 ? Number((spend/complete).toFixed(8)) : null,
    weekdaysWithProviderAcceptance:accepted.size, providerAcceptanceRate:deliveryCoverage,
    incompleteSendAttempts:days.filter(row => row.degraded === true).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const events = readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    console.log(JSON.stringify(report(events,Number(process.argv[2]),Number(process.argv[3])),null,2));
  } catch {
    console.error('Expected one sanitized JSON event per line.');
    process.exitCode = 1;
  }
}
