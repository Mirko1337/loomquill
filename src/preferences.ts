import { online } from './brand'
export const settings = new Map<string, string>()
export const events = new EventTarget()
export let memoryOnly = false
export function fallback() {
  memoryOnly = true
  events.dispatchEvent(new Event('storage'))
}
export function notify(message: string) {
  events.dispatchEvent(new CustomEvent('warning', { detail: message }))
}
export const preferences = {
  getItem(key: string) {
    return online ? (settings.get(key) ?? null) : localStorage.getItem(key)
  },
  setItem(key: string, value: string) {
    if (!online) return localStorage.setItem(key, value)
    settings.set(key, value)
    events.dispatchEvent(new CustomEvent('preference', { detail: key }))
  },
}
