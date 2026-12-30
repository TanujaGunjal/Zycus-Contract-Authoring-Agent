import { validateContractInputs } from '../agents/inputValidator.js';
import { getContractTemplate } from '../tools/templateTool.js';
import { authorContract } from '../agents/authoringAgent.js';
import { reviewContractRisk } from '../agents/riskReviewAgent.js';
import { validateGeneratedContract } from '../tools/validationTool.js';

function round2(value) {
  return Number(Math.max(0, Math.min(1, value)).toFixed(2));
}

function classifyConfidenceBand(score) {
  if (score >= 0.85) {
    return {
      band: 'AUTO_SUGGESTION',
      routingLabel: 'Eligible for automatic suggestion',
      autoSuggestionEligible: true,
    };
  }
  if (score >= 0.6) {
    return {
      band: 'HUMAN_REVIEW',
      routingLabel: 'Human review',
      autoSuggestionEligible: false,
    };
  }
  return {
    band: 'ESCALATION',
    routingLabel: 'Escalation',
    autoSuggestionEligible: false,
  };
}

function determineWorkflowStatus({
  inputValidation,
  riskReview = null,
  validationResults = null,
}) {
  const reasons = [];

  // 1. BLOCKED: missing/ambiguous inputs, failed deterministic checks, or critical escalation
  if (!inputValidation.isValid || !inputValidation.readyForDrafting) {
    for (const field of inputValidation.missingFields || []) {
      reasons.push(`Missing required input: ${field}.`);
    }
    for (const item of inputValidation.ambiguousFields || []) {
      reasons.push(item.reason || `Ambiguous input for ${item.field}.`);
    }
    for (const err of inputValidation.errors || []) {
      reasons.push(err.message);
    }
    return {
      status: 'BLOCKED',
      reasons:
        reasons.length > 0
          ? reasons
          : ['Essential information is missing or ambiguous; contract generation was halted.'],
      deterministicRule:
        'Essential inputs are missing, invalid, or ambiguous. Generation is blocked so missing terms are never invented.',
    };
  }

  if (validationResults && !validationResults.passed) {
    for (const check of validationResults.failedChecks || []) {
      reasons.push(`${check.name}: ${check.message}`);
    }
    return {
      status: 'BLOCKED',
      reasons,
      deterministicRule:
        'One or more deterministic validation checks failed. Blocked regardless of AI confidence.',
    };
  }

  if (riskReview?.escalationRequired) {
    for (const flag of riskReview.riskFlags || []) {
      if (flag.severity === 'CRITICAL') {
        reasons.push(flag.issue);
      }
    }
    return {
      status: 'BLOCKED',
      reasons:
        reasons.length > 0
          ? reasons
          : ['Critical policy defect detected during risk review.'],
      deterministicRule:
        'Critical risk escalation triggered. Blocked until defect is resolved.',
    };
  }

  // 2. NEEDS REVIEW: complete inputs, but a non-standard/special clause requires human review
  const unapprovedFlags = (riskReview?.riskFlags || []).filter(
    (f) => f.requiresLegalApproval && !f.approved,
  );
  if (
    inputValidation.requiresLegalReview ||
    riskReview?.humanReviewRequired ||
    unapprovedFlags.length > 0
  ) {
    for (const flag of unapprovedFlags) {
      reasons.push(flag.issue);
    }
    if (reasons.length === 0) {
      reasons.push('A special or non-standard clause requires human legal review.');
    }
    return {
      status: 'NEEDS REVIEW',
      reasons,
      deterministicRule:
        'All required inputs are complete, but a non-standard request requires human review. A high AI score cannot bypass this gate.',
    };
  }

  // 3. READY: complete inputs, deterministic checks passed, no non-standard clauses
  return {
    status: 'READY',
    reasons: [
      'All required inputs are complete, all 10 deterministic checks passed, and no non-standard clauses require review.',
    ],
    deterministicRule:
      'Inputs complete, deterministic validation passed, and no non-standard clause requires human review.',
  };
}

