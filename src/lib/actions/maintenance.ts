'use server';

import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

export async function addMaintenanceCost(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const pid = optId(fd, 'project_id');
  const proj = await byId<any>('projects', pid);
  if (!proj) return fail('Site not found.');
  const date = str(fd, 'cost_date');
  const amount = num(fd, 'amount');
  const desc = str(fd, 'description');
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!desc) return fail('Describe the maintenance work.');
  if (!(amount > 0)) return fail('Enter the maintenance cost.');
  await insert('maintenance_costs', { project_id: pid, cost_date: date, description: desc, amount, vendor: nul(str(fd, 'vendor')), mode: str(fd, 'mode') || 'Cash', remarks: nul(str(fd, 'remarks')) });
  refresh('/management-plan');
  return ok('Maintenance cost added');
}

export async function deleteMaintenanceCost(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('maintenance_costs', { id: optId(fd, 'id') });
  refresh('/management-plan');
  return ok();
}

/** Change a site's status from the Management Plan (e.g. back to Active or on to Completed). */
export async function setSiteStatus(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const status = str(fd, 'status');
  if (!id || !['Planning', 'Active', 'On Hold', 'Maintenance', 'Completed'].includes(status)) return fail('Invalid status.');
  await updateOne('projects', id, { status });
  refresh('/management-plan', '/projects');
  return ok(`Status: ${status}`);
}

export async function saveMaintenanceBudget(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if (!id || !(await byId('projects', id))) return fail('Site not found.');
  await updateOne('projects', id, { maintenance_budget: Math.max(0, num(fd, 'maintenance_budget')), maintenance_note: nul(str(fd, 'maintenance_note')) });
  refresh('/management-plan');
  return ok('Saved');
}
