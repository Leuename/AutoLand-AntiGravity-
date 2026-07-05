import logging
import uuid
from typing import Dict, Any
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.db.models import Property, Quote
from app.agents.state import AgentState
from app.agents.schemas import QuoteAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def quote_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Quote Agent Node: Drafts or updates lawn care quotes.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(QuoteAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_quote")
        
        # Format the prompt using the entities if available (from intent parsing or just current message)
        entities_str = f"current_message: {state.get('current_message', '')}"
        result = await structured_llm.ainvoke(prompt_text.format(entities=entities_str))
        
        quote_draft_data = {
            "action": result.action,
            "estimated_amount": result.estimated_amount,
            "description": result.description,
            "needs_clarification": result.needs_clarification,
            "clarification_question": result.clarification_question,
            "quote_id": None
        }
        
        # Real state modification: create database records if applicable
        if db and state.get("customer_info") and state["customer_info"].get("id"):
            cust_uuid = uuid.UUID(state["customer_info"]["id"])
            
            # Check if there is an existing property for this customer
            prop_stmt = select(Property).filter(Property.customer_id == cust_uuid)
            prop_res = await db.execute(prop_stmt)
            prop = prop_res.scalars().first()
            
            if not prop:
                # Create a placeholder property if none exists
                prop = Property(
                    customer_id=cust_uuid,
                    address="Placeholder Address (M5)",
                    size_sqft=2000.0,
                    property_type="residential"
                )
                db.add(prop)
                await db.flush() # get ID
                
            if result.action == "create_draft" and not result.needs_clarification:
                amount = result.estimated_amount or 150.00
                desc = result.description or "Standard lawn care services"
                
                quote = Quote(
                    customer_id=cust_uuid,
                    property_id=prop.id,
                    status="draft",
                    amount=amount,
                    description=desc
                )
                db.add(quote)
                await db.flush()
                quote_draft_data["quote_id"] = str(quote.id)
                logger.info(f"Created Quote draft in database: {quote.id}")
                
        return {"quote_draft": quote_draft_data}
        
    except Exception as e:
        logger.exception(f"Error in Quote Node: {e}")
        return {
            "quote_draft": {
                "action": "none",
                "estimated_amount": None,
                "description": None,
                "needs_clarification": True,
                "clarification_question": "Could you provide more details about your lawn size and address?"
            }
        }
