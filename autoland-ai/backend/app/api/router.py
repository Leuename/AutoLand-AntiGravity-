from fastapi import APIRouter
from app.api.endpoints import health, auth, customers, properties, quotes, jobs, invoices, emails, documents, chat

api_router = APIRouter()
api_router.include_router(health.router, prefix="/health", tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Auth"])
api_router.include_router(customers.router, prefix="/customers", tags=["Customers"])
api_router.include_router(properties.router, prefix="/properties", tags=["Properties"])
api_router.include_router(quotes.router, prefix="/quotes", tags=["Quotes"])
api_router.include_router(jobs.router, prefix="/jobs", tags=["Jobs"])
api_router.include_router(invoices.router, prefix="/invoices", tags=["Invoices"])
api_router.include_router(emails.router, prefix="/email-messages", tags=["Email Messages"])
api_router.include_router(documents.router, prefix="/documents", tags=["Knowledge Base"])
api_router.include_router(chat.router, prefix="/chat", tags=["RAG Chatbot"])
