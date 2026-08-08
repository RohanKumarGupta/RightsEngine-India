async function run(context) {
  const { allCases = [], allComplaints = [] } = context;
  const logs = [];
  
  logs.push({ action: 'Analytics', detail: 'Aggregating stats', status: 'started' });
  
  const totalCases = allCases.length;
  let resolvedCases = 0;
  let totalDays = 0;
  const byForumMap = {};
  const byCategoryMap = {};
  
  allCases.forEach(c => {
    if (c.status === 'resolved') {
      resolvedCases++;
      if (c.resolutionDays) totalDays += c.resolutionDays;
    }
    
    const cat = c.category || 'unknown';
    byCategoryMap[cat] = (byCategoryMap[cat] || 0) + 1;
    
    const f = c.forum || 'unknown';
    byForumMap[f] = (byForumMap[f] || 0) + 1;
  });
  
  const resolutionRate = totalCases > 0 ? (resolvedCases / totalCases) * 100 : 0;
  const avgDaysToResolution = resolvedCases > 0 ? totalDays / resolvedCases : 0;
  
  const byForum = Object.entries(byForumMap).map(([forum, count]) => ({ forum, count }));
  const byCategory = Object.entries(byCategoryMap).map(([category, count]) => ({ category, count }));
  
  const escalatedCount = allCases.filter(c => c.level > 1 || c.escalated || c.forum === 'scdrc' || c.forum === 'ncdrc').length;
  const resolvedEscalatedCount = allCases.filter(c => (c.level > 1 || c.escalated || c.forum === 'scdrc' || c.forum === 'ncdrc') && c.status === 'resolved').length;
  
  let escalationEffectiveness = 0;
  if (escalatedCount > 0) {
    escalationEffectiveness = (resolvedEscalatedCount / escalatedCount) * 100;
  }

  
  logs.push({ action: 'Analytics', detail: 'Aggregation complete', status: 'completed' });
  
  return {
    result: { totalCases, resolvedCases, resolutionRate, avgDaysToResolution, byForum, byCategory, escalationEffectiveness },
    logs
  };
}

module.exports = { run };
