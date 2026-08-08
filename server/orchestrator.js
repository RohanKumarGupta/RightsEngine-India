const db = require('./db');
const bus = require('./bus');

// Import all agents
const intakeAgent = require('./agents/intake');
const classifierAgent = require('./agents/classifier');
const rightsResearchAgent = require('./agents/rights-research');
const complaintDrafterAgent = require('./agents/complaint-drafter');
const evidenceOrganizerAgent = require('./agents/evidence-organizer');
const filingAgent = require('./agents/filing');
const deadlineTrackerAgent = require('./agents/deadline-tracker');
const escalationAgent = require('./agents/escalation');
const analyticsAgent = require('./agents/analytics');

const sleep = (ms = 600) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Runs the full intake pipeline: Intake → Classifier → Rights Research
 * Updates case data and emits real-time events at each step.
 */
async function runIntake(caseId, userText) {
  try {
    bus.emitAgentActivity(caseId, 'Orchestrator', 'pipeline_started', 'Starting intake pipeline');
    await sleep(400);

    // --- Step 1: Intake Agent ---
    bus.emitAgentActivity(caseId, 'Intake Agent', 'analyzing', 'Extracting facts from your description…', 'in_progress');
    db.addActivity(caseId, 'Intake Agent', 'started', 'Analyzing user input', 'in_progress');
    await sleep(800);

    const intakeResult = await intakeAgent.run({ userText, existingFacts: {} });
    const facts = intakeResult.result;

    // Update case with extracted facts
    const updateFields = {
      title: facts.title,
      category: facts.category,
      opposing_party: facts.opposingParty,
      amount: facts.amount,
      incident_date: facts.incidentDate,
      facts_json: JSON.stringify(facts),
      status: 'classifying'
    };
    db.updateCase(caseId, updateFields);

    bus.emitAgentActivity(caseId, 'Intake Agent', 'completed', `Extracted: ${facts.extractedFacts.join(', ')}`, 'success');
    db.addActivity(caseId, 'Intake Agent', 'completed', `Found: ${facts.extractedFacts.join(', ')}`, 'success');
    await sleep(500);

    // --- Step 2: Classifier Agent ---
    bus.emitAgentActivity(caseId, 'Classifier Agent', 'classifying', 'Determining the right forum for your complaint…', 'in_progress');
    db.addActivity(caseId, 'Classifier Agent', 'started', 'Classifying complaint', 'in_progress');
    await sleep(700);

    const classResult = await classifierAgent.run({
      category: facts.category,
      amount: facts.amount,
      opposingParty: facts.opposingParty,
      facts: facts.extractedFacts
    });
    const classification = classResult.result;

    // Stream classifier reasoning
    if (classification.reasoning) {
      bus.emitAgentActivity(caseId, 'Classifier Agent', 'reasoning',
        `Evaluating ${classification.reasoning.alternatives_considered.length + 1} possible forums…`, 'in_progress');
      await sleep(300);
      
      for (const alt of classification.reasoning.alternatives_considered) {
        bus.emitAgentActivity(caseId, 'Classifier Agent', 'reasoning',
          `Ruling out ${alt.forum} — ${alt.ruled_out}`, 'in_progress');
        await sleep(250);
      }
      
      bus.emitAgentActivity(caseId, 'Classifier Agent', 'reasoning',
        `✓ Selected: ${classification.reasoning.chosen_forum} (${classification.reasoning.confidence.level} confidence)`, 'success');
      await sleep(200);
    }

    db.updateCase(caseId, {
      forum: classification.forum,
      classification_json: JSON.stringify(classification),
      status: 'researching'
    });

    const forumName = classification.forumDetails ? classification.forumDetails.name : classification.forum;
    bus.emitAgentActivity(caseId, 'Classifier Agent', 'completed', `Forum: ${forumName}`, 'success');
    db.addActivity(caseId, 'Classifier Agent', 'completed', `Assigned to ${forumName}. ${classification.recommendation}`, 'success');
    await sleep(500);

    // --- Step 3: Rights Research Agent ---
    bus.emitAgentActivity(caseId, 'Rights Research Agent', 'researching', 'Looking up your legal rights and statutory timelines…', 'in_progress');
    db.addActivity(caseId, 'Rights Research Agent', 'started', 'Researching applicable laws', 'in_progress');
    await sleep(1000);

    const rightsResult = await rightsResearchAgent.run({
      category: facts.category,
      forum: classification.forum,
      facts: facts.extractedFacts
    });
    const rights = rightsResult.result;

    db.updateCase(caseId, {
      rights_json: JSON.stringify(rights),
      status: 'drafting_ready'
    });

    const sectionCount = rights.applicableSections ? rights.applicableSections.length : 0;
    bus.emitAgentActivity(caseId, 'Rights Research Agent', 'completed', `Found ${sectionCount} applicable legal provisions`, 'success');
    db.addActivity(caseId, 'Rights Research Agent', 'completed', `Identified ${sectionCount} relevant sections and statutory timelines`, 'success');

    bus.emitAgentActivity(caseId, 'Orchestrator', 'pipeline_completed', 'Intake analysis complete — ready for complaint drafting');
    db.addActivity(caseId, 'Orchestrator', 'intake_complete', 'Case analyzed, classified, and rights identified', 'success');

  } catch (error) {
    console.error('Intake pipeline error:', error);
    bus.emitAgentActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
    db.addActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
  }
}

