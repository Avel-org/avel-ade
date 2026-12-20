// Every value list the database stores, as `as const` arrays. Types come from these, and values.test.ts checks each
// list against the CHECK in migrations, so a value can't reach one side without the other.

export const leaseModes = ['pair', 'agent'] as const
/** A receipt keeps 'solo' while the factory still signs it (migration 0002). The ADE itself never takes a solo lease. */
export const receiptModes = ['solo', 'pair', 'agent'] as const
export const harnesses = ['claude_code', 'codex', 'gemini_cli', 'acp'] as const
export const agentRoles = ['driver', 'advisor', 'off'] as const

export const territoryKinds = ['owned', 'protected'] as const
export const leaseStates = ['active', 'handed_back', 'released', 'expired'] as const
export const receiptVerdicts = ['verified', 'failed'] as const
export const receiptTrust = ['sealed', 'split', 'client_hosted'] as const
export const proofFileNames = ['tests', 'hidden', 'checks', 'diff', 'log'] as const
export const agentAdapters = ['acp', 'stream_json'] as const
export const agentEfforts = ['normal', 'high'] as const
export const roomKinds = ['local', 'cloud'] as const
export const roomEgress = ['audit_only', 'enforce'] as const
export const roomStates = ['starting', 'ready', 'stopped', 'lost'] as const
export const sessionStates = ['active', 'lease_lost', 'handed_back', 'closed'] as const

export const eventTypes = [
  'session.started',
  'session.resumed',
  'session.ended',
  'lease.taken',
  'lease.mode_changed',
  'lease.lost',
  'lease.handed_back',
  'run.started',
  'run.paused',
  'run.resumed',
  'run.interrupted',
  'run.recovered',
  'run.stopped',
  'agent.state',
  'agent.plan',
  'agent.message',
  'agent.tool',
  'agent.usage',
  'person.edit',
  'person.command',
  'suggestion.proposed',
  'suggestion.resolved',
  'decision.raised',
  'decision.answered',
  'decision.expired',
  'boundary.refused',
  'boundary.kept',
  'boundary.opened',
  'preflight.local_finished',
  'preflight.advisory_answered',
  'review.requested',
  'review.finished',
  'code.committed',
  'code.synced',
  'handback.sent',
  'handback.accepted',
  'receipt.issued',
  'receipt.checked',
] as const
export const eventActors = ['person', 'agent', 'engine', 'factory'] as const

export const runRoles = ['driver', 'advisor'] as const
export const runStates = ['plan', 'working', 'command', 'needs'] as const
export const runEndReasons = ['finished', 'taken_over', 'stopped', 'failed'] as const
export const planStepStates = ['todo', 'doing', 'done', 'skipped'] as const
export const commandKinds = ['prompt', 'permission', 'apply_patch', 'run_checks', 'commit', 'factory_call'] as const
export const commandStates = ['pending', 'sent', 'done', 'failed', 'lost'] as const
export const suggestionStates = ['open', 'accepted', 'rejected', 'superseded'] as const
export const decisionOrigins = ['engine', 'factory'] as const
export const decisionKinds = ['two_way', 'one_way'] as const
export const decisionStates = ['open', 'answered', 'expired'] as const
export const choiceKeys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const
export const boundaryOps = ['read', 'write'] as const
export const boundaryAnswers = ['kept', 'opened'] as const
export const checkTriggers = ['person', 'agent'] as const
export const checkRunStates = ['running', 'done'] as const
export const checkKinds = ['typecheck', 'lint', 'locked_tests', 'boundary'] as const
export const checkResultStates = ['pass', 'fail'] as const
export const testResults = ['pass', 'fail', 'not_run'] as const
export const findingSeverities = ['note', 'suggest', 'concern'] as const
export const findingStates = ['open', 'taken', 'dismissed'] as const
export const handBackStates = ['confirmed', 'sent', 'accepted', 'receipt_issued', 'failed'] as const
export const receiptCheckResults = ['checked', 'void'] as const

export type LeaseMode = (typeof leaseModes)[number]
export type ReceiptMode = (typeof receiptModes)[number]
export type Harness = (typeof harnesses)[number]
export type AgentRole = (typeof agentRoles)[number]
export type LeaseState = (typeof leaseStates)[number]
export type SessionState = (typeof sessionStates)[number]
export type EventType = (typeof eventTypes)[number]
export type EventActor = (typeof eventActors)[number]
export type RunRole = (typeof runRoles)[number]
export type RunState = (typeof runStates)[number]
export type CommandKind = (typeof commandKinds)[number]
export type CommandState = (typeof commandStates)[number]
export type SuggestionState = (typeof suggestionStates)[number]
export type DecisionState = (typeof decisionStates)[number]
export type HandBackState = (typeof handBackStates)[number]
export type ReceiptCheckResult = (typeof receiptCheckResults)[number]

/** Which list each checked column stores, as `table.column`. The test reads the CHECKs and compares. */
export const checkedColumns: Readonly<Record<string, readonly string[]>> = {
  'territory_rule.kind': territoryKinds,
  'lease.mode': leaseModes,
  'lease.state': leaseStates,
  'receipt.verdict': receiptVerdicts,
  'receipt.trust': receiptTrust,
  'receipt.mode': receiptModes,
  'proof_file.name': proofFileNames,
  'receipt_agent.harness': harnesses,
  'receipt_agent.role': agentRoles,
  'agent_profile.harness': harnesses,
  'agent_profile.adapter': agentAdapters,
  'agent_profile.effort': agentEfforts,
  'agent_profile.default_role': agentRoles,
  'room.kind': roomKinds,
  'room.egress': roomEgress,
  'room.state': roomStates,
  'session.state': sessionStates,
  'event.type': eventTypes,
  'event.actor': eventActors,
  'agent_run.role': runRoles,
  'agent_run.state': runStates,
  'agent_run.end_reason': runEndReasons,
  'plan_step.state': planStepStates,
  'command.kind': commandKinds,
  'command.state': commandStates,
  'suggestion.state': suggestionStates,
  'decision.origin': decisionOrigins,
  'decision.kind': decisionKinds,
  'decision.state': decisionStates,
  'choice.key': choiceKeys,
  'boundary_attempt.op': boundaryOps,
  'boundary_attempt.answer': boundaryAnswers,
  'check_run.trigger': checkTriggers,
  'check_run.state': checkRunStates,
  'check_result.kind': checkKinds,
  'check_result.state': checkResultStates,
  'test_result.result': testResults,
  'review_finding.severity': findingSeverities,
  'review_finding.state': findingStates,
  'hand_back.state': handBackStates,
  'receipt_check.result': receiptCheckResults,
}
