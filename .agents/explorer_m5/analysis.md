# Milestone 5 Analysis: LangGraph Multi-Agent System Blueprint

This document details the architectural analysis and design blueprints for the AutoLand AI multi-agent LangGraph system.

---

## 1. Multi-Agent Graph Design

### 1.1 Shared State Schema (`backend/app/agents/state.py`)
To coordinate the 8 independent agents, we define a shared state schema `State` using `TypedDict` and `langchain-core` message representations. This permits state mutation while preserving conversation history via `operator.add`.

```python
# backend/app/agents/state.py

import operator
from typing import TypedDict, List, Dict, Any, Annotated, Optional
from langchain_core.messages import BaseMessage

class CustomerProfile(TypedDict, total=False):
    id: Optional[str]
    first_name: str
    last_name: str
    email: str
    phone: Optional[str]
    properties: List[Dict[str, Any]]

class IntentData(TypedDict, total=False):
    intent: str  # Literal: ask_quote, book_appointment, billing_issue, update_profile, complaint, general_inquiry, unsupported
    entities: Dict[str, Any]  # e.g., property details, job details, date/time
    confidence: float
    reasoning: str

class SentimentData(TypedDict, total=False):
    sentiment: str  # Literal: positive, neutral, negative, angry
    score: float  # Scale from -1.0 to 1.0
    urgency: str  # Literal: low, medium, high, urgent
    key_phrases: List[str]

class QuoteData(TypedDict, total=False):
    action: str  # Literal: create_draft, update_draft, none
    quote_id: Optional[str]
    property_id: Optional[str]
    amount: Optional[float]
    description: Optional[str]
    needs_clarification: bool
    clarification_question: Optional[str]

class SchedulingData(TypedDict, total=False):
    action: str  # Literal: check_availability, propose_slots, book_slot, none
    preferred_date: Optional[str]
    preferred_time_range: Optional[str]
    proposed_slots: List[Dict[str, Any]]
    booking_slot_id: Optional[str]
    status: str
    message: str

class InvoiceData(TypedDict, total=False):
    action: str  # Literal: query_status, draft_invoice, none
    invoice_id: Optional[str]
    job_id: Optional[str]
    amount: Optional[float]
    status: Optional[str]
    due_date: Optional[str]
    response_message: str

class EscalationData(TypedDict, total=False):
    escalated: bool
    priority: str  # Literal: low, medium, high, urgent
    reason: str
    suggested_department: str
    escalation_id: Optional[str]

class EmailDraft(TypedDict, total=False):
    subject: str
    body: str
    recipients: List[str]
    requires_human_review: bool
    review_reason: Optional[str]

class State(TypedDict):
    # Message history with standard LangGraph reducer
    messages: Annotated[List[BaseMessage], operator.add]
    
    # Customer identity & context from CRM
    customer_data: Optional[CustomerProfile]
    
    # Analysis results
    intent: Optional[IntentData]
    sentiment: Optional[SentimentData]
    
    # Domain-specific outputs
    quote_data: Optional[QuoteData]
    scheduling_data: Optional[SchedulingData]
    invoice_data: Optional[InvoiceData]
    escalation_data: Optional[EscalationData]
    
    # Output response
    email_draft: Optional[EmailDraft]
    
    # Internal routing flags & control metadata
    routing_flags: Dict[str, Any]
```

---

### 1.2 Main Orchestrator Graph (`backend/app/agents/graph.py`)
The orchestrator coordinates the agents using a defined flow:
1. **CRM Lookup** acts as the entry node, attempting to identify the customer.
2. **Intent & Sentiment Analysis** are executed sequentially to populate the analysis metadata.
3. A **Conditional Router** evaluates intent, sentiment, and confidence scores to route the conversation to the appropriate domain node: `Quote`, `Scheduling`, `Invoice`, or `Escalation`.
4. Any of these specialized nodes then transitions control to the **Email Node** to synthesize the state into a draft reply.
5. The graph concludes at `END`.

