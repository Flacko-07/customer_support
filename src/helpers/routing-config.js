/**
 * Routing Configuration for Ticket Assignment
 * 
 * Maps categories to teams with configurable SLA targets.
 * This can be overridden by the NocoDB routing_config table
 * for runtime changes without code deployment.
 */

const DEFAULT_ROUTING = {
  'Technical Support': {
    team: 'Technical Support',
    defaultSlaHours: 8,
    description: 'General technical issues, how-to questions, configuration help',
    escalationTeam: 'Engineering'
  },
  'Bug Report': {
    team: 'Product Team',
    defaultSlaHours: 4,
    description: 'Reproducible software defects',
    escalationTeam: 'Engineering'
  },
  'Billing': {
    team: 'Finance',
    defaultSlaHours: 24,
    description: 'Invoice questions, payment issues, subscription changes',
    escalationTeam: 'Finance Manager'
  },
  'Refund Request': {
    team: 'Finance',
    defaultSlaHours: 24,
    description: 'Explicit refund requests',
    escalationTeam: 'Finance Manager'
  },
  'Sales Inquiry': {
    team: 'Sales',
    defaultSlaHours: 48,
    description: 'Pre-purchase questions, pricing, demos',
    escalationTeam: 'Sales Director'
  },
  'Feature Request': {
    team: 'Product Team',
    defaultSlaHours: 72,
    description: 'New feature suggestions and improvements',
    escalationTeam: 'Product Manager'
  },
  'Account Access': {
    team: 'Technical Support',
    defaultSlaHours: 4,
    description: 'Login issues, MFA, password resets, locked accounts',
    escalationTeam: 'Security'
  },
  'General Inquiry': {
    team: 'Customer Success',
    defaultSlaHours: 48,
    description: 'Information requests, feedback, miscellaneous',
    escalationTeam: 'Support Lead'
  }
};

/**
 * Priority-based SLA overrides
 * When both category SLA and priority SLA exist,
 * use the stricter (shorter) one.
 */
const PRIORITY_SLA = {
  'Critical': 1,    // 1 hour
  'High': 4,        // 4 hours
  'Medium': 24,     // 24 hours
  'Low': 72         // 72 hours
};

/**
 * Calculate effective SLA for a ticket
 */
function calculateSLA(category, priority, customRouting = null) {
  const routing = customRouting || DEFAULT_ROUTING;
  const categoryRoute = routing[category] || routing['General Inquiry'];
  
  const categorySla = categoryRoute.defaultSlaHours;
  const prioritySla = PRIORITY_SLA[priority] || 24;
  
  const effectiveSla = Math.min(categorySla, prioritySla);
  const deadline = new Date(Date.now() + effectiveSla * 60 * 60 * 1000);
  
  return {
    team: categoryRoute.team,
    escalationTeam: categoryRoute.escalationTeam,
    categorySlaHours: categorySla,
    prioritySlaHours: prioritySla,
    effectiveSlaHours: effectiveSla,
    slaDeadline: deadline.toISOString(),
    slaSource: effectiveSla === prioritySla ? 'priority' : 'category'
  };
}

/**
 * Merge database routing config with defaults
 * Database config overrides defaults for matching categories
 */
function mergeRoutingConfig(dbConfig = []) {
  const merged = { ...DEFAULT_ROUTING };
  
  for (const row of dbConfig) {
    if (row.category && row.is_active !== false) {
      merged[row.category] = {
        team: row.assigned_team || DEFAULT_ROUTING[row.category]?.team || 'Customer Success',
        defaultSlaHours: row.default_sla_hours || DEFAULT_ROUTING[row.category]?.defaultSlaHours || 48,
        description: DEFAULT_ROUTING[row.category]?.description || '',
        escalationTeam: DEFAULT_ROUTING[row.category]?.escalationTeam || 'Support Lead'
      };
    }
  }
  
  return merged;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_ROUTING,
    PRIORITY_SLA,
    calculateSLA,
    mergeRoutingConfig
  };
}
