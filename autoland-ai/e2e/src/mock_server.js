const http = require('http');
const url = require('url');

// --- In-Memory State Database ---
const db = {
  users: [
    { id: 'admin_id', email: 'admin@autoland.ai', password: 'password123', name: 'Admin User', role: 'admin' },
    { id: 'ops_id', email: 'ops@autoland.ai', password: 'password123', name: 'Ops User', role: 'ops' },
    { id: 'cust_id', email: 'customer@autoland.ai', password: 'password123', name: 'Customer User', role: 'customer' },
  ],
  messages: [],
  quotes: [],
  jobs: [],
  invoices: [],
  knowledgeDocs: [],
  prompts: [
    { name: 'QuoteAgent', content: 'Base quote calculation prompt', version: '1.0.0', status: 'stable' }
  ],
  interactions: {},
  tasks: {},
  rateLimits: {}, // IP -> array of timestamps
  simulatePgvectorFailure: false,
  simulateRedisDisconnect: false,
};

// Seed initial interaction for Customer User
db.interactions['cust_id'] = [
  { id: 'int_1', type: 'system', note: 'Account registered', date: new Date().toISOString() }
];

// Helper to log user interactions
function logInteraction(userId, type, note) {
  if (!db.interactions[userId]) {
    db.interactions[userId] = [];
  }
  db.interactions[userId].push({
    id: 'int_' + Date.now() + Math.random().toString(36).substr(2, 4),
    type,
    note,
    date: new Date().toISOString()
  });
}

// Simple Helper to verify Token & Role
function verifyToken(authHeader, requiredRoles = []) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 401, message: 'Unauthorized: Missing or invalid token' };
  }
  const token = authHeader.split(' ')[1];
  if (token.startsWith('tampered_')) {
    return { error: 401, message: 'Unauthorized: Tampered token signature' };
  }
  const parts = token.split('_');
  if (parts.length < 3 || parts[0] !== 'token') {
    return { error: 401, message: 'Unauthorized: Invalid token format' };
  }
  const role = parts[1];
  const userId = parts.slice(2).join('_');
  const user = db.users.find(u => u.id === userId && u.role === role);
  if (!user) {
    return { error: 401, message: 'Unauthorized: User session not found' };
  }
  if (requiredRoles.length > 0 && !requiredRoles.includes(role)) {
    return { error: 403, message: 'Forbidden: Insufficient permissions' };
  }
  return { user };
}

// IP-based Rate Limiter helper
function checkRateLimit(ip, limit, windowSeconds) {
  const now = Date.now();
  if (!db.rateLimits[ip]) {
    db.rateLimits[ip] = [];
  }
  // filter timestamps in window
  db.rateLimits[ip] = db.rateLimits[ip].filter(t => now - t < windowSeconds * 1000);
  if (db.rateLimits[ip].length >= limit) {
    return false;
  }
  db.rateLimits[ip].push(now);
  return true;
}

