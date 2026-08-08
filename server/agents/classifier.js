const kb = require('../../data/knowledge-base.json');

async function run(context) {
  const { category, amount, opposingParty, facts } = context;
  const logs = [];
  
  logs.push({ action: 'Forum Classification', detail: 'Evaluating available forums', status: 'started' });
  
  let forum = null;
  let escalationPath = [];
  let preRequisites = [];
  let recommendation = '';
  const alternatives_considered = [];
  
  // Evaluate ALL applicable forums for this category, track reasoning
  const candidateForums = Object.entries(kb.forums).filter(([key, f]) => 
    f.applicable_categories && f.applicable_categories.includes(category)
  );
  
  // Decision logic with reasoning trail
  if (category === 'rti') {
    forum = 'rti';
    alternatives_considered.push({ forum: 'CPGRAMS', ruled_out: 'This is an information request under RTI Act, not a grievance about a government service.' });
  } else if (category === 'government') {
    forum = 'cpgrams';
    alternatives_considered.push({ forum: 'District Consumer Forum', ruled_out: 'CPGRAMS is the first step for government service grievances before approaching the Consumer Forum.' });
  } else if (category === 'banking') {
    forum = 'banking_ombudsman';
    preRequisites.push(kb.forums.banking_ombudsman.pre_requisite);
    alternatives_considered.push({ forum: 'District Consumer Forum', ruled_out: 'RBI Ombudsman is the specialized forum for banking complaints and should be tried before the Consumer Forum.' });
    alternatives_considered.push({ forum: 'National Consumer Helpline', ruled_out: 'RBI\'s dedicated CMS portal is more effective for banking disputes than a general helpline.' });
  } else if (category === 'telecom') {
    forum = 'trai';
    alternatives_considered.push({ forum: 'National Consumer Helpline', ruled_out: 'TRAI mandates a 3-day resolution window through the provider\'s own complaint centre (198) — this is faster than NCH.' });
    alternatives_considered.push({ forum: 'District Consumer Forum', ruled_out: 'The TRAI grievance process must be exhausted before approaching the Consumer Forum.' });
  } else if (category === 'ecommerce') {
    forum = 'ecommerce_grievance';
    alternatives_considered.push({ forum: 'National Consumer Helpline', ruled_out: 'E-Commerce Rules 2020 require approaching the platform\'s Grievance Officer first — NCH is the next step if they don\'t respond in 30 days.' });
    alternatives_considered.push({ forum: 'District Consumer Forum', ruled_out: 'The Grievance Officer and NCH steps haven\'t been attempted yet — the Consumer Forum is for cases where earlier steps failed.' });
  } else if (category === 'product' || amount) {
    if (amount > 20000000) {
      forum = 'ncdrc';
      alternatives_considered.push({ forum: 'State Consumer Commission', ruled_out: `The disputed amount exceeds ₹2 Crore, which is above the State Commission\'s jurisdiction.` });
    } else if (amount > 5000000) {
      forum = 'scdrc';
      alternatives_considered.push({ forum: 'District Consumer Forum', ruled_out: `The disputed amount exceeds ₹50 Lakhs, which is above the District Forum\'s pecuniary limit.` });
      alternatives_considered.push({ forum: 'National Consumer Commission', ruled_out: `The disputed amount is below ₹2 Crore, so the State Commission has jurisdiction.` });
    } else {
      forum = 'dcdrc';
      alternatives_considered.push({ forum: 'State Consumer Commission', ruled_out: `The disputed amount is within ₹50 Lakhs — the District Forum has jurisdiction.` });
    }
  }
  
  if (!forum) forum = 'dcdrc';
  
  const forumDetails = kb.forums[forum];
  escalationPath = forumDetails.escalation_path || [];
  recommendation = `File complaint at ${forumDetails.name}. ${preRequisites.length > 0 ? 'Ensure prerequisites are met: ' + preRequisites.join(', ') : ''}`;
  
  // Build reasoning object
  const whyParts = [];
  if (category) whyParts.push(`Your complaint falls under the "${kb.categories[category]?.name || category}" category`);
  if (opposingParty) whyParts.push(`against ${opposingParty}`);
  whyParts.push(`Under ${forumDetails.governing_law}, the recommended first step is to approach the ${forumDetails.name}.`);
  if (forumDetails.resolution_days) whyParts.push(`They are required to respond within ${forumDetails.resolution_days} days.`);
  
  // Calculate confidence
  let confidenceScore = 0;
  const missingFactors = [];
  if (category) confidenceScore += 30; else missingFactors.push('complaint category');
  if (opposingParty) confidenceScore += 25; else missingFactors.push('opposing party name');
  if (amount) confidenceScore += 20; else missingFactors.push('disputed amount');
  if (facts && facts.length > 0) confidenceScore += 15; else missingFactors.push('detailed facts');
  confidenceScore += 10; // base confidence from having a description
  
  let confidenceLevel = 'low';
  if (confidenceScore >= 80) confidenceLevel = 'high';
  else if (confidenceScore >= 50) confidenceLevel = 'medium';
  
  const confidenceTip = missingFactors.length > 0 
    ? `Confidence would improve with: ${missingFactors.join(', ')}.`
    : 'All key details are present — classification is well-supported.';
  
  const reasoning = {
    chosen_forum: forumDetails.name,
    why: whyParts.join(' '),
    rule_basis: {
      rule: forumDetails.governing_law,
      summary: forumDetails.description
    },
    alternatives_considered,
    confidence: {
      level: confidenceLevel,
      tip: confidenceTip
    }
  };
  
  logs.push({ action: 'Forum Classification', detail: `Selected ${forum} (${confidenceLevel} confidence)`, status: 'completed' });
  
  return {
    result: { forum, forumDetails, escalationPath, preRequisites, recommendation, reasoning },
    logs
  };
}

module.exports = { run };