/**
 * Compute an evidence-weighted confidence score combining deterministic checks,
 * input completeness, template provenance, risk status, and AI self-reported confidence.
 */
function calculateEvidenceWeightedConfidence({
  inputValidation,
  template,
  draftContract,
  riskReview,
  validationResults,
}) {
  const weights = {
    deterministicValidation: 0.35,
    inputCompleteness: 0.2,
    templateAndEvidence: 0.15,
    authoringSelfReported: 0.15,
    riskReviewSelfReported: 0.15,
  };

  const requiredCount = inputValidation.summary.requiredCount || 8;
  const completenessRatio = inputValidation.summary.providedCount / requiredCount;
  const ambiguityPenalty = Math.min(0.4, inputValidation.ambiguousFields.length * 0.15);
  const inputCompletenessScore = round2(Math.max(0, completenessRatio - ambiguityPenalty));

  let templateAndEvidenceScore = 1.0;
  if (!template.isVerbatimSourceTemplate) {
    templateAndEvidenceScore -= 0.08;
  }
  if ((inputValidation.metadata?.missingExecutionDetails?.length || 0) > 0) {
    templateAndEvidenceScore -= 0.05;
  }
  if ((draftContract.assumptions?.length || 0) > 0) {
    templateAndEvidenceScore -= 0.1;
  }
  templateAndEvidenceScore = round2(templateAndEvidenceScore);

  const deterministicValidationScore = validationResults.score;
  const authoringSelfReported = draftContract.selfReportedConfidence;
  const riskReviewSelfReported = riskReview.selfReportedConfidence;

  let rawScore =
    deterministicValidationScore * weights.deterministicValidation +
    inputCompletenessScore * weights.inputCompleteness +
    templateAndEvidenceScore * weights.templateAndEvidence +
    authoringSelfReported * weights.authoringSelfReported +
    riskReviewSelfReported * weights.riskReviewSelfReported;

  rawScore = round2(rawScore);

  // Hard safety caps so AI self-confidence can never override validation or risk findings
  const appliedCaps = [];
  let finalScore = rawScore;

  if (validationResults.affiliateCarveOutStatus.approvedWithoutConsentDetected) {
    finalScore = Math.min(finalScore, 0.45);
    appliedCaps.push('Capped at 0.45: unrestricted affiliate disclosure detected in draft without approval.');
  }

  if (
    validationResults.affiliateCarveOutStatus.requested &&
    !validationResults.affiliateCarveOutStatus.flaggedInRiskReview
  ) {
    finalScore = Math.min(finalScore, 0.45);
    appliedCaps.push('Capped at 0.45: affiliate disclosure request was not flagged in risk review.');
  }

  if (!validationResults.passed) {
    finalScore = Math.min(finalScore, 0.59);
    appliedCaps.push('Capped at 0.59: one or more deterministic validation checks failed.');
  }

  if (validationResults.unresolvedPlaceholders.length > 0) {
    finalScore = Math.min(finalScore, 0.55);
    appliedCaps.push('Capped at 0.55: unresolved placeholders remain in the contract.');
  }

  if (riskReview.escalationRequired) {
    finalScore = Math.min(finalScore, 0.59);
    appliedCaps.push('Capped at 0.59: risk review triggered escalation.');
  } else if (
    riskReview.humanReviewRequired ||
    inputValidation.requiresLegalReview ||
    riskReview.riskFlags.some((f) => f.severity === 'HIGH' || f.requiresLegalApproval)
  ) {
    finalScore = Math.min(finalScore, 0.78);
    appliedCaps.push('Capped at 0.78: high-severity or non-standard request requires human/legal review.');
  }

  finalScore = round2(finalScore);
  const classification = classifyConfidenceBand(finalScore);

  const rationaleParts = [
    `Weighted score ${rawScore} combines deterministic validation (${deterministicValidationScore}, 35%), input completeness (${inputCompletenessScore}, 20%), template/evidence quality (${templateAndEvidenceScore}, 15%), authoring self-confidence (${authoringSelfReported}, 15%), and risk-review self-confidence (${riskReviewSelfReported}, 15%).`,
  ];
  if (appliedCaps.length > 0) {
    rationaleParts.push(`Safety caps applied -> final score ${finalScore} (${classification.routingLabel}).`);
  } else {
    rationaleParts.push(`Final score ${finalScore} maps to ${classification.routingLabel}.`);
  }

  return {
    overall: finalScore,
    rawWeightedScore: rawScore,
    ...classification,
    thresholds: {
      autoSuggestion: '0.85–1.00',
      humanReview: '0.60–0.84',
      escalation: 'Below 0.60',
    },
    breakdown: {
      deterministicValidation: { score: deterministicValidationScore, weight: weights.deterministicValidation },
      inputCompleteness: { score: inputCompletenessScore, weight: weights.inputCompleteness },
      templateAndEvidence: { score: templateAndEvidenceScore, weight: weights.templateAndEvidence },
      authoringSelfReported: { score: authoringSelfReported, weight: weights.authoringSelfReported },
      riskReviewSelfReported: { score: riskReviewSelfReported, weight: weights.riskReviewSelfReported },
    },
    appliedCaps,
    rationale: rationaleParts.join(' '),
  };
}

