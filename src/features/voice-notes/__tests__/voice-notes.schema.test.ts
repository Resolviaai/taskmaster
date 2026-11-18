import { describe, expect, it } from 'vitest';

import {
  convertVoiceNoteToTaskSchema,
  createVoiceNoteMetadataSchema,
  updateVoiceNoteSchema,
  validateVoiceNoteFile,
} from '@/schemas/voice-notes.schema';
import {
  buildTaskDescriptionFromVoiceNote,
  computeVoiceNoteChipCounts,
  enrichVoiceNotes,
  filterVoiceNotes,
  formatAudioDuration,
  formatAudioFileSize,
} from '@/features/voice-notes/utils/voice-notes-helpers';
import type {
  VoiceNoteRow,
  VoiceNotesWorkspaceData,
} from '@/services/voice-notes.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';
const ROHIT_ID = '22222222-2222-4222-8222-222222222222';
const ADARSH_ID = '33333333-3333-4333-8333-333333333333';
const NOTE_1_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOTE_2_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOTE_3_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

describe('voice-notes audio file validation & schemas', () => {
  it('accepts valid audio MIME types (including codec suffix) within 25 MB limit', () => {
    expect(
      validateVoiceNoteFile({
        name: 'memo.webm',
        size: 1_500_000,
        type: 'audio/webm;codecs=opus',
      }).valid,
    ).toBe(true);

    expect(
      validateVoiceNoteFile({
        name: 'recap.mp3',
        size: 3_000_000,
        type: 'audio/mpeg',
      }).valid,
    ).toBe(true);
  });

  it('rejects empty files, >25 MB files, and non-audio MIME types', () => {
    const empty = validateVoiceNoteFile({ name: 'empty.webm', size: 0, type: 'audio/webm' });
    expect(empty.valid).toBe(false);

    const tooLarge = validateVoiceNoteFile({
      name: 'huge.mp3',
      size: 27_000_000,
      type: 'audio/mpeg',
    });
    expect(tooLarge.valid).toBe(false);

    const wrongType = validateVoiceNoteFile({
      name: 'script.js',
      size: 2048,
      type: 'application/javascript',
    });
    expect(wrongType.valid).toBe(false);
  });

  it('validates voice note metadata, update, and convert-to-task schemas', () => {
    const meta = createVoiceNoteMetadataSchema.parse({
      title: '  Client call recap  ',
      description: 'Promised sample cut by tomorrow',
      duration_seconds: 94.5,
    });
    expect(meta.title).toBe('Client call recap');
    expect(meta.duration_seconds).toBe('94.50');

    expect(createVoiceNoteMetadataSchema.safeParse({ title: '  ' }).success).toBe(false);
    expect(updateVoiceNoteSchema.safeParse({ status: 'archived' }).success).toBe(true);

    const conv = convertVoiceNoteToTaskSchema.safeParse({
      voice_note_id: NOTE_1_ID,
      title: 'Deliver BlockEdge sample cut',
      priority: 'high',
      assignee_ids: [ROHIT_ID],
      is_promised_commitment: true,
    });
    expect(conv.success).toBe(true);
  });
});

function makeNoteRow(overrides: Partial<VoiceNoteRow> & { id: string }): VoiceNoteRow {
  return {
    organization_id: ORG_ID,
    title: 'Client recap',
    description: null,
    storage_path: `${ORG_ID}/memos/file.webm`,
    file_name: 'file.webm',
    file_type: 'audio/webm',
    file_size: 1_200_000,
    duration_seconds: '75.00',
    status: 'uploaded',
    recorded_by: ADARSH_ID,
    created_at: '2026-11-18T08:00:00.000Z',
    updated_at: '2026-11-18T08:00:00.000Z',
    ...overrides,
  };
}

