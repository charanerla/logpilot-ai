require('dotenv').config();
const express = require('express');
const { getIncidents } = require('./store');

function startDashboard(port) {
  // Use env var, default to 3001
  const dashboardPort = port || parseInt(process.env.DASHBOARD_PORT, 10) || 3001;
  const app = express();
  app.get('/', (req, res) => {
    const incidents = getIncidents();
    // Render incidents with clickable file links
    function renderCodeBlock(code) {
      return `<pre style="background:#f6f8fa;padding:8px;border-radius:4px;">${code.replace(/</g, '&lt;')}</pre>`;
    }
    function fileLink(file, line) {
      // VS Code link: vscode://file/c:/path/to/file:line
      const encoded = encodeURI(`vscode://file/${file}:${line}`);
      return `<a href="${encoded}">${file}:${line}</a>`;
    }
    function renderIncident(inc) {
      let html = `<div style="border:1px solid #ccc;margin:12px 0;padding:12px;border-radius:6px;">`;
      html += `<b>What:</b> ${inc.what || ''}<br/>`;
      html += `<b>Why:</b> ${inc.why || ''}<br/>`;
      html += `<b>Fix:</b> <ul>`;
      (inc.fix || []).forEach(f => html += `<li>${f}</li>`);
      html += `</ul>`;
      // Show only the first user function definition (if any)
      if (inc.log && Array.isArray(inc.log.functionDefinitions) && inc.log.functionDefinitions.length > 0) {
        // Filter to user code (not node_modules, not internal/core)
        const userFn = inc.log.functionDefinitions.find(f => {
          const file = f.file.replace(/\\/g, '/');
          return !file.includes('/node_modules/') && !file.startsWith('internal/') && !file.startsWith('node:') && !file.startsWith('module.js') && !file.startsWith('bootstrap_node.js');
        });
        if (userFn) {
          html += `<b>Function (where error occurred):</b> ${fileLink(userFn.file, userFn.line)}${renderCodeBlock(userFn.code)}`;
        }
      }
      // Stack trace clickable links (only first line clickable)
      if (inc.log && inc.log.stack) {
        html += `<b>Stack:</b><ul>`;
        inc.log.stack.forEach((line, idx) => {
          if (idx === 0) {
            // Try to extract file:line from stack line
            const match = line.match(/(.*):(\d+):(\d+)/);
            if (match) {
              const file = match[1].replace(/^\s*at\s+/, '').replace(/[()]/g, '');
              const lineNum = match[2];
              html += `<li>${fileLink(file, lineNum)} <code>${line.replace(/</g, '&lt;')}</code></li>`;
            } else {
              html += `<li><code>${line.replace(/</g, '&lt;')}</code></li>`;
            }
          } else {
            html += `<li><code>${line.replace(/</g, '&lt;')}</code></li>`;
          }
        });
        html += `</ul>`;
      }
      html += `<b>Message:</b> ${(inc.log && inc.log.message) ? inc.log.message : ''}<br/>`;
      html += `<b>Severity:</b> ${inc.severity || ''}<br/>`;
      // Format timestamp to local readable string
      let formattedTime = '';
      if (inc.timestamp) {
        try {
          formattedTime = new Date(inc.timestamp).toLocaleString();
        } catch {
          formattedTime = inc.timestamp;
        }
      }
      html += `<b>Timestamp:</b> ${formattedTime}<br/>`;
      html += `</div>`;
      return html;
    }
    const html = `
      <h1>LogPilot Dashboard</h1>
      ${incidents.map(renderIncident).join('')}
    `;
    res.send(html);
  });
  app.listen(dashboardPort, () => {
    console.log(`logpilot-ai dashboard is running at http://localhost:${dashboardPort}`);
  });
}

module.exports = { startDashboard };
