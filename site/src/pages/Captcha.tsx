import { useEffect, useRef } from 'react'

const chave = import.meta.env.VITE_TURNSTILE_SITE_KEY
export const captchaLigado = !!chave

declare global {
  interface Window {
    turnstile?: { render(el: HTMLElement, o: object): string; remove(id: string): void }
  }
}

/** Cloudflare Turnstile. O token vale uma única vez: mude a `key` do componente após cada envio. */
export function Captcha({ aoResolver }: { aoResolver: (token: string) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!chave) return
    let id: string | undefined
    const montar = () => {
      if (id === undefined && caixa.current && window.turnstile) {
        id = window.turnstile.render(caixa.current, {
          sitekey: chave,
          callback: aoResolver,
          'expired-callback': () => aoResolver(''),
        })
      }
    }
    if (!document.getElementById('turnstile')) {
      const s = document.createElement('script')
      s.id = 'turnstile'
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      document.head.append(s)
    }
    const espera = window.setInterval(montar, 200)
    return () => {
      window.clearInterval(espera)
      if (id !== undefined) window.turnstile?.remove(id)
    }
  }, [aoResolver])
  return chave ? <div ref={caixa} /> : null
}
