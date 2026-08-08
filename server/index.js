const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const auth = require('./auth');
const upload = require('./upload');
const orchestrator = require('./orchestrator');
const bus = require('./bus');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

// === Auth Routes ===
app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'Missing fields' });
    
    const existing = db.getUserByEmail(email);
    if (existing) return res.status(400).json({ error: 'Email already in use' });
    
    const hash = auth.hashPassword(password);
    const user = db.createUser(name, email, hash);
    const sessionId = auth.createSession(user.id);
    
    res.cookie('session', sessionId, { httpOnly: true });
    delete user.password_hash;
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    const user = db.getUserByEmail(email);
    
    if (!user || !auth.verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    const sessionId = auth.createSession(user.id);
    res.cookie('session', sessionId, { httpOnly: true });
    
    delete user.password_hash;
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Google OAuth routes
app.get('/api/auth/google', (req, res) => {
  if (!auth.GOOGLE_CLIENT_ID) return res.status(500).json({ error: 'Google OAuth not configured' });
  res.redirect(auth.getGoogleAuthUrl());
});

app.get('/api/auth/google/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.redirect('/index.html?error=no_code');
    
    const googleUser = await auth.exchangeGoogleCode(code);
    
    // Find or create user
    let user = db.getUserByGoogleId(googleUser.googleId);
    if (!user) {
      user = db.getUserByEmail(googleUser.email);
      if (user) {
        // Link Google account to existing user
        db.updateUser(user.id, { google_id: googleUser.googleId, avatar_url: googleUser.avatarUrl });
      } else {
        user = db.createGoogleUser(googleUser.name, googleUser.email, googleUser.googleId, googleUser.avatarUrl);
      }
    }
    
    const sessionToken = auth.createSession(user.id);
    res.cookie('session', sessionToken, { httpOnly: true, maxAge: 30*24*60*60*1000, sameSite: 'lax' });
    res.redirect('/index.html');
  } catch(e) {
    console.error('Google OAuth error:', e);
    res.redirect('/index.html?error=oauth_failed');
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('session');
  res.json({ success: true });
});

app.get('/api/auth/me', auth.authMiddleware, (req, res) => {
  const user = { ...req.user };
  delete user.password_hash;
  res.json({ user });
});

// === Case Routes ===
app.get('/api/cases', auth.authMiddleware, (req, res) => {
  try {
    const cases = db.getCasesByUser(req.user.id);
    res.json(cases);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/cases', auth.authMiddleware, (req, res) => {
  try {
    const { title, description } = req.body;
    const newCase = db.createCase(req.user.id, title, description);
    res.json(newCase);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/cases/:id', auth.authMiddleware, (req, res) => {
  try {
    const caseId = req.params.id;
    const caseData = db.getCaseById(caseId);
    
    if (!caseData || caseData.user_id !== req.user.id) {
      return res.status(404).json({ error: 'Case not found' });
    }
    
    caseData.evidence = db.getEvidenceByCaseId(caseId);
    caseData.complaints = db.getComplaintsByCaseId(caseId);
    caseData.escalations = db.getEscalationsByCaseId(caseId);
    caseData.activities = db.getActivitiesByCaseId(caseId);
    
    res.json(caseData);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/cases/:id', auth.authMiddleware, (req, res) => {
  try {
    const caseId = req.params.id;
    const caseData = db.getCaseById(caseId);
    if (!caseData || caseData.user_id !== req.user.id) return res.status(404).json({ error: 'Not found' });
    
    const updated = db.updateCase(caseId, req.body);
    res.json(updated);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// === Intake/Pipeline Routes ===
app.post('/api/cases/:id/intake', auth.authMiddleware, async (req, res) => {
  try {
    const { userText } = req.body;
    orchestrator.runIntake(req.params.id, userText); // async, don't await
    res.json({ message: 'Intake started' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/cases/:id/draft', auth.authMiddleware, async (req, res) => {
  try {
    orchestrator.runDrafting(req.params.id);
    res.json({ message: 'Drafting started' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/complaints/:id/approve', auth.authMiddleware, async (req, res) => {
  try {
    const complaint = db.getComplaintById(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Not found' });
    orchestrator.runFiling(complaint.case_id, req.params.id);
    res.json({ message: 'Filing started' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.patch('/api/complaints/:id', auth.authMiddleware, (req, res) => {
  try {
    const updated = db.updateComplaint(req.params.id, req.body);
    res.json(updated);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/cases/:id/escalate', auth.authMiddleware, async (req, res) => {
  try {
    const caseId = req.params.id;
    const complaints = db.getComplaintsByCaseId(caseId);
    const complaintId = complaints.length > 0 ? complaints[0].id : null;
    orchestrator.runEscalation(caseId, complaintId);
    res.json({ message: 'Escalation started' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// === Evidence Routes ===
app.post('/api/cases/:id/evidence', auth.authMiddleware, upload.array('files'), (req, res) => {
  try {
    const caseId = req.params.id;
    const files = req.files;
    const results = [];
    
    for (const file of files) {
      const evidence = db.addEvidence(caseId, file.filename, file.originalname, file.mimetype, file.size);
      results.push(evidence);
    }
    
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/cases/:id/evidence', auth.authMiddleware, (req, res) => {
  try {
    const evidence = db.getEvidenceByCaseId(req.params.id);
    res.json(evidence);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/evidence/:id/download', auth.authMiddleware, (req, res) => {
  try {
    const evidence = db.getEvidenceById(req.params.id);
    if (!evidence) return res.status(404).json({ error: 'Not found' });
    
    const filePath = path.join(__dirname, '..', 'uploads', evidence.filename);
    res.download(filePath, evidence.original_name);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// === SSE Route ===
app.get('/api/cases/:id/events', auth.authMiddleware, (req, res) => {
  const caseId = req.params.id;
  
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // Send recent history
  const recentEvents = bus.getRecentEvents(caseId);
  for (const { event, data } of recentEvents) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }

  // Listener for new events
  const onAgentActivity = (data) => {
    if (data.caseId == caseId) {
      res.write(`event: agent_activity\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  };
  
  bus.on('agent_activity', onAgentActivity);
  
  req.on('close', () => {
    bus.off('agent_activity', onAgentActivity);
  });
});

// === Analytics Route ===
app.get('/api/analytics', auth.authMiddleware, async (req, res) => {
  try {
    const analytics = await orchestrator.getAnalytics();
    res.json(analytics);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// === Deadline Check Route ===
app.get('/api/deadlines/check', auth.authMiddleware, async (req, res) => {
  try {
    await orchestrator.checkDeadlines();
    res.json({ message: 'Checked deadlines' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`Nyaya Consumer Rights Copilot Backend listening on port ${PORT}`);
});
