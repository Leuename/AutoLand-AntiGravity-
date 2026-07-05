import logging
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.agents.state import AgentState
from app.agents.schemas import IntentAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def intent_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Intent Agent Node: Classifies the customer's intent.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(IntentAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_intent")
        
        # Format prompt with current message or history
        history_str = ""
        for msg in state.get("message_history", []):
            role = msg.get("role", "user") if isinstance(msg, dict) else getattr(msg, "type", "user")
            content = msg.get("content", "") if isinstance(msg, dict) else getattr(msg, "content", "")
            history_str += f"{role}: {content}\n"
            
        if not history_str:
            history_str = f"user: {state.get('current_message', '')}"
            
        result = await structured_llm.ainvoke(prompt_text.format(history=history_str))
        
        # Save parsed entities in a temporary way or log them
        logger.info(f"Intent classified: {result.intent} with entities: {result.entities}")
        
        return {
            "intent": result.intent
        }
    except Exception as e:
        logger.exception(f"Error in Intent Node: {e}")
        # Default fallback logic if LLM fails
        body_lower = state.get("current_message", "").lower()
        intent = "general_inquiry"
        if "quote" in body_lower or "price" in body_lower:
            intent = "quote_request"
        elif "schedule" in body_lower or "book" in body_lower or "appointment" in body_lower:
            intent = "scheduling_inquiry"
        elif "bill" in body_lower or "invoice" in body_lower or "pay" in body_lower:
            intent = "billing_inquiry"
        elif "cancel" in body_lower or "complaint" in body_lower or "terrible" in body_lower:
            intent = "escalation"
        return {"intent": intent}
