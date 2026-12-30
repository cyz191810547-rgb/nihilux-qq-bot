-- Nihilux · 6.3astra 制作 · AGPL-3.0-only
-- Fresh databases only. No transcripts, identities or operational counters.

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('chat', 'search')),
  input_text TEXT NOT NULL,
  request_json TEXT,
  output_text TEXT,
  state TEXT NOT NULL DEFAULT 'queued',
  active INTEGER NOT NULL DEFAULT 1,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  response_id TEXT UNIQUE,
  error_code TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER,
  output_tokens INTEGER,
  search_calls INTEGER,
  budget_month TEXT,
  settled_month TEXT,
  reserved_micros INTEGER NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  budget_micros INTEGER NOT NULL DEFAULT 0 CHECK (budget_micros >= 0),
  settled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  next_run_at INTEGER NOT NULL,
  lease_token TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0
, context_version INTEGER NOT NULL DEFAULT 1, context_workset_id TEXT, context_output_cursor INTEGER, context_finalize_token TEXT);

CREATE TABLE IF NOT EXISTS model_events (
  webhook_id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  response_id TEXT NOT NULL,
  task_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  processed_at INTEGER
);

CREATE TABLE IF NOT EXISTS input_files (
  task_id TEXT NOT NULL,
  file_index INTEGER NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  source_url TEXT NOT NULL,
  declared_size INTEGER,
  actual_size INTEGER,
  openai_file_id TEXT,
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (task_id, file_index)
);

