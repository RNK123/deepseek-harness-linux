/** Static HTML preview rendered in a lazy chunk so DOMPurify stays out of startup. */
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { LoadingIndicator } from '../LoadingIndicator.tsx'
import { createBasicHtmlDocument } from './basic-document.ts'
import type {} from './locales.ts'
import css from './HtmlBody.module.css'

/** Inputs for the sanitized, script-free HTML iframe. */
export interface BasicHtmlFrameProps {
  readonly data: Blob
  readonly frameName: string
  readonly t: PropsLocale<'documentHtml'>['t']
}

/**
 * Static preview mounts a separate browsing context so a mode change retires running scripts.
 * @param props - complete HTML blob, iframe name, and localized copy.
 * @returns a sandboxed srcDoc iframe, or an alert when bytes cannot decode.
 */
export function BasicHtmlFrame({ data, frameName, t }: BasicHtmlFrameProps): ReactNode {
  const [frame, setFrame] = useState<{ data: Blob; html: string | undefined }>()
  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const buffer = await data.arrayBuffer()
        if (!controller.signal.aborted) setFrame({ data, html: createBasicHtmlDocument(new Uint8Array(buffer)) })
      } catch {
        if (!controller.signal.aborted) setFrame({ data, html: undefined })
      }
    })()
    return () => { controller.abort() }
  }, [data])
  if (frame?.data !== data) return <LoadingIndicator label={t('loading')} />
  const { html } = frame
  if (html === undefined) return <p className={css.status} role="alert">{t('failed')}</p>
  return <iframe name={frameName} className={css.frame} srcDoc={html} sandbox="" title={t('frame')} data-html-preview />
}
