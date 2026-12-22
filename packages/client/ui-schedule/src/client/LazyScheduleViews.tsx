/** Lazy wrappers keeping TaskManagerPage, ScheduleTaskTab, TaskDetail, editors, and scheduling libraries out of startup. */
import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { CatalogFeedback } from './CatalogFeedback.tsx'
import type { ScheduleTaskTabProps } from './ScheduleTaskTab.tsx'
import type { TaskManagerPageProps } from './TaskManagerPage.tsx'
import css from './TaskManagerPage.module.css'

const TaskManagerPageChunk = lazy(async () => ({ default: (await import('./TaskManagerPage.tsx')).TaskManagerPage }))
const ScheduleTaskTabChunk = lazy(async () => ({ default: (await import('./ScheduleTaskTab.tsx')).ScheduleTaskTab }))

/**
 * Defer loading the Task Manager page chunk until the Schedules panel opens.
 * @param props - panel props forwarded unchanged to `TaskManagerPage`.
 * @returns a suspense-wrapped task manager page with the shared catalog loading state.
 */
export function LazyTaskManagerPage(props: TaskManagerPageProps): ReactNode {
  return (
    <Suspense fallback={<CatalogFeedback status="loading" populated={false} onRetry={props.onRetry} t={props.t} />}>
      <TaskManagerPageChunk {...props} />
    </Suspense>
  )
}

/**
 * Defer loading the task detail tab chunk until a task tab opens.
 * @param props - tab props forwarded unchanged to `ScheduleTaskTab`.
 * @returns a suspense-wrapped task tab body with the shared catalog loading state.
 */
export function LazyScheduleTaskTab(props: ScheduleTaskTabProps): ReactNode {
  return (
    <Suspense fallback={
      <div className={css.tabBody}>
        <CatalogFeedback status="loading" populated={false} onRetry={props.onRetry} t={props.t} />
      </div>
    }>
      <ScheduleTaskTabChunk {...props} />
    </Suspense>
  )
}
