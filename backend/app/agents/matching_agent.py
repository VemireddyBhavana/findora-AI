"""Matching Agent — computes evidence-based weighted similarity and grounded explanations."""


from pydantic import BaseModel, Field

from app.agents.base import AgentInput, AgentOutput, BaseAgent
from app.agents.context_agent import ContextComparisonResult
from app.agents.vision_agent import VisionComparisonSchema

SCORING_VERSION = "v1.0"

DEFAULT_WEIGHTS = {
    "image": 40.0,
    "description": 30.0,
    "location": 20.0,
    "time": 10.0,
}


class MatchEvaluationResult(BaseModel):
    """Structured output of MatchingAgent."""

    lost_item_id: int
    found_item_id: int
    image_similarity: float | None = Field(default=None, ge=0.0, le=100.0)
    description_similarity: float | None = Field(default=None, ge=0.0, le=100.0)
    location_similarity: float | None = Field(default=None, ge=0.0, le=100.0)
    time_similarity: float | None = Field(default=None, ge=0.0, le=100.0)
    overall_score: float = Field(..., ge=0.0, le=100.0)
    available_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    matching_evidence: list[str] = Field(default_factory=list)
    conflicting_evidence: list[str] = Field(default_factory=list)
    explanation: str
    match_classification: str
    analysis_model: str | None = None
    scoring_version: str = SCORING_VERSION


def classify_score(score: float) -> str:
    """Classify overall similarity using transparent MVP heuristic thresholds."""
    if score >= 85.0:
        return "Strong potential match"
    if score >= 65.0:
        return "Possible match requiring review"
    return "Low similarity"


