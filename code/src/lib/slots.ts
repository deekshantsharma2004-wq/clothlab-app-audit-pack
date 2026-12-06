import type { Slot } from './types';

// Locked slot rules (website orderutil.js parity): five 2-hour windows
// 10 AM–8 PM, slot START at least 60 minutes ahead, booking 4 days ahead.
// All calendar math is IST (Asia/Kolkata) — LOW-1 fix (Guardian 2026-12-06):
// UTC toISOString() rolled the date back in early IST mornings (00:00–05:30
// IST is still the previous UTC day), offering yesterday's slots.
export const TIME_SLOTS = ['10 AM – 12 PM', '12 PM – 2 PM', '2 PM – 4 PM', '4 PM – 6 PM', '6 PM – 8 PM'];
export const LEAD_MINUTES = 60;
export const BOOKING_DAYS_AHEAD = 4;
export const TIME_ZONE = 'Asia/Kolkata';

const istDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const istTimeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const istLabelFmt = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' });

export function istDateISO(now: Date): string {
  return istDateFmt.format(now); // YYYY-MM-DD in IST
}

export function istMinutes(now: Date): number {
  const parts = istTimeFmt.formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h * 60 + m;
}

// IST calendar date `offset` days after the IST date of `now`.
export function istDateISOPlus(now: Date, offset: number): string {
  const [y, mo, d] = istDateISO(now).split('-').map(Number);
  // Noon UTC anchor avoids any DST/zone rollover (IST has no DST, but safe).
  return istDateFmt.format(new Date(Date.UTC(y, mo - 1, d + offset, 12, 0, 0)));
}

export function istDateLabel(dateISO: string): string {
  const [y, mo, d] = dateISO.split('-').map(Number);
  return istLabelFmt.format(new Date(Date.UTC(y, mo - 1, d, 12, 0, 0)));
}

export function slotStartMinutes(slotLabel: string): number | null {
  const m = String(slotLabel || '').match(/^(\d{1,2})\s*(AM|PM)/);
  if (!m) return null;
  let h = parseInt(m[1], 10) % 12;
  if (m[2] === 'PM') h += 12;
  return h * 60;
}

// Latest bookable IST date: today + BOOKING_DAYS_AHEAD (M-05). Pure date math
// on the YYYY-MM-DD string via a noon-UTC anchor (IST has no DST).
export function maxPickupDateISO(todayIso: string): string {
  const [y, mo, d] = todayIso.split('-').map(Number);
  return istDateFmt.format(new Date(Date.UTC(y, mo - 1, d + BOOKING_DAYS_AHEAD, 12, 0, 0)));
}

export function isValidPickupSlot(dateISO: string, slotLabel: string, todayIso: string, nowMin: number): boolean {
  if (!TIME_SLOTS.includes(slotLabel)) return false;
  if (dateISO < todayIso) return false; // past date
  if (dateISO > maxPickupDateISO(todayIso)) return false; // beyond booking window
  if (dateISO !== todayIso) return true;
  const start = slotStartMinutes(slotLabel);
  return start !== null && start >= nowMin + LEAD_MINUTES;
}

export function generateSlots(now: Date = new Date()): Slot[] {
  const slots: Slot[] = [];
  const todayIso = istDateISO(now);
  const nowMin = istMinutes(now);
  for (let d = 0; d <= BOOKING_DAYS_AHEAD; d++) {
    const dateISO = istDateISOPlus(now, d);
    const dateLabel = istDateLabel(dateISO);
    for (const label of TIME_SLOTS) {
      if (!isValidPickupSlot(dateISO, label, todayIso, nowMin)) continue;
      slots.push({ dateISO, dateLabel, timeLabel: label, hour: (slotStartMinutes(label) ?? 0) / 60 });
    }
  }
  return slots;
}

export function estimatedDeliveryLabel(slot: Slot): string {
  // Honest range (L-01): delivery is 24–48 hours after pickup — show both
  // ends of the window, never a single promised date.
  const [y, mo, d] = slot.dateISO.split('-').map(Number);
  const pickupUtc = Date.UTC(y, mo - 1, d, slot.hour, 0, 0) - 5.5 * 60 * 60 * 1000;
  const earliest = new Date(pickupUtc + 24 * 60 * 60 * 1000);
  const latest = new Date(pickupUtc + 48 * 60 * 60 * 1000);
  return `24–48 hours (${istLabelFmt.format(earliest)} – ${istLabelFmt.format(latest)})`;
}
