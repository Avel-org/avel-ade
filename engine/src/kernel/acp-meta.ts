// The keys the engine puts in an ACP request's `_meta`. Agents that honour them can tell a resend from a new request.

/** On `session/prompt`: the command's idempotency key. A resend carries the same one. */
export const IDEMPOTENCY_KEY = 'avel.dev/idempotencyKey'
