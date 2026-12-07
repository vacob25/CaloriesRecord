import { useEffect, useRef } from 'react'

import { getGymSettings } from '../../data/gymSettings'

// Segnali di fine recupero e di cambio fase del tempo. Il suono (WebAudio) funziona anche su iPhone dopo un tocco dell'utente;
// la vibrazione è solo un extra: iOS Safari non ha la Vibration API, quindi non ci si affida mai (ADR-098).

let audio: AudioContext | null = null

/** Un "bip" breve. Se il browser non lo permette (nessun tocco prima, schermo bloccato) non succede nulla. Suono e vibrazione
 * si spengono separatamente nelle impostazioni della palestra. */
export function beep(frequency = 880, ms = 140): void {
  const { sound, vibration } = getGymSettings()
  if (sound) playTone(frequency, ms)
  if (!vibration) return
  try {
    navigator.vibrate?.(30)
  } catch {
    // Idem.
  }
}

function playTone(frequency: number, ms: number): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    audio ??= new Ctor()
    if (audio.state === 'suspended') void audio.resume()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.frequency.value = frequency
    gain.gain.value = 0.15
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + ms / 1000)
  } catch {
    // Il segnale è un extra.
  }
}

/** Suona una volta quando `done` passa da falso a vero (fine del recupero). `key` cambia a ogni nuovo recupero. */
export function useRestCue(done: boolean, key: string | null): void {
  const fired = useRef<string | null>(null)
  useEffect(() => {
    if (!done || key === null || fired.current === key) return
    fired.current = key
    beep(988, 220)
  }, [done, key])
}
