const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db = require('./db');

const sessions = new Map();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derivedKey}`;
}

function verifyPassword(password, hash) {
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;
  const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
  return key === derivedKey;
}

function createSession(userId) {
  const sessionId = uuidv4();
  sessions.set(sessionId, userId);
  return sessionId;
}

function authMiddleware(req, res, next) {
  const sessionCookie = req.cookies.session;
  
  if (!sessionCookie || !sessions.has(sessionCookie)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const userId = sessions.get(sessionCookie);
  const user = db.getUserById(userId);
  
  if (!user) {
    sessions.delete(sessionCookie);
    return res.status(401).json({ error: 'User not found' });
  }
  
  req.user = user;
  next();
}

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/auth/google/callback';

function getGoogleAuthUrl() {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'consent'
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

function httpsPost(url, data) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = new URLSearchParams(data).toString();
    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname,
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(postData) }
    };
    const req = require('https').request(options, (res) => {
      let body = ''; res.on('data', d => body += d); res.on('end', () => resolve(JSON.parse(body)));
    });
    req.on('error', reject); req.write(postData); req.end();
  });
}

function httpsGet(url, token) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = { hostname: urlObj.hostname, path: urlObj.pathname + urlObj.search, headers: { 'Authorization': `Bearer ${token}` } };
    require('https').get(options, (res) => {
      let body = ''; res.on('data', d => body += d); res.on('end', () => resolve(JSON.parse(body)));
    }).on('error', reject);
  });
}

async function exchangeGoogleCode(code) {
  const tokenData = await httpsPost('https://oauth2.googleapis.com/token', {
    code,
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    redirect_uri: GOOGLE_REDIRECT_URI,
    grant_type: 'authorization_code'
  });
  
  if (!tokenData.access_token) throw new Error('Failed to get Google access token');
  
  const userInfo = await httpsGet(`https://www.googleapis.com/oauth2/v2/userinfo`, tokenData.access_token);
  
  return {
    email: userInfo.email,
    name: userInfo.name,
    googleId: userInfo.id,
    avatarUrl: userInfo.picture
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  authMiddleware,
  sessions,
  getGoogleAuthUrl,
  exchangeGoogleCode,
  GOOGLE_CLIENT_ID
};