function buildHumanReviewSummary({ inputValidation, riskReview, validationResults, confidence }) {
  const reasons = [];
  const requiredApprovers = new Set();
  const actionItems = [];

  if (confidence.band === 'ESCALATION') {
    reasons.push('Confidence fell below 0.60 or a blocking validation/risk check failed.');
    requiredApprovers.add('Senior Legal Counsel');
    requiredApprovers.add('Contract Operations Lead');
  }

  if (riskReview.riskFlags.some((f) => f.requiresLegalApproval && !f.approved)) {
    reasons.push('One or more non-standard clause requests require explicit legal sign-off.');
    requiredApprovers.add('Legal Counsel');
  }

  for (const flag of riskReview.riskFlags) {
    if (flag.requiresLegalApproval && !flag.approved) {
      actionItems.push(`[${flag.severity}] ${flag.issue} — ${flag.recommendation}`);
    }
  }

  if ((inputValidation.metadata?.missingExecutionDetails?.length || 0) > 0) {
    reasons.push('Optional execution details (addresses/signatories) must be filled before signing.');
    actionItems.push(
      `Provide missing execution details prior to execution: ${inputValidation.metadata.missingExecutionDetails.join(', ')}.`,
    );
  }

  if (!validationResults.passed) {
    for (const check of validationResults.failedChecks) {
      actionItems.push(`[VALIDATION FAIL] ${check.name}: ${check.message}`);
    }
  }

  const required = confidence.band !== 'AUTO_SUGGESTION' || riskReview.humanReviewRequired;
  const escalationRequired = confidence.band === 'ESCALATION' || riskReview.escalationRequired;

  return {
    required,
    escalationRequired,
    reasons,
    requiredApprovers: Array.from(requiredApprovers),
    actionItems,
  };
}

/**
 * Orchestrate the complete 5-stage ClauseGuard AI contract authoring pipeline:
 * Input Validation -> Template Lookup -> Contract Authoring Agent -> Risk Review Agent -> Deterministic Validation
 *
 * @param {object} rawInputs - Raw business inputs from request body.
 * @param {object} [options]
 * @param {Date} [options.referenceDate]
 * @param {Function} [options.generateJson] - Optional injected Gemini JSON generator for tests.
 * @returns {Promise<object>} Structured orchestration result JSON.
 */
