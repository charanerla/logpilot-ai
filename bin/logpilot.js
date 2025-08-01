#!/usr/bin/env node


require('dotenv').config();
const { watchLogs } = require('../src/watcher');
const { startDashboard } = require('../src/dashboard');
const { sendAlert } = require('../src/alerter');
const { storeIncident } = require('../src/store');
const fs = require('fs');
const INCIDENTS_FILE = 'incidents.json';

function cleanupIncidents() {
  if (process.env.DELETE_INCIDENTS_ON_EXIT === 'true') {
    if (fs.existsSync(INCIDENTS_FILE)) {
      try { fs.unlinkSync(INCIDENTS_FILE); } catch {}
    }
  }
}

process.on('SIGINT', () => { cleanupIncidents(); process.exit(0); });
process.on('SIGTERM', () => { cleanupIncidents(); process.exit(0); });

const yargs = require('yargs');

const argv = yargs
  .option('watch', {
    alias: 'w',
    describe: 'Path to log file to watch',
    type: 'string',
  })
  .option('run', {
    alias: 'r',
    describe: 'Command to run and intercept logs',
    type: 'string',
  })
  .option('dashboard', {
    alias: 'd',
    describe: 'Start the dashboard server',
    type: 'boolean',
  })
  .option('auto', {
    alias: 'a',
    describe: 'Start log watching and dashboard together (optionally run user app with --run)',
    type: 'boolean',
  })
  .help()
  .argv;

if (argv.auto) {
  // Prefer --watch if provided, else --run
  if (argv.watch) {
    watchLogs(argv.watch);
  } else if (argv.run) {
    watchLogs(null, argv.run);
  }
  startDashboard();
} else {
  if (argv.watch) {
    watchLogs(argv.watch);
  }
  if (argv.run) {
    watchLogs(null, argv.run);
  }
  if (argv.dashboard) {
    startDashboard();
  }
}
