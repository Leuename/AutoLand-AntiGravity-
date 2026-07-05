import logging
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.agents.state import AgentState
from app.agents.schemas import EmailAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def email_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Email Agent Node: Drafts a response to the customer.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(EmailAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_email")
        
        # Invoke rag_query as a subgraph
        from app.agents.rag_query import rag_query
        
        # Prepare state for RAG
        rag_initial_state = {
            "query": state.get("email_body", "General Inquiry"),
        }
        rag_config = {"configurable": {"db": db}}
        
        try:
            rag_result_state = await rag_query.ainvoke(rag_initial_state, config=rag_config)
            rag_answer = rag_result_state.get("answer", "")
            rag_confidence = rag_result_state.get("confidence", 1.0)
            
            if rag_confidence < 0.5:
                state["requires_human_review"] = True
                
        except Exception as e:
            logger.error(f"Error invoking rag_query subgraph: {e}")
            rag_answer = "Could not retrieve specific knowledge base information."
            rag_confidence = 0.0

        # Build context string based on domain-specific states
        context_parts = []
        if rag_answer:
            context_parts.append(f"Knowledge Base Info: {rag_answer}")
        if state.get("quote_draft"):
            context_parts.append(f"Quote Draft: {state['quote_draft']}")
        if state.get("scheduling_proposal"):
            context_parts.append(f"Scheduling Proposal: {state['scheduling_proposal']}")
        if state.get("invoice_info"):
            context_parts.append(f"Invoice Info: {state['invoice_info']}")
        if state.get("escalation_notes"):
            context_parts.append(f"Escalation Notes: {state['escalation_notes']}")
            
        context_str = "; ".join(context_parts) if context_parts else "No specific action data, provide a general response."
        
        formatted_prompt = prompt_text.format(
            intent=state.get("intent", "general_inquiry"),
            customer_data=str(state.get("customer_info", {})),
            context=context_str
        )
        
        result = await structured_llm.ainvoke(formatted_prompt)
        logger.info(f"Email reply drafted: {result.subject}")
        
        return {
            "reply_draft": result.body,
            "requires_human_review": state.get("requires_human_review", False)
        }
    except Exception as e:
        logger.exception(f"Error in Email Node: {e}")
        return {
            "reply_draft": "Thank you for contacting AutoLand. We have received your inquiry and our team is reviewing it."
        }
