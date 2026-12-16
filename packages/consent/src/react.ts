'use client'
import { useEffect } from 'react'
import { mountConsent, type ConsentOptions } from './index.js'

export function Consent({ site, version, locale, theme, analytics, nonce }: ConsentOptions) {
  useEffect(() => {
    const consent = mountConsent({ site, version, locale, theme, analytics, nonce })
    return consent.destroy
  }, [site, version, locale, theme, analytics, nonce])
  return null
}
