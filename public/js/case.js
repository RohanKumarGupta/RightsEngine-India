document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  createNav();
  
  const urlParams = new URLSearchParams(window.location.search);
  const caseId = urlParams.get('id');
  if (!caseId) { window.location.href = '/index.html'; return; }
  
  let caseData = null;
  
  const els = {
    title: document.getElementById('caseTitle'),
    status: document.getElementById('caseStatusBadge'),
    tags: document.getElementById('caseTags'),
    desc: document.getElementById('caseDesc'),
    party: document.getElementById('caseParty'),
    amount: document.getElementById('caseAmount'),
    date: document.getElementById('caseDate'),
    ref: document.getElementById('caseRef'),
    legalChips: document.getElementById('legalChips'),
    draftSection: document.getElementById('draftSection'),
    btnReviewDraft: document.getElementById('btnReviewDraft'),
    actionText: document.getElementById('actionText'),
    btnPrimaryAction: document.getElementById('btnPrimaryAction'),
    evidenceGrid: document.getElementById('evidenceGrid'),
    timeline: document.getElementById('activityTimeline'),
    escalationSection: document.getElementById('escalationSection'),
    btnEscalate: document.getElementById('btnEscalate'),
    deadlineContainer: document.getElementById('deadlineContainer'),
    deadlineValue: document.getElementById('deadlineValue'),
    deadlineLabel: document.getElementById('deadlineLabel'),
    main: document.getElementById('mainContent')
  };
  
  try {
    caseData = await API.get(`/api/cases/${caseId}`);
    renderCase();
    renderTimeline();
    setupSSE();
    if (els.main) els.main.style.display = 'grid';
  } catch (e) {
    Toast.show('Error loading case: ' + e.message, 'error');
  }
  
  function renderCase() {
    if (!caseData) return;
    
    // Title & Status
    els.title.innerText = caseData.title || 'Consumer Complaint';
    const sInfo = getStatusInfo(caseData.status);
    els.status.className = `badge ${sInfo.cssClass}`;
    els.status.innerText = sInfo.label;
    
    // Tags + Forum name from classification
    const classification = caseData.classification_json ? JSON.parse(caseData.classification_json) : {};
    const forumName = classification.forumDetails?.name || caseData.forum || '';
    
    let tagsHtml = '';
    if (caseData.category) tagsHtml += `<span class="badge" style="background:var(--bg-color); color:var(--text-secondary); border:1px solid var(--border)">${escapeHtml(caseData.category)}</span>`;
    if (forumName) tagsHtml += `<span class="badge" style="background:var(--bg-color); color:var(--text-secondary); border:1px solid var(--border)">${escapeHtml(forumName)}</span>`;
    els.tags.innerHTML = tagsHtml;
    
    // Reasoning Transparency Panel
    const reasoningPanel = document.getElementById('reasoningPanel');
    if (classification.reasoning) {
      const r = classification.reasoning;
      reasoningPanel.style.display = 'block';
      
      // Confidence badge
      const badge = document.getElementById('confidenceBadge');
      badge.className = `confidence-badge confidence-${r.confidence.level}`;
      badge.innerText = r.confidence.level + ' confidence';
      badge.title = r.confidence.tip;
      
      // Why explanation
      document.getElementById('reasoningWhy').innerText = r.why;
      
      // Rule basis
      if (r.rule_basis) {
        document.getElementById('reasoningRule').innerHTML = `<strong>Legal Basis</strong>${escapeHtml(r.rule_basis.rule)}<br><span style="font-size:12px; color:var(--text-muted);">${escapeHtml(r.rule_basis.summary)}</span>`;
      }
      
      // Alternatives
      const altsContainer = document.getElementById('reasoningAlternatives');
      if (r.alternatives_considered && r.alternatives_considered.length > 0) {
        altsContainer.innerHTML = r.alternatives_considered.map(alt =>
          `<div class="reasoning-alternative"><div><span class="alt-forum">${escapeHtml(alt.forum)}</span> <span class="alt-reason">${escapeHtml(alt.ruled_out)}</span></div></div>`
        ).join('');
      } else {
        altsContainer.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No alternative forums were evaluated.</p>';
      }
      
      // Confidence tip
      document.getElementById('reasoningTip').innerHTML = `<span class="tip-icon">💡</span>${escapeHtml(r.confidence.tip)}`;
      
      // Toggle handler
      document.getElementById('reasoningToggle').onclick = () => {
        reasoningPanel.classList.toggle('expanded');
      };
    } else {
      reasoningPanel.style.display = 'none';
    }
    
    // Basic Info
    els.desc.innerText = caseData.description || '';
    els.party.innerText = caseData.opposing_party || '-';
    els.amount.innerText = caseData.amount ? formatCurrency(caseData.amount) : '-';
    els.date.innerText = caseData.incident_date ? formatDate(caseData.incident_date) : '-';
    
    // Extract order ref from facts
    const facts = caseData.facts_json ? JSON.parse(caseData.facts_json) : {};
    els.ref.innerText = facts.orderReference || '-';
    
    // Legal Chips from rights_json
    const rights = caseData.rights_json ? JSON.parse(caseData.rights_json) : {};
    if (rights.applicableSections && rights.applicableSections.length > 0) {
      els.legalChips.innerHTML = rights.applicableSections.map(s =>
        `<span class="legal-chip" data-tooltip="${escapeHtml(s.plain_language || '')}">${escapeHtml(s.section || s.topic || s.id)}</span>`
      ).join('');
      document.querySelectorAll('.legal-chip').forEach(el => {
        if (el.dataset.tooltip) createTooltip(el, el.dataset.tooltip);
      });
    } else {
      els.legalChips.innerHTML = '<span style="color:var(--text-muted); font-size:14px;">Analyzing applicable laws…</span>';
    }
    
    // Complaints / Draft Section
    const complaint = caseData.complaints && caseData.complaints.length > 0 ? caseData.complaints[0] : null;
    if (complaint) {
      const previewText = complaint.drafted_text.substring(0, 400) + (complaint.drafted_text.length > 400 ? '…' : '');
      els.draftSection.innerHTML = `<div style="white-space:pre-wrap; font-size:14px; line-height:1.7; max-height:240px; overflow-y:auto; padding:16px; background:var(--bg-color); border-radius:var(--radius-md);">${escapeHtml(previewText)}</div>`;
      els.btnReviewDraft.style.display = 'inline-flex';
      els.btnReviewDraft.onclick = () => window.location.href = `/preview.html?id=${caseId}`;
    } else {
      els.draftSection.innerHTML = '<p style="color:var(--text-muted); text-align:center; padding:24px 0;">Draft will appear here once generated.</p>';
    }
    
    // Evidence
    if (caseData.evidence && caseData.evidence.length > 0) {
      els.evidenceGrid.innerHTML = caseData.evidence.map(e => `
        <div class="evidence-card" onclick="window.open('/api/evidence/${e.id}/download','_blank')" style="cursor:pointer;">
          <div style="font-size:32px; margin-bottom:8px;">${(e.mime_type || '').includes('image') ? '🖼️' : '📄'}</div>
          <div style="font-size:13px; font-weight:600; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;" title="${escapeHtml(e.original_name)}">${escapeHtml(e.original_name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">${e.file_size ? (e.file_size/1024).toFixed(1) + ' KB' : ''}</div>
        </div>
      `).join('');
    } else {
      els.evidenceGrid.innerHTML = '<p style="color:var(--text-muted); font-size:14px; grid-column:1/-1;">No evidence uploaded.</p>';
    }
    
    // Action Container — contextual buttons based on status
    els.btnPrimaryAction.style.display = 'none';
    const status = caseData.status;
    
    if (['intake', 'classifying', 'researching'].includes(status)) {
      els.actionText.innerText = 'Agents are analyzing your case…';
    } else if (status === 'drafting_ready') {
      els.actionText.innerText = 'Analysis complete! Generate your complaint draft.';
      els.btnPrimaryAction.style.display = 'inline-flex';
      els.btnPrimaryAction.innerText = '✍️ Generate Complaint';
      els.btnPrimaryAction.onclick = async () => {
        els.btnPrimaryAction.disabled = true;
        els.btnPrimaryAction.innerText = 'Generating…';
        try {
          await API.post(`/api/cases/${caseId}/draft`);
          Toast.show('Drafting started — watch the agent activity panel!', 'info');
          // Reload after a delay
          setTimeout(async () => {
            caseData = await API.get(`/api/cases/${caseId}`);
            renderCase();
            renderTimeline();
          }, 6000);
        } catch(e) { Toast.show('Error: ' + e.message, 'error'); }
        els.btnPrimaryAction.disabled = false;
      };
    } else if (status === 'drafting') {
      els.actionText.innerText = 'Agents are drafting your complaint…';
    } else if (['review', 'review_required'].includes(status)) {
      els.actionText.innerText = 'Your complaint draft is ready for review.';
      els.btnPrimaryAction.style.display = 'inline-flex';
      els.btnPrimaryAction.innerText = '📝 Review & Approve';
      els.btnPrimaryAction.onclick = () => window.location.href = `/preview.html?id=${caseId}`;
    } else if (status === 'filed') {
      els.actionText.innerText = 'Complaint filed! Awaiting response.';
      // Show filing instructions if available
      if (complaint && complaint.portal_url) {
        els.actionText.innerHTML += `<br><a href="${complaint.portal_url}" target="_blank" style="color:var(--primary); font-weight:600;">Visit filing portal →</a>`;
      }
    } else if (status === 'escalated') {
      els.actionText.innerText = 'Case has been escalated to the next forum.';
    } else if (status === 'resolved') {
      els.actionText.innerText = '✅ Case resolved!';
      els.actionText.style.color = 'var(--status-green)';
    } else {
      if (els.actionText.parentNode) els.actionText.parentNode.style.display = 'none';
    }
    
    // Deadline
    if (complaint && complaint.deadline) {
      if (els.deadlineContainer) els.deadlineContainer.style.display = 'flex';
      const dInfo = getDeadlineInfo(complaint.deadline);
      if (els.deadlineValue) {
        els.deadlineValue.className = `countdown-value countdown-${dInfo.urgency}`;
        els.deadlineValue.innerText = Math.abs(dInfo.daysRemaining);
      }
      if (els.deadlineLabel) els.deadlineLabel.innerText = dInfo.label;
      
      // Show escalation option if overdue
      if (dInfo.urgency === 'overdue' && els.escalationSection) {
        els.escalationSection.style.display = 'block';
        if (els.btnEscalate) {
          els.btnEscalate.onclick = async () => {
            els.btnEscalate.disabled = true;
            els.btnEscalate.innerText = 'Escalating…';
            try {
              await API.post(`/api/cases/${caseId}/escalate`);
              Toast.show('Escalation started!', 'info');
              setTimeout(async () => {
                caseData = await API.get(`/api/cases/${caseId}`);
                renderCase();
                renderTimeline();
              }, 4000);
            } catch(e) { Toast.show('Error: ' + e.message, 'error'); }
          };
        }
      }
    }
  }
  
  function renderTimeline() {
    const activities = caseData.activities || [];
    if (!activities.length) {
      els.timeline.innerHTML = '<p style="font-size:13px; color:var(--text-muted);">No activity yet. Agents will appear here once processing starts.</p>';
      return;
    }
    
    els.timeline.innerHTML = activities.map(act => {
      let dotClass = 'status-done';
      if (act.status === 'in_progress') dotClass = 'status-progress';
      else if (act.status === 'error') dotClass = 'status-error';
      else if (act.status === 'warning') dotClass = 'status-warning';
      
      return `
        <div class="activity-item">
          <div class="activity-dot ${dotClass}"></div>
          <div style="flex:1;">
            <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:2px;">
              <span style="background:var(--primary); color:white; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:600;">${escapeHtml(act.agent)}</span>
              <span style="font-size:11px; color:var(--text-muted);">${timeAgo(act.created_at)}</span>
            </div>
            <div style="font-size:13px; color:var(--text-secondary); margin-top:4px;">${escapeHtml(act.detail || act.action)}</div>
          </div>
        </div>
      `;
    }).join('');
  }
  
  function setupSSE() {
    const es = new EventSource(`/api/cases/${caseId}/events`);
    es.addEventListener('agent_activity', (event) => {
      try {
        const data = JSON.parse(event.data);
        // Add to activities display
        if (!caseData.activities) caseData.activities = [];
        caseData.activities.push({
          agent: data.agent,
          action: data.action,
          detail: data.detail,
          status: data.status,
          created_at: data.timestamp
        });
        renderTimeline();
        
        // If pipeline completed, refresh case data
        if (data.action && data.action.includes('completed')) {
          setTimeout(async () => {
            caseData = await API.get(`/api/cases/${caseId}`);
            renderCase();
          }, 500);
        }
      } catch(e) { console.warn('SSE parse error:', e); }
    });
    
    es.onerror = () => {
      es.close();
      setTimeout(setupSSE, 5000);
    };
  }
});
