"""Notification Agent — generates actionable alerts for matches, claims, and handovers."""

from app.agents.base import AgentInput, AgentOutput, BaseAgent


class NotificationAgent(BaseAgent):
    """Composes and dispatches structured in-app notifications for users and admins."""

    name = "NotificationAgent"
    role = "Alert & Communication Coordinator"
    responsibilities = [
        "Notify item owners when credible candidate matches are discovered.",
        "Alert claimants and admins on verification progress and approvals.",
        "Deliver handover instructions and collection readiness alerts without leaking secrets.",
    ]

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Create and queue structured notifications (Phase 3)."""
        raise NotImplementedError(
            "NotificationAgent execution will be implemented in Phase 3."
        )
