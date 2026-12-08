"""Matching Agent — evaluates and ranks potential lost-and-found candidate pairs."""

from app.agents.base import AgentInput, AgentOutput, BaseAgent


class MatchingAgent(BaseAgent):
    """Compares lost and found reports across visual, semantic, spatial, and temporal axes."""

    name = "MatchingAgent"
    role = "Explainable Cross-Item Matcher"
    responsibilities = [
        "Filter candidate items by category compatibility and chronological order.",
        "Compare visual features, semantic descriptions, and location proximity.",
        "Produce explainable match scores with transparent reasoning breakdowns.",
        "Flag high-potential matches for VerificationAgent without auto-approving ownership.",
    ]

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Rank potential lost-and-found matches with explanations (Phase 2/3)."""
        raise NotImplementedError(
            "MatchingAgent execution will be implemented in Phase 2/3."
        )
