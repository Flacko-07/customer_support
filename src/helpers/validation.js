/**
 * Validation Helpers for AI Ticket Analysis Output
 * 
 * These functions can be used standalone for testing
 * or imported into n8n Code nodes.
 */

// ============================================
// Constants
// ============================================

const VALID_CATEGORIES = [
  'Technical Support', 'Billing', 'Sales Inquiry', 'Feature Request',
  'Bug Report', 'Account Access', 'Refund Request', 'General Inquiry'
];

const VALID_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

const VALID_SENTIMENTS = ['Positive', 'Neutral', 'Negative'];

const VALID_STATUSES = [
  'Open', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed'
];

const VALID_STATUS_TRANSITIONS = {
  'Open': ['In Progress', 'Closed'],
  'In Progress': ['Waiting for Customer', 'Resolved', 'Open'],
  'Waiting for Customer': ['In Progress', 'Closed'],
  'Resolved': ['Closed', 'In Progress'],
  'Closed': ['Open']
};

// Category normalization map (handles common AI variations)
const CATEGORY_ALIASES = {
  'technical': 'Technical Support',
  'tech support': 'Technical Support',
  'tech': 'Technical Support',
  'technical issue': 'Technical Support',
  'billing': 'Billing',
  'invoice': 'Billing',
  'payment': 'Billing',
  'payment issue': 'Billing',
  'sales': 'Sales Inquiry',
  'sales inquiry': 'Sales Inquiry',
  'purchase': 'Sales Inquiry',
  'pre-sale': 'Sales Inquiry',
  'feature': 'Feature Request',
  'feature request': 'Feature Request',
  'enhancement': 'Feature Request',
  'improvement': 'Feature Request',
  'bug': 'Bug Report',
  'bug report': 'Bug Report',
  'defect': 'Bug Report',
  'defect report': 'Bug Report',
  'account': 'Account Access',
  'account access': 'Account Access',
  'login': 'Account Access',
  'access': 'Account Access',
  'authentication': 'Account Access',
  'refund': 'Refund Request',
  'refund request': 'Refund Request',
  'general': 'General Inquiry',
  'general inquiry': 'General Inquiry',
  'other': 'General Inquiry',
  'unknown': 'General Inquiry'
};

// ============================================
// Validation Functions
// ============================================

/**
 * Safely parse JSON from AI response
 * Handles: raw JSON, markdown code blocks, JSON with leading/trailing text
 */
function safeParseJSON(raw) {
  if (!raw) throw new Error('Empty response from AI');
  
  let str = raw;
  
  // If already an object, return it
  if (typeof str === 'object' && str !== null) return str;
  
  // Convert to string if needed
  str = String(str).trim();
  
  // Try direct parse first
  try {
    return JSON.parse(str);
  } catch (e) {
    // Continue to extraction attempts
  }
  
  // Try extracting from markdown code block
  const codeBlockMatch = str.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch (e) {
      // Continue
    }
  }
  
  // Try finding raw JSON object
  const braceMatch = str.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    try {
      return JSON.parse(braceMatch[0]);
    } catch (e) {
      // Continue
    }
  }
  
  // Try fixing common JSON issues
  try {
    let fixed = str
      .replace(/,\s*}/g, '}')           // Trailing commas
      .replace(/,\s*]/g, ']')           // Trailing commas in arrays
      .replace(/'/g, '"')               // Single to double quotes
      .replace(/(\w+):/g, '"$1":')     // Unquoted keys
      .replace(/:\s*undefined/g, ':null'); // undefined to null
    
    const braceFix = fixed.match(/\{[\s\S]*\}/);
    if (braceFix) return JSON.parse(braceFix[0]);
  } catch (e) {
    // Give up
  }
  
  throw new Error('Failed to parse AI response as JSON');
}

/**
 * Normalize category to valid value
 */
function normalizeCategory(raw) {
  if (!raw) return 'General Inquiry';
  const lower = String(raw).toLowerCase().trim();
  
  // Direct match
  if (VALID_CATEGORIES.some(c => c.toLowerCase() === lower)) {
    return VALID_CATEGORIES.find(c => c.toLowerCase() === lower);
  }
  
  // Alias match
  if (CATEGORY_ALIASES[lower]) return CATEGORY_ALIASES[lower];
  
  // Partial match (longest match wins)
  let bestMatch = 'General Inquiry';
  let bestLength = 0;
  for (const [alias, category] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(alias) && alias.length > bestLength) {
      bestMatch = category;
      bestLength = alias.length;
    }
  }
  
  return bestMatch;
}

/**
 * Normalize priority to valid value
 */
