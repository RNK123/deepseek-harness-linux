/** Lazy wrapper keeping TrajectoryView, TrajectoryTable, and `diff` out of eager startup. */
import { lazy, Suspense } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import type { TrajectoryView as TrajectoryViewComponent } from './TrajectoryView.tsx'
import css from './views.module.css'

const TrajectoryViewChunk = lazy(async () => ({ default: (await import('./TrajectoryView.tsx')).TrajectoryView }))

/**
 * Defer loading the trajectory view chunk until the Trajectory tab is mounted.
 * @param props - view props forwarded unchanged to `TrajectoryView`.
 * @returns a suspense-wrapped trajectory view with localized loading state.
 */
export function LazyTrajectoryView(props: ComponentProps<typeof TrajectoryViewComponent>): ReactNode {
  return (
    <Suspense fallback={<div className={css.trajectory} role="status">{props.t('history.loadingTrajectory')}</div>}>
      <TrajectoryViewChunk {...props} />
    </Suspense>
  )
}
