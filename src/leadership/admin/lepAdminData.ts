// Leadership Edge Profile admin: data access and CSV export.
// Every query here only returns rows for signed-in admins (row-level security).

import { supabase } from '../../supabaseClient';
import { ALL_ITEMS, BEHAVIORS, CAPABILITIES, MOTIVATORS } from '../lepData';
import { archetype, type Profile, type TeamMember } from '../lepScoring';

export interface Cohort {
  id: string;
  slug: string;
  client_name: string;
  cohort_name: string;
  is_open: boolean;
  created_at: string;
  closed_at: string | null;
}

export interface ResponseRow {
  id: string;
  cohort_id: string | null;
  participant_name: string;
  email: string | null;
  role_title: string | null;
  instrument_version: string;
  answers: Record<string, number>;
  behavior_scores: Profile['behavior'];
  motivator_scores: Profile['motivators'];
  capability_scores: Profile['capabilities'];
  created_at: string;
}

export const profileOf = (r: ResponseRow): Profile => ({
  behavior: r.behavior_scores,
  motivators: r.motivator_scores,
  capabilities: r.capability_scores,
});

export const toTeam = (rows: ResponseRow[]): TeamMember[] => rows.map((r) => ({ id: r.id, name: r.participant_name, profile: profileOf(r) }));

export const inviteLink = (slug: string) => `${window.location.origin}/leadership?c=${slug}`;

/** "Acme Health" + "2027 High Potentials" -> "acme-health-2027-high-potentials" (max 60 chars) */
export function slugify(...parts: string[]) {
  return parts
    .join(' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

// ---------- queries ----------

export async function isAdmin(userId: string) {
  const { data, error } = await supabase.from('lep_admins').select('user_id').eq('user_id', userId).maybeSingle();
  return !error && !!data;
}

export async function fetchCohorts() {
  const { data, error } = await supabase.from('lep_cohorts').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as Cohort[];
}

export async function fetchResponses() {
  const { data, error } = await supabase.from('lep_responses').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as ResponseRow[];
}

export async function createCohort(c: { slug: string; client_name: string; cohort_name: string }) {
  const { error } = await supabase.from('lep_cohorts').insert(c);
  if (error) throw error;
}

export async function setCohortOpen(id: string, open: boolean) {
  const { error } = await supabase
    .from('lep_cohorts')
    .update({ is_open: open, closed_at: open ? null : new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteResponse(id: string) {
  const { error } = await supabase.from('lep_responses').delete().eq('id', id);
  if (error) throw error;
}

// ---------- CSV export ----------

function csvCell(v: unknown) {
  const s = v === null || v === undefined ? '' : String(v);
  // Quote everything; neutralize leading =,+,-,@ so spreadsheets don't run it as a formula
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** One row per response: who, when, all scores, the style name, then all 59 raw answers. */
export function responsesToCsv(rows: ResponseRow[], cohorts: Cohort[]) {
  const cohortName = (id: string | null) => {
    const c = cohorts.find((x) => x.id === id);
    return c ? `${c.client_name}: ${c.cohort_name}` : 'Individual';
  };
  const header = [
    'name',
    'email',
    'role',
    'program',
    'submitted',
    'instrument_version',
    'style_pattern',
    ...BEHAVIORS.map((d) => `behavior_${d.key}`),
    ...MOTIVATORS.map((m) => `driver_${m.key}`),
    ...CAPABILITIES.map((c) => `capability_${c.key}`),
    ...ALL_ITEMS.map((it) => it.id),
  ];
  const lines = rows.map((r) =>
    [
      r.participant_name,
      r.email,
      r.role_title,
      cohortName(r.cohort_id),
      r.created_at.slice(0, 10),
      r.instrument_version,
      archetype(r.behavior_scores),
      ...BEHAVIORS.map((d) => r.behavior_scores[d.key]),
      ...MOTIVATORS.map((m) => r.motivator_scores[m.key]),
      ...CAPABILITIES.map((c) => r.capability_scores[c.key]),
      ...ALL_ITEMS.map((it) => r.answers[it.id]),
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.map(csvCell).join(','), ...lines].join('\r\n');
}

export function downloadCsv(filename: string, csv: string) {
  // BOM so Excel opens UTF-8 names correctly
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
