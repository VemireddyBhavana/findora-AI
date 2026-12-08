"""Pydantic schemas for Phase 4 investigations, matches, agent status, report analysis, and AI Detective."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class AgentLogResponse(BaseModel):
    """Single real execution log entry from agent_logs."""

    id: int
    investigation_id: str
    agent_name: str
    action: str
    status: str
    started_at: datetime
    completed_at: datetime | None = None
    duration_ms: int | None = None
    output_summary: str | None = None
    error_message: str | None = None

    model_config = {"from_attributes": True}


class InvestigationResponse(BaseModel):
    """Persisted multi-agent investigation summary."""

    id: int
    investigation_id: str
    trigger_report_id: int
    trigger_report_type: str
    trigger_report_name: str | None = None
    investigation_status: str
    started_at: datetime | None = None
    completed_at: datetime | None = None
    candidate_count: int
    match_count: int
    error_summary: str | None = None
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
    image_url: str | None = None
    status: str


class MatchResponse(BaseModel):
    """Explainable potential match record."""

    id: int
    lost_item_id: int
    found_item_id: int
    lost_item: MatchReportSummary
    found_item: MatchReportSummary
    image_similarity: float | None = None
    description_similarity: float | None = None
    location_similarity: float | None = None
    time_similarity: float | None = None
    overall_score: float
    available_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    matching_evidence: list[str] = Field(default_factory=list)
    conflicting_evidence: list[str] = Field(default_factory=list)
    explanation: str
    match_classification: str
    analysis_model: str | None = None
    scoring_version: str | None = None
    investigation_id: str | None = None
    investigation_status: str | None = None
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
    duration_ms: int | None = None
    output_summary: str | None = None
    last_updated: datetime | None = None


class ReportAnalysisResponse(BaseModel):
    """Public-safe persisted Gemini image and context analysis for a report."""

    report_id: int
    report_type: str
    image_status: str
    context_status: str
    analysis_status: str
    model_name: str | None = None
    image_analysis: dict[str, Any] | None = None
    context_analysis: dict[str, Any] | None = None
    error_message: str | None = None
    updated_at: datetime | None = None


class ChatHistoryTurn(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    text: str = Field(..., min_length=1, max_length=2000)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)
    history: list[ChatHistoryTurn] = Field(default_factory=list, max_length=10)


class AiChatResponse(BaseModel):
    reply: str
    model: str
    duration_ms: int
    grounded_reports: int
    grounded_matches: int


# ---------------------------------------------------------------------------
# Phase 5: Ownership Claims, Verification Challenges, Review & QR Recovery
# ---------------------------------------------------------------------------


class ClaimCreateRequest(BaseModel):
    match_id: int = Field(..., ge=1)


class ClaimRejectRequest(BaseModel):
    reason: str = Field(..., min_length=4, max_length=500)


class ClaimApproveRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=500)


class ClaimReviewRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=500)


class PublicQuestionItem(BaseModel):
    """Only question ID and text — strictly never expected answers or private criteria."""

    question_id: str
    question_text: str
    question_type: str = "distinguishing_mark"


class VerificationAnswerInput(BaseModel):
    question_id: str = Field(..., min_length=1, max_length=32)
    answer: str = Field(..., min_length=1, max_length=1000)


class VerificationSubmitRequest(BaseModel):
    answers: list[VerificationAnswerInput] = Field(..., min_length=1, max_length=5)


class VerificationChallengePublicResponse(BaseModel):
    challenge_id: str
    claim_id: int
    match_id: int
    questions: list[PublicQuestionItem] = Field(default_factory=list)
    attempt_count: int
    max_attempts: int
    remaining_attempts: int
    verification_status: str
    claim_status: str
    verification_score: float | None = None
    verification_summary: str | None = None
    expires_at: datetime | None = None
    created_at: datetime


class VerificationSubmitResponse(BaseModel):
    claim_id: int
    challenge_id: str
    claim_status: str
    verification_status: str
    verification_score: float | None = None
    verification_summary: str
    attempt_count: int
    max_attempts: int
    remaining_attempts: int
    expires_at: datetime | None = None


class ClaimResponse(BaseModel):
    id: int
    claim_key: str
    match_id: int
    lost_item_id: int
    found_item_id: int
    claimant_id: int
    finder_id: int
    claim_status: str
    verification_status: str
    verification_score: float | None = None
    verification_summary: str | None = None
    attempt_count: int
    max_attempts: int
    reviewed_by: int | None = None
    reviewed_at: datetime | None = None
    rejection_reason: str | None = None
    review_notes: str | None = None
    created_at: datetime
    updated_at: datetime
    recovered_at: datetime | None = None
    lost_item: MatchReportSummary
    found_item: MatchReportSummary
    match_score: float | None = None
    investigation_id: str | None = None
    # Reviewer-only enriched fields (never populated with confidential answers for claimants)
    claimant_name: str | None = None
    claimant_email: str | None = None
    conflicting_evidence: list[str] = Field(default_factory=list)
    submitted_attempts: list[dict[str, Any]] | None = None
    storage_location: str | None = None


class RecoveryTokenIssueResponse(BaseModel):
    claim_id: int
    match_id: int
    claim_status: str
    recovery_token: str
    qr_code_data_url: str
    expires_at: datetime
    storage_location: str
    found_item: MatchReportSummary


class RecoveryStatusResponse(BaseModel):
    claim_id: int
    claim_status: str
    has_active_token: bool
    token_prefix: str | None = None
    expires_at: datetime | None = None
    used_at: datetime | None = None
    revoked_at: datetime | None = None
    recovered_at: datetime | None = None
    storage_location: str | None = None


class RecoveryTokenActionRequest(BaseModel):
    token: str = Field(..., min_length=10, max_length=500)


class RecoveryValidateResponse(BaseModel):
    valid: bool
    claim_id: int
    match_id: int
    found_item_id: int
    lost_item_id: int
    item_name: str
    category: str
    found_location: str
    storage_location: str
    claimant_name: str
    claimant_email: str
    expires_at: datetime
    claim_status: str


class RecoveryConfirmResponse(BaseModel):
    recovered: bool
    claim_id: int
    match_id: int
    lost_item_id: int
    found_item_id: int
    claim_status: str
    recovered_at: datetime
    confirmed_by: int
