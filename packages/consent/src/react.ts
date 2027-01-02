'use client'
import { useEffect } from 'react'
import { mountConsent, type ConsentOptions } from './index.js'

export function Consent({ site, version, locale, theme, analytics, nonce, onStatusChange }: ConsentOptions) {
  useEffect(() => {
    const consent = mountConsent({ site, version, locale, theme, analytics, nonce, onStatusChange })
    return consent.destroy
  }, [site, version, locale, theme, analytics, nonce, onStatusChange])
  return null
}
