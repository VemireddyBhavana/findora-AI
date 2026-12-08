"""Context Agent — normalizes item descriptions, timestamps, and locations."""

from app.agents.base import AgentInput, AgentOutput, BaseAgent


class ContextAgent(BaseAgent):
    """Extracts structured semantic, temporal, and spatial signals from item reports."""

    name = "ContextAgent"
    role = "Contextual & Spatio-Temporal Analyst"
    responsibilities = [
        "Parse free-text item descriptions into standardized attributes and keywords.",
        "Normalize campus, building, zone, or venue location references.",
        "Evaluate temporal plausibility between lost and found event timestamps.",
        "Preserve confidential owner-only details separate from public listings.",
    ]

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Extract normalized context features from a report (Phase 2/3)."""
        raise NotImplementedError(
            "ContextAgent execution will be implemented in Phase 2/3."
        )
