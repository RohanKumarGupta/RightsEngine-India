const kb = require('../../data/knowledge-base.json');

async function run(context) {
  const { caseData, complaint, forum, evidence } = context;
  const logs = [];
  
  logs.push({ action: 'Filing Instructions', detail: `Preparing instructions for ${forum}`, status: 'started' });
  
  const forumDetails = kb.forums[forum] || {};
  const portalUrl = forumDetails.portal_url || '';
  const instructions = forumDetails.filing_instructions || ['File complaint manually.'];
  
  const requiredDocuments = ['Complaint Draft'];
  if (evidence && evidence.length > 0) requiredDocuments.push('Supporting Evidence');
  if (forum === 'dcdrc') requiredDocuments.push('Verification Affidavit');
  if (forum === 'rti') requiredDocuments.push('Application Fee Receipt');
  
  let estimatedFees = '₹0';
  if (forum === 'dcdrc') estimatedFees = '₹100-500 (based on state rules)';
  if (forum === 'rti') estimatedFees = '₹10';
  
  const prefilledData = {
    name: caseData.complainantName,
    party: caseData.opposingParty,
    amount: caseData.amount,
    summary: caseData.summary
  };
  
  logs.push({ action: 'Filing Instructions', detail: 'Generated instructions', status: 'completed' });
  
  return {
    result: { portalUrl, instructions, requiredDocuments, estimatedFees, prefilledData, manualStepsRequired: true },
    logs
  };
}

module.exports = { run };
