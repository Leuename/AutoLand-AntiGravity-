from app.schemas.pagination import PaginatedResponse
from app.schemas.customer import CustomerBase, CustomerCreate, CustomerUpdate, CustomerResponse
from app.schemas.property import PropertyBase, PropertyCreate, PropertyUpdate, PropertyResponse
from app.schemas.quote import QuoteBase, QuoteCreate, QuoteUpdate, QuoteStatusUpdate, QuoteResponse
from app.schemas.job import JobBase, JobCreate, JobUpdate, JobResponse
from app.schemas.invoice import InvoiceBase, InvoiceCreate, InvoiceUpdate, InvoiceResponse
from app.schemas.email import EmailMessageBase, EmailMessageCreate, EmailMessageUpdate, EmailMessageResponse
from app.schemas.chat import ChatRequest, ChatResponse, ChatMessage, SourceDocument
from app.schemas.document import DocumentBase, DocumentCreate, DocumentResponse