export async function orchestrateContractGeneration(rawInputs, options = {}) {
  const pipeline = [];
  const runStart = Date.now();

  // Stage 1: Input Validation
  const stage1Start = Date.now();
  const inputValidation = validateContractInputs(rawInputs, {
    referenceDate: options.referenceDate,
  });
  pipeline.push({
    stage: 'inputValidation',
    status: inputValidation.readyForDrafting ? 'PASSED' : 'FAILED',
    durationMs: Date.now() - stage1Start,
    summary: inputValidation.readyForDrafting
      ? `Validated ${inputValidation.summary.providedCount}/${inputValidation.summary.requiredCount} required fields (${inputValidation.summary.nonStandardCount} non-standard flag(s)).`
      : `Blocked: ${inputValidation.summary.missingCount} missing, ${inputValidation.summary.ambiguousCount} ambiguous, ${inputValidation.summary.errorCount} error(s).`,
  });

  if (!inputValidation.isValid || !inputValidation.readyForDrafting) {
    const confidenceScore = 0.25;
    const workflowStatus = determineWorkflowStatus({ inputValidation });
    return {
      status: 'VALIDATION_FAILED',
      totalDurationMs: Date.now() - runStart,
      pipeline,
      workflowStatus,
      contract: null,
      riskFlags: inputValidation.nonStandardClauses.map((clause, index) => ({
        id: `INPUT-RISK-${index + 1}`,
        code: clause.code,
        category: clause.category,
        severity: clause.severity,
        section: null,
        issue: clause.requestedDeviation,
        standardPosition: clause.standardPosition,
        recommendation: clause.recommendation,
        approved: false,
        requiresLegalApproval: clause.requiresLegalApproval,
      })),
      riskReview: null,
      confidence: {
        overall: confidenceScore,
        rawWeightedScore: confidenceScore,
        ...classifyConfidenceBand(confidenceScore),
        thresholds: {
          autoSuggestion: '0.85–1.00',
          humanReview: '0.60–0.84',
          escalation: 'Below 0.60',
        },
        breakdown: {
          deterministicValidation: { score: 0, weight: 0.35 },
          inputCompleteness: {
            score: round2(
              inputValidation.summary.providedCount / (inputValidation.summary.requiredCount || 8),
            ),
            weight: 0.2,
          },
          templateAndEvidence: { score: 0, weight: 0.15 },
          authoringSelfReported: { score: 0, weight: 0.15 },
          riskReviewSelfReported: { score: 0, weight: 0.15 },
        },
        appliedCaps: ['Pipeline halted at Stage 1 because required inputs are missing, invalid, or ambiguous.'],
        rationale:
          'Authoring was skipped to prevent inventing missing or ambiguous contract terms. Provide clarified inputs and re-run.',
      },
      humanReview: {
        required: true,
        escalationRequired: true,
        reasons: ['Required contract inputs are missing, invalid, or ambiguous.'],
        requiredApprovers: ['Business Requestor'],
        actionItems: [
          ...inputValidation.missingFields.map((field) => `Supply missing required field: ${field}`),
          ...inputValidation.ambiguousFields.map((item) => `Clarify ambiguous field "${item.field}": ${item.reason}`),
          ...inputValidation.errors.map((err) => `Fix input error: ${err.message}`),
        ],
      },
      validationResults: null,
      inputValidation,
    };
  }

  // Stage 2: Template Lookup
  const stage2Start = Date.now();
  const template = getContractTemplate(inputValidation.normalizedInputs.contractType);
  if (!template) {
    pipeline.push({
      stage: 'templateLookup',
      status: 'FAILED',
      durationMs: Date.now() - stage2Start,
      summary: `No template found for "${inputValidation.normalizedInputs.contractType}".`,
    });
    const err = new Error(
      `No contract template available for contract type "${inputValidation.normalizedInputs.contractType}".`,
    );
    err.statusCode = 404;
    err.code = 'TEMPLATE_NOT_FOUND';
    throw err;
  }
  pipeline.push({
    stage: 'templateLookup',
    status: 'PASSED',
    durationMs: Date.now() - stage2Start,
    summary: `Loaded "${template.templateId}" (${template.sections.length} sections, verbatimSource=${template.isVerbatimSourceTemplate}).`,
  });

  // Stage 3: Contract Authoring Agent (Gemini)
  const stage3Start = Date.now();
  const draftContract = await authorContract(
    {
      validatedInputs: inputValidation.normalizedInputs,
      template,
      inputValidation,
    },
    { generateJson: options.generateJson },
  );
  pipeline.push({
    stage: 'contractAuthoring',
    status: 'PASSED',
    durationMs: Date.now() - stage3Start,
    summary: `Generated ${draftContract.sections.length}-section draft via ${draftContract.model} (${draftContract.flaggedDeviations.length} flagged deviation(s)).`,
  });

  // Stage 4: Risk Review Agent (Gemini + deterministic affiliate guardrail)
  const stage4Start = Date.now();
  const riskReview = await reviewContractRisk(
    {
      originalInputs: rawInputs,
      inputValidation,
      template,
      draftContract,
    },
    { generateJson: options.generateJson },
  );
  pipeline.push({
    stage: 'riskReview',
    status: riskReview.escalationRequired ? 'ESCALATED' : riskReview.humanReviewRequired ? 'FLAGGED' : 'PASSED',
    durationMs: Date.now() - stage4Start,
    summary: `Overall risk ${riskReview.overallRiskLevel} (${riskReview.riskFlags.length} flag(s), legalReview=${riskReview.humanReviewRequired}).`,
  });

  // Stage 5: Deterministic Validation Tool
  const stage5Start = Date.now();
  const validationResults = validateGeneratedContract({
    draftContract,
    normalizedInputs: inputValidation.normalizedInputs,
    inputValidation,
    riskReview,
    template,
  });
  pipeline.push({
    stage: 'deterministicValidation',
    status: validationResults.passed ? 'PASSED' : 'FAILED',
    durationMs: Date.now() - stage5Start,
    summary: `${validationResults.summary.passedCount}/${validationResults.summary.totalChecks} checks passed (score ${validationResults.score}).`,
  });

  // Evidence-weighted Confidence (internal diagnostic) & Deterministic Workflow Status
  const confidence = calculateEvidenceWeightedConfidence({
    inputValidation,
    template,
    draftContract,
    riskReview,
    validationResults,
  });
  const workflowStatus = determineWorkflowStatus({
    inputValidation,
    riskReview,
    validationResults,
  });
  const humanReview = buildHumanReviewSummary({
    inputValidation,
    riskReview,
    validationResults,
    confidence,
  });

  return {
    status: 'COMPLETED',
    totalDurationMs: Date.now() - runStart,
    pipeline,
    workflowStatus,
    contract: {
      title: draftContract.title,
      preamble: draftContract.preamble,
      sections: draftContract.sections,
      signatureBlock: draftContract.signatureBlock,
      fullText: draftContract.fullText,
      templateMetadata: {
        templateId: template.templateId,
        name: template.name,
        version: template.version,
        isVerbatimSourceTemplate: template.isVerbatimSourceTemplate,
        sourceNote: template.sourceNote,
      },
      populatedPlaceholders: draftContract.populatedPlaceholders,
      unpopulatedPlaceholders: draftContract.unpopulatedPlaceholders,
      incorporatedDeviations: draftContract.incorporatedDeviations,
      flaggedDeviations: draftContract.flaggedDeviations,
      assumptions: draftContract.assumptions,
      notes: draftContract.notes,
      model: draftContract.model,
    },
    riskFlags: riskReview.riskFlags,
    riskReview,
    confidence,
    humanReview,
    validationResults,
    inputValidation,
  };
}

export const contractOrchestrator = {
  name: 'contractOrchestrator',
  run: orchestrateContractGeneration,
};

export default contractOrchestrator;
