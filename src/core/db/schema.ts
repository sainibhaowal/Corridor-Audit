export type AccountMode = "b2c" | "b2b"
export type IntegrationCategory = "payouts" | "accounting" | "banking" | "email"
export type IntegrationAuthMode = "oauth2" | "api_token" | "open_banking" | "email_forward" | "sftp"
export type IntegrationStatus = "connected" | "disconnected" | "syncing" | "error"
export type TeamRole = "owner" | "controller" | "analyst" | "viewer"
export type RawIngestionChannel = "manual_upload" | "webhook" | "email" | "platform_sync" | "hot_folder"
export type RawIngestionParseStatus = "received" | "parsed" | "failed"

export interface RawIngestionRecord {
	id: string
	workspaceId: string
	sourceChannel: RawIngestionChannel
	sourceProvider: string
	filename: string
	format: string
	sha256: string
	sizeBytes: number
	rawContent?: string
	isBase64: boolean
	metadata: Record<string, string>
	parseStatus: RawIngestionParseStatus
	parseError?: string
	caseIds: string[]
	createdAt: string
}

export interface WorkspaceRecord {
	id: string
	name: string
	accountMode: AccountMode
	defaultCurrency: string
	taxCountry: string
	withholdingTaxBps: number
	varianceThresholdMinor: number
	inboundEmailAddress: string
	webhookSigningSecretMasked: string
	webhookSigningSecretAvailable: boolean
	requireWebhookSignature: boolean
	createdAt: string
	updatedAt: string
}

export interface WorkspaceTaxPolicyRecord {
	id: string
	workspaceId: string
	country: string
	withholdingTaxBps: number
	effectiveAt: string
	createdAt: string
}

export interface WorkspaceReviewPolicyRecord {
	id: string
	workspaceId: string
	varianceThresholdMinor: number
	thresholdUnit: "case_settlement_currency_minor"
	createdAt: string
}

export interface TeamMemberRecord {
	id: string
	workspaceId: string
	email: string
	name: string
	role: TeamRole
	status: "active" | "invited"
	createdAt: string
}

export interface IntegrationRecord {
	id: string
	workspaceId: string
	provider: string
	category: IntegrationCategory
	authMode: IntegrationAuthMode
	status: IntegrationStatus
	accountLabel?: string
	externalAccountId?: string
	config: Record<string, string>
	lastSyncedAt?: string
	lastFullSyncedAt?: string
	lastFullSyncAttemptAt?: string
	lastSyncStatus?: "success" | "failed"
	lastError?: string
	createdAt: string
	updatedAt: string
}

export interface SyncRunRecord {
	id: string
	integrationId: string
	workspaceId: string
	provider: string
	trigger: "manual" | "cron" | "webhook"
	status: "running" | "success" | "failed"
	/** Provider fetch status. A successful fetch does not mean queued audits are complete. */
	auditStatus: "not_queued" | "queued" | "running" | "completed" | "failed" | "partial" | "unknown"
	recordsFetched: number
	casesQueued: number
	error?: string
	startedAt: string
	finishedAt?: string
}

export interface IntegrationCredentials {
	accessToken?: string
	refreshToken?: string
	apiKey?: string
	webhookSecret?: string
	expiresAt?: string
	extra?: Record<string, string>
}