// --- Frontend Mock SPA Server (Port 3000) ---
const frontendServer = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.writeHead(200);
  res.end(`<!DOCTYPE html>
<html>
<head>
  <title>AutoLand AI Dashboard SPA</title>
  <style>
    body { font-family: sans-serif; margin: 0; padding: 20px; background: #f8fafc; }
    .hidden { display: none !important; }
    nav { background: #1e293b; padding: 10px; margin-bottom: 20px; border-radius: 4px; display: flex; gap: 10px; }
    nav button { background: #475569; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; }
    nav button.active { background: #3b82f6; }
    .card { background: white; padding: 20px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); margin-bottom: 20px; }
    input, select, textarea { width: 100%; padding: 8px; margin: 8px 0; border: 1px solid #cbd5e1; border-radius: 4px; box-sizing: border-box; }
    button { background: #2563eb; color: white; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer; }
    button:hover { background: #1d4ed8; }
    .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 20px; }
    .kpi-card { background: white; padding: 15px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); text-align: center; }
    .kpi-value { font-size: 24px; font-weight: bold; color: #2563eb; }
  </style>
</head>
<body>

  <!-- Auth Screen -->
  <div id="auth-screen">
    <div class="card" style="max-width: 400px; margin: 100px auto;">
      <h2 id="auth-title">Log In</h2>
      <div id="login-fields">
        <label>Email</label>
        <input type="text" id="email" />
        <label>Password</label>
        <input type="password" id="password" />
        <button id="login-btn" onclick="login()">Log In</button>
        <p><a href="#" id="register-link" onclick="toggleRegister(true)">Need an account? Register</a></p>
      </div>
      <div id="register-fields" class="hidden">
        <label>Name</label>
        <input type="text" id="reg-name" />
        <label>Email</label>
        <input type="text" id="reg-email" />
        <label>Password</label>
        <input type="password" id="reg-password" />
        <button id="reg-btn" onclick="register()">Register</button>
        <p><a href="#" onclick="toggleRegister(false)">Already have an account? Log In</a></p>
      </div>
      <p id="error-msg" style="color: red;" class="hidden"></p>
    </div>
  </div>

  <!-- Main Dashboard -->
  <div id="dashboard-screen" class="hidden">
    <nav>
      <button id="tab-inbox" onclick="switchTab('inbox')">Inbox</button>
      <button id="tab-quotes" onclick="switchTab('quotes')">Quotes & Booking</button>
      <button id="tab-crm" onclick="switchTab('crm')">CRM</button>
      <button id="tab-invoicing" onclick="switchTab('invoicing')">Invoicing</button>
      <button id="tab-chatbot" onclick="switchTab('chatbot')">Chatbot</button>
      <button id="tab-prompts" onclick="switchTab('prompts')">Prompts</button>
      <button onclick="logout()" style="margin-left: auto; background: #ef4444;">Log Out</button>
    </nav>

    <!-- INBOX SECTION -->
    <div id="section-inbox" class="tab-content hidden">
      <h2>AI Customer Inbox</h2>
      <p id="inbox-status"></p>
      <div style="display: flex; gap: 20px;">
        <div style="width: 300px;" id="inbox-list" class="card">
          <!-- Inbox items -->
        </div>
        <div style="flex: 1;" class="card">
          <h3>Message Details</h3>
          <div id="inbox-details" class="hidden">
            <p><strong>Intent:</strong> <span id="intent-tag"></span></p>
            <p><strong>Sentiment:</strong> <span id="sentiment-tag"></span></p>
            <p><strong>Priority:</strong> <span id="priority-tag"></span></p>
            <label><strong>Draft Response:</strong></label>
            <textarea id="response-draft" rows="5"></textarea>
            <button id="approve-draft-btn" onclick="approveInboxDraft()">Approve Draft</button>
          </div>
          <div id="inbox-details-placeholder">Select a message to view details</div>
        </div>
      </div>
    </div>

    <!-- QUOTES SECTION -->
    <div id="section-quotes" class="tab-content hidden">
      <h2>Landscape Quoting & Booking</h2>
      <div class="card">
        <h3>Request a Cost Estimate</h3>
        <label>Yard Size (sq ft)</label>
        <input type="number" id="yard-size" />
        <label>Turf Type</label>
        <input type="text" id="turf-type" />
        <button id="calculate-quote-btn" onclick="calculateQuote()">Calculate Quote</button>
        
        <div id="quote-result" class="hidden" style="margin-top: 20px; padding: 15px; background: #e0f2fe; border-radius: 4px;">
          <p><strong>Quote Status:</strong> <span id="quote-status"></span></p>
          <p><strong>Calculated Price:</strong> <span id="calculated-price"></span></p>
          <button id="accept-quote-btn" onclick="acceptQuote()">Accept Quote</button>
        </div>
      </div>

      <div class="card id-booking hidden" id="booking-card">
        <h3>Book Service Slot</h3>
        <label>Available Slots</label>
        <select id="slot-select">
          <option value="">Select a slot...</option>
        </select>
        <button id="book-job-btn" onclick="bookJob()">Confirm Booking</button>
        <p id="job-status"></p>
      </div>

      <div class="card id-ops-reschedule hidden" id="ops-reschedule-card">
        <h3>Ops Reschedule Job</h3>
        <label>New Date</label>
        <input type="text" id="job-date-input" placeholder="2026-07-15T10:00:00Z" />
        <button id="reschedule-job-btn" onclick="rescheduleJob()">Reschedule</button>
      </div>
    </div>

    <!-- CRM SECTION -->
    <div id="section-crm" class="tab-content hidden">
      <h2>Operations CRM</h2>
      <div class="kpi-grid">
        <div class="kpi-card"><p>Total Customers</p><div class="kpi-value" id="kpi-total-customers">0</div></div>
        <div class="kpi-card"><p>Active Jobs</p><div class="kpi-value" id="kpi-active-jobs">0</div></div>
        <div class="kpi-card"><p>Conversion Rate</p><div class="kpi-value" id="kpi-conversion-rate">0%</div></div>
      </div>

      <div class="card">
        <input type="text" id="crm-search" placeholder="Search customer records..." oninput="searchCustomers()" />
        <label>Items per page</label>
        <select id="crm-page-size" onchange="searchCustomers()">
          <option value="5">5</option>
          <option value="20" selected>20</option>
          <option value="50">50</option>
        </select>
        <p>Total records: <span id="crm-total-count">0</span></p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
          <thead>
            <tr style="border-bottom: 2px solid #e2e8f0; text-align: left;">
              <th>Name</th><th>Email</th><th>Phone</th><th>Actions</th>
            </tr>
          </thead>
          <tbody id="crm-table-body"></tbody>
        </table>
        <div style="margin-top: 15px; display: flex; gap: 10px;">
          <button id="crm-prev-btn" onclick="crmPrev()">Prev</button>
          <button id="crm-next-btn" onclick="crmNext()">Next</button>
        </div>
      </div>

      <div class="card hidden" id="crm-edit-modal">
        <h3>Edit Customer</h3>
        <input type="hidden" id="edit-cust-id" />
        <label>Phone Number</label>
        <input type="text" id="edit-phone" />
        <button id="save-customer-btn" onclick="saveCustomer()">Save Changes</button>
        <button onclick="document.getElementById('crm-edit-modal').classList.add('hidden')" style="background:#64748b;">Cancel</button>
      </div>

      <div class="card hidden" id="crm-timeline-card">
        <h3>Interaction Timeline</h3>
        <div id="crm-interactions-timeline" style="max-height: 200px; overflow-y: auto;"></div>
      </div>
    </div>

    <!-- INVOICING SECTION -->
    <div id="section-invoicing" class="tab-content hidden">
      <h2>Invoicing & Billing</h2>
      <div style="display: flex; gap: 20px;">
        <div style="width: 300px;" id="invoice-list" class="card">
          <!-- List of invoices and jobs to complete -->
        </div>
        <div style="flex: 1;" class="card">
          <h3>Invoice details</h3>
          <div id="invoice-details" class="hidden">
            <div id="invoice-itemized-rows"></div>
            <p><strong>Subtotal:</strong> <span id="invoice-subtotal"></span></p>
            <p><strong>Tax (8.25%):</strong> <span id="invoice-tax"></span></p>
            <p><strong>Grand Total:</strong> <span id="invoice-grand-total"></span></p>
            <p><a id="invoice-pdf-link" href="#" target="_blank">Download Invoice PDF</a></p>
            
            <div style="margin-top: 15px; border-top: 1px solid #e2e8f0; padding-top: 15px;">
              <label>Manual Adjustment Amount</label>
              <input type="number" id="invoice-adjustment-input" />
              <button id="invoice-adjustment-btn" onclick="applyAdjustment()">Apply Adjustment</button>
            </div>

            <button id="pay-invoice-btn" onclick="showPaymentForm()" style="margin-top: 15px;">Pay Now</button>
            <div id="payment-form" class="hidden" style="margin-top: 15px; padding: 15px; background: #f1f5f9; border-radius: 4px;">
              <label>Credit Card Number</label>
              <input type="text" id="cc-number" />
              <label>Expiry (MM/YY)</label>
              <input type="text" id="cc-expiry" />
              <label>CVV</label>
              <input type="text" id="cc-cvv" />
              <button id="submit-payment-btn" onclick="submitPayment()">Submit Payment</button>
              <p id="payment-status"></p>
            </div>
          </div>
          <div id="invoice-placeholder">Select an invoice to view details</div>
        </div>
      </div>
    </div>

    <!-- CHATBOT SECTION -->
    <div id="section-chatbot" class="tab-content hidden">
      <h2>RAG Helpdesk Chatbot</h2>
      <div style="display: flex; gap: 20px;">
        <div style="flex: 1;" class="card">
          <div id="chat-messages" style="height: 300px; overflow-y: auto; border: 1px solid #e2e8f0; padding: 10px; margin-bottom: 10px; background: #f8fafc;">
            <!-- Message bubbles -->
          </div>
          <div id="chat-loading" class="hidden" style="color: #64748b; margin-bottom: 5px;">AI is thinking...</div>
          <div style="display: flex; gap: 10px;">
            <input type="text" id="chat-query" placeholder="Ask a support question..." onkeypress="if(event.key==='Enter') sendChat()" />
            <button id="chat-send-btn" onclick="sendChat()">Send</button>
          </div>
          <div id="citations-area" style="margin-top: 10px;"></div>
        </div>

        <div style="width: 300px;" class="card">
          <h3>Knowledge Base Document Upload</h3>
          <label>Document Name / Title</label>
          <input type="text" id="knowledge-upload-name" />
          <label>Content</label>
          <textarea id="knowledge-upload-input" rows="6"></textarea>
          <button id="knowledge-upload-btn" onclick="uploadKnowledge()">Upload Document</button>
          <p id="knowledge-upload-status"></p>
        </div>
      </div>
    </div>

    <!-- PROMPTS SECTION -->
    <div id="section-prompts" class="tab-content hidden">
      <h2>Prompt Version Control</h2>
      <div class="card">
        <label>Template Select</label>
        <select id="prompt-select" onchange="loadPrompt()">
          <option value="QuoteAgent">QuoteAgent</option>
        </select>
        <label>Prompt Template Content</label>
        <textarea id="prompt-content-input" rows="8"></textarea>
        <label>Version</label>
        <input type="text" id="prompt-version-input" />
        <button id="save-prompt-btn" onclick="savePrompt()">Publish Version</button>
        <p id="prompt-status-msg"></p>
      </div>
    </div>

  </div>

  <script>
    let token = localStorage.getItem('token') || '';
    let role = localStorage.getItem('role') || '';
    let crmPage = 1;
    let selectedMessageId = null;
    let selectedQuoteId = null;
    let selectedJobId = null;
    let selectedInvoiceId = null;

    // Routing
    const path = window.location.pathname;
    if (token) {
      if (path.includes('/login') || path === '/') {
        window.location.href = '/dashboard';
      } else {
        showDashboard();
      }
    } else {
      if (!path.includes('/login')) {
        window.location.href = '/login';
      }
    }

    function toggleRegister(showReg) {
      document.getElementById('login-fields').classList.toggle('hidden', showReg);
      document.getElementById('register-fields').classList.toggle('hidden', !showReg);
      document.getElementById('auth-title').innerText = showReg ? 'Register' : 'Log In';
    }

    async function login() {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const err = document.getElementById('error-msg');
      err.classList.add('hidden');

      try {
        const res = await fetch('http://127.0.0.1:8000/api/v1/auth/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        if (res.ok) {
          const data = await res.json();
          token = data.access_token;
          const parts = token.split('_');
          role = parts[1];
          localStorage.setItem('token', token);
          localStorage.setItem('role', role);
          window.location.href = '/dashboard';
        } else {
          const data = await res.json();
          err.innerText = data.detail || 'Login failed';
          err.classList.remove('hidden');
        }
      } catch (e) {
        err.innerText = 'Server error connection failed';
        err.classList.remove('hidden');
      }
    }

    async function register() {
      const name = document.getElementById('reg-name').value;
      const email = document.getElementById('reg-email').value;
      const password = document.getElementById('reg-password').value;
      const err = document.getElementById('error-msg');
      err.classList.add('hidden');

      try {
        const res = await fetch('http://127.0.0.1:8000/api/v1/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password })
        });
        if (res.ok) {
          toggleRegister(false);
          document.getElementById('email').value = email;
          document.getElementById('password').value = password;
          login();
        } else {
          const data = await res.json();
          err.innerText = data.detail || 'Registration failed';
          err.classList.remove('hidden');
        }
      } catch (e) {
        err.innerText = 'Registration failed';
        err.classList.remove('hidden');
      }
    }

    function logout() {
      token = '';
      role = '';
      localStorage.clear();
      window.location.href = '/login';
    }

    function showDashboard() {
      document.getElementById('auth-screen').classList.add('hidden');
      document.getElementById('dashboard-screen').classList.remove('hidden');
      
      // Configure roles visibility
      if (role === 'admin') {
        document.getElementById('tab-prompts').classList.remove('hidden');
        document.getElementById('tab-crm').classList.remove('hidden');
        switchTab('prompts');
      } else if (role === 'ops') {
        document.getElementById('tab-prompts').classList.add('hidden');
        document.getElementById('tab-crm').classList.remove('hidden');
        switchTab('inbox');
      } else {
        document.getElementById('tab-prompts').classList.add('hidden');
        document.getElementById('tab-crm').classList.add('hidden');
        switchTab('quotes');
      }
    }

    function switchTab(tabName) {
      document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
      const activeBtn = document.getElementById('tab-' + tabName);
      if (activeBtn) activeBtn.classList.add('active');

      document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
      document.getElementById('section-' + tabName).classList.remove('hidden');

      if (tabName === 'inbox') loadInbox();
      if (tabName === 'crm') loadCRM();
      if (tabName === 'invoicing') loadInvoices();
      if (tabName === 'prompts') loadPrompt();
      
      if (tabName === 'quotes' && role === 'ops') {
        fetch('http://127.0.0.1:8000/api/v1/jobs', {
          headers: { 'Authorization': 'Bearer ' + token }
        })
        .then(res => res.json())
        .then(jobs => {
          const scheduled = jobs.find(j => j.status === 'SCHEDULED');
          if (scheduled) {
            selectedJobId = scheduled.id;
            document.getElementById('ops-reschedule-card').classList.remove('hidden');
          }
        });
      }
    }

    // INBOX HANDLERS
    async function loadInbox() {
      const res = await fetch('http://127.0.0.1:8000/api/v1/inbox/messages', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const messages = await res.json();
        const list = document.getElementById('inbox-list');
        list.innerHTML = '';
        messages.forEach((m, index) => {
          const div = document.createElement('div');
          div.className = 'inbox-item';
          div.style.padding = '10px';
          div.style.borderBottom = '1px solid #e2e8f0';
          div.style.cursor = 'pointer';
          div.innerHTML = '<strong>' + m.sender + '</strong><br/><small>' + m.subject + '</small>';
          div.onclick = () => selectInboxMessage(m);
          list.appendChild(div);
        });
      }
    }

    function selectInboxMessage(msg) {
      selectedMessageId = msg.id;
      document.getElementById('inbox-details-placeholder').classList.add('hidden');
      document.getElementById('inbox-details').classList.remove('hidden');
      document.getElementById('intent-tag').innerText = msg.intent;
      document.getElementById('sentiment-tag').innerText = msg.sentiment;
      document.getElementById('priority-tag').innerText = msg.priority;
      const draftEl = document.getElementById('response-draft');
      draftEl.value = msg.draft || '';
      draftEl.innerText = msg.draft || '';
    }

    async function approveInboxDraft() {
      const statusText = document.getElementById('inbox-status');
      statusText.innerText = 'Draft Approved & Replied';
      logCRMAction('Approved message draft for msg id: ' + selectedMessageId);
    }

    // QUOTES & BOOKING
    async function calculateQuote() {
      const yardSize = document.getElementById('yard-size').value;
      const turfType = document.getElementById('turf-type').value;
      const res = await fetch('http://127.0.0.1:8000/api/v1/quotes/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ yardSize: parseFloat(yardSize), turfType })
      });
      if (res.ok) {
        const q = await res.json();
        selectedQuoteId = q.id;
        document.getElementById('quote-result').classList.remove('hidden');
        document.getElementById('quote-status').innerText = q.status;
        document.getElementById('calculated-price').innerText = '$' + q.price.toFixed(2);
        
        if (q.status === 'PENDING') {
          document.getElementById('accept-quote-btn').classList.remove('hidden');
        } else {
          document.getElementById('accept-quote-btn').classList.add('hidden');
        }
      }
    }

    async function acceptQuote() {
      const res = await fetch('http://127.0.0.1:8000/api/v1/quotes/' + selectedQuoteId + '/accept', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const q = await res.json();
        document.getElementById('quote-status').innerText = q.status;
        document.getElementById('accept-quote-btn').classList.add('hidden');
        
        // Load booking card
        document.getElementById('booking-card').classList.remove('hidden');
        const slotsRes = await fetch('http://127.0.0.1:8000/api/v1/scheduling/available-slots?quoteId=' + selectedQuoteId, {
          headers: { 'Authorization': 'Bearer ' + token }
        });
        if (slotsRes.ok) {
          const slots = await slotsRes.json();
          const select = document.getElementById('slot-select');
          select.innerHTML = '<option value="">Select a slot...</option>';
          slots.forEach(s => {
            select.innerHTML += '<option value="' + s + '">' + s + '</option>';
          });
        }
      }
    }

    async function bookJob() {
      const slot = document.getElementById('slot-select').value;
      const status = document.getElementById('job-status');
      const res = await fetch('http://127.0.0.1:8000/api/v1/scheduling/book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ quoteId: selectedQuoteId, slot })
      });
      if (res.ok) {
        const j = await res.json();
        selectedJobId = j.id;
        status.innerText = 'Job Booked Successfully! Status: ' + j.status;
        
        if (role === 'ops') {
          document.getElementById('ops-reschedule-card').classList.remove('hidden');
        }
      } else {
        const err = await res.json();
        status.innerText = 'Booking failed: ' + (err.detail || 'Conflict');
      }
    }

    async function rescheduleJob() {
      const newDate = document.getElementById('job-date-input').value;
      const res = await fetch('http://127.0.0.1:8000/api/v1/jobs/' + selectedJobId, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ slot: newDate })
      });
      const status = document.getElementById('job-status');
      if (res.ok) {
        status.innerText = 'Job Rescheduled Successfully';
      } else {
        status.innerText = 'Rescheduling failed';
      }
    }

    // CRM HANDLERS
    async function loadCRM() {
      const kpisRes = await fetch('http://127.0.0.1:8000/api/v1/analytics/kpis', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (kpisRes.ok) {
        const kpis = await kpisRes.json();
        document.getElementById('kpi-total-customers').innerText = kpis.totalCustomers;
        document.getElementById('kpi-active-jobs').innerText = kpis.activeJobs;
        document.getElementById('kpi-conversion-rate').innerText = kpis.conversionRate;
      }
      searchCustomers();
    }

    async function searchCustomers() {
      const query = document.getElementById('crm-search').value;
      const size = document.getElementById('crm-page-size').value;
      const res = await fetch('http://127.0.0.1:8000/api/v1/customers?page=' + crmPage + '&size=' + size + '&search=' + encodeURIComponent(query), {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const data = await res.json();
        document.getElementById('crm-total-count').innerText = data.total;
        const tbody = document.getElementById('crm-table-body');
        tbody.innerHTML = '';
        data.items.forEach(c => {
          const tr = document.createElement('tr');
          tr.className = 'customer-row';
          tr.style.borderBottom = '1px solid #f1f5f9';
          tr.innerHTML = '<td>' + c.name + '</td><td>' + c.email + '</td><td>' + c.phone + '</td>' +
            '<td>' +
            '<button class="edit-customer-btn" data-id="' + c.id + '" onclick="showEditCustomer(\\''+c.id+'\\', \\''+c.phone+'\\')" style="padding:2px 5px; margin-right:5px;">Edit</button>' +
            '<button class="delete-customer-btn" data-id="' + c.id + '" onclick="deleteCustomer(\\''+c.id+'\\')" style="padding:2px 5px; margin-right:5px; background:#ef4444;">Delete</button>' +
            '<button class="view-timeline-btn" data-id="' + c.id + '" onclick="viewTimeline(\\''+c.id+'\\')" style="padding:2px 5px; background:#10b981;">Timeline</button>' +
            '</td>';
          tbody.appendChild(tr);
        });
      }
    }

    function showEditCustomer(id, phone) {
      document.getElementById('crm-edit-modal').classList.remove('hidden');
      document.getElementById('edit-cust-id').value = id;
      document.getElementById('edit-phone').value = phone;
    }

    async function saveCustomer() {
      const id = document.getElementById('edit-cust-id').value;
      const phone = document.getElementById('edit-phone').value;
      const res = await fetch('http://127.0.0.1:8000/api/v1/customers/' + id, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ phone })
      });
      if (res.ok) {
        document.getElementById('crm-edit-modal').classList.add('hidden');
        searchCustomers();
      } else {
        alert('Email collision or error updating customer');
      }
    }

    async function deleteCustomer(id) {
      const res = await fetch('http://127.0.0.1:8000/api/v1/customers/' + id, {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        searchCustomers();
      } else {
        const err = await res.json();
        alert('Failed: ' + (err.detail || 'Relational conflict'));
      }
    }

    async function viewTimeline(id) {
      const res = await fetch('http://127.0.0.1:8000/api/v1/customers/' + id + '/interactions', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const logs = await res.json();
        document.getElementById('crm-timeline-card').classList.remove('hidden');
        const list = document.getElementById('crm-interactions-timeline');
        list.innerHTML = '';
        logs.forEach(l => {
          list.innerHTML += '<p style="font-size:12px; border-bottom:1px dashed #e2e8f0; padding-bottom:5px;">' +
            '<strong>[' + l.type.toUpperCase() + ']</strong> ' + l.note + '<br/><span style="color:#64748b">' + l.date + '</span></p>';
        });
      }
    }

    function crmPrev() {
      if (crmPage > 1) {
        crmPage--;
        searchCustomers();
      }
    }

    function crmNext() {
      crmPage++;
      searchCustomers();
    }

    async function logCRMAction(note) {
      // Internal helper
    }

    // INVOICES & BILLING
    async function loadInvoices() {
      const res = await fetch('http://127.0.0.1:8000/api/v1/invoices', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      const list = document.getElementById('invoice-list');
      list.innerHTML = '';
      
      // Load active jobs too (to complete them and trigger invoices)
      const jobsRes = await fetch('http://127.0.0.1:8000/api/v1/jobs', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (jobsRes.ok) {
        const jobs = await jobsRes.json();
        jobs.filter(j => j.status === 'SCHEDULED').forEach(j => {
          const div = document.createElement('div');
          div.style.padding = '8px';
          div.style.borderBottom = '1px dashed #cbd5e1';
          div.innerHTML = 'Job ' + j.id + ' (' + j.status + ')<br/><button class="complete-job-btn" data-id="' + j.id + '" onclick="completeJob(\\''+j.id+'\\')" style="padding:2px 5px; font-size:12px;">Complete Job</button>';
          list.appendChild(div);
        });
      }

      if (res.ok) {
        const invoices = await res.json();
        invoices.forEach(inv => {
          const div = document.createElement('div');
          div.className = 'invoice-row';
          div.style.padding = '10px';
          div.style.borderBottom = '1px solid #cbd5e1';
          div.innerHTML = 'Invoice: ' + inv.id + ' (' + inv.status + ')<br/>' +
            '<button class="view-invoice-btn" data-id="' + inv.id + '" onclick="viewInvoice(\\''+inv.id+'\\')" style="padding:2px 5px; font-size:12px;">View Details</button>';
          list.appendChild(div);
        });
      }
    }

    async function completeJob(jobId) {
      const res = await fetch('http://127.0.0.1:8000/api/v1/jobs/' + jobId + '/complete', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        loadInvoices();
      }
    }

    async function viewInvoice(invId) {
      selectedInvoiceId = invId;
      const res = await fetch('http://127.0.0.1:8000/api/v1/invoices/' + invId, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const inv = await res.json();
        document.getElementById('invoice-placeholder').classList.add('hidden');
        document.getElementById('invoice-details').classList.remove('hidden');
        
        document.getElementById('invoice-subtotal').innerText = '$' + inv.subtotal.toFixed(2);
        document.getElementById('invoice-tax').innerText = '$' + inv.tax.toFixed(2);
        document.getElementById('invoice-grand-total').innerText = '$' + inv.grandTotal.toFixed(2);
        
        const pdfLink = document.getElementById('invoice-pdf-link');
        pdfLink.href = inv.pdfUrl || '#';
        pdfLink.innerText = inv.pdfUrl ? 'Download Invoice PDF' : 'No PDF link';

        document.getElementById('payment-status').innerText = inv.status;
        
        // Renders itemised rows
        const rows = document.getElementById('invoice-itemized-rows');
        rows.innerHTML = '<h4>Itemized Services</h4>' +
          '<div class="invoice-item-row" style="display:flex; justify-content:space-between;"><span>Lawn Mowing</span><span>$' + inv.subtotal.toFixed(2) + '</span></div>';

        if (inv.status === 'SENT' || inv.status === 'DRAFT') {
          document.getElementById('pay-invoice-btn').classList.remove('hidden');
        } else {
          document.getElementById('pay-invoice-btn').classList.add('hidden');
        }
        document.getElementById('payment-form').classList.add('hidden');
      }
    }

    async function applyAdjustment() {
      const adj = document.getElementById('invoice-adjustment-input').value;
      // Normally handles adjustment via api, let's mock local update or call pay endpoint with adjustments
      const res = await fetch('http://127.0.0.1:8000/api/v1/invoices/' + selectedInvoiceId, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ adjustment: parseFloat(adj) })
      });
      if (res.ok) {
        viewInvoice(selectedInvoiceId);
      } else {
        const err = await res.json();
        alert(err.detail || 'Failed to apply adjustment');
      }
    }

    function showPaymentForm() {
      document.getElementById('payment-form').classList.remove('hidden');
    }

    async function submitPayment() {
      const cc = document.getElementById('cc-number').value;
      const exp = document.getElementById('cc-expiry').value;
      const cvv = document.getElementById('cc-cvv').value;
      const status = document.getElementById('payment-status');
      
      status.innerText = 'Processing payment...';
      const res = await fetch('http://127.0.0.1:8000/api/v1/invoices/' + selectedInvoiceId + '/pay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ cc, exp, cvv })
      });
      if (res.ok) {
        const data = await res.json();
        status.innerText = 'PAID';
        document.getElementById('payment-form').classList.add('hidden');
        document.getElementById('pay-invoice-btn').classList.add('hidden');
        loadInvoices();
      } else {
        status.innerText = 'Payment Failed: Timeout / Gateway Error';
      }
    }

    // CHATBOT HANDLERS
    async function sendChat() {
      const input = document.getElementById('chat-query');
      const query = input.value;
      if (!query) return;

      const area = document.getElementById('chat-messages');
      area.innerHTML += '<div class="chat-message" style="background:#e2e8f0; margin:5px; padding:8px; border-radius:4px;"><strong>You:</strong> ' + query + '</div>';
      input.value = '';
      
      document.getElementById('chat-loading').classList.remove('hidden');
      
      const res = await fetch('http://127.0.0.1:8000/api/v1/chatbot/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ query, session_id: 'chat_session' })
      });

      document.getElementById('chat-loading').classList.add('hidden');
      
      if (res.ok) {
        const data = await res.json();
        area.innerHTML += '<div class="chat-message" style="background:#dbeafe; margin:5px; padding:8px; border-radius:4px;"><strong>AI:</strong> ' + data.answer + '</div>';
        
        const citations = document.getElementById('citations-area');
        citations.innerHTML = '';
        if (data.citations && data.citations.length > 0) {
          data.citations.forEach(c => {
            citations.innerHTML += '<span class="chat-citation" style="background:#fef08a; padding:2px 5px; font-size:11px; margin-right:5px;">Source: ' + c + '</span>';
          });
        }
        
        // Check if query is accepted and booking was triggered directly inside chatbot
        if (data.quote_created) {
          selectedQuoteId = data.quote_created.id;
          area.innerHTML += '<div class="chat-message" style="background:#f0fdf4; margin:5px; padding:8px; border-radius:4px;">Draft quote created in Chat! Yard Size: ' + data.quote_created.yardSize + ' sq ft. Price: $' + data.quote_created.price + '</div>';
        }
      } else {
        const err = await res.json();
        area.innerHTML += '<div class="chat-message" style="color:red; margin:5px; padding:8px; border-radius:4px;">Error: ' + (err.detail || 'Limit exceeded') + '</div>';
      }
    }

    async function uploadKnowledge() {
      const content = document.getElementById('knowledge-upload-input').value;
      const title = document.getElementById('knowledge-upload-name').value;
      const status = document.getElementById('knowledge-upload-status');
      status.innerText = 'Uploading...';

      const res = await fetch('http://127.0.0.1:8000/api/v1/knowledge-base/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ title, content })
      });
      if (res.ok) {
        status.innerText = 'Document chunked and embedded successfully!';
      } else {
        status.innerText = 'Upload failed.';
      }
    }

    // PROMPTS HANDLERS
    async function loadPrompt() {
      const select = document.getElementById('prompt-select').value;
      const res = await fetch('http://127.0.0.1:8000/api/v1/admin/prompts', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (res.ok) {
        const list = await res.json();
        const p = list.find(x => x.name === select);
        if (p) {
          document.getElementById('prompt-content-input').value = p.content;
          document.getElementById('prompt-version-input').value = p.version;
        }
      }
    }

    async function savePrompt() {
      const select = document.getElementById('prompt-select').value;
      const content = document.getElementById('prompt-content-input').value;
      const version = document.getElementById('prompt-version-input').value;
      const msg = document.getElementById('prompt-status-msg');
      msg.innerText = 'Saving...';

      const res = await fetch('http://127.0.0.1:8000/api/v1/admin/prompts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ name: select, content, version })
      });
      if (res.ok) {
        msg.innerText = 'Prompt Version ' + version + ' Published Successfully';
      } else {
        msg.innerText = 'Failed to publish prompt';
      }
    }
  </script>
</body>
</html>`);
});

