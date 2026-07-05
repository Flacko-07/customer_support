/**
 * Test Script: Validate AI Classification Accuracy
 * 
 * Run with: node src/scripts/test-classification.js
 * Requires: Ollama running with llama3.1:8b model
 */

const http = require('http');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL || 'llama3.1:8b-instruct-q4_K_M';

const SYSTEM_PROMPT = `You are a customer support ticket analyst. Analyze the following support email and return ONLY valid JSON. Do not include any text outside the JSON object.

VALID CATEGORIES: Technical Support, Billing, Sales Inquiry, Feature Request, Bug Report, Account Access, Refund Request, General Inquiry
VALID PRIORITIES: Critical, High, Medium, Low
VALID SENTIMENTS: Positive, Neutral, Negative

PRIORITY RULES:
- Critical: Service completely down, data loss, security breach, payment failure affecting multiple users
- High: Major feature broken, billing overcharge > $100, unable to access account
- Medium: Feature not working as expected, minor billing discrepancy, general complaints
- Low: Information requests, suggestions, positive feedback, how-to questions

RESPOND WITH ONLY THIS JSON STRUCTURE:
{
  "customer_name": "string",
  "company": "string or null",
  "issue_summary": "concise 1-2 sentence summary",
  "detailed_description": "detailed description",
  "category": "exact category from list",
  "priority": "exact priority from list",
  "priority_justification": "brief reason",
  "sentiment": "exact sentiment from list",
  "product_service": "product name or null",
  "suggested_department": "department name",
  "suggested_tags": ["tag1", "tag2"],
  "confidence_score": 0.0,
  "suggested_reply": "brief professional acknowledgment",
  "language": "en"
}`;

const TEST_EMAILS = [
  {
    from: "James Mitchell <james.mitchell@techcorp.com>",
    subject: "URGENT: Entire platform is down - all 200 users affected",
    body: "This is EXTREMELY URGENT. Our entire organization cannot access your platform. All 200 employees seeing 502 Bad Gateway error.",
    expected: { category: "Technical Support", priority: "Critical", sentiment: "Negative" }
  },
  {
    from: "Sarah Chen <sarah.chen@designstudio.co>",
    subject: "Incorrect charge of $450 on our latest invoice",
    body: "We're on Professional plan at $99/month but invoice shows $450. We only added 2 users not 5. Correct total should be $199.",
    expected: { category: "Billing", priority: "High", sentiment: "Negative" }
  },
  {
    from: "Alex Rivera <alex.r@gmail.com>",
    subject: "Dashboard filters not saving properly",
    body: "Custom filters don't persist between sessions. Every time I close browser and come back, filters reset to default.",
    expected: { category: "Bug Report", priority: "Medium", sentiment: "Neutral" }
  },
  {
    from: "Priya Sharma <priya@startup.io>",
    subject: "Would love to see a dark mode option",
    body: "Love the product! One thing that would really improve the experience: dark mode. Would be a quality-of-life improvement.",
    expected: { category: "Feature Request", priority: "Low", sentiment: "Positive" }
  },
  {
    from: "Michael Brown <m.brown@logistics.com>",
    subject: "Locked out of account - MFA code not working",
    body: "Changed phone, didn't transfer authenticator. Can't log in. Need to approve time-sensitive documents today.",
    expected: { category: "Account Access", priority: "High", sentiment: "Negative" }
  },
  {
    from: "Lisa Park <lisa.park@university.edu>",
    subject: "How to export data to CSV?",
    body: "I can't figure out how to export my project data to CSV format. Is CSV export available on free plan?",
    expected: { category: "General Inquiry", priority: "Low", sentiment: "Neutral" }
  },
  {
    from: "Carlos García <carlos.garcia@empresa.es>",
    subject: "No puedo conectar la integración con Slack",
    body: "Llevo varios días intentando conectar vuestra plataforma con nuestro canal de Slack pero no funciona.",
    expected: { category: "Technical Support", priority: "Medium", sentiment: "Neutral" }
  },
  {
    from: "Test User <test@example.com>",
    subject: "help",
    body: "it doesnt work",
    expected: { category: "General Inquiry", priority: "Low", sentiment: "Neutral" }
  }
];

function callOllama(userMessage) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage }
      ],
      format: 'json',
      stream: false,
      options: { temperature: 0.1, top_p: 0.9 }
    });

    const req = http.request(`${OLLAMA_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
      timeout: 120000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const content = parsed.message?.content || data;
          resolve(JSON.parse(content));
        } catch (e) {
          reject(new Error('Failed to parse Ollama response: ' + data.substring(0, 200)));
        }
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
    req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('='.repeat(60));
  console.log('AI Ticket Classification Test Suite');
  console.log(`Model: ${MODEL}`);
  console.log(`Ollama: ${OLLAMA_URL}`);
  console.log(`Tests: ${TEST_EMAILS.length}`);
  console.log('='.repeat(60));
  
  let passed = 0;
  let failed = 0;
  const results = [];
  
  for (const test of TEST_EMAILS) {
    const userMsg = `From: ${test.from}\nSubject: ${test.subject}\n\n${test.body}`;
    
    try {
      const result = await callOllama(userMsg);
      
      const catMatch = result.category?.toLowerCase().includes(test.expected.category.toLowerCase().split(' ')[0]);
      const priMatch = result.priority === test.expected.priority;
      const senMatch = result.sentiment === test.expected.sentiment;
      
      const isPass = catMatch && priMatch && senMatch;
      if (isPass) passed++; else failed++;
      
      results.push({
        subject: test.subject.substring(0, 40) + '...',
        category: { expected: test.expected.category, got: result.category, match: catMatch ? '✅' : '❌' },
        priority: { expected: test.expected.priority, got: result.priority, match: priMatch ? '✅' : '❌' },
        sentiment: { expected: test.expected.sentiment, got: result.sentiment, match: senMatch ? '✅' : '❌' },
        confidence: result.confidence_score,
        pass: isPass ? '✅ PASS' : '❌ FAIL'
      });
      
      console.log(`\n${isPass ? '✅' : '❌'} ${test.subject}`);
      console.log(`   Category: ${result.category} (expected: ${test.expected.category}) ${catMatch ? '✅' : '❌'}`);
      console.log(`   Priority: ${result.priority} (expected: ${test.expected.priority}) ${priMatch ? '✅' : '❌'}`);
      console.log(`   Sentiment: ${result.sentiment} (expected: ${test.expected.sentiment}) ${senMatch ? '✅' : '❌'}`);
      console.log(`   Confidence: ${result.confidence_score}`);
      console.log(`   Summary: ${result.issue_summary}`);
      
    } catch (error) {
      failed++;
      results.push({
        subject: test.subject.substring(0, 40) + '...',
        error: error.message,
        pass: '❌ ERROR'
      });
      console.log(`\n❌ ${test.subject}`);
      console.log(`   ERROR: ${error.message}`);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log(`RESULTS: ${passed}/${TEST_EMAILS.length} passed (${Math.round(passed/TEST_EMAILS.length*100)}%)`);
  console.log('='.repeat(60));
}

runTests().catch(console.error);
