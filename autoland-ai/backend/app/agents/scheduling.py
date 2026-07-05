import logging
import uuid
from datetime import datetime, timedelta
from typing import Dict, Any
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_core.runnables import RunnableConfig
from app.db.models import SchedulingSlot
from app.agents.state import AgentState
from app.agents.schemas import SchedulingAgentOutput
from langchain_openai import ChatOpenAI
from app.agents.prompts import get_prompt_template

logger = logging.getLogger(__name__)

async def scheduling_node(state: AgentState, config: RunnableConfig) -> Dict[str, Any]:
    """
    Scheduling Agent Node: Handles checking slot availability and proposals.
    """
    db: AsyncSession = config.get("configurable", {}).get("db")
    
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        structured_llm = llm.with_structured_output(SchedulingAgentOutput)
        prompt_text = await get_prompt_template(db, "agent_scheduling")
        
        entities_str = f"current_message: {state.get('current_message', '')}"
        result = await structured_llm.ainvoke(prompt_text.format(entities=entities_str))
        
        proposed_slots_list = []
        
        if db:
            # Query existing open slots
            stmt = select(SchedulingSlot).filter(SchedulingSlot.is_booked == False).limit(5)
            slots_res = await db.execute(stmt)
            slots = slots_res.scalars().all()
            
            # If no open slots exist, let's seed a few for realism
            if not slots:
                now = datetime.utcnow()
                for i in range(1, 4):
                    start = now + timedelta(days=i, hours=9) # 9 AM
                    end = start + timedelta(hours=2) # 11 AM
                    slot = SchedulingSlot(
                        start_time=start,
                        end_time=end,
                        is_booked=False
                    )
                    db.add(slot)
                await db.flush()
                # Re-query
                slots_res = await db.execute(stmt)
                slots = slots_res.scalars().all()
                
            for slot in slots:
                proposed_slots_list.append({
                    "id": str(slot.id),
                    "start_time": slot.start_time.isoformat(),
                    "end_time": slot.end_time.isoformat()
                })
                
        scheduling_proposal_data = {
            "action": result.action,
            "preferred_date": result.preferred_date,
            "preferred_time_range": result.preferred_time_range,
            "proposed_slots": proposed_slots_list
        }
        
        return {"scheduling_proposal": scheduling_proposal_data}
        
    except Exception as e:
        logger.exception(f"Error in Scheduling Node: {e}")
        return {
            "scheduling_proposal": {
                "action": "none",
                "preferred_date": None,
                "preferred_time_range": None,
                "proposed_slots": []
            }
        }
