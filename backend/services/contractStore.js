import crypto from 'node:crypto';
import { PROPOSED_AFFILIATE_ALTERNATIVE } from '../tools/templateTool.js';

/**
 * Lightweight in-memory store for contracts generated during the server session.
 * Contains zero mock or seed records — populated exclusively by real API runs.
 */
const records = new Map();

const VALID_DECISIONS = new Set(['APPROVED', 'REJECTED']);

function requiresHumanReview(result) {
  return Boolean(
    result?.humanReview?.required ||
      result?.riskFlags?.some((flag) => flag.requiresLegalApproval && !flag.approved),
  );
}

function buildRevisedContractWithApprovedAffiliate(record, approvedAlternativeText) {
  const base = record.contract;
  if (!base || !Array.isArray(base.sections)) return null;

  const revisedSections = base.sections.map((section) => {
    if (section.number === 4) {
      const cleanBase = section.content.trim().replace(/\s*$/, '');
      return {
        ...section,
        content: `${cleanBase} ${approvedAlternativeText}`.trim(),
        humanApprovedAddition: approvedAlternativeText,
      };
    }
    return { ...section };
  });

  const formattedSections = revisedSections
    .map((section) => `${section.number}. ${section.heading}. ${section.content}`)
    .join('\n\n');

  const fullText = [
    base.title,
    '',
    base.preamble,
    '',
    formattedSections,
    ...(base.signatureBlock ? ['', base.signatureBlock] : []),
  ].join('\n');

  return {
    ...base,
    sections: revisedSections,
    fullText,
    revisionNote:
      'Includes human-approved restricted affiliate disclosure alternative in Section 4. Full contract still requires final legal review and execution.',
  };
}

export function saveContractRecord(result, originalInputs = {}) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const needsReview = requiresHumanReview(result);

  const riskFlags = Array.isArray(result.riskFlags)
    ? result.riskFlags.map((flag) => ({
        ...flag,
        reviewStatus: flag.requiresLegalApproval ? 'PENDING_REVIEW' : 'NONE',
        approvedByHuman: false,
      }))
    : [];

  const reviewStatus = needsReview ? 'PENDING_REVIEW' : 'NOT_REQUIRED';

  const record = {
    id,
    createdAt,
    originalInputs,
    ...result,
    riskFlags,
    reviewStatus,
    reviewDecision: null,
    reviewHistory: [],
    revisedContract: null,
    humanReview: result.humanReview
      ? {
          ...result.humanReview,
          status: reviewStatus,
        }
      : null,
  };

  records.set(id, record);
  return record;
}

export function getContractRecord(id) {
  return records.get(id) || null;
}

/**
 * Record a human reviewer decision (APPROVED or REJECTED) for a contract.
 * Prevents duplicate or invalid decisions and never invents a reviewer identity.
 */
