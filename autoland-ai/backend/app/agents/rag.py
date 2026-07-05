import logging
from typing import List
from sqlalchemy.future import select
from sqlalchemy.ext.asyncio import AsyncSession
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from app.db.models import Document

logger = logging.getLogger(__name__)

async def get_embedding(text: str) -> List[float]:
    """Generates a 1536-dimensional embedding for the given text using OpenAI."""
    try:
        embeddings = OpenAIEmbeddings(model="text-embedding-3-small")
        # Ensure we await the async version of embed_query
        # In langchain_openai, OpenAIEmbeddings has aembed_query
        return await embeddings.aembed_query(text)
    except Exception as e:
        logger.error(f"Error generating embedding: {e}")
        raise

async def retrieve_documents(db: AsyncSession, query_embedding: List[float], limit: int = 3) -> List[Document]:
    """Retrieves the most relevant documents using cosine distance."""
    try:
        # pgvector cosine distance: <=> operator
        stmt = select(Document).order_by(Document.embedding.cosine_distance(query_embedding)).limit(limit)
        result = await db.execute(stmt)
        return list(result.scalars().all())
    except Exception as e:
        logger.error(f"Error retrieving documents: {e}")
        return []

async def generate_rag_response(query: str, history_str: str, context_docs: List[Document]) -> str:
    """Generates an answer using the retrieved document context."""
    try:
        llm = ChatOpenAI(model="gpt-4o-mini", temperature=0)
        
        context_str = "\n\n".join([f"Source: {doc.title}\n{doc.content}" for doc in context_docs])
        if not context_str:
            context_str = "No relevant context found."
            
        prompt = ChatPromptTemplate.from_messages([
            ("system", "You are a helpful AI assistant for AutoLand. Answer the user's question based strictly on the provided context. If the context does not contain the answer, say you don't know.\n\nContext:\n{context}"),
            ("human", "Conversation History:\n{history}\n\nQuestion: {question}")
        ])
        
        chain = prompt | llm
        result = await chain.ainvoke({"context": context_str, "history": history_str, "question": query})
        
        return result.content
    except Exception as e:
        logger.error(f"Error generating RAG response: {e}")
        return "I apologize, but I encountered an error while trying to answer your question."
