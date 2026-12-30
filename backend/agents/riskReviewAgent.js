import { generateStructuredJson, isGeminiConfigured } from '../services/geminiClient.js';
import {
  MUTUAL_CONSISTENCY_PROPOSED_WORDING,
  PROPOSED_AFFILIATE_ALTERNATIVE,
} from '../tools/templateTool.js';

const RISK_REVIEW_SYSTEM_INSTRUCTION = `You are the ClauseGuard AI Risk Review Agent.
Your responsibility is to independently audit a generated Mutual Non-Disclosure Agreement (NDA) against the original business inputs, input validation findings, and the official Zycus Track A template policy.

Strict rules:
1. Identify ALL missing, inconsistent, and non-standard terms by comparing the generated NDA text against the original inputs and 7-section Track A template.
2. ALWAYS flag any request to disclose Confidential Information to affiliates without prior written consent (Section 4 special clause insertion point) as a HIGH-severity non-standard risk requiring legal approval.
3. NEVER silently approve an unrestricted affiliate disclosure carve-out. Set approved=false, requiresLegalApproval=true, and isApprovedContractualLanguage=false.
   - Set escalationRequired=true ONLY for CRITICAL defects (unrestricted affiliate disclosure actually inserted into the draft, missing required terms, or unresolved placeholders). For HIGH-severity non-standard requests properly held back at standard Section 4 wording, set humanReviewRequired=true and escalationRequired=false.
4. Provide a proposed restricted alternative for human review requiring affiliates to have a legitimate need to know and confidentiality obligations at least as protective as this Agreement, clearly distinguished from approved contractual language.
5. Check whether payment terms were erroneously introduced when paymentTerms is NOT APPLICABLE.
6. Check whether extra unauthorized contractual provisions were invented beyond the 7-section template.
7. Return strictly valid JSON matching the requested schema.`;

const SEVERITY_RANK = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
  INFO: 0,
};

function clampConfidence(value, fallback = 0.7) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.max(0, Math.min(1, num)).toFixed(2));
}

function buildRiskReviewPrompt({ originalInputs, inputValidation, template, draftContract }) {
  return JSON.stringify(
    {
      task: 'Review the generated 7-section Mutual NDA against original inputs, standard template rules, and legal review policy.',
      originalInputs,
      inputValidationSummary: {
        missingFields: inputValidation?.missingFields || [],
        ambiguousFields: inputValidation?.ambiguousFields || [],
        nonStandardClauses: inputValidation?.nonStandardClauses || [],
        paymentTermsStatus: inputValidation?.metadata?.paymentTermsStatus || null,
      },
      standardTemplateRules: template?.standardRules || {},
      specialClauseInsertionPoint: template?.specialClauseInsertionPoint || {
        section: 4,
        heading: 'Restrictions on Use and Disclosure',
      },
      generatedContract: {
        title: draftContract.title,
        fullText: draftContract.fullText,
        flaggedDeviations: draftContract.flaggedDeviations || [],
        incorporatedDeviations: draftContract.incorporatedDeviations || [],
      },
      requiredOutputSchema: {
        overallRiskLevel: 'LOW | MEDIUM | HIGH | CRITICAL',
        approvedForExecution: 'boolean (must be false if any HIGH/CRITICAL or unapproved non-standard request exists)',
        humanReviewRequired: 'boolean',
        escalationRequired: 'boolean',
        riskFlags: [
          {
            id: 'string',
            code: 'string',
            category: 'PERMITTED_DISCLOSURES | PAYMENT_TERMS | CONSISTENCY | MISSING_DETAIL | CONTRACT_STRUCTURE | OTHER',
            severity: 'CRITICAL | HIGH | MEDIUM | LOW | INFO',
            section: 'number or null (Section 4 for affiliate special clause)',
            issue: 'string',
            evidence: 'string',
            standardPosition: 'string',
            proposedAlternative: 'string or null (PROPOSED — NOT approved contractual language)',
            isApprovedContractualLanguage: false,
            recommendation: 'string',
            approved: 'boolean',
            requiresLegalApproval: 'boolean',
          },
        ],
        missingItems: ['array of strings'],
        inconsistencies: ['array of strings'],
        nonStandardTerms: ['array of strings'],
        selfReportedConfidence: 'number between 0 and 1',
        summary: 'string',
      },
    },
    null,
    2,
  );
}