/**
 * Runs the drafting pipeline: Evidence Organizer → Complaint Drafter
 * Creates a complaint record in the DB.
 */
async function runDrafting(caseId) {
  try {
    bus.emitAgentActivity(caseId, 'Orchestrator', 'drafting_started', 'Starting complaint drafting pipeline');
    db.updateCase(caseId, { status: 'drafting' });
    await sleep(400);

    const caseData = db.getCaseById(caseId);
    const evidenceList = db.getEvidenceByCaseId(caseId);

    // Parse stored JSON fields
    const facts = caseData.facts_json ? JSON.parse(caseData.facts_json) : {};
    const classification = caseData.classification_json ? JSON.parse(caseData.classification_json) : {};
    const rights = caseData.rights_json ? JSON.parse(caseData.rights_json) : {};

    // --- Step 1: Evidence Organizer Agent ---
    bus.emitAgentActivity(caseId, 'Evidence Organizer', 'organizing', 'Reviewing and cataloguing your uploaded evidence…', 'in_progress');
    db.addActivity(caseId, 'Evidence Organizer', 'started', 'Organizing evidence files', 'in_progress');
    await sleep(800);

    const evidenceInput = evidenceList.map(e => ({
      name: e.original_name,
      mime: e.mime_type,
      date: e.uploaded_at,
      id: e.id
    }));
    const evidenceResult = await evidenceOrganizerAgent.run({ evidence: evidenceInput });
    const organized = evidenceResult.result;

    bus.emitAgentActivity(caseId, 'Evidence Organizer', 'completed', organized.summary, 'success');
    db.addActivity(caseId, 'Evidence Organizer', 'completed', organized.summary, 'success');
    await sleep(500);

    // --- Step 2: Complaint Drafter Agent ---
    bus.emitAgentActivity(caseId, 'Complaint Drafter', 'drafting', 'Generating your formal complaint with legal citations…', 'in_progress');
    db.addActivity(caseId, 'Complaint Drafter', 'started', 'Drafting formal complaint', 'in_progress');
    await sleep(1200);

    const user = db.getUserById(caseData.user_id);
    const drafterContext = {
      caseData: {
        ...caseData,
        opposingParty: caseData.opposing_party,
        incidentDate: caseData.incident_date,
        summary: facts.summary || caseData.description,
        complainantName: user ? user.name : '[Your Name]',
        complainantAddress: '[Your Address]'
      },
      forum: caseData.forum || classification.forum || 'dcdrc',
      applicableSections: rights.applicableSections || [],
      evidence: organized.organizedEvidence || []
    };

    const draftResult = await complaintDrafterAgent.run(drafterContext);
    const draft = draftResult.result;

    // Calculate deadline days based on forum
    const forumDetails = classification.forumDetails || {};
    const deadlineDays = forumDetails.resolution_days || 30;

    // Create complaint record in DB
    const complaint = db.createComplaint(
      caseId,
      drafterContext.forum,
      draft.draftedText,
      JSON.stringify(draft.citedSections),
      deadlineDays
    );

    // After creating complaint, update with segments if available
    if (draft.segments) {
      db.updateComplaint(complaint.id, { segments_json: JSON.stringify(draft.segments) });
    }

    db.updateCase(caseId, { status: 'review' });

    bus.emitAgentActivity(caseId, 'Complaint Drafter', 'completed', `Draft ready (${draft.wordCount} words, ${draft.citedSections.length} sections cited)`, 'success');
    db.addActivity(caseId, 'Complaint Drafter', 'completed', `Generated ${draft.wordCount}-word complaint citing ${draft.citedSections.join(', ')}`, 'success');

    bus.emitAgentActivity(caseId, 'Orchestrator', 'drafting_completed', 'Complaint draft ready — please review before filing');
    db.addActivity(caseId, 'Orchestrator', 'drafting_complete', 'Complaint drafted and ready for your review', 'success');

  } catch (error) {
    console.error('Drafting pipeline error:', error);
    bus.emitAgentActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
    db.addActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
  }
}

