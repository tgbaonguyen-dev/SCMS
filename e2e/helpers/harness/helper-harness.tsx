// Test-only page for e2e/specs/helpers.spec.ts. It is served by the Vite dev server in place of src/main.tsx (the spec fulfils the
// document of "/" with this entry) and renders the REAL shared Select and DatePicker components with fixed props, so the
// helpers of e2e/helpers/ are checked against the actual markup (Base UI, portal popups) without a backend and without
// touching application source. Not part of the application bundle: nothing under src/ imports it.
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import { DatePicker } from '@/components/ui/DatePicker'
import { Select } from '@/components/ui/Select'

export function Harness() {
  const [sport, setSport] = useState('badminton')
  const [slot, setSlot] = useState('s1')
  const [from, setFrom] = useState('')
  const [far, setFar] = useState('2031-06-14')
  const [bounded, setBounded] = useState('')
  return (
    <main style={{ padding: 24, display: 'grid', gap: 16, maxWidth: 420 }}>
      <label>
        Môn
        <Select value={sport} onChange={(event) => setSport(event.target.value)}>
          <option value="badminton">Cầu lông</option>
          <option value="swim">Bơi lội</option>
          <option value="swim-closed" disabled>Bơi lội (đã đóng)</option>
          <option value="yoga-1">Yoga</option>
          <option value="yoga-2">Yoga</option>
        </Select>
      </label>
      <label>
        Khung giờ
        <Select value={slot} onChange={(event) => setSlot(event.target.value)}>
          <option value="s1">Buổi #1 · sáng</option>
          <option value="s2">Buổi #2 · chiều</option>
        </Select>
      </label>
      <output data-testid="sport">{sport}</output>
      <output data-testid="slot">{slot}</output>

      <label>
        Từ ngày
        <DatePicker value={from} min="2026-12-10" max="2027-03-15" onChange={(event) => setFrom(event.target.value)} />
      </label>
      <label>
        Ngày xa
        <DatePicker value={far} onChange={(event) => setFar(event.target.value)} />
      </label>
      <label>
        Hạn tùy chọn
        <DatePicker value={bounded} min="2026-01-01" max="2026-12-31" onChange={(event) => setBounded(event.target.value)} />
      </label>
      <output data-testid="from">{from}</output>
      <output data-testid="far">{far}</output>
      <output data-testid="bounded">{bounded}</output>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Harness />)
