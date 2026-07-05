import pytest
import pytest_asyncio
import uuid
from typing import AsyncGenerator
from datetime import datetime, timedelta
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession
from unittest.mock import MagicMock, AsyncMock, patch

from app.db.session import SessionLocal
from app.db.models import AIPrompt, Customer, Property, Quote, Invoice, Escalation, User
from app.agents.prompts import get_prompt_template, clear_prompt_cache
from app.agents.graph import agent_graph
from app.agents.schemas import (
    IntentAgentOutput,
    SentimentAgentOutput,
    QuoteAgentOutput,
    SchedulingAgentOutput,
    InvoiceAgentOutput,
    EscalationAgentOutput,
    EmailAgentOutput
)

@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        # Pre-test cleanup
        await session.execute(delete(AIPrompt))
        await session.execute(delete(Escalation))
        await session.execute(delete(Invoice))
        await session.execute(delete(Quote))
        await session.execute(delete(Property))
        await session.execute(delete(Customer))
        await session.execute(delete(User))
        await session.commit()
        
        yield session
        
        # Post-test cleanup
        await session.execute(delete(AIPrompt))
        await session.execute(delete(Escalation))
        await session.execute(delete(Invoice))
        await session.execute(delete(Quote))
        await session.execute(delete(Property))
        await session.execute(delete(Customer))
        await session.execute(delete(User))
        await session.commit()


@pytest.mark.asyncio
async def test_dynamic_prompt_loading(db_session: AsyncSession):
    # Clear cache first
    clear_prompt_cache()
    
    # 1. Fallback check
    prompt = await get_prompt_template(db_session, "agent_intent", use_cache=False)
    assert "Intent Agent" in prompt

    # 2. Database seed & retrieval check
    db_prompt = AIPrompt(
        name="agent_intent",
        version="1.0.0",
        prompt_text="Custom prompt for intent: {history}"
    )
    db_session.add(db_prompt)
    await db_session.commit()
    
    retrieved = await get_prompt_template(db_session, "agent_intent", version="1.0.0", use_cache=False)
    assert retrieved == "Custom prompt for intent: {history}"
    
    # 3. Caching test
    retrieved_latest = await get_prompt_template(db_session, "agent_intent", version="latest", use_cache=True)
    assert retrieved_latest == "Custom prompt for intent: {history}"
    
    # Modify prompt text directly in DB
    db_prompt.prompt_text = "New value not in cache"
    db_session.add(db_prompt)
    await db_session.commit()
    
    # Retrieve cached latest, should still be the old cached value
    retrieved_cached = await get_prompt_template(db_session, "agent_intent", version="latest", use_cache=True)
    assert retrieved_cached == "Custom prompt for intent: {history}"
    
    # Clear cache and retrieve again, should get updated text
    clear_prompt_cache()
    retrieved_new = await get_prompt_template(db_session, "agent_intent", version="latest", use_cache=True)
    assert retrieved_new == "New value not in cache"


@pytest.mark.asyncio
async def test_quote_request_path(db_session: AsyncSession):
    # Seed Customer
    cust = Customer(
        first_name="Alice",
        last_name="Tester",
        phone="555-1234",
        email="alice@example.com"
    )
    db_session.add(cust)
    await db_session.commit()
    
    # Mock LLM outputs
    mock_intent = IntentAgentOutput(
        intent="quote_request",
        entities={"address": "123 Main St", "size_sqft": 1500},
        confidence=0.95,
        reasoning="Requested a quote."
    )
    mock_sentiment = SentimentAgentOutput(
        sentiment="neutral",
        score=0.0,
        urgency="medium",
        key_phrases=["quote"]
    )
    mock_quote = QuoteAgentOutput(
        action="create_draft",
        estimated_amount=120.0,
        description="1500 sqft lawn care draft quote",
        needs_clarification=False
    )
    mock_email = EmailAgentOutput(
        subject="Your Lawn Care Quote Request",
        body="Here is your lawn care draft quote of $120.00",
        recipients=["alice@example.com"]
    )
    
    mock_llm = MagicMock()
    mock_structured = MagicMock()
    mock_structured.ainvoke = AsyncMock(side_effect=[
        mock_intent,
        mock_sentiment,
        mock_quote,
        mock_email
    ])
    mock_llm.with_structured_output.return_value = mock_structured
    
    with patch("app.agents.intent.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.sentiment.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.quote.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.email.ChatOpenAI", return_value=mock_llm):
         
        initial_state = {
            "message_history": [],
            "current_message": "Can I get a quote for a 1500 sqft lawn?",
            "intent": None,
            "sentiment": None,
            "customer_info": {"email": "alice@example.com"},
            "quote_draft": None,
            "scheduling_proposal": None,
            "invoice_info": None,
            "escalation_notes": None,
            "reply_draft": None,
        }
        
        final_state = await agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"db": db_session}}
        )
        
        assert final_state["intent"] == "quote_request"
        assert final_state["sentiment"] == "neutral"
        assert final_state["customer_info"]["id"] == str(cust.id)
        assert final_state["quote_draft"]["action"] == "create_draft"
        assert final_state["quote_draft"]["estimated_amount"] == 120.0
        assert "120.00" in final_state["reply_draft"]
        
        # Verify Quote was drafted in database
        from sqlalchemy.future import select
        quote_res = await db_session.execute(
            select(Quote).filter(Quote.customer_id == cust.id)
        )
        quote = quote_res.scalars().first()
        assert quote is not None
        assert quote.amount == 120.0
        assert quote.status == "draft"


