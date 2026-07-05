import logging
import uuid
from typing import Dict, Any
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.db.models import Escalation
from app.agents.state import AgentState
from app.agents.schemas import EscalationAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def escalation_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Escalation Agent Node: Formulates escalation reasons and updates DB if necessary.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(EscalationAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_escalation")
        
        reason_str = state.get("current_message", "")
        result = await structured_llm.ainvoke(prompt_text.format(reason=reason_str))
        
        # Real state modification: write to db if customer is resolved
        if db and result.escalated and state.get("customer_info") and state["customer_info"].get("id"):
            cust_uuid = uuid.UUID(state["customer_info"]["id"])
            # Let's check if a pending escalation already exists for this customer
            existing_stmt = select(Escalation).filter(
                Escalation.customer_id == cust_uuid,
                Escalation.status == "pending"
            )
            existing_res = await db.execute(existing_stmt)
            existing_esc = existing_res.scalars().first()
            
            if not existing_esc:
                new_esc = Escalation(
                    customer_id=cust_uuid,
                    status="pending",
                    priority=result.priority,
                    reason=result.reason
                )
                db.add(new_esc)
                await db.flush()
                logger.info(f"Created escalation in DB: {new_esc.id}")
                
        return {"escalation_notes": result.reason}
        
    except Exception as e:
        logger.exception(f"Error in Escalation Node: {e}")
        return {"escalation_notes": "Customer requested escalation or expressed severe dissatisfaction."}