function hasAffiliateCarveOutInInputs(originalInputs, inputValidation) {
  if (
    inputValidation?.nonStandardClauses?.some(
      (clause) => clause.code === 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
    )
  ) {
    return true;
  }

  const rawSpecial = originalInputs?.specialRequest || originalInputs?.special_request || '';
  const combined = Array.isArray(rawSpecial) ? rawSpecial.join(' ') : String(rawSpecial);
  return (
    /\baffiliates?\b/i.test(combined) &&
    /\bwithout\b.{0,30}\b(prior\s+)?(written\s+)?(consent|approval|permission)\b/i.test(combined)
  );
}

function detectUnrestrictedAffiliateApprovalInDraft(fullText) {
  if (typeof fullText !== 'string') return false;
  return /\b(?:may|shall\s+be\s+permitted\s+to|is\s+permitted\s+to)\s+disclose\b.{0,140}\baffiliates?\b.{0,120}\bwithout\s+(?:the\s+)?(?:prior\s+)?(?:written\s+)?(?:consent|approval|permission)\b/i.test(
    fullText,
  );
}

function highestSeverity(flags) {
  let maxRank = 0;
  let maxLevel = 'LOW';
  for (const flag of flags) {
    const sev = String(flag?.severity || 'LOW').toUpperCase();
    const rank = SEVERITY_RANK[sev] ?? 1;
    if (rank > maxRank) {
      maxRank = rank;
      maxLevel = sev;
    }
  }
  return maxLevel;
}

/**
 * Review a generated contract draft for missing, inconsistent, and non-standard terms.
 *
 * Enforces deterministic guardrails so unrestricted affiliate disclosure requests
 * (Section 4) can never be silently approved regardless of LLM output.
 */