/**
 * Runs the filing pipeline: Filing Agent
 * Updates complaint with filing instructions and portal info.
 */
async function runFiling(caseId, complaintId) {
  try {
    bus.emitAgentActivity(caseId, 'Orchestrator', 'filing_started', 'Preparing filing instructions');
    db.updateComplaint(complaintId, { status: 'approved' });
    await sleep(400);

    const caseData = db.getCaseById(caseId);
    const complaint = db.getComplaintById(complaintId);
    const evidenceList = db.getEvidenceByCaseId(caseId);
    const facts = caseData.facts_json ? JSON.parse(caseData.facts_json) : {};

    // --- Filing Agent ---
    bus.emitAgentActivity(caseId, 'Filing Agent', 'preparing', 'Generating portal instructions and pre-filled data…', 'in_progress');
    db.addActivity(caseId, 'Filing Agent', 'started', 'Preparing filing instructions', 'in_progress');
    await sleep(900);

    const user = db.getUserById(caseData.user_id);

    const filingResult = await filingAgent.run({
      caseData: {
        ...caseData,
        opposingParty: caseData.opposing_party,
        summary: facts.summary || caseData.description,
        complainantName: user ? user.name : '[Your Name]'
      },
      complaint,
      forum: complaint.forum,
      evidence: evidenceList
    });
    const filing = filingResult.result;

    // Update complaint with filing info
    db.updateComplaint(complaintId, {
      status: 'filed',
      filed_at: new Date().toISOString(),
      portal_url: filing.portalUrl,
      filing_instructions: JSON.stringify({
        instructions: filing.instructions,
        requiredDocuments: filing.requiredDocuments,
        estimatedFees: filing.estimatedFees,
        manualStepsRequired: filing.manualStepsRequired
      })
    });

    db.updateCase(caseId, { status: 'filed' });

    bus.emitAgentActivity(caseId, 'Filing Agent', 'completed', `Ready to file at ${filing.portalUrl}`, 'success');
    db.addActivity(caseId, 'Filing Agent', 'completed', `Filing instructions generated. Portal: ${filing.portalUrl}. Fee: ${filing.estimatedFees}`, 'success');

    bus.emitAgentActivity(caseId, 'Orchestrator', 'filing_completed', 'Filing instructions ready — follow the steps to submit');
    db.addActivity(caseId, 'Orchestrator', 'filing_complete', 'Complaint approved and filing instructions generated', 'success');

  } catch (error) {
    console.error('Filing pipeline error:', error);
    bus.emitAgentActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
    db.addActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
  }
}

/**
 * Runs the escalation pipeline: Escalation Agent
 * Creates an escalation record and updates the case.
 */
