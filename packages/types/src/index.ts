export type ClassRole = "learner" | "teacher";
export type Role = ClassRole;
export type PlatformRole = "system_admin";

export type MembershipStatus = "invited" | "active" | "suspended" | "removed";

export type JoinRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type ContentStatus = "draft" | "published" | "archived";

export type AssignmentTarget =
  | { kind: "class"; classGroupId: string }
  | { kind: "learners"; classGroupId: string; learnerIds: string[] };

export interface AssignmentWindow {
  availableAt: string | null;
  dueAt: string | null;
}

export interface GradeInput {
  attemptId: string;
  grades: Array<{ questionId: string; points: number; feedback: string }>;
}

export interface ClassMembershipSummary {
  membershipId: string;
  organizationId: string;
  organizationName: string;
  classGroupId: string;
  className: string;
  role: Role;
  status: MembershipStatus;
}

export interface ClassPreview {
  classGroupId: string;
  organizationName: string;
  className: string;
  termLabel: string | null;
  primaryTeacherName: string;
  requestState: JoinRequestStatus | "none";
}

export interface ClassJoinRequestView {
  id: string;
  classGroupId: string;
  className: string;
  learnerId: string;
  learnerName: string;
  learnerEmail: string;
  status: JoinRequestStatus;
  message: string;
  requestedAt: string;
  resolvedAt: string | null;
}

export interface RosterQuery {
  search: string;
  status: "all" | MembershipStatus;
  visibility: "all" | "visible" | "hidden";
  sort: "name" | "recent";
  cursor: string | null;
  pageSize: number;
}

export interface RosterRow {
  membershipId: string;
  learnerId: string;
  name: string;
  email: string;
  membershipStatus: MembershipStatus;
  joinedAt: string | null;
  progressVisible: boolean;
  summary: { level: string | null; lastActiveAt: string | null } | null;
}

export interface RosterPage {
  rows: RosterRow[];
  nextCursor: string | null;
}

export interface TeacherNoteView {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
}

