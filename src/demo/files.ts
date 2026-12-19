// The module's files as the editor shows them (Dec 1, moved here Dec 12). Demo data only: an invented booking app's refund module, as the room holds it after
// Retry 2. window.ts carries the parked bug: it compares calendar days in server UTC, so a refund at 24h + 1 min
// still lands on the same UTC day and goes through. The spec is locked: tests are written before the code.

export interface DemoFile {
  path: string
  text: string
  locked?: boolean
}

export const FILES: DemoFile[] = [
  {
    path: 'src/api/refunds/window.ts',
    text: `// Refund window: a full refund inside 24 hours of booking, none after.
import type { Booking } from '../bookings/types';

export const REFUND_WINDOW_HOURS = 24;

export function refundCutoff(booking: Booking): Date {
  const cutoff = new Date(booking.createdAt);
  cutoff.setUTCHours(cutoff.getUTCHours() + REFUND_WINDOW_HOURS);
  return cutoff;
}

export function canRefund(booking: Booking, now = new Date()): boolean {
  // Compares calendar days on the server clock.
  return dayOf(now, 'UTC') <= dayOf(refundCutoff(booking), 'UTC');
}

function dayOf(d: Date, timeZone: string): string {
  return d.toLocaleDateString('en-CA', { timeZone });
}
`,
  },
  {
    path: 'src/api/refunds/index.ts',
    text: `import { canRefund } from './window';
import { sendRefundEmail } from '../email';
import type { Booking } from '../bookings/types';

export async function refund(booking: Booking, now = new Date()) {
  if (!canRefund(booking, now)) return { ok: false, reason: 'outside_window' } as const;
  await sendRefundEmail(booking);
  return { ok: true, amount: booking.paid } as const;
}
`,
  },
  {
    path: 'src/api/refunds/routes.ts',
    text: `import { refund } from './index';
import { getBooking } from '../bookings/store';

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const booking = await getBooking(params.id);
  const result = await refund(booking);
  return Response.json(result, { status: result.ok ? 200 : 409 });
}
`,
  },
  {
    path: 'tests/refunds/window.spec.ts',
    locked: true,
    text: `import { canRefund } from '../../src/api/refunds/window';
import { tz } from '../fixtures/tz';

// M4-s1
test('a booking inside 24h gets a full refund', () => {
  const b = tz.booking('2026-11-30T23:00', 'America/Chicago');
  expect(canRefund(b, tz.at('2026-12-01T22:59', 'America/Chicago'))).toBe(true);
});

// M4-s2
test('a refund 24h + 1 min after booking is refused', () => {
  const b = tz.booking('2026-11-30T23:00', 'America/Chicago');
  expect(canRefund(b, tz.at('2026-12-01T23:01', 'America/Chicago'))).toBe(false);
});
`,
  },
]