@pytest.mark.asyncio
async def test_scheduling_inquiry_path(db_session: AsyncSession):
    # Seed Customer
    cust = Customer(
        first_name="Bob",
        last_name="Tester",
        phone="555-5678",
        email="bob@example.com"
    )
    db_session.add(cust)
    await db_session.commit()
    
    mock_intent = IntentAgentOutput(
        intent="scheduling_inquiry",
        entities={"preferred_date": "tomorrow"},
        confidence=0.9,
        reasoning="Requested scheduling slots."
    )
    mock_sentiment = SentimentAgentOutput(
        sentiment="neutral",
        score=0.1,
        urgency="medium",
        key_phrases=["book"]
    )
    mock_scheduling = SchedulingAgentOutput(
        action="propose_slots",
        preferred_date="tomorrow",
        preferred_time_range="morning",
        proposed_slots=[]
    )
    mock_email = EmailAgentOutput(
        subject="Lawn Care Scheduling Slots",
        body="Here are the available slots for tomorrow morning...",
        recipients=["bob@example.com"]
    )
    
    mock_llm = MagicMock()
    mock_structured = MagicMock()
    mock_structured.ainvoke = AsyncMock(side_effect=[
        mock_intent,
        mock_sentiment,
        mock_scheduling,
        mock_email
    ])
    mock_llm.with_structured_output.return_value = mock_structured
    
    with patch("app.agents.intent.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.sentiment.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.scheduling.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.email.ChatOpenAI", return_value=mock_llm):
         
        initial_state = {
            "message_history": [],
            "current_message": "I want to book an appointment for tomorrow.",
            "intent": None,
            "sentiment": None,
            "customer_info": {"email": "bob@example.com"},
            "quote_draft": None,
            "scheduling_proposal": None,
            "invoice_info": None,
            "escalation_notes": None,
            "reply_draft": None,
        }
        
        final_state = await agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"db": db_session}}
        )
        
        assert final_state["intent"] == "scheduling_inquiry"
        assert final_state["sentiment"] == "neutral"
        assert len(final_state["scheduling_proposal"]["proposed_slots"]) > 0
        assert "available slots" in final_state["reply_draft"]


