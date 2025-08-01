
require('dotenv').config();
const fs = require('fs');
const INCIDENTS_FILE = 'incidents.json';

// Get max file size in MB from env, default to 5MB
const MAX_MB = parseInt(process.env.INCIDENTS_MAX_MB, 10) || 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;

function storeIncident(incident) {
  let incidents = [];
  if (fs.existsSync(INCIDENTS_FILE)) {
    // Check file size before reading
    const stats = fs.statSync(INCIDENTS_FILE);
    if (stats.size > MAX_BYTES) {
      // Clear file if over limit
      fs.writeFileSync(INCIDENTS_FILE, '[]');
    }
    incidents = JSON.parse(fs.readFileSync(INCIDENTS_FILE));
  }
  incidents.push(incident);
  fs.writeFileSync(INCIDENTS_FILE, JSON.stringify(incidents, null, 2));
}

function getIncidents() {
  if (fs.existsSync(INCIDENTS_FILE)) {
    return JSON.parse(fs.readFileSync(INCIDENTS_FILE));
  }
  return [];
}

module.exports = { storeIncident, getIncidents };
