const EventEmitter = require('events');

class Bus extends EventEmitter {
  constructor() {
    super();
    this.history = new Map(); // caseId -> array of events
  }

  emitEvent(event, data) {
    this.emit(event, data);
    
    // If there's a caseId in data, store it in history
    if (data && data.caseId) {
      const caseId = data.caseId;
      if (!this.history.has(caseId)) {
        this.history.set(caseId, []);
      }
      const caseHistory = this.history.get(caseId);
      caseHistory.push({ event, data, timestamp: new Date().toISOString() });
      
      // Keep only the last 50 events
      if (caseHistory.length > 50) {
        caseHistory.shift();
      }
    }
  }

  emitAgentActivity(caseId, agent, action, detail, status = 'success') {
    const activityData = {
      caseId,
      agent,
      action,
      detail,
      status,
      timestamp: new Date().toISOString()
    };
    this.emitEvent('agent_activity', activityData);
  }

  getRecentEvents(caseId) {
    return this.history.get(caseId) || [];
  }
}

const bus = new Bus();
module.exports = bus;
