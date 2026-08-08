const fs = require('fs');
const path = require('path');

async function run(context) {
  const { caseData, forum, applicableSections, evidence } = context;
  const logs = [];
  
  logs.push({ action: 'Complaint Drafting', detail: `Drafting complaint for ${forum}`, status: 'started' });
  
  let templateName = 'consumer-forum.txt';
  if (forum === 'banking_ombudsman') templateName = 'banking-ombudsman.txt';
  else if (forum === 'cpgrams') templateName = 'cpgrams.txt';
  else if (forum === 'rti') templateName = 'rti.txt';
  
  const tplPath = path.join(__dirname, '../../data/templates', templateName);
  let draftedText = fs.readFileSync(tplPath, 'utf8');
  
  const sectionText = applicableSections ? applicableSections.map(s => `${s.act} - ${s.section}`).join(', ') : 'Applicable laws';
  
  // Replace all template placeholders
  const replacements = {
    '{{complainant_name}}': caseData.complainantName || '[Your Name]',
    '{{complainant_address}}': caseData.complainantAddress || '[Your Address]',
    '{{opposite_party_name}}': caseData.opposingParty || '[Opposite Party Name]',
    '{{opposite_party_address}}': caseData.opposingPartyAddress || '[Opposite Party Address]',
    '{{date}}': caseData.incidentDate || '[Date]',
    '{{amount}}': caseData.amount ? `₹${Number(caseData.amount).toLocaleString('en-IN')}` : '[Amount]',
    '{{complaint_facts}}': caseData.summary || '[Facts]',
    '{{sections_cited}}': sectionText,
    '{{relief_sought}}': caseData.reliefSought || 'Refund of the disputed amount and appropriate compensation for mental harassment and inconvenience caused',
    '{{district}}': caseData.district || '[District]',
    '{{evidence_list}}': evidence && evidence.length ? evidence.map((e, i) => `Annexure ${i+1}: ${e.name}`).join('\n') : 'As attached',
    '{{bank_name}}': caseData.bankName || '[Bank Name]',
    '{{bank_branch}}': caseData.bankBranch || '[Branch]',
    '{{account_number}}': caseData.accountNumber || '[Account Number]',
    '{{ifsc_code}}': caseData.ifscCode || '[IFSC Code]',
    '{{complaint_category}}': caseData.category || '[Category]',
    '{{department_name}}': caseData.departmentName || '[Department]',
    '{{public_authority}}': caseData.publicAuthority || '[Public Authority]',
    '{{authority_address}}': caseData.authorityAddress || '[Authority Address]',
    '{{fee_details}}': caseData.feeDetails || 'Online Payment of ₹10'
  };
  
  for (const [placeholder, value] of Object.entries(replacements)) {
    draftedText = draftedText.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), value);
  }

  const citedSections = applicableSections ? applicableSections.map(s => s.section) : [];
  const wordCount = draftedText.split(/\s+/).length;
  
  // Build segments array for clause-level transparency
  const segments = buildSegments(draftedText, applicableSections || [], caseData);
  
  logs.push({ action: 'Complaint Drafting', detail: `Template populated (${wordCount} words, ${segments.filter(s => s.rule_ref).length} rule-backed clauses)`, status: 'completed' });
  
  return {
    result: { draftedText, citedSections, format: templateName, wordCount, segments },
    logs
  };
}

/**
 * Splits the drafted text into segments and annotates each with rule_ref and fact_ref.
 * Only attaches references when genuinely applicable — null for boilerplate.
 */
function buildSegments(text, sections, caseData) {
  const paragraphs = text.split(/\n\n+/).filter(p => p.trim());
  const segments = [];
  
  for (const para of paragraphs) {
    let rule_ref = null;
    let fact_ref = null;
    
    // Check if this paragraph contains a section citation
    for (const s of sections) {
      if (s.section && para.includes(s.section)) {
        rule_ref = s.source_citation || `${s.act}, ${s.section}`;
        break;
      }
      if (s.act && para.includes(s.act)) {
        rule_ref = s.source_citation || `${s.act}, ${s.section}`;
        break;
      }
    }
    
    // Check if this paragraph references user-provided facts
    const factChecks = [
      { value: caseData.opposingParty, label: `Opposing party: ${caseData.opposingParty}` },
      { value: caseData.incidentDate, label: `Incident date: ${caseData.incidentDate}` },
      { value: caseData.amount, label: `Disputed amount: ₹${caseData.amount}` },
      { value: caseData.summary, label: 'User-described facts' }
    ];
    
    for (const fc of factChecks) {
      if (fc.value && para.includes(String(fc.value))) {
        fact_ref = fc.label;
        break;
      }
    }
    
    segments.push({ text: para.trim(), rule_ref, fact_ref });
  }
  
  return segments;
}

module.exports = { run };
