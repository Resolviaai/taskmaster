import { z } from 'zod';

/* ========================================================================== */
/* Exam Types & Target Config                                                 */
/* ========================================================================== */

export const EXAM_TYPES = ['railway', 'jee'] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

export const MISTAKE_ERROR_TYPES = [
  'calculation',
  'conceptual',
  'formula',
  'misread',
  'time_rush',
  'other',
] as const;
export type MistakeErrorType = (typeof MISTAKE_ERROR_TYPES)[number];

export const MISTAKE_STATUSES = ['needs_revision', 'practiced_once', 'mastered'] as const;
export type MistakeStatus = (typeof MISTAKE_STATUSES)[number];

export const SYLLABUS_STATUSES = [
  'not_started',
  'theory_done',
  'practice_done',
  'pyq_done',
  'mastered',
] as const;
export type SyllabusStatus = (typeof SYLLABUS_STATUSES)[number];

/* ========================================================================== */
/* Preloaded Standard Books                                                   */
/* ========================================================================== */

export const JEE_BOOKS = [
  'HC Verma (Concepts of Physics)',
  'I.E. Irodov (Problems in General Physics)',
  'DC Pandey (Understanding Physics)',
  'Cengage Physics',
  'MS Chouhan (Advanced Organic Chemistry)',
  'VK Jaiswal (Inorganic Chemistry)',
  'N Awasthi (Physical Chemistry)',
  'Cengage Mathematics (G. Tewani)',
  'SL Loney (Trigonometry / Coordinate)',
  'Arihant 46 Years JEE Advanced PYQs',
  'Disha 46 Years JEE Main PYQs',
  'NCERT Textbook',
  'Allen / Resonance Study Material',
  'FIITJEE Module',
  'Other / Test Series',
] as const;

export const RAILWAY_BOOKS = [
  'Kiran RRB Chapterwise PYQs (Maths)',
  'Kiran RRB Chapterwise PYQs (Reasoning)',
  'Kiran RRB General Science PYQs',
  'Lucent’s General Knowledge',
  'RS Aggarwal (Quantitative Aptitude)',
  'RS Aggarwal (Verbal & Non-Verbal Reasoning)',
  'Speedy Railway Samanya Vigyan (Science)',
  'Speedy Railway Samanya Gyan',
  'Youth Competition Times (YCT) RRB PYQ',
  'Ghatna Chakra RRB GS Pointer',
  'Pinnacle RRB Chapterwise',
  'Testbook / Oliveboard Mock Paper',
  'Other / Coaching Sheet',
] as const;

/* ========================================================================== */
/* Structured Exam Subjects & Chapters                                        */
/* ========================================================================== */

export interface ExamSubjectChapter {
  subject: string;
  chapters: string[];
}

