#!/usr/bin/env node
// Always resolve the setup script relative to this file (which is in the installed package)
const path = require('path');
require(path.join(__dirname, '..', 'scripts', 'ai-provider-setup.js'));
