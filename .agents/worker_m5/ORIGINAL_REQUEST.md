## 2026-07-04T01:38:41Z
You are the Worker for Milestone 5: LangGraph AI Agents.
Your working directory is c:\Mine\code\Interview\AutoLand\.agents\worker_m5.
Your task is to implement the LangGraph multi-agent system and prompt versioning in AutoLand AI's backend based on the analysis blueprint in c:\Mine\code\Interview\AutoLand\.agents\explorer_m5\analysis.md.

Specifically:
1. Update `backend/app/agents/state.py` to define the shared `AgentState` schema. It must include fields for:
   - `message_history` (list of messages)
   - `current_message` (the latest input string)
   - `intent` (parsed intent: quote_request, scheduling_inquiry, billing_inquiry, escalation, general_inquiry)
   - `sentiment` (parsed sentiment: positive, neutral, negative, angry)
   - `customer_info` (dict containing resolved customer metadata)
   - `quote_draft` (dict for quote details)
   - `scheduling_proposal` (dict for proposed slots)
   - `invoice_info` (dict for invoice details)
   - `escalation_notes` (string reason for escalation)
   - `reply_draft` (string final drafted response)
2. Create `backend/app/agents/prompts.py` to implement the dynamic prompt loading and caching:
   - `async def get_prompt_template(db: AsyncSession, name: str, version: str) -> str`: queries the `AIPrompt` model by name and version. Implements an in-memory cache to prevent redundant queries, and defines standard hardcoded `DEFAULT_PROMPTS` as a fallback.
3. Create individual agent node implementations in `backend/app/agents/`:
   - `intent.py`, `sentiment.py`, `crm.py` (resolves customer by email), `quote.py`, `scheduling.py`, `escalation.py`, `invoice.py`, `email.py` (drafts reply).
   - Use Pydantic v2 schemas for each agent's structured output. Bind them to the ChatOpenAI model using `llm.with_structured_output(...)` (or a mock parser if mock testing).
4. Create the main graph orchestrator in `backend/app/agents/graph.py`:
   - Construct the graph using `StateGraph(AgentState)`.
   - Node routing: `crm` -> `intent` -> `sentiment` -> conditional router.
   - Conditional router:
     * If intent is `quote_request` -> `quote_agent` -> `email_agent`.
     * If intent is `scheduling_inquiry` -> `scheduling_agent` -> `email_agent`.
     * If intent is `billing_inquiry` -> `invoice_agent` -> `email_agent`.
     * If intent is `escalation` -> `escalation_agent` -> `email_agent`.
     * If intent is `general_inquiry` -> `email_agent`.
   - Compile the graph and export it as `agent_graph`.
5. Integrate the agent graph into the async Celery task `process_incoming_email` in `backend/app/tasks/async_tasks.py`. The Celery task should invoke `agent_graph.ainvoke(...)` (run via the async database session context), run the classification and routing, and store the output (intent, sentiment, drafted reply) back in the `EmailMessage` model and log details to `AgentLog`.
6. Write unit tests in `backend/app/tests/test_agents.py` testing:
   - Dynamic prompt retrieval from database, caching, and default fallback.
   - Nodes and graph execution: use unit test mocking to mock the `ChatOpenAI` LLM calls (mock structured outputs and responses) to verify correct node execution and routing behavior under various scenarios (quote request, scheduling inquiry, escalation, billing).
7. Run the tests: `docker compose exec backend pytest` and ensure all tests pass cleanly (tests in test_agents.py, test_api.py, test_auth.py, test_tasks.py).
8. Write a handoff report at `c:\Mine\code\Interview\AutoLand\.agents\worker_m5\handoff.md` detailing the graph structure, schemas, caching mechanism, and test verification.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
