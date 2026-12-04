/**
 * Promptly data model (proposal, schema v4)
 * Organisation to AccessLog are server-side records, not part of the local Database.
 * Plain JavaScript with JSDoc types, so no build step is needed.
 * Dates are 'YYYY-MM-DD'. Timestamps are full ISO strings.
 * Records link to each other by id.
 */

/** @typedef {'Research'|'Design'|'Strategy'|'Delivery'|'Leadership'|'Stakeholder'|'Process'|'Other'} Category */
/** @typedef {'High'|'Medium'|'Low'} Impact */
/** @typedef {'not_started'|'in_progress'|'achieved'|'dropped'} GoalStatus */
/** @typedef {'interested'|'applied'|'interviewing'|'offer'|'closed'} JobStatus */

/** @typedef {Object} User
 *  @property {string} id
 *  @property {string} name
 *  @property {string} jobDescription */

/** @typedef {Object} Goal   NEW: the app has no goals yet
 *  @property {string} id
 *  @property {string} userId           who the goal is for
 *  @property {string} createdById      who wrote it
 *  @property {string} orgId            '' for personal goals
 *  @property {string} assignedById     manager who assigned it, '' for personal goals
 *  @property {''|'pending'|'accepted'|'discussing'} response   employee's reply to an assigned goal
 *  @property {string} title
 *  @property {string} description
 *  @property {GoalStatus} status
 *  @property {string} startDate
 *  @property {string} dueDate          '' if open ended
 *  @property {?{unit:string, start:number, target:number}} measure   null if not numeric
 *  @property {string} createdAt
 *  @property {string} updatedAt */

/** @typedef {Object} CheckIn   progress history for a goal
 *  @property {string} id
 *  @property {string} goalId
 *  @property {string} date
 *  @property {?number} value           current value, if the goal has a measure
 *  @property {string} note */

/** @typedef {Object} Entry   an accomplishment
 *  @property {string} id
 *  @property {string} userId
 *  @property {string} title
 *  @property {string} notes
 *  @property {string} date
 *  @property {Category} category       chosen separately from labels
 *  @property {Impact} impact
 *  @property {string[]} labels         free text
 *  @property {string[]} goalIds        goals this is evidence for
 *  @property {Evidence[]} evidence
 *  @property {string} createdAt
 *  @property {string} updatedAt */

/** @typedef {Object} Evidence
 *  @property {string} id
 *  @property {'link'|'image'} type
 *  @property {string} url              move uploads to file storage once there is a backend
 *  @property {string} label */

/** @typedef {Object} Job
 *  @property {string} id
 *  @property {string} userId
 *  @property {string} company
 *  @property {string} role
 *  @property {JobStatus} status
 *  @property {string} location
 *  @property {string} salary
 *  @property {string} link
 *  @property {string} notes
 *  @property {string} dateAdded
 *  @property {string} dateApplied
 *  @property {{name:string, date:string, done:boolean}[]} stages
 *  @property {{name:string, role:string, email:string}[]} contacts
 *  @property {?{due:string, sent:boolean, sentDate:string}} followUp
 *  @property {{type:string, to:string, subject:string, body:string, date:string}[]} emails */

/** @typedef {Object} Settings   display preferences only
 *  @property {string} bgKey
 *  @property {'dark'|'light'} theme
 *  @property {number} currentYear */

/** @typedef {Object} Database
 *  @property {4} schemaVersion
 *  @property {User} user
 *  @property {Goal[]} goals
 *  @property {CheckIn[]} checkIns
 *  @property {Entry[]} entries
 *  @property {Job[]} jobs
 *  @property {Settings} settings */

/* ── SHARING (private by default) ── */

/** @typedef {Object} Organisation
 *  @property {string} id
 *  @property {string} name */

/** @typedef {Object} Membership   joining a company shares nothing by itself
 *  @property {string} id
 *  @property {string} userId
 *  @property {string} orgId
 *  @property {'employee'|'manager'|'admin'} role   a role alone grants no access
 *  @property {string} managerId        userId of this person's manager, '' if none
 *  @property {string} startedAt
 *  @property {string} endedAt          '' while active */

/** @typedef {Object} Share   one goal, shared by its owner with one person
 *  @property {string} id
 *  @property {string} goalId
 *  @property {string} ownerId
 *  @property {string} viewerId
 *  @property {string} orgId
 *  @property {boolean} includeCheckIns
 *  @property {string[]} entryIds       evidence the owner picked; nothing else is visible
 *  @property {string} createdAt
 *  @property {string} revokedAt        '' while active */

/** @typedef {Object} Comment   feedback on a shared goal
 *  @property {string} id
 *  @property {string} goalId
 *  @property {string} shareId          the thread is between the owner and that viewer
 *  @property {string} authorId
 *  @property {string} body
 *  @property {string} createdAt */

/** @typedef {Object} AccessLog   lets employees see who looked, and when
 *  @property {string} id
 *  @property {string} shareId
 *  @property {string} viewerId
 *  @property {string} viewedAt */

/** The one rule for reading someone's goal. Jobs have no sharing path at all.
 *  Enforce this on the server; a check in the browser can be bypassed. */
function canViewGoal(viewerId, goal, shares, memberships) {
  if (goal.userId === viewerId) return true;
  const active = (userId, orgId) =>
    memberships.some(m => m.userId === userId && m.orgId === orgId && !m.endedAt);
  // An assigned goal is visible to the assigner while they still manage this person.
  if (goal.assignedById === viewerId && active(viewerId, goal.orgId) &&
      memberships.some(m => m.userId === goal.userId && m.orgId === goal.orgId &&
        m.managerId === viewerId && !m.endedAt)) return true;
  return shares.some(s =>
    s.goalId === goal.id && s.ownerId === goal.userId && s.viewerId === viewerId &&
    !s.revokedAt && active(viewerId, s.orgId) && active(goal.userId, s.orgId));
}

const CATEGORIES = ['Research','Design','Strategy','Delivery','Leadership','Stakeholder','Process','Other'];

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

/** Convert the current 'promptly-v3' saved state into the v4 shape.
 *  @returns {Database} */
function migrateV3(old, now = new Date().toISOString()) {
  const s = old.settings || {};
  const userId = newId();
  return {
    schemaVersion: 4,
    user: { id: userId, name: s.userName || '', jobDescription: s.jobDescription || '' },
    goals: [],
    checkIns: [],
    entries: (old.entries || []).map(e => ({
      id: e.id, userId,
      title: e.title, notes: e.notes || '', date: e.date,
      category: CATEGORIES.includes(e.category) ? e.category
        : (e.labels || []).find(l => CATEGORIES.includes(l)) || 'Other',
      impact: e.impact || 'Medium',
      labels: e.labels || [],
      goalIds: [],
      evidence: [
        ...(e.links || []).map(l => ({ id: newId(), type: 'link', url: l.url, label: l.label || '' })),
        ...(e.images || []).map(i => ({ id: newId(), type: 'image', url: i.src, label: i.name || '' })),
      ],
      createdAt: now, updatedAt: now,
    })),
    jobs: (old.jobs || []).map(j => ({ ...j, userId })),
    settings: {
      bgKey: s.bgKey || 'nature-1',
      theme: s.theme || 'dark',
      currentYear: s.currentYear || new Date().getFullYear(),
    },
  };
}

if (typeof module !== 'undefined') module.exports = { CATEGORIES, migrateV3, canViewGoal };
