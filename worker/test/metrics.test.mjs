import {it,expect} from 'vitest';
import {report} from '../../scripts/briefing-metrics.mjs';
it('reconciles complete builds, model fallbacks, latency, spend and distinct digest dates', () => {
  const rows = Array.from({length:30},(_,i)=>({
    event:'briefing_build',elapsedMs:i+1, mode:i===0?'incomplete':i===1?'fallback':'rules',
    incomplete:i===0?1:0,calledModel:i===1,
  }));
  const sent = {event:'digest_result',date:'2026-08-12',email:'email sent',push:'push sent'};
  expect(report([...rows,sent,sent],0.29,2)).toEqual({
    freshBuilds:30,complete:29,modelCalls:1,modelFallbacks:1,medianMs:15.5,p95Ms:29,
    usdPerCompleteBuild:0.01,weekdaysWithProviderAcceptance:1,providerAcceptanceRate:0.5,incompleteSendAttempts:0,
  });
});
it('leaves missing denominators, low-volume p95 and unknown spend unmeasured',()=>{
  expect(report([])).toMatchObject({medianMs:null,p95Ms:null,usdPerCompleteBuild:null,providerAcceptanceRate:null});
});
