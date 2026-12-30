// Separate access paths for the current relationship, resolved episodes,
// revocations and original delivery receipts. None stores conversational
// content or a second mutable copy of a fact. A status change moves the
// entry into or out of its partial index in the same SQLite transaction.
// Keep the existing layer/status tie order for equal timestamps.
export const memoryDDL25 = Object.freeze([
  "CREATE INDEX IF NOT EXISTS memory_live25 ON nihilux_memory_v2(owner_openid,epoch,updated_at DESC,layer) WHERE status='active'",
  "CREATE INDEX IF NOT EXISTS intent_live25 ON nihilux_intents_v2(owner_openid,epoch,pinned DESC,updated_at DESC,status) WHERE status IN ('active','dormant')",
  "CREATE INDEX IF NOT EXISTS intent_closed25 ON nihilux_intents_v2(owner_openid,epoch,updated_at DESC,status) WHERE status IN ('fulfilled','cancelled')",
  // A later revision in ANY state can invalidate a resolved agreement.
  "CREATE INDEX IF NOT EXISTS intent_revision25 ON nihilux_intents_v2(owner_openid,epoch,created_at DESC)",
  // Withholding and forgetting must span every epoch belonging to this owner.
  "CREATE INDEX IF NOT EXISTS memory_withheld25 ON nihilux_memory_v2(owner_openid,updated_at DESC,epoch,layer) WHERE status='withheld'",
  "CREATE INDEX IF NOT EXISTS intent_withheld25 ON nihilux_intents_v2(owner_openid,updated_at DESC,epoch) WHERE status='withheld'",
  "CREATE INDEX IF NOT EXISTS intent_old_withheld25 ON nihilux_intents_v1(owner_openid,updated_at DESC,epoch) WHERE status='withheld'",
  "CREATE INDEX IF NOT EXISTS memory_forgot25 ON nihilux_intent_events(owner_openid) WHERE action='forget'",
  // Receipt ownership and epoch remain checked at lookup; store only task pointers.
  "CREATE INDEX IF NOT EXISTS memory_receipt25 ON chat_deliveries(source_task_id) WHERE source_task_id IS NOT NULL"
]);
