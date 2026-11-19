import * as React from 'react';
import {
  BookOpen,
  FileText,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';

import { PageHeader, SegmentedTabs, type SegmentedTabItem } from '@/components/common';
import { useSession } from '@/hooks/use-session';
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

  const examTrackTabs: readonly SegmentedTabItem<ExamType>[] = React.useMemo(
    () => [
      { value: 'railway', label: 'Railway Track (Rohit)' },
      { value: 'jee', label: 'JEE Track (Aadarsh)' },
    ],
    [],
  );

  const navTabs: readonly SegmentedTabItem<ExamTab>[] = React.useMemo(
    () => [
      { value: 'mistakes', label: 'Mistakes Notebook', icon: BookOpen, count: data.mistakes.length },
      { value: 'daily', label: 'Daily Target & Streak', icon: Target },
      { value: 'mocks', label: 'Mock Tests', icon: FileText, count: data.mocks.length },
      { value: 'syllabus', label: 'Syllabus Matrix', icon: Trophy },
      { value: 'formulas', label: 'Formula & Facts Vault', icon: Sparkles, count: data.formulas.length },
    ],
    [data.mistakes.length, data.mocks.length, data.formulas.length],
  );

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
          <SegmentedTabs
            tabs={examTrackTabs}
            value={examType}
            onChange={setExamType}
            ariaLabel="Switch exam track"
          />
        }
      />

      {/* Navigation Tabs */}
      <SegmentedTabs
        tabs={navTabs}
        value={activeTab}
        onChange={setActiveTab}
        ariaLabel="Exam preparation sections"
      />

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
