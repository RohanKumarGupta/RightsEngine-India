const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'nyaya.db');
const db = new Database(dbPath);

// Initialize Schema
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT DEFAULT '',
  google_id TEXT,
  avatar_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT,
  forum TEXT,
  status TEXT DEFAULT 'intake',
  opposing_party TEXT,
  amount REAL,
  incident_date TEXT,
  facts_json TEXT,
  rights_json TEXT,
  classification_json TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  file_type TEXT DEFAULT 'other',
  mime_type TEXT,
  file_size INTEGER,
  extracted_summary TEXT,
  uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  forum TEXT NOT NULL,
  drafted_text TEXT NOT NULL,
  cited_sections TEXT,
  filed_at DATETIME,
  deadline DATETIME,
  deadline_days INTEGER,
  status TEXT DEFAULT 'draft',
  portal_reference TEXT,
  portal_url TEXT,
  filing_instructions TEXT,
  segments_json TEXT
);

CREATE TABLE IF NOT EXISTS escalations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  complaint_id INTEGER REFERENCES complaints(id),
  level INTEGER DEFAULT 1,
  escalation_forum TEXT,
  drafted_text TEXT NOT NULL,
  approved INTEGER DEFAULT 0,
  sent_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES cases(id),
  agent TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  status TEXT DEFAULT 'success',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`);

try { db.exec("ALTER TABLE users ADD COLUMN google_id TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT"); } catch(e) {}
try { db.exec("ALTER TABLE complaints ADD COLUMN segments_json TEXT"); } catch(e) {}

module.exports = {
  createUser(name, email, passwordHash) {
    const stmt = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)');
    const info = stmt.run(name, email, passwordHash);
    return this.getUserById(info.lastInsertRowid);
  },
  
  getUserByEmail(email) {
    return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  },
  
  getUserById(id) {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  },
  
  getUserByGoogleId(googleId) {
    return db.prepare('SELECT * FROM users WHERE google_id = ?').get(googleId);
  },
  
  createGoogleUser(name, email, googleId, avatarUrl) {
    const stmt = db.prepare('INSERT INTO users (name, email, google_id, avatar_url) VALUES (?, ?, ?, ?)');
    const info = stmt.run(name, email, googleId, avatarUrl);
    return this.getUserById(info.lastInsertRowid);
  },
  
  updateUser(userId, fields) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.getUserById(userId);
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => fields[k]);
    db.prepare(`UPDATE users SET ${setClause} WHERE id = ?`).run(...values, userId);
    return this.getUserById(userId);
  },
  
  createCase(userId, title, description) {
    const stmt = db.prepare('INSERT INTO cases (user_id, title, description) VALUES (?, ?, ?)');
    const info = stmt.run(userId, title, description);
    return this.getCaseById(info.lastInsertRowid);
  },
  
  getCasesByUser(userId) {
    return db.prepare('SELECT * FROM cases WHERE user_id = ? ORDER BY updated_at DESC').all(userId);
  },
  
  getCaseById(caseId) {
    return db.prepare('SELECT * FROM cases WHERE id = ?').get(caseId);
  },
  
  updateCase(caseId, fields) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.getCaseById(caseId);
    
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = Object.values(fields);
    values.push(caseId);
    
    db.prepare(`UPDATE cases SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...values);
    return this.getCaseById(caseId);
  },
  
  addEvidence(caseId, filename, originalName, mimeType, fileSize) {
    const stmt = db.prepare('INSERT INTO evidence (case_id, filename, original_name, mime_type, file_size) VALUES (?, ?, ?, ?, ?)');
    const info = stmt.run(caseId, filename, originalName, mimeType, fileSize);
    return db.prepare('SELECT * FROM evidence WHERE id = ?').get(info.lastInsertRowid);
  },
  
  getEvidenceByCaseId(caseId) {
    return db.prepare('SELECT * FROM evidence WHERE case_id = ? ORDER BY uploaded_at DESC').all(caseId);
  },

  getEvidenceById(id) {
    return db.prepare('SELECT * FROM evidence WHERE id = ?').get(id);
  },
  
  createComplaint(caseId, forum, draftedText, citedSections, deadlineDays, segmentsJson) {
    const deadline = new Date();
    deadline.setDate(deadline.getDate() + (deadlineDays || 30));
    const deadlineStr = deadline.toISOString().slice(0, 19).replace('T', ' ');
    const stmt = db.prepare('INSERT INTO complaints (case_id, forum, drafted_text, cited_sections, deadline_days, deadline, segments_json) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const info = stmt.run(caseId, forum, draftedText, citedSections, deadlineDays, deadlineStr, segmentsJson);
    return this.getComplaintById(info.lastInsertRowid);
  },
  
  getComplaintsByCaseId(caseId) {
    return db.prepare('SELECT * FROM complaints WHERE case_id = ? ORDER BY id DESC').all(caseId);
  },
  
  getComplaintById(id) {
    return db.prepare('SELECT * FROM complaints WHERE id = ?').get(id);
  },
  
  updateComplaint(id, fields) {
    const keys = Object.keys(fields);
    if (keys.length === 0) return this.getComplaintById(id);
    
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = Object.values(fields);
    values.push(id);
    
    db.prepare(`UPDATE complaints SET ${setClause} WHERE id = ?`).run(...values);
    return this.getComplaintById(id);
  },
  
  createEscalation(caseId, complaintId, level, forum, draftedText) {
    const stmt = db.prepare('INSERT INTO escalations (case_id, complaint_id, level, escalation_forum, drafted_text) VALUES (?, ?, ?, ?, ?)');
    const info = stmt.run(caseId, complaintId, level, forum, draftedText);
    return db.prepare('SELECT * FROM escalations WHERE id = ?').get(info.lastInsertRowid);
  },
  
  getEscalationsByCaseId(caseId) {
    return db.prepare('SELECT * FROM escalations WHERE case_id = ? ORDER BY created_at DESC').all(caseId);
  },
  
  addActivity(caseId, agent, action, detail, status) {
    const stmt = db.prepare('INSERT INTO activity_log (case_id, agent, action, detail, status) VALUES (?, ?, ?, ?, ?)');
    const info = stmt.run(caseId, agent, action, detail, status);
    return db.prepare('SELECT * FROM activity_log WHERE id = ?').get(info.lastInsertRowid);
  },
  
  getActivitiesByCaseId(caseId) {
    return db.prepare('SELECT * FROM activity_log WHERE case_id = ? ORDER BY created_at ASC').all(caseId);
  },
  
  getAnalytics() {
    const totalCases = db.prepare('SELECT COUNT(*) as c FROM cases').get().c;
    const resolvedCases = db.prepare("SELECT COUNT(*) as c FROM cases WHERE status = 'resolved'").get().c;
    const avgRes = db.prepare("SELECT AVG(julianday(updated_at) - julianday(created_at)) as avg FROM cases WHERE status = 'resolved'").get().avg;
    
    const byForum = db.prepare(`
      SELECT forum, COUNT(*) as count, 
             SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved,
             AVG(CASE WHEN status = 'resolved' THEN julianday(updated_at) - julianday(created_at) ELSE NULL END) as avgDays
      FROM cases GROUP BY forum
    `).all();
    
    const byCategory = db.prepare('SELECT category, COUNT(*) as count FROM cases GROUP BY category').all();
    
    const recentActivity = db.prepare(`
      SELECT a.*, c.title as case_title 
      FROM activity_log a 
      JOIN cases c ON a.case_id = c.id 
      ORDER BY a.created_at DESC LIMIT 20
    `).all();
    
    return {
      totalCases,
      resolvedCases,
      avgResolutionDays: avgRes ? Math.round(avgRes) : 0,
      byForum,
      byCategory,
      recentActivity
    };
  },
  
  getAllComplaints() {
    return db.prepare(`
      SELECT cp.*, c.title as case_title, c.user_id 
      FROM complaints cp
      JOIN cases c ON cp.case_id = c.id
    `).all();
  },
  
  getOverdueComplaints() {
    return db.prepare(`
      SELECT cp.*, c.title as case_title 
      FROM complaints cp
      JOIN cases c ON cp.case_id = c.id
      WHERE cp.deadline < datetime('now') AND cp.status NOT IN ('responded', 'resolved')
    `).all();
  }
};
