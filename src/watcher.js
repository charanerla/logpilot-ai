
const fs = require('fs');
const { analyzeLog } = require('./copilot');
const { storeIncident } = require('./store');

function watchLogs(logFile, runCmd) {
  if (logFile) {
    const { Tail } = require('tail');
    const tail = new Tail(logFile, { useWatchFile: true });
    let buffer = [];
    tail.on('line', (line) => {
      processLogLineWithStack(line, buffer);
    });
    tail.on('error', (err) => {
      console.error('Tail error:', err);
    });
    console.log(`Watching log file: ${logFile}`);
  } else if (runCmd) {
    const { spawn } = require('child_process');
    const child = spawn(runCmd, { shell: true });
    let buffer = [];
    child.stdout.on('data', (data) => data.toString().split('\n').forEach(line => processLogLineWithStack(line, buffer)));
    child.stderr.on('data', (data) => data.toString().split('\n').forEach(line => processLogLineWithStack(line, buffer)));
  }
}

// Helper to detect error and stack trace blocks
async function processLogLineWithStack(line, buffer) {
  if (isError(line)) {
    buffer.length = 0;
    buffer.push(line);
  } else if (/^\s+at\s/.test(line)) {
    buffer.push(line);
  } else if (buffer.length > 0) {
    // End of error+stack block, process it
    const errorBlock = buffer.join('\n');
    const logObj = buildStructuredLog(errorBlock);
    const context = await buildErrorContext(logObj);
    const incident = await analyzeLog(context);
    incident.log = logObj;
    storeIncident(incident);
    buffer.length = 0;
  }
}


// Build a structured log object
function buildStructuredLog(errorBlock) {
  const lines = errorBlock.split('\n');
  const message = lines[0];
  const stack = lines.slice(1).filter(l => /^\s+at\s/.test(l));
  let functionDefinitions = [];
  for (const stackLine of stack) {
    const match = stackLine.match(/at\s+(?:[\w.<anonymous>]+\s+)?\(?(.+):(\d+):(\d+)\)?/);
    if (match) {
      const filePath = match[1];
      const lineNumber = parseInt(match[2], 10);
      if (fs.existsSync(filePath)) {
        const funcDef = extractFunctionFromFile(filePath, lineNumber);
        if (funcDef) functionDefinitions.push({ file: filePath, line: lineNumber, code: funcDef });
      }
    }
  }
  return { message, stack, functionDefinitions };
}

// Build context: error + stack + function definitions (for LLM prompt)
async function buildErrorContext(logObj) {
  // Only include user code: not in node_modules, not internal/core
  const userFunctions = logObj.functionDefinitions.filter(f => {
    const file = f.file.replace(/\\/g, '/');
    return !file.includes('/node_modules/') && !file.startsWith('internal/') && !file.startsWith('node:') && !file.startsWith('module.js') && !file.startsWith('bootstrap_node.js');
  });
  return `Error: ${logObj.message}\n\nStack Trace:\n${logObj.stack.join('\n')}\n\nFunction Definitions:\n${userFunctions.map(f => `File: ${f.file} (Line ${f.line})\n${f.code}`).join('\n\n')}`;
}

// Naive function extraction (improve as needed)
function extractFunctionFromFile(filePath, lineNumber) {
  try {
    const lines = fs.readFileSync(filePath, 'utf-8').split('\n');
    let start = lineNumber - 1;
    while (start >= 0 && !lines[start].match(/function\s|=>/)) start--;
    let braceCount = 0, end = start, functionLines = [];
    for (let i = start; i < lines.length; i++) {
      const line = lines[i];
      functionLines.push(line);
      braceCount += (line.match(/{/g) || []).length;
      braceCount -= (line.match(/}/g) || []).length;
      if (braceCount === 0 && i > start) { end = i; break; }
    }
    return functionLines.join('\n');
  } catch {
    return '';
  }
}

function isError(line) {
  return /error|exception|fail|critical/i.test(line);
}

module.exports = { watchLogs };