export const CORRIDOR_SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS workspaces (
	id TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	account_mode TEXT NOT NULL DEFAULT 'b2b',
	default_currency TEXT NOT NULL DEFAULT 'USD',
	tax_country TEXT NOT NULL DEFAULT 'US',
	withholding_tax_bps INTEGER NOT NULL DEFAULT 0,
	variance_threshold_minor INTEGER NOT NULL DEFAULT 500,
	inbound_email_address TEXT NOT NULL,
	webhook_signing_secret_enc TEXT NOT NULL,
	require_webhook_signature INTEGER NOT NULL DEFAULT 0,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS team_members (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	identity_sub TEXT,
	email TEXT NOT NULL,
	name TEXT NOT NULL,
	role TEXT NOT NULL DEFAULT 'analyst',
	status TEXT NOT NULL DEFAULT 'active',
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
	session_id TEXT PRIMARY KEY,
	identity_sub TEXT NOT NULL,
	issued_at TEXT NOT NULL,
	expires_at TEXT NOT NULL,
	revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS workspace_tax_policies (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	country TEXT NOT NULL,
	withholding_tax_bps INTEGER NOT NULL,
	effective_at TEXT NOT NULL,
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_review_policies (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	variance_threshold_minor INTEGER NOT NULL,
	threshold_unit TEXT NOT NULL DEFAULT 'case_settlement_currency_minor',
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS review_approvals (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	case_id TEXT NOT NULL,
	tool_name TEXT NOT NULL,
	action_type TEXT NOT NULL,
	args_sha256 TEXT NOT NULL,
	pending_json TEXT NOT NULL,
	pending_json_encrypted INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL DEFAULT 'pending',
	case_evidence_sha256 TEXT NOT NULL DEFAULT '',
	review_policy_id TEXT NOT NULL DEFAULT '',
	expires_at TEXT,
	decision TEXT,
	reason TEXT,
	reviewer_sub TEXT,
	reviewer_email TEXT,
	reviewer_role TEXT,
	requested_at TEXT NOT NULL,
	decided_at TEXT
);

CREATE TABLE IF NOT EXISTS integrations (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	category TEXT NOT NULL,
	auth_mode TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'disconnected',
	account_label TEXT,
	external_account_id TEXT,
	credentials_enc TEXT,
	config_json TEXT NOT NULL DEFAULT '{}',
	last_synced_at TEXT,
	last_full_synced_at TEXT,
	last_full_sync_attempt_at TEXT,
	last_sync_status TEXT,
	last_error TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	UNIQUE(workspace_id, provider)
);

CREATE TABLE IF NOT EXISTS llm_provider_settings (
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	model_name TEXT NOT NULL,
	model_display_name TEXT,
	base_url TEXT NOT NULL,
	api_key_enc TEXT,
	is_active INTEGER NOT NULL DEFAULT 0,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (workspace_id, provider)
);

CREATE TABLE IF NOT EXISTS oauth_authorization_states (
	state TEXT PRIMARY KEY,
	provider TEXT NOT NULL,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	code_verifier_enc TEXT,
	expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integration_refresh_leases (
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	owner_id TEXT NOT NULL,
	lease_expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY (workspace_id, provider)
);

CREATE TABLE IF NOT EXISTS integration_sync_leases (
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	owner_id TEXT NOT NULL,
	lease_expires_at TEXT NOT NULL,
	created_at TEXT NOT NULL,
	PRIMARY KEY (workspace_id, provider)
);

CREATE TABLE IF NOT EXISTS sync_runs (
	id TEXT PRIMARY KEY,
	integration_id TEXT NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	trigger_type TEXT NOT NULL,
	status TEXT NOT NULL,
	records_fetched INTEGER NOT NULL DEFAULT 0,
	cases_queued INTEGER NOT NULL DEFAULT 0,
	error TEXT,
	case_ids_json TEXT NOT NULL DEFAULT '[]',
	started_at TEXT NOT NULL,
	finished_at TEXT
);

CREATE TABLE IF NOT EXISTS cases (
	case_id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	source_type TEXT NOT NULL,
	title TEXT NOT NULL,
	payload_json TEXT NOT NULL,
	payload_json_encrypted INTEGER NOT NULL DEFAULT 0,
	status TEXT NOT NULL DEFAULT 'queued',
	attempt_count INTEGER NOT NULL DEFAULT 0,
	next_attempt_at TEXT,
	last_error TEXT,
	worker_id TEXT,
	lease_expires_at TEXT,
	submitted_by_sub TEXT,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS case_trajectory_events (
	sequence INTEGER PRIMARY KEY AUTOINCREMENT,
	event_id TEXT NOT NULL UNIQUE,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
	run_id TEXT NOT NULL,
	parent_call_id TEXT,
	kind TEXT NOT NULL,
	occurred_at TEXT NOT NULL,
	event_json TEXT NOT NULL,
	event_json_encrypted INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_case_trajectory_case_sequence
	ON case_trajectory_events(workspace_id, case_id, sequence);
CREATE INDEX IF NOT EXISTS idx_case_trajectory_workspace_sequence
	ON case_trajectory_events(workspace_id, sequence);

CREATE TABLE IF NOT EXISTS audit_verdicts (
	case_id TEXT PRIMARY KEY REFERENCES cases(case_id) ON DELETE CASCADE,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	status TEXT NOT NULL,
	verdict_json TEXT NOT NULL,
	verdict_json_encrypted INTEGER NOT NULL DEFAULT 0,
	completed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS raw_ingestions (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	source_channel TEXT NOT NULL,
	source_provider TEXT NOT NULL,
	filename TEXT NOT NULL,
	filename_encrypted INTEGER NOT NULL DEFAULT 0,
	format TEXT NOT NULL,
	sha256 TEXT NOT NULL,
	size_bytes INTEGER NOT NULL,
	raw_content TEXT NOT NULL,
	raw_content_encrypted INTEGER NOT NULL DEFAULT 0,
	is_base64 INTEGER NOT NULL DEFAULT 0,
	metadata_json TEXT NOT NULL DEFAULT '{}',
	metadata_json_encrypted INTEGER NOT NULL DEFAULT 0,
	parse_status TEXT NOT NULL DEFAULT 'received',
	parse_error TEXT,
	parse_error_encrypted INTEGER NOT NULL DEFAULT 0,
	case_ids_json TEXT NOT NULL DEFAULT '[]',
	created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_receipts (
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	provider TEXT NOT NULL,
	event_id TEXT NOT NULL,
	payload_sha256 TEXT NOT NULL,
	ingestion_id TEXT NOT NULL REFERENCES raw_ingestions(id) ON DELETE CASCADE,
	status TEXT NOT NULL DEFAULT 'received',
	processing_owner TEXT,
	processing_lease_expires_at TEXT,
	received_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (workspace_id, provider, event_id)
);

CREATE TABLE IF NOT EXISTS api_rate_limit_buckets (
	bucket_key TEXT PRIMARY KEY,
	window_start_ms INTEGER NOT NULL,
	request_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_audit_log (
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	sequence INTEGER NOT NULL,
	event_id TEXT NOT NULL UNIQUE,
	occurred_at TEXT NOT NULL,
	actor_type TEXT NOT NULL,
	actor_id TEXT,
	actor_email TEXT,
	actor_role TEXT,
	action TEXT NOT NULL,
	target_type TEXT NOT NULL,
	target_id TEXT,
	outcome TEXT NOT NULL,
	request_id TEXT,
	metadata_json TEXT NOT NULL DEFAULT '{}',
	previous_hash TEXT NOT NULL,
	event_hash TEXT NOT NULL,
	PRIMARY KEY (workspace_id, sequence)
);

CREATE INDEX IF NOT EXISTS idx_workspace_audit_recent
	ON workspace_audit_log(workspace_id, sequence DESC);

CREATE INDEX IF NOT EXISTS idx_api_rate_limit_window ON api_rate_limit_buckets(window_start_ms);

CREATE TABLE IF NOT EXISTS case_sequences (
	workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
	last_number INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS case_checkpoints (
	case_id TEXT NOT NULL REFERENCES cases(case_id) ON DELETE CASCADE,
	role TEXT NOT NULL,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	checkpoint_json TEXT NOT NULL,
	checkpoint_json_encrypted INTEGER NOT NULL DEFAULT 0,
	updated_at TEXT NOT NULL,
	PRIMARY KEY (case_id, role)
);

CREATE TABLE IF NOT EXISTS local_users (
	id TEXT PRIMARY KEY,
	workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
	email TEXT NOT NULL UNIQUE,
	name TEXT NOT NULL,
	avatar_color TEXT NOT NULL DEFAULT '#10b981',
	role TEXT NOT NULL DEFAULT 'owner',
	password_hash TEXT NOT NULL,
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL
);
`
