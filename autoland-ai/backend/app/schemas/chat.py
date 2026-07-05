from typing import List, Optional
from pydantic import BaseModel, Field

class ChatMessage(BaseModel):
    role: str = Field(..., description="Role of the sender (e.g. 'user' or 'assistant')")
    content: str = Field(..., description="Content of the message")

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, description="The user's input message")
    history: Optional[List[ChatMessage]] = Field(default_factory=list, description="Previous conversation history")
    
class SourceDocument(BaseModel):
    id: str = Field(..., description="ID of the cited document")
    title: str = Field(..., description="Title of the cited document")
    relevance_score: Optional[float] = Field(None, description="Cosine similarity score")

class ChatResponse(BaseModel):
    message: str = Field(..., description="The AI's response")
    sources: List[str] = Field(default_factory=list, description="Documents retrieved and used as context")
    confidence: float = Field(..., description="Confidence score")
    iterations: int = Field(..., description="Number of retrieval passes")
