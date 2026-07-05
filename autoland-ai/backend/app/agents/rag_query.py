import logging
from typing import List, Optional, Literal, TypedDict
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from langgraph.graph import StateGraph, END
from langchain_core.runnables import RunnableConfig

from openai import AsyncOpenAI
import instructor

from app.db.models import Document
from app.agents.rag import get_embedding, retrieve_documents

logger = logging.getLogger(__name__)

import os
# Use a fallback key so the application doesn't crash on startup during local demo
api_key = os.environ.get("OPENAI_API_KEY", "dummy_key")
base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openmodel.app/v1")

# Use instructor.from_openai instead of the deprecated apatch for modern instructor versions
client = instructor.from_openai(AsyncOpenAI(api_key=api_key, base_url=base_url))

# --- Pydantic Models for Instructor ---

class RetrievalClassification(BaseModel):
    route: Literal["no_retrieval", "single_step", "multi_step"] = Field(
        ..., description="Classification of the query routing."
    )
    rewritten_query: str = Field(
        ..., description="The query rewritten or expanded to optimize vector retrieval."
    )
    rationale: str = Field(
        ..., description="Reasoning for the classification and rewriting."
    )

class RAGJudgeResult(BaseModel):
    sufficient: bool = Field(
        ..., description="Whether the retrieved context is sufficient to answer the query fully."
    )
    rewritten_query: Optional[str] = Field(
        None, description="If not sufficient, provide a new rewritten query to retrieve missing information."
    )
    rationale: str = Field(
        ..., description="Explanation of why the context is sufficient or what is missing."
    )

class RAGResult(BaseModel):
    answer: str = Field(
        ..., description="The final comprehensive answer to the user's query."
    )
    confidence: float = Field(
        ..., description="Confidence score from 0.0 to 1.0 that the answer is accurate and fully addresses the query."
    )

# --- Graph State ---

class RAGState(TypedDict, total=False):
    query: str
    rewritten_query: str
    classification: str
    retrieved_chunks: List[Document]
    iterations: int
    sufficient: bool
    answer: str
    confidence: float
    sources: List[str]

# --- Nodes ---

async def classify_and_rewrite(state: RAGState, config: RunnableConfig) -> dict:
    """Classifies the intent and rewrites the query for retrieval."""
    query = state["query"]
    
    prompt = f"""
    You are an AI assistant that determines if a query requires database retrieval to answer.
    
    Query: {query}
    
    Classify the query into one of three routes:
    - no_retrieval: small talk, greetings, general knowledge that doesn't need domain specifics.
    - single_step: standard questions about pricing, services, or policies.
    - multi_step: complex questions requiring multiple aspects of information.
    
    Also, rewrite the query to be highly optimal for semantic cosine vector search.
    """
    
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        response_model=RetrievalClassification,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    
    logger.info(f"Classified '{query}' as {resp.route}. Rewritten: '{resp.rewritten_query}'")
    return {
        "classification": resp.route,
        "rewritten_query": resp.rewritten_query if resp.route != "no_retrieval" else query,
        "iterations": 0,
        "retrieved_chunks": []
    }

async def generate_direct(state: RAGState, config: RunnableConfig) -> dict:
    """Generates a direct answer without retrieval context."""
    query = state["query"]
    
    prompt = f"Answer the user's query directly and politely. Query: {query}"
    
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        response_model=RAGResult,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    
    return {
        "answer": resp.answer,
        "confidence": 1.0,
        "sufficient": True,
        "sources": []
    }

