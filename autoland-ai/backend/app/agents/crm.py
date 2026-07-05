import logging
from typing import Dict, Any
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.db.models import Customer
from app.agents.state import AgentState
from app.agents.schemas import CRMAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def crm_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    CRM Agent Node: Resolves the customer in the database by email.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    if not db:
        logger.error("Database session not found in config.")
        return {}

    email = None
    if state.get("customer_info") and state["customer_info"].get("email"):
        email = state["customer_info"]["email"]

    if not email:
        try:
            llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
            structured_llm = llm.with_structured_output(CRMAgentOutput)
            prompt_text = await get_prompt_template(db, "agent_crm")
            result = await structured_llm.ainvoke(prompt_text.format(message=state.get("current_message", "")))
            email = result.email
        except Exception as e:
            logger.exception(f"Error in CRM LLM lookup: {e}")

    if email:
        try:
            result_db = await db.execute(
                select(Customer).filter(Customer.email == email)
            )
            customer = result_db.scalars().first()
            if customer:
                return {
                    "customer_info": {
                        "id": str(customer.id),
                        "first_name": customer.first_name,
                        "last_name": customer.last_name,
                        "email": customer.email,
                        "phone": customer.phone,
                    }
                }
        except Exception as e:
            logger.exception(f"Error querying customer from DB: {e}")

    return {"customer_info": {"email": email} if email else {}}