export const JEE_SUBJECTS_CHAPTERS: ExamSubjectChapter[] = [
  {
    subject: 'Physics',
    chapters: [
      'Units & Dimensions, Errors & Vectors',
      'Kinematics (1D & 2D Motion, Projectile)',
      'Laws of Motion & Friction',
      'Work, Energy and Power',
      'Circular Motion & Centre of Mass',
      'Rotational Dynamics & Moment of Inertia',
      'Gravitation',
      'Mechanical Properties of Solids & Fluids',
      'Thermal Physics & Thermodynamics',
      'Kinetic Theory of Gases (KTG)',
      'Simple Harmonic Motion (SHM)',
      'Waves and Sound',
      'Electrostatics & Gauss Law',
      'Capacitors & Dielectrics',
      'Current Electricity & Electrical Instruments',
      'Moving Charges & Magnetism',
      'Electromagnetic Induction (EMI)',
      'Alternating Current (AC)',
      'Electromagnetic Waves (EM Waves)',
      'Ray Optics & Optical Instruments',
      'Wave Optics & Interference/Diffraction',
      'Dual Nature of Radiation & Photoelectric Effect',
      'Atomic Physics & X-Rays',
      'Nuclear Physics & Radioactivity',
      'Semiconductors & Logic Gates',
    ],
  },
  {
    subject: 'Chemistry',
    chapters: [
      'Some Basic Concepts of Chemistry (Mole Concept)',
      'Atomic Structure & Quantum Numbers',
      'Periodic Classification & Periodicity',
      'Chemical Bonding & Molecular Structure',
      'Chemical Thermodynamics & Energetics',
      'Chemical & Ionic Equilibrium',
      'Redox Reactions & Electrochemistry',
      'Chemical Kinetics & Nuclear Chemistry',
      'Solutions & Colligative Properties',
      'Surface Chemistry',
      'Coordination Compounds & Organometallics',
      'd- and f-Block Elements',
      'p-Block Elements (Group 13 to 18)',
      'General Organic Chemistry (GOC & Isomerism)',
      'Hydrocarbons (Alkanes, Alkenes, Alkynes, Aromatic)',
      'Haloalkanes and Haloarenes',
      'Alcohols, Phenols and Ethers',
      'Aldehydes, Ketones and Carboxylic Acids',
      'Amines & Diazonium Salts',
      'Biomolecules & Polymers',
      'Practical Chemistry & Qualitative Analysis',
    ],
  },
  {
    subject: 'Mathematics',
    chapters: [
      'Sets, Relations and Functions',
      'Complex Numbers & Quadratic Equations',
      'Matrices and Determinants',
      'Permutations and Combinations',
      'Binomial Theorem & Simple Applications',
      'Sequences and Series (AP, GP, HP, AGP)',
      'Limits, Continuity and Differentiability',
      'Applications of Derivatives (Monotonicity, Max-Min, Tangents)',
      'Indefinite Integration',
      'Definite Integration & Area Under Curves',
      'Differential Equations',
      'Coordinate Geometry: Straight Lines & Circles',
      'Conic Sections (Parabola, Ellipse, Hyperbola)',
      'Three Dimensional Geometry (Lines & Planes)',
      'Vector Algebra',
      'Trigonometric Ratios, Equations & Inverse Trigonometry',
      'Probability & Random Variables',
      'Statistics (Mean, Variance, Std Deviation)',
    ],
  },
];

export const RAILWAY_SUBJECTS_CHAPTERS: ExamSubjectChapter[] = [
  {
    subject: 'Mathematics / Quantitative Aptitude',
    chapters: [
      'Number System & Divisibility Rules',
      'BODMAS, Decimals & Fractions',
      'LCM and HCF',
      'Ratio and Proportion',
      'Percentages & Calculation Shortcuts',
      'Mensuration (2D & 3D Geometry)',
      'Time and Work & Pipes and Cisterns',
      'Time, Speed and Distance (Trains, Boats & Streams)',
      'Simple and Compound Interest (SI & CI)',
      'Profit and Loss, Discount',
      'Algebra & Linear Equations',
      'Geometry and Trigonometry Basics',
      'Elementary Statistics (Mean, Median, Mode)',
      'Square Root & Age Calculations',
      'Calendar and Clock',
    ],
  },
  {
    subject: 'General Intelligence & Reasoning',
    chapters: [
      'Analogies (Word, Number, Alphabet)',
      'Alphabetical and Number Series',
      'Coding and Decoding',
      'Mathematical Operations',
      'Relationships / Blood Relations',
      'Syllogism & Deductive Logic',
      'Jumbling & Word Formation',
      'Venn Diagrams & Set Representation',
      'Data Interpretation and Sufficiency',
      'Conclusions and Decision Making',
      'Similarities and Differences / Odd One Out',
      'Analytical Reasoning & Seating Arrangements',
      'Classification & Direction Sense Test',
      'Statement – Arguments and Assumptions',
    ],
  },
  {
    subject: 'General Science',
    chapters: [
      'Physics: Units & Measurement, Motion & Work',
      'Physics: Gravitation, Floatation, Sound & Light',
      'Physics: Electricity, Magnetism & Sources of Energy',
      'Chemistry: Matter, Atoms, Molecules & Chemical Reactions',
      'Chemistry: Acids, Bases, Salts & Metals/Non-metals',
      'Chemistry: Carbon and its Compounds & Periodic Table',
      'Biology: Cell Biology, Tissues & Human Anatomy',
      'Biology: Human Organ Systems (Circulatory, Nervous, Digestive)',
      'Biology: Nutrition, Vitamins, Health and Diseases',
      'Biology: Plant Physiology, Genetics & Reproduction',
      'Environmental Ecology & Pollution Basics',
    ],
  },
  {
    subject: 'General Awareness & Current Affairs',
    chapters: [
      'Indian History: Ancient, Medieval & Freedom Struggle',
      'Indian & World Geography (Rivers, Mountains, States)',
      'Indian Polity & Constitution (Articles, Amendments, Judiciary)',
      'Indian Economy & Union Budget Highlights',
      'Science and Technology & Space Missions (ISRO, DRDO)',
      'Indian Railways History, Zones & Factoids',
      'Sports, Awards, Books and Authors',
      'Static GK: National Parks, Dams, Dances, Days & Themes',
      'Current Affairs: National & International Events (Past 12 Months)',
    ],
  },
];

