from pydantic import BaseModel, Field, EmailStr
from typing import List, Dict, Any, Optional, Literal

# 1. Intent Node Output
class IntentAgentOutput(BaseModel):
    intent: Literal[
        "quote_request", 
        "scheduling_inquiry", 
        "billing_inquiry", 
        "escalation", 
        "general_inquiry"
    ] = Field(description="The primary intent inferred from the customer's message.")
    entities: Dict[str, Any] = Field(
        default_factory=dict,
        description="Parsed entities (e.g. sqft: 2000, address: '123 Main St', dates/times)."
    )
    confidence: float = Field(ge=0.0, le=1.0, description="Confidence score from 0.0 to 1.0.")
    reasoning: str = Field(description="Brief reasoning for classification.")

# 2. Sentiment Node Output
class SentimentAgentOutput(BaseModel):
    sentiment: Literal["positive", "neutral", "negative", "angry"] = Field(
        description="Sentiment classification of the customer email."
    )
    score: float = Field(ge=-1.0, le=1.0, description="Sentiment polarity score.")
    urgency: Literal["low", "medium", "high", "urgent"] = Field(
        description="The customer's timeline urgency."
    )
    key_phrases: List[str] = Field(
        default_factory=list,
        description="Exact substrings triggering this sentiment classification."
    )

# 3. CRM Node Output
class CRMAgentOutput(BaseModel):
    action: Literal["retrieve", "create", "update", "none"] = Field(
        description="Operation to apply in the CRM system."
    )
    first_name: Optional[str] = Field(None, description="Customer first name.")
    last_name: Optional[str] = Field(None, description="Customer last name.")
    phone: Optional[str] = Field(None, description="Customer phone number.")
    email: EmailStr = Field(description="Customer email address.")

# 4. Quote Node Output
class QuoteAgentOutput(BaseModel):
    action: Literal["create_draft", "update_draft", "none"] = Field(
        description="Database action required for quotes."
    )
    estimated_amount: Optional[float] = Field(None, description="Calculated quote estimate.")
    description: Optional[str] = Field(None, description="Quote line-items details.")
    needs_clarification: bool = Field(default=False, description="Flag indicating missing context.")
    clarification_question: Optional[str] = Field(None, description="Question targeting missing data.")

# 5. Scheduling Node Output
class SchedulingAgentOutput(BaseModel):
    action: Literal["check_availability", "propose_slots", "book_slot", "none"] = Field(
        description="Scheduling action required."
    )
    preferred_date: Optional[str] = Field(None, description="Requested date.")
    preferred_time_range: Optional[str] = Field(None, description="Time slot preference.")
    proposed_slots: List[Dict[str, Any]] = Field(default_factory=list, description="Available slots.")

# 6. Invoice Node Output
class InvoiceAgentOutput(BaseModel):
    action: Literal["query_status", "draft_invoice", "none"] = Field(
        description="Database invoice operation."
    )
    invoice_id: Optional[str] = Field(None, description="UUID of target invoice.")
    amount: Optional[float] = Field(None, description="Invoice amount.")
    status: Optional[str] = Field(None, description="Current payment status.")
    response_message: str = Field(description="Invoice summary response details.")

# 7. Escalation Node Output
class EscalationAgentOutput(BaseModel):
    escalated: bool = Field(description="Indicates if escalation is triggered.")
    priority: Literal["low", "medium", "high", "urgent"] = Field(description="Priority value.")
    reason: str = Field(description="Explanation of the escalation trigger.")

# 8. Email Node Output
class EmailAgentOutput(BaseModel):
    subject: str = Field(description="Subject line for the response.")
    body: str = Field(description="Plain text or HTML body of the reply.")
    recipients: List[EmailStr] = Field(description="Destination emails.")
    requires_human_review: bool = Field(default=False, description="Flag for review queue.")
    review_reason: Optional[str] = Field(None, description="Reason human review was triggered.")
