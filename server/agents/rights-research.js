const kb = require('../../data/knowledge-base.json');

async function run(context) {
  const { category, forum, facts } = context;
  const logs = [];
  
  logs.push({ action: 'Rights Research', detail: 'Analyzing applicable legal provisions', status: 'started' });
  
  let applicableSections = [];
  const catData = kb.categories[category];
  
  if (catData) {
    applicableSections = catData.applicable_sections.map(sId => {
      const section = kb.sections[sId];
      if (!section) return null;
      
      // Determine what user fact triggered this section
      let triggered_by = null;
      const topic = (section.topic || '').toLowerCase();
      
      if (topic.includes('consumer definition')) {
        triggered_by = facts?.opposingParty 
          ? `You purchased goods/services from ${facts.opposingParty} — this establishes your standing as a consumer.`
          : 'You are seeking redress for a purchase or service — this establishes your consumer rights.';
      } else if (topic.includes('deficiency')) {
        triggered_by = 'The issue you described suggests the service/product did not meet the promised standard.';
      } else if (topic.includes('unfair trade')) {
        triggered_by = facts?.opposingParty
          ? `${facts.opposingParty}'s refusal or mishandling of your complaint may constitute an unfair trade practice.`
          : 'The described conduct may qualify as an unfair trade practice under law.';
      } else if (topic.includes('filing') || topic.includes('complaint')) {
        triggered_by = 'This section authorizes you to file a formal complaint before the Consumer Commission.';
      } else if (topic.includes('limitation')) {
        const hasDate = facts?.incidentDate;
        triggered_by = hasDate
          ? `Your incident occurred on ${facts.incidentDate} — verify this is within the 2-year limitation window.`
          : 'Make sure your complaint is filed within 2 years of the incident.';
      } else if (topic.includes('penalty')) {
        triggered_by = 'If the company ignores a Consumer Commission order, penalties including fines and imprisonment apply.';
      } else if (topic.includes('e-commerce') || topic.includes('marketplace') || topic.includes('seller')) {
        triggered_by = facts?.opposingParty
          ? `As an e-commerce platform, ${facts.opposingParty} is bound by these rules regarding grievance redressal.`
          : 'E-commerce platforms must follow specific rules for consumer grievances.';
      } else if (topic.includes('unauthorized') || topic.includes('transaction')) {
        triggered_by = facts?.amount
          ? `The disputed amount of ₹${facts.amount} may be recoverable under this banking regulation.`
          : 'This regulation covers liability for unauthorized banking transactions.';
      } else if (topic.includes('failed transaction') || topic.includes('tat')) {
        triggered_by = 'If your transaction failed, the bank must auto-reverse it within specified timelines or pay you compensation.';
      } else if (topic.includes('rti') || topic.includes('information')) {
        triggered_by = 'This section governs your right to seek information from public authorities.';
      } else if (topic.includes('telecom') || topic.includes('grievance redressal')) {
        triggered_by = 'Your telecom provider must resolve service complaints within the mandated timeline.';
      } else if (topic.includes('appeal')) {
        triggered_by = 'If your initial complaint is rejected or ignored, this section provides the appeal mechanism.';
      } else {
        triggered_by = `This provision is applicable to ${catData.name} disputes.`;
      }
      
      return {
        id: sId,
        ...section,
        triggered_by,
        source_citation: `${section.act}, ${section.section}`
      };
    }).filter(Boolean);
  }
  
  const timelines = {};
  if (forum && kb.forums[forum]) {
    const fData = kb.forums[forum];
    if (fData.resolution_days) timelines.resolutionDays = fData.resolution_days;
    if (fData.appeal_window_days) timelines.appealWindowDays = fData.appeal_window_days;
    if (fData.acknowledgement_hours) timelines.acknowledgementHours = fData.acknowledgement_hours;
    if (fData.limitation_years) timelines.limitationYears = fData.limitation_years;
  }
  
  const rightsExplainer = applicableSections.map(s => 
    `**${s.topic} (${s.source_citation})**: ${s.plain_language}`
  ).join('\n\n');
  
  const tooltips = {};
  applicableSections.forEach(s => { tooltips[s.id] = s.plain_language; });
  
  logs.push({ action: 'Rights Research', detail: `Found ${applicableSections.length} applicable rights`, status: 'completed' });
  
  return {
    result: { applicableSections, timelines, rightsExplainer, tooltips },
    logs
  };
}

module.exports = { run };
