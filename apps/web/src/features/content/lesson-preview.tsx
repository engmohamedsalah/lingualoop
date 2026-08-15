import { GlassCard, LevelBadge } from "@lingualoop/ui";

export interface LessonPreviewItem {
  id: string;
  aspect: string;
  label: string;
  detail: string | null;
  skill: string;
}

export interface LessonPreviewResource {
  id: string;
  title: string;
  url: string;
}

export function LessonPreview({
  title,
  description,
  objective,
  cefrLevel,
  items,
  resources,
}: {
  title: string;
  description: string;
  objective: string;
  cefrLevel: string;
  items: LessonPreviewItem[];
  resources: LessonPreviewResource[];
}) {
  return (
    <section aria-label="Lesson preview" className="flex flex-col gap-4">
      <GlassCard className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-label-caps font-semibold uppercase tracking-wider text-primary">Learner view</p>
            <h2 className="mt-2 text-headline-sm">{title}</h2>
          </div>
          <LevelBadge level={cefrLevel} />
        </div>
        <p className="mt-3 text-body-sm text-on-surface-variant">{description || "No description yet."}</p>
        {objective ? <p className="mt-4 rounded-xl bg-tertiary/10 p-4 text-body-sm"><strong>Objective:</strong> {objective}</p> : null}
      </GlassCard>

      <GlassCard className="p-6">
        <h3 className="text-title-sm">Lesson sequence</h3>
        {items.length === 0 ? (
          <p className="mt-3 text-body-sm text-on-surface-variant">No lesson items yet.</p>
        ) : (
          <ol className="mt-3 divide-y divide-outline-variant/20">
            {items.map((item, index) => (
              <li key={item.id} className="flex gap-3 py-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-container/20 text-body-sm font-semibold text-primary">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{item.label}</p>
                  {item.detail ? <p className="text-body-sm text-on-surface-variant">{item.detail}</p> : null}
                  <p className="mt-1 text-[11px] font-semibold text-primary">{item.aspect} · {item.skill}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </GlassCard>

      {resources.length > 0 ? (
        <GlassCard className="p-6">
          <h3 className="text-title-sm">Resources</h3>
          <ul className="mt-3 space-y-2">
            {resources.map((resource) => (
              <li key={resource.id}>
                <a href={resource.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
                  {resource.title}
                </a>
              </li>
            ))}
          </ul>
        </GlassCard>
      ) : null}
    </section>
  );
}