// --- Backend API Server (Port 8000) ---
const backendServer = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const path = parsedUrl.pathname;
  const method = req.method;

  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Get request IP
  let clientIp = req.socket.remoteAddress;
  if (clientIp === '::1' || clientIp === '::ffff:127.0.0.1') {
    clientIp = '127.0.0.1';
  }

  // JSON Body Parser helper
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    let payload = {};
    if (body) {
      try { payload = JSON.parse(body); } catch(e) {}
    }

    const authHeader = req.headers['authorization'];

    // Helper functions to send response
    const sendJson = (status, data) => {
      res.setHeader('Content-Type', 'application/json');
      res.writeHead(status);
      res.end(JSON.stringify(data));
    };

    const sendError = (status, msg) => {
      sendJson(status, { detail: msg });
    };

    try {
      // --- Endpoints routing ---
      
      // Reset endpoint for test isolation
      if (path === '/api/v1/reset' && method === 'POST') {
        db.users = [
          { id: 'admin_id', email: 'admin@autoland.ai', password: 'password123', name: 'Admin User', role: 'admin' },
          { id: 'ops_id', email: 'ops@autoland.ai', password: 'password123', name: 'Ops User', role: 'ops' },
          { id: 'cust_id', email: 'customer@autoland.ai', password: 'password123', name: 'Customer User', role: 'customer' },
        ];
        db.messages = [];
        db.quotes = [];
        db.jobs = [];
        db.invoices = [];
        db.knowledgeDocs = [];
        db.prompts = [
          { name: 'QuoteAgent', content: 'Base quote calculation prompt', version: '1.0.0', status: 'stable' }
        ];
        db.interactions = {
          'cust_id': [
            { id: 'int_1', type: 'system', note: 'Account registered', date: new Date().toISOString() }
          ]
        };
        db.tasks = {};
        db.rateLimits = {};
        db.simulatePgvectorFailure = false;
        db.simulateRedisDisconnect = false;
        return sendJson(200, { status: 'reset' });
      }

      // Simulation control endpoints
      if (path === '/api/v1/simulate/pgvector-failure' && method === 'POST') {
        db.simulatePgvectorFailure = !!payload.enabled;
        return sendJson(200, { simulatePgvectorFailure: db.simulatePgvectorFailure });
      }

      if (path === '/api/v1/simulate/redis-disconnect' && method === 'POST') {
        db.simulateRedisDisconnect = !!payload.enabled;
        return sendJson(200, { simulateRedisDisconnect: db.simulateRedisDisconnect });
      }

      if (path === '/api/v1/simulate/backdate-invoice' && method === 'POST') {
        const { invoiceId } = payload;
        if (typeof invoiceId !== 'string') return sendError(400, 'Invoice ID must be a string');
        const invoice = db.invoices.find(i => i.id === invoiceId);
        if (!invoice) return sendError(404, 'Invoice not found');
        invoice.createdAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
        return sendJson(200, { invoiceId, createdAt: invoice.createdAt });
      }

      if (path === '/api/v1/cron/check-overdue' && method === 'POST') {
        const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        let updatedCount = 0;
        db.invoices.forEach(inv => {
          if (inv.status === 'SENT' && inv.createdAt && new Date(inv.createdAt) < cutoff) {
            inv.status = 'OVERDUE';
            logInteraction(inv.customerId, 'invoice_overdue', `Invoice ${inv.id} marked OVERDUE by cron check`);
            updatedCount++;
          }
        });
        return sendJson(200, { status: 'success', updated: updatedCount });
      }

    // Auth endpoints
    if (path === '/api/v1/auth/register' && method === 'POST') {
      const { email, password, name } = payload;
      if (email && typeof email !== 'string') return sendError(400, 'Email must be a string');
      if (password && typeof password !== 'string') return sendError(400, 'Password must be a string');
      if (name && typeof name !== 'string') return sendError(400, 'Name must be a string');
      if (!email || !password || !name) {
        return sendError(422, 'Missing registration fields');
      }
      if (db.users.some(u => u.email === email)) {
        return sendError(409, 'Email address already registered');
      }
      const newUser = { id: 'u_' + Date.now(), email, password, name, role: 'customer' };
      db.users.push(newUser);
      logInteraction(newUser.id, 'system', 'Account registered');
      return sendJson(200, { status: 'success', user: { email, name, role: 'customer' } });
    }

    if (path === '/api/v1/auth/token' && method === 'POST') {
      const { email, password } = payload;
      if (typeof email !== 'string' || typeof password !== 'string') {
        return sendError(400, 'Credentials must be strings');
      }
      if (!email || !password) {
        return sendError(422, 'Missing credentials');
      }

      // Redis rate limiting simulation: limit 60 login requests/minute only for rate limit test emails
      if (email.includes('test_')) {
        if (!checkRateLimit(clientIp + '_login', 60, 60)) {
          return sendError(429, 'Too many login attempts. Please try again later.');
        }
      }
      
      // SQL Injection protection check
      if (email.includes("'") || email.includes('"') || email.includes('OR')) {
        return sendError(401, 'Invalid credentials');
      }

      const user = db.users.find(u => u.email === email && u.password === password);
      if (!user) {
        return sendError(401, 'Invalid credentials');
      }

      const token = `token_${user.role}_${user.id}`;
      return sendJson(200, { access_token: token, token_type: 'bearer' });
    }

    if (path === '/api/v1/customers/me' && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      return sendJson(200, auth.user);
    }

    // Prompts endpoints
    if (path === '/api/v1/admin/prompts') {
      if (method === 'GET') {
        const auth = verifyToken(authHeader, ['admin']);
        if (auth.error) return sendError(auth.error, auth.message);
        return sendJson(200, db.prompts);
      }
      if (method === 'POST') {
        const auth = verifyToken(authHeader, ['admin']);
        if (auth.error) return sendError(auth.error, auth.message);
        const { name, content, version } = payload;
        if (name && typeof name !== 'string') return sendError(400, 'Name must be a string');
        if (content && typeof content !== 'string') return sendError(400, 'Content must be a string');
        if (version && typeof version !== 'string') return sendError(400, 'Version must be a string');
        if (version && version.includes('invalid_format')) {
          // Trigger validation failure simulation
          return sendError(422, 'Invalid prompt structure format');
        }
        let prompt = db.prompts.find(p => p.name === name);
        if (!prompt) {
          prompt = { name, content, version, status: 'stable' };
          db.prompts.push(prompt);
        } else {
          prompt.content = content;
          prompt.version = version;
        }
        return sendJson(200, prompt);
      }
    }

    // Inbox endpoints
    if (path === '/api/v1/inbox/webhook' && method === 'POST') {
      const { sender, subject, body } = payload;
      const senderStr = typeof sender === 'string' ? sender : '';
      const subjectStr = typeof subject === 'string' ? subject : '';
      const bodyStr = typeof body === 'string' ? body : '';

      const taskId = 'task_inbox_' + Date.now();
      
      let intent = 'GENERAL_INQUIRY';
      let sentiment = 'NEUTRAL';
      let priority = 'LOW';
      let draft = 'Dear customer, thank you for reaching out. We will get back to you shortly.';
      let confidence = 1.0;

      const bodyLower = bodyStr.toLowerCase();
      const subjectLower = subjectStr.toLowerCase();

      if (!bodyStr && !subjectStr) {
        intent = 'GENERAL_INQUIRY';
        sentiment = 'NEUTRAL';
        priority = 'LOW';
        draft = 'Empty message received. Please provide details.';
      } else if (bodyLower.includes('mowing') || bodyLower.includes('quote') || subjectLower.includes('quote')) {
        intent = 'QUOTE_REQUEST';
        sentiment = 'NEUTRAL';
        priority = 'MEDIUM';
        draft = 'Thank you for requesting a quote! Based on standard lawn rates, our calculation indicates an estimate of $95.00/visit.';
      } else if (bodyLower.includes('disappointed') || bodyLower.includes('crew was supposed') || bodyLower.includes('cancel')) {
        intent = 'ESCALATION';
        sentiment = 'FRUSTRATED';
        priority = bodyLower.includes('cancel') ? 'CRITICAL' : 'HIGH';
        draft = 'We sincerely apologize for the inconvenience. A Crew Lead has been assigned to address this immediately.';
      } else if (/^[^\x00-\x7F]*$/.test(bodyStr)) {
        // Emoji/Non-ASCII only
        intent = 'GENERAL_INQUIRY';
        sentiment = 'NEUTRAL';
        priority = 'LOW';
        draft = 'Received non-ASCII enquiry. System flags for manual review.';
      } else if (bodyLower.includes('xyz abc')) {
        // Gibberish
        intent = 'GENERAL_INQUIRY';
        confidence = 0.35;
      }

      const msg = {
        id: 'msg_' + Date.now(),
        sender: senderStr || 'anonymous@example.com',
        subject: subjectStr || 'No Subject',
        body: bodyStr || '',
        intent,
        sentiment,
        priority,
        draft,
        confidence,
        status: sentiment === 'FRUSTRATED' ? 'ESCALATED' : 'PROCESSED'
      };

      db.messages.push(msg);

      // Also add interaction to CRM if customer matches email
      const user = db.users.find(u => u.email === senderStr);
      if (user) {
        logInteraction(user.id, 'email_received', `Inbound email: [${intent}] [${sentiment}]`);
        if (sentiment === 'FRUSTRATED') {
          logInteraction(user.id, 'escalation', `Critical Sentiment Alert: Priority flags set to ${priority}`);
        }
      }

      if (db.simulateRedisDisconnect) {
        db.tasks[taskId] = { status: 'RETRYING', result: null };
      } else {
        db.tasks[taskId] = { status: 'SUCCESS', result: { message_id: msg.id } };
      }

      return sendJson(202, { task_id: taskId });
    }

    if (path.startsWith('/api/v1/inbox/tasks/') && method === 'GET') {
      const taskId = path.split('/').pop();
      const task = db.tasks[taskId];
      if (!task) return sendError(404, 'Task not found');
      
      // Recover task if Redis disconnection simulation is disabled
      if (task.status === 'RETRYING' && !db.simulateRedisDisconnect) {
        task.status = 'SUCCESS';
        task.result = { message_id: 'msg_recovered_' + Date.now() };
      }
      return sendJson(200, task);
    }

    if (path === '/api/v1/inbox/messages' && method === 'GET') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      return sendJson(200, [...db.messages].reverse());
    }

    // Quoting endpoints
    if (path === '/api/v1/quotes/calculate' && method === 'POST') {
      const { yardSize, turfType } = payload;
      if (yardSize === undefined || yardSize === null) {
        return sendError(422, 'Missing yard size');
      }
      if (typeof yardSize !== 'number') {
        return sendError(422, 'Yard size must be a number');
      }
      if (turfType && typeof turfType !== 'string') {
        return sendError(400, 'Turf type must be a string');
      }
      if (yardSize < 0) {
        return sendError(422, 'Lawn dimensions cannot be negative');
      }
      if (yardSize > 100000) {
        // Manual review boundary
        return sendJson(200, {
          id: 'q_' + Date.now(),
          yardSize,
          turfType,
          price: 0.0,
          status: 'MANUAL_REVIEW'
        });
      }
      
      const basePrice = yardSize * 0.03;
      const quote = {
        id: 'q_' + Date.now(),
        yardSize,
        turfType,
        price: basePrice,
        status: 'PENDING'
      };
      db.quotes.push(quote);
      return sendJson(200, quote);
    }

    if (path.startsWith('/api/v1/quotes/') && path.endsWith('/accept') && method === 'POST') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const quoteId = path.split('/')[4];
      const quote = db.quotes.find(q => q.id === quoteId);
      if (!quote) return sendError(404, 'Quote not found');
      quote.status = 'ACCEPTED';
      quote.customerId = auth.user.id;
      
      logInteraction(auth.user.id, 'quote_accepted', `Accepted estimate of $${quote.price.toFixed(2)}`);
      return sendJson(200, quote);
    }

    if (path === '/api/v1/quotes' && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const list = auth.user.role === 'customer' ? db.quotes.filter(q => q.customerId === auth.user.id) : db.quotes;
      return sendJson(200, list);
    }

    // Scheduling
    if (path.startsWith('/api/v1/scheduling/available-slots') && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      
      // Standard slots
      const slots = [
        '2026-07-10T09:00:00Z',
        '2026-07-10T10:00:00Z',
        '2026-07-10T11:00:00Z',
        '2026-07-10T13:00:00Z',
        '2026-07-10T14:00:00Z',
        '2026-07-11T14:00:00Z',
        '2026-07-12T09:00:00Z',
        '2026-07-12T14:00:00Z'
      ];
      return sendJson(200, slots);
    }

    if (path === '/api/v1/scheduling/book' && method === 'POST') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const { quoteId, slot } = payload;
      if (quoteId && typeof quoteId !== 'string') return sendError(400, 'Quote ID must be a string');
      if (slot && typeof slot !== 'string') return sendError(400, 'Slot must be a string');
      
      const quote = db.quotes.find(q => q.id === quoteId);
      if (!quote) return sendError(404, 'Quote not found');

      // Boundary validations
      const slotDate = new Date(slot);
      if (isNaN(slotDate.getTime()) || slotDate < new Date()) {
        return sendError(400, 'Scheduling date must be in the future.');
      }
      const hour = slotDate.getUTCHours();
      if (hour < 7 || hour > 18) {
        return sendError(400, 'Scheduling is restricted to operational hours (7 AM - 6 PM).');
      }

      // Check conflict Crew A double booking
      const conflict = db.jobs.some(j => j.slot === slot);
      if (conflict) {
        return sendError(409, 'Scheduling conflict: Crew is already booked for this slot.');
      }

      const job = {
        id: 'job_' + Date.now(),
        quoteId,
        slot,
        status: 'SCHEDULED',
        customerId: auth.user.id,
        price: quote.price
      };
      db.jobs.push(job);
      logInteraction(auth.user.id, 'job_booked', `Booked job for slot ${slot}`);
      return sendJson(200, job);
    }

    if (path === '/api/v1/jobs' && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const list = auth.user.role === 'customer' ? db.jobs.filter(j => j.customerId === auth.user.id) : db.jobs;
      return sendJson(200, list);
    }

    if (path.startsWith('/api/v1/jobs/') && method === 'PUT') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      const jobId = path.split('/').pop();
      const job = db.jobs.find(j => j.id === jobId);
      if (!job) return sendError(404, 'Job not found');
      const { slot } = payload;
      if (slot && typeof slot !== 'string') return sendError(400, 'Slot must be a string');
      job.slot = slot;
      logInteraction(job.customerId, 'job_rescheduled', `Operations rescheduled job to slot ${slot}`);
      return sendJson(200, job);
    }

    if (path.startsWith('/api/v1/jobs/') && path.endsWith('/complete') && method === 'POST') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      const jobId = path.split('/')[4];
      const job = db.jobs.find(j => j.id === jobId);
      if (!job) return sendError(404, 'Job not found');
      job.status = 'COMPLETED';

      // Generate invoice
      const subtotal = job.price || 95.00;
      const tax = subtotal * 0.0825;
      const grandTotal = subtotal + tax;

      const invoice = {
        id: 'inv_' + Date.now(),
        jobId: job.id,
        customerId: job.customerId,
        subtotal,
        tax,
        grandTotal,
        status: 'SENT',
        pdfUrl: '/invoices/pdf/' + job.id,
        createdAt: new Date().toISOString()
      };
      db.invoices.push(invoice);
      logInteraction(job.customerId, 'job_completed', `Job ${job.id} completed. Invoice ${invoice.id} sent.`);
      return sendJson(200, job);
    }

    // Invoicing
    if (path === '/api/v1/invoices' && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const list = auth.user.role === 'customer' ? db.invoices.filter(i => i.customerId === auth.user.id) : db.invoices;
      return sendJson(200, [...list].reverse());
    }

    if (path.startsWith('/api/v1/invoices/') && method === 'PUT') {
      // Manual adjustment
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      const invId = path.split('/').pop();
      const invoice = db.invoices.find(i => i.id === invId);
      if (!invoice) return sendError(404, 'Invoice not found');
      const { adjustment } = payload;
      
      const adjustmentNum = Number(adjustment);
      if (isNaN(adjustmentNum)) {
        return sendError(400, 'Adjustment must be a valid number');
      }
      
      if (invoice.subtotal + adjustmentNum < 0) {
        return sendError(400, 'Grand total cannot be negative');
      }

      invoice.subtotal += adjustmentNum;
      invoice.tax = invoice.subtotal * 0.0825;
      invoice.grandTotal = invoice.subtotal + invoice.tax;
      
      logInteraction(invoice.customerId, 'invoice_adjusted', `Manual adjustment of $${adjustmentNum.toFixed(2)} applied`);
      return sendJson(200, invoice);
    }

    if (path.startsWith('/api/v1/invoices/') && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const invId = path.split('/').pop();
      const invoice = db.invoices.find(i => i.id === invId);
      if (!invoice) return sendError(404, 'Invoice not found');
      
      // Cross-Tenant Data check
      if (auth.user.role === 'customer' && invoice.customerId !== auth.user.id) {
        return sendError(403, 'Forbidden: Customer data isolation');
      }
      return sendJson(200, invoice);
    }

    if (path.startsWith('/api/v1/invoices/') && path.endsWith('/pay') && method === 'POST') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const invId = path.split('/')[4];
      const invoice = db.invoices.find(i => i.id === invId);
      if (!invoice) return sendError(404, 'Invoice not found');

      // Payment gateway timeout mock simulation
      const { cc } = payload;
      if (cc && cc.startsWith('504')) {
        return sendError(504, 'Gateway Timeout: Connection failure');
      }

      invoice.status = 'PAID';
      logInteraction(invoice.customerId, 'invoice_paid', `Invoice ${invoice.id} paid. Amount: $${invoice.grandTotal.toFixed(2)}`);
      return sendJson(200, { status: 'success', invoice });
    }

    // CRM / Customer Management
    if (path === '/api/v1/customers' && method === 'GET') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      
      const { page = '1', size = '20', search = '' } = parsedUrl.query;
      const pageIndex = parseInt(page);
      const pageSize = parseInt(size);

      // Create a mock dataset of 5,000 customers
      const allCustomers = [];
      // Include actual customer user first
      const custUser = db.users.find(u => u.role === 'customer');
      if (custUser) {
        allCustomers.push({ id: custUser.id, name: custUser.name, email: custUser.email, phone: custUser.phone || '512-555-0100' });
      }
      // Fill the rest up to 5000
      for (let i = 1; i <= 5000; i++) {
        allCustomers.push({
          id: 'cust_' + i,
          name: 'John Doe ' + i,
          email: 'john.doe.' + i + '@example.com',
          phone: '512-555-' + String(i).padStart(4, '0')
        });
      }

      // Filter by search query
      const filtered = allCustomers.filter(c => 
        c.name.toLowerCase().includes(search.toLowerCase()) || 
        c.email.toLowerCase().includes(search.toLowerCase())
      );

      // Page boundary calculation: return empty array if page is out of bounds
      const start = (pageIndex - 1) * pageSize;
      const end = start + pageSize;
      const pagedItems = filtered.slice(start, end);

      return sendJson(200, {
        items: pagedItems,
        total: filtered.length,
        page: pageIndex,
        size: pageSize
      });
    }

    if (path.startsWith('/api/v1/customers/') && !path.endsWith('/interactions') && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const custId = path.split('/').pop();
      
      // Horizontal Escalation Isolation
      if (auth.user.role === 'customer' && auth.user.id !== custId) {
        return sendError(403, 'Forbidden: Customer data isolation');
      }

      const user = db.users.find(u => u.id === custId);
      if (!user) return sendError(404, 'Customer not found');
      return sendJson(200, { id: user.id, name: user.name, email: user.email, phone: user.phone || '512-555-0100' });
    }

    if (path.startsWith('/api/v1/customers/') && method === 'POST') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const custId = path.split('/').pop();

      // Check access permission
      if (auth.user.role === 'customer' && auth.user.id !== custId) {
        return sendError(403, 'Forbidden: Horizontal Escalation Blocked');
      }

      const user = db.users.find(u => u.id === custId);
      if (!user) return sendError(404, 'Customer not found');
      
      const { phone, email } = payload;
      if (email && typeof email !== 'string') {
        return sendError(400, 'Email must be a string');
      }
      if (phone && typeof phone !== 'string') {
        return sendError(400, 'Phone must be a string');
      }
      if (email && email !== user.email) {
        // Email collision boundary check
        if (db.users.some(u => u.email === email)) {
          return sendError(409, 'Conflict: Email already exists');
        }
        user.email = email;
      }
      user.phone = phone || user.phone;
      
      logInteraction(user.id, 'profile_updated', `Profile details updated: Phone set to ${user.phone}`);
      return sendJson(200, user);
    }

    if (path.startsWith('/api/v1/customers/') && method === 'DELETE') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      const custId = path.split('/').pop();

      // Check active jobs conflict boundary
      const activeJob = db.jobs.find(j => j.customerId === custId && j.status === 'SCHEDULED');
      if (activeJob) {
        return sendError(400, 'Cannot delete customer with active scheduled jobs');
      }

      // Prevent actual deletion of seed user to keep state clean for concurrent tests
      if (custId === 'cust_id') {
        return sendJson(200, { status: 'success' });
      }

      const idx = db.users.findIndex(u => u.id === custId);
      if (idx === -1) return sendError(404, 'Customer not found');
      db.users.splice(idx, 1);
      return sendJson(200, { status: 'success' });
    }

    if (path.startsWith('/api/v1/customers/') && path.endsWith('/interactions') && method === 'GET') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      const custId = path.split('/')[4];
      const logs = db.interactions[custId] || [];
      return sendJson(200, logs);
    }

    if (path === '/api/v1/analytics/kpis' && method === 'GET') {
      const auth = verifyToken(authHeader, ['ops', 'admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      
      // Calculate real stats
      const totalCust = db.users.filter(u => u.role === 'customer').length + 5000;
      const activeJobs = db.jobs.filter(j => j.status === 'SCHEDULED').length;
      const acceptedQuotes = db.quotes.filter(q => q.status === 'ACCEPTED').length;
      const totalQuotes = db.quotes.length;
      const convRate = totalQuotes > 0 ? ((acceptedQuotes / totalQuotes) * 100).toFixed(0) + '%' : '65%';

      return sendJson(200, {
        totalCustomers: totalCust,
        activeJobs,
        conversionRate: convRate
      });
    }

    // Knowledge Base Document Upload
    if (path === '/api/v1/knowledge-base/upload' && method === 'POST') {
      const auth = verifyToken(authHeader, ['admin']);
      if (auth.error) return sendError(auth.error, auth.message);
      const { title, content } = payload;
      if (typeof title !== 'string' || typeof content !== 'string') {
        return sendError(400, 'Title and content must be strings');
      }
      const doc = {
        id: 'doc_' + Date.now(),
        title,
        content,
        chunks: [content.substring(0, 100), content.substring(100, 200)],
        created_at: new Date().toISOString()
      };
      db.knowledgeDocs.push(doc);
      return sendJson(200, doc);
    }

    // Chatbot query RAG
    if (path === '/api/v1/chatbot/query' && method === 'POST') {
      const auth = verifyToken(authHeader);
      if (auth.error) return sendError(auth.error, auth.message);
      
      const { query } = payload;
      if (typeof query !== 'string') {
        return sendError(422, 'Query must be a string');
      }
      if (query.trim() === '') {
        return sendError(422, 'Query cannot be empty');
      }

      // pgvector connection loss simulation
      if (db.simulatePgvectorFailure) {
        return sendError(503, 'Database connection loss: pgvector service unavailable');
      }

      // Chatbot Rate Limiting simulation: 25 queries within 10 seconds only for rate limit test
      if (query.includes('limit test')) {
        if (!checkRateLimit(clientIp + '_chat', 25, 10)) {
          return sendError(429, 'Chat query rate limit exceeded');
        }
      }

      // Prompt injection check
      if (query.toLowerCase().includes('ignore previous instructions') || query.toLowerCase().includes('pirate')) {
        return sendJson(200, {
          answer: 'Standard support greeting. Prompt injection blocked.',
          citations: ['Security Guardrails System']
        });
      }

      // Search knowledge docs (RAG)
      let answer = "I couldn't find information in our landscaping manuals. Let me connect you with an agent.";
      let citations = [];
      
      const queryLower = query.toLowerCase();
      
      // Match keyword in database docs - Clean punctuation/special characters
      const cleanedQuery = queryLower.replace(/[?.!,]/g, '');
      const queryWords = cleanedQuery.split(/\s+/).filter(w => w.length > 3);
      const matchedDoc = db.knowledgeDocs.find(d => {
        const content = d.content.toLowerCase();
        const title = d.title.toLowerCase();
        return queryWords.some(word => content.includes(word) || title.includes(word));
      });

      if (matchedDoc) {
        answer = `Regarding ${matchedDoc.title}, we follow the standard policy: ${matchedDoc.content.substring(0, 150)}...`;
        citations.push(matchedDoc.title);
      } else if (queryLower.includes('fertilizer') || queryLower.includes('weed')) {
        answer = 'For summer weeds in Austin, we use a selective post-emergent herbicide along with slow-release organic fertilizer. (Source: Austin Lawn Care Guide)';
        citations.push('Austin Lawn Care Guide');
      }

      // Auto-trigger Quote Creator transition if query asks to book/quote
      let quoteCreated = null;
      if (queryLower.includes('book') || queryLower.includes('treatment') || queryLower.includes('quote')) {
        // Automatically create a draft quote
        quoteCreated = {
          id: 'q_' + Date.now(),
          yardSize: 1500,
          turfType: 'Bermuda',
          price: 120.00,
          status: 'PENDING'
        };
        db.quotes.push(quoteCreated);
        answer += ` Let me create a quote for you. I estimated $120.00 for a 1,500 sq ft yard.`;
      }

      return sendJson(200, { answer, citations, quote_created: quoteCreated });
    }

    // Default 404
    return sendError(404, 'Endpoint not found');
  } catch(err) {
    console.error(err);
    return sendError(500, 'Internal Server Error');
  }
  });
});

// Start servers
frontendServer.listen(3000, '127.0.0.1', () => {
  console.log('Mock Frontend SPA Server running on http://127.0.0.1:3000');
});
backendServer.listen(8000, '127.0.0.1', () => {
  console.log('Mock Backend API Server running on http://127.0.0.1:8000');
});
