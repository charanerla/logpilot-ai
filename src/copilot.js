require('dotenv').config();
const fs = require('fs');

const path = require('path');

// Validate required config

function validateConfig() {
  const missing = [];
  if (AI_PROVIDER === 'bedrock') {
    if (!process.env.AWS_ACCESS_KEY_ID) missing.push('AWS_ACCESS_KEY_ID');
    if (!process.env.AWS_SECRET_ACCESS_KEY) missing.push('AWS_SECRET_ACCESS_KEY');
    if (!process.env.AWS_REGION) missing.push('AWS_REGION');
    if (!process.env.BEDROCK_MODEL_ID) missing.push('BEDROCK_MODEL_ID');
  } else if (AI_PROVIDER === 'openai') {
    if (!process.env.OPENAI_API_KEY) missing.push('OPENAI_API_KEY');
    if (!process.env.OPENAI_MODEL) missing.push('OPENAI_MODEL');
  }
  if (missing.length) {
    console.error('[LogPilot] Missing required configuration:', missing.join(', '));
    process.exit(1);
  }
}

let AI_PROVIDER = 'bedrock';
try {
  // Use __dirname to resolve the installed package directory (works with or without "src" subdir)
  const pkgDir = __dirname.endsWith('src') ? path.dirname(__dirname) : __dirname;
  const aiProviderPath = path.join(pkgDir, 'ai-provider.json');
  const aiConfigRaw = fs.readFileSync(aiProviderPath, 'utf-8');
  const aiConfig = JSON.parse(aiConfigRaw);
  if (aiConfig && aiConfig.provider) {
    AI_PROVIDER = aiConfig.provider;
  }
} catch (e) {
  // Could not read ai-provider.json; defaulting to bedrock
  // If file missing or invalid, default to bedrock
}
let bedrockClient, BedrockRuntimeClient, InvokeModelCommand, openai;
try {
  validateConfig();
  if (AI_PROVIDER === 'bedrock') {
    const bedrockPath = require.resolve('@aws-sdk/client-bedrock-runtime', { paths: [__dirname] });
    ({ BedrockRuntimeClient, InvokeModelCommand } = require(bedrockPath));
    bedrockClient = new BedrockRuntimeClient({ region: process.env.AWS_REGION });
  } else if (AI_PROVIDER === 'openai') {
    try {
      openai = new (require('openai'))({ apiKey: process.env.OPENAI_API_KEY });
    } catch (e) {
      console.error('[LogPilot] Required package for openai is not installed. Please run "npm install openai"');
      process.exit(1);
    }
  }
} catch (e) {
  console.error(`[LogPilot] Required package for ${AI_PROVIDER} is not installed. Please run 'npm install ${AI_PROVIDER === 'openai' ? 'openai' : '@aws-sdk/client-bedrock-runtime'}'`);
  process.exit(1);
}



const REGION = process.env.AWS_REGION;
const MODEL_ID = process.env.BEDROCK_MODEL_ID;
const OPENAI_MODEL = process.env.OPENAI_MODEL;


async function analyzeLog(logLine) {
  const prompt = `You are an expert software assistant. Analyze the following log entry (which may include an error message, stack trace, and function definitions).\nReturn only a valid JSON object with these fields:\n- what: a brief summary of what happened,\n- why: the likely cause,\n- fix: an array of actionable steps to resolve the issue.\n\nLog context:\n${logLine}`;
  try {
    let completion = '';
    if (AI_PROVIDER === 'bedrock') {
      const messages = [
        {
          role: 'user',
          content: prompt
        }
      ];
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
      if (responseBody.content && Array.isArray(responseBody.content) && responseBody.content[0].text) {
        completion = responseBody.content[0].text;
      } else if (responseBody.completion) {
        completion = responseBody.completion;
      }
    } else if (AI_PROVIDER === 'openai') {
      const chatCompletion = await openai.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: 'user', content: prompt }
        ],
        max_tokens: 256,
        temperature: 0.2
      });
      completion = chatCompletion.choices[0].message.content;
    } else {
      throw new Error('Unsupported AI provider: ' + AI_PROVIDER);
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
      what: `Error calling ${AI_PROVIDER}: ` + err.message,
      why: '',
      fix: '',
      severity: /critical|fail/i.test(logLine) ? 'critical' : 'normal',
    };
  }
}

module.exports = { analyzeLog };
