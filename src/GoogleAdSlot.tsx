import { useEffect, useId } from 'react'

type Provider = 'adsense' | 'gam'
type Placement = 'feed' | 'sidebar' | 'reels' | 'video' | 'stories'

declare global {
  interface Window {
    adsbygoogle?: unknown[]
    googletag?: {
      cmd: Array<() => void>
      defineSlot?: (path: string, sizes: number[][] | string, id: string) => { addService: (service: unknown) => unknown } | null
      pubads?: () => unknown
      enableServices?: () => void
      display?: (id: string) => void
      destroySlots?: (slots?: unknown[]) => boolean
    }
  }
}

const provider = (import.meta.env.VITE_GOOGLE_AD_PROVIDER || '').toLowerCase() as Provider
const publisherId = (import.meta.env.VITE_GOOGLE_ADSENSE_CLIENT || '').trim()
const gamNetworkCode = (import.meta.env.VITE_GOOGLE_AD_MANAGER_NETWORK_CODE || '').trim()
const gamAdUnit = (placement: Placement) => (import.meta.env[`VITE_GAM_AD_UNIT_${placement.toUpperCase()}`] || '').trim()
const adsenseSlot = (placement: Placement) => (import.meta.env[`VITE_ADSENSE_SLOT_${placement.toUpperCase()}`] || '').trim()

function loadScript(id: string, src: string, attributes: Record<string, string> = {}) {
  if (document.getElementById(id)) return
  const script = document.createElement('script')
  script.id = id
  script.async = true
  script.src = src
  Object.entries(attributes).forEach(([key, value]) => script.setAttribute(key, value))
  document.head.appendChild(script)
}

export default function GoogleAdSlot({ placement }: { placement: Placement }) {
  const reactId = useId()
  const elementId = `julm-google-ad-${placement}-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const slotId = provider === 'adsense' ? adsenseSlot(placement) : gamAdUnit(placement)

  useEffect(() => {
    if (provider === 'adsense') {
      if (!publisherId || !slotId) return
      loadScript('julm-adsense-loader', `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`, { crossorigin: 'anonymous' })
      try {
        window.adsbygoogle = window.adsbygoogle || []
        window.adsbygoogle.push({})
      } catch {
        // Google may defer ad filling until the site/account is approved.
      }
      return
    }

    if (provider !== 'gam' || !gamNetworkCode || !slotId) return
    loadScript('julm-google-publisher-tag', 'https://securepubads.g.doubleclick.net/tag/js/gpt.js')
    const gpt = window.googletag = window.googletag || { cmd: [] }
    let slot: unknown
    gpt.cmd.push(() => {
      if (!window.googletag?.defineSlot || !window.googletag.pubads) return
      const service = window.googletag.pubads()
      const path = `/${gamNetworkCode}/${slotId.replace(/^\/+/, '')}`
      const defined = window.googletag.defineSlot(path, [[300, 250], [336, 280], [320, 100]], elementId)
      if (!defined) return
      slot = defined.addService(service)
      const tag = window.googletag as NonNullable<Window['googletag']> & { enableServices?: () => void }
      tag.enableServices?.()
      tag.display?.(elementId)
    })
    return () => {
      if (slot) window.googletag?.cmd.push(() => { window.googletag?.destroySlots?.([slot]) })
    }
  }, [elementId, slotId])

  if (!slotId) return null
  if (provider === 'adsense' && publisherId) {
    return <div className="julm-google-ad-wrap" data-google-ad-provider="adsense" data-placement={placement} aria-label="Advertisement">
      <ins id={elementId} className="adsbygoogle" style={{ display: 'block', minHeight: 90, textAlign: 'center' }} data-ad-client={publisherId} data-ad-slot={slotId} data-ad-format="auto" data-full-width-responsive="true" />
    </div>
  }
  if (provider === 'gam' && gamNetworkCode) {
    return <div className="julm-google-ad-wrap" data-google-ad-provider="gam" data-placement={placement} aria-label="Advertisement">
      <div id={elementId} style={{ minHeight: 90, textAlign: 'center' }} />
    </div>
  }
  return null
}