export interface MembershipEventView {
  id: string;
  kind: string;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface StudentDetailView {
  membershipId: string;
  learnerId: string;
  name: string;
  email: string;
  membershipStatus: MembershipStatus;
  joinedAt: string | null;
  progressVisible: boolean;
  evidence: {
    overrides: Array<{ skill: string; level: string; source: string }>;
    snapshots: Array<{ skill: string; level: string; capturedAt: string }>;
    assignments: Array<{ id: string; title: string; status: string; dueDate: string | null }>;
    attempts: Array<{ id: string; title: string; status: string; score: number; maxScore: number; completedAt: string | null }>;
    learningItems: Array<{ id: string; label: string; aspect: string; status: string; updatedAt: string }>;
  } | null;
  notes: TeacherNoteView[];
  history: MembershipEventView[];
}

export type Skill = "Reading" | "Listening" | "Writing" | "Speaking";

export type Aspect =
  | "Vocabulary"
  | "Grammar"
  | "Preposition"
  | "Collocation"
  | "Phrasal verb"
  | "Pronunciation"
  | "Idiom"
  | "Function"
  | "Listening";

export type QuestionType = "mcq" | "gapFill" | "reading" | "writing" | "listening";

export type LessonStatus = "draft" | "published" | "archived";

export type TestStatus = "draft" | "published";

export type ItemStatus = "new" | "learning" | "mastered";

export type LevelSource = "teacher" | "assessment";

export const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const SKILL_COLORS: Record<Skill, string> = {
  Reading: "#4361EE",
  Listening: "#4CC9F0",
  Writing: "#FB8B24",
  Speaking: "#B5179E",
};

/** Type-specific field definitions for the Add-Item composer (mirrors mockup 24). */
export interface FieldDef {
  id: string;
  label: string;
  req?: boolean;
  type: "input" | "textarea" | "select" | "audio";
  ph?: string;
  options?: string[];
}

export const ASPECT_FIELDS: Record<Aspect, FieldDef[]> = {
  Vocabulary: [
    { id: "f1", label: "WORD / PHRASE", req: true, type: "input", ph: "e.g. cashless" },
    { id: "f2", label: "MEANING", type: "input", ph: "short definition" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "PRONUNCIATION", type: "input", ph: "e.g. /ˈkæʃləs/" },
    { id: "f5", label: "PART OF SPEECH", type: "select", options: ["noun", "verb", "adjective", "adverb", "phrase"] },
  ],
  Grammar: [
    { id: "f1", label: "STRUCTURE / RULE", req: true, type: "input", ph: "e.g. Present perfect for recent change" },
    { id: "f2", label: "HOW TO USE", type: "textarea", ph: "when do we use it?" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "COMMON MISTAKE", type: "input", ph: "what to avoid" },
  ],
  Preposition: [
    { id: "f1", label: "PHRASE", req: true, type: "input", ph: "e.g. rely" },
    { id: "f2", label: "PREPOSITION", req: true, type: "select", options: ["ON", "IN", "AT", "FOR", "WITH", "TO", "OF", "FROM", "ABOUT"] },
    { id: "f3", label: "MEANING", type: "input", ph: "short definition" },
    { id: "f4", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
  ],
  Collocation: [
    { id: "f1", label: "COLLOCATION", req: true, type: "input", ph: "e.g. make a payment" },
    { id: "f2", label: "MEANING", type: "input", ph: "short definition" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "REGISTER", type: "select", options: ["formal", "informal", "neutral"] },
  ],
  "Phrasal verb": [
    { id: "f1", label: "VERB", req: true, type: "input", ph: "e.g. phase" },
    { id: "f2", label: "PARTICLE", req: true, type: "select", options: ["up", "out", "off", "in", "on", "away", "down", "over", "through"] },
    { id: "f3", label: "MEANING", type: "input", ph: "short definition" },
    { id: "f4", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f5", label: "SEPARABLE?", type: "select", options: ["Yes", "No"] },
  ],
  Pronunciation: [
    { id: "f1", label: "WORD / SOUND", req: true, type: "input", ph: "e.g. transaction" },
    { id: "f2", label: "IPA / STRESS", type: "input", ph: "e.g. /trænˈzækʃən/" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "AUDIO", type: "audio", ph: "paste an audio link" },
  ],
  Idiom: [
    { id: "f1", label: "IDIOM", req: true, type: "input", ph: "e.g. cash cow" },
    { id: "f2", label: "MEANING", type: "input", ph: "short definition" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "ORIGIN / NOTE", type: "textarea", ph: "where it comes from" },
  ],
  Function: [
    { id: "f1", label: "FUNCTION PHRASE", req: true, type: "input", ph: "e.g. I'd like to point out that…" },
    { id: "f2", label: "WHEN TO USE", type: "textarea", ph: "in what situation" },
    { id: "f3", label: "EXAMPLE SENTENCE", type: "input", ph: "show it in context" },
    { id: "f4", label: "REGISTER", type: "select", options: ["formal", "informal", "neutral"] },
  ],
  Listening: [
    { id: "f1", label: "AUDIO / VIDEO TITLE", req: true, type: "input", ph: "e.g. Cashless payments — BBC 6-min clip" },
    { id: "f2", label: "AUDIO / VIDEO LINK", req: true, type: "input", ph: "YouTube, MP3 or file link" },
    { id: "f3", label: "TRANSCRIPT", type: "textarea", ph: "paste the transcript" },
    { id: "f4", label: "COMPREHENSION QUESTION", req: true, type: "input", ph: "e.g. What does 'cashless' mean?" },
    { id: "f5", label: "ANSWER", type: "input", ph: "expected answer" },
  ],
};

export const ASPECT_HINTS: Record<Aspect, string> = {
  Vocabulary: "Vocabulary form: word · meaning · example · pronunciation · part of speech.",
  Grammar: "Grammar form: structure · usage note · example · common mistake.",
  Preposition: "Preposition form: phrase + the preposition itself, as a dropdown.",
  Collocation: "Collocation form: collocation · meaning · example · register.",
  "Phrasal verb": "Phrasal-verb form: verb + particle dropdown + separability.",
  Pronunciation: "Pronunciation form: word · IPA/stress · example · audio clip.",
  Idiom: "Idiom form: idiom · meaning · example · origin.",
  Function: "Function form: phrase · when to use · example · register.",
  Listening: "Listening form: clip + transcript + comprehension question with answer.",
};

/** A level scheme labels student levels; optionally per-skill. Mirrors mockup 28. */
export interface LevelScheme {
  id: string;
  orgId: string;
  name: string;
  /** Ordered lowest -> highest. When perSkill is true, levelsBySkill overrides this. */
  levels: string[];
  perSkill: boolean;
  levelsBySkill: Partial<Record<Skill, string[]>>;
  isDefault: boolean;
}

export interface NewLearningItemInput {
  aspect: Aspect;
  fields: Record<string, string>;
  cefrLevel: string;
  skill: Skill;
}

export interface ParsedNotesResult {
  items: NewLearningItemInput[];
}

export interface ExerciseQuestion {
  type: QuestionType;
  skill: Skill;
  cefrLevel: string;
  prompt: string;
  passage?: string;
  options?: string[];
  answer: string;
  points: number;
}

/** Serializable question shape for client components (no Prisma types cross the boundary). */
export interface QuestionDto {
  id: string;
  type: QuestionType;
  prompt: string;
  passage: string;
  skill: Skill;
  cefrLevel: string;
  points: number;
  options: string[];
  answer: string;
}

/**
 * Learner-safe question — same shape minus the answer key/rubric so correct
 * answers never reach the browser. Grading happens only on the server.
 */
export interface LearnerQuestionDto {
  id: string;
  type: QuestionType;
  prompt: string;
  passage: string;
  skill: Skill;
  cefrLevel: string;
  points: number;
  options: string[];
}

/** Teacher's reusable item-bank entry. */
export interface ItemBankItemDto {
  id: string;
  aspect: Aspect;
  fields: Record<string, string>;
  cefrLevel: string;
  skill: Skill;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WritingGrade {
  cefr: string;
  band: number;
  criteria: Record<string, number>;
  feedback: string;
  corrections: string[];
}

export interface TeacherPrepSuggestion {
  title: string;
  objective: string;
  items: NewLearningItemInput[];
  quizTitle: string;
  quizQuestions: ExerciseQuestion[];
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  platformRole: PlatformRole | null;
  role: Role | null;
  orgId: string | null;
  classGroupId: string | null;
  membershipId: string | null;
  /** Whether this identity holds a teacher class membership. */
  canTeach: boolean;
  /** Whether this identity holds a learner class membership. */
  canLearn: boolean;
  /** Number of active class memberships available to this identity. */
  membershipCount: number;
}

export interface ScopedSessionUser extends Omit<SessionUser, "role" | "orgId" | "classGroupId" | "membershipId"> {
  role: Role;
  orgId: string;
  classGroupId: string;
  membershipId: string;
}

export interface SystemAdminSessionUser
  extends Omit<SessionUser, "platformRole" | "role" | "orgId" | "classGroupId" | "membershipId"> {
  platformRole: "system_admin";
  role: null;
  orgId: null;
  classGroupId: null;
  membershipId: null;
}

export type PracticeMode = "flashcard" | "gap_fill" | "sentence_build" | "listening" | "writing" | "speaking";
export type PracticeRating = "again" | "hard" | "good" | "easy";
export type FeedbackProvenance = "deterministic" | "ai" | "teacher";

export interface ScheduleState {
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  repetition: number;
  lapseCount: number;
}

export interface PracticePrompt {
  cardId: string;
  mode: PracticeMode;
  aspect: Aspect;
  skill: Skill;
  cefrLevel: string;
  front: string;
  back: string;
  context?: string;
}

export interface LearnerProgressSummary {
  xp: number;
  streakDays: number;
  completedTests: number;
  completedLessons: number;
  practiceAttempts: number;
  dueCards: number;
}

export interface SpeakingFeedback {
  cefr: string;
  score: number;
  criteria: Record<string, number>;
  feedback: string;
  suggestions: string[];
  provenance: FeedbackProvenance;
  limitation?: string;
}

export type AccountTokenPurpose = "verify_email" | "reset_password";
export type DeletionRequestStatus = "requested" | "approved" | "cancelled" | "completed";

export interface SessionView {
  id: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  deviceLabel: string;
}

export interface AuditCommand {
  orgId?: string;
  actorId?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface MessageView {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  own: boolean;
}

export interface RiskEvidence {
  code: "overdue_assignments" | "declining_activity" | "low_recent_accuracy";
  label: string;
  detail: string;
  sourceHref: string;
}

export interface LeaderboardRow {
  learnerId: string | null;
  displayName: string;
  points: number;
  rank: number;
  isCurrentUser: boolean;
}

export interface ChallengeView {
  id: string;
  title: string;
  kind: string;
  targetValue: number;
  status: string;
  startsAt: string;
  endsAt: string;
  progress: number;
}