export function recordReviewDecision(id, { decision, reviewer = null, comment = null } = {}) {
  const record = records.get(id);
  if (!record) {
    const err = new Error(`Contract record not found: ${id}`);
    err.statusCode = 404;
    err.code = 'CONTRACT_NOT_FOUND';
    throw err;
  }

  const normalizedDecision =
    typeof decision === 'string' ? decision.trim().toUpperCase() : '';
  if (!VALID_DECISIONS.has(normalizedDecision)) {
    const err = new Error('Invalid review decision. Must be "APPROVED" or "REJECTED".');
    err.statusCode = 400;
    err.code = 'INVALID_REVIEW_DECISION';
    throw err;
  }

  if (record.reviewStatus === 'APPROVED' || record.reviewStatus === 'REJECTED') {
    const err = new Error(
      `Review decision already finalized as ${record.reviewStatus} and cannot be overwritten.`,
    );
    err.statusCode = 409;
    err.code = 'DUPLICATE_REVIEW_DECISION';
    throw err;
  }

  if (record.reviewStatus !== 'PENDING_REVIEW') {
    const err = new Error('This contract does not have a pending human review.');
    err.statusCode = 400;
    err.code = 'REVIEW_NOT_PENDING';
    throw err;
  }

  // Never invent a reviewer identity if none was provided
  const cleanReviewer =
    typeof reviewer === 'string' && reviewer.trim().length > 0 ? reviewer.trim() : null;
  const cleanComment =
    typeof comment === 'string' && comment.trim().length > 0 ? comment.trim() : null;
  const decidedAt = new Date().toISOString();

  const decisionEntry = {
    contractId: id,
    decision: normalizedDecision,
    timestamp: decidedAt,
    reviewer: cleanReviewer,
    comment: cleanComment,
    decidedBy: 'HUMAN_REVIEWER',
    approvedByAI: false,
  };

  let approvedAlternativeUsed = null;
  const updatedRiskFlags = (record.riskFlags || []).map((flag) => {
    if (!flag.requiresLegalApproval) return flag;

    if (normalizedDecision === 'APPROVED') {
      const candidateAlt =
        flag.proposedAlternative || PROPOSED_AFFILIATE_ALTERNATIVE;
      if (!approvedAlternativeUsed && (flag.code?.includes('AFFILIATE') || flag.section === 4)) {
        approvedAlternativeUsed = candidateAlt;
      }
      return {
        ...flag,
        reviewStatus: 'APPROVED',
        approved: true,
        approvedByHuman: true,
        approvalSource: 'HUMAN_REVIEWER',
        approvedAt: decidedAt,
        approvedBy: cleanReviewer,
      };
    }

    return {
      ...flag,
      reviewStatus: 'REJECTED',
      approved: false,
      approvedByHuman: false,
      approvalSource: null,
      rejectedAt: decidedAt,
      rejectedBy: cleanReviewer,
    };
  });

  const revisedContract =
    normalizedDecision === 'APPROVED' && approvedAlternativeUsed
      ? buildRevisedContractWithApprovedAffiliate(record, approvedAlternativeUsed)
      : null;

  const updatedRecord = {
    ...record,
    reviewStatus: normalizedDecision,
    reviewDecision: decisionEntry,
    reviewHistory: [...(record.reviewHistory || []), decisionEntry],
    riskFlags: updatedRiskFlags,
    revisedContract,
    humanReview: {
      ...(record.humanReview || {}),
      status: normalizedDecision,
      required: false,
      decisionRecorded: true,
      fullContractLegallyApproved: false,
      autoExecuted: false,
    },
  };

  records.set(id, updatedRecord);
  return updatedRecord;
}

export function getDashboardSummary() {
  const all = Array.from(records.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const totalContracts = all.length;
  const completedContracts = all.filter((r) => r.status === 'COMPLETED').length;
  const contractsRequiringReview = all.filter((r) => r.reviewStatus === 'PENDING_REVIEW').length;
  const approvedReviews = all.filter((r) => r.reviewStatus === 'APPROVED').length;
  const rejectedReviews = all.filter((r) => r.reviewStatus === 'REJECTED').length;
  const escalatedContracts = all.filter((r) => r.humanReview?.escalationRequired).length;
  const autoSuggestionEligible = all.filter(
    (r) => r.confidence?.band === 'AUTO_SUGGESTION',
  ).length;

  const avgConfidence =
    totalContracts > 0
      ? Number(
          (
            all.reduce((sum, item) => sum + (Number(item.confidence?.overall) || 0), 0) /
            totalContracts
          ).toFixed(2),
        )
      : null;

  const recentActivity = all.slice(0, 15).map((item) => ({
    id: item.id,
    createdAt: item.createdAt,
    status: item.status,
    contractType:
      item.inputValidation?.normalizedInputs?.contractType ||
      item.originalInputs?.contractType ||
      'Mutual Non-Disclosure Agreement',
    disclosingParty:
      item.inputValidation?.normalizedInputs?.disclosingParty ||
      item.originalInputs?.disclosingParty ||
      '—',
    receivingParty:
      item.inputValidation?.normalizedInputs?.receivingParty ||
      item.originalInputs?.receivingParty ||
      '—',
    effectiveDate: item.inputValidation?.normalizedInputs?.effectiveDate || '—',
    confidenceScore: item.confidence?.overall ?? null,
    confidenceBand: item.confidence?.band || 'ESCALATION',
    routingLabel: item.confidence?.routingLabel || 'Escalation',
    reviewStatus: item.reviewStatus || 'PENDING_REVIEW',
    reviewDecision: item.reviewDecision || null,
    humanReviewRequired: item.reviewStatus === 'PENDING_REVIEW',
    escalationRequired: Boolean(item.humanReview?.escalationRequired),
    riskFlagCount: item.riskFlags?.length || 0,
    canDownloadDocx: Boolean(
      item.contract && item.validationResults?.unresolvedPlaceholders?.length === 0,
    ),
  }));

  return {
    stats: {
      totalContracts,
      completedContracts,
      contractsRequiringReview,
      approvedReviews,
      rejectedReviews,
      escalatedContracts,
      autoSuggestionEligible,
      avgConfidence,
    },
    recentActivity,
  };
}
