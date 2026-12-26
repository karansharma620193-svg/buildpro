'use server';

import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { calcEquipment, nowLocal } from '../utils';
import { HIRE_CATEGORIES, addHours, calcHire } from '../hire';
import { fail, isDate, isDateTime, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

/** Log a hire of JCB / excavator / crane etc. Leave "end" empty while the machine is still working. */
export async function saveEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the site.');
  const category = str(fd, 'category') || 'JCB';
  if (!HIRE_CATEGORIES.some((h) => h.value === category)) return fail('Choose JCB, Other machine or Hired transport vehicle.');
  const equipment = category === 'JCB' ? 'JCB' : str(fd, 'equipment');
  if (!equipment) return fail(category === 'TRANSPORT' ? 'Enter the vehicle type (e.g. Tipper).' : 'Select or type the machine.');
  const entry = ['TIME', 'HR', 'TRIP', 'DAY'].includes(str(fd, 'entry')) ? str(fd, 'entry') : 'TIME';
  const basis = (['HOUR', 'DAY', 'TRIP'].includes(str(fd, 'rate_basis')) ? str(fd, 'rate_basis') : 'HOUR') as 'HOUR' | 'DAY' | 'TRIP';
  const rate = num(fd, 'rate');
  if (!(rate > 0)) return fail('Enter the hire rate.');
  const idle = entry === 'TRIP' ? 0 : Math.max(0, num(fd, 'idle_hours'));
  const gstRate = Math.min(28, Math.max(0, num(fd, 'gst_rate')));
  const vendorId = optId(fd, 'vendor_id');

  let start = '', end = '', workDate: string | null = null, hoursEntered = 0, trips = 0;
  if (entry === 'HR' || entry === 'TRIP') {
    workDate = str(fd, 'work_date');
    if (!isDate(workDate)) return fail('Enter the date.');
    start = `${workDate}T00:00`;
    if (entry === 'HR') {
      hoursEntered = num(fd, 'hours');
      if (!(hoursEntered > 0) || hoursEntered > 744) return fail('Enter the hours worked (HR).');
      if (idle >= hoursEntered) return fail('Idle hours must be less than the hours worked.');
      end = addHours(start, hoursEntered);
    } else {
      trips = num(fd, 'trips');
      if (!(trips > 0)) return fail('Enter the number of trips.');
      end = `${workDate}T23:59`;
    }
  } else {
    start = str(fd, 'start_at');
    end = str(fd, 'end_at');
    if (!isDateTime(start)) return fail('Enter the start date and time.');
    if (end && !isDateTime(end)) return fail('Enter a valid end date and time.');
    if (end && end <= start) return fail('End must be after the start.');
  }
  const c = calcHire({ entry, start, end: end || null, basis, rate, idle, gst: gstRate, trips });
  const p = {
    project_id: projectId, category, entry, equipment, reg_no: nul(str(fd, 'reg_no')), vendor_id: vendorId, operator: nul(str(fd, 'operator')), start_at: start, end_at: end || null,
    work_date: workDate, hours_entered: hoursEntered, trips, rate_basis: basis, rate, idle_hours: idle, qty: c.qty, amount: c.amount, gst_rate: gstRate, gst_amount: c.gst, total: c.total,
    itc_eligible: fd.get('itc_eligible') === 'on' && gstRate > 0 ? 1 : 0, notes: nul(str(fd, 'notes')),
  };
  if (id) await updateOne('equipment_logs', id, p);
  else await insert('equipment_logs', p);
  refresh('/expenses/equipment');
  return ok(id ? 'Hire entry updated' : end ? 'Hire entry saved' : 'Machine is now running — press Stop when it finishes');
}

/** Stops a running machine now and works out its bill. */
export async function stopEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const e = await byId<any>('equipment_logs', id);
  if (!e || !id) return fail('Entry not found.');
  const now = nowLocal();
  if (now < e.start_at) return fail('The machine has not run yet — the start time is in the future.');
  // Stopping within the same minute it started still bills at least one minute.
  const end = now > e.start_at ? now : new Date(Date.parse(e.start_at + ':00Z') + 60000).toISOString().slice(0, 16);
  const c = calcEquipment(e.start_at, end, e.rate_basis, e.rate, e.idle_hours ?? 0, e.gst_rate ?? 0);
  await updateOne('equipment_logs', id, { end_at: end, qty: c.qty, amount: c.amount, gst_amount: c.gst, total: c.total });
  refresh('/expenses/equipment');
  return ok('Stopped');
}

export async function deleteEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('equipment_logs', { id: optId(fd, 'id') });
  refresh('/expenses/equipment');
  return ok();
}
