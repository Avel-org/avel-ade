// Ids: UUIDv7 text with a brand, so a LeaseId can't be passed where a SessionId is expected.
// Only this file makes ids. They sort by creation time, including several in the same millisecond (RFC 9562 §6.2,
// method 1: the 12 bits after the time are a counter that starts at a random value each millisecond).

import type { Clock } from './clock.ts'

declare const brand: unique symbol
export type Id<Kind extends string> = string & { readonly [brand]: Kind }

export type OrgId = Id<'org'>
export type UserId = Id<'user'>
export type MissionId = Id<'mission'>
export type ModuleId = Id<'module'>
export type LeaseId = Id<'lease'>
export type ReceiptId = Id<'receipt'>
export type DeviceId = Id<'device'>
export type AgentProfileId = Id<'agent_profile'>
export type RoomId = Id<'room'>
export type SessionId = Id<'session'>
export type EventId = Id<'event'>
export type RunId = Id<'agent_run'>
export type CommandId = Id<'command'>
export type SuggestionId = Id<'suggestion'>
export type DecisionId = Id<'decision'>
export type BoundaryAttemptId = Id<'boundary_attempt'>
export type CheckRunId = Id<'check_run'>
export type ReviewId = Id<'review'>
export type HandBackId = Id<'hand_back'>
export type ReceiptCheckId = Id<'receipt_check'>
export type HiddenPreflightId = Id<'hidden_preflight'>

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export type IdMaker = <Kind extends string>() => Id<Kind>

type Random = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>
const cryptoRandom: Random = (bytes) => crypto.getRandomValues(bytes)

/** Makes ids from the given clock. Each engine has one; tests make their own with a test clock. */
export function idMaker(clock: Clock, random: Random = cryptoRandom): IdMaker {
  let lastMs = -1
  let counter = 0
  return <Kind extends string>() => {
    let ms = clock.now()
    if (ms < lastMs) ms = lastMs // the system clock stepped back: keep the order
    if (ms === lastMs) {
      counter += 1
      if (counter > 0xfff) {
        // 4096 ids in one millisecond: borrow the next one rather than break the order
        ms += 1
        counter = random(new Uint8Array(2)).reduce((a, b) => (a << 8) | b, 0) & 0x7ff
      }
    } else {
      // start low enough that the counter has room to count up
      counter = random(new Uint8Array(2)).reduce((a, b) => (a << 8) | b, 0) & 0x7ff
    }
    lastMs = ms

    const bytes = random(new Uint8Array(16))
    const time = BigInt(ms)
    for (let i = 0; i < 6; i++) bytes[i] = Number((time >> BigInt(8 * (5 - i))) & 0xffn)
    bytes[6] = 0x70 | ((counter >> 8) & 0x0f)
    bytes[7] = counter & 0xff
    bytes[8] = 0x80 | (bytes[8]! & 0x3f)

    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Id<Kind>
  }
}

/** Checks text from outside (the factory, the UI) before treating it as an id. */
export function parseId<Kind extends string>(text: string): Id<Kind> | undefined {
  return UUID_V7.test(text) ? (text as Id<Kind>) : undefined
}