```python
# backend/app/agents/graph.py

from langgraph.graph import StateGraph, END
from app.agents.state import State
from app.agents.nodes import (
    crm_node,
    intent_node,
    sentiment_node,
    quote_node,
    scheduling_node,
    invoice_node,
    escalation_node,
    email_node
)

def router_decision(state: State) -> str:
    """
    Evaluates state metadata and dictates routing.
    """
    sentiment = state.get("sentiment") or {}
    intent = state.get("intent") or {}
    
    # 1. Angry sentiment or explicit complaints route immediately to Escalation
    if sentiment.get("sentiment") == "angry" or intent.get("intent") in ["complaint", "unsupported"]:
        return "escalation"
        
    # 2. Quote inquiries route to Quote Node
    if intent.get("intent") in ["ask_quote", "update_quote"]:
        return "quote"
        
    # 3. Scheduling requests route to Scheduling Node
    if intent.get("intent") in ["book_appointment", "check_availability"]:
        return "scheduling"
        
    # 4. Invoice/billing queries route to Invoice Node
    if intent.get("intent") in ["billing_issue", "invoice_query"]:
        return "invoice"
        
    # 5. Default back to Email Node for general inquiries
    return "email"

# Initialize Graph
workflow = StateGraph(State)

# Add Nodes
workflow.add_node("crm", crm_node)
workflow.add_node("intent", intent_node)
workflow.add_node("sentiment", sentiment_node)
workflow.add_node("quote", quote_node)
workflow.add_node("scheduling", scheduling_node)
workflow.add_node("invoice", invoice_node)
workflow.add_node("escalation", escalation_node)
workflow.add_node("email", email_node)

# Flow Connections
workflow.set_entry_point("crm")
workflow.add_edge("crm", "intent")
workflow.add_edge("intent", "sentiment")

# Conditional Router mapping
workflow.add_conditional_edges(
    "sentiment",
    router_decision,
    {
        "escalation": "escalation",
        "quote": "quote",
        "scheduling": "scheduling",
        "invoice": "invoice",
        "email": "email"
    }
)

# Connect Domain Nodes to Responder Node
workflow.add_edge("quote", "email")
workflow.add_edge("scheduling", "email")
workflow.add_edge("invoice", "email")
workflow.add_edge("escalation", "email")

# Compile Graph
app = workflow.compile()
```

---

## 2. DB Prompt Versioning Design

To prevent hardcoding system prompts and enable runtime modifications, agents retrieve prompt templates from the `ai_prompts` database table dynamically. 

### 2.1 Prompt Table Schema Recap
The database table `ai_prompts` is structured as follows:
- `id` (`UUID`, PK): Unique prompt template identifier.
- `name` (`VARCHAR(100)`, Indexed): Identifier (e.g., `agent_intent`, `agent_quote`).
- `version` (`VARCHAR(20)`, Indexed): Dynamic version string (e.g., `1.0.0`, `1.1.0`).
- `prompt_text` (`TEXT`): Full prompt template containing Jinja/Format variables.
- `description` (`VARCHAR(255)`): Internal notes detailing prompt usage.
- Unique constraint on `(name, version)` ensures strict versioning.

### 2.2 Dynamic Prompt Loader Implementation
We design a prompt resolver with **in-memory caching** and a **hardcoded fallback mechanism** to ensure the graph execution is both performant and robust to database outages.

```python
# backend/app/agents/prompts.py

import logging
from typing import Dict
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from app.db.models import AIPrompt

logger = logging.getLogger(__name__)

# Fallback prompts if DB is empty or unreachable
DEFAULT_PROMPTS: Dict[str, str] = {
    "agent_intent": (
        "You are the AutoLand AI Intent Agent. Classify the customer's intent "
        "and parse entities from the conversation history:\n{history}"
    ),
    "agent_sentiment": (
        "Analyze the sentiment of the following customer message:\n{message}"
    ),
    "agent_email": (
        "You are the AutoLand customer support agent. Draft a polite reply based "
        "on the intent: {intent}, customer profile: {customer_data}, and actions taken: {context}."
    ),
    "agent_quote": "Draft or update a quote based on: {entities}",
    "agent_scheduling": "Propose or book scheduling slots: {entities}",
    "agent_invoice": "Analyze invoice/payment query: {entities}",
    "agent_escalation": "Formulate escalation details: {reason}",
}

# Cache structure to save DB queries
_PROMPT_CACHE: Dict[str, str] = {}

async def get_prompt_template(
    db: AsyncSession, 
    name: str, 
    version: str = "latest", 
    use_cache: bool = True
) -> str:
    """
    Retrieves prompt template dynamically from the DB with fallback and caching.
    """
    cache_key = f"{name}:{version}"
    if use_cache and cache_key in _PROMPT_CACHE:
        return _PROMPT_CACHE[cache_key]
        
    try:
        if version == "latest":
            stmt = (
                select(AIPrompt)
                .where(AIPrompt.name == name)
                .order_by(AIPrompt.created_at.desc())
                .limit(1)
            )
        else:
            stmt = select(AIPrompt).where(AIPrompt.name == name, AIPrompt.version == version)
            
        result = await db.execute(stmt)
        prompt = result.scalars().first()
        
        if prompt:
            template = prompt.prompt_text
            if use_cache:
                _PROMPT_CACHE[cache_key] = template
            return template
            
        logger.warning(f"Prompt '{name}' (version '{version}') not found in DB. Falling back to defaults.")
        
    except Exception as e:
        logger.error(f"Error fetching prompt '{name}' from DB: {e}. Using fallback.")
        
    return DEFAULT_PROMPTS.get(name, "Default system instruction.")

def clear_prompt_cache():
    _PROMPT_CACHE.clear()
```

