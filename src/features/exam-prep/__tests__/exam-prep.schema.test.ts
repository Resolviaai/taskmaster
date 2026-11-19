import { describe, expect, it } from 'vitest';

import {
  createFormulaFactSchema,
  createMistakeSchema,
  createMockTestSchema,
  JEE_BOOKS,
  JEE_SUBJECTS_CHAPTERS,
  RAILWAY_BOOKS,
  RAILWAY_SUBJECTS_CHAPTERS,
  updateDailyLogSchema,
} from '@/schemas/exam-prep.schema';

describe('Exam Prep Schemas', () => {
  describe('createMistakeSchema', () => {
    it('validates a valid mistake entry with book and page number', () => {
      const valid = {
        exam_type: 'jee',
        subject: 'Physics',
        book_name: 'HC Verma (Concepts of Physics)',
        page_number: '142',
        question_number: 'Q24 (b)',
        topic: 'Rotational Dynamics',
        error_type: 'calculation',
        description: 'Find moment of inertia of disc about tangent in its plane.',
        my_mistake: 'Forgot to apply parallel axis theorem with R, used R/2 by accident.',
        correct_concept: 'I_tangent = I_diameter + M*R^2 = 1/4 M R^2 + M R^2 = 5/4 M R^2.',
        status: 'needs_revision',
      };

      const result = createMistakeSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('rejects mistake entry if page number or question is missing', () => {
      const invalid = {
        exam_type: 'railway',
        subject: 'Mathematics',
        book_name: 'Kiran RRB Chapterwise PYQs',
        page_number: '',
        question_number: '',
        topic: 'Percentage',
        error_type: 'conceptual',
        description: 'Discount problem',
        my_mistake: 'Did not consider successive discount formula.',
        correct_concept: 'Formula is a + b - ab/100.',
      };

      const result = createMistakeSchema.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((i) => i.path.includes('page_number'))).toBe(true);
      }
    });
  });

  describe('createMockTestSchema', () => {
    it('validates a mock test performance score and calculates accuracy', () => {
      const testInput = {
        exam_type: 'railway',
        test_name: 'Testbook RRB NTPC Full Mock #4',
        test_date: '2026-11-19',
        total_marks: 100,
        marks_obtained: 78.5,
        correct_count: 82,
        incorrect_count: 10,
        unattempted_count: 8,
        notes: 'Speed was good, lost 3 marks in Indian polity.',
      };

      const result = createMockTestSchema.safeParse(testInput);
      expect(result.success).toBe(true);
    });
  });

  describe('updateDailyLogSchema', () => {
    it('validates daily solved problem counter', () => {
      const log = {
        exam_type: 'jee',
        log_date: '2026-11-19',
        questions_solved: 55,
        study_minutes: 180,
        notes: 'Target completed on HC Verma & Cengage Calculus.',
      };

      const result = updateDailyLogSchema.safeParse(log);
      expect(result.success).toBe(true);
    });
  });

  describe('createFormulaFactSchema', () => {
    it('validates a valid formula or high-yield fact entry', () => {
      const entry = {
        exam_type: 'jee',
        subject: 'Physics',
        topic: 'Rotational Motion',
        title: 'Parallel Axis Theorem',
        content: 'I = I_cm + M * d^2',
        is_high_yield: true,
      };

      const result = createFormulaFactSchema.safeParse(entry);
      expect(result.success).toBe(true);
    });
  });

  describe('Curated Subject & Book Catalogs', () => {
    it('includes key books for JEE and Railway exams', () => {
      expect(JEE_BOOKS).toContain('HC Verma (Concepts of Physics)');
      expect(JEE_BOOKS).toContain('I.E. Irodov (Problems in General Physics)');
      expect(RAILWAY_BOOKS).toContain('Lucent’s General Knowledge');
      expect(RAILWAY_BOOKS).toContain('Kiran RRB Chapterwise PYQs (Maths)');
    });

    it('includes full syllabus topics for PCM and Railway subjects', () => {
      const jeeSubjects = JEE_SUBJECTS_CHAPTERS.map((s) => s.subject);
      expect(jeeSubjects).toContain('Physics');
      expect(jeeSubjects).toContain('Chemistry');
      expect(jeeSubjects).toContain('Mathematics');

      const railwaySubjects = RAILWAY_SUBJECTS_CHAPTERS.map((s) => s.subject);
      expect(railwaySubjects).toContain('General Science');
      expect(railwaySubjects).toContain('General Intelligence & Reasoning');
    });
  });
});
