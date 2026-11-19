import * as React from 'react';
import { CheckCircle2, Circle, Trophy } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  JEE_SUBJECTS_CHAPTERS,
  RAILWAY_SUBJECTS_CHAPTERS,
  type ExamType,
  type SyllabusStatus,
} from '@/schemas/exam-prep.schema';
import type { ExamSyllabusRow } from '@/features/exam-prep/services/exam-prep.service';

export interface SyllabusMatrixProps {
  examType: ExamType;
  syllabusProgress: ExamSyllabusRow[];
  onUpdateChapter: (subject: string, chapterName: string, status: SyllabusStatus) => void;
}

const STATUS_ORDER: SyllabusStatus[] = [
  'not_started',
  'theory_done',
  'practice_done',
  'pyq_done',
  'mastered',
];

const STATUS_LABELS: Record<SyllabusStatus, { label: string; tone: string }> = {
  not_started: { label: 'Not Started', tone: 'text-muted-foreground bg-secondary' },
  theory_done: { label: 'Theory Done', tone: 'text-amber-600 bg-amber-500/10' },
  practice_done: { label: 'Practice Done', tone: 'text-blue-600 bg-blue-500/10' },
  pyq_done: { label: 'PYQs Solved', tone: 'text-purple-600 bg-purple-500/10' },
  mastered: { label: 'Mastered', tone: 'text-emerald-600 bg-emerald-500/10' },
};

export function SyllabusMatrix({
  examType,
  syllabusProgress,
  onUpdateChapter,
}: SyllabusMatrixProps) {
  const subjectsChapters = examType === 'jee' ? JEE_SUBJECTS_CHAPTERS : RAILWAY_SUBJECTS_CHAPTERS;
  const [selectedSubject, setSelectedSubject] = React.useState(subjectsChapters[0]?.subject ?? '');

  const activeGroup = subjectsChapters.find((s) => s.subject === selectedSubject) ?? subjectsChapters[0];

  const getStatus = (subj: string, chName: string): SyllabusStatus => {
    const found = syllabusProgress.find((p) => p.subject === subj && p.chapter_name === chName);
    return found?.status ?? 'not_started';
  };

  const nextStatus = (curr: SyllabusStatus): SyllabusStatus => {
    const idx = STATUS_ORDER.indexOf(curr);
    return STATUS_ORDER[(idx + 1) % STATUS_ORDER.length] ?? 'not_started';
  };

  // Compute overall progress
  const totalChapters = React.useMemo(() => {
    return subjectsChapters.reduce((acc, s) => acc + s.chapters.length, 0);
  }, [subjectsChapters]);

  const completedChapters = React.useMemo(() => {
    return syllabusProgress.filter((p) => p.status === 'pyq_done' || p.status === 'mastered').length;
  }, [syllabusProgress]);

  const overallPct = totalChapters > 0 ? Math.round((completedChapters / totalChapters) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Overall Syllabus Progress Bar */}
      <div className="rounded-md bg-card p-4 border border-border space-y-2 shadow-card">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-bold text-foreground flex items-center gap-2">
            <Trophy className="h-4 w-4 text-green-600 dark:text-green-400" />
            Overall {examType === 'jee' ? 'JEE' : 'Railway'} Syllabus Mastery
          </span>
          <span className="font-extrabold text-foreground tabular-nums">
            {completedChapters} / {totalChapters} Chapters ({overallPct}%)
          </span>
        </div>
        <div className="h-3 w-full rounded-full bg-secondary overflow-hidden">
          <div
            className="h-full bg-green-600 transition-all duration-300"
            style={{ width: `${overallPct}%` }}
          />
        </div>
      </div>

      {/* Subject Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
        {subjectsChapters.map((s) => {
          const countInSubj = s.chapters.length;
          const doneInSubj = s.chapters.filter((ch) => {
            const st = getStatus(s.subject, ch);
            return st === 'pyq_done' || st === 'mastered';
          }).length;
          const isSelected = selectedSubject === s.subject;

          return (
            <button
              key={s.subject}
              type="button"
              onClick={() => setSelectedSubject(s.subject)}
              className={cn(
                'inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                isSelected
                  ? 'bg-green-900 text-white dark:bg-green-700'
                  : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <span>{s.subject}</span>
              <span className="text-[10px] opacity-75 tabular-nums">
                ({doneInSubj}/{countInSubj})
              </span>
            </button>
          );
        })}
      </div>

      {/* Chapters Checklist */}
      <div className="space-y-2">
        {activeGroup?.chapters.map((chapterName, idx) => {
          const status = getStatus(activeGroup.subject, chapterName);
          const meta = STATUS_LABELS[status];

          return (
            <div
              key={chapterName}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-card p-3 border border-border shadow-card hover:border-green-500/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-[11px] font-bold text-faint tabular-nums w-6">
                  {(idx + 1).toString().padStart(2, '0')}.
                </span>
                <span className="text-[13px] font-medium text-foreground truncate">
                  {chapterName}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  title="Click to cycle status: Not Started -> Theory -> Practice -> PYQs -> Mastered"
                  onClick={() =>
                    onUpdateChapter(activeGroup.subject, chapterName, nextStatus(status))
                  }
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95',
                    meta.tone,
                  )}
                >
                  {status === 'mastered' ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <Circle className="h-3.5 w-3.5" />
                  )}
                  <span>{meta.label}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
