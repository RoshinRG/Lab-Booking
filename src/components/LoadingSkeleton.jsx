import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";

export function CountUp({ value, format = (number) => Math.round(number) }) {
  const count = useMotionValue(0);
  const display = useTransform(count, format);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (reduceMotion) {
      count.set(Number(value) || 0);
      return undefined;
    }
    count.set(0);
    const controls = animate(count, Number(value) || 0, {
      duration: 0.22,
    });
    return () => controls.stop();
  }, [count, reduceMotion, value]);

  return <motion.span>{display}</motion.span>;
}

export function SkeletonCardGrid({ count = 4 }) {
  return (
    <div className="loading-skeleton-grid" role="status" aria-label="Loading equipment">
      {Array.from({ length: count }, (_, index) => (
        <div className="loading-skeleton-card" key={index} aria-hidden="true">
          <span className="loading-skeleton-line is-short" />
          <span className="loading-skeleton-line is-heading" />
          <span className="loading-skeleton-line" />
          <span className="loading-skeleton-line is-button" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ count = 5, columns = 3 }) {
  return (
    <div className="loading-skeleton-rows" role="status" aria-label="Loading records">
      {Array.from({ length: count }, (_, row) => (
        <div className="loading-skeleton-row" key={row} aria-hidden="true">
          {Array.from({ length: columns }, (_, column) => (
            <span className="loading-skeleton-line" key={column} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <main className="container py-4" aria-label="Loading staff dashboard">
      <span className="loading-skeleton-line is-heading mb-3" aria-hidden="true" />
      <div className="loading-skeleton-grid loading-skeleton-stats" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => <div className="loading-skeleton-card" key={index}><span className="loading-skeleton-line" /><span className="loading-skeleton-line is-heading" /></div>)}
      </div>
      <div className="row g-4 mt-1">
        <div className="col-lg-8"><div className="loading-skeleton-card"><SkeletonRows count={5} /></div></div>
        <div className="col-lg-4"><div className="loading-skeleton-card"><SkeletonRows count={4} /></div></div>
      </div>
    </main>
  );
}
