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
    "agent_crm": (
        "Resolve the customer profile based on email and incoming message details:\n{message}"
    ),
    "agent_quote": (
        "Draft or update a quote based on: {entities}"
    ),
    "agent_scheduling": (
        "Propose or book scheduling slots: {entities}"
    ),
    "agent_invoice": (
        "Analyze invoice/payment query: {entities}"
    ),
    "agent_escalation": (
        "Formulate escalation details: {reason}"
    ),
    "agent_email": (
        "You are the AutoLand customer support agent. Draft a polite reply based "
        "on the intent: {intent}, customer profile: {customer_data}, and actions taken: {context}."
    ),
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
        if version == "latest" or not version:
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
