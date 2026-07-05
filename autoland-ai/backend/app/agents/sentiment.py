import logging
from typing import Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.agents.state import AgentState
from app.agents.schemas import SentimentAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def sentiment_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Sentiment Agent Node: Analyzes the sentiment of the customer's message.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(SentimentAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_sentiment")
        
        result = await structured_llm.ainvoke(prompt_text.format(message=state.get("current_message", "")))
        
        logger.info(f"Sentiment analyzed: {result.sentiment} with score: {result.score}")
        
        return {
            "sentiment": result.sentiment
        }
    except Exception as e:
        logger.exception(f"Error in Sentiment Node: {e}")
        # Default fallback
        body_lower = state.get("current_message", "").lower()
        sentiment = "neutral"
        if "cancel" in body_lower or "complaint" in body_lower or "terrible" in body_lower:
            sentiment = "negative"
        return {"sentiment": sentiment}
