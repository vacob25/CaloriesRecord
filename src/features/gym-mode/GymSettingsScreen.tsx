import { Link } from 'react-router-dom'

import { updateGymSettings, useGymSettings } from '../../data/gymSettings'
import { EQUIPMENT_KEYS, EQUIPMENT_LABEL, type EquipmentKey } from '../../lib/exercises'
import { AUTO_CLOSE_CHOICES, KG_STEP_CHOICES, kgStepFor, REST_EXTEND_CHOICES } from '../../lib/gymSettings'
import { KG_STEP } from '../../lib/progression'
import { formatNumber } from '../../lib/numbers'
import { useWakeLock } from '../gym/useWakeLock'
import { Card } from './ui'

/** Gli attrezzi con un carico che sale a gradini (il corpo libero e gli elastici no). */
const LOADED: EquipmentKey[] = EQUIPMENT_KEYS.filter((key) => key !== 'bodyweight' && key !== 'bands' && key !== 'ball')

/**
 * Impostazioni della modalità Palestra (ADR-102): restano sul telefono e si cancellano all'uscita dall'account. Nessun valore
 * della scheda del coach si cambia da qui.
 */
export function GymSettingsScreen() {
  const settings = useGymSettings()
  const wake = useWakeLock(false)
  return (
    <>
      <header className="flex items-center gap-2 px-5 pt-6">
        <Link to="/palestra" aria-label="Indietro" className="-ml-2 flex size-11 items-center justify-center rounded-full text-ink-2">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
        <h1 className="flex-1 text-[28px] font-extrabold leading-tight">Impostazioni</h1>
      </header>

      <div className="space-y-3 px-5 pt-4">
        <Card label="Allenamento">
          <Choices
            legend="Chiudi da solo l’allenamento dimenticato dopo"
            hint="Diventa una bozza da confermare, chiusa all’ora dell’ultima attività."
            options={AUTO_CLOSE_CHOICES.map((hours) => ({ value: hours, label: `${hours} ore` }))}
            value={settings.autoCloseHours}
            onChange={(autoCloseHours) => updateGymSettings({ autoCloseHours })}
          />
          <Choices
            legend="Il pulsante del recupero aggiunge"
            options={REST_EXTEND_CHOICES.map((seconds) => ({ value: seconds, label: `+${seconds} s` }))}
            value={settings.restExtendSeconds}
            onChange={(restExtendSeconds) => updateGymSettings({ restExtendSeconds })}
          />
        </Card>

        <Card label="Segnali e movimento">
          <Toggle label="Suono a fine recupero e per il tempo" checked={settings.sound} onChange={(sound) => updateGymSettings({ sound })} />
          <Toggle label="Vibrazione" hint="Solo dove il telefono la permette: su iPhone Safari non vibra." checked={settings.vibration} onChange={(vibration) => updateGymSettings({ vibration })} />
          <Toggle
            label="Animazioni"
            hint="Spente anche quando il telefono ha “Riduci movimento” attivo."
            checked={settings.animations === 'system'}
            onChange={(on) => updateGymSettings({ animations: on ? 'system' : 'off' })}
          />
          {wake.supported && <Toggle label="Schermo sempre acceso durante l’allenamento" checked={wake.enabled} onChange={wake.setEnabled} />}
        </Card>

        <Card label="Gradino del carico">
          <p className="mb-2 text-[14px] text-ink-2">Quanto si muove il peso con + e − e di quanto sale quando la progressione dice di aumentare.</p>
          <ul className="divide-y divide-line">
            {LOADED.map((key) => (
              <li key={key}>
                <label className="flex min-h-12 items-center justify-between gap-3 text-[15px] font-semibold">
                  {EQUIPMENT_LABEL[key]}
                  <select
                    value={kgStepFor(settings, key)}
                    onChange={(event) => updateGymSettings({ kgStep: { ...settings.kgStep, [key]: Number(event.target.value) } })}
                    className="min-h-11 rounded-button border border-line bg-raised px-3 text-[15px] font-bold text-ink"
                  >
                    {KG_STEP_CHOICES.map((step) => (
                      <option key={step} value={step}>
                        {formatNumber(step, 2)} kg{step === KG_STEP[key] ? ' (predefinito)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        </Card>

        <p className="px-1 text-[13px] text-muted">Le unità restano kg. Le impostazioni valgono su questo telefono e si cancellano quando esci dall’account.</p>
      </div>
    </>
  )
}

function Choices<T extends number>({ legend, hint, options, value, onChange }: { legend: string; hint?: string; options: { value: T; label: string }[]; value: number; onChange: (value: T) => void }) {
  return (
    <fieldset className="mb-4 min-w-0 last:mb-0">
      <legend className="text-[15px] font-bold">{legend}</legend>
      {hint && <p className="text-[13px] text-muted">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-11 min-w-16 cursor-pointer items-center justify-center rounded-button border px-3 text-[15px] font-bold has-focus-visible:ring-2 has-focus-visible:ring-green ${option.value === value ? 'border-green bg-green text-surface' : 'border-line bg-raised text-ink'}`}
          >
            <input type="radio" name={legend} className="sr-only" checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center gap-3 py-1">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-6 shrink-0 accent-green" />
    </label>
  )
}
