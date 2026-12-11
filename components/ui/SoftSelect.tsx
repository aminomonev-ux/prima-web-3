'use client'
// components/ui/SoftSelect.tsx
// Custom dropdown menggantikan native <select> untuk konteks yang butuh
// styling konsisten dengan dark theme PRIMA (native <option> tidak bisa di-style).
// Pair dengan CSS class .select-brutalist-soft + .soft-select-menu di globals.css.
// `multiple` = daftar centang yang tetap terbuka sampai diklik lagi (dipakai filter Cetak Renaksi).

import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Check } from 'lucide-react'

export interface SoftSelectOption<T extends string | number> {
  value: T
  label: string
}

interface PropsDasar<T extends string | number> {
  options:  SoftSelectOption<T>[]
  /** Label fallback kalau value tidak match options (jarang terjadi). */
  placeholder?: string
  /** Min-width trigger (default 160px). */
  minWidth?: number
  /** Disabled state. */
  disabled?: boolean
}

interface PropsTunggal<T extends string | number> extends PropsDasar<T> {
  multiple?: false
  value:    T
  onChange: (v: T) => void
}

interface PropsBanyak<T extends string | number> extends PropsDasar<T> {
  multiple: true
  values:   T[]
  onChangeValues: (v: T[]) => void
}

type Props<T extends string | number> = PropsTunggal<T> | PropsBanyak<T>

export default function SoftSelect<T extends string | number>(props: Props<T>) {
  const { options, placeholder = '—', minWidth = 160, disabled = false } = props
  const banyak = props.multiple === true
  const terpilih = banyak ? props.values : []
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    // Esc menutup daftar: fokus tetap di trigger, jadi didengar di dokumen seperti klik-luar.
    // Fase capture + stopPropagation: Esc yang menutup daftar tidak boleh ikut menutup modal
    // di belakangnya (pendengar Esc modal memakai fase bubble) — isian modal bisa hilang.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setOpen(false)
      // Seperti <select> bawaan: Esc menutup dan fokus balik ke trigger.
      wrapRef.current?.querySelector<HTMLButtonElement>('.soft-select-trigger')?.focus()
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const aktif = (v: T) => banyak ? terpilih.includes(v) : v === props.value
  const label = banyak
    ? (terpilih.length === 0 ? placeholder : terpilih.length === 1
      ? (options.find(o => o.value === terpilih[0])?.label ?? `${terpilih.length} dipilih`)
      : `${terpilih.length} dipilih`)
    : (options.find(o => o.value === props.value)?.label ?? placeholder)

  const pilih = (v: T) => {
    if (!banyak) { props.onChange(v); setOpen(false); return }
    props.onChangeValues(terpilih.includes(v) ? terpilih.filter(x => x !== v) : [...terpilih, v])
  }

  return (
    <div ref={wrapRef} className="soft-select" style={{ minWidth }}>
      <button
        type="button"
        className="select-brutalist-soft soft-select-trigger"
        onClick={() => !disabled && setOpen(o => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
      >
        <span className="soft-select-label">{label}</span>
        <ChevronDown className={`soft-select-chevron ${open ? 'open' : ''}`} size={12} />
      </button>
      {open && (
        <div className="soft-select-menu" role="listbox" aria-multiselectable={banyak || undefined}>
          {banyak && (
            <div className="soft-select-aksi">
              <button type="button" className="soft-select-aksi-btn" onClick={() => props.onChangeValues(options.map(o => o.value))}>
                Pilih semua
              </button>
              <button type="button" className="soft-select-aksi-btn" onClick={() => props.onChangeValues([])}>
                Kosongkan
              </button>
            </div>
          )}
          {options.map(opt => {
            const active = aktif(opt.value)
            // Trigger memotong nama panjang dengan elipsis; di daftar teksnya dibungkus utuh
            // (.soft-select-item-label) — `title=` bawaan browser dilarang (Gate J).
            return (
              <button
                type="button"
                key={String(opt.value)}
                role="option"
                aria-selected={active}
                className={`soft-select-item${active ? ' active' : ''}`}
                onClick={() => pilih(opt.value)}
              >
                <span className="soft-select-item-label">{opt.label}</span>
                {active && <Check size={12} className="soft-select-item-check" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
