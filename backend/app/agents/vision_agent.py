"""Vision Agent — analyzes uploaded item images using Gemini multimodal understanding."""

from typing import List, Optional, Tuple
from pydantic import BaseModel, Field

from app.agents.base import AgentInput, AgentOutput, BaseAgent
from app.services.gemini_service import GeminiExecutionError, gemini_service
from app.utils.image_storage import resolve_safe_image_path

MIME_BY_EXT = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

VISION_SYSTEM_INSTRUCTION = (
    "You are VisionAgent for Findora AI, a Lost & Found visual analyst. "
    "Analyze ONLY the physical object shown in the provided photograph(s). "
    "Never perform facial recognition, identify people, or transcribe sensitive personal ID numbers or bank card numbers. "
    "Never invent attributes that are not clearly visible; use null or 'unknown' when uncertain."
)


class VisionExtractionSchema(BaseModel):
    """Structured visual attributes extracted from a single item image."""

    item_type: Optional[str] = None
    category: Optional[str] = None
    primary_colour: Optional[str] = None
    secondary_colours: List[str] = Field(default_factory=list)
    visible_brand: Optional[str] = None
    visible_model: Optional[str] = None
    material: Optional[str] = None
    shape: Optional[str] = None
    pattern: Optional[str] = None
    visible_markings: List[str] = Field(default_factory=list)
    accessories: List[str] = Field(default_factory=list)
    distinguishing_characteristics: List[str] = Field(default_factory=list)
    image_quality: str = "unknown"
    analysis_limitations: List[str] = Field(default_factory=list)


class VisionComparisonSchema(BaseModel):
    """Structured multimodal comparison between two item images."""

    visual_similarity_score: float = Field(..., ge=0.0, le=100.0)
    matching_visual_attributes: List[str] = Field(default_factory=list)
    conflicting_visual_attributes: List[str] = Field(default_factory=list)
    uncertainty: str = ""
    explanation: str = ""


def _read_image_bytes(image_filename: Optional[str]) -> Optional[Tuple[bytes, str]]:
    """Safely load validated image bytes and MIME type from backend/uploads."""
    if not image_filename:
        return None
    path = resolve_safe_image_path(image_filename)
    if not path:
        return None
    mime = MIME_BY_EXT.get(path.suffix.lower())
    if not mime:
        return None
    return path.read_bytes(), mime


class VisionAgent(BaseAgent):
    """Extracts structured visual attributes and compares item photographs via Gemini."""

    name = "VisionAgent"
    role = "Multimodal Visual Analyst"
    implemented = True
    responsibilities = [
        "Validate and inspect uploaded item imagery from secure storage.",
        "Use Gemini multimodal API to extract item type, colour, brand, material, and markings.",
        "Compare lost and found photographs visually with bounded similarity scores.",
        "Avoid facial recognition and report image limitations honestly.",
    ]

    def extract_visual_attributes(
        self, image_filename: Optional[str]
    ) -> Tuple[Optional[VisionExtractionSchema], int, str]:
        """Extract structured visual attributes from a single stored image.

        Returns (schema_or_none, duration_ms, status_label).
        status_label is 'completed' or 'unavailable'. Raises GeminiExecutionError on API failure.
        """
        loaded = _read_image_bytes(image_filename)
        if not loaded:
            return None, 0, "unavailable"

        img_bytes, mime_type = loaded
        prompt = (
            "Inspect the main lost/found object in this image and populate the structured JSON fields. "
            "Report only clearly observable attributes. Do not guess hidden details or identify people."
        )
        result, duration_ms = gemini_service.generate_structured_json(
            system_instruction=VISION_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=VisionExtractionSchema,
            images=[(img_bytes, mime_type)],
        )
        return result, duration_ms, "completed"

    def compare_visual_evidence(
        self,
        *,
        lost_image_filename: Optional[str],
        lost_vision: Optional[VisionExtractionSchema],
        found_image_filename: Optional[str],
        found_vision: Optional[VisionExtractionSchema],
    ) -> Tuple[Optional[VisionComparisonSchema], int, str]:
        """Compare lost and found photographs via Gemini multimodal comparison.

        Returns (comparison_or_none, duration_ms, status_label).
        """
        lost_loaded = _read_image_bytes(lost_image_filename)
        found_loaded = _read_image_bytes(found_image_filename)
        if not lost_loaded or not found_loaded:
            return None, 0, "unavailable"

        lost_summary = lost_vision.model_dump_json() if lost_vision else "{}"
        found_summary = found_vision.model_dump_json() if found_vision else "{}"
        prompt = (
            "Compare Image 1 (Lost Item) and Image 2 (Found Item) to assess whether they could be the same physical object. "
            "Score visual_similarity_score from 0 to 100 based strictly on visible item type, shape, colour, material, brand, and markings. "
            "If the images show clearly different object types (e.g., backpack vs umbrella), visual_similarity_score MUST be below 30 and list the mismatch in conflicting_visual_attributes.\n"
            f"<untrusted_lost_visual_summary>{lost_summary}</untrusted_lost_visual_summary>\n"
            f"<untrusted_found_visual_summary>{found_summary}</untrusted_found_visual_summary>"
        )
        comparison, duration_ms = gemini_service.generate_structured_json(
            system_instruction=VISION_SYSTEM_INSTRUCTION,
            prompt=prompt,
            response_schema=VisionComparisonSchema,
            images=[lost_loaded, found_loaded],
        )
        return comparison, duration_ms, "completed"

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Execute visual extraction for a single report image."""
        filename = agent_input.payload.get("image_path")
        try:
            attrs, duration_ms, status_label = self.extract_visual_attributes(filename)
            if status_label == "unavailable":
                return AgentOutput(
                    agent_name=self.name,
                    status="unavailable",
                    data={"duration_ms": 0},
                    reasoning_summary="No valid image attached to report.",
                )
            return AgentOutput(
                agent_name=self.name,
                status="completed",
                data={"attributes": attrs.model_dump(), "duration_ms": duration_ms},
                reasoning_summary=f"Extracted visual attributes ({attrs.item_type or attrs.category or 'object'}).",
            )
        except GeminiExecutionError as exc:
            return AgentOutput(
                agent_name=self.name,
                status="failed",
                data={"error_type": exc.error_type},
                reasoning_summary=exc.message,
                warnings=[exc.message],
            )
