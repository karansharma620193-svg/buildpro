import { calcEquipment, r2 } from './utils';

export const HIRE_CATEGORIES = [
  { value: 'JCB', label: 'JCB' },
  { value: 'MACHINE', label: 'Other machine' },
  { value: 'TRANSPORT', label: 'Hired transport vehicle' },
] as const;
export const TRANSPORT_TYPES = ['Truck', 'Tipper / Dumper', 'Tractor Trolley', 'Mini Truck', 'Pickup', 'Transit Mixer', 'Water Tanker', 'Other'];
export const MACHINE_TYPES = ['Excavator', 'Poclain', 'Crane', 'Road Roller', 'Concrete Mixer', 'Compressor', 'Generator', 'Other'];

/** "YYYY-MM-DDTHH:mm" plus some hours, as the same local-time string format. */
export function addHours(start: string, hours: number) {
  return new Date(Date.parse(start + ':00Z') + Math.round(hours * 3600000)).toISOString().slice(0, 16);
}

/** One bill calculation for every kind of entry. entry: TIME (start→end), HR (date + hours worked), TRIP (date + number of trips). */
export function calcHire(o: { entry: string; start: string; end: string | null; basis: 'HOUR' | 'DAY' | 'TRIP'; rate: number; idle: number; gst: number; trips?: number }) {
  if (o.basis === 'TRIP') {
    const qty = Math.max(0, o.trips ?? 0);
    const amount = r2(qty * o.rate);
    const gst = r2((amount * o.gst) / 100);
    return { hours: 0, qty, amount, gst, total: r2(amount + gst) };
  }
  return calcEquipment(o.start, o.end, o.basis, o.rate, o.idle, o.gst);
}
