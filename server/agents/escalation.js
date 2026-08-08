const kb = require('../../data/knowledge-base.json');

async function run(context) {
  const { caseData, complaint, currentForum, escalationPath } = context;
  const logs = [];
  
  logs.push({ action: 'Escalation', detail: `Drafting escalation from ${currentForum}`, status: 'started' });
  
  const nextForum = escalationPath && escalationPath.length > 0 ? escalationPath[0] : null;
  let escalationDraft = '';
  let nextForumDetails = null;
  let newDeadlineDays = null;
  let reason = '';
  
  if (nextForum) {
    nextForumDetails = kb.forums[nextForum];
    reason = `Escalating to ${nextForumDetails.name} as issue remains unresolved at ${kb.forums[currentForum].name}.`;
    escalationDraft = `APPEAL / ESCALATION TO ${nextForumDetails.name}\n\nReference Original Complaint: ${complaint.id || 'N/A'}\n\nThis is an escalation of the previous complaint which was not resolved satisfactorily.\n\nOriginal Facts:\n${caseData.summary}\n\nWe request immediate redressal.`;
    newDeadlineDays = nextForumDetails.resolution_days || 30;
  } else {
    reason = 'No further escalation path defined.';
  }
  
  logs.push({ action: 'Escalation', detail: nextForum ? `Escalating to ${nextForum}` : 'No escalation possible', status: 'completed' });
  
  return {
    result: { escalationDraft, nextForum, nextForumDetails, newDeadlineDays, reason },
    logs
  };
}

module.exports = { run };
