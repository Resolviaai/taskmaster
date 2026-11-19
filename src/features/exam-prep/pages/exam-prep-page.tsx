import * as React from 'react';
import {
  BookOpen,
  FileText,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';

import { PageHeader } from '@/components/common';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import type { ExamType } from '@/schemas/exam-prep.schema';
import {
  useCreateFormulaFact,
  useCreateMistake,
  useDeleteFormulaFact,
  useDeleteMistake,
  useExamWorkspace,
  useLogDailyQuestions,
  useRecordMockTest,
  useUpdateChapterProgress,
  useUpdateMistakeStatus,
} from '@/features/exam-prep/hooks/use-exam-prep';
import { AddFormulaSheet } from '@/features/exam-prep/components/add-formula-sheet';
import { AddMistakeSheet } from '@/features/exam-prep/components/add-mistake-sheet';
import { AddMockTestSheet } from '@/features/exam-prep/components/add-mock-test-sheet';
import { DailyTargetStreak } from '@/features/exam-prep/components/daily-target-streak';
import { FormulaVault } from '@/features/exam-prep/components/formula-vault';
import { MistakesNotebook } from '@/features/exam-prep/components/mistakes-notebook';
import { MockTestsTracker } from '@/features/exam-prep/components/mock-tests-tracker';
import { SyllabusMatrix } from '@/features/exam-prep/components/syllabus-matrix';

type ExamTab = 'mistakes' | 'daily' | 'mocks' | 'syllabus' | 'formulas';

export function ExamPrepPage() {
  const { organization, user, profile } = useSession();
  const organizationId = organization?.id;
  const userId = user?.id;
  const userEmail = user?.email?.toLowerCase() ?? '';
  const userName = profile?.full_name ?? user?.email ?? 'Founder';

  // Role-based personalized default:
  // Rohit -> Railway Exam
  // Aadarsh -> JEE (Main & Advanced)
  const isAadarsh =
    userEmail.includes('aakash') ||
    userEmail.includes('adarsh') ||
    userName.toLowerCase().includes('aadarsh') ||
    userName.toLowerCase().includes('adarsh');

  const defaultExam: ExamType = isAadarsh ? 'jee' : 'railway';
  const [examType, setExamType] = React.useState<ExamType>(defaultExam);
  const [activeTab, setActiveTab] = React.useState<ExamTab>('mistakes');

  // Modals state
  const [addMistakeOpen, setAddMistakeOpen] = React.useState(false);
  const [addMockOpen, setAddMockOpen] = React.useState(false);
  const [addFormulaOpen, setAddFormulaOpen] = React.useState(false);

  // Queries & Mutations
  const workspaceQuery = useExamWorkspace(organizationId, userId, examType);
  const createMistakeMutation = useCreateMistake(organizationId, userId);
  const updateMistakeMutation = useUpdateMistakeStatus(organizationId, userId, examType);
  const deleteMistakeMutation = useDeleteMistake(organizationId, userId, examType);
  const recordMockMutation = useRecordMockTest(organizationId, userId);
  const logDailyMutation = useLogDailyQuestions(organizationId, userId);
  const updateChapterMutation = useUpdateChapterProgress(organizationId, userId, examType);
  const createFormulaMutation = useCreateFormulaFact(organizationId, userId);
  const deleteFormulaMutation = useDeleteFormulaFact(organizationId, userId, examType);

  const data = workspaceQuery.data ?? {
    mistakes: [],
    mocks: [],
    dailyLogs: [],
    syllabusProgress: [],
    formulas: [],
  };

  const coFounderName = isAadarsh ? 'Rohit' : 'Aadarsh';

  return (
    <div className="space-y-5">
      {/* Page Header with personalized exam track switch */}
      <PageHeader
        title={examType === 'jee' ? 'JEE Preparation Hub' : 'Railway Exam Hub'}
        subtitle={
          examType === 'jee'
            ? 'Personalized for Aadarsh • Physics, Chemistry & Math with Mistakes Log & Chapter Mastery.'
            : 'Personalized for Rohit • Quantitative, Reasoning, General Science & GK with Mistakes Log.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Exam Track Switcher */}
            <div className="inline-flex rounded-full bg-secondary p-1 border border-border">
              <button
                type="button"
                onClick={() => setExamType('railway')}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  examType === 'railway'
                    ? 'bg-green-900 text-white dark:bg-green-700 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Railway Track (Rohit)
              </button>
              <button
                type="button"
                onClick={() => setExamType('jee')}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors',
                  examType === 'jee'
                    ? 'bg-green-900 text-white dark:bg-green-700 shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                JEE Track (Aadarsh)
              </button>
            </div>
          </div>
        }
      />

      {/* Navigation Tabs */}
      <div className="flex overflow-x-auto gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('mistakes')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors shrink-0',
            activeTab === 'mistakes'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <BookOpen className="h-4 w-4" />
          <span>Mistakes Notebook</span>
          {data.mistakes.length > 0 ? (
            <span className="rounded-full bg-black/20 dark:bg-white/20 px-2 py-0.5 text-[10px] tabular-nums">
              {data.mistakes.length}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('daily')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors shrink-0',
            activeTab === 'daily'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <Target className="h-4 w-4" />
          <span>Daily Target & Streak</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('mocks')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors shrink-0',
            activeTab === 'mocks'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <FileText className="h-4 w-4" />
          <span>Mock Tests</span>
          {data.mocks.length > 0 ? (
            <span className="rounded-full bg-black/20 dark:bg-white/20 px-2 py-0.5 text-[10px] tabular-nums">
              {data.mocks.length}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('syllabus')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors shrink-0',
            activeTab === 'syllabus'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <Trophy className="h-4 w-4" />
          <span>Syllabus Matrix</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('formulas')}
          className={cn(
            'inline-flex min-h-[42px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors shrink-0',
            activeTab === 'formulas'
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'bg-secondary text-muted-foreground hover:bg-accent hover:text-foreground',
          )}
        >
          <Sparkles className="h-4 w-4" />
          <span>Formula & Facts Vault</span>
          {data.formulas.length > 0 ? (
            <span className="rounded-full bg-black/20 dark:bg-white/20 px-2 py-0.5 text-[10px] tabular-nums">
              {data.formulas.length}
            </span>
          ) : null}
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'mistakes' ? (
        <MistakesNotebook
          examType={examType}
          mistakes={data.mistakes}
          isUpdating={updateMistakeMutation.isPending || deleteMistakeMutation.isPending}
          onOpenAdd={() => setAddMistakeOpen(true)}
          onUpdateStatus={(mistakeId, status) => {
            updateMistakeMutation.mutate({ mistakeId, status });
          }}
          onDelete={(mistakeId) => {
            deleteMistakeMutation.mutate(mistakeId);
          }}
        />
      ) : null}

      {activeTab === 'daily' ? (
        <DailyTargetStreak
          examType={examType}
          userName={userName}
          coFounderName={coFounderName}
          dailyLogs={data.dailyLogs}
          isSubmitting={logDailyMutation.isPending}
          onLogQuestions={async (input) => {
            await logDailyMutation.mutateAsync(input);
          }}
        />
      ) : null}

      {activeTab === 'mocks' ? (
        <MockTestsTracker
          examType={examType}
          mocks={data.mocks}
          onOpenAdd={() => setAddMockOpen(true)}
        />
      ) : null}

      {activeTab === 'syllabus' ? (
        <SyllabusMatrix
          examType={examType}
          syllabusProgress={data.syllabusProgress}
          onUpdateChapter={(subject, chapterName, status) => {
            updateChapterMutation.mutate({ subject, chapterName, status });
          }}
        />
      ) : null}

      {activeTab === 'formulas' ? (
        <FormulaVault
          examType={examType}
          formulas={data.formulas}
          onOpenAdd={() => setAddFormulaOpen(true)}
          onDelete={(formulaId) => {
            deleteFormulaMutation.mutate(formulaId);
          }}
        />
      ) : null}

      {/* Modals */}
      <AddMistakeSheet
        open={addMistakeOpen}
        onClose={() => setAddMistakeOpen(false)}
        examType={examType}
        isSubmitting={createMistakeMutation.isPending}
        onSubmit={async (input) => {
          await createMistakeMutation.mutateAsync(input);
        }}
      />

      <AddMockTestSheet
        open={addMockOpen}
        onClose={() => setAddMockOpen(false)}
        examType={examType}
        isSubmitting={recordMockMutation.isPending}
        onSubmit={async (input) => {
          await recordMockMutation.mutateAsync(input);
        }}
      />

      <AddFormulaSheet
        open={addFormulaOpen}
        onClose={() => setAddFormulaOpen(false)}
        examType={examType}
        isSubmitting={createFormulaMutation.isPending}
        onSubmit={async (input) => {
          await createFormulaMutation.mutateAsync(input);
        }}
      />
    </div>
  );
}

export default ExamPrepPage;
