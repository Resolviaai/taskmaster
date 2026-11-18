import { describe, expect, it } from 'vitest';

import {
  availabilityEntrySchema,
  buildAllDayIsoRange,
  isAvailabilityEntryActive,
  resolveFounderLiveAvailability,
} from '@/schemas/availability.schema';

describe('Availability Zod schema (ends_at > starts_at constraint)', () => {
  it('accepts valid unavailable and available blocks when ends_at > starts_at', () => {
    const parsed = availabilityEntrySchema.parse({
      status: 'unavailable',
      starts_at: '2026-11-19T04:30:00.000Z',
      ends_at: '2026-11-19T10:30:00.000Z',
      all_day: false,
      reason: '  Client shoot  ',
    });

    expect(parsed.status).toBe('unavailable');
    expect(parsed.reason).toBe('Client shoot');
    expect(parsed.all_day).toBe(false);
  });

  it('rejects entries where ends_at <= starts_at', () => {
    // Equal timestamps
    expect(
      availabilityEntrySchema.safeParse({
        status: 'unavailable',
        starts_at: '2026-11-19T10:00:00.000Z',
        ends_at: '2026-11-19T10:00:00.000Z',
      }).success,
    ).toBe(false);

    // End before start
    expect(
      availabilityEntrySchema.safeParse({
        status: 'unavailable',
        starts_at: '2026-11-19T14:00:00.000Z',
        ends_at: '2026-11-19T12:00:00.000Z',
      }).success,
    ).toBe(false);
  });

  it('rejects invalid timestamps and disallowed status values', () => {
    expect(
      availabilityEntrySchema.safeParse({
        status: 'busy',
        starts_at: '2026-11-19T10:00:00.000Z',
        ends_at: '2026-11-19T12:00:00.000Z',
      }).success,
    ).toBe(false);

    expect(
      availabilityEntrySchema.safeParse({
        status: 'unavailable',
        starts_at: 'not-a-date',
        ends_at: '2026-11-19T12:00:00.000Z',
      }).success,
    ).toBe(false);
  });

  it('builds valid all-day ISO ranges with ends_at strictly after starts_at', () => {
    const range = buildAllDayIsoRange('2026-11-20', '2026-11-20');
    const result = availabilityEntrySchema.safeParse({
      status: 'unavailable',
      starts_at: range.starts_at,
      ends_at: range.ends_at,
      all_day: true,
    });
    expect(result.success).toBe(true);
    expect(Date.parse(range.ends_at)).toBeGreaterThan(Date.parse(range.starts_at));
  });
});

describe('Founder live availability resolution', () => {
  const now = Date.parse('2026-11-18T12:00:00.000Z');
  const entries = [
    {
      id: 'e1',
      user_id: 'founder-rohit',
      status: 'unavailable',
      starts_at: '2026-11-18T10:00:00.000Z',
      ends_at: '2026-11-18T15:00:00.000Z',
      all_day: false,
      reason: 'Client call',
    },
    {
      id: 'e2',
      user_id: 'founder-adarsh',
      status: 'unavailable',
      starts_at: '2026-11-19T08:00:00.000Z',
      ends_at: '2026-11-19T12:00:00.000Z',
      all_day: false,
      reason: 'Tomorrow shoot',
    },
  ];

  it('detects active windows accurately', () => {
    expect(isAvailabilityEntryActive(entries[0]!, now)).toBe(true);
    expect(isAvailabilityEntryActive(entries[1]!, now)).toBe(false);
  });

  it('resolves unavailable when an active unavailable block exists, and available otherwise', () => {
    const rohit = resolveFounderLiveAvailability(entries, 'founder-rohit', now);
    expect(rohit.status).toBe('unavailable');
    expect(rohit.activeEntry?.reason).toBe('Client call');

    const adarsh = resolveFounderLiveAvailability(entries, 'founder-adarsh', now);
    expect(adarsh.status).toBe('available');
    expect(adarsh.activeEntry).toBeNull();
  });
});
