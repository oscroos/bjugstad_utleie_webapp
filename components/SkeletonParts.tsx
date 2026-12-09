// The two building blocks of every loading placeholder: a grey bar, and a list
// of rows with one bar each. Used by components/PageSkeleton.tsx and by the
// skeletons that live next to their page (for example the Prosjekter tab).

/** A grey bar standing in for a piece of text or a field. Give it a height and a width. */
export function SkeletonBar({ className }: { className: string }) {
  return <div className={`rounded bg-slate-100 ${className}`} />;
}

/**
 * Table rows: one wide bar per row is enough to say "a row goes here". The bars
 * vary a little in length, so the list reads as rows and not as one block.
 */
export function SkeletonRows({
  rows,
  className,
  bordered = "bottom",
}: {
  rows: number;
  /** Row height and side padding. */
  className: string;
  /** Where the hairline between rows sits. */
  bordered?: "top" | "bottom";
}) {
  const widths = ["w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6"];
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className={`flex items-center border-slate-100 ${
            bordered === "top" ? "border-t" : "border-b last:border-b-0"
          } ${className}`}
        >
          <SkeletonBar className={`h-3.5 ${widths[index % widths.length]}`} />
        </div>
      ))}
    </>
  );
}
