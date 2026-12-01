/**
 * Speech to text for describing a random environment (plan 93), with the browser's Web Speech API when it has one.
 * The browser may send the audio to its own speech service (or recognise it on the device where it can); SagaCraft only
 * gets the text. No API: the DM types.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export type DescribeLanguage = 'en' | 'pt'

export const LOCALES: Record<DescribeLanguage, string> = { en: 'en-US', pt: 'pt-BR' }
export const LANGUAGE_NAMES: Record<DescribeLanguage, string> = { en: 'English', pt: 'Português (Brasil)' }

const LANGUAGE_KEY = 'sagacraft.describeLanguage'

/** The language last picked here; else the app's (when it's one of them), else the browser's; else English. */
export function initialLanguage(): DescribeLanguage {
  const kept = localStorage.getItem(LANGUAGE_KEY)
  if (kept === 'en' || kept === 'pt') return kept
  for (const lang of [document.documentElement.lang, navigator.language]) {
    if (/^pt/i.test(lang || '')) return 'pt'
    if (/^en/i.test(lang || '')) return 'en'
  }
  return 'en'
}

export const keepLanguage = (lang: DescribeLanguage) => localStorage.setItem(LANGUAGE_KEY, lang)

/* eslint-disable @typescript-eslint/no-explicit-any */
type Recognition = any
const recognitionClass = (): any => (typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)

export const speechAvailable = (): boolean => Boolean(recognitionClass())

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked for this site: allow it, or type the description.',
  'service-not-allowed': 'This browser won\'t recognise speech here: type the description.',
  'no-speech': 'Nothing was heard: try again, or type it.',
  'audio-capture': 'No microphone was found: type the description.',
  network: 'The browser\'s speech service couldn\'t be reached: type the description.',
  'language-not-supported': 'This browser can\'t recognise that language: type the description.',
}

/**
 * Listening: `start` (in a language, after `base`: the text so far by default) adds what's heard, live; `stop` ends
 * it, and `onDone` gets the text.
 */
export function useSpeech(text: string, setText: (text: string) => void, onDone: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const heard = useRef(text)
  const latest = useRef({ setText, onDone })
  latest.current = { setText, onDone }

  const start = useCallback(async (lang: DescribeLanguage, base: string = text) => {
    const Speech = recognitionClass()
    if (!Speech || recognition.current) return
    setError('')
    const rec: Recognition = new Speech()
    rec.lang = LOCALES[lang]
    rec.continuous = true
    rec.interimResults = true
    // On the device, where the browser can (nothing leaves it then)
    try {
      if (typeof Speech.available === 'function' && (await Speech.available({ langs: [LOCALES[lang]], processLocally: true })) === 'available') {
        rec.processLocally = true
      }
    } catch { /* the browser's service, then */ }
    const before = base.trim() ? `${base.trim()} ` : ''
    heard.current = base
    rec.onresult = (event: any) => {
      let said = ''
      for (let i = 0; i < event.results.length; i++) said += event.results[i][0].transcript
      heard.current = before + said.trim()
      latest.current.setText(heard.current)
    }
    rec.onerror = (event: any) => setError(ERRORS[event.error] ?? `Speech recognition stopped (${event.error}).`)
    rec.onend = () => {
      recognition.current = null
      setListening(false)
      if (heard.current.trim() && heard.current !== base) latest.current.onDone(heard.current)
    }
    recognition.current = rec
    setListening(true)
    try {
      rec.start()
    } catch (e) {
      recognition.current = null
      setListening(false)
      setError((e as Error).message)
    }
  }, [text])

  const stop = useCallback(() => recognition.current?.stop(), [])
  useEffect(() => () => recognition.current?.abort?.(), [])
  return { listening, error, start, stop, available: speechAvailable() }
}