export async function reviewContractRisk(
  { originalInputs, inputValidation, template, draftContract },
  options = {},
) {
  if (!draftContract || typeof draftContract.fullText !== 'string') {
    const err = new Error('draftContract with fullText is required for risk review.');
    err.statusCode = 400;
    err.code = 'RISK_REVIEW_MISSING_DRAFT';
    throw err;
  }

  const generateJson = options.generateJson || generateStructuredJson;
  const prompt = buildRiskReviewPrompt({
    originalInputs,
    inputValidation,
    template,
    draftContract,
  });

  if (!options.generateJson && !isGeminiConfigured()) {
    const affiliateRequested = hasAffiliateCarveOutInInputs(originalInputs, inputValidation);
    const riskFlags = affiliateRequested
      ? [{
          id: 'RISK-AFFILIATE-GUARDRAIL',
          code: 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
          category: 'PERMITTED_DISCLOSURES',
          severity: 'HIGH',
          section: 4,
          issue:
            'The requested affiliate carve-out permits disclosure without prior written consent.',
          evidence:
            inputValidation?.nonStandardClauses?.find(
              (clause) => clause.code === 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
            )?.requestedDeviation || String(originalInputs?.specialRequest || ''),
          standardPosition:
            'Section 4 requires prior written consent for disclosure to third parties.',
          recommendation:
            'Require legal approval and restrict any affiliate disclosure to a need-to-know basis with protective written confidentiality obligations.',
          approved: false,
          requiresLegalApproval: true,
          isApprovedContractualLanguage: false,
          proposedAlternative: PROPOSED_AFFILIATE_ALTERNATIVE,
        }]
      : [];
    return {
      agent: 'riskReviewAgent',
      model: 'deterministic-template-fallback',
      overallRiskLevel: affiliateRequested ? 'HIGH' : 'LOW',
      approvedForExecution: !affiliateRequested,
      humanReviewRequired: affiliateRequested,
      escalationRequired: false,
      riskFlags,
      missingItems: [],
      inconsistencies: [],
      nonStandardTerms: affiliateRequested
        ? ['Affiliate disclosure without prior written consent (requires legal approval).']
        : [],
      affiliateCarveOutCheck: {
        requestedInInput: affiliateRequested,
        detectedUnrestrictedInDraft: false,
        flaggedForLegalApproval: affiliateRequested,
      },
      selfReportedConfidence: 0.92,
      summary:
        'Deterministic Track A risk fallback completed because Gemini was not configured.',
    };
  }

  const { data, model } = await generateJson({
    systemInstruction: RISK_REVIEW_SYSTEM_INSTRUCTION,
    prompt,
    temperature: 0.05,
  });

  const riskFlags = Array.isArray(data.riskFlags)
    ? data.riskFlags.map((flag, index) => ({
        id: flag?.id || `RISK-${index + 1}`,
        code: String(flag?.code || 'GENERAL_RISK').toUpperCase(),
        category: flag?.category || 'OTHER',
        severity: String(flag?.severity || 'MEDIUM').toUpperCase(),
        section: flag?.section ?? null,
        issue: flag?.issue || 'Unspecified risk item.',
        evidence: flag?.evidence || '',
        standardPosition: flag?.standardPosition || '',
        proposedAlternative: flag?.proposedAlternative || null,
        isApprovedContractualLanguage: false,
        recommendation: flag?.recommendation || 'Review with legal counsel.',
        approved: Boolean(flag?.approved),
        requiresLegalApproval: Boolean(flag?.requiresLegalApproval),
      }))
    : [];

  const nonStandardTerms = Array.isArray(data.nonStandardTerms) ? [...data.nonStandardTerms] : [];
  const missingItems = Array.isArray(data.missingItems) ? [...data.missingItems] : [];
  const inconsistencies = Array.isArray(data.inconsistencies) ? [...data.inconsistencies] : [];

  // HARD GUARDRAIL: Never silently approve unrestricted affiliate disclosure carve-out (Section 4)
  const affiliateRequested = hasAffiliateCarveOutInInputs(originalInputs, inputValidation);
  const affiliateUnrestrictedInDraft = detectUnrestrictedAffiliateApprovalInDraft(
    draftContract.fullText,
  );

  if (affiliateRequested || affiliateUnrestrictedInDraft) {
    let matchedAffiliateFlag = false;
    for (const flag of riskFlags) {
      const isAffiliateFlag =
        flag.code.includes('AFFILIATE') || /\baffiliates?\b/i.test(flag.issue || '');
      if (isAffiliateFlag) {
        matchedAffiliateFlag = true;
        flag.section = 4;
        flag.approved = false;
        flag.requiresLegalApproval = true;
        flag.isApprovedContractualLanguage = false;
        if (!flag.proposedAlternative) {
          flag.proposedAlternative = PROPOSED_AFFILIATE_ALTERNATIVE;
        }
        if (affiliateUnrestrictedInDraft) {
          flag.severity = 'CRITICAL';
          flag.code = 'AFFILIATE_DISCLOSURE_UNAPPROVED_IN_DRAFT';
        } else if ((SEVERITY_RANK[flag.severity] ?? 0) < SEVERITY_RANK.HIGH) {
          flag.severity = 'HIGH';
        }
      }
    }

    if (!matchedAffiliateFlag) {
      riskFlags.unshift({
        id: 'RISK-AFFILIATE-GUARDRAIL',
        code: affiliateUnrestrictedInDraft
          ? 'AFFILIATE_DISCLOSURE_UNAPPROVED_IN_DRAFT'
          : 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
        category: 'PERMITTED_DISCLOSURES',
        severity: affiliateUnrestrictedInDraft ? 'CRITICAL' : 'HIGH',
        section: 4,
        issue: affiliateUnrestrictedInDraft
          ? 'Generated draft permits disclosure to affiliates without prior written consent in violation of standard NDA policy without legal approval.'
          : 'Receiving party requested disclosure of confidential information to affiliates without prior written consent (Section 4 special clause insertion point). Standard prior-written-consent language was preserved pending legal review.',
        evidence:
          inputValidation?.nonStandardClauses?.find(
            (c) => c.code === 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
          )?.requestedDeviation || String(originalInputs?.specialRequest || ''),
        standardPosition:
          'Under Section 4 and Section 5, third-party disclosures (including affiliates) require prior written consent from the Disclosing Party.',
        proposedAlternative: PROPOSED_AFFILIATE_ALTERNATIVE,
        isApprovedContractualLanguage: false,
        recommendation:
          'Do not approve unrestricted affiliate disclosure. Require legal counsel sign-off before inserting any affiliate language; consider the proposed restricted alternative requiring legitimate need to know and confidentiality obligations at least as protective as this Agreement.',
        approved: false,
        requiresLegalApproval: true,
      });
    }

    if (!nonStandardTerms.some((term) => /\baffiliates?\b/i.test(String(term)))) {
      nonStandardTerms.push(
        'Section 4 special clause request: unrestricted disclosure of confidential information to affiliates without prior written consent (requires legal approval).',
      );
    }
  }

  const computedHighest = highestSeverity(riskFlags);
  const reportedHighest = String(data.overallRiskLevel || 'LOW').toUpperCase();
  const overallRiskLevel =
    (SEVERITY_RANK[computedHighest] ?? 0) >= (SEVERITY_RANK[reportedHighest] ?? 0)
      ? computedHighest
      : reportedHighest;

  const hasCriticalFlag = riskFlags.some(
    (flag) => flag.severity === 'CRITICAL' && !flag.approved,
  );
  const hasHighOrApprovalFlag = riskFlags.some(
    (flag) =>
      flag.requiresLegalApproval ||
      ((flag.severity === 'HIGH' || flag.severity === 'CRITICAL') && !flag.approved),
  );

  const escalationRequired =
    Boolean(data.escalationRequired) || hasCriticalFlag || affiliateUnrestrictedInDraft;
  const humanReviewRequired =
    Boolean(data.humanReviewRequired) || hasHighOrApprovalFlag || escalationRequired;
  const approvedForExecution =
    !humanReviewRequired && !escalationRequired && Boolean(data.approvedForExecution);

  return {
    agent: 'riskReviewAgent',
    model,
    overallRiskLevel,
    approvedForExecution,
    humanReviewRequired,
    escalationRequired,
    riskFlags,
    missingItems,
    inconsistencies,
    nonStandardTerms,
    affiliateCarveOutCheck: {
      section: 4,
      requestedInInput: affiliateRequested,
      detectedUnrestrictedInDraft: affiliateUnrestrictedInDraft,
      flaggedForLegalApproval:
        affiliateRequested || affiliateUnrestrictedInDraft
          ? riskFlags.some(
              (f) =>
                (f.code.includes('AFFILIATE') || /\baffiliates?\b/i.test(f.issue || '')) &&
                !f.approved &&
                f.requiresLegalApproval,
            )
          : false,
      proposedAlternativeProvided:
        affiliateRequested || affiliateUnrestrictedInDraft
          ? riskFlags.some(
              (f) =>
                (f.code.includes('AFFILIATE') || /\baffiliates?\b/i.test(f.issue || '')) &&
                typeof f.proposedAlternative === 'string' &&
                f.proposedAlternative.length > 0 &&
                f.isApprovedContractualLanguage === false,
            )
          : false,
    },
    mutualConsistencyCheck: {
      detected: true,
      affectedSections: [4, 5],
      explanation: MUTUAL_CONSISTENCY_PROPOSED_WORDING.explanation,
      proposedBilateralWording: {
        section4: MUTUAL_CONSISTENCY_PROPOSED_WORDING.section4,
        section5: MUTUAL_CONSISTENCY_PROPOSED_WORDING.section5,
      },
      requiresLegalReview: true,
      isApprovedContractualLanguage: false,
      note: MUTUAL_CONSISTENCY_PROPOSED_WORDING.statusNote,
    },
    selfReportedConfidence: clampConfidence(data.selfReportedConfidence, 0.75),
    summary:
      typeof data.summary === 'string' && data.summary.trim()
        ? data.summary.trim()
        : 'Risk review completed with policy guardrails applied.',
  };
}

export const riskReviewAgent = {
  name: 'riskReviewAgent',
  description:
    'Reviews the generated 7-section Mutual NDA against original inputs and enforces non-silent flagging of Section 4 affiliate disclosure carve-outs with a proposed restricted alternative.',
  run: reviewContractRisk,
};

export default riskReviewAgent;
