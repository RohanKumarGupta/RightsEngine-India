async function run(context) {
  const { evidence = [] } = context;
  const logs = [];
  
  logs.push({ action: 'Evidence Organization', detail: 'Organizing evidence', status: 'started' });
  
  const organizedEvidence = evidence.map(e => {
    let type = 'other';
    const lowerName = (e.name || '').toLowerCase();
    const mime = (e.mime || '').toLowerCase();
    
    if (lowerName.includes('invoice') || lowerName.includes('receipt') || lowerName.includes('bill')) type = 'invoice';
    else if (lowerName.includes('screen') || mime.includes('image')) type = 'screenshot';
    else if (lowerName.includes('mail') || lowerName.includes('chat')) type = 'correspondence';
    else if (lowerName.includes('id') || lowerName.includes('aadhar') || lowerName.includes('pan')) type = 'id_proof';
    
    return { ...e, type };
  });
  
  const timeline = organizedEvidence
    .filter(e => e.date)
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .map(e => ({ date: e.date, event: `Uploaded ${e.type}: ${e.name}` }));
    
  const summary = `Organized ${organizedEvidence.length} files. Categories: ${[...new Set(organizedEvidence.map(e=>e.type))].join(', ')}`;
  const evidenceIndex = organizedEvidence.reduce((acc, e, idx) => {
    acc[idx+1] = { name: e.name, type: e.type };
    return acc;
  }, {});
  
  logs.push({ action: 'Evidence Organization', detail: 'Evidence organized', status: 'completed' });
  
  return {
    result: { organizedEvidence, timeline, summary, evidenceIndex },
    logs
  };
}

module.exports = { run };
