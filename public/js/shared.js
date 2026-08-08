const API = {
  async request(url, options = {}) {
    options.credentials = 'include';
    options.headers = options.headers || {};
    
    if (options.data && !(options.data instanceof FormData)) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.data);
    } else if (options.data instanceof FormData) {
      options.body = options.data;
    }
    
    try {
      const response = await fetch(url, options);
      
      if (response.status === 401 && window.location.pathname !== '/' && window.location.pathname !== '/index.html') {
        window.location.href = '/index.html';
        return;
      }
      
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'Request failed');
      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  },
  
  get(url) { return this.request(url, { method: 'GET' }); },
  post(url, data) { return this.request(url, { method: 'POST', data }); },
  patch(url, data) { return this.request(url, { method: 'PATCH', data }); },
  upload(url, formData) { return this.request(url, { method: 'POST', data: formData }); }
};

class SSE {
  constructor(url, handlers) {
    this.url = url;
    this.handlers = handlers;
    this.connect();
  }
  
  connect() {
    this.eventSource = new EventSource(this.url, { withCredentials: true });
    
    this.eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (this.handlers.onMessage) this.handlers.onMessage(data);
      } catch (e) {
        console.error('SSE parsing error', e);
      }
    };
    
    this.eventSource.onerror = (err) => {
      console.error('SSE Error', err);
      this.eventSource.close();
      setTimeout(() => this.connect(), 5000);
    };
  }
  
  close() {
    if (this.eventSource) this.eventSource.close();
  }
}

const Toast = {
  show(message, type = 'info') {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = escapeHtml(message);
    
    container.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideIn 0.3s reverse forwards';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }
};

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    year: 'numeric', month: 'short', day: 'numeric'
  });
}

function formatCurrency(amount) {
  if (amount == null) return '';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(amount);
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + " years ago";
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + " months ago";
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + " days ago";
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + " hours ago";
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + " minutes ago";
  return Math.floor(seconds) + " seconds ago";
}

function getDeadlineInfo(deadlineStr) {
  if (!deadlineStr) return null;
  const deadline = new Date(deadlineStr);
  const now = new Date();
  const daysRemaining = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));
  
  let urgency = 'calm';
  if (daysRemaining < 0) urgency = 'overdue';
  else if (daysRemaining <= 3) urgency = 'urgent';
  else if (daysRemaining <= 7) urgency = 'warning';
  
  return { daysRemaining, urgency, label: daysRemaining < 0 ? 'Days Overdue' : 'Days Remaining' };
}

function getStatusInfo(status) {
  const map = {
    intake: { label: 'Intake', cssClass: 'status-intake' },
    classifying: { label: 'Classifying', cssClass: 'status-classifying' },
    researching: { label: 'Researching', cssClass: 'status-classifying' },
    drafting_ready: { label: 'Ready to Draft', cssClass: 'status-review' },
    drafting: { label: 'Drafting', cssClass: 'status-drafting' },
    review: { label: 'Needs Review', cssClass: 'status-review' },
    review_required: { label: 'Needs Review', cssClass: 'status-review' },
    filed: { label: 'Filed', cssClass: 'status-filed' },
    awaiting: { label: 'Awaiting Response', cssClass: 'status-awaiting' },
    escalated: { label: 'Escalated', cssClass: 'status-escalated' },
    resolved: { label: 'Resolved', cssClass: 'status-resolved' }
  };
  return map[status] || { label: status, cssClass: 'status-intake' };
}

async function checkAuth() {
  try {
    const response = await API.get('/api/auth/me');
    const user = response?.user || response;
    if (!user && window.location.pathname !== '/' && window.location.pathname !== '/index.html') {
      window.location.href = '/index.html';
    }
    return user;
  } catch (e) {
    if (window.location.pathname !== '/' && window.location.pathname !== '/index.html') {
      window.location.href = '/index.html';
    }
    return null;
  }
}

async function logout() {
  try {
    await API.post('/api/auth/logout');
    window.location.href = '/index.html';
  } catch (e) {
    Toast.show('Error logging out', 'error');
  }
}

function createNav(activePage = '') {
  const nav = document.createElement('nav');
  nav.className = 'navbar';
  nav.innerHTML = `
    <a href="/index.html" class="nav-brand">⚖️ Nyaya</a>
    <div class="nav-links">
      <a href="/index.html" class="${activePage === 'dashboard' ? 'active' : ''}">Dashboard</a>
      <a href="/analytics.html" class="${activePage === 'analytics' ? 'active' : ''}">Analytics</a>
    </div>
    <div class="nav-user" id="navUser">
      <span class="skeleton" style="width:100px; height:20px; display:inline-block"></span>
    </div>
  `;
  document.body.prepend(nav);
  
  checkAuth().then(user => {
    const navUser = document.getElementById('navUser');
    if (user && user.name) {
      navUser.innerHTML = `
        <span style="font-weight:600; font-size:14px">${escapeHtml(user.name)}</span>
        <button onclick="logout()" class="btn btn-secondary btn-sm">Logout</button>
      `;
    } else {
      navUser.innerHTML = `<a href="/index.html" class="btn btn-primary btn-sm">Login</a>`;
    }
  });
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.innerText = str;
  return div.innerHTML;
}

function showModal(title, content, actions = []) {
  let overlay = document.querySelector('.modal-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    document.body.appendChild(overlay);
  }
  
  let actionsHtml = actions.map((a, i) => 
    `<button class="btn ${a.primary ? 'btn-primary' : 'btn-secondary'}" id="modal-btn-${i}">${escapeHtml(a.label)}</button>`
  ).join('');
  
  overlay.innerHTML = `
    <div class="modal-card">
      <h3 style="margin-bottom:16px; font-size:20px">${escapeHtml(title)}</h3>
      <div style="margin-bottom:24px; color:var(--text-secondary)">${content}</div>
      <div style="display:flex; justify-content:flex-end; gap:12px">
        ${actionsHtml}
      </div>
    </div>
  `;
  
  actions.forEach((a, i) => {
    document.getElementById(`modal-btn-${i}`).onclick = () => {
      a.onClick();
    };
  });
  
  requestAnimationFrame(() => overlay.classList.add('active'));
}

function hideModal() {
  const overlay = document.querySelector('.modal-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    setTimeout(() => overlay.remove(), 300);
  }
}

function createTooltip(element, text) {
  element.style.position = 'relative';
  element.style.cursor = 'help';
  
  let tooltip;
  element.addEventListener('mouseenter', () => {
    tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    tooltip.innerText = text;
    document.body.appendChild(tooltip);
    
    const rect = element.getBoundingClientRect();
    tooltip.style.left = rect.left + (rect.width/2) - (tooltip.offsetWidth/2) + 'px';
    tooltip.style.top = rect.bottom + 8 + 'px';
  });
  
  element.addEventListener('mouseleave', () => {
    if (tooltip) tooltip.remove();
  });
}
