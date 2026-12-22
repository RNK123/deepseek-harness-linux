/** Static HTML preview rendered in a lazy chunk so DOMPurify stays out of startup. */
import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { createBasicHtmlDocument } from './basic-document.ts'
import type {} from './locales.ts'
import css from './HtmlBody.module.css'

/** Inputs for the sanitized, script-free HTML iframe. */
export interface BasicHtmlFrameProps {
  readonly data: Uint8Array<ArrayBuffer>
  readonly frameName: string
  readonly t: PropsLocale<'documentHtml'>['t']
}

/**
 * Static preview mounts a separate browsing context so a mode change retires running scripts.
 * @param props - complete HTML bytes, iframe name, and localized copy.
 * @returns a sandboxed srcDoc iframe, or an alert when bytes cannot decode.
 */
export function BasicHtmlFrame({ data, frameName, t }: BasicHtmlFrameProps): ReactNode {
  const html = useMemo(() => {
    try {
      return createBasicHtmlDocument(data)
    } catch {
      // Malformed UTF-8 files cannot produce a document.
      return undefined
    }
  }, [data])
  if (html === undefined) return <p className={css.status} role="alert">{t('failed')}</p>
  return <iframe name={frameName} className={css.frame} srcDoc={html} sandbox="" title={t('frame')} data-html-preview />
}
