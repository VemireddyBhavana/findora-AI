"""Orchestrator Agent — coordinates the end-to-end Lost & Found investigation workflow."""

from app.agents.base import AgentInput, AgentOutput, BaseAgent


class OrchestratorAgent(BaseAgent):
    """Coordinates multi-agent execution, state transitions, and audit logging."""

    name = "OrchestratorAgent"
    role = "Investigation Workflow Coordinator"
    responsibilities = [
        "Receive newly reported lost or found item cases.",
        "Dispatch VisionAgent for multimodal image feature extraction when images are present.",
        "Dispatch ContextAgent to normalize descriptions, timestamps, and locations.",
        "Invoke MatchingAgent to rank candidate cross-matches with explainable evidence.",
        "Trigger VerificationAgent to generate confidential ownership challenges.",
        "Invoke NotificationAgent for match and claim alerts.",
        "Hand off approved claims to RecoveryAgent for secure QR/code handover.",
        "Persist genuine step-by-step agent execution logs.",
    ]

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Coordinate the full investigation pipeline (scheduled for Phase 2/3)."""
        raise NotImplementedError(
            "OrchestratorAgent execution will be implemented in Phase 2/3."
        )
