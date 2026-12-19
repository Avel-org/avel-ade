// Whether this device is signed in. Demo only: the engine's auth module will answer this (auth.status), with the token
// in the OS keychain. Nothing secret is kept here, just a flag.
const KEY = 'avel.ade.device'

export function isSignedIn() {
  try {
    return localStorage.getItem(KEY) === 'signed-in'
  } catch {
    return true // storage unavailable: don't lock the demo out
  }
}

export function setSignedIn(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, 'signed-in')
    else localStorage.removeItem(KEY)
  } catch {
    /* not remembered: fine */
  }
}

// First run: whether this device has seen the welcome, and whether it has looked for coding agents. Demo flags only;
// with the engine, the first is a setting and the second is agents.list being empty.
const WELCOMED = 'avel.ade.welcomed'
const SCANNED = 'avel.ade.scanned'

const flag = (key: string) => {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return true // storage unavailable: skip first run rather than loop on it
  }
}
const set = (key: string) => {
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* not remembered: fine */
  }
}

export const isWelcomed = () => flag(WELCOMED)
export const setWelcomed = () => set(WELCOMED)
export const hasScanned = () => flag(SCANNED)
export const setScanned = () => set(SCANNED)
