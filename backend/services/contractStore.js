import crypto from 'node:crypto';
import {
  MUTUAL_CONSISTENCY_PROPOSED_WORDING,
  PROPOSED_AFFILIATE_ALTERNATIVE,
} from '../tools/templateTool.js';

/**
 * Lightweight in-memory store for contracts generated during the server session.
 * Contains zero mock or seed records — populated exclusively by real API runs.
 */
const records = new Map();

const VALID_DECISIONS = new Set(['APPROVED', 'REJECTED']);
const VALID_WORDING_OPTIONS = new Set([
  'PRESERVE_ORIGINAL',
  'BILATERAL_SECTIONS_4_AND_5',
]);

function requiresHumanReview(result) {
  return Boolean(
    result?.humanReview?.required ||
      result?.riskFlags?.some((flag) => flag.requiresLegalApproval && !flag.approved),
  );
}

function buildRevisedContract(record, { approvedAlternativeText = null, wordingOption = 'PRESERVE_ORIGINAL' }) {
  const base = record.contract;
  if (!base || !Array.isArray(base.sections)) return null;
  if (!approvedAlternativeText && wordingOption !== 'BILATERAL_SECTIONS_4_AND_5') {
    return null;
  }

  const revisedSections = base.sections.map((section) => {
    if (section.number === 4) {
      const baseSec4 =
        wordingOption === 'BILATERAL_SECTIONS_4_AND_5'
          ? MUTUAL_CONSISTENCY_PROPOSED_WORDING.section4
          : section.content.trim().replace(/\s*$/, '');
      const finalSec4 = approvedAlternativeText
        ? `${baseSec4} ${approvedAlternativeText}`.trim()
        : baseSec4;
      return {
        ...section,
        content: finalSec4,
        ...(approvedAlternativeText ? { humanApprovedAddition: approvedAlternativeText } : {}),
      };
    }
    if (section.number === 5 && wordingOption === 'BILATERAL_SECTIONS_4_AND_5') {
      return {
        ...section,
        content: MUTUAL_CONSISTENCY_PROPOSED_WORDING.section5,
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
    wordingOption,
    revisionNote:
      wordingOption === 'BILATERAL_SECTIONS_4_AND_5'
        ? 'Includes reviewer-selected proposed bilateral wording (Sections 4 & 5) requiring legal review. Full contract still requires final legal review and execution.'
        : 'Includes human-approved restricted affiliate disclosure alternative in Section 4. Full contract still requires final legal review and execution.',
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
export function recordReviewDecision(
  id,
  {
    decision,
    reviewer = null,
    comment = null,
    wordingOption = 'PRESERVE_ORIGINAL',
    editedClause = undefined,
  } = {},
) {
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

  const normalizedWordingOption =
    typeof wordingOption === 'string' && wordingOption.trim()
      ? wordingOption.trim().toUpperCase()
      : 'PRESERVE_ORIGINAL';
  if (!VALID_WORDING_OPTIONS.has(normalizedWordingOption)) {
    const err = new Error(
      'Invalid wordingOption. Must be "PRESERVE_ORIGINAL" or "BILATERAL_SECTIONS_4_AND_5".',
    );
    err.statusCode = 400;
    err.code = 'INVALID_WORDING_OPTION';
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

  // Validate editedClause if provided (must not be empty/whitespace)
  const hasEditedParam = editedClause !== undefined && editedClause !== null;
  let cleanEditedClause = null;
  if (hasEditedParam) {
    if (typeof editedClause !== 'string' || editedClause.trim().length === 0) {
      const err = new Error('Edited proposed clause text cannot be empty.');
      err.statusCode = 400;
      err.code = 'EMPTY_EDITED_CLAUSE';
      throw err;
    }
    cleanEditedClause = editedClause.trim();
  }

  // Never invent a reviewer identity if none was provided
  const cleanReviewer =
    typeof reviewer === 'string' && reviewer.trim().length > 0 ? reviewer.trim() : null;
  const cleanComment =
    typeof comment === 'string' && comment.trim().length > 0 ? comment.trim() : null;
  const decidedAt = new Date().toISOString();

  let originalAiSuggestion = null;
  let finalApprovedWording = null;
  let wasEditedByReviewer = false;

  const updatedRiskFlags = (record.riskFlags || []).map((flag) => {
    if (!flag.requiresLegalApproval) return flag;

    const baseSuggestion = flag.proposedAlternative || PROPOSED_AFFILIATE_ALTERNATIVE;
    if (!originalAiSuggestion && (flag.code?.includes('AFFILIATE') || flag.section === 4)) {
      originalAiSuggestion = baseSuggestion;
    }

    if (normalizedDecision === 'APPROVED') {
      const chosenText = cleanEditedClause !== null ? cleanEditedClause : baseSuggestion;
      const isEdited = chosenText !== baseSuggestion;
      if (!finalApprovedWording && (flag.code?.includes('AFFILIATE') || flag.section === 4)) {
        finalApprovedWording = chosenText;
        wasEditedByReviewer = isEdited;
      }
      return {
        ...flag,
        reviewStatus: 'APPROVED',
        approved: true,
        approvedByHuman: true,
        originalProposedAlternative: baseSuggestion,
        editedProposedAlternative: isEdited ? chosenText : null,
        finalApprovedWording: chosenText,
        wasEditedByReviewer: isEdited,
        approvalSource: isEdited ? 'REVIEWER_EDITED' : 'HUMAN_APPROVED_AI_SUGGESTION',
        approvedAt: decidedAt,
        approvedBy: cleanReviewer,
      };
    }

    return {
      ...flag,
      reviewStatus: 'REJECTED',
      approved: false,
      approvedByHuman: false,
      originalProposedAlternative: baseSuggestion,
      editedProposedAlternative: null,
      finalApprovedWording: null,
      wasEditedByReviewer: false,
      approvalSource: null,
      rejectedAt: decidedAt,
      rejectedBy: cleanReviewer,
    };
  });

  const decisionEntry = {
    contractId: id,
    decision: normalizedDecision,
    wordingOption: normalizedWordingOption,
    timestamp: decidedAt,
    reviewer: cleanReviewer,
    comment: cleanComment,
    decidedBy: 'HUMAN_REVIEWER',
    approvedByAI: false,
    originalProposedAlternative: originalAiSuggestion,
    editedProposedAlternative: wasEditedByReviewer ? finalApprovedWording : null,
    finalApprovedWording: normalizedDecision === 'APPROVED' ? finalApprovedWording : null,
    wasEditedByReviewer: normalizedDecision === 'APPROVED' ? wasEditedByReviewer : false,
  };

  const revisedContract = buildRevisedContract(record, {
    approvedAlternativeText:
      normalizedDecision === 'APPROVED' ? finalApprovedWording : null,
    wordingOption: normalizedWordingOption,
  });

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
  const readyContracts = all.filter((r) => r.workflowStatus?.status === 'READY').length;
  const needsReviewContracts = all.filter(
    (r) =>
      r.workflowStatus?.status === 'NEEDS REVIEW' ||
      (!r.workflowStatus && r.reviewStatus === 'PENDING_REVIEW'),
  ).length;
  const blockedContracts = all.filter(
    (r) => r.workflowStatus?.status === 'BLOCKED' || r.status === 'VALIDATION_FAILED',
  ).length;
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
    workflowStatus: item.workflowStatus || {
      status: item.status === 'VALIDATION_FAILED' ? 'BLOCKED' : 'NEEDS REVIEW',
      reasons: [],
    },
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
      readyContracts,
      needsReviewContracts,
      blockedContracts,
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
