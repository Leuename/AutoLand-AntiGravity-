# Handoff Report - Milestone 5: LangGraph AI Agents

## 1. Observation
We observed the following exact patterns and configurations in the codebase:
- **Database Model**: In `backend/app/db/models.py` (lines 202-214), the `AIPrompt` table is defined as:
  ```python
  class AIPrompt(Base):
      __tablename__ = "ai_prompts"
      __table_args__ = (
          UniqueConstraint("name", "version", name="uq_ai_prompt_name_version"),
      )
      id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
      name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
      version: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
      prompt_text: Mapped[str] = mapped_column(Text, nullable=False)
  ```
- **Dependencies**: In `backend/requirements.txt` (lines 23-27), the required packages are defined:
  ```text
  # LangGraph AI Agents
  langgraph==0.1.4
  langchain==0.2.5
  langchain-core==0.2.9
  langchain-openai==0.1.8
  ```
- **Agent State**: In `backend/app/agents/state.py` (lines 4-22), a basic `AgentState(TypedDict)` is defined but lacks explicit fields for intent, sentiment, customer details, or routing flags.
- **Rules Processing**: In `backend/app/tasks/async_tasks.py` (lines 70-82), the existing Celery worker applies simple rules-based classification for inbound emails:
  ```python
  if "quote" in body_lower or "price" in body_lower:
      intent = "quote_request"
  elif "cancel" in body_lower or "complaint" in body_lower or "terrible" in body_lower:
      intent = "escalate"
      sentiment = "negative"
  ```

## 2. Logic Chain
- **Orchestration**: The presence of `langgraph==0.1.4` and `langchain==0.2.5` confirms that we can construct a stateful graph using the `StateGraph` API. The requirements call for 8 independent agents. Designing a sequential entry path (`CRM` lookup, followed by `Intent` and `Sentiment` nodes) ensures that before routing occurs, the customer identity and intent/sentiment are fully resolved.
- **Routing**: Evaluating state metadata via a conditional router allows the orchestrator to route traffic deterministically to `Quote`, `Scheduling`, `Invoice`, or `Escalation` nodes, and subsequently converge on the `Email` node to construct the final draft response.
- **Dynamic Prompts**: By targeting the unique constraint of `(name, version)` on the `AIPrompt` database table, agents can load templates at runtime instead of relying on hardcoded strings. Introducing an in-memory cache (`_PROMPT_CACHE`) minimizes query latency, and hardcoded `DEFAULT_PROMPTS` serve as a fallback to ensure system resilience during DB timeouts or initial deployments.
- **Structured Outputs**: Using Pydantic v2 schemas bound to the ChatOpenAI model using `.with_structured_output(...)` enforces type validation on LLM responses before updating the graph state.
- **Testing**: Using `unittest.mock` inside `backend/app/tests/test_agents.py` to patch `ChatOpenAI.with_structured_output` and `get_prompt_template` allows full testing of the graph's routing logic and state transitions without executing real network calls.

## 3. Caveats
- **Live LLM Dependencies**: The design assumes that the underlying ChatOpenAI model supports OpenAI tool-calling interfaces (which `gpt-4o-mini` does).
- **Cache Invalidation**: The prompt cache is in-memory and static. If a prompt version is updated in the DB with the same version name, it won't be picked up until the container restarts or the cache is cleared. A TTL cache or explicit cache-clearing endpoint would resolve this.

## 4. Conclusion
We have completed the architectural analysis and design blueprints for Milestone 5: LangGraph AI Agents. The blueprints in `analysis.md` cover the full State schema, the Orchestration Graph, the prompt versioning service, structured output schemas, and unit test mocks. The project is ready for implementation by the Implementer agent.

## 5. Verification Method
- **Blueprints**: Inspect the analysis file `c:\Mine\code\Interview\AutoLand\.agents\explorer_m5\analysis.md` to verify layout and compliance with constraints.
- **Test execution**: Once the Implementer creates the files, the implementation can be validated by running:
  ```bash
  pytest backend/app/tests/test_agents.py
  ```
