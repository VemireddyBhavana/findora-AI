"""Pydantic schemas for Phase 4 investigations, matches, agent status, report analysis, and AI Detective."""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class AgentLogResponse(BaseModel):
    """Single real execution log entry from agent_logs."""

    id: int
    investigation_id: str
    agent_name: str
    action: str
    status: str
    started_at: datetime
    completed_at: Optional[datetime] = None
    duration_ms: Optional[int] = None
    output_summary: Optional[str] = None
    error_message: Optional[str] = None

    model_config = {"from_attributes": True}


class InvestigationResponse(BaseModel):
    """Persisted multi-agent investigation summary."""

    id: int
    investigation_id: str
    trigger_report_id: int
    trigger_report_type: str
    trigger_report_name: Optional[str] = None
    investigation_status: str
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    candidate_count: int
    match_count: int
    error_summary: Optional[str] = None
    created_at: datetime


class MatchReportSummary(BaseModel):
    """Public-safe lost or found report summary embedded inside match details."""

    id: int
    report_key: str
    type: str
    item_name: str
    category: str
    description: str
    location: str
    event_date: str
    event_time: str
    image_url: Optional[str] = None
    status: str


class MatchResponse(BaseModel):
    """Explainable potential match record."""

    id: int
    lost_item_id: int
    found_item_id: int
    lost_item: MatchReportSummary
    found_item: MatchReportSummary
    image_similarity: Optional[float] = None
    description_similarity: Optional[float] = None
    location_similarity: Optional[float] = None
    time_similarity: Optional[float] = None
    overall_score: float
    available_evidence: List[str] = Field(default_factory=list)
    missing_evidence: List[str] = Field(default_factory=list)
    matching_evidence: List[str] = Field(default_factory=list)
    conflicting_evidence: List[str] = Field(default_factory=list)
    explanation: str
    match_classification: str
    analysis_model: Optional[str] = None
    scoring_version: Optional[str] = None
    investigation_id: Optional[str] = None
    investigation_status: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: datetime


class AgentStatusItem(BaseModel):
    """Live agent status derived from backend implementation and execution logs."""

    id: str
    name: str
    role: str
    implemented: bool
    status: str
    responsibility: str
    latest_action: str
    duration_ms: Optional[int] = None
    output_summary: Optional[str] = None
    last_updated: Optional[datetime] = None


class ReportAnalysisResponse(BaseModel):
    """Public-safe persisted Gemini image and context analysis for a report."""

    report_id: int
    report_type: str
    image_status: str
    context_status: str
    analysis_status: str
    model_name: Optional[str] = None
    image_analysis: Optional[Dict[str, Any]] = None
    context_analysis: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    updated_at: Optional[datetime] = None


class ChatHistoryTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    text: str = Field(..., min_length=1, max_length=2000)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    history: List[ChatHistoryTurn] = Field(default_factory=list, max_length=10)


class AiChatResponse(BaseModel):
    reply: str
    model: str
    duration_ms: int
    grounded_reports: int
    grounded_matches: int