---

## 3. Structured Outputs Design

Each agent's output is structured using Pydantic v2 models, enabling type-safe state transitions and seamless ingestion by down-stream agent nodes. 

We utilize LangChain's `.with_structured_output(...)` interface, which uses JSON schema/tool calling features of modern LLMs under the hood.

```python
# backend/app/agents/schemas.py

from pydantic import BaseModel, Field, EmailStr
from typing import List, Dict, Any, Optional, Literal

# 1. Intent Node Output
class IntentAgentOutput(BaseModel):
    intent: Literal[
        "ask_quote", 
        "book_appointment", 
        "billing_issue", 
        "update_profile", 
        "complaint", 
        "general_inquiry", 
        "unsupported"
    ] = Field(description="The primary intent inferred from the email.")
    entities: Dict[str, Any] = Field(
        default_factory=dict,
        description="Parsed metadata (e.g. sqft: 2000, address: '123 Main', requested_date: '2026-07-10')."
    )
    confidence: float = Field(ge=0.0, le=1.0, description="Inference confidence score.")
    reasoning: str = Field(description="Step-by-step reasoning details.")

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
    address_to_add: Optional[str] = Field(None, description="New property address to associate.")
    size_sqft: Optional[float] = Field(None, description="Size of property in sqft.")
    property_type: Optional[Literal["residential", "commercial"]] = Field(None)

# 4. Quote Node Output
class QuoteAgentOutput(BaseModel):
    action: Literal["create_draft", "update_draft", "none"] = Field(
        description="Database action required for quotes."
    )
    property_id: Optional[str] = Field(None, description="UUID string of property.")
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
    booking_slot_id: Optional[str] = Field(None, description="Chosen slot ID to book.")

# 6. Invoice Node Output
class InvoiceAgentOutput(BaseModel):
    action: Literal["query_status", "draft_invoice", "none"] = Field(
        description="Database invoice operation."
    )
    invoice_id: Optional[str] = Field(None, description="UUID of targets invoice.")
    job_id: Optional[str] = Field(None, description="Job ID to invoice.")
    amount: Optional[float] = Field(None, description="Invoice amount.")
    status: Optional[str] = Field(None, description="Current payment status.")
    due_date: Optional[str] = Field(None, description="Invoice due date.")
    response_message: str = Field(description="Invoice summary response details.")

# 7. Escalation Node Output
class EscalationAgentOutput(BaseModel):
    escalated: bool = Field(description="Indicates if escalation is triggered.")
    priority: Literal["low", "medium", "high", "urgent"] = Field(description="Priority value.")
    reason: str = Field(description="Explanation of the escalation trigger.")
    suggested_department: Literal["billing", "operations", "management"] = Field(
        description="Target team for routing."
    )

# 8. Email Node Output
class EmailAgentOutput(BaseModel):
    subject: str = Field(description="Subject line for the automated response.")
    body: str = Field(description="Plain text or HTML body of the reply.")
    recipients: List[EmailStr] = Field(description="Destination emails.")
    requires_human_review: bool = Field(default=False, description="Flag for review queue.")
    review_reason: Optional[str] = Field(None, description="Reason human review was triggered.")
```

### 2.3 Binding Pydantic Schemas to the Agent Nodes
```python
# Conceptual node call using LangChain structure
from langchain_openai import ChatOpenAI
from app.agents.schemas import IntentAgentOutput

async def intent_node(state: State, config: RunnableConfig) -> State:
    db = config["configurable"]["db"]
    prompt_text = await get_prompt_template(db, "agent_intent")
    
    # Initialize and bind
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
    structured_llm = llm.with_structured_output(IntentAgentOutput)
    
    # Invoke
    input_message = state["messages"][-1].content
    result: IntentAgentOutput = await structured_llm.ainvoke(
        prompt_text.format(history=input_message)
    )
    
    # Mutate State
    return {
        "intent": {
            "intent": result.intent,
            "entities": result.entities,
            "confidence": result.confidence,
            "reasoning": result.reasoning
        }
    }
```

---

