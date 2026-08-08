async function run(context) {
  const { complaints = [], escalations = [] } = context;
  const logs = [];
  
  logs.push({ action: 'Deadline Tracking', detail: 'Evaluating deadlines', status: 'started' });
  
  const deadlines = [];
  const alerts = [];
  let overdueCount = 0;
  let upcomingCount = 0;
  
  const items = [...complaints, ...escalations];
  const now = new Date();
  
  items.forEach(item => {
    if (item.deadlineDate) {
      const dDate = new Date(item.deadlineDate);
      const diffTime = dDate - now;
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      let urgency = 'calm';
      if (diffDays < 0) {
        urgency = 'overdue';
        overdueCount++;
        alerts.push(`Overdue: ${item.id} missed by ${Math.abs(diffDays)} days.`);
      } else if (diffDays <= 3) {
        urgency = 'urgent';
        upcomingCount++;
        alerts.push(`Urgent: ${item.id} due in ${diffDays} days!`);
      } else if (diffDays <= 7) {
        urgency = 'warning';
        upcomingCount++;
      }
      
      deadlines.push({ id: item.id, date: item.deadlineDate, daysRemaining: diffDays, urgency });
    }
  });
  
  logs.push({ action: 'Deadline Tracking', detail: `Evaluated ${items.length} items`, status: 'completed' });
  
  return {
    result: { deadlines, alerts, overdueCount, upcomingCount },
    logs
  };
}

module.exports = { run };