async def retrieve(state: RAGState, config: RunnableConfig) -> dict:
    """Retrieves documents from pgvector."""
    db: AsyncSession = config.get("configurable", {}).get("db")
    if not db:
        raise ValueError("Database session (db) not provided in config.")
        
    rewritten_query = state.get("rewritten_query", state["query"])
    query_embedding = await get_embedding(rewritten_query)
    
    # Retrieve top 8 per spec
    new_docs = await retrieve_documents(db, query_embedding, limit=8)
    
    # Append to existing chunks, ensuring no duplicates by ID
    existing_chunks = state.get("retrieved_chunks", [])
    existing_ids = {doc.id for doc in existing_chunks}
    
    combined_docs = list(existing_chunks)
    for doc in new_docs:
        if doc.id not in existing_ids:
            combined_docs.append(doc)
            existing_ids.add(doc.id)
            
    iterations = state.get("iterations", 0) + 1
    
    return {
        "retrieved_chunks": combined_docs,
        "iterations": iterations
    }

async def judge(state: RAGState, config: RunnableConfig) -> dict:
    """Judges if the retrieved context is sufficient."""
    query = state["query"]
    chunks = state.get("retrieved_chunks", [])
    
    context_str = "\n\n".join([f"Document {doc.title}:\n{doc.content}" for doc in chunks])
    
    prompt = f"""
    Evaluate if the following context is sufficient to fully answer the user's query.
    
    User Query: {query}
    
    Context:
    {context_str}
    
    If it is not sufficient, provide a new search query (rewritten_query) to find the missing information.
    """
    
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        response_model=RAGJudgeResult,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    
    logger.info(f"Judge result for '{query}': sufficient={resp.sufficient}")
    
    update_dict = {"sufficient": resp.sufficient}
    if not resp.sufficient and resp.rewritten_query:
        update_dict["rewritten_query"] = resp.rewritten_query
        
    return update_dict

async def generate(state: RAGState, config: RunnableConfig) -> dict:
    """Generates the final answer using retrieved context."""
    query = state["query"]
    chunks = state.get("retrieved_chunks", [])
    iterations = state.get("iterations", 1)
    sufficient = state.get("sufficient", False)
    
    context_str = "\n\n".join([f"Source: {doc.title}\n{doc.content}" for doc in chunks])
    if not context_str:
        context_str = "No relevant context found."
        
    prompt = f"""
    Answer the user's question based strictly on the provided context. If the context does not contain the answer, say you don't know but provide whatever helpful related info is available.
    
    Context:
    {context_str}
    
    Question: {query}
    """
    
    resp = await client.chat.completions.create(
        model="gpt-4o-mini",
        response_model=RAGResult,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
    )
    
    # Adjust confidence if capped at max_iterations
    confidence = resp.confidence
    if not sufficient and iterations >= 2:
        confidence = min(confidence, 0.5) # Lower confidence
        
    sources = list({str(doc.id) for doc in chunks})
    
    return {
        "answer": resp.answer,
        "confidence": confidence,
        "sources": sources
    }

# --- Graph Definition ---

workflow = StateGraph(RAGState)

workflow.add_node("classify_and_rewrite", classify_and_rewrite)
workflow.add_node("generate_direct", generate_direct)
workflow.add_node("retrieve", retrieve)
workflow.add_node("judge", judge)
workflow.add_node("generate", generate)

workflow.set_entry_point("classify_and_rewrite")

def route_after_classification(state: RAGState) -> str:
    return "generate_direct" if state.get("classification") == "no_retrieval" else "retrieve"

workflow.add_conditional_edges(
    "classify_and_rewrite",
    route_after_classification,
    {
        "generate_direct": "generate_direct",
        "retrieve": "retrieve"
    }
)

workflow.add_edge("retrieve", "judge")

def route_after_judge(state: RAGState) -> str:
    # Max iterations is 2
    if state.get("sufficient", False) or state.get("iterations", 1) >= 2:
        return "generate"
    return "retrieve"

workflow.add_conditional_edges(
    "judge",
    route_after_judge,
    {
        "generate": "generate",
        "retrieve": "retrieve"
    }
)

workflow.add_edge("generate_direct", END)
workflow.add_edge("generate", END)

rag_query = workflow.compile()
