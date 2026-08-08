document.addEventListener('DOMContentLoaded', async () => {
  createNav('dashboard');
  
  let currentUser = null;
  let cases = [];
  let currentTab = 'all';
  
  const authContainer = document.getElementById('authContainer');
  const dashboardContainer = document.getElementById('dashboardContainer');
  const authForm = document.getElementById('authForm');
  const loginTab = document.getElementById('loginTab');
  const registerTab = document.getElementById('registerTab');
  const nameGroup = document.getElementById('nameGroup');
  const authSubmitBtn = document.getElementById('authSubmitBtn');
  
  let isLogin = true;
  
  try {
    const response = await API.get('/api/auth/me');
    currentUser = response?.user || response;
  } catch(e) {}
  
  if (currentUser) {
    authContainer.style.display = 'none';
    dashboardContainer.style.display = 'block';
    loadCases();
    setInterval(loadCases, 30000); // refresh every 30s
  } else {
    authContainer.style.display = 'flex';
    dashboardContainer.style.display = 'none';
  }
  
  // Auth Tabs Toggle
  loginTab.onclick = () => {
    isLogin = true;
    loginTab.classList.add('active');
    registerTab.classList.remove('active');
    nameGroup.style.display = 'none';
    authSubmitBtn.innerText = 'Login';
  };
  
  registerTab.onclick = () => {
    isLogin = false;
    registerTab.classList.add('active');
    loginTab.classList.remove('active');
    nameGroup.style.display = 'block';
    authSubmitBtn.innerText = 'Register';
    document.getElementById('nameInput').required = true;
  };
  
  // Auth Form Submit
  authForm.onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('emailInput').value;
    const password = document.getElementById('passwordInput').value;
    const name = document.getElementById('nameInput').value;
    
    authSubmitBtn.disabled = true;
    authSubmitBtn.innerText = 'Please wait...';
    
    try {
      if (isLogin) {
        await API.post('/api/auth/login', { email, password });
      } else {
        await API.post('/api/auth/register', { name, email, password });
      }
      window.location.reload();
    } catch (err) {
      Toast.show(err.message || 'Authentication failed', 'error');
      authSubmitBtn.disabled = false;
      authSubmitBtn.innerText = isLogin ? 'Login' : 'Register';
    }
  };
  
  // Filter Tabs
  const tabs = {
    'all': document.getElementById('tab-all'),
    'active': document.getElementById('tab-active'),
    'awaiting': document.getElementById('tab-awaiting'),
    'resolved': document.getElementById('tab-resolved')
  };
  
  Object.keys(tabs).forEach(tabKey => {
    tabs[tabKey].onclick = () => {
      Object.values(tabs).forEach(t => t.classList.remove('active'));
      tabs[tabKey].classList.add('active');
      currentTab = tabKey;
      renderCases();
    };
  });
  
  async function loadCases() {
    try {
      cases = await API.get('/api/cases');
      renderCases();
    } catch (e) {
      console.error('Failed to load cases', e);
      if (!cases.length) Toast.show('Could not load cases', 'error');
    }
  }
  
  function renderCases() {
    const grid = document.getElementById('casesGrid');
    const emptyState = document.getElementById('emptyState');
    
    let filtered = cases;
    if (currentTab === 'active') {
      filtered = cases.filter(c => ['intake', 'classifying', 'researching', 'drafting_ready', 'drafting', 'review', 'review_required'].includes(c.status));
    } else if (currentTab === 'awaiting') {
      filtered = cases.filter(c => ['filed', 'awaiting'].includes(c.status));
    } else if (currentTab === 'resolved') {
      filtered = cases.filter(c => c.status === 'resolved');
    }
    
    if (filtered.length === 0) {
      grid.style.display = 'none';
      emptyState.style.display = 'block';
      return;
    }
    
    grid.style.display = 'grid';
    emptyState.style.display = 'none';
    
    grid.innerHTML = filtered.map((c, i) => {
      const statusInfo = getStatusInfo(c.status);
      const delay = (i * 0.1) + 's';
      
      let nextAction = '';
      if (c.status === 'review' || c.status === 'review_required') nextAction = 'Review drafted complaint';
      else if (c.status === 'awaiting') nextAction = 'Awaiting response from opposing party';
      else if (c.status === 'drafting') nextAction = 'Agent is drafting complaint…';
      else if (c.status === 'drafting_ready') nextAction = 'Ready to generate complaint draft';
      else if (c.status === 'filed') nextAction = 'Complaint filed — awaiting response';
      else if (c.status === 'escalated') nextAction = 'Case escalated to higher forum';
      else if (c.status === 'resolved') nextAction = 'Case resolved ✓';
      else nextAction = 'Track progress in details';
      
      let deadlineHtml = '';
      if (c.deadline) {
        const dInfo = getDeadlineInfo(c.deadline);
        deadlineHtml = `
          <div style="margin-top:16px; padding-top:16px; border-top:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:13px; color:var(--text-muted); font-weight:600;">DEADLINE</span>
            <span class="countdown-${dInfo.urgency}" style="font-weight:700;">${dInfo.daysRemaining} ${dInfo.label}</span>
          </div>
        `;
      }
      
      return `
        <div class="card" style="animation-delay: ${delay}; cursor:pointer;" onclick="window.location.href='/case.html?id=${c.id}'">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
            <span class="badge ${statusInfo.cssClass}">${statusInfo.label}</span>
            <span style="font-size:12px; color:var(--text-muted)">${formatDate(c.created_at)}</span>
          </div>
          <h3 style="margin-bottom:8px; font-size:18px; color:var(--text-primary); line-height:1.3;">${escapeHtml(c.title || 'Untitled Case')}</h3>
          <div style="display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap;">
            ${c.category ? `<span style="font-size:12px; padding:2px 8px; background:var(--bg-color); border-radius:4px; color:var(--text-secondary); border:1px solid var(--border)">${escapeHtml(c.category)}</span>` : ''}
            ${c.forum ? `<span style="font-size:12px; padding:2px 8px; background:var(--bg-color); border-radius:4px; color:var(--text-secondary); border:1px solid var(--border)">${escapeHtml(c.forum)}</span>` : ''}
          </div>
          <p style="font-size:14px; color:var(--text-secondary); margin-bottom:16px; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">
            ${escapeHtml(c.description || 'No description provided')}
          </p>
          <div style="background:var(--bg-color); padding:12px; border-radius:var(--radius-sm); font-size:13px;">
            <strong>Next:</strong> ${nextAction}
          </div>
          ${deadlineHtml}
        </div>
      `;
    }).join('');
  }
});
