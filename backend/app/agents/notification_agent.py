"""Notification Agent — generates real in-app alerts for qualifying potential matches."""

from typing import List, Optional
from sqlalchemy.orm import Session

from app.agents.base import AgentInput, AgentOutput, BaseAgent
from app.models.item import FoundItem, LostItem
from app.models.workflow import Match, Notification


class NotificationAgent(BaseAgent):
    """Composes and persists deduplicated in-app notifications for match owners."""

    name = "NotificationAgent"
    role = "Alert & Communication Coordinator"
    implemented = True
    responsibilities = [
        "Notify the lost item reporter and found item reporter on qualifying matches.",
        "Prevent duplicate notifications for the same match event.",
        "Exclude confidential ownership details and avoid claiming recovery is verified.",
    ]

    def notify_match_parties(
        self,
        db: Session,
        *,
        match: Match,
        lost_item: LostItem,
        found_item: FoundItem,
    ) -> List[Notification]:
        """Create deduplicated match notifications for lost and found owners."""
        created: List[Notification] = []
        related_ref = f"match:{match.id}"
        classification = match.match_classification or "Potential match"
        score_text = f"{match.overall_score:.1f}%" if match.overall_score is not None else "N/A"

        targets = [
            (
                lost_item.user_id,
                f"Potential Match Found for {lost_item.item_name}",
                (
                    f"A found item ('{found_item.item_name}') matched your lost report "
                    f"with {score_text} similarity ({classification}). Review AI Matches "
                    f"(Ref: {related_ref}) before proceeding to ownership verification."
                ),
            ),
            (
                found_item.user_id,
                f"Potential Owner Match for {found_item.item_name}",
                (
                    f"A lost report ('{lost_item.item_name}') matched your found item "
                    f"with {score_text} similarity ({classification}). Inspect AI Matches "
                    f"(Ref: {related_ref}) for upcoming ownership verification."
                ),
            ),
        ]

        notified_users_this_call = set()
        for user_id, title, message in targets:
            if user_id in notified_users_this_call:
                continue
            notified_users_this_call.add(user_id)

            existing = (
                db.query(Notification)
                .filter(
                    Notification.user_id == user_id,
                    Notification.notification_type == "match",
                    Notification.related_entity_id == related_ref,
                )
                .first()
            )
            if existing:
                continue

            notif = Notification(
                user_id=user_id,
                notification_type="match",
                title=title[:160],
                message=message,
                related_entity_id=related_ref,
                is_read=False,
            )
            db.add(notif)
            created.append(notif)

        if created:
            db.commit()
            for notif in created:
                db.refresh(notif)

        return created

    def notify_event(
        self,
        db: Session,
        *,
        user_id: int,
        notification_type: str,
        title: str,
        message: str,
        related_entity_id: str,
        deduplicate: bool = True,
        commit: bool = True,
    ) -> Optional[Notification]:
        """Persist a single notification safely without exposing answers or raw tokens."""
        if deduplicate:
            existing = (
                db.query(Notification)
                .filter(
                    Notification.user_id == user_id,
                    Notification.notification_type == notification_type,
                    Notification.related_entity_id == related_entity_id,
                )
                .first()
            )
            if existing:
                return None

        notif = Notification(
            user_id=user_id,
            notification_type=notification_type,
            title=title[:160],
            message=message,
            related_entity_id=related_entity_id,
            is_read=False,
        )
        db.add(notif)
        if commit:
            db.commit()
            db.refresh(notif)
        return notif

    async def run(self, agent_input: AgentInput) -> AgentOutput:
        """Create notifications from an active database session."""
        raise NotImplementedError("Use notify_match_parties with an active SQLAlchemy Session.")
