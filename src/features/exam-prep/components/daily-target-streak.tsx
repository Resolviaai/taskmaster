import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  Target,
  Trophy,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { ExamType, UpdateDailyLogInput } from '@/schemas/exam-prep.schema';
import type { ExamDailyLogRow } from '@/features/exam-prep/services/exam-prep.service';

export interface DailyTargetStreakProps {
  examType: ExamType;
  userName?: string;
  coFounderName: string;
  dailyLogs: ExamDailyLogRow[];
  isSubmitting: boolean;
  onLogQuestions: (input: UpdateDailyLogInput) => Promise<void>;
}

export function DailyTargetStreak({
  examType,
  coFounderName,
  dailyLogs,
  isSubmitting,
  onLogQuestions,
}: DailyTargetStreakProps) {
  const targetQuestions = examType === 'jee' ? 50 : 80;
  const todayStr = new Date().toISOString().split('T')[0] ?? '';

  const todayLog = dailyLogs.find((d) => d.log_date === todayStr);
  const questionsSolvedToday = todayLog?.questions_solved ?? 0;
  const studyMinutesToday = todayLog?.study_minutes ?? 0;

  const [customAdd, setCustomAdd] = React.useState<string>('10');
  const [minutesAdd] = React.useState<string>('45');

  // Compute streak
  const streak = React.useMemo(() => {
    let count = 0;
    const sorted = [...dailyLogs].sort((a, b) => b.log_date.localeCompare(a.log_date));
    for (const log of sorted) {
      if (log.questions_solved > 0) count++;
      else break;
    }
    return count;
  }, [dailyLogs]);

  const progressPct = Math.min(100, Math.round((questionsSolvedToday / targetQuestions) * 100));

  const handleAdd = async (qCount: number, mins: number) => {
    await onLogQuestions({
      exam_type: examType,
      log_date: todayStr,
      questions_solved: questionsSolvedToday + qCount,
      study_minutes: studyMinutesToday + mins,
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Daily Target Progress */}
        <div className="rounded-md bg-card p-4 border border-border space-y-3 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted-foreground flex items-center gap-1.5">
              <Target className="h-4 w-4 text-green-600 dark:text-green-400" />
              Daily Question Target
            </span>
            <span className="text-[11px] font-bold text-foreground">
              {questionsSolvedToday} / {targetQuestions} Qs
            </span>
          </div>

          <div className="h-3 w-full rounded-full bg-secondary overflow-hidden">
            <div
              className={cn(
                'h-full transition-all duration-300',
                progressPct >= 100 ? 'bg-emerald-500' : 'bg-green-600',
              )}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <p className="text-[11px] text-muted-foreground">
            {progressPct >= 100 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Target achieved for today!
              </span>
            ) : (
              `${targetQuestions - questionsSolvedToday} more questions to hit daily target.`
            )}
          </p>
        </div>

        {/* Current Study Streak */}
        <div className="rounded-md bg-card p-4 border border-border space-y-2 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted-foreground flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-orange-500" />
              Study Streak
            </span>
            <span className="text-[11px] font-bold text-orange-500 uppercase tracking-wider">
              Active
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-foreground">{streak}</span>
            <span className="text-sm font-medium text-muted-foreground">days streak</span>
          </div>
          <p className="text-[11px] text-faint">Consistency is key to cracking {examType.toUpperCase()}.</p>
        </div>

        {/* Study Hours Today */}
        <div className="rounded-md bg-card p-4 border border-border space-y-2 shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-500" />
              Focused Study Time
            </span>
            <span className="text-[11px] font-bold text-blue-500">Today</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-foreground">
              {Math.floor(studyMinutesToday / 60)}h {studyMinutesToday % 60}m
            </span>
          </div>
          <p className="text-[11px] text-faint">Total deep work recorded today.</p>
        </div>
      </div>

      {/* Quick Problem Logging Controls */}
      <div className="rounded-md bg-card p-4 border border-border space-y-3">
        <h4 className="text-[13px] font-bold text-foreground">Log Completed Practice Problems</h4>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleAdd(10, 20)}
            className="min-h-[40px]"
          >
            +10 Questions (20m)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleAdd(25, 45)}
            className="min-h-[40px]"
          >
            +25 Questions (45m)
          </Button>
          <Button
            variant="tinted"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleAdd(50, 90)}
            className="min-h-[40px]"
          >
            +50 Questions (90m)
          </Button>

          <div className="flex items-center gap-2 ml-auto">
            <Input
              type="number"
              value={customAdd}
              onChange={(e) => setCustomAdd(e.target.value)}
              className="w-20 h-10 text-center"
              placeholder="Qs"
            />
            <Button
              variant="primary"
              size="sm"
              disabled={isSubmitting || !Number(customAdd)}
              onClick={() => {
                const q = Math.max(1, Number(customAdd) || 0);
                const m = Math.max(0, Number(minutesAdd) || 0);
                void handleAdd(q, m);
              }}
              className="min-h-[40px]"
            >
              Add Custom
            </Button>
          </div>
        </div>
      </div>

      {/* Co-founder Accountability Banner */}
      <div className="rounded-md bg-secondary/60 p-4 border border-border flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-green-900/20 text-green-600 dark:text-green-400 flex items-center justify-center font-bold text-sm">
            {coFounderName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <p className="text-[13px] font-bold text-foreground">
              Co-Founder Accountability: {coFounderName}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {examType === 'railway'
                ? `${coFounderName} is prepping for JEE (target: 50 Qs/day).`
                : `${coFounderName} is prepping for Railway Exam (target: 80 Qs/day).`}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-green-700 dark:text-green-300 rounded-full bg-green-500/10 px-3 py-1">
          <Trophy className="h-3.5 w-3.5" />
          Both founders grinding together
        </span>
      </div>
    </div>
  );
}
