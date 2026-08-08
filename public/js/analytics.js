document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  createNav('analytics');
  
  // Check if Chart.js is available
  if (typeof Chart === 'undefined') {
    console.warn('Chart.js not loaded, analytics charts disabled');
    return;
  }
  
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.color = 'hsl(30, 10%, 45%)';
  
  try {
    const raw = await API.get('/api/analytics');
    const data = transformData(raw);
    renderStats(data.stats);
    renderCharts(data.charts);
    renderTable(data.recent);
  } catch (e) {
    console.error('Analytics error:', e);
    // Fallback to demo data
    const data = demoData();
    renderStats(data.stats);
    renderCharts(data.charts);
    renderTable(data.recent);
  }
  
  function transformData(raw) {
    // Transform flat API response to the format our charts expect
    const stats = {
      total: raw.totalCases || 0,
      rate: raw.resolutionRate || 0,
      avgDays: raw.avgResolutionDays || 0,
      escalations: raw.escalationEffectiveness || 0
    };
    
    const forumLabels = (raw.byForum || []).map(f => f.forum || 'Unknown');
    const forumValues = (raw.byForum || []).map(f => {
      if (f.count > 0 && f.resolved) return Math.round((f.resolved / f.count) * 100);
      return 0;
    });
    
    const catLabels = (raw.byCategory || []).map(c => c.category || 'Unknown');
    const catValues = (raw.byCategory || []).map(c => c.count || 0);
    
    // Build recent activity table from recentActivity
    const recent = (raw.recentActivity || []).slice(0, 10).map(a => ({
      date: a.created_at,
      category: a.agent || '-',
      party: a.case_title || '-',
      result: a.detail || a.action || '-',
      days: ''
    }));
    
    return {
      stats,
      charts: {
        forums: { labels: forumLabels.length ? forumLabels : ['No data'], values: forumValues.length ? forumValues : [0] },
        categories: { labels: catLabels.length ? catLabels : ['No data'], values: catValues.length ? catValues : [0] },
        trend: { labels: ['This week'], values: [stats.total] },
        escalation: { labels: ['Resolution Rate'], values: [stats.rate] }
      },
      recent: recent.length ? recent : []
    };
  }
  
  function renderStats(stats) {
    animateValue("statTotal", 0, stats.total, 1200);
    animateValue("statRate", 0, stats.rate, 1200, '%');
    animateValue("statTime", 0, stats.avgDays, 1200);
    animateValue("statEscalations", 0, stats.escalations, 1200);
  }
  
  function renderCharts(data) {
    const primary = 'hsl(25, 85%, 55%)';
    const blue = 'hsl(210, 70%, 55%)';
    const green = 'hsl(152, 60%, 42%)';
    const amber = 'hsl(38, 90%, 50%)';
    
    new Chart(document.getElementById('barChart'), {
      type: 'bar',
      data: {
        labels: data.forums.labels,
        datasets: [{ label: 'Resolution Rate (%)', data: data.forums.values, backgroundColor: primary, borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
    
    new Chart(document.getElementById('doughnutChart'), {
      type: 'doughnut',
      data: {
        labels: data.categories.labels,
        datasets: [{ data: data.categories.values, backgroundColor: [primary, blue, green, amber, '#94a3b8'], borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { position: 'right' } } }
    });
    
    new Chart(document.getElementById('lineChart'), {
      type: 'line',
      data: {
        labels: data.trend.labels,
        datasets: [{ label: 'Cases Filed', data: data.trend.values, borderColor: blue, backgroundColor: 'rgba(59, 130, 246, 0.1)', fill: true, tension: 0.4 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
    
    new Chart(document.getElementById('horizontalBarChart'), {
      type: 'bar',
      data: {
        labels: data.escalation.labels,
        datasets: [{ label: 'Success Rate', data: data.escalation.values, backgroundColor: green, borderRadius: 6 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  }
  
  function renderTable(recent) {
    const tbody = document.getElementById('activityLog');
    if (!recent.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">No activity yet. File your first complaint to see data here.</td></tr>';
      return;
    }
    tbody.innerHTML = recent.map(r => `
      <tr>
        <td>${formatDate(r.date)}</td>
        <td><span class="badge" style="background:var(--bg-color); color:var(--text-secondary); border:1px solid var(--border)">${escapeHtml(r.category)}</span></td>
        <td style="font-weight:500;">${escapeHtml(r.party)}</td>
        <td><span style="color:var(--text-secondary); font-size:13px;">${escapeHtml(r.result)}</span></td>
        <td>${r.days}</td>
      </tr>
    `).join('');
  }
  
  function animateValue(id, start, end, duration, suffix = '') {
    const obj = document.getElementById(id);
    if (!obj) return;
    if (start === end) { obj.innerHTML = end + suffix; return; }
    let startTs = null;
    const step = (timestamp) => {
      if (!startTs) startTs = timestamp;
      const progress = Math.min((timestamp - startTs) / duration, 1);
      obj.innerHTML = Math.floor(progress * (end - start) + start) + suffix;
      if (progress < 1) window.requestAnimationFrame(step);
      else obj.innerHTML = end + suffix;
    };
    window.requestAnimationFrame(step);
  }
  
  function demoData() {
    return {
      stats: { total: 0, rate: 0, avgDays: 0, escalations: 0 },
      charts: {
        forums: { labels: ['E-Commerce', 'Consumer Forum', 'Banking'], values: [0, 0, 0] },
        categories: { labels: ['E-commerce', 'Banking', 'Telecom'], values: [0, 0, 0] },
        trend: { labels: ['This week'], values: [0] },
        escalation: { labels: ['Not yet'], values: [0] }
      },
      recent: []
    };
  }
});
