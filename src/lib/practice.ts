// The practice mission's one fact worth keeping: whether this person finished it, so Missions can say so. Kept on this
// device; nothing about practice goes anywhere.
const KEY = 'avel.ade.practice'

export function practiceDone() {
  try {
    return localStorage.getItem(KEY) === 'done'
  } catch {
    return false
  }
}

export function setPracticeDone() {
  try {
    localStorage.setItem(KEY, 'done')
  } catch {
    /* not remembered: fine */
  }
}
