document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  createNav();
  
  const urlParams = new URLSearchParams(window.location.search);
  const caseId = urlParams.get('id');
  if (!caseId) { window.location.href = '/index.html'; return; }
  
  let caseData = null;
  let complaint = null;
  let isEditing = false;
  
  const editor = document.getElementById('editor');
  const btnToggleEdit = document.getElementById('btnToggleEdit');
  const btnSave = document.getElementById('btnSave');
  const btnApprove = document.getElementById('btnApprove');
  const factsList = document.getElementById('factsList');
  const evidenceList = document.getElementById('evidenceList');
  
  try {
    caseData = await API.get(`/api/cases/${caseId}`);
    complaint = caseData.complaints && caseData.complaints.length > 0 ? caseData.complaints[0] : null;
    renderData();
  } catch (e) {
    Toast.show('Error loading case data', 'error');
  }
  
  function renderData() {
    if (!caseData) return;
    const facts = caseData.facts_json ? JSON.parse(caseData.facts_json) : {};
    const rights = caseData.rights_json ? JSON.parse(caseData.rights_json) : {};
    const classification = caseData.classification_json ? JSON.parse(caseData.classification_json) : {};
    
    // Facts sidebar
    factsList.innerHTML = `
      <div class="evidence-item">
        <div style="font-size:12px; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Opposing Party</div>
        <div style="font-weight:600; margin-bottom:14px;">${escapeHtml(caseData.opposing_party || '-')}</div>
        
        <div style="font-size:12px; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Incident Date</div>
        <div style="font-weight:600; margin-bottom:14px;">${caseData.incident_date ? formatDate(caseData.incident_date) : '-'}</div>
        
        <div style="font-size:12px; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Disputed Amount</div>
        <div style="font-weight:600; margin-bottom:14px;">${caseData.amount ? formatCurrency(caseData.amount) : '-'}</div>

        <div style="font-size:12px; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Forum</div>
        <div style="font-weight:600; margin-bottom:14px;">${escapeHtml(classification.forumDetails?.name || caseData.forum || '-')}</div>
      </div>
      <div class="evidence-item">
        <div style="font-size:12px; color:var(--text-muted); text-transform:uppercase; margin-bottom:4px;">Your Description</div>
        <div style="font-size:14px; line-height:1.5;">${escapeHtml(caseData.description || '')}</div>
      </div>
    `;
    
    // Evidence sidebar
    if (caseData.evidence && caseData.evidence.length) {
      evidenceList.innerHTML = caseData.evidence.map(e => `
        <div class="evidence-item" style="display:flex; align-items:center; gap:12px; cursor:pointer;" onclick="window.open('/api/evidence/${e.id}/download','_blank')">
          <div style="font-size:24px;">${(e.mime_type || '').includes('image') ? '🖼️' : '📄'}</div>
          <div>
            <div style="font-size:14px; font-weight:600;">${escapeHtml(e.original_name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${e.file_size ? (e.file_size/1024).toFixed(1) + ' KB' : ''}</div>
          </div>
        </div>
      `).join('');
    } else {
      evidenceList.innerHTML = '<p style="font-size:14px; color:var(--text-muted)">No files attached.</p>';
    }
    
    // Editor — complaint draft with segment-level transparency
    if (!complaint) {
      editor.innerHTML = '<p style="color:var(--text-muted); padding:24px; text-align:center;">No complaint draft available yet.</p>';
      btnToggleEdit.style.display = 'none';
      btnApprove.style.display = 'none';
      return;
    }
    
    // Try segment-based rendering first (reasoning transparency)
    let segments = null;
    try { segments = complaint.segments_json ? JSON.parse(complaint.segments_json) : null; } catch(e) {}
    
    if (segments && segments.length > 0) {
      // Render each segment with appropriate highlighting
      editor.innerHTML = segments.map((seg, idx) => {
        const hasRule = seg.rule_ref !== null && seg.rule_ref !== undefined;
        const hasFact = seg.fact_ref !== null && seg.fact_ref !== undefined;
        const escapedText = escapeHtml(seg.text).replace(/\n/g, '<br>');
        
        if (hasRule || hasFact) {
          const classes = ['segment-highlighted'];
          if (hasRule) classes.push('segment-rule-ref');
          if (hasFact && !hasRule) classes.push('segment-fact-ref');
          
          const tooltipParts = [];
          if (hasRule) tooltipParts.push(`📜 ${seg.rule_ref}`);
          if (hasFact) tooltipParts.push(`📋 ${seg.fact_ref}`);
          
          return `<span class="${classes.join(' ')}" data-seg-idx="${idx}" data-rule="${escapeHtml(seg.rule_ref || '')}" data-fact="${escapeHtml(seg.fact_ref || '')}">${escapedText}</span>`;
        }
        return `<span>${escapedText}</span>`;
      }).join('<br><br>');
      
      // Attach hover tooltips to highlighted segments
      document.querySelectorAll('.segment-highlighted').forEach(el => {
        el.addEventListener('mouseenter', (e) => {
          showSegmentTooltip(el, e);
        });
        el.addEventListener('mouseleave', () => {
          hideSegmentTooltip();
        });
      });
    } else {
      // Fallback: section-based highlighting
      let text = escapeHtml(complaint.drafted_text || '');
      if (rights.applicableSections) {
        rights.applicableSections.forEach(s => {
          if (s.section) {
            const escaped = s.section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const regex = new RegExp(`(${escaped})`, 'gi');
            text = text.replace(regex, `<span class="legal-highlight" data-tooltip="${escapeHtml(s.plain_language || s.topic || '')}">$1</span>`);
          }
        });
      }
      text = text.replace(/(Section \d+(?:\(\d+\))?)/g, '<span class="legal-highlight">$1</span>');
      editor.innerHTML = text.replace(/\n/g, '<br>');
      document.querySelectorAll('.legal-highlight[data-tooltip]').forEach(el => {
        createTooltip(el, el.dataset.tooltip);
      });
    }
    
    // Show cited sections badge
    if (complaint.cited_sections) {
      try {
        const sections = JSON.parse(complaint.cited_sections);
        if (sections.length > 0) {
          const citedDiv = document.createElement('div');
          citedDiv.style.cssText = 'margin-bottom:16px; display:flex; flex-wrap:wrap; gap:6px;';
          citedDiv.innerHTML = sections.map(s => 
            `<span style="background:hsl(25,85%,95%); color:var(--primary); padding:4px 10px; border-radius:20px; font-size:12px; font-weight:600;">${escapeHtml(s)}</span>`
          ).join('');
          editor.parentNode.insertBefore(citedDiv, editor);
        }
      } catch(e) {}
    }
    
    // Show/hide approve based on status
    if (['review', 'review_required', 'drafting_ready'].includes(caseData.status) || complaint.status === 'draft') {
      btnApprove.style.display = 'inline-flex';
    } else {
      btnApprove.style.display = 'none';
    }
  }
  
  // Toggle edit mode
  btnToggleEdit.onclick = () => {
    if (!complaint) return;
    isEditing = !isEditing;
    editor.contentEditable = isEditing;
    editor.classList.toggle('editable', isEditing);
    btnToggleEdit.innerText = isEditing ? 'Cancel Editing' : '✏️ Edit Draft';
    btnSave.style.display = isEditing ? 'inline-flex' : 'none';
    
    if (isEditing) {
      editor.innerHTML = escapeHtml(complaint.drafted_text || '').replace(/\n/g, '<br>');
      editor.focus();
    } else {
      renderData();
    }
  };
  
  // Save edited draft
  btnSave.onclick = async () => {
    if (!complaint) return;
    btnSave.innerText = 'Saving…';
    btnSave.disabled = true;
    
    try {
      const newText = editor.innerText;
      await API.patch(`/api/complaints/${complaint.id}`, { drafted_text: newText });
      complaint.drafted_text = newText;
      Toast.show('Draft saved successfully', 'success');
      
      isEditing = false;
      editor.contentEditable = false;
      editor.classList.remove('editable');
      btnToggleEdit.innerText = '✏️ Edit Draft';
      btnSave.style.display = 'none';
      renderData();
    } catch (e) {
      Toast.show('Failed to save: ' + e.message, 'error');
    } finally {
      btnSave.innerText = 'Save Changes';
      btnSave.disabled = false;
    }
  };
  
  // Approve & File
  btnApprove.onclick = () => {
    if (!complaint) return;
    
    const classification = caseData.classification_json ? JSON.parse(caseData.classification_json) : {};
    const forumName = classification.forumDetails?.name || caseData.forum || 'Consumer Forum';
    
    showModal('Approve & File Complaint', `
      <p style="margin-bottom:16px;">You are about to approve this complaint for filing. Please review the details:</p>
      <div style="background:var(--bg-color); border:1px solid var(--border); border-radius:var(--radius-md); padding:16px; margin-bottom:16px;">
        <div style="font-weight:600; font-size:14px; margin-bottom:10px;">Filing Details</div>
        <ul style="font-size:13px; color:var(--text-secondary); padding-left:20px; line-height:1.8;">
          <li><strong>Forum:</strong> ${escapeHtml(forumName)}</li>
          <li><strong>Opposing Party:</strong> ${escapeHtml(caseData.opposing_party || '-')}</li>
          <li><strong>Amount:</strong> ${caseData.amount ? formatCurrency(caseData.amount) : '-'}</li>
          <li><strong>Response Deadline:</strong> ${complaint.deadline_days || 30} days</li>
        </ul>
      </div>
      <p style="font-size:13px; color:var(--text-muted);">The Filing Agent will generate step-by-step instructions for submitting your complaint to the relevant portal. <strong>You always remain in control</strong> — nothing is sent without your action.</p>
    `, [
      { label: 'Cancel', onClick: hideModal },
      { label: 'Confirm & File', primary: true, onClick: async () => {
        hideModal();
        Toast.show('Filing initiated — generating instructions…', 'info');
        try {
          await API.post(`/api/complaints/${complaint.id}/approve`);
          setTimeout(() => {
            window.location.href = `/case.html?id=${caseId}`;
          }, 2000);
        } catch(e) {
          Toast.show('Error: ' + e.message, 'error');
        }
      }}
    ]);
  };
  
  // --- Segment Tooltip Helpers ---
  let activeTooltip = null;
  
  function showSegmentTooltip(el, event) {
    hideSegmentTooltip();
    const rule = el.dataset.rule;
    const fact = el.dataset.fact;
    if (!rule && !fact) return;
    
    const tooltip = document.createElement('div');
    tooltip.className = 'segment-tooltip';
    
    let html = '';
    if (rule) {
      html += `<div class="tooltip-label rule">LEGAL BASIS</div><div style="margin-bottom:${fact ? '10' : '0'}px;">📜 ${escapeHtml(rule)}</div>`;
    }
    if (fact) {
      html += `<div class="tooltip-label fact">BACKED BY</div><div>📋 ${escapeHtml(fact)}</div>`;
    }
    tooltip.innerHTML = html;
    document.body.appendChild(tooltip);
    
    // Position near the element
    const rect = el.getBoundingClientRect();
    tooltip.style.left = Math.min(rect.left, window.innerWidth - 340) + 'px';
    tooltip.style.top = (rect.bottom + window.scrollY + 8) + 'px';
    
    requestAnimationFrame(() => tooltip.classList.add('visible'));
    activeTooltip = tooltip;
  }
  
  function hideSegmentTooltip() {
    if (activeTooltip) {
      activeTooltip.remove();
      activeTooltip = null;
    }
  }
});
