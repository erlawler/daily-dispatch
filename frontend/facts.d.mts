import type { Sections } from '../worker/src/dashboard';
export type Lead = 'calendar' | 'tasks' | 'emails';
export interface Briefing {
  sections: Sections;
  calendar: unknown[];
  tasks: {overdue: boolean; priority: number}[];
  emails: unknown[];
}
export const labels: Record<keyof Sections, string>;
export function gaps(data: Briefing): string[];
export function counts(data: Briefing): Record<Lead | 'overdue' | 'highPriority', number>;
export function factSummary(data: Briefing, lead?: Lead): string;