## 4. Unit Tests Design (`backend/app/tests/test_agents.py`)

To verify the integration and execution paths of both the independent nodes and the conditional orchestrator graph, we write mock unit tests using `pytest` and `unittest.mock`. 

```python
# backend/app/tests/test_agents.py

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from langchain_core.messages import HumanMessage
from app.agents.state import State
from app.agents.graph import app as agent_graph
from app.agents.schemas import (
    IntentAgentOutput, 
    SentimentAgentOutput, 
    QuoteAgentOutput, 
    EmailAgentOutput
)

@pytest.mark.asyncio
async def test_intent_node_isolated():
    """
    Verifies that the Intent Node correctly binds the schema, invokes the LLM, 
    and mutates the State with IntentAgentOutput details.
    """
    # 1. Setup mocks
    mock_llm = MagicMock()
    mock_structured_output = MagicMock()
    
    mock_pydantic_output = IntentAgentOutput(
        intent="ask_quote",
        entities={"size_sqft": 2000, "address": "456 Oak Ave"},
        confidence=0.98,
        reasoning="Customer requested quote for property lawn services."
    )
    mock_structured_output.ainvoke = AsyncMock(return_value=mock_pydantic_output)
    mock_llm.with_structured_output.return_value = mock_structured_output
    
    # 2. Execute test with mocked dependencies
    with patch("app.agents.nodes.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.nodes.get_prompt_template", AsyncMock(return_value="Prompt template")):
         
        from app.agents.nodes import intent_node
        
        initial_state = {
            "messages": [HumanMessage(content="I want a quote for my 2000 sqft lawn at 456 Oak Ave")]
        }
        
        config = {"configurable": {"db": AsyncMock()}}
        result_state = await intent_node(initial_state, config)
        
        # 3. Assertions
        assert result_state["intent"]["intent"] == "ask_quote"
        assert result_state["intent"]["entities"]["size_sqft"] == 2000
        assert result_state["intent"]["confidence"] == 0.98

@pytest.mark.asyncio
async def test_orchestrator_quote_path():
    """
    Verifies that an incoming email requesting a quote successfully traverses the 
    CRM -> Intent -> Sentiment -> Quote -> Email graph path.
    """
    mock_db = AsyncMock()
    
    with patch("app.agents.nodes.ChatOpenAI") as mock_chat_class, \
         patch("app.agents.nodes.get_prompt_template", AsyncMock(return_value="Template")), \
         patch("app.agents.nodes.crm_db_lookup") as mock_crm_lookup:
         
        # CRM Mock returns identified customer
        mock_crm_lookup.return_value = {
            "id": "cust-999",
            "first_name": "Alice",
            "last_name": "Smith",
            "email": "alice@example.com",
            "phone": "555-9876",
            "properties": []
        }
        
        # Setup structured outputs sequence
        mock_llm = MagicMock()
        mock_chat_class.return_value = mock_llm
        
        mock_intent = IntentAgentOutput(
            intent="ask_quote",
            entities={"address": "789 Pine Rd", "size_sqft": 3000},
            confidence=0.92,
            reasoning="Wants estimate."
        )
        mock_sentiment = SentimentAgentOutput(
            sentiment="neutral",
            score=0.1,
            urgency="medium",
            key_phrases=[]
        )
        mock_quote = QuoteAgentOutput(
            action="create_draft",
            estimated_amount=450.00,
            description="3000 sqft lawn care estimate",
            needs_clarification=False
        )
        mock_email = EmailAgentOutput(
            subject="AutoLand AI Quote - 789 Pine Rd",
            body="Hi Alice, we've drafted your quote of $450...",
            recipients=["alice@example.com"],
            requires_human_review=False
        )
        
        mock_structured = MagicMock()
        mock_structured.ainvoke = AsyncMock(side_effect=[
            mock_intent, 
            mock_sentiment, 
            mock_quote, 
            mock_email
        ])
        mock_llm.with_structured_output.return_value = mock_structured
        
        # Run graph
        initial_state = {
            "messages": [HumanMessage(content="Quote please: 789 Pine Rd, 3000 sqft")]
        }
        
        result = await agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"db": mock_db}}
        )
        
        # Assert complete lifecycle
        assert result["customer_data"]["id"] == "cust-999"
        assert result["intent"]["intent"] == "ask_quote"
        assert result["sentiment"]["sentiment"] == "neutral"
        assert result["quote_data"]["estimated_amount"] == 450.00
        assert result["email_draft"]["subject"] == "AutoLand AI Quote - 789 Pine Rd"
        assert "450" in result["email_draft"]["body"]
```
