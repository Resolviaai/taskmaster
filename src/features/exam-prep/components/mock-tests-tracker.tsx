import * as React from 'react';
import { FileText, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ExamType } from '@/schemas/exam-prep.schema';
import type { ExamMockTestRow } from '@/features/exam-prep/services/exam-prep.service';

export interface MockTestsTrackerProps {
  examType: ExamType;
  mocks: ExamMockTestRow[];
  onOpenAdd: () => void;
}

export function MockTestsTracker({ examType, mocks, onOpenAdd }: MockTestsTrackerProps) {
  const stats = React.useMemo(() => {
    if (mocks.length === 0) {
      return { totalTests: 0, avgScore: 0, bestScore: 0, avgAccuracy: 0 };
    }
    const totalScore = mocks.reduce((acc, m) => acc + m.marks_obtained, 0);
    const best = Math.max(...mocks.map((m) => m.marks_obtained));
    const totalAccuracy = mocks.reduce((acc, m) => acc + m.accuracy_percentage, 0);

    return {
      totalTests: mocks.length,
      avgScore: Number((totalScore / mocks.length).toFixed(1)),
      bestScore: best,
      avgAccuracy: Number((totalAccuracy / mocks.length).toFixed(1)),
    };
  }, [mocks]);

  return (
    <div className="space-y-4">
      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-md bg-card p-3.5 border border-border">
          <p className="text-[12px] font-medium text-muted-foreground">Mocks Taken</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {stats.totalTests}
          </p>
        </div>
        <div className="rounded-md bg-card p-3.5 border border-border">
          <p className="text-[12px] font-medium text-muted-foreground">Average Score</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {stats.avgScore}
          </p>
        </div>
        <div className="rounded-md bg-emerald-500/10 p-3.5 border border-emerald-500/20">
          <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
            Highest Score
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-300">
            {stats.bestScore}
          </p>
        </div>
        <div className="rounded-md bg-blue-500/10 p-3.5 border border-blue-500/20">
          <p className="text-[12px] font-semibold text-blue-700 dark:text-blue-400">
            Average Accuracy
          </p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-300">
            {stats.avgAccuracy}%
          </p>
        </div>
      </div>

      {/* Control bar */}
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-bold text-foreground">
          {examType === 'jee' ? 'JEE Mock Papers & Tests' : 'Railway Mock Papers & Tests'}
        </h3>
        <Button variant="primary" size="sm" onClick={onOpenAdd} className="min-h-[40px]">
          <Plus className="h-4 w-4" />
          <span>Log Mock Test</span>
        </Button>
      </div>

      {/* Mock Tests List */}
      {mocks.length === 0 ? (
        <div className="rounded-md border border-dashed border-border p-8 text-center bg-card/50">
          <FileText className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h4 className="mt-2 text-[14px] font-semibold text-foreground">No mock tests recorded yet</h4>
          <p className="mt-1 text-[12px] text-muted-foreground max-w-sm mx-auto">
            Take a sectional or full syllabus test and log your performance to track accuracy and negative marking.
          </p>
          <Button variant="tinted" size="sm" onClick={onOpenAdd} className="mt-4">
            <Plus className="h-4 w-4" />
            <span>Record First Mock</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {mocks.map((test) => {
            const scorePct = Math.round((test.marks_obtained / test.total_marks) * 100);
            return (
              <div
                key={test.id}
                className="rounded-md bg-card p-4 border border-border shadow-card space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-[14px] font-bold text-foreground">{test.test_name}</h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Date: {test.test_date}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-[16px] font-extrabold text-foreground tabular-nums">
                      {test.marks_obtained}{' '}
                      <span className="text-[12px] font-normal text-muted-foreground">
                        / {test.total_marks}
                      </span>
                    </p>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
                        scorePct >= 70
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : scorePct >= 50
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
                      )}
                    >
                      {scorePct}% score
                    </span>
                  </div>
                </div>

                {/* Score & accuracy metrics */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 rounded bg-secondary/50 p-2.5 text-[12px]">
                  <div>
                    <span className="text-faint text-[11px]">Correct:</span>
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                      +{test.correct_count} Qs
                    </p>
                  </div>
                  <div>
                    <span className="text-faint text-[11px]">Incorrect:</span>
                    <p className="font-bold text-rose-500">-{test.incorrect_count} Qs</p>
                  </div>
                  <div>
                    <span className="text-faint text-[11px]">Unattempted:</span>
                    <p className="font-bold text-muted-foreground">{test.unattempted_count} Qs</p>
                  </div>
                  <div>
                    <span className="text-faint text-[11px]">Accuracy:</span>
                    <p className="font-bold text-blue-600 dark:text-blue-400">
                      {test.accuracy_percentage}%
                    </p>
                  </div>
                </div>

                {test.notes ? (
                  <p className="text-[12px] text-muted-foreground italic border-l-2 border-green-600 pl-2.5">
                    "{test.notes}"
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
