import { APIRequestContext } from '@playwright/test';

export class ApiClient {
  private requestContext: APIRequestContext;
  private backendUrl: string = 'http://127.0.0.1:8000';

  constructor(requestContext: APIRequestContext) {
    this.requestContext = requestContext;
  }

  async post(path: string, data?: any, headers?: Record<string, string>) {
    return this.requestContext.post(`${this.backendUrl}${path}`, {
      data,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    });
  }

  async get(path: string, headers?: Record<string, string>) {
    return this.requestContext.get(`${this.backendUrl}${path}`, {
      headers,
    });
  }

  async put(path: string, data?: any, headers?: Record<string, string>) {
    return this.requestContext.put(`${this.backendUrl}${path}`, {
      data,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    });
  }

  async delete(path: string, headers?: Record<string, string>) {
    return this.requestContext.delete(`${this.backendUrl}${path}`, {
      headers,
    });
  }

  // Auth helper
  async register(details: any) {
    return this.post('/api/v1/auth/register', details);
  }

  async login(details: any) {
    return this.post('/api/v1/auth/token', details);
  }

  async getMe(token: string) {
    return this.get('/api/v1/customers/me', { Authorization: `Bearer ${token}` });
  }

  // Admin Prompts helper
  async getPrompts(token: string) {
    return this.get('/api/v1/admin/prompts', { Authorization: `Bearer ${token}` });
  }

  async updatePrompt(token: string, data: any) {
    return this.post('/api/v1/admin/prompts', data, { Authorization: `Bearer ${token}` });
  }

  // Inbox helper
  async sendWebhook(data: any) {
    return this.post('/api/v1/inbox/webhook', data);
  }

  async getInboxMessages(token: string) {
    return this.get('/api/v1/inbox/messages', { Authorization: `Bearer ${token}` });
  }

  async getTaskStatus(taskId: string) {
    return this.get(`/api/v1/inbox/tasks/${taskId}`);
  }

  // Quoting & Booking helper
  async calculateQuote(data: any) {
    return this.post('/api/v1/quotes/calculate', data);
  }

  async acceptQuote(quoteId: string, token: string) {
    return this.post(`/api/v1/quotes/${quoteId}/accept`, {}, { Authorization: `Bearer ${token}` });
  }

  async getQuotes(token: string) {
    return this.get('/api/v1/quotes', { Authorization: `Bearer ${token}` });
  }

  async getAvailableSlots(quoteId: string, token: string) {
    return this.get(`/api/v1/scheduling/available-slots?quoteId=${quoteId}`, { Authorization: `Bearer ${token}` });
  }

  async bookJob(data: any, token: string) {
    return this.post('/api/v1/scheduling/book', data, { Authorization: `Bearer ${token}` });
  }

  async getJobs(token: string) {
    return this.get('/api/v1/jobs', { Authorization: `Bearer ${token}` });
  }

  async updateJob(jobId: string, data: any, token: string) {
    return this.put(`/api/v1/jobs/${jobId}`, data, { Authorization: `Bearer ${token}` });
  }

  async completeJob(jobId: string, token: string) {
    return this.post(`/api/v1/jobs/${jobId}/complete`, {}, { Authorization: `Bearer ${token}` });
  }

  // CRM helper
  async getCustomers(page: number, size: number, search: string, token: string) {
    return this.get(`/api/v1/customers?page=${page}&size=${size}&search=${encodeURIComponent(search)}`, { Authorization: `Bearer ${token}` });
  }

  async getCustomer(id: string, token: string) {
    return this.get(`/api/v1/customers/${id}`, { Authorization: `Bearer ${token}` });
  }

  async updateCustomer(id: string, data: any, token: string) {
    return this.post(`/api/v1/customers/${id}`, data, { Authorization: `Bearer ${token}` });
  }

  async deleteCustomer(id: string, token: string) {
    return this.delete(`/api/v1/customers/${id}`, { Authorization: `Bearer ${token}` });
  }

  async getCustomerInteractions(id: string, token: string) {
    return this.get(`/api/v1/customers/${id}/interactions`, { Authorization: `Bearer ${token}` });
  }

  async getKpis(token: string) {
    return this.get('/api/v1/analytics/kpis', { Authorization: `Bearer ${token}` });
  }

  // Invoicing helper
  async getInvoices(token: string) {
    return this.get('/api/v1/invoices', { Authorization: `Bearer ${token}` });
  }

  async getInvoice(id: string, token: string) {
    return this.get(`/api/v1/invoices/${id}`, { Authorization: `Bearer ${token}` });
  }

  async payInvoice(id: string, data: any, token: string) {
    return this.post(`/api/v1/invoices/${id}/pay`, data, { Authorization: `Bearer ${token}` });
  }

  // RAG Chatbot helper
  async uploadKnowledgeDoc(data: any, token: string) {
    return this.post('/api/v1/knowledge-base/upload', data, { Authorization: `Bearer ${token}` });
  }

  async queryChatbot(data: any, token: string) {
    return this.post('/api/v1/chatbot/query', data, { Authorization: `Bearer ${token}` });
  }
}