function normalizePriority(raw) {
  if (!raw) return 'Medium';
  const lower = String(raw).toLowerCase().trim();
  return VALID_PRIORITIES.find(p => p.toLowerCase() === lower) || 'Medium';
}

/**
 * Normalize sentiment to valid value
 */
function normalizeSentiment(raw) {
  if (!raw) return 'Neutral';
  const lower = String(raw).toLowerCase().trim();
  return VALID_SENTIMENTS.find(s => s.toLowerCase() === lower) || 'Neutral';
}

/**
 * Validate email address format
 */
function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email.trim());
}

/**
 * Clean and deduplicate tags
 */
function normalizeTags(raw) {
  if (!raw) return [];
  if (!Array.isArray(raw)) raw = [raw];
  
  return [...new Set(
    raw
      .map(t => String(t).toLowerCase().trim())
      .filter(t => t.length > 0 && t.length < 50 && /^[a-z0-9\s\-_]+$/.test(t))
      .slice(0, 10) // Max 10 tags
  )];
}

/**
 * Validate and clamp confidence score
 */
function normalizeConfidence(raw) {
  const val = parseFloat(raw);
  if (isNaN(val)) return 0.0;
  return Math.max(0.0, Math.min(1.0, val));
}

/**
 * Validate status transition
 */
function isValidTransition(currentStatus, newStatus) {
  if (!VALID_STATUSES.includes(newStatus)) return false;
  if (!currentStatus) return true; // No current status, any is valid
  const allowed = VALID_STATUS_TRANSITIONS[currentStatus] || [];
  return allowed.includes(newStatus);
}

/**
 * Full validation of AI response
 * Returns { valid, data, errors, warnings }
 */
function validateAIResponse(raw, emailContext = {}) {
  const errors = [];
  const warnings = [];
  let data;
  
  // Parse JSON
  try {
    data = safeParseJSON(raw);
  } catch (e) {
    return { valid: false, data: null, errors: [`JSON parse failed: ${e.message}`], warnings: [] };
  }
  
  // Validate and normalize each field
  data.customer_name = (data.customer_name || emailContext.senderName || 'Unknown').trim().substring(0, 255);
  data.company = data.company ? String(data.company).trim().substring(0, 255) : null;
  
  // Email validation
  if (emailContext.senderEmail && !isValidEmail(emailContext.senderEmail)) {
    errors.push(`Invalid sender email: ${emailContext.senderEmail}`);
  }
  
  data.issue_summary = (data.issue_summary || '').trim();
  if (data.issue_summary.length < 5) {
    warnings.push('Issue summary is too short (less than 5 characters)');
  }
  if (data.issue_summary.length > 500) {
    data.issue_summary = data.issue_summary.substring(0, 500);
    warnings.push('Issue summary truncated to 500 characters');
  }
  
  data.detailed_description = (data.detailed_description || '').trim().substring(0, 2000);
  data.category = normalizeCategory(data.category);
  data.priority = normalizePriority(data.priority);
  data.priority_justification = (data.priority_justification || '').trim().substring(0, 500);
  data.sentiment = normalizeSentiment(data.sentiment);
  data.product_service = data.product_service ? String(data.product_service).trim().substring(0, 255) : null;
  data.suggested_department = (data.suggested_department || '').trim().substring(0, 100);
  data.tags = normalizeTags(data.suggested_tags);
  data.confidence_score = normalizeConfidence(data.confidence_score);
  data.suggested_reply = (data.suggested_reply || '').trim().substring(0, 2000);
  data.language = (data.language || 'en').trim().substring(0, 10);
  
  // Confidence-based warnings
  if (data.confidence_score < 0.5) {
    warnings.push(`Low confidence score (${data.confidence_score.toFixed(2)}) - agent review strongly recommended`);
  } else if (data.confidence_score < 0.7) {
    warnings.push(`Moderate confidence score (${data.confidence_score.toFixed(2)}) - agent review recommended`);
  }
  
  // Priority-specific checks
  if (data.priority === 'Critical' && data.confidence_score < 0.7) {
    warnings.push('Critical priority assigned with low confidence - please verify urgently');
  }
  
  return {
    valid: errors.length === 0,
    data: data,
    errors: errors,
    warnings: warnings
  };
}

// ============================================
// Exports (for use in n8n or testing)
// ============================================

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    VALID_CATEGORIES,
    VALID_PRIORITIES,
    VALID_SENTIMENTS,
    VALID_STATUSES,
    VALID_STATUS_TRANSITIONS,
    safeParseJSON,
    normalizeCategory,
    normalizePriority,
    normalizeSentiment,
    isValidEmail,
    normalizeTags,
    normalizeConfidence,
    isValidTransition,
    validateAIResponse
  };
}
