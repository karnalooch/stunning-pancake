'use strict'

// Same-tab demo marker only; no user, token, consent or stored result.
const recoveryKey = '4velo-E-pending-v1'
const recoveryFixture = new URLSearchParams(location.search).get('powrot')
function pendingConditions() {
  try {
    const value = sessionStorage.getItem(recoveryKey)
    return ['TEST-1','TEST-2'].includes(value) ? value : null
  } catch { return null }
}
function rememberConditions(version) {
  try {
    sessionStorage.setItem(recoveryKey,version)
    return pendingConditions() === version
  } catch { return false }
}
function clearPendingConditions() {
  try { sessionStorage.removeItem(recoveryKey) } catch {}
}
function readSimulatedConditions(version) {
  if (recoveryFixture === 'zmiana') return { version: 'TEST-2', outcome: 'different' }
  if (recoveryFixture === 'potwierdzony') return { version, outcome: 'confirmed' }
  return { version, outcome: 'pending' }
}