@pytest.mark.asyncio
async def test_billing_inquiry_path(db_session: AsyncSession):
    # Seed Customer & Invoice
    cust = Customer(
        first_name="Charlie",
        last_name="Tester",
        phone="555-4321",
        email="charlie@example.com"
    )
    db_session.add(cust)
    await db_session.commit()
    
    invoice = Invoice(
        customer_id=cust.id,
        status="unpaid",
        amount=150.00,
        due_date=datetime.utcnow() + timedelta(days=5)
    )
    db_session.add(invoice)
    await db_session.commit()
    
    mock_intent = IntentAgentOutput(
        intent="billing_inquiry",
        entities={"invoice_id": str(invoice.id)},
        confidence=0.92,
        reasoning="Requested invoice status."
    )
    mock_sentiment = SentimentAgentOutput(
        sentiment="neutral",
        score=-0.1,
        urgency="medium",
        key_phrases=["invoice", "pay"]
    )
    mock_invoice = InvoiceAgentOutput(
        action="query_status",
        invoice_id=str(invoice.id),
        amount=150.0,
        status="unpaid",
        response_message="Invoice is unpaid"
    )
    mock_email = EmailAgentOutput(
        subject="Invoice Status Check",
        body=f"Your invoice {invoice.id} for $150.00 is unpaid.",
        recipients=["charlie@example.com"]
    )
    
    mock_llm = MagicMock()
    mock_structured = MagicMock()
    mock_structured.ainvoke = AsyncMock(side_effect=[
        mock_intent,
        mock_sentiment,
        mock_invoice,
        mock_email
    ])
    mock_llm.with_structured_output.return_value = mock_structured
    
    with patch("app.agents.intent.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.sentiment.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.invoice.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.email.ChatOpenAI", return_value=mock_llm):
         
        initial_state = {
            "message_history": [],
            "current_message": "What is the status of my invoice?",
            "intent": None,
            "sentiment": None,
            "customer_info": {"email": "charlie@example.com"},
            "quote_draft": None,
            "scheduling_proposal": None,
            "invoice_info": None,
            "escalation_notes": None,
            "reply_draft": None,
        }
        
        final_state = await agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"db": db_session}}
        )
        
        assert final_state["intent"] == "billing_inquiry"
        assert final_state["sentiment"] == "neutral"
        assert final_state["invoice_info"]["invoice_id"] == str(invoice.id)
        assert final_state["invoice_info"]["status"] == "unpaid"
        assert "unpaid" in final_state["reply_draft"]


@pytest.mark.asyncio
async def test_escalation_path(db_session: AsyncSession):
    # Seed Customer
    cust = Customer(
        first_name="Dave",
        last_name="Tester",
        phone="555-0000",
        email="dave@example.com"
    )
    db_session.add(cust)
    await db_session.commit()
    
    mock_intent = IntentAgentOutput(
        intent="escalation",
        entities={},
        confidence=0.98,
        reasoning="Customer is angry and wants to speak to a manager."
    )
    mock_sentiment = SentimentAgentOutput(
        sentiment="angry",
        score=-0.8,
        urgency="urgent",
        key_phrases=["terrible", "cancel"]
    )
    mock_escalation = EscalationAgentOutput(
        escalated=True,
        priority="urgent",
        reason="Lawn service was terrible and want refund."
    )
    mock_email = EmailAgentOutput(
        subject="Escalated Request Received",
        body="I have escalated your complaint to our management team.",
        recipients=["dave@example.com"]
    )
    
    mock_llm = MagicMock()
    mock_structured = MagicMock()
    mock_structured.ainvoke = AsyncMock(side_effect=[
        mock_intent,
        mock_sentiment,
        mock_escalation,
        mock_email
    ])
    mock_llm.with_structured_output.return_value = mock_structured
    
    with patch("app.agents.intent.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.sentiment.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.escalation.ChatOpenAI", return_value=mock_llm), \
         patch("app.agents.email.ChatOpenAI", return_value=mock_llm):
         
        initial_state = {
            "message_history": [],
            "current_message": "Your service is terrible! Cancel and refund me!",
            "intent": None,
            "sentiment": None,
            "customer_info": {"email": "dave@example.com"},
            "quote_draft": None,
            "scheduling_proposal": None,
            "invoice_info": None,
            "escalation_notes": None,
            "reply_draft": None,
        }
        
        final_state = await agent_graph.ainvoke(
            initial_state,
            config={"configurable": {"db": db_session}}
        )
        
        assert final_state["intent"] == "escalation"
        assert final_state["sentiment"] == "angry"
        assert final_state["escalation_notes"] == "Lawn service was terrible and want refund."
        assert "escalated" in final_state["reply_draft"]
        
        # Verify Escalation was created in DB
        from sqlalchemy.future import select
        esc_res = await db_session.execute(
            select(Escalation).filter(Escalation.customer_id == cust.id)
        )
        escalation = esc_res.scalars().first()
        assert escalation is not None
        assert escalation.status == "pending"
        assert escalation.priority == "urgent"
        assert "terrible" in escalation.reason
