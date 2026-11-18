import { describe, expect, it } from 'vitest';

import {
  convertInboxToResourceSchema,
  convertInboxToTaskSchema,
  createInboxItemSchema,
  isValidHttpUrl,
  updateInboxItemSchema,
} from '@/schemas/inbox.schema';
import {
  buildTaskDescriptionFromInbox,
  computeInboxChipCounts,
  enrichInboxWorkspace,
  filterInboxItems,
} from '@/features/inbox/utils/inbox-helpers';
import type { InboxItemRow, InboxWorkspaceData } from '@/services/inbox.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ROHIT_ID = '22222222-2222-4222-8222-222222222222';
const ITEM_1_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ITEM_2_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ITEM_3_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TASK_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const RESOURCE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

describe('inbox Zod schemas & URL security', () => {
  it('allows only http:// and https:// URLs and blocks javascript:/data: XSS schemes', () => {
    expect(isValidHttpUrl('https://example.com/brief')).toBe(true);
    expect(isValidHttpUrl('http://localhost:3000/test')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidHttpUrl('ftp://files.example.com')).toBe(false);
    expect(isValidHttpUrl('not a url')).toBe(false);
  });

  it('validates createInboxItemSchema with safe defaults', () => {
    const parsed = createInboxItemSchema.parse({
      title: '  Client asked for Q4 reel pricing  ',
      sender: 'BlockEdge',
      source_type: 'whatsapp',
      source_url: 'https://drive.google.com/file/d/123',
    });

    expect(parsed.title).toBe('Client asked for Q4 reel pricing');
    expect(parsed.sender).toBe('BlockEdge');
    expect(parsed.source_type).toBe('whatsapp');
    expect(parsed.priority).toBe('medium');
    expect(parsed.source_url).toBe('https://drive.google.com/file/d/123');
  });

  it('rejects unsafe source_url and empty title in createInboxItemSchema', () => {
    expect(
      createInboxItemSchema.safeParse({
        title: 'Bad link',
        source_url: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      createInboxItemSchema.safeParse({
        title: '   ',
      }).success,
    ).toBe(false);
  });

  it('validates updateInboxItemSchema and conversion schemas', () => {
    expect(
      updateInboxItemSchema.safeParse({
        status: 'in_progress',
        source_url: '',
      }).success,
    ).toBe(true);

    const taskConv = convertInboxToTaskSchema.safeParse({
      inbox_item_id: ITEM_1_ID,
      title: 'Prepare Q4 reel quote',
      priority: 'high',
      due_at: '2026-11-20T12:00:00.000Z',
      assignee_ids: [ROHIT_ID],
      is_promised_commitment: true,
    });
    expect(taskConv.success).toBe(true);

    const badResConv = convertInboxToResourceSchema.safeParse({
      inbox_item_id: ITEM_1_ID,
      title: 'Suspicious resource',
      url: 'javascript:void(0)',
    });
    expect(badResConv.success).toBe(false);

    const goodResConv = convertInboxToResourceSchema.safeParse({
      inbox_item_id: ITEM_1_ID,
      title: 'Client Brand Kit',
      url: 'https://figma.com/file/abc',
      resource_type: 'link',
      is_favorite: true,
    });
    expect(goodResConv.success).toBe(true);
  });
});

function makeInboxRow(overrides: Partial<InboxItemRow> & { id: string; title: string }): InboxItemRow {
  return {
    organization_id: ORG_ID,
    content: null,
    source_type: 'manual',
    source_url: null,
    sender: null,
    status: 'unprocessed',
    priority: 'medium',
    received_at: '2026-11-18T08:00:00.000Z',
    assigned_to: null,
    created_by: ROHIT_ID,
    created_at: '2026-11-18T08:00:00.000Z',
    updated_at: '2026-11-18T08:00:00.000Z',
    ...overrides,
  };
}

describe('inbox-helpers: enrichment, provenance, chip counts & search', () => {
  it('enriches items with founders, conversion provenance, and safe URL flags', () => {
    const workspace: InboxWorkspaceData = {
      items: [
        makeInboxRow({
          id: ITEM_1_ID,
          title: 'Pricing request',
          sender: 'BlockEdge',
          source_type: 'whatsapp',
          source_url: 'https://example.com/rfp',
          status: 'unprocessed',
          assigned_to: ROHIT_ID,
        }),
        makeInboxRow({
          id: ITEM_2_ID,
          title: 'Converted to task',
          status: 'completed',
        }),
        makeInboxRow({
          id: ITEM_3_ID,
          title: 'Unsafe legacy link',
          source_url: 'javascript:alert(1)',
          status: 'archived',
        }),
      ],
      conversions: [
        {
          id: 'conv-1',
          organization_id: ORG_ID,
          inbox_item_id: ITEM_2_ID,
          task_id: TASK_ID,
          resource_id: null,
          converted_by: ROHIT_ID,
          created_at: '2026-11-18T09:00:00.000Z',
        },
        {
          id: 'conv-2',
          organization_id: ORG_ID,
          inbox_item_id: ITEM_2_ID,
          task_id: null,
          resource_id: RESOURCE_ID,
          converted_by: ROHIT_ID,
          created_at: '2026-11-18T09:05:00.000Z',
        },
      ],
      founders: [
        {
          userId: ROHIT_ID,
          fullName: 'Rohit Bag',
          email: 'rohit@resolvia.in',
          avatarUrl: null,
          role: 'founder',
        },
      ],
      resourceCategories: [],
    };

    const enriched = enrichInboxWorkspace(workspace);
    expect(enriched[0]?.assignedFounder?.fullName).toBe('Rohit Bag');
    expect(enriched[0]?.hasSafeSourceUrl).toBe(true);
    expect(enriched[1]?.conversions).toHaveLength(2);
    expect(enriched[2]?.hasSafeSourceUrl).toBe(false);

    const counts = computeInboxChipCounts(enriched);
    expect(counts.unprocessed).toBe(1);
    expect(counts.completed).toBe(1);
    expect(counts.archived).toBe(1);
    expect(counts.pending).toBe(0);
    expect(counts.in_progress).toBe(0);
    expect(counts.all).toBe(3);

    expect(filterInboxItems(enriched, 'unprocessed', 'blockedge').map((e) => e.item.id)).toEqual([
      ITEM_1_ID,
    ]);
    expect(filterInboxItems(enriched, 'all', 'nonexistent')).toEqual([]);
  });

  it('builds clean task description from inbox metadata without unsafe URLs', () => {
    const desc = buildTaskDescriptionFromInbox(
      makeInboxRow({
        id: ITEM_1_ID,
        title: 'Sample request',
        content: 'Needs 60s crypto reel sample',
        sender: 'BlockEdge',
        source_type: 'whatsapp',
        source_url: 'https://example.com/ref',
      }),
    );
    expect(desc).toContain('Needs 60s crypto reel sample');
    expect(desc).toContain('Sender: BlockEdge');
    expect(desc).toContain('https://example.com/ref');

    const unsafeDesc = buildTaskDescriptionFromInbox(
      makeInboxRow({
        id: ITEM_2_ID,
        title: 'Bad url',
        source_url: 'javascript:alert(1)',
      }),
    );
    expect(unsafeDesc).not.toContain('javascript:');
  });
});
