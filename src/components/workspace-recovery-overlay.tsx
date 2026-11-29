import { BrandLogo } from "./brand-logo"

export type WorkspaceRecoveryStage = "connecting" | "recovering" | "ready"

const recoveryCopy: Record<WorkspaceRecoveryStage, string> = {
	connecting: "Connecting to your workspace",
	recovering: "Recovering saved cases and audit trails",
	ready: "Workspace ready",
}

export function WorkspaceRecoveryOverlay({
	stage,
}: {
	stage: WorkspaceRecoveryStage
}) {
	return (
		<div
			className="workspace-recovery-overlay"
			role="status"
			aria-live="polite"
			aria-label={recoveryCopy[stage]}
		>
			<div className="workspace-recovery-content">
				<div className="workspace-recovery-mark" aria-hidden="true">
					<BrandLogo size={42} />
				</div>
				<p key={stage} className="workspace-recovery-message">
					{recoveryCopy[stage]}
					<span className="workspace-recovery-dots" aria-hidden="true">
						<span>.</span><span>.</span><span>.</span>
					</span>
				</p>
			</div>
		</div>
	)
}
