import logging
from langgraph.graph import StateGraph, END
from app.agents.state import AgentState
from app.agents.nodes import (
    crm_node,
    intent_node,
    sentiment_node,
    quote_node,
    scheduling_node,
    invoice_node,
    escalation_node,
    email_node
)

logger = logging.getLogger(__name__)

def router_decision(state: AgentState) -> str:
    """
    Evaluates state intent and routes to the appropriate agent.
    """
    intent = state.get("intent")
    logger.info(f"Router decision evaluating intent: '{intent}'")
    
    if intent == "quote_request":
        return "quote_agent"
    elif intent == "scheduling_inquiry":
        return "scheduling_agent"
    elif intent == "billing_inquiry":
        return "invoice_agent"
    elif intent == "escalation":
        return "escalation_agent"
    else:
        return "email_agent"

# Initialize State Graph
workflow = StateGraph(AgentState)

# Add Nodes
workflow.add_node("crm", crm_node)
workflow.add_node("intent_agent", intent_node)
workflow.add_node("sentiment_agent", sentiment_node)
workflow.add_node("quote_agent", quote_node)
workflow.add_node("scheduling_agent", scheduling_node)
workflow.add_node("invoice_agent", invoice_node)
workflow.add_node("escalation_agent", escalation_node)
workflow.add_node("email_agent", email_node)

# Flow Connections
workflow.set_entry_point("crm")
workflow.add_edge("crm", "intent_agent")
workflow.add_edge("intent_agent", "sentiment_agent")

# Conditional Router mapping from sentiment_agent
workflow.add_conditional_edges(
    "sentiment_agent",
    router_decision,
    {
        "quote_agent": "quote_agent",
        "scheduling_agent": "scheduling_agent",
        "invoice_agent": "invoice_agent",
        "escalation_agent": "escalation_agent",
        "email_agent": "email_agent"
    }
)

# Connect Domain Nodes to Responder Node
workflow.add_edge("quote_agent", "email_agent")
workflow.add_edge("scheduling_agent", "email_agent")
workflow.add_edge("invoice_agent", "email_agent")
workflow.add_edge("escalation_agent", "email_agent")

# Finish flow
workflow.add_edge("email_agent", END)

# Compile Graph
agent_graph = workflow.compile()
