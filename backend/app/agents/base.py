"""Base interfaces and contracts for Findora AI collaborative agents."""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AgentInput(BaseModel):
    """Standardized input payload passed to an agent."""

    case_id: str = Field(..., description="Unique identifier for the investigation case.")
    payload: Dict[str, Any] = Field(default_factory=dict, description="Agent-specific input data.")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Contextual trace metadata.")


class AgentOutput(BaseModel):
    """Standardized output contract returned by an agent."""

    agent_name: str
    status: str
    data: Dict[str, Any] = Field(default_factory=dict)
    reasoning_summary: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)


class BaseAgent(ABC):
    """Abstract base class defining the contract for all Findora AI agents."""

    name: str = "BaseAgent"
    role: str = "Undefined agent role"
    implemented: bool = False
    responsibilities: List[str] = []

    @abstractmethod
    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Execute the agent's task on the provided input payload."""
        raise NotImplementedError(
            f"{self.name}.run is not implemented yet."
        )

    def describe(self) -> Dict[str, Any]:
        """Return static metadata describing the agent's role and responsibilities."""
        return {
            "name": self.name,
            "role": self.role,
            "responsibilities": self.responsibilities,
            "implemented": self.implemented,
        }