class MatchingAgent(BaseAgent):
    """Evaluates lost-and-found pairs using proportional weight redistribution and conflict guards."""

    name = "MatchingAgent"
    role = "Explainable Cross-Item Matcher"
    implemented = True
    responsibilities = [
        "Combine visual (40%), description (30%), location (20%), and time (10%) scores.",
        "Redistribute weights proportionally when optional evidence (such as lost images) is absent.",
        "Prevent failed AI analysis from inflating scores as missing evidence.",
        "Enforce contradiction caps when item types conflict and generate grounded explanations.",
    ]

    @staticmethod
    def _accumulate_context_signals(
        context_cmp: ContextComparisonResult | None,
        context_failed: bool,
        available_evidence: list[str],
        missing_evidence: list[str],
        matching_evidence: list[str],
        conflicting_evidence: list[str],
    ) -> tuple[float | None, float | None, float | None, float, float]:
        """Collect description, location, and time scores with exact weights."""
        if context_failed or context_cmp is None:
            failed_weight = (
                DEFAULT_WEIGHTS["description"]
                + DEFAULT_WEIGHTS["location"]
                + DEFAULT_WEIGHTS["time"]
            )
            conflicting_evidence.append(
                "Contextual description comparison failed during AI execution."
            )
            return None, None, None, 0.0, failed_weight

        desc_score = round(max(0.0, min(100.0, float(context_cmp.description_similarity))), 2)
        weighted_sum = desc_score * DEFAULT_WEIGHTS["description"]
        active_weight = DEFAULT_WEIGHTS["description"]
        available_evidence.append("description")

        loc_score: float | None = None
        if context_cmp.location_similarity is not None:
            loc_score = round(max(0.0, min(100.0, float(context_cmp.location_similarity))), 2)
            weighted_sum += loc_score * DEFAULT_WEIGHTS["location"]
            active_weight += DEFAULT_WEIGHTS["location"]
            available_evidence.append("location")

        time_score: float | None = None
        if context_cmp.time_similarity is not None:
            time_score = round(max(0.0, min(100.0, float(context_cmp.time_similarity))), 2)
            weighted_sum += time_score * DEFAULT_WEIGHTS["time"]
            active_weight += DEFAULT_WEIGHTS["time"]
            available_evidence.append("time")

        matching_evidence.extend(context_cmp.matching_evidence)
        conflicting_evidence.extend(context_cmp.conflicting_evidence)
        missing_evidence.extend(context_cmp.missing_evidence)
        return desc_score, loc_score, time_score, weighted_sum, active_weight

    def evaluate_pair(
        self,
        *,
        lost_item_id: int,
        found_item_id: int,
        vision_cmp: VisionComparisonSchema | None,
        vision_failed: bool,
        context_cmp: ContextComparisonResult | None,
        context_failed: bool,
        analysis_model: str | None,
    ) -> MatchEvaluationResult:
        """Calculate weighted similarity score, classification, and grounded explanation."""
        available_evidence: list[str] = []
        missing_evidence: list[str] = []
        matching_evidence: list[str] = []
        conflicting_evidence: list[str] = []

        weighted_sum = 0.0
        active_weight_total = 0.0
        img_score: float | None = None

        if vision_failed:
            active_weight_total += DEFAULT_WEIGHTS["image"]
            conflicting_evidence.append(
                "Visual comparison could not complete due to an AI analysis failure."
            )
        elif vision_cmp is not None:
            img_score = round(max(0.0, min(100.0, float(vision_cmp.visual_similarity_score))), 2)
            weighted_sum += img_score * DEFAULT_WEIGHTS["image"]
            active_weight_total += DEFAULT_WEIGHTS["image"]
            available_evidence.append("image")
            matching_evidence.extend(vision_cmp.matching_visual_attributes)
            conflicting_evidence.extend(vision_cmp.conflicting_visual_attributes)
        else:
            missing_evidence.append(
                "Image similarity unavailable because one or both reports lack an image; weight redistributed across remaining evidence."
            )

        desc_score, loc_score, time_score, ctx_sum, ctx_weight = self._accumulate_context_signals(
            context_cmp,
            context_failed,
            available_evidence,
            missing_evidence,
            matching_evidence,
            conflicting_evidence,
        )
        weighted_sum += ctx_sum
        active_weight_total += ctx_weight

        overall_score = 0.0 if active_weight_total <= 0.0 else round(weighted_sum / active_weight_total, 2)

        incompatible_types = bool(context_cmp and not context_cmp.items_compatible)
        low_visual_type_match = img_score is not None and img_score < 30.0
        if incompatible_types or (desc_score is not None and desc_score < 30.0 and low_visual_type_match):
            overall_score = min(overall_score, 40.0)
            if "Conflicting item type or core description." not in conflicting_evidence:
                conflicting_evidence.append("Conflicting item type or core description.")

        if len(available_evidence) < 2 and overall_score >= 85.0:
            overall_score = 84.0

        classification = classify_score(overall_score)

        # Grounded explanation constructed strictly from verified evidence lists
        parts: list[str] = [
            f"{classification} ({overall_score:.1f}% across {', '.join(available_evidence) or 'no available'} evidence)."
        ]
        if context_cmp and context_cmp.explanation:
            parts.append(context_cmp.explanation)
        if vision_cmp and vision_cmp.explanation:
            parts.append(vision_cmp.explanation)
        if missing_evidence:
            parts.append(f"Limitations: {' '.join(missing_evidence)}")
        parts.append("Similarity scores are heuristic estimates and require ownership verification.")

        # Deduplicate evidence strings preserving order
        def _dedupe(items: list[str]) -> list[str]:
            seen = set()
            out = []
            for entry in items:
                clean = (entry or "").strip()
                if clean and clean not in seen:
                    seen.add(clean)
                    out.append(clean)
            return out

        return MatchEvaluationResult(
            lost_item_id=lost_item_id,
            found_item_id=found_item_id,
            image_similarity=img_score,
            description_similarity=desc_score,
            location_similarity=loc_score,
            time_similarity=time_score,
            overall_score=overall_score,
            available_evidence=available_evidence,
            missing_evidence=_dedupe(missing_evidence),
            matching_evidence=_dedupe(matching_evidence),
            conflicting_evidence=_dedupe(conflicting_evidence),
            explanation=" ".join(parts),
            match_classification=classification,
            analysis_model=analysis_model,
            scoring_version=SCORING_VERSION,
        )

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Evaluate a candidate pair from structured AgentInput."""
        result = self.evaluate_pair(**agent_input.payload)
        return AgentOutput(
            agent_name=self.name,
            status="completed",
            data=result.model_dump(),
            reasoning_summary=result.explanation,
        )
