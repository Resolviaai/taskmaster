import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
  },
}));

import {
  createSharedItemSchema,
  logShareEventSchema,
  resolvePostShareStatus,
  shareRecipientSchema,
  updateSharedItemSchema,
} from '@/schemas/client-sharing.schema';
import {
  getSharingClientMonogram,
  sortSharedItems,
  suggestNextVersion,
} from '@/features/client-sharing/utils';

const CLIENT_UUID = '676acfbf-0f5f-4319-98ea-b275038c5984';

describe('Client Info-Sharing Zod schemas', () => {
  it('validates createSharedItemSchema with default status="pending"', () => {
    const parsed = createSharedItemSchema.parse({
      client_id: CLIENT_UUID,
      title: '  Crypto sample cut  ',
      information_type: 'Sample',
      current_version: 'v1.0',
      description: '   ',
    });

    expect(parsed.client_id).toBe(CLIENT_UUID);
    expect(parsed.title).toBe('Crypto sample cut');
    expect(parsed.status).toBe('pending');
    expect(parsed.description).toBeNull();
    expect(parsed.current_version).toBe('v1.0');
  });

  it('rejects invalid client_id, blank title, or invalid status', () => {
    expect(
      createSharedItemSchema.safeParse({ client_id: 'not-a-uuid', title: 'Deck' }).success,
    ).toBe(false);
    expect(
      createSharedItemSchema.safeParse({ client_id: CLIENT_UUID, title: '  ' }).success,
    ).toBe(false);
    expect(
      createSharedItemSchema.safeParse({
        client_id: CLIENT_UUID,
        title: 'Deck',
        status: 'sent',
      }).success,
    ).toBe(false);
  });

  it('requires at least one updated field in updateSharedItemSchema', () => {
    expect(updateSharedItemSchema.safeParse({}).success).toBe(false);
    expect(updateSharedItemSchema.safeParse({ status: 'withdrawn' }).success).toBe(true);
  });

  it('validates shareRecipientSchema requiring name or email and valid email format', () => {
    expect(shareRecipientSchema.safeParse({ contact_name: '', contact_email: '' }).success).toBe(
      false,
    );
    expect(
      shareRecipientSchema.safeParse({ contact_name: 'Alex', contact_email: 'bad-email' }).success,
    ).toBe(false);

    const nameOnly = shareRecipientSchema.parse({ contact_name: 'Alex Carter', contact_email: '' });
    expect(nameOnly.contact_name).toBe('Alex Carter');
    expect(nameOnly.contact_email).toBeNull();

    const emailOnly = shareRecipientSchema.parse({
      contact_name: '',
      contact_email: 'alex@blockedge.io',
    });
    expect(emailOnly.contact_name).toBeNull();
    expect(emailOnly.contact_email).toBe('alex@blockedge.io');
  });

  it('validates logShareEventSchema requiring channel, version_shared, and >=1 recipient', () => {
    const parsed = logShareEventSchema.parse({
      channel: 'WhatsApp',
      version_shared: 'v1.0',
      notes: 'Sent uncut preview link',
      recipients: [{ contact_name: 'Maya Lin', contact_email: 'maya@blockedge.io' }],
    });

    expect(parsed.channel).toBe('WhatsApp');
    expect(parsed.version_shared).toBe('v1.0');
    expect(parsed.recipients).toHaveLength(1);

    // Rejects empty recipients array
    expect(
      logShareEventSchema.safeParse({
        channel: 'Email',
        version_shared: 'v1.0',
        recipients: [],
      }).success,
    ).toBe(false);

    // Rejects blank channel or version
    expect(
      logShareEventSchema.safeParse({
        channel: '',
        version_shared: 'v1.0',
        recipients: [{ contact_name: 'Maya' }],
      }).success,
    ).toBe(false);
  });
});

describe('Client Info-Sharing lifecycle & version helpers', () => {
  it('resolves post-share status cleanly for pending, shared, updated, and withdrawn items', () => {
    expect(resolvePostShareStatus('pending')).toBe('shared');
    expect(resolvePostShareStatus('withdrawn')).toBe('shared');
    expect(resolvePostShareStatus('shared')).toBe('updated');
    expect(resolvePostShareStatus('updated')).toBe('updated');
    expect(resolvePostShareStatus('pending', 'updated')).toBe('updated');
    expect(resolvePostShareStatus('shared', 'shared')).toBe('shared');
  });

  it('suggests sensible next version numbers', () => {
    expect(suggestNextVersion(null, 'pending')).toBe('v1.0');
    expect(suggestNextVersion('', 'shared')).toBe('v1.0');
    expect(suggestNextVersion('v1.0', 'pending')).toBe('v1.0');
    expect(suggestNextVersion('v1.0', 'shared')).toBe('v1.1');
    expect(suggestNextVersion('v2.4', 'updated')).toBe('v2.5');
    expect(suggestNextVersion('v1', 'shared')).toBe('v2');
    expect(suggestNextVersion('Final Cut', 'shared')).toBe('Final Cut');
  });

  it('surfaces pending deliveries first, then newest activity within each status group', () => {
    const sorted = sortSharedItems([
      { id: 'w1', status: 'withdrawn', created_at: '2026-11-18T10:00:00Z' },
      { id: 's1', status: 'shared', created_at: '2026-11-17T10:00:00Z', latestSharedAt: '2026-11-18T09:00:00Z' },
      { id: 'p1', status: 'pending', created_at: '2026-11-15T10:00:00Z' },
      { id: 'p2', status: 'pending', created_at: '2026-11-18T12:00:00Z' },
      { id: 'u1', status: 'updated', created_at: '2026-11-16T10:00:00Z' },
    ]);

    expect(sorted.map((i) => i.id)).toEqual(['p2', 'p1', 's1', 'u1', 'w1']);
  });

  it('generates crisp client monograms for sharing cards', () => {
    expect(getSharingClientMonogram('BlockEdge')).toBe('BE');
    expect(getSharingClientMonogram('WealthScript')).toBe('WS');
    expect(getSharingClientMonogram('North Star')).toBe('NS');
    expect(getSharingClientMonogram(null, null)).toBe('—');
  });
});
