from typing import TypedDict, List, Dict, Any, Annotated, Optional
import operator

class AgentState(TypedDict):
    """
    Shared AgentState schema for the AutoLand AI multi-agent LangGraph system.
    """
    message_history: Annotated[List[Any], operator.add]
    current_message: str
    intent: Optional[str]  # quote_request, scheduling_inquiry, billing_inquiry, escalation, general_inquiry
    sentiment: Optional[str]  # positive, neutral, negative, angry
    customer_info: Optional[Dict[str, Any]]
    quote_draft: Optional[Dict[str, Any]]
    scheduling_proposal: Optional[Dict[str, Any]]
    invoice_info: Optional[Dict[str, Any]]
    escalation_notes: Optional[str]
    reply_draft: Optional[str]

