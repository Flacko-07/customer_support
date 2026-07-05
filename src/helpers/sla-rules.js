/**
 * SLA Rules Engine for Ticket Escalation
 */

const PRIORITY_SLA_HOURS = {
  'Critical': 1,
  'High': 4,
  'Medium': 24,
  'Low': 72
};

const PRIORITY_ESCALATION_ORDER = ['Low', 'Medium', 'High', 'Critical'];

/**
 * Check if a ticket has breached its SLA
 */
function checkSLABreach(ticket) {
  if (!ticket.sla_deadline || ticket.status === 'Closed') {
    return { breached: false, hoursRemaining: null };
  }
  
  const now = new Date();
  const deadline = new Date(ticket.sla_deadline);
  const remaining = deadline.getTime() - now.getTime();
  const hoursRemaining = remaining / (1000 * 60 * 60);
  
  return {
    breached: remaining <= 0,
    hoursRemaining: Math.round(hoursRemaining * 10) / 10,
    hoursOverdue: remaining <= 0 ? Math.abs(hoursRemaining).toFixed(1) : null,
    warning: hoursRemaining <= 1 && hoursRemaining > 0
  };
}

/**
 * Determine escalation priority
 * Escalates to next higher priority level
 */
function getEscalatedPriority(currentPriority) {
  const currentIndex = PRIORITY_ESCALATION_ORDER.indexOf(currentPriority);
  if (currentIndex >= PRIORITY_ESCALATION_ORDER.length - 1) {
    return 'Critical'; // Already at max
  }
  return PRIORITY_ESCALATION_ORDER[currentIndex + 1];
}

/**
 * Process a batch of tickets for SLA checks
 * Returns arrays of breached and warning tickets
 */
function processSLABatch(tickets) {
  const breached = [];
  const warnings = [];
  
  for (const ticket of tickets) {
    if (ticket.escalated === true) continue;
    if (ticket.status === 'Closed') continue;
    
    const check = checkSLABreach(ticket);
    
    if (check.breached) {
      breached.push({
        ticket,
        ...check,
        newPriority: getEscalatedPriority(ticket.priority)
      });
    } else if (check.warning) {
      warnings.push({
        ticket,
        ...check
      });
    }
  }
  
  return { breached, warnings, totalChecked: tickets.length };
}

/**
 * Generate SLA deadline for a new ticket
 */
function calculateSLADeadline(priority, categorySlaHours) {
  const prioritySla = PRIORITY_SLA_HOURS[priority] || 24;
  const effectiveSla = Math.min(prioritySla, categorySlaHours || 24);
  return new Date(Date.now() + effectiveSla * 60 * 60 * 1000).toISOString();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PRIORITY_SLA_HOURS,
    PRIORITY_ESCALATION_ORDER,
    checkSLABreach,
    getEscalatedPriority,
    processSLABatch,
    calculateSLADeadline
  };
}
