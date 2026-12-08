"""Vision Agent — analyzes item images using Gemini multimodal understanding."""

from app.agents.base import AgentInput, AgentOutput, BaseAgent


class VisionAgent(BaseAgent):
    """Extracts structured visual attributes from uploaded lost/found item images."""

    name = "VisionAgent"
    role = "Multimodal Visual Analyst"
    responsibilities = [
        "Validate and inspect uploaded item imagery.",
        "Use Gemini multimodal API to extract category, brand, color, material, and condition.",
        "Identify distinguishing visual marks, stickers, engravings, or accessories.",
        "Return structured JSON visual descriptors for downstream matching and verification.",
    ]

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Analyze item images and return structured visual attributes (Phase 2/3)."""
        raise NotImplementedError(
            "VisionAgent execution will be implemented in Phase 2/3."
        )