/* ========================================================================== */
/* Validation Schemas                                                         */
/* ========================================================================== */

export const createMistakeSchema = z.object({
  exam_type: z.enum(EXAM_TYPES),
  subject: z.string().trim().min(1, 'Subject is required.'),
  book_name: z.string().trim().min(1, 'Book / Source name is required.'),
  page_number: z.string().trim().min(1, 'Page number is required.'),
  question_number: z.string().trim().min(1, 'Question number/identifier is required.'),
  topic: z.string().trim().min(1, 'Topic/Chapter is required.'),
  error_type: z.enum(MISTAKE_ERROR_TYPES),
  description: z.string().trim().min(1, 'Question summary or problem statement is required.'),
  my_mistake: z.string().trim().min(1, 'What went wrong is required.'),
  correct_concept: z.string().trim().min(1, 'Correct solution/concept is required.'),
  status: z.enum(MISTAKE_STATUSES).default('needs_revision'),
});

export type CreateMistakeInput = z.infer<typeof createMistakeSchema>;

export const createMockTestSchema = z.object({
  exam_type: z.enum(EXAM_TYPES),
  test_name: z.string().trim().min(1, 'Test name is required.'),
  test_date: z.string().trim().min(1, 'Test date is required.'),
  total_marks: z.number().positive('Total marks must be positive.'),
  marks_obtained: z.number(),
  correct_count: z.number().int().nonnegative('Correct count cannot be negative.'),
  incorrect_count: z.number().int().nonnegative('Incorrect count cannot be negative.'),
  unattempted_count: z.number().int().nonnegative().optional().default(0),
  notes: z.string().trim().optional(),
});

export type CreateMockTestInput = z.infer<typeof createMockTestSchema>;

export const updateDailyLogSchema = z.object({
  exam_type: z.enum(EXAM_TYPES),
  log_date: z.string().trim().min(1, 'Date is required.'),
  questions_solved: z.number().int().nonnegative('Questions solved cannot be negative.'),
  study_minutes: z.number().int().nonnegative('Study time cannot be negative.'),
  notes: z.string().trim().optional(),
});

export type UpdateDailyLogInput = z.infer<typeof updateDailyLogSchema>;

export const createFormulaFactSchema = z.object({
  exam_type: z.enum(EXAM_TYPES),
  subject: z.string().trim().min(1, 'Subject is required.'),
  topic: z.string().trim().min(1, 'Topic is required.'),
  title: z.string().trim().min(1, 'Title / Formula name is required.'),
  content: z.string().trim().min(1, 'Formula content / fact is required.'),
  high_yield: z.boolean().default(true),
});

export type CreateFormulaFactInput = z.infer<typeof createFormulaFactSchema>;
