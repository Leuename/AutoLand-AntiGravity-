import logging
import uuid
from typing import Dict, Any
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.db.models import Invoice
from app.agents.state import AgentState
from app.agents.schemas import InvoiceAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def invoice_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Invoice Agent Node: Handles billing queries and checks invoice statuses.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(InvoiceAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_invoice")
        
        entities_str = f"current_message: {state.get('current_message', '')}"
        result = await structured_llm.ainvoke(prompt_text.format(entities=entities_str))
        
        invoice_info_data = {
            "action": result.action,
            "invoice_id": result.invoice_id,
            "amount": result.amount,
            "status": result.status,
            "response_message": result.response_message
        }
        
        if db and state.get("customer_info") and state["customer_info"].get("id"):
            cust_uuid = uuid.UUID(state["customer_info"]["id"])
            stmt = select(Invoice).filter(Invoice.customer_id == cust_uuid).order_by(Invoice.created_at.desc())
            inv_res = await db.execute(stmt)
            latest_invoice = inv_res.scalars().first()
            
            if latest_invoice:
                invoice_info_data["invoice_id"] = str(latest_invoice.id)
                invoice_info_data["amount"] = float(latest_invoice.amount)
                invoice_info_data["status"] = latest_invoice.status
                invoice_info_data["response_message"] = (
                    f"Invoice {latest_invoice.id} for amount ${latest_invoice.amount} is currently {latest_invoice.status}."
                )
            else:
                invoice_info_data["response_message"] = "No invoice was found in our system for your account."
                
        return {"invoice_info": invoice_info_data}
        
    except Exception as e:
        logger.exception(f"Error in Invoice Node: {e}")
        return {
            "invoice_info": {
                "action": "none",
                "invoice_id": None,
                "amount": None,
                "status": None,
                "response_message": "An error occurred while retrieving invoice information."
            }
        }
