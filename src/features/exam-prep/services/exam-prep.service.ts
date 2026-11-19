import { nowIso } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type {
  CreateFormulaFactInput,
  CreateMistakeInput,
  CreateMockTestInput,
  ExamType,
  MistakeStatus,
  SyllabusStatus,
  UpdateDailyLogInput,
} from '@/schemas/exam-prep.schema';

/* ========================================================================== */
/* Domain Types                                                               */
/* ========================================================================== */

export interface ExamMistakeRow {
  id: string;
  organization_id: string;
  user_id: string;
  exam_type: ExamType;
  subject: string;
  book_name: string;
  page_number: string;
  question_number: string;
  topic: string;
  error_type: string;
  description: string;
  my_mistake: string;
  correct_concept: string;
  status: MistakeStatus;
  revision_count: number;
  last_reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExamMockTestRow {
  id: string;
  organization_id: string;
  user_id: string;
  exam_type: ExamType;
  test_name: string;
  test_date: string;
  total_marks: number;
  marks_obtained: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count: number;
  accuracy_percentage: number;
  notes: string | null;
  created_at: string;
}

export interface ExamDailyLogRow {
  id: string;
  organization_id: string;
  user_id: string;
  exam_type: ExamType;
  log_date: string;
  questions_solved: number;
  study_minutes: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExamSyllabusRow {
  id: string;
  organization_id: string;
  user_id: string;
  exam_type: ExamType;
  subject: string;
  chapter_name: string;
  status: SyllabusStatus;
  pyqs_solved: number;
  confidence_level: number; // 1-5
  updated_at: string;
}

export interface ExamFormulaFactRow {
  id: string;
  organization_id: string;
  user_id: string;
  exam_type: ExamType;
  subject: string;
  topic: string;
  title: string;
  content: string;
  high_yield: boolean;
  created_at: string;
}

export interface ExamWorkspaceData {
  mistakes: ExamMistakeRow[];
  mocks: ExamMockTestRow[];
  dailyLogs: ExamDailyLogRow[];
  syllabusProgress: ExamSyllabusRow[];
  formulas: ExamFormulaFactRow[];
}

/* ========================================================================== */
/* Resilient Local Fallback Storage Keys                                      */
/* ========================================================================== */

function storageKey(orgId: string, userId: string, sub: string) {
  return `tm_exam_prep:${orgId}:${userId}:${sub}`;
}

function readLocal<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch {
    return defaultValue;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in storage
  }
}

/* ========================================================================== */
/* Core Data Fetcher                                                          */
/* ========================================================================== */

export async function fetchExamWorkspaceData(params: {
  organizationId: string;
  userId: string;
  examType: ExamType;
}): Promise<ExamWorkspaceData> {
  const { organizationId, userId, examType } = params;

  // Attempt Supabase fetch
  try {
    const [mistakesRes, mocksRes, dailyRes, syllabusRes, formulasRes] = await Promise.all([
      supabase
        .from('exam_mistakes' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('exam_type', examType)
        .order('created_at', { ascending: false }),
      supabase
        .from('exam_mock_tests' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('exam_type', examType)
        .order('test_date', { ascending: false }),
      supabase
        .from('exam_daily_logs' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('exam_type', examType)
        .order('log_date', { ascending: false })
        .limit(30),
      supabase
        .from('exam_syllabus_progress' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('exam_type', examType),
      supabase
        .from('exam_formula_facts' as any)
        .select('*')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('exam_type', examType)
        .order('created_at', { ascending: false }),
    ]);

    if (!mistakesRes.error && !mocksRes.error) {
      return {
        mistakes: (mistakesRes.data ?? []) as unknown as ExamMistakeRow[],
        mocks: (mocksRes.data ?? []) as unknown as ExamMockTestRow[],
        dailyLogs: (dailyRes.data ?? []) as unknown as ExamDailyLogRow[],
        syllabusProgress: (syllabusRes.data ?? []) as unknown as ExamSyllabusRow[],
        formulas: (formulasRes.data ?? []) as unknown as ExamFormulaFactRow[],
      };
    }
  } catch {
    // Fall back seamlessly to local store
  }

  // Local fallback
  return {
    mistakes: readLocal<ExamMistakeRow[]>(storageKey(organizationId, userId, `mistakes_${examType}`), []),
    mocks: readLocal<ExamMockTestRow[]>(storageKey(organizationId, userId, `mocks_${examType}`), []),
    dailyLogs: readLocal<ExamDailyLogRow[]>(storageKey(organizationId, userId, `daily_${examType}`), []),
    syllabusProgress: readLocal<ExamSyllabusRow[]>(storageKey(organizationId, userId, `syllabus_${examType}`), []),
    formulas: readLocal<ExamFormulaFactRow[]>(storageKey(organizationId, userId, `formulas_${examType}`), []),
  };
}

/* ========================================================================== */
/* Mistake Notebook Mutations                                                 */
/* ========================================================================== */

export async function createExamMistake(params: {
  organizationId: string;
  userId: string;
  input: CreateMistakeInput;
}): Promise<ExamMistakeRow> {
  const timestamp = nowIso();
  const id = crypto.randomUUID();

  const row: ExamMistakeRow = {
    id,
    organization_id: params.organizationId,
    user_id: params.userId,
    exam_type: params.input.exam_type,
    subject: params.input.subject,
    book_name: params.input.book_name,
    page_number: params.input.page_number,
    question_number: params.input.question_number,
    topic: params.input.topic,
    error_type: params.input.error_type,
    description: params.input.description,
    my_mistake: params.input.my_mistake,
    correct_concept: params.input.correct_concept,
    status: params.input.status,
    revision_count: 0,
    last_reviewed_at: null,
    created_at: timestamp,
    updated_at: timestamp,
  };

  try {
    const { error } = await supabase.from('exam_mistakes' as any).insert(row);
    if (!error) return row;
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `mistakes_${params.input.exam_type}`);
  const existing = readLocal<ExamMistakeRow[]>(key, []);
  writeLocal(key, [row, ...existing]);
  return row;
}

export async function updateMistakeStatus(params: {
  organizationId: string;
  userId: string;
  examType: ExamType;
  mistakeId: string;
  status: MistakeStatus;
}): Promise<void> {
  const timestamp = nowIso();

  try {
    await supabase
      .from('exam_mistakes' as any)
      .update({
        status: params.status,
        last_reviewed_at: timestamp,
        updated_at: timestamp,
      })
      .eq('id', params.mistakeId)
      .eq('organization_id', params.organizationId);
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `mistakes_${params.examType}`);
  const existing = readLocal<ExamMistakeRow[]>(key, []);
  const updated = existing.map((m) =>
    m.id === params.mistakeId
      ? {
          ...m,
          status: params.status,
          revision_count: m.revision_count + 1,
          last_reviewed_at: timestamp,
          updated_at: timestamp,
        }
      : m,
  );
  writeLocal(key, updated);
}

export async function deleteExamMistake(params: {
  organizationId: string;
  userId: string;
  examType: ExamType;
  mistakeId: string;
}): Promise<void> {
  try {
    await supabase
      .from('exam_mistakes' as any)
      .delete()
      .eq('id', params.mistakeId)
      .eq('organization_id', params.organizationId);
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `mistakes_${params.examType}`);
  const existing = readLocal<ExamMistakeRow[]>(key, []);
  writeLocal(key, existing.filter((m) => m.id !== params.mistakeId));
}

/* ========================================================================== */
/* Mock Tests Mutations                                                       */
/* ========================================================================== */

export async function recordMockTest(params: {
  organizationId: string;
  userId: string;
  input: CreateMockTestInput;
}): Promise<ExamMockTestRow> {
  const id = crypto.randomUUID();
  const timestamp = nowIso();

  const totalAttempted = params.input.correct_count + params.input.incorrect_count;
  const accuracy = totalAttempted > 0 ? (params.input.correct_count / totalAttempted) * 100 : 0;

  const row: ExamMockTestRow = {
    id,
    organization_id: params.organizationId,
    user_id: params.userId,
    exam_type: params.input.exam_type,
    test_name: params.input.test_name,
    test_date: params.input.test_date,
    total_marks: params.input.total_marks,
    marks_obtained: params.input.marks_obtained,
    correct_count: params.input.correct_count,
    incorrect_count: params.input.incorrect_count,
    unattempted_count: params.input.unattempted_count,
    accuracy_percentage: Number(accuracy.toFixed(1)),
    notes: params.input.notes ?? null,
    created_at: timestamp,
  };

  try {
    const { error } = await supabase.from('exam_mock_tests' as any).insert(row);
    if (!error) return row;
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `mocks_${params.input.exam_type}`);
  const existing = readLocal<ExamMockTestRow[]>(key, []);
  writeLocal(key, [row, ...existing]);
  return row;
}

/* ========================================================================== */
/* Daily Target & Streak Mutations                                            */
/* ========================================================================== */

export async function logDailyQuestions(params: {
  organizationId: string;
  userId: string;
  input: UpdateDailyLogInput;
}): Promise<ExamDailyLogRow> {
  const id = crypto.randomUUID();
  const timestamp = nowIso();

  const row: ExamDailyLogRow = {
    id,
    organization_id: params.organizationId,
    user_id: params.userId,
    exam_type: params.input.exam_type,
    log_date: params.input.log_date,
    questions_solved: params.input.questions_solved,
    study_minutes: params.input.study_minutes,
    notes: params.input.notes ?? null,
    created_at: timestamp,
    updated_at: timestamp,
  };

  try {
    const { error } = await supabase.from('exam_daily_logs' as any).insert(row);
    if (!error) return row;
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `daily_${params.input.exam_type}`);
  const existing = readLocal<ExamDailyLogRow[]>(key, []);
  const filtered = existing.filter((d) => d.log_date !== params.input.log_date);
  writeLocal(key, [row, ...filtered]);
  return row;
}

/* ========================================================================== */
/* Syllabus Chapter Status Mutation                                           */
/* ========================================================================== */

export async function updateChapterProgress(params: {
  organizationId: string;
  userId: string;
  examType: ExamType;
  subject: string;
  chapterName: string;
  status: SyllabusStatus;
  pyqsSolved?: number;
}): Promise<void> {
  const timestamp = nowIso();

  try {
    await supabase.from('exam_syllabus_progress' as any).upsert({
      organization_id: params.organizationId,
      user_id: params.userId,
      exam_type: params.examType,
      subject: params.subject,
      chapter_name: params.chapterName,
      status: params.status,
      pyqs_solved: params.pyqsSolved ?? 0,
      updated_at: timestamp,
    });
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `syllabus_${params.examType}`);
  const existing = readLocal<ExamSyllabusRow[]>(key, []);
  const matchIndex = existing.findIndex(
    (s) => s.subject === params.subject && s.chapter_name === params.chapterName,
  );

  if (matchIndex >= 0) {
    existing[matchIndex] = {
      ...existing[matchIndex]!,
      status: params.status,
      pyqs_solved: params.pyqsSolved ?? existing[matchIndex]!.pyqs_solved,
      updated_at: timestamp,
    };
    writeLocal(key, existing);
  } else {
    writeLocal(key, [
      ...existing,
      {
        id: crypto.randomUUID(),
        organization_id: params.organizationId,
        user_id: params.userId,
        exam_type: params.examType,
        subject: params.subject,
        chapter_name: params.chapterName,
        status: params.status,
        pyqs_solved: params.pyqsSolved ?? 0,
        confidence_level: 3,
        updated_at: timestamp,
      },
    ]);
  }
}

/* ========================================================================== */
/* Formula & Facts Mutations                                                  */
/* ========================================================================== */

export async function createFormulaFact(params: {
  organizationId: string;
  userId: string;
  input: CreateFormulaFactInput;
}): Promise<ExamFormulaFactRow> {
  const id = crypto.randomUUID();
  const timestamp = nowIso();

  const row: ExamFormulaFactRow = {
    id,
    organization_id: params.organizationId,
    user_id: params.userId,
    exam_type: params.input.exam_type,
    subject: params.input.subject,
    topic: params.input.topic,
    title: params.input.title,
    content: params.input.content,
    high_yield: params.input.high_yield,
    created_at: timestamp,
  };

  try {
    const { error } = await supabase.from('exam_formula_facts' as any).insert(row);
    if (!error) return row;
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `formulas_${params.input.exam_type}`);
  const existing = readLocal<ExamFormulaFactRow[]>(key, []);
  writeLocal(key, [row, ...existing]);
  return row;
}

export async function deleteFormulaFact(params: {
  organizationId: string;
  userId: string;
  examType: ExamType;
  formulaId: string;
}): Promise<void> {
  try {
    await supabase
      .from('exam_formula_facts' as any)
      .delete()
      .eq('id', params.formulaId)
      .eq('organization_id', params.organizationId);
  } catch {
    // fallback
  }

  const key = storageKey(params.organizationId, params.userId, `formulas_${params.examType}`);
  const existing = readLocal<ExamFormulaFactRow[]>(key, []);
  writeLocal(key, existing.filter((f) => f.id !== params.formulaId));
}