async function runEscalation(caseId, complaintId) {
  try {
    bus.emitAgentActivity(caseId, 'Orchestrator', 'escalation_started', 'Evaluating escalation options');
    await sleep(400);

    const caseData = db.getCaseById(caseId);
    const complaint = complaintId ? db.getComplaintById(complaintId) : null;
    const classification = caseData.classification_json ? JSON.parse(caseData.classification_json) : {};
    const facts = caseData.facts_json ? JSON.parse(caseData.facts_json) : {};
    const currentForum = caseData.forum || 'dcdrc';
    const escalationPath = classification.escalationPath || [];

    // --- Escalation Agent ---
    bus.emitAgentActivity(caseId, 'Escalation Agent', 'evaluating', 'Analyzing escalation path and drafting appeal…', 'in_progress');
    db.addActivity(caseId, 'Escalation Agent', 'started', 'Evaluating escalation options', 'in_progress');
    await sleep(1000);

    const escResult = await escalationAgent.run({
      caseData: {
        ...caseData,
        summary: facts.summary || caseData.description
      },
      complaint: complaint || { id: 'N/A' },
      currentForum,
      escalationPath
    });
    const esc = escResult.result;

    if (esc.nextForum) {
      // Determine escalation level
      const existingEscalations = db.getEscalationsByCaseId(caseId);
      const nextLevel = existingEscalations.length + 1;

      db.createEscalation(
        caseId,
        complaintId,
        nextLevel,
        esc.nextForum,
        esc.escalationDraft
      );

      db.updateCase(caseId, { status: 'escalated', forum: esc.nextForum });

      const nextForumName = esc.nextForumDetails ? esc.nextForumDetails.name : esc.nextForum;
      bus.emitAgentActivity(caseId, 'Escalation Agent', 'completed', `Escalation drafted to ${nextForumName}`, 'success');
      db.addActivity(caseId, 'Escalation Agent', 'completed', `${esc.reason}. New deadline: ${esc.newDeadlineDays} days`, 'success');
    } else {
      bus.emitAgentActivity(caseId, 'Escalation Agent', 'completed', 'No further escalation path available', 'warning');
      db.addActivity(caseId, 'Escalation Agent', 'completed', esc.reason, 'warning');
    }

    bus.emitAgentActivity(caseId, 'Orchestrator', 'escalation_completed', 'Escalation analysis complete');

  } catch (error) {
    console.error('Escalation pipeline error:', error);
    bus.emitAgentActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
    db.addActivity(caseId, 'Orchestrator', 'error', error.message, 'error');
  }
}

/**
 * Checks deadlines across all active complaints.
 * Uses the Deadline Tracker Agent.
 */
async function checkDeadlines() {
  try {
    const allComplaints = db.getAllComplaints();
    const activeComplaints = allComplaints.filter(c =>
      !['responded', 'resolved'].includes(c.status)
    );

    if (activeComplaints.length === 0) return { deadlines: [], alerts: [] };

    const result = await deadlineTrackerAgent.run({
      complaints: activeComplaints,
      escalations: []
    });

    // Log alerts for overdue cases
    for (const alert of result.result.alerts) {
      if (alert.urgency === 'overdue' || alert.urgency === 'urgent') {
        const complaint = activeComplaints.find(c => c.id === alert.complaintId);
        if (complaint) {
          bus.emitAgentActivity(complaint.case_id, 'Deadline Tracker', 'alert', alert.message, 'warning');
          db.addActivity(complaint.case_id, 'Deadline Tracker', 'deadline_alert', alert.message, 'warning');
        }
      }
    }

    return result.result;
  } catch (error) {
    console.error('Deadline check error:', error);
    return { deadlines: [], alerts: [] };
  }
}

/**
 * Runs the Analytics Agent to generate dashboard data.
 */
async function getAnalytics() {
  try {
    const dbAnalytics = db.getAnalytics();

    // Agent provides supplementary metrics like escalation effectiveness
    const result = await analyticsAgent.run({
      allCases: [],
      allComplaints: [],
      dbStats: dbAnalytics
    });

    // DB stats are authoritative; agent adds supplementary fields only
    return {
      ...dbAnalytics,
      resolutionRate: dbAnalytics.totalCases > 0
        ? Math.round((dbAnalytics.resolvedCases / dbAnalytics.totalCases) * 100)
        : 0,
      escalationEffectiveness: result.result.escalationEffectiveness || 0
    };
  } catch (error) {
    console.error('Analytics error:', error);
    return db.getAnalytics();
  }
}

module.exports = {
  runIntake,
  runDrafting,
  runFiling,
  runEscalation,
  checkDeadlines,
  getAnalytics
};
