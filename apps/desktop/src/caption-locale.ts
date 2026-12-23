/** Minimal localized window-caption labels bundled into sandboxed renderer preloads. */

/** Localized tooltip and accessible names for Linux window controls. */
export interface DesktopCaptionLabels {
  readonly minimizeWindow: string
  readonly toggleMaximize: string
  readonly closeWindow: string
}

const captionLabels: Readonly<Record<'en' | 'zh' | 'ja' | 'es' | 'fr' | 'de' | 'ru' | 'pt', DesktopCaptionLabels>> = {
  en: { minimizeWindow: 'Minimize', toggleMaximize: 'Maximize or restore', closeWindow: 'Close' },
  zh: { minimizeWindow: '最小化', toggleMaximize: '最大化或还原', closeWindow: '关闭' },
  ja: { minimizeWindow: '最小化', toggleMaximize: '最大化または元に戻す', closeWindow: '閉じる' },
  es: { minimizeWindow: 'Minimizar', toggleMaximize: 'Maximizar o restaurar', closeWindow: 'Cerrar' },
  fr: { minimizeWindow: 'Réduire', toggleMaximize: 'Agrandir ou restaurer', closeWindow: 'Fermer' },
  de: { minimizeWindow: 'Minimieren', toggleMaximize: 'Maximieren oder wiederherstellen', closeWindow: 'Schließen' },
  ru: { minimizeWindow: 'Свернуть', toggleMaximize: 'Развернуть или восстановить', closeWindow: 'Закрыть' },
  pt: { minimizeWindow: 'Minimizar', toggleMaximize: 'Maximizar ou restaurar', closeWindow: 'Fechar' },
}

/**
 * Resolve a BCP-47 locale tag to the shipped Linux window-control labels.
 * @param locale - Locale tag from the welcome argument or document `lang` attribute.
 * @returns Caption control labels, falling back to English.
 */
export function resolveCaptionLabels(locale: string): DesktopCaptionLabels {
  const primary = locale.toLowerCase().split('-')[0]
  if (primary !== undefined && Object.hasOwn(captionLabels, primary)) {
    return captionLabels[primary as keyof typeof captionLabels]
  }
  return captionLabels.en
}
