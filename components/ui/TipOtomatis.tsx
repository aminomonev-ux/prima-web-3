'use client'
// Tooltip portal untuk satu modul (LKJIP, IKI): setiap `[data-tooltip]` di layar ditampilkan lewat
// `TipLayang` + `letakTip`, lalu tooltip pseudo miliknya dimatikan.
//
// Sebabnya: pseudo `::after` hidup di dalam pemiliknya, jadi apa pun yang punya `overflow`
// memotongnya. Di editor LKJIP label "Lanjut daftar" dan tombol di menu klik-kanan memakai
// wadah bergulir; labelnya terpotong separuh dan tidak terbaca. Portal tidak ikut terpotong
// dan `letakTip` menjaga kedua tepi layar.
//
// Dipasang SEKALI per modul (lkjip/layout.tsx), bukan per tombol: 40+ pemakai `data-tooltip`
// di modul ini tidak perlu dibungkus satu per satu.

import { useEffect, useState } from 'react'
import { letakTip, type LetakTip } from '@/lib/shared/tip-posisi'
import { TipLayang } from './Tip'

type Tampil = { label: string; pos: LetakTip }

// PrimaButton sudah portal sendiri; memasang dua sumber membuat kalimatnya tampil dua kali.
const PUNYA_PORTAL_SENDIRI = '.btn-prima'

export default function TipOtomatis() {
  const [tampil, setTampil] = useState<Tampil | null>(null)

  useEffect(() => {
    let aktif: HTMLElement | null = null

    function lepas() {
      aktif?.removeAttribute('data-tip-portal')
      aktif = null
      setTampil(null)
    }

    function pemilik(target: EventTarget | null): HTMLElement | null {
      const el = target instanceof Element ? target.closest<HTMLElement>('[data-tooltip]') : null
      if (!el || !el.dataset.tooltip) return null
      if (el.matches(PUNYA_PORTAL_SENDIRI) || el.closest(PUNYA_PORTAL_SENDIRI)) return null
      if (el.matches('select, input, textarea')) return null
      return el
    }

    function masuk(e: PointerEvent) {
      const el = pemilik(e.target)
      if (!el) { if (aktif) lepas(); return }
      if (el === aktif) return
      lepas()
      aktif = el
      el.setAttribute('data-tip-portal', 'on')
      setTampil({
        label: el.dataset.tooltip ?? '',
        pos: letakTip(el.getBoundingClientRect(), document.documentElement.clientWidth),
      })
    }

    function keluar(e: PointerEvent) {
      if (!aktif) return
      if (e.relatedTarget instanceof Node && aktif.contains(e.relatedTarget)) return
      lepas()
    }

    document.addEventListener('pointerover', masuk)
    document.addEventListener('pointerout', keluar)
    document.addEventListener('pointerdown', lepas, true)
    document.addEventListener('keydown', lepas)
    window.addEventListener('scroll', lepas, true)
    window.addEventListener('resize', lepas)
    return () => {
      document.removeEventListener('pointerover', masuk)
      document.removeEventListener('pointerout', keluar)
      document.removeEventListener('pointerdown', lepas, true)
      document.removeEventListener('keydown', lepas)
      window.removeEventListener('scroll', lepas, true)
      window.removeEventListener('resize', lepas)
      lepas()
    }
  }, [])

  return tampil ? <TipLayang label={tampil.label} pos={tampil.pos} /> : null
}
