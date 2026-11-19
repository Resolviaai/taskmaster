import * as React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { ExamType, MistakeStatus } from '@/schemas/exam-prep.schema';
import type { ExamMistakeRow } from '@/features/exam-prep/services/exam-prep.service';

export interface MistakesNotebookProps {
  examType: ExamType;
  mistakes: ExamMistakeRow[];
  isUpdating: boolean;
  onOpenAdd: () => void;
  onUpdateStatus: (mistakeId: string, status: MistakeStatus) => void;
  onDelete: (mistakeId: string) => void;
}

const ERROR_TYPE_TAGS: Record<string, { label: string; tone: string }> = {
  calculation: { label: 'Calculation Error', tone: 'text-amber-500 bg-amber-500/10' },
  conceptual: { label: 'Conceptual Gap', tone: 'text-rose-500 bg-rose-500/10' },
  formula: { label: 'Formula Forgotten', tone: 'text-blue-500 bg-blue-500/10' },
  misread: { label: 'Misread Question', tone: 'text-purple-500 bg-purple-500/10' },
  time_rush: { label: 'Time Rush / Panic', tone: 'text-orange-500 bg-orange-500/10' },
  other: { label: 'Other', tone: 'text-muted-foreground bg-secondary' },
};

export function MistakesNotebook({
  examType,
  mistakes,
  isUpdating,
  onOpenAdd,
  onUpdateStatus,
  onDelete,
}: MistakesNotebookProps) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [subjectFilter, setSubjectFilter] = React.useState<string>('all');

  const uniqueSubjects = React.useMemo(() => {
    return Array.from(new Set(mistakes.map((m) => m.subject))).filter(Boolean);
  }, [mistakes]);

  const filtered = React.useMemo(() => {
    return mistakes.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (subjectFilter !== 'all' && m.subject !== subjectFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matches =
          m.book_name.toLowerCase().includes(q) ||
          m.topic.toLowerCase().includes(q) ||
          m.page_number.toLowerCase().includes(q) ||
          m.question_number.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.my_mistake.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [mistakes, statusFilter, subjectFilter, search]);

  const counts = React.useMemo(() => {
    const needsRev = mistakes.filter((m) => m.status === 'needs_revision').length;
    const practiced = mistakes.filter((m) => m.status === 'practiced_once').length;
    const mastered = mistakes.filter((m) => m.status === 'mastered').length;
    return { total: mistakes.length, needsRev, practiced, mastered };
  }, [mistakes]);

  return (
    <div className="space-y-4">
      {/* Top Banner & KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md bg-card p-3.5 border border-border/70 dark:border-white/10 shadow-card">
          <p className="text-[12px] font-medium text-muted-foreground">Total Logged</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">{counts.total}</p>
        </div>
        <div className="rounded-md bg-amber-500/10 p-3.5 border border-amber-500/20">
          <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-400">Needs Revision</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-amber-600 dark:text-amber-300">
            {counts.needsRev}
          </p>
        </div>
        <div className="rounded-md bg-blue-500/10 p-3.5 border border-blue-500/20">
          <p className="text-[12px] font-semibold text-blue-700 dark:text-blue-400">Practiced Once</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-blue-600 dark:text-blue-300">
            {counts.practiced}
          </p>
        </div>
        <div className="rounded-md bg-emerald-500/10 p-3.5 border border-emerald-500/20">
          <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">Mastered</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-300">
            {counts.mastered}
          </p>
        </div>
      </div>

      {/* Control bar: search, filters & Log button */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by book, pg #, topic..."
              className="pl-9 h-10"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-sm border border-input bg-card px-3 text-[12px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Statuses ({counts.total})</option>
            <option value="needs_revision">Needs Revision ({counts.needsRev})</option>
            <option value="practiced_once">Practiced Once ({counts.practiced})</option>
            <option value="mastered">Mastered ({counts.mastered})</option>
          </select>

          {uniqueSubjects.length > 1 ? (
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="h-10 rounded-sm border border-input bg-card px-3 text-[12px] font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Subjects</option>
              {uniqueSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <Button variant="primary" size="sm" onClick={onOpenAdd} className="min-h-[40px] shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Log {examType === 'jee' ? 'JEE' : 'Railway'} Mistake</span>
        </Button>
      </div>

      {/* Mistake Entries List */}
      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center bg-card/50">
          <BookOpen className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h3 className="mt-2 text-[14px] font-semibold text-foreground">
            {search || statusFilter !== 'all'
              ? 'No mistakes match your filter'
              : 'Mistakes Notebook is currently empty'}
          </h3>
          <p className="mt-1 text-[12px] text-muted-foreground max-w-sm mx-auto">
            {search || statusFilter !== 'all'
              ? 'Try resetting the search filter or subject.'
              : 'Every mistake you record with its book and page number is one step closer to 100% accuracy in the exam.'}
          </p>
          {!search && statusFilter === 'all' ? (
            <Button variant="tinted" size="sm" onClick={onOpenAdd} className="mt-4">
              <Plus className="h-4 w-4" />
              <span>Log First Mistake</span>
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const errTag = ERROR_TYPE_TAGS[item.error_type] ?? ERROR_TYPE_TAGS.other!;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-md bg-card p-4 border border-border/70 dark:border-white/10 shadow-card hover:shadow-float transition-all space-y-3"
              >
                <div className="space-y-2">
                  {/* Book & coordinates header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-primary tracking-wide">
                          {item.subject}
                        </span>
                        <span className="text-faint">•</span>
                        <span className="text-[12px] font-semibold text-foreground truncate max-w-[200px]">
                          {item.topic}
                        </span>
                      </div>
                      <h4 className="mt-1 text-[13px] font-bold text-foreground">
                        {item.book_name} —{' '}
                        <span className="text-amber-600 dark:text-amber-400 font-mono">
                          Pg. {item.page_number}
                        </span>{' '}
                        <span className="font-mono">({item.question_number})</span>
                      </h4>
                    </div>

                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        errTag.tone,
                      )}
                    >
                      {errTag.label}
                    </span>
                  </div>

                  {/* Question description */}
                  <div className="text-[12px] text-muted-foreground line-clamp-2 bg-secondary/50 rounded p-2">
                    <span className="font-semibold text-foreground">Q: </span>
                    {item.description}
                  </div>

                  {/* Red/Green side-by-side what went wrong vs solution */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[12px]">
                    <div className="rounded bg-rose-500/10 p-2.5 border border-rose-500/20">
                      <p className="font-bold text-rose-500 text-[11px]">My Mistake:</p>
                      <p className="mt-0.5 text-muted-foreground leading-relaxed whitespace-pre-wrap">
                        {item.my_mistake}
                      </p>
                    </div>
                    <div className="rounded bg-emerald-500/10 p-2.5 border border-emerald-500/20">
                      <p className="font-bold text-emerald-600 dark:text-emerald-400 text-[11px]">
                        Correct Approach:
                      </p>
                      <p className="mt-0.5 text-muted-foreground leading-relaxed whitespace-pre-wrap">
                        {item.correct_concept}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Footer status controls */}
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-[12px]">
                  <div className="flex items-center gap-1.5">
                    <span className="text-muted-foreground text-[11px]">Status:</span>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => {
                        const nextStatus: MistakeStatus =
                          item.status === 'needs_revision'
                            ? 'practiced_once'
                            : item.status === 'practiced_once'
                              ? 'mastered'
                              : 'needs_revision';
                        onUpdateStatus(item.id, nextStatus);
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        item.status === 'needs_revision' &&
                          'bg-amber-500/20 text-amber-700 dark:text-amber-300 hover:bg-amber-500/30',
                        item.status === 'practiced_once' &&
                          'bg-blue-500/20 text-blue-700 dark:text-blue-300 hover:bg-blue-500/30',
                        item.status === 'mastered' &&
                          'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30',
                      )}
                    >
                      {item.status === 'mastered' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <RefreshCw className="h-3 w-3" />
                      )}
                      <span>
                        {item.status === 'needs_revision'
                          ? 'Needs Revision'
                          : item.status === 'practiced_once'
                            ? 'Practiced Once'
                            : 'Mastered'}
                      </span>
                    </button>
                    {item.revision_count > 0 ? (
                      <span className="text-[10px] text-faint">
                        ({item.revision_count} rev.)
                      </span>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    aria-label="Delete entry"
                    title="Remove from notebook"
                    disabled={isUpdating}
                    onClick={() => onDelete(item.id)}
                    className="p-1 rounded text-muted-foreground hover:text-rose-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