describe('voice-notes helpers: formatting, listener statuses & filtering', () => {
  it('formats durations and file sizes accurately', () => {
    expect(formatAudioDuration(45)).toBe('0:45');
    expect(formatAudioDuration('125.40')).toBe('2:05');
    expect(formatAudioDuration(3665)).toBe('1:01:05');
    expect(formatAudioDuration(null)).toBeNull();
    expect(formatAudioDuration(0)).toBeNull();

    expect(formatAudioFileSize(512)).toBe('512 B');
    expect(formatAudioFileSize(4096)).toBe('4 KB');
    expect(formatAudioFileSize(2_621_440)).toBe('2.5 MB');
    expect(formatAudioFileSize(null)).toBeNull();
  });

  it('tracks listened/unlistened status per founder and computes chip counts', () => {
    const workspace: VoiceNotesWorkspaceData = {
      notes: [
        // Recorded by Adarsh; Rohit has NOT listened yet
        makeNoteRow({
          id: NOTE_1_ID,
          title: 'BlockEdge pricing feedback',
          recorded_by: ADARSH_ID,
          status: 'uploaded',
        }),
        // Recorded by Adarsh; Rohit HAS listened
        makeNoteRow({
          id: NOTE_2_ID,
          title: 'Editor QA update',
          recorded_by: ADARSH_ID,
          status: 'uploaded',
        }),
        // Archived memo
        makeNoteRow({
          id: NOTE_3_ID,
          title: 'Old October memo',
          recorded_by: ROHIT_ID,
          status: 'archived',
        }),
      ],
      listeners: [
        {
          id: 'l-1',
          organization_id: ORG_ID,
          voice_note_id: NOTE_2_ID,
          user_id: ROHIT_ID,
          listened_at: '2026-11-18T09:00:00.000Z',
          completed: true,
          created_at: '2026-11-18T09:00:00.000Z',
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
        {
          userId: ADARSH_ID,
          fullName: 'Adarsh Singh Chauhan',
          email: 'adarsh@resolvia.in',
          avatarUrl: null,
          role: 'founder',
        },
      ],
    };

    const enriched = enrichVoiceNotes(workspace, ROHIT_ID);
    const note1 = enriched.find((e) => e.note.id === NOTE_1_ID)!;
    const note2 = enriched.find((e) => e.note.id === NOTE_2_ID)!;

    expect(note1.isListenedByCurrentUser).toBe(false);
    expect(note2.isListenedByCurrentUser).toBe(true);
    expect(note2.isCompletedByCurrentUser).toBe(true);
    expect(note2.listenerStatuses.find((s) => s.founder.userId === ROHIT_ID)?.completed).toBe(true);
    expect(note2.listenerStatuses.find((s) => s.founder.userId === ADARSH_ID)?.listened).toBe(false);

    const counts = computeVoiceNoteChipCounts(enriched);
    expect(counts.all).toBe(2); // excludes archived
    expect(counts.unlistened).toBe(1); // NOTE_1
    expect(counts.uploaded).toBe(2);
    expect(counts.archived).toBe(1); // NOTE_3

    expect(filterVoiceNotes(enriched, 'unlistened', '').map((e) => e.note.id)).toEqual([
      NOTE_1_ID,
    ]);
    expect(filterVoiceNotes(enriched, 'all', 'blockedge').map((e) => e.note.id)).toEqual([
      NOTE_1_ID,
    ]);
    expect(filterVoiceNotes(enriched, 'archived', '').map((e) => e.note.id)).toEqual([
      NOTE_3_ID,
    ]);
  });

  it('builds a clean task description from voice note metadata', () => {
    const desc = buildTaskDescriptionFromVoiceNote(
      makeNoteRow({
        id: NOTE_1_ID,
        description: 'Client needs sample by Friday',
        duration_seconds: '130.00',
      }),
      'Adarsh Singh Chauhan',
    );
    expect(desc).toContain('Client needs sample by Friday');
    expect(desc).toContain('Adarsh Singh Chauhan');
    expect(desc).toContain('2:10');
  });
});
