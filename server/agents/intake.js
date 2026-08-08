const kb = require('../../data/knowledge-base.json');

async function run(context) {
  const { userText, existingFacts = {} } = context;
  const logs = [];
  
  logs.push({ action: 'Intake Parsing', detail: 'Parsing user text for facts', status: 'started' });
  
  let opposingParty = existingFacts.opposingParty || null;
  const lowerText = userText.toLowerCase();
  for (const [key, comp] of Object.entries(kb.companies)) {
    if (lowerText.includes(key)) {
      opposingParty = comp.name;
      break;
    }
  }
  
  let category = existingFacts.category || null;
  for (const [catKey, catData] of Object.entries(kb.categories)) {
    for (const keyword of catData.keywords) {
      if (lowerText.includes(keyword)) {
        category = catKey;
        break;
      }
    }
    if (category) break;
  }
  
  const dateRegex = /\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4}|yesterday|last week|\d+ days ago)\b/gi;
  const dates = userText.match(dateRegex) || [];
  const incidentDate = dates.length > 0 ? dates[0] : existingFacts.incidentDate || null;
  
  const amountRegex = /(?:₹|rs\.?|inr)\s*([\d,]+)/i;
  const amountMatch = userText.match(amountRegex);
  const amount = amountMatch ? parseFloat(amountMatch[1].replace(/,/g, '')) : existingFacts.amount || null;
  
  const refRegex = /(?:order|ref|ticket|complaint)\s*(?:no\.?|number|#)?\s*([a-zA-Z0-9]+)/i;
  const refMatch = userText.match(refRegex);
  const orderReference = refMatch ? refMatch[1] : existingFacts.orderReference || null;
  
  const title = `${category ? kb.categories[category].name : 'Consumer Case'} vs ${opposingParty || 'Unknown'}`;
  
  const extractedFacts = [
    `Party: ${opposingParty}`,
    `Date: ${incidentDate}`,
    `Amount: ${amount}`,
    `Ref: ${orderReference}`
  ].filter(f => !f.includes('null'));
  
  const summary = `Complaint regarding ${category} with ${opposingParty} involving ₹${amount || 'unknown'}.`;
  
  logs.push({ action: 'Intake Parsing', detail: 'Extracted key facts', status: 'completed' });
  
  return {
    result: { title, category, opposingParty, amount, incidentDate, orderReference, extractedFacts, summary },
    logs
  };
}

module.exports = { run };