CREATE TABLE IF NOT EXISTS generated_files (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  state TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS file_chunks (
  file_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (file_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS outbox_files (
  outbox_id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  qq_file_info TEXT,
  qq_file_expires_at INTEGER
);

CREATE TABLE IF NOT EXISTS outbox_pages (
  outbox_id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  page INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS task_tool_usage (
  task_id TEXT PRIMARY KEY,
  code_calls INTEGER NOT NULL,
  container_count INTEGER NOT NULL,
  container_micros INTEGER NOT NULL,
  accounting TEXT NOT NULL DEFAULT 'conservative_lifetime',
  recorded_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_memories (
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 0 CHECK (version >= 0),
  summary_json TEXT NOT NULL DEFAULT '{"goals":[],"preferences":[],"facts":[],"decisions":[],"corrections":[],"open_questions":[],"artifacts":[]}',
  memory_markdown TEXT NOT NULL DEFAULT '',
  source_count INTEGER NOT NULL DEFAULT 0 CHECK (source_count >= 0),
  last_run_id TEXT,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_openid, epoch)
);

CREATE TABLE IF NOT EXISTS memory_runs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  base_version INTEGER NOT NULL,
  source_task_ids_json TEXT NOT NULL,
  source_digest TEXT NOT NULL,
  request_json TEXT NOT NULL,
  response_id TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'prepared',
  reserved_micros INTEGER NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  budget_micros INTEGER NOT NULL DEFAULT 0 CHECK (budget_micros >= 0),
  settled INTEGER NOT NULL DEFAULT 0,
  budget_month TEXT,
  settled_month TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  summary_json TEXT,
  memory_markdown TEXT,
  committed_version INTEGER,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (task_id, base_version)
);

CREATE TABLE IF NOT EXISTS memory_coverage (
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  task_id TEXT NOT NULL,
  memory_version INTEGER NOT NULL,
  run_id TEXT NOT NULL,
  PRIMARY KEY (owner_openid, epoch, task_id)
);

CREATE TABLE IF NOT EXISTS chat_events (
  event_key TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  user_text TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('user', 'command')),
  reference_json TEXT,
  received_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_deliveries (
  outbox_id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  message_id TEXT NOT NULL,
  content TEXT NOT NULL,
  source_task_id TEXT,
  delivered_at INTEGER NOT NULL,
  observed_event_order INTEGER NOT NULL, reference_id TEXT,
  UNIQUE (owner_openid, epoch, message_id)
);

CREATE TABLE IF NOT EXISTS task_chat_context (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS delegation_rounds (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  round_no INTEGER NOT NULL,
  root_response_id TEXT NOT NULL UNIQUE,
  calls_json TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (task_id, round_no)
);

CREATE TABLE IF NOT EXISTS delegation_runs (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  round_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('root','child')),
  privacy TEXT NOT NULL CHECK (privacy IN ('shared','private')),
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  call_id TEXT NOT NULL,
  job_index INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL DEFAULT '',
  brief TEXT NOT NULL DEFAULT '',
  request_json TEXT NOT NULL,
  response_id TEXT UNIQUE,
  state TEXT NOT NULL DEFAULT 'prepared',
  approval_state TEXT,
  approved_at INTEGER,
  approval_used_at INTEGER,
  reserved_micros INTEGER NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  budget_micros INTEGER NOT NULL DEFAULT 0 CHECK (budget_micros >= 0),
  settled INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER,
  output_tokens INTEGER,
  search_calls INTEGER,
  code_calls INTEGER,
  container_count INTEGER,
  container_micros INTEGER,
  quota_day TEXT,
  quota_settled_day TEXT,
  quota_reserved_tokens INTEGER NOT NULL DEFAULT 0,
  quota_tokens INTEGER NOT NULL DEFAULT 0,
  quota_settled INTEGER NOT NULL DEFAULT 0,
  result_text TEXT,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (task_id, kind, call_id, job_index)
);

CREATE TABLE IF NOT EXISTS delegation_decisions (
  event_key TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  approved INTEGER NOT NULL CHECK (approved IN (0,1)),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS task_reasoning (
  task_id TEXT PRIMARY KEY,
  effort TEXT NOT NULL CHECK (effort IN ('low','medium','high','xhigh','max'))
);

CREATE TABLE IF NOT EXISTS workspace_skill_registrations (
  name TEXT NOT NULL,
  source_version TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'planned'
    CHECK (state IN ('planned', 'uploading', 'ready', 'verify_pending', 'upload_unknown')),
  skill_id TEXT,
  skill_version TEXT,
  error_code TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (name, source_version)
);

CREATE TABLE IF NOT EXISTS workspace_roots (
  id TEXT PRIMARY KEY, owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL, project_id TEXT NOT NULL,
  settings_hash TEXT NOT NULL, source_workspace_id TEXT, state TEXT NOT NULL DEFAULT 'planned',
  create_json TEXT NOT NULL, session_id TEXT UNIQUE, environment_id TEXT,
  last_completed_task_id TEXT, error_json TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_task_runs (
  task_id TEXT PRIMARY KEY, owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL, project_id TEXT NOT NULL,
  workspace_id TEXT, source_task_id TEXT, state TEXT NOT NULL DEFAULT 'preparing',
  snapshot_json TEXT, input_json TEXT, submission_key TEXT, baseline_json TEXT NOT NULL DEFAULT '[]',
  turn_id TEXT, install_index INTEGER NOT NULL DEFAULT 0, install_pending INTEGER NOT NULL DEFAULT 0,
  admitted INTEGER NOT NULL DEFAULT 0, cancel_sent INTEGER NOT NULL DEFAULT 0,
  items_after TEXT, items_done INTEGER NOT NULL DEFAULT 0, artifacts_after TEXT,
  artifacts_done INTEGER NOT NULL DEFAULT 0, result_json TEXT, error_code TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_artifacts (
  artifact_id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, task_id TEXT NOT NULL,
  session_id TEXT NOT NULL, environment_id TEXT NOT NULL, turn_id TEXT NOT NULL,
  path TEXT NOT NULL, size_bytes INTEGER NOT NULL, file_id TEXT NOT NULL UNIQUE,
  visibility TEXT NOT NULL DEFAULT 'internal', state TEXT NOT NULL DEFAULT 'pending',
  sha256 TEXT, error_code TEXT, created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_events (
  webhook_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, event_type TEXT NOT NULL,
  session_id TEXT NOT NULL, task_id TEXT NOT NULL, received_at INTEGER NOT NULL, processed_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  owner_openid TEXT UNIQUE,
  epoch INTEGER NOT NULL DEFAULT 1,
  halted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'private' CHECK (kind IN ('private','group')),
  target_id TEXT,
  proactive_enabled INTEGER NOT NULL DEFAULT 0 CHECK (proactive_enabled IN (0,1)),
  last_proactive_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat_options (
  id INTEGER PRIMARY KEY,
  search_enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS reasoning_options (
  id INTEGER PRIMARY KEY,
  effort TEXT NOT NULL DEFAULT 'max' CHECK (effort IN ('low','medium','high','xhigh','max'))
);

CREATE TABLE IF NOT EXISTS events (
  event_key TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  msg_id TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  reply_deadline INTEGER NOT NULL,
  processed INTEGER NOT NULL DEFAULT 0,
  actor_openid TEXT,
  conversation_kind TEXT NOT NULL DEFAULT 'private' CHECK (conversation_kind IN ('private','group')),
  target_id TEXT,
  reference_id TEXT,
  proactive INTEGER NOT NULL DEFAULT 0 CHECK (proactive IN (0,1)),
  UNIQUE (owner_openid,msg_id)
);

CREATE TABLE IF NOT EXISTS outbox (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  task_id TEXT,
  owner_openid TEXT NOT NULL,
  msg_id TEXT NOT NULL,
  msg_seq INTEGER NOT NULL CHECK (msg_seq BETWEEN 1 AND 5),
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_run_at INTEGER NOT NULL,
  deadline INTEGER NOT NULL,
  lease_token TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  UNIQUE (owner_openid,msg_id,msg_seq)
);

CREATE TABLE IF NOT EXISTS proactive_runs (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  state TEXT NOT NULL,
  request_json TEXT NOT NULL,
  response_id TEXT UNIQUE,
  should_reply INTEGER,
  cancel_attempts INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  budget_micros INTEGER NOT NULL DEFAULT 0,
  settled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
, accepted_at INTEGER, schema_version INTEGER NOT NULL DEFAULT 1, decision_json TEXT);

CREATE TABLE IF NOT EXISTS task_notifications (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  next_wakeup_at INTEGER NOT NULL DEFAULT 0,
  wakeup_claim_until INTEGER NOT NULL DEFAULT 0,
  wakeup_claim_token TEXT
);

CREATE TABLE IF NOT EXISTS outbox_delivery (
  outbox_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('passive','active')),
  purpose TEXT NOT NULL CHECK (purpose IN ('ack','queued_ack','progress','result')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS math_render_runs (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  project_id TEXT,
  source_backend TEXT NOT NULL CHECK (source_backend IN ('responses','agents')),
  source_response_id TEXT,
  source_result_json TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  source_file_ids_json TEXT NOT NULL DEFAULT '[]',
  render_request_json TEXT,
  response_id TEXT UNIQUE,
  response_json TEXT,
  state TEXT NOT NULL DEFAULT 'prepared',
  post_attempts INTEGER NOT NULL DEFAULT 0 CHECK (post_attempts BETWEEN 0 AND 1),
  post_claim_token TEXT,
  cancel_attempts INTEGER NOT NULL DEFAULT 0 CHECK (cancel_attempts BETWEEN 0 AND 3),
  reserved_micros INTEGER NOT NULL DEFAULT 0 CHECK (reserved_micros >= 0),
  budget_micros INTEGER NOT NULL DEFAULT 0 CHECK (budget_micros >= 0),
  settled INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0,1)),
  charge_json TEXT,
  usage_json TEXT,
  render_file_ids_json TEXT NOT NULL DEFAULT '[]',
  validation_json TEXT NOT NULL DEFAULT '[]',
  display_text TEXT,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  parent_finalized_at INTEGER
);

CREATE TABLE IF NOT EXISTS observed_file_uploads (
  source_task_id TEXT NOT NULL,
  file_index INTEGER NOT NULL CHECK (file_index BETWEEN 0 AND 3),
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  project_id TEXT NOT NULL,
  requested_by_task_id TEXT NOT NULL,
  source_fingerprint TEXT NOT NULL,
  claim_token TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('uploading','ready','unknown','failed')),
  openai_file_id TEXT,
  actual_size INTEGER,
  expires_at INTEGER,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (source_task_id,file_index)
);

CREATE TABLE IF NOT EXISTS context_inputs (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  intake_task_id TEXT UNIQUE,
  legacy_task_id TEXT,
  source_kind TEXT NOT NULL DEFAULT 'qq' CHECK (source_kind IN ('qq','legacy')),
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  actor_openid TEXT NOT NULL,
  raw_text TEXT,
  user_text TEXT NOT NULL,
  reference_json TEXT,
  reference_task_id TEXT,
  reference_work_ids_json TEXT NOT NULL DEFAULT '[]',
  raw_attachments_json TEXT NOT NULL DEFAULT '[]',
  input_error TEXT,
  state TEXT NOT NULL DEFAULT 'captured'
    CHECK (state IN ('captured','classified','silent','rejected','control','cancelled','interrupted')),
  captured_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  classified_at INTEGER
);

CREATE TABLE IF NOT EXISTS context_input_files (
  input_id TEXT NOT NULL,
  file_index INTEGER NOT NULL CHECK (file_index BETWEEN 0 AND 3),
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  source_url TEXT,
  declared_size INTEGER,
  legacy_task_id TEXT,
  legacy_file_index INTEGER,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (input_id,file_index)
);

CREATE TABLE IF NOT EXISTS context_worksets (
  id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  creator_actor_openid TEXT NOT NULL,
  created_input_id TEXT NOT NULL,
  current_task_id TEXT,
  next_task_id TEXT,
  accepted_cursor INTEGER NOT NULL DEFAULT 0 CHECK (accepted_cursor>=0),
  submitted_cursor INTEGER NOT NULL DEFAULT 0 CHECK (submitted_cursor>=0 AND submitted_cursor<=accepted_cursor),
  consumed_cursor INTEGER NOT NULL DEFAULT 0 CHECK (consumed_cursor>=0 AND consumed_cursor<=submitted_cursor),
  closed_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS context_workset_inputs (
  workset_id TEXT NOT NULL,
  input_id TEXT NOT NULL,
  cursor INTEGER NOT NULL CHECK (cursor>=1),
  relation TEXT NOT NULL CHECK (relation IN ('new_task','add_to_task','clarify_task','material')),
  accepted_by_input_id TEXT NOT NULL,
  accepted_at INTEGER NOT NULL,
  PRIMARY KEY (workset_id,input_id),
  UNIQUE (workset_id,cursor)
);

CREATE TABLE IF NOT EXISTS context_input_batches (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  workset_id TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  native_session_id TEXT NOT NULL,
  native_turn_id TEXT,
  completion_turn_id TEXT,
  from_cursor INTEGER NOT NULL CHECK (from_cursor>=0),
  through_cursor INTEGER NOT NULL CHECK (through_cursor>from_cursor),
  expected_submitted_cursor INTEGER NOT NULL CHECK (expected_submitted_cursor=from_cursor),
  expected_consumed_cursor INTEGER NOT NULL CHECK (expected_consumed_cursor>=0 AND expected_consumed_cursor<=from_cursor),
  input_ids_json TEXT NOT NULL,
  input_digest TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('claimed','submitted','consumed','submission_unknown','failed','cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  consumed_at INTEGER
);

CREATE TABLE IF NOT EXISTS context_memory_revisions (
  owner_openid TEXT NOT NULL,
  memory_key TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  kind TEXT NOT NULL CHECK (kind IN ('goal','preference','fact','decision','correction','reference')),
  status TEXT NOT NULL CHECK (status IN ('confirmed','inference','unknown')),
  text TEXT NOT NULL,
  sources_json TEXT NOT NULL,
  actor_label TEXT,
  source_event_order INTEGER NOT NULL,
  created_event_order INTEGER NOT NULL,
  task_id TEXT NOT NULL,
  operation_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_openid,memory_key,revision)
);

CREATE TABLE IF NOT EXISTS context_maintenance_state (
  owner_openid TEXT PRIMARY KEY,
  cursor_event_order INTEGER NOT NULL DEFAULT 0 CHECK (cursor_event_order >= 0),
  maintenance_due INTEGER NOT NULL DEFAULT 0 CHECK (maintenance_due IN (0,1)),
  last_observed_event_order INTEGER NOT NULL DEFAULT 0 CHECK (last_observed_event_order >= 0),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS context_read_receipts (
  task_id TEXT NOT NULL,
  event_order INTEGER NOT NULL,
  source_digest TEXT NOT NULL,
  source_updated_at INTEGER NOT NULL,
  next_offset INTEGER NOT NULL CHECK (next_offset >= 0),
  total_chars INTEGER NOT NULL CHECK (total_chars >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (task_id,event_order)
);

CREATE TABLE IF NOT EXISTS context_memory_operations (
  operation_key TEXT PRIMARY KEY,
  claim_token TEXT NOT NULL,
  task_id TEXT NOT NULL,
  owner_openid TEXT NOT NULL,
  arguments_sha256 TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_context_runs (
  task_id TEXT PRIMARY KEY, workset_id TEXT NOT NULL, policy_version INTEGER NOT NULL DEFAULT 2,
  submitted_cursor INTEGER NOT NULL DEFAULT 0, consumed_cursor INTEGER NOT NULL DEFAULT 0,
  initial_context_json TEXT NOT NULL, active_batch_key TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_context_input_receipts (
  batch_key TEXT PRIMARY KEY, task_id TEXT NOT NULL, workspace_id TEXT NOT NULL,
  from_cursor INTEGER NOT NULL, through_cursor INTEGER NOT NULL,
  marker TEXT NOT NULL UNIQUE, input_json TEXT NOT NULL, input_hash TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'planned', turn_id TEXT, scan_after TEXT,
  error_code TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE(task_id,through_cursor)
);

CREATE TABLE IF NOT EXISTS agent_context_turns (
  session_id TEXT NOT NULL, turn_id TEXT NOT NULL, task_id TEXT NOT NULL,
  through_cursor INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL,
  result_json TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY(session_id,turn_id)
);

CREATE TABLE IF NOT EXISTS agent_context_function_calls (
  call_key TEXT PRIMARY KEY, task_id TEXT NOT NULL, workspace_id TEXT NOT NULL,
  session_id TEXT NOT NULL, turn_id TEXT NOT NULL, call_id TEXT NOT NULL,
  name TEXT NOT NULL, arguments_json TEXT NOT NULL, arguments_hash TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'planned', result_json TEXT, error_code TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  UNIQUE(session_id,turn_id,call_id)
);

CREATE TABLE IF NOT EXISTS agent_context_file_installs (
  workspace_id TEXT NOT NULL, artifact_id TEXT NOT NULL, identity_hash TEXT NOT NULL,
  task_id TEXT NOT NULL, path TEXT NOT NULL, size_bytes INTEGER,
  state TEXT NOT NULL DEFAULT 'planned', error_code TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY(workspace_id,artifact_id,identity_hash), UNIQUE(workspace_id,path)
);

CREATE TABLE IF NOT EXISTS math_render_native_runs (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  project_id TEXT NOT NULL,
  run_key TEXT NOT NULL UNIQUE,
  create_json TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'prepared',
  session_id TEXT UNIQUE,
  environment_id TEXT,
  turn_id TEXT,
  turn_json TEXT,
  items_after TEXT,
  items_done INTEGER NOT NULL DEFAULT 0,
  items_json TEXT NOT NULL DEFAULT '[]',
  artifacts_after TEXT,
  artifacts_done INTEGER NOT NULL DEFAULT 0,
  artifacts_json TEXT NOT NULL DEFAULT '[]',
  cached_json TEXT NOT NULL DEFAULT '[]',
  cancel_sent INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS private_scene_terms (
  lookup_key TEXT NOT NULL CHECK (length(lookup_key)=24),
  delivery_order INTEGER NOT NULL CHECK (delivery_order>0),
  PRIMARY KEY (lookup_key,delivery_order)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_persona_events_v1 (
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  event_order INTEGER NOT NULL CHECK (event_order > 0),
  outbox_id TEXT NOT NULL UNIQUE REFERENCES chat_deliveries(outbox_id) ON DELETE CASCADE,
  delivered_at INTEGER NOT NULL CHECK (delivered_at >= 0),
  source_digest TEXT NOT NULL CHECK (length(source_digest) = 64),
  change_json TEXT NOT NULL CHECK (json_valid(change_json) AND length(change_json) <= 1024),
  PRIMARY KEY (owner_openid,epoch,event_order)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_life_marks_v1 (
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  event_order INTEGER NOT NULL CHECK (event_order > 0),
  outbox_id TEXT NOT NULL UNIQUE REFERENCES chat_deliveries(outbox_id) ON DELETE CASCADE,
  delivered_at INTEGER NOT NULL CHECK (delivered_at >= 0),
  lasting INTEGER NOT NULL DEFAULT 1 CHECK (lasting IN (0,1)),
  source_digest TEXT NOT NULL CHECK (length(source_digest) = 64),
  patch_digest TEXT NOT NULL CHECK (length(patch_digest) = 64),
  PRIMARY KEY (owner_openid,epoch,event_order)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_model_options_v1 (
  owner_openid TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK(mode IN ('astra','mixed','deepseek')),
  daily_limit INTEGER NOT NULL DEFAULT 3 CHECK(daily_limit BETWEEN 0 AND 999),
  event_key TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS qq_task_models_v1 (
  task_id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('astra','mixed','deepseek')),
  provider TEXT CHECK(provider IN ('astra','deepseek')),
  reason TEXT,
  chosen_day TEXT,
  recovery INTEGER NOT NULL DEFAULT 0 CHECK(recovery IN (0,1)),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS qq_model_options_v2 (
  owner_openid TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('astra','mixed','deepseek')),
  daily_limit INTEGER DEFAULT NULL CHECK(daily_limit IS NULL OR
    (typeof(daily_limit)='integer' AND daily_limit BETWEEN 0 AND 999)),
  event_key TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS nihilux_memory_v2 (
      id TEXT PRIMARY KEY,
      owner_openid TEXT NOT NULL,
      epoch INTEGER NOT NULL,
      layer TEXT NOT NULL CHECK(layer IN ('user_dyad','stance_evolution','tacit_rules')),
      topic_key TEXT NOT NULL,
      content TEXT NOT NULL,
      evidence_orders_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','superseded','withheld')),
      supersedes_id TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    , retrieval_meaning TEXT, retrieval_vector TEXT);

CREATE TABLE IF NOT EXISTS nihilux_memory_checkpoints (
      owner_openid TEXT NOT NULL,
      epoch INTEGER NOT NULL,
      last_consolidated_order INTEGER NOT NULL DEFAULT 0,
      lease_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY(owner_openid, epoch)
    );

CREATE TABLE IF NOT EXISTS nihilux_lore_v1 (
    id TEXT PRIMARY KEY, owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL,
    topic_key TEXT NOT NULL, node_id TEXT,
    kind TEXT NOT NULL CHECK(kind IN ('fact','interpretation','gap')),
    source TEXT NOT NULL CHECK(source IN ('user_view','web','self_reflection')),
    claim TEXT NOT NULL, my_take TEXT,
    evidence_json TEXT NOT NULL DEFAULT '{}',
    support INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK(status IN ('candidate','verified','held','rejected','retired')),
    first_seen INTEGER NOT NULL, updated_at INTEGER NOT NULL, reviewed_at INTEGER);

CREATE TABLE IF NOT EXISTS nihilux_lore_quota_v1 (owner_openid TEXT NOT NULL, day TEXT NOT NULL,
    research INTEGER NOT NULL DEFAULT 0, promotions INTEGER NOT NULL DEFAULT 0,
    lease_until INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(owner_openid, day));

CREATE TABLE IF NOT EXISTS nihilux_intents_v1 (
  id TEXT PRIMARY KEY,
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  topic_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('agreement','wish','unfinished')),
  content TEXT NOT NULL,
  evidence_orders_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','fulfilled','cancelled','withheld')),
  supersedes_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS nihilux_intents_v2 (
    id TEXT PRIMARY KEY,
    owner_openid TEXT NOT NULL,
    epoch INTEGER NOT NULL,
    topic_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('agreement','wish','unfinished')),
    parties TEXT NOT NULL DEFAULT 'mutual' CHECK (parties IN ('mutual','self','user')),
    importance INTEGER NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
    pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1)),
    content TEXT NOT NULL,
    cues_json TEXT NOT NULL DEFAULT '[]',
    due_at INTEGER,
    evidence_orders_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','dormant','fulfilled','cancelled','renegotiated','withheld')),
    supersedes_id TEXT,
    recall_count INTEGER NOT NULL DEFAULT 0,
    last_recalled_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  , retrieval_meaning TEXT, retrieval_vector TEXT);

CREATE TABLE IF NOT EXISTS nihilux_intent_events (
    id TEXT PRIMARY KEY,
    intent_id TEXT NOT NULL,
    owner_openid TEXT NOT NULL,
    epoch INTEGER NOT NULL,
    topic_key TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('create','renegotiate','fulfill','cancel','dormant','wake','forget')),
    actor TEXT NOT NULL DEFAULT 'system' CHECK (actor IN ('user','mutual','self','system')),
    prev_status TEXT,
    new_status TEXT NOT NULL,
    evidence_orders_json TEXT NOT NULL DEFAULT '[]',
    note TEXT,
    created_at INTEGER NOT NULL
  );

CREATE TABLE IF NOT EXISTS nihilux_archive13_47 (
  source_id TEXT PRIMARY KEY, medium TEXT NOT NULL, label TEXT NOT NULL, body TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS nihilux_subject_state_v1 (
      owner_openid TEXT NOT NULL,
      epoch INTEGER NOT NULL,
      ongoing_thread TEXT NOT NULL DEFAULT '',
      self_mood TEXT NOT NULL DEFAULT '',
      last_move_kind TEXT NOT NULL DEFAULT '',
      same_move_streak INTEGER NOT NULL DEFAULT 0,
      last_move_summary TEXT NOT NULL DEFAULT '',
      last_expectation TEXT NOT NULL DEFAULT '',
      outcome_delta TEXT NOT NULL DEFAULT '',
      active_impulses_json TEXT NOT NULL DEFAULT '[]',
      internalized_views_json TEXT NOT NULL DEFAULT '[]',
      last_user_at INTEGER NOT NULL DEFAULT 0,
      last_bot_at INTEGER NOT NULL DEFAULT 0,
      last_turn_order INTEGER NOT NULL DEFAULT 0,
      afterthought_for_order INTEGER NOT NULL DEFAULT 0,
      lease_until INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (owner_openid, epoch)
    );

CREATE TABLE IF NOT EXISTS nihilux_proactive_outreach_v1 (
      id TEXT PRIMARY KEY,
      owner_openid TEXT NOT NULL,
      epoch INTEGER NOT NULL,
      day TEXT NOT NULL,
      trigger_kind TEXT NOT NULL CHECK(trigger_kind IN ('impulse','afterthought','intent_due')),
      trigger_summary TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL CHECK(state IN ('pending','sending','sent','cancelled','quota_blocked','failed')),
      after_event_order INTEGER NOT NULL,
      message_id TEXT,
      reference_id TEXT,
      provider TEXT,
      astra_micros INTEGER NOT NULL DEFAULT 0,
      error_code TEXT,
      scheduled_after INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      delivered_at INTEGER,
      updated_at INTEGER NOT NULL
    );

CREATE TABLE IF NOT EXISTS nihilux_stance_ledger_v1 (
        task_id TEXT PRIMARY KEY,
        owner_openid TEXT NOT NULL,
        epoch INTEGER NOT NULL,
        event_order INTEGER NOT NULL,
        intent_id TEXT NOT NULL,
        origin_order INTEGER NOT NULL,
        revision TEXT NOT NULL CHECK(revision IN ('fresh','keep','revise','abandon')),
        stance_json TEXT NOT NULL,
        provider TEXT NOT NULL,
        astra_micros INTEGER NOT NULL DEFAULT 0,
        delivered INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        delivered_at INTEGER
      );

CREATE TABLE IF NOT EXISTS qq_d1_day24 (
  day_utc INTEGER PRIMARY KEY,
  reads INTEGER NOT NULL,
  writes INTEGER NOT NULL,
  background_reads INTEGER NOT NULL,
  max_statement INTEGER NOT NULL,
  samples INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS qq_schema25 (
  feature TEXT PRIMARY KEY, verified_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_cursor25 (
    stream INTEGER PRIMARY KEY CHECK(stream IN (1,2)),
    high INTEGER NOT NULL CHECK(high>=0)
  );

CREATE TABLE IF NOT EXISTS qq_activity25 (
    day_utc INTEGER PRIMARY KEY,
    private_inputs INTEGER NOT NULL DEFAULT 0, group_inputs INTEGER NOT NULL DEFAULT 0,
    unmentioned_group INTEGER NOT NULL DEFAULT 0,
    first_replies INTEGER NOT NULL DEFAULT 0, task_bubbles INTEGER NOT NULL DEFAULT 0,
    other_receipts INTEGER NOT NULL DEFAULT 0, timed_replies INTEGER NOT NULL DEFAULT 0,
    first_ms INTEGER NOT NULL DEFAULT 0
  );

CREATE TABLE IF NOT EXISTS nihilux_archive25_state (
    id INTEGER PRIMARY KEY CHECK(id=1), generation INTEGER NOT NULL, pages INTEGER NOT NULL,
    high TEXT, done INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    guards TEXT NOT NULL CHECK(json_valid(guards))
  );

CREATE TABLE IF NOT EXISTS nihilux_archive25_ids (
    page INTEGER PRIMARY KEY, generation INTEGER NOT NULL, ids TEXT NOT NULL
  );

CREATE TABLE IF NOT EXISTS nihilux_archive25_bits (
    shard INTEGER NOT NULL, page INTEGER NOT NULL, generation INTEGER NOT NULL,
    bits BLOB NOT NULL CHECK(typeof(bits)='blob' AND length(bits)=8192),
    PRIMARY KEY(shard,page)
  ) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_spend25 (
  id INTEGER PRIMARY KEY CHECK(id=1),
  owner TEXT NOT NULL, day_start INTEGER NOT NULL, cutoff INTEGER NOT NULL,
  micros INTEGER NOT NULL CHECK(typeof(micros)='integer' AND micros BETWEEN 0 AND 9007199254740991),
  guards TEXT NOT NULL CHECK(json_valid(guards)),
  CHECK(day_start<cutoff AND cutoff<=day_start+86400000)
);

CREATE TABLE IF NOT EXISTS nihilux_outreach_sources_v1(
    outreach_id TEXT PRIMARY KEY, orders_json TEXT NOT NULL, forget_order INTEGER NOT NULL
  );

CREATE TABLE IF NOT EXISTS nihilux_public53 (
  bucket INTEGER NOT NULL, page INTEGER NOT NULL, part INTEGER NOT NULL,
  vectors TEXT NOT NULL, items INTEGER NOT NULL,
  PRIMARY KEY(bucket,page,part)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS nihilux_history55 (
  owner_openid TEXT NOT NULL,
  epoch INTEGER NOT NULL,
  page INTEGER NOT NULL CHECK(page>=0),
  through_ord INTEGER NOT NULL CHECK(through_ord BETWEEN page*32+1 AND page*32+32),
  guard TEXT NOT NULL,
  items INTEGER NOT NULL CHECK(items BETWEEN 0 AND 32),
  entries TEXT NOT NULL CHECK(json_valid(entries) AND json_array_length(entries)=items),
  PRIMARY KEY(owner_openid,epoch,page)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS qq_ai55 (
  day_utc INTEGER PRIMARY KEY,
  reserved INTEGER NOT NULL CHECK(reserved>=0),
  history INTEGER NOT NULL CHECK(history>=0 AND history<=reserved),
  calls INTEGER NOT NULL CHECK(calls>0)
);

CREATE TABLE IF NOT EXISTS nihilux_revisit57 (
  owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL,
  through_ord INTEGER NOT NULL, after_ord INTEGER NOT NULL, next_ord INTEGER NOT NULL,
  day_utc INTEGER NOT NULL, charge INTEGER NOT NULL CHECK(charge>=0),
  status TEXT NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0, skipped INTEGER NOT NULL DEFAULT 0,
  episodes INTEGER NOT NULL DEFAULT 0, cited INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(data)),
  PRIMARY KEY(owner_openid,epoch,through_ord,after_ord)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS nihilux_chapters65 (
  owner_openid TEXT NOT NULL, epoch INTEGER NOT NULL, generation INTEGER NOT NULL,
  chapter INTEGER NOT NULL, revision INTEGER NOT NULL, through_order INTEGER NOT NULL,
  payload TEXT NOT NULL, seal TEXT NOT NULL,
  PRIMARY KEY(owner_openid,epoch,generation,chapter)
) WITHOUT ROWID;

CREATE UNIQUE INDEX IF NOT EXISTS one_active_task ON tasks (owner_openid) WHERE active = 1;

CREATE INDEX IF NOT EXISTS tasks_due ON tasks (active, next_run_at, lease_until);

CREATE INDEX IF NOT EXISTS tasks_history ON tasks (owner_openid, epoch, state, created_at);

CREATE INDEX IF NOT EXISTS tasks_budget ON tasks (budget_month);

CREATE INDEX IF NOT EXISTS tasks_settlement ON tasks (settled_month);

CREATE INDEX IF NOT EXISTS tasks_unsettled ON tasks (settled, budget_micros);

CREATE INDEX IF NOT EXISTS model_events_pending ON model_events (task_id, processed_at);

CREATE INDEX IF NOT EXISTS generated_files_task ON generated_files (task_id);

CREATE INDEX IF NOT EXISTS outbox_pages_task ON outbox_pages (task_id, page);

CREATE INDEX IF NOT EXISTS memory_runs_task ON memory_runs (task_id, state);

CREATE INDEX IF NOT EXISTS memory_runs_budget ON memory_runs (budget_month);

CREATE INDEX IF NOT EXISTS memory_runs_settlement ON memory_runs (settled_month);

CREATE INDEX IF NOT EXISTS memory_runs_unsettled ON memory_runs (settled, budget_micros);

CREATE INDEX IF NOT EXISTS memory_coverage_run ON memory_coverage (run_id);

CREATE INDEX IF NOT EXISTS chat_events_history ON chat_events (owner_openid, epoch, received_at);

CREATE INDEX IF NOT EXISTS chat_deliveries_history ON chat_deliveries (owner_openid, epoch, delivered_at);

CREATE INDEX IF NOT EXISTS delegation_rounds_task ON delegation_rounds (task_id, state, round_no);

CREATE INDEX IF NOT EXISTS delegation_runs_task ON delegation_runs (task_id, state);

CREATE INDEX IF NOT EXISTS delegation_runs_quota ON delegation_runs (privacy, quota_settled, quota_day);

CREATE INDEX IF NOT EXISTS delegation_runs_approval ON delegation_runs (owner_openid, epoch, approval_state);

CREATE INDEX IF NOT EXISTS workspace_roots_owner ON workspace_roots(owner_openid,epoch);

CREATE INDEX IF NOT EXISTS workspace_task_runs_workspace ON workspace_task_runs(workspace_id,created_at);

CREATE INDEX IF NOT EXISTS workspace_artifacts_task ON workspace_artifacts(task_id,state);

CREATE INDEX IF NOT EXISTS workspace_events_pending ON workspace_events(task_id,processed_at);

CREATE INDEX IF NOT EXISTS outbox_due_scoped ON outbox (state,next_run_at,lease_until);

CREATE INDEX IF NOT EXISTS task_notifications_scope ON task_notifications (owner_openid,epoch);

CREATE INDEX IF NOT EXISTS outbox_delivery_purpose ON outbox_delivery (purpose,created_at);

CREATE INDEX IF NOT EXISTS math_render_scope ON math_render_runs(owner_openid,epoch,state);

CREATE INDEX IF NOT EXISTS context_inputs_scope ON context_inputs(owner_openid,epoch,captured_at);

CREATE INDEX IF NOT EXISTS context_inputs_intake ON context_inputs(intake_task_id,state);

CREATE INDEX IF NOT EXISTS context_worksets_scope ON context_worksets(owner_openid,epoch,updated_at);

CREATE INDEX IF NOT EXISTS context_worksets_task ON context_worksets(current_task_id);

CREATE INDEX IF NOT EXISTS context_workset_inputs_origin ON context_workset_inputs(input_id,workset_id);

CREATE UNIQUE INDEX IF NOT EXISTS one_open_context_input_batch ON context_input_batches(workset_id)
  WHERE state IN ('claimed','submission_unknown');

CREATE INDEX IF NOT EXISTS context_input_batches_task ON context_input_batches(task_id,created_at);

CREATE INDEX IF NOT EXISTS context_memory_recent ON context_memory_revisions(owner_openid,created_event_order,created_at);

CREATE INDEX IF NOT EXISTS context_memory_operations_task ON context_memory_operations(task_id);

CREATE INDEX IF NOT EXISTS agent_context_inputs_pending ON agent_context_input_receipts(task_id,state,through_cursor);

CREATE INDEX IF NOT EXISTS agent_context_turns_task ON agent_context_turns(task_id,created_at);

CREATE INDEX IF NOT EXISTS agent_context_function_pending ON agent_context_function_calls(task_id,state);

CREATE INDEX IF NOT EXISTS workspace_roots_context_profile ON workspace_roots(owner_openid,epoch,project_id,settings_hash,created_at);

CREATE INDEX IF NOT EXISTS math_render_native_scope ON math_render_native_runs(owner_openid,epoch,state);

CREATE INDEX IF NOT EXISTS chat_deliveries_event_source
  ON chat_deliveries(event_key,source_task_id,owner_openid,epoch,delivered_at);

CREATE INDEX IF NOT EXISTS private_address_changes
  ON context_inputs(owner_openid,epoch,captured_at,event_key)
  WHERE (instr(user_text,'叫') OR instr(user_text,'喊') OR instr(user_text,'称呼') OR instr(user_text,'名字'));

CREATE INDEX IF NOT EXISTS qq_life_long_v1
  ON qq_life_marks_v1(owner_openid,epoch,event_order) WHERE lasting=1;

CREATE INDEX IF NOT EXISTS qq_life_withhold_v1
  ON context_inputs(owner_openid,epoch,captured_at)
  WHERE user_text GLOB '*别再提*' OR user_text GLOB '*不要再提*'
    OR user_text GLOB '*不许再提*' OR user_text GLOB '*忘掉*'
    OR user_text GLOB '*忘了这*' OR user_text GLOB '*别再说这*'
    OR user_text GLOB '*不要再说这*' OR user_text GLOB '*别记住*'
    OR user_text GLOB '*不要记住*';

CREATE INDEX IF NOT EXISTS qq_model_usage_v1 ON qq_task_models_v1(owner_openid,mode,chosen_day,provider);

CREATE INDEX IF NOT EXISTS qq_boundaries_v1
  ON context_inputs(owner_openid,epoch,captured_at)
  WHERE user_text GLOB '*当我没说*'
    OR user_text GLOB '*发错*'
    OR user_text GLOB '*撤回*'
    OR user_text GLOB '*不作数*'
    OR user_text GLOB '*不算数*'
    OR user_text GLOB '*收回*'
    OR user_text GLOB '*开玩笑*'
    OR user_text GLOB '*说着玩*'
    OR user_text GLOB '*别当真*'
    OR user_text GLOB '*恋爱*'
    OR user_text GLOB '*对象*'
    OR user_text GLOB '*情侣*'
    OR user_text GLOB '*交往*'
    OR user_text GLOB '*在一起*'
    OR user_text GLOB '*爱你*'
    OR user_text GLOB '*喜欢你*'
    OR user_text GLOB '*喜欢我*'
    OR user_text GLOB '*告白*'
    OR user_text GLOB '*表白*'
    OR user_text GLOB '*暧昧*'
    OR user_text GLOB '*做朋友*'
    OR user_text GLOB '*当朋友*'
    OR user_text GLOB '*做普通*'
    OR user_text GLOB '*只是朋友*'
    OR user_text GLOB '*当搭档*'
    OR user_text GLOB '*做搭档*'
    OR user_text GLOB '*追我*'
    OR user_text GLOB '*亲密*'
    OR user_text GLOB '*分手*'
    OR user_text GLOB '*越界*'
    OR user_text GLOB '*亲我*'
    OR user_text GLOB '*抱我*'
    OR user_text GLOB '*亲近*'
    OR user_text GLOB '*当恋人*'
    OR user_text GLOB '*谈感情*'
    OR user_text GLOB '*谈对象*'
    OR user_text GLOB '*谈朋友*'
    OR user_text GLOB '*女朋友*'
    OR user_text GLOB '*男朋友*'
    OR user_text GLOB '*朋友就好*'
    OR user_text GLOB '*关系*'
    OR user_text GLOB '*只想做*'
    OR user_text GLOB '*只想当*'
    OR user_text GLOB '*不愿意*'
    OR user_text GLOB '*约会*'
    OR user_text GLOB '*交朋友*'
    OR user_text GLOB '*朋友吧*'
    OR user_text GLOB '*不爱*'
    OR user_text GLOB '*不喜欢*'
    OR user_text GLOB '*女友*'
    OR user_text GLOB '*男友*'
    OR user_text GLOB '*恋人*'
    OR user_text GLOB '*谈情*'
    OR user_text GLOB '*谈爱*'
    OR user_text GLOB '*接吻*'
    OR user_text GLOB '*追求*'
    OR user_text GLOB '*普通朋友*'
    OR user_text GLOB '*爱人*'
    OR user_text GLOB '*不合适*';

CREATE INDEX IF NOT EXISTS qq_reply_links_v1
  ON context_inputs(owner_openid,epoch,reference_task_id,captured_at DESC)
  WHERE reference_task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS qq_retractions_v1
  ON context_inputs(owner_openid,epoch,captured_at)
  WHERE user_text GLOB '*发串*'
    OR (user_text GLOB '*[别不]*[上前]*[条句段]*'
      AND user_text GLOB '*[看回读理记管发]*[上前]*');

CREATE INDEX IF NOT EXISTS qq_discretion_v1
  ON context_inputs(owner_openid,epoch,captured_at)
  WHERE user_text GLOB '*[别別勿禁不]*[记記存留传傳]*'
    OR user_text GLOB '*[别別勿禁不]*[告跟和对對]*[别別]*'
    OR user_text GLOB '*保密*';

CREATE INDEX IF NOT EXISTS nihilux_memory_v2_active
      ON nihilux_memory_v2(owner_openid, epoch, status, layer, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS nihilux_memory_v2_topic
      ON nihilux_memory_v2(owner_openid, epoch, layer, topic_key) WHERE status='active';

CREATE INDEX IF NOT EXISTS nihilux_lore_v1_lookup ON nihilux_lore_v1(owner_openid, epoch, status, node_id);

CREATE INDEX IF NOT EXISTS idx_nihilux_intents_owner_epoch
  ON nihilux_intents_v1(owner_openid, epoch, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_nihilux_intents_v2_owner_epoch ON nihilux_intents_v2(owner_openid, epoch, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_nihilux_intent_events_owner ON nihilux_intent_events(owner_openid, epoch, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_nihilux_proactive_scope ON nihilux_proactive_outreach_v1(owner_openid, epoch, state, after_event_order);

CREATE INDEX IF NOT EXISTS idx_nihilux_proactive_day ON nihilux_proactive_outreach_v1(owner_openid, day);

CREATE INDEX IF NOT EXISTS tasks_owner_state24 ON tasks(state,owner_openid,epoch);

CREATE INDEX IF NOT EXISTS outbox_task24 ON outbox(task_id) WHERE task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS outbox_event24 ON outbox(event_key,msg_seq);

CREATE INDEX IF NOT EXISTS context_pending24 ON context_inputs(owner_openid,epoch,state) WHERE state='captured';

CREATE INDEX IF NOT EXISTS workspace_pending24 ON workspace_events(processed_at,task_id) WHERE processed_at IS NULL;

CREATE INDEX IF NOT EXISTS model_pending24 ON model_events(processed_at,task_id) WHERE processed_at IS NULL;

CREATE INDEX IF NOT EXISTS events_owner24 ON events(owner_openid);

CREATE INDEX IF NOT EXISTS events_received24 ON events(owner_openid,received_at) WHERE proactive=0;

CREATE INDEX IF NOT EXISTS workspace_spend24 ON workspace_task_runs(owner_openid,created_at) WHERE admitted=1;

CREATE INDEX IF NOT EXISTS proactive_spend24 ON proactive_runs(owner_openid,created_at,budget_micros) WHERE settled=1 AND schema_version=2;

CREATE INDEX IF NOT EXISTS workset_origin24 ON context_worksets(created_input_id) WHERE accepted_cursor=1 AND submitted_cursor=0 AND closed_at IS NULL;

CREATE INDEX IF NOT EXISTS archive_medium24 ON nihilux_archive13_47(medium)
WHERE medium='语音' OR medium='技能' OR medium='阅读物';

CREATE INDEX IF NOT EXISTS memory_live25 ON nihilux_memory_v2(owner_openid,epoch,updated_at DESC,layer) WHERE status='active';

CREATE INDEX IF NOT EXISTS intent_live25 ON nihilux_intents_v2(owner_openid,epoch,pinned DESC,updated_at DESC,status) WHERE status IN ('active','dormant');

CREATE INDEX IF NOT EXISTS intent_closed25 ON nihilux_intents_v2(owner_openid,epoch,updated_at DESC,status) WHERE status IN ('fulfilled','cancelled');

CREATE INDEX IF NOT EXISTS intent_revision25 ON nihilux_intents_v2(owner_openid,epoch,created_at DESC);

CREATE INDEX IF NOT EXISTS memory_withheld25 ON nihilux_memory_v2(owner_openid,updated_at DESC,epoch,layer) WHERE status='withheld';

CREATE INDEX IF NOT EXISTS intent_withheld25 ON nihilux_intents_v2(owner_openid,updated_at DESC,epoch) WHERE status='withheld';

CREATE INDEX IF NOT EXISTS intent_old_withheld25 ON nihilux_intents_v1(owner_openid,updated_at DESC,epoch) WHERE status='withheld';

CREATE INDEX IF NOT EXISTS memory_forgot25 ON nihilux_intent_events(owner_openid) WHERE action='forget';

CREATE INDEX IF NOT EXISTS memory_receipt25 ON chat_deliveries(source_task_id) WHERE source_task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS nihilux_day57 ON nihilux_revisit57(day_utc,charge);

CREATE VIEW IF NOT EXISTS qq_daily25 AS
    SELECT k.day_utc, date(k.day_utc*86400,'unixepoch') AS date_utc,
    coalesce(a.private_inputs,0) AS private_inputs,coalesce(a.group_inputs,0) AS group_inputs,
    coalesce(a.unmentioned_group,0) AS unmentioned_group,coalesce(a.first_replies,0) AS first_replies,coalesce(a.task_bubbles,0) AS task_bubbles,
    coalesce(a.other_receipts,0) AS other_receipts,coalesce(a.timed_replies,0) AS timed_replies,
    CASE WHEN a.timed_replies>0 THEN round(1.0*a.first_ms/a.timed_replies) END AS avg_first_ms,
    u.reads,u.writes,u.background_reads,u.max_statement,u.samples
    FROM (SELECT day_utc FROM qq_activity25 UNION SELECT day_utc FROM qq_d1_day24 WHERE day_utc>=0) k
    LEFT JOIN qq_activity25 a ON a.day_utc=k.day_utc
    LEFT JOIN qq_d1_day24 u ON u.day_utc=k.day_utc;

CREATE TRIGGER IF NOT EXISTS nihilux_archive25_insert AFTER INSERT ON nihilux_archive13_47 BEGIN UPDATE nihilux_archive25_state SET generation=generation+1,pages=0,high=NULL,done=0 WHERE id=1; END;

CREATE TRIGGER IF NOT EXISTS nihilux_archive25_update AFTER UPDATE ON nihilux_archive13_47 BEGIN UPDATE nihilux_archive25_state SET generation=generation+1,pages=0,high=NULL,done=0 WHERE id=1; END;

CREATE TRIGGER IF NOT EXISTS nihilux_archive25_delete AFTER DELETE ON nihilux_archive13_47 BEGIN UPDATE nihilux_archive25_state SET generation=generation+1,pages=0,high=NULL,done=0 WHERE id=1; END;

CREATE TRIGGER IF NOT EXISTS spend25_workspace_task_runs_insert
  BEFORE INSERT ON workspace_task_runs
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((NEW.owner_openid=qq_spend25.owner AND NEW.created_at>=day_start AND NEW.created_at<cutoff) OR (EXISTS(
        SELECT 1 FROM workspace_task_runs v WHERE v.task_id=NEW.task_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (EXISTS(
        SELECT 1 FROM workspace_task_runs v WHERE v.rowid=NEW.rowid AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff)))); END;

CREATE TRIGGER IF NOT EXISTS spend25_workspace_task_runs_update
  BEFORE UPDATE ON workspace_task_runs WHEN NEW.task_id IS NOT OLD.task_id OR NEW.rowid IS NOT OLD.rowid OR NEW.owner_openid IS NOT OLD.owner_openid OR NEW.created_at IS NOT OLD.created_at OR NEW.admitted IS NOT OLD.admitted OR NEW.snapshot_json IS NOT OLD.snapshot_json OR NEW.result_json IS NOT OLD.result_json
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((OLD.owner_openid=qq_spend25.owner AND OLD.created_at>=day_start AND OLD.created_at<cutoff) OR (NEW.owner_openid=qq_spend25.owner AND NEW.created_at>=day_start AND NEW.created_at<cutoff) OR (NEW.task_id IS NOT OLD.task_id AND EXISTS(
        SELECT 1 FROM workspace_task_runs v WHERE v.task_id=NEW.task_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (NEW.rowid IS NOT OLD.rowid AND EXISTS(
        SELECT 1 FROM workspace_task_runs v WHERE v.rowid=NEW.rowid AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff)))); END;

CREATE TRIGGER IF NOT EXISTS spend25_workspace_task_runs_delete
  BEFORE DELETE ON workspace_task_runs
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((OLD.owner_openid=qq_spend25.owner AND OLD.created_at>=day_start AND OLD.created_at<cutoff)); END;

CREATE TRIGGER IF NOT EXISTS spend25_proactive_runs_insert
  BEFORE INSERT ON proactive_runs
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((NEW.owner_openid=qq_spend25.owner AND NEW.created_at>=day_start AND NEW.created_at<cutoff) OR (EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.task_id=NEW.task_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.response_id=NEW.response_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.rowid=NEW.rowid AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff)))); END;

CREATE TRIGGER IF NOT EXISTS spend25_proactive_runs_update
  BEFORE UPDATE ON proactive_runs WHEN NEW.task_id IS NOT OLD.task_id OR NEW.response_id IS NOT OLD.response_id OR NEW.rowid IS NOT OLD.rowid OR NEW.owner_openid IS NOT OLD.owner_openid OR NEW.created_at IS NOT OLD.created_at OR NEW.settled IS NOT OLD.settled OR NEW.schema_version IS NOT OLD.schema_version OR NEW.budget_micros IS NOT OLD.budget_micros
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((OLD.owner_openid=qq_spend25.owner AND OLD.created_at>=day_start AND OLD.created_at<cutoff) OR (NEW.owner_openid=qq_spend25.owner AND NEW.created_at>=day_start AND NEW.created_at<cutoff) OR (NEW.task_id IS NOT OLD.task_id AND EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.task_id=NEW.task_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (NEW.response_id IS NOT OLD.response_id AND EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.response_id=NEW.response_id AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff))) OR (NEW.rowid IS NOT OLD.rowid AND EXISTS(
        SELECT 1 FROM proactive_runs v WHERE v.rowid=NEW.rowid AND (v.owner_openid=qq_spend25.owner AND v.created_at>=day_start AND v.created_at<cutoff)))); END;

CREATE TRIGGER IF NOT EXISTS spend25_proactive_runs_delete
  BEFORE DELETE ON proactive_runs
  BEGIN DELETE FROM qq_spend25 WHERE id=1 AND ((OLD.owner_openid=qq_spend25.owner AND OLD.created_at>=day_start AND OLD.created_at<cutoff)); END;

CREATE TRIGGER IF NOT EXISTS nihilux_memory_vector_invalidate53 AFTER UPDATE OF content,retrieval_meaning,evidence_orders_json,status,owner_openid,epoch,layer,topic_key ON nihilux_memory_v2
WHEN OLD.retrieval_vector IS NOT NULL
BEGIN UPDATE nihilux_memory_v2 SET retrieval_vector=NULL WHERE id=NEW.id; END;

CREATE TRIGGER IF NOT EXISTS nihilux_intent_vector_invalidate53 AFTER UPDATE OF content,retrieval_meaning,evidence_orders_json,status,owner_openid,epoch,parties,topic_key ON nihilux_intents_v2
WHEN OLD.retrieval_vector IS NOT NULL
BEGIN UPDATE nihilux_intents_v2 SET retrieval_vector=NULL WHERE id=NEW.id; END;

CREATE TRIGGER IF NOT EXISTS nihilux_history_forget55 AFTER INSERT ON nihilux_intent_events
WHEN NEW.action='forget'
BEGIN DELETE FROM nihilux_history55 WHERE owner_openid=NEW.owner_openid; END;

CREATE TRIGGER IF NOT EXISTS nihilux_history_epoch55 AFTER UPDATE OF epoch,owner_openid ON sessions
WHEN OLD.epoch IS NOT NEW.epoch OR OLD.owner_openid IS NOT NEW.owner_openid
BEGIN DELETE FROM nihilux_history55 WHERE owner_openid=OLD.owner_openid AND epoch=OLD.epoch; END;

CREATE TRIGGER IF NOT EXISTS nihilux_history_disconnect55 AFTER DELETE ON sessions
BEGIN DELETE FROM nihilux_history55 WHERE owner_openid=OLD.owner_openid AND epoch=OLD.epoch; END;

CREATE TRIGGER IF NOT EXISTS nihilux_revisit_forget57 AFTER INSERT ON nihilux_intent_events
WHEN NEW.action='forget'
BEGIN UPDATE nihilux_revisit57 SET status='withdrawn',data='{}' WHERE owner_openid=NEW.owner_openid; END;

CREATE TRIGGER IF NOT EXISTS nihilux_revisit_epoch57 AFTER UPDATE OF epoch,owner_openid ON sessions
WHEN OLD.epoch IS NOT NEW.epoch OR OLD.owner_openid IS NOT NEW.owner_openid
BEGIN DELETE FROM nihilux_revisit57 WHERE owner_openid=OLD.owner_openid AND epoch=OLD.epoch; END;

CREATE TRIGGER IF NOT EXISTS nihilux_revisit_disconnect57 AFTER DELETE ON sessions
BEGIN DELETE FROM nihilux_revisit57 WHERE owner_openid=OLD.owner_openid AND epoch=OLD.epoch; END;

-- Reserve the administrator slot without assigning a QQ identity.
INSERT OR IGNORE INTO sessions(id) VALUES (1);
INSERT OR IGNORE INTO chat_options(id) VALUES (1);
INSERT OR IGNORE INTO reasoning_options(id) VALUES (1);
