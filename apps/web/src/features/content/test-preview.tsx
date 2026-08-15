import { GlassCard, LevelBadge } from "@lingualoop/ui";

export interface TestPreviewQuestion {
  id: string;
  type: string;
  prompt: string;
  passage: string;
  options: string[];
  points: number;
}

export function TestPreview({
  title,
  instructions,
  cefrLevel,
  timeLimitMin,
  shuffle,
  questions,
}: {
  title: string;
  instructions: string;
  cefrLevel: string;
  timeLimitMin: number | null;
  shuffle: boolean;
  questions: TestPreviewQuestion[];
}) {
  return (
    <section aria-label="Test preview" className="flex flex-col gap-4">
      <GlassCard className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Learner view</p>
            <h2 className="mt-2 text-headline-sm">{title}</h2>
          </div>
          <LevelBadge level={cefrLevel} />
        </div>
        <p className="mt-3 text-body-sm text-on-surface-variant">{instructions || "No instructions yet."}</p>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
          {timeLimitMin ? `${timeLimitMin} minute limit` : "No time limit"} · {shuffle ? "Question order may change" : "Fixed question order"}
        </p>
      </GlassCard>

      <ol className="space-y-4">
        {questions.map((question, index) => (
          <li key={question.id}>
            <GlassCard className="p-6">
              <p className="text-label-caps font-semibold text-primary">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}</p>
              {question.passage ? <p className="mt-3 whitespace-pre-wrap rounded-xl bg-surface-container-low p-4 text-body-sm">{question.passage}</p> : null}
              <p className="mt-3 font-semibold">{question.prompt}</p>
              {question.type === "mcq" ? (
                <ul className="mt-3 space-y-2">
                  {question.options.map((option, optionIndex) => <li key={optionIndex} className="rounded-xl border border-outline-variant/30 px-4 py-3 text-body-sm">{option}</li>)}
                </ul>
              ) : null}
            </GlassCard>
          </li>
        ))}
      </ol>
    </section>
  );
}
