document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;
  createNav();
  
  let currentStep = 1;
  const totalSteps = 4;
  let caseId = null;
  let uploadedFiles = [];
  let userDescription = '';
  
  const btnNext = document.getElementById('btnNext');
  const btnBack = document.getElementById('btnBack');
  const stepsIndicators = document.querySelectorAll('.step');
  const contents = document.querySelectorAll('.step-content');
  
  function updateUI() {
    stepsIndicators.forEach(s => {
      const stepNum = parseInt(s.dataset.step);
      s.classList.remove('active', 'completed');
      if (stepNum === currentStep) s.classList.add('active');
      else if (stepNum < currentStep) s.classList.add('completed');
    });
    
    contents.forEach(c => c.classList.remove('active'));
    document.getElementById(`step${currentStep}`).classList.add('active');
    
    btnBack.style.visibility = currentStep === 1 ? 'hidden' : 'visible';
    btnNext.innerText = currentStep === totalSteps ? 'Submit Case' : 'Continue';
  }
  
  btnBack.onclick = () => {
    if (currentStep > 1) { currentStep--; updateUI(); }
  };
  
  btnNext.onclick = async () => {
    btnNext.disabled = true;
    
    try {
      if (currentStep === 1) {
        // Step 1: Capture the user's description
        userDescription = document.getElementById('issueDescription').value.trim();
        if (!userDescription) throw new Error('Please describe your issue');
        
        // Create the case in the backend
        const caseTitle = userDescription.substring(0, 80) + (userDescription.length > 80 ? '…' : '');
        const res = await API.post('/api/cases', { 
          title: caseTitle,
          description: userDescription 
        });
        caseId = res.id;
        
        currentStep++;
        updateUI();
        
        // Show loading while AI extracts facts
        document.getElementById('detailsForm').style.display = 'none';
        document.getElementById('loadingExtract').style.display = 'flex';
        
        // Trigger the intake pipeline to extract facts
        try {
          await API.post(`/api/cases/${caseId}/intake`, { userText: userDescription });
        } catch(e) { console.warn('Intake trigger:', e); }
        
        // Wait for agents to process, then load updated case
        setTimeout(async () => {
          try {
            const updated = await API.get(`/api/cases/${caseId}`);
            const facts = updated.facts_json ? JSON.parse(updated.facts_json) : {};
            
            if (facts.opposingParty) document.getElementById('opposingParty').value = facts.opposingParty;
            if (facts.incidentDate) document.getElementById('incidentDate').value = facts.incidentDate;
            if (facts.amount) document.getElementById('disputedAmount').value = facts.amount;
            if (facts.orderReference) document.getElementById('orderRef').value = facts.orderReference;
            
            // Show category detected
            if (updated.category) {
              const catBadge = document.getElementById('detectedCategory');
              if (catBadge) {
                catBadge.innerText = `Detected: ${updated.category}`;
                catBadge.style.display = 'inline-block';
              }
            }
          } catch(e) { console.warn('Could not auto-fill:', e); }
          
          document.getElementById('loadingExtract').style.display = 'none';
          document.getElementById('detailsForm').style.display = 'block';
        }, 4000);
        
      } else if (currentStep === 2) {
        // Step 2: Save the user-edited details
        const party = document.getElementById('opposingParty').value.trim();
        
        if (caseId) {
          const updates = {};
          if (party) updates.opposing_party = party;
          const dateVal = document.getElementById('incidentDate').value;
          if (dateVal) updates.incident_date = dateVal;
          const amtVal = document.getElementById('disputedAmount').value;
          if (amtVal) updates.amount = parseFloat(amtVal);
          
          await API.patch(`/api/cases/${caseId}`, updates).catch(e => console.warn('Update:', e));
        }
        
        currentStep++;
        updateUI();
        
      } else if (currentStep === 3) {
        // Step 3 → Step 4: Compile review summary
        document.getElementById('reviewDesc').innerText = userDescription;
        document.getElementById('reviewParty').innerText = document.getElementById('opposingParty').value || 'Not provided';
        document.getElementById('reviewDate').innerText = document.getElementById('incidentDate').value || 'Not provided';
        
        const amt = document.getElementById('disputedAmount').value;
        document.getElementById('reviewAmount').innerText = amt ? formatCurrency(parseFloat(amt)) : 'Not provided';
        document.getElementById('reviewFiles').innerText = `${uploadedFiles.length} file(s) attached`;
        
        currentStep++;
        updateUI();
        
      } else if (currentStep === 4) {
        // Submit — redirect to case detail page
        btnNext.innerText = 'Processing…';
        
        Toast.show('Case submitted! Our agents are analyzing your complaint…', 'success');
        setTimeout(() => {
          window.location.href = `/case.html?id=${caseId}`;
        }, 1200);
      }
    } catch (e) {
      Toast.show(e.message, 'error');
    } finally {
      btnNext.disabled = false;
    }
  };
  
  // --- File Upload ---
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');
  const fileList = document.getElementById('fileList');
  
  dropzone.onclick = () => fileInput.click();
  
  dropzone.ondragover = (e) => { e.preventDefault(); dropzone.classList.add('dragover'); };
  dropzone.ondragleave = () => dropzone.classList.remove('dragover');
  dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFiles(e.dataTransfer.files);
  };
  
  fileInput.onchange = (e) => handleFiles(e.target.files);
  
  async function handleFiles(files) {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const id = Date.now() + i;
      uploadedFiles.push({ id, file, name: file.name });
      
      const el = document.createElement('div');
      el.className = 'file-item';
      el.id = `file-${id}`;
      el.innerHTML = `
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="font-size:24px;">${file.type.includes('image') ? '🖼️' : '📄'}</div>
          <div>
            <div style="font-weight:500; font-size:14px;">${escapeHtml(file.name)}</div>
            <div style="font-size:12px; color:var(--text-muted)">${(file.size/1024/1024).toFixed(2)} MB</div>
          </div>
        </div>
        <button class="btn btn-icon btn-secondary" onclick="removeFile(${id})" style="padding:4px 8px; font-size:12px;">✕</button>
      `;
      fileList.appendChild(el);
      
      // Upload to server
      if (caseId) {
        const formData = new FormData();
        formData.append('files', file);
        try {
          await API.upload(`/api/cases/${caseId}/evidence`, formData);
        } catch(e) { console.warn('Upload error:', e); }
      }
    }
  }
  
  window.removeFile = (id) => {
    uploadedFiles = uploadedFiles.filter(f => f.id !== id);
    const el = document.getElementById(`file-${id}`);
    if (el) el.remove();
  };
  
  updateUI();
});
