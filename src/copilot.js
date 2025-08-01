
require('dotenv').config();
const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');

// Validate required config
function validateConfig() {
  const missing = [];
  if (!process.env.AWS_ACCESS_KEY_ID) missing.push('AWS_ACCESS_KEY_ID');
  if (!process.env.AWS_SECRET_ACCESS_KEY) missing.push('AWS_SECRET_ACCESS_KEY');
  if (!process.env.AWS_REGION) missing.push('AWS_REGION');
  if (!process.env.BEDROCK_MODEL_ID) missing.push('BEDROCK_MODEL_ID');
  if (missing.length) {
    console.error('[LogPilot] Missing required configuration:', missing.join(', '));
    process.exit(1);
  }
}
validateConfig();

const REGION = process.env.AWS_REGION;
const MODEL_ID = process.env.BEDROCK_MODEL_ID;

const bedrockClient = new BedrockRuntimeClient({ region: REGION });

async function analyzeLog(logLine) {
    const messages = [
        {
            role: 'user',
            content: `You are an expert software assistant. Analyze the following log entry (which may include an error message, stack trace, and function definitions). 
Return only a valid JSON object with these fields:
- what: a brief summary of what happened,
- why: the likely cause,
- fix: an array of actionable steps to resolve the issue.

Log context:
${logLine}`
        }
    ];
  try {
    const input = {
      modelId: MODEL_ID,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        messages,
        max_tokens: 256,
        temperature: 0.2
      })
    };
    const command = new InvokeModelCommand(input);
    const response = await bedrockClient.send(command);
    const responseBody = JSON.parse(new TextDecoder().decode(response.body));
    // Claude 3.5 returns output in responseBody.content[0].text
    let completion = '';
    if (responseBody.content && Array.isArray(responseBody.content) && responseBody.content[0].text) {
      completion = responseBody.content[0].text;
    } else if (responseBody.completion) {
      completion = responseBody.completion;
    }
    let explanation = {};
    // Try to extract JSON block from the response
    const jsonMatch = completion.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        explanation = JSON.parse(jsonMatch[0]);
      } catch {
        explanation = { what: completion, why: '', fix: '' };
      }
    } else {
      try {
        explanation = JSON.parse(completion);
      } catch {
        explanation = { what: completion, why: '', fix: '' };
      }
    }
    // Always store fix as an array of steps
    let fixArr = [];
    if (Array.isArray(explanation.fix)) {
      fixArr = explanation.fix;
    } else if (typeof explanation.fix === 'string') {
      // Split numbered or bulleted lists, or newlines
      fixArr = explanation.fix
        .split(/\n|\d+\. |• |\- /)
        .map(s => s.trim())
        .filter(Boolean);
    }
    return {
      log: logLine,
      timestamp: new Date().toISOString(),
      what: explanation.what || '',
      why: explanation.why || '',
      fix: fixArr,
      severity: /critical|fail/i.test(logLine) ? 'critical' : 'normal',
    };
  } catch (err) {
    return {
      log: logLine,
      timestamp: new Date().toISOString(),
      what: 'Error calling Bedrock: ' + err.message,
      why: '',
      fix: '',
      severity: /critical|fail/i.test(logLine) ? 'critical' : 'normal',
    };
  }
}

module.exports = { analyzeLog };
