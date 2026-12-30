/**
 * ClauseGuard AI — Input Validation Agent
 *
 * Deterministically validates contract authoring business inputs, flags
 * missing or ambiguous values, normalizes payment terms ("NOT APPLICABLE"
 * for NDAs), and detects non-standard requests (such as affiliate disclosure
 * without prior written consent).
 *
 * Design rules:
 * - Never invent missing business inputs.
 * - Only resolve dynamic dates when explicitly requested (e.g., "today's date").
 * - Return structured JSON suitable for API responses and downstream agents.
 */

const FIELD_ALIASES = {
  contractType: ['contractType', 'contract_type', 'Contract type', 'type'],
  disclosingParty: ['disclosingParty', 'disclosing_party', 'Disclosing party'],
  receivingParty: ['receivingParty', 'receiving_party', 'Receiving party'],
  effectiveDate: ['effectiveDate', 'effective_date', 'Effective date'],
  term: ['term', 'Term', 'duration', 'agreementTerm'],
  governingLaw: ['governingLaw', 'governing_law', 'Governing law', 'jurisdiction'],
  confidentialitySurvival: [
    'confidentialitySurvival',
    'confidentiality_survival',
    'Confidentiality survival',
    'survivalPeriod',
    'survival_period',
    'survival',
  ],
  purpose: ['purpose', 'Purpose', 'evaluationPurpose'],
  specialRequest: [
    'specialRequest',
    'special_request',
    'Special request',
    'specialRequests',
    'special_requests',
    'exceptions',
  ],
  paymentTerms: ['paymentTerms', 'payment_terms', 'Payment terms'],
};

const REQUIRED_FIELDS = [
  'contractType',
  'disclosingParty',
  'receivingParty',
  'effectiveDate',
  'term',
  'governingLaw',
  'confidentialitySurvival',
  'purpose',
];

const PLACEHOLDER_PATTERNS = [
  /^\s*(tbd|tba|tbc|n\/?a|pending|unknown|to be decided|to be determined|to be confirmed|none|\?+|x{2,}|-+)\s*$/i,
  /^\[[^\]]+\]$/,
  /^<[^>]+>$/,
  /^_{2,}$/,
];

const DYNAMIC_TODAY_PATTERN =
  /\b(today|today's\s+date|current\s+date|dynamic[_\s-]*today|generated\s+dynamically)\b/i;

const NOT_APPLICABLE_PATTERN =
  /^\s*(not\s+applicable|n\/?a|none|nil|no\s+payment(\s+terms)?|not\s+required|zero|no\s+fees?)(?:\b|[\s—–\-:;,]|$)/i;

const VAGUE_DATE_PATTERN =
  /\b(next\s+week|next\s+month|next\s+quarter|soon|asap|sometime|later|end\s+of\s+month|eom|eoy|q[1-4]|early|late|mid-?year)\b/i;

const VAGUE_DURATION_PATTERN =
  /^\s*(a\s+few|several|some|standard|reasonable|short|long|usual|customary|tbd|depends|flexible|ongoing|indefinite)\b/i;

const DURATION_WITH_NUMBER_PATTERN =
  /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(day|week|month|year)s?\b/i;

const VAGUE_PURPOSE_WORDS = new Set([
  'business',
  'discussion',
  'discussions',
  'evaluation',
  'general',
  'partnership',
  'collaboration',
  'exploration',
  'project',
  'vendor',
  'work',
  'misc',
  'miscellaneous',
  'other',
  'stuff',
]);

const GENERIC_JURISDICTIONS = new Set([
  'us',
  'u.s.',
  'u.s.a.',
  'usa',
  'united states',
  'united states of america',
  'uk',
  'united kingdom',
  'india',
  'canada',
  'australia',
  'eu',
  'europe',
  'european union',
  'international',
]);

const AFFILIATE_DISCLOSURE_PATTERN = /\baffiliates?\b/i;
const WITHOUT_CONSENT_PATTERN =
  /\b(without|no|waiv\w*|not\s+require|don'?t\s+require|unrestricted|auto(?:matic)?)\b.{0,40}\b(prior\s+)?(written\s+)?(consent|approval|permission|notice)\b|\bwithout\s+consent\b/i;

/**
 * Retrieve the first defined string/value from rawInputs across supported aliases.
 */
function pickFieldValue(rawInputs, fieldName) {
  const aliases = FIELD_ALIASES[fieldName] || [fieldName];
  for (const key of aliases) {
    if (Object.prototype.hasOwnProperty.call(rawInputs, key)) {
      const value = rawInputs[key];
      if (value !== undefined && value !== null) {
        if (typeof value === 'string') {
          const trimmed = value.trim();
          if (trimmed.length > 0) {
            return { provided: true, raw: trimmed, sourceKey: key };
          }
          return { provided: false, raw: null, sourceKey: key };
        }
        return { provided: true, raw: value, sourceKey: key };
      }
    }
  }
  return { provided: false, raw: null, sourceKey: null };
}

function isPlaceholder(value) {
  if (typeof value !== 'string') return false;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(value));
}

function formatLocalISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseAndValidateDate(rawDate, referenceDate) {
  if (DYNAMIC_TODAY_PATTERN.test(rawDate)) {
    const resolved = formatLocalISODate(referenceDate);
    return {
      valid: true,
      ambiguous: false,
      value: resolved,
      source: 'DYNAMIC_TODAY',
      raw: rawDate,
    };
  }

  if (VAGUE_DATE_PATTERN.test(rawDate)) {
    return {
      valid: false,
      ambiguous: true,
      value: null,
      reason: `Effective date "${rawDate}" is vague or relative. Provide an exact calendar date (YYYY-MM-DD) or explicitly specify "today's date".`,
      raw: rawDate,
    };
  }

  // Detect ambiguous numeric slash dates like 01/02/2026
  const slashMatch = rawDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const partA = Number(slashMatch[1]);
    const partB = Number(slashMatch[2]);
    if (partA <= 12 && partB <= 12 && partA !== partB) {
      return {
        valid: false,
        ambiguous: true,
        value: null,
        reason: `Effective date "${rawDate}" is ambiguous between MM/DD/YYYY and DD/MM/YYYY. Use ISO format YYYY-MM-DD.`,
        raw: rawDate,
      };
    }
  }

  // Strict ISO date check (YYYY-MM-DD)
  const isoMatch = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    ) {
      return {
        valid: true,
        ambiguous: false,
        value: rawDate,
        source: 'EXPLICIT_ISO',
        raw: rawDate,
      };
    }
    return {
      valid: false,
      ambiguous: false,
      value: null,
      reason: `Effective date "${rawDate}" is not a valid calendar date.`,
      raw: rawDate,
    };
  }

  const fallback = new Date(rawDate);
  if (!Number.isNaN(fallback.getTime())) {
    return {
      valid: true,
      ambiguous: false,
      value: formatLocalISODate(fallback),
      source: 'PARSED_DATE',
      raw: rawDate,
    };
  }

  return {
    valid: false,
    ambiguous: true,
    value: null,
    reason: `Effective date "${rawDate}" could not be parsed reliably. Use ISO format YYYY-MM-DD.`,
    raw: rawDate,
  };
}

function analyzeSpecialRequests(rawRequest) {
  const requests = Array.isArray(rawRequest)
    ? rawRequest.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : typeof rawRequest === 'string' && rawRequest.trim().length > 0
      ? [rawRequest.trim()]
      : [];

  const nonStandardClauses = [];
  const warnings = [];

  for (const requestText of requests) {
    const hasAffiliate = AFFILIATE_DISCLOSURE_PATTERN.test(requestText);
    const hasWithoutConsent = WITHOUT_CONSENT_PATTERN.test(requestText);

    if (hasAffiliate && hasWithoutConsent) {
      nonStandardClauses.push({
        code: 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
        category: 'PERMITTED_DISCLOSURES',
        severity: 'HIGH',
        section: 4,
        standardPosition:
          'Under Section 4 and Section 5, confidential information may only be disclosed to third parties (including affiliates) with prior written consent from the Disclosing Party, except for employees, officers, and professional advisors with a need to know and confidentiality obligations no less protective than this Agreement.',
        requestedDeviation: requestText,
        requiresLegalApproval: true,
        proposedAlternative:
          'In addition, the Receiving Party may disclose Confidential Information to its Affiliates strictly on a need-to-know basis solely for the Purpose, provided that each such Affiliate is bound by written confidentiality obligations at least as protective as this Agreement and the Receiving Party remains fully responsible and liable for any breach of this Agreement by its Affiliates.',
        isApprovedContractualLanguage: false,
        recommendation:
          'Do not insert unrestricted affiliate disclosure into Section 4. Flag for legal review and consider the proposed restricted alternative requiring legitimate need to know, equivalent written confidentiality obligations, and full breach liability.',
      });
      warnings.push({
        code: 'NON_STANDARD_AFFILIATE_DISCLOSURE',
        field: 'specialRequest',
        severity: 'HIGH',
        message:
          'Non-standard request detected: disclosure of confidential information to affiliates without prior written consent. Requires legal approval and should not be silently accepted.',
      });
    } else if (hasAffiliate) {
      warnings.push({
        code: 'AFFILIATE_DISCLOSURE_MENTIONED',
        field: 'specialRequest',
        severity: 'MEDIUM',
        message:
          'Special request mentions affiliate disclosures. Confirm whether prior written consent, need-to-know restrictions, and flow-down liability apply.',
      });
    }

    if (/\bperpetual|forever|indefinite\b/i.test(requestText)) {
      nonStandardClauses.push({
        code: 'PERPETUAL_CONFIDENTIALITY',
        category: 'SURVIVAL_TERM',
        severity: 'MEDIUM',
        standardPosition: 'Confidentiality survival is typically fixed-term (e.g., 2–5 years), with trade secrets protected for as long as they remain trade secrets.',
        requestedDeviation: requestText,
        requiresLegalApproval: true,
        recommendation: 'Confirm whether perpetual protection applies only to trade secrets or to all Confidential Information.',
      });
      warnings.push({
        code: 'NON_STANDARD_PERPETUAL_TERM',
        field: 'specialRequest',
        severity: 'MEDIUM',
        message: 'Special request references perpetual/indefinite obligations; requires legal confirmation.',
      });
    }

    if (/\b(one[- ]way|unilateral)\b/i.test(requestText)) {
      nonStandardClauses.push({
        code: 'UNILATERAL_CONFLICT',
        category: 'CONTRACT_STRUCTURE',
        severity: 'MEDIUM',
        standardPosition: 'Mutual NDAs impose reciprocal confidentiality obligations on both parties.',
        requestedDeviation: requestText,
        requiresLegalApproval: true,
        recommendation: 'Clarify whether the contract type should change from Mutual NDA to One-Way NDA.',
      });
      warnings.push({
        code: 'NON_STANDARD_UNILATERAL_REQUEST',
        field: 'specialRequest',
        severity: 'MEDIUM',
        message: 'Special request suggests unilateral/one-way terms, which may conflict with a Mutual NDA.',
      });
    }
  }

  return { requests, nonStandardClauses, warnings };
}

function isMutualNda(contractType) {
  if (!contractType) return false;
  return /\bmutual\b/i.test(contractType) && /\b(nda|non[- ]disclosure)\b/i.test(contractType);
}

/**
 * Validate and normalize ClauseGuard AI contract inputs.
 *
 * @param {Record<string, any>} rawInputs - Business input object for contract authoring.
 * @param {object} [options] - Optional execution overrides.
 * @param {Date} [options.referenceDate] - Reference date used when effectiveDate explicitly requests today's date.
 * @returns {object} Structured validation result JSON.
 */
export function validateContractInputs(rawInputs, options = {}) {
  const referenceDate =
    options.referenceDate instanceof Date && !Number.isNaN(options.referenceDate.getTime())
      ? options.referenceDate
      : new Date();

  if (!rawInputs || typeof rawInputs !== 'object' || Array.isArray(rawInputs)) {
    return {
      agent: 'inputValidator',
      validatedAt: referenceDate.toISOString(),
      isValid: false,
      readyForDrafting: false,
      requiresLegalReview: false,
      normalizedInputs: {},
      fieldStatuses: {},
      missingFields: [...REQUIRED_FIELDS],
      ambiguousFields: [],
      nonStandardClauses: [],
      warnings: [],
      errors: [
        {
          code: 'INVALID_INPUT_PAYLOAD',
          field: null,
          message: 'Contract inputs must be a non-null JSON object.',
        },
      ],
      summary: {
        requiredCount: REQUIRED_FIELDS.length,
        providedCount: 0,
        missingCount: REQUIRED_FIELDS.length,
        ambiguousCount: 0,
        nonStandardCount: 0,
        warningCount: 0,
        errorCount: 1,
      },
    };
  }

  const normalizedInputs = {};
  const fieldStatuses = {};
  const missingFields = [];
  const ambiguousFields = [];
  const warnings = [];
  const errors = [];

  // 1. Required fields check (never invent missing values)
  for (const field of REQUIRED_FIELDS) {
    const picked = pickFieldValue(rawInputs, field);

    if (!picked.provided) {
      normalizedInputs[field] = null;
      fieldStatuses[field] = 'MISSING';
      missingFields.push(field);
      continue;
    }

    if (typeof picked.raw !== 'string') {
      normalizedInputs[field] = null;
      fieldStatuses[field] = 'INVALID';
      errors.push({
        code: 'INVALID_FIELD_TYPE',
        field,
        message: `Field "${field}" must be a non-empty string.`,
      });
      continue;
    }

    if (isPlaceholder(picked.raw)) {
      normalizedInputs[field] = null;
      fieldStatuses[field] = 'AMBIGUOUS';
      ambiguousFields.push({
        field,
        rawValue: picked.raw,
        reason: `Field "${field}" contains a placeholder value ("${picked.raw}") rather than a finalized business input.`,
      });
      continue;
    }

    normalizedInputs[field] = picked.raw;
    fieldStatuses[field] = 'VALID';
  }

  // 2. Contract type normalization & check
  if (normalizedInputs.contractType) {
    if (isMutualNda(normalizedInputs.contractType)) {
      normalizedInputs.contractType = 'Mutual Non-Disclosure Agreement';
    } else if (!/\b(nda|non[- ]disclosure)\b/i.test(normalizedInputs.contractType)) {
      warnings.push({
        code: 'UNRECOGNIZED_CONTRACT_TYPE',
        field: 'contractType',
        severity: 'MEDIUM',
        message: `Contract type "${normalizedInputs.contractType}" does not appear to be a Mutual Non-Disclosure Agreement. Verify template compatibility.`,
      });
    }
  }

  // 3. Party checks
  if (
    normalizedInputs.disclosingParty &&
    normalizedInputs.receivingParty &&
    normalizedInputs.disclosingParty.toLowerCase() === normalizedInputs.receivingParty.toLowerCase()
  ) {
    fieldStatuses.receivingParty = 'INVALID';
    errors.push({
      code: 'IDENTICAL_PARTIES',
      field: 'receivingParty',
      message: 'Disclosing party and receiving party cannot be the same entity.',
    });
  }

  if (
    isMutualNda(normalizedInputs.contractType) &&
    normalizedInputs.disclosingParty &&
    normalizedInputs.receivingParty
  ) {
    warnings.push({
      code: 'MUTUAL_NDA_PARTY_LABELS',
      field: 'disclosingParty',
      severity: 'INFO',
      message: `Mutual NDAs are typically reciprocal (each party may disclose and receive confidential information). Confirm whether ${normalizedInputs.disclosingParty} and ${normalizedInputs.receivingParty} should be referenced mutually rather than strictly as "Disclosing Party" and "Receiving Party".`,
    });
  }

  // 4. Effective date validation (only resolves dynamically when explicitly requested)
  let effectiveDateMeta = null;
  if (normalizedInputs.effectiveDate) {
    const dateCheck = parseAndValidateDate(normalizedInputs.effectiveDate, referenceDate);
    if (dateCheck.valid) {
      normalizedInputs.effectiveDate = dateCheck.value;
      effectiveDateMeta = {
        rawInput: dateCheck.raw,
        resolvedDate: dateCheck.value,
        resolutionSource: dateCheck.source,
      };
      if (dateCheck.source === 'DYNAMIC_TODAY') {
        warnings.push({
          code: 'DYNAMIC_EFFECTIVE_DATE',
          field: 'effectiveDate',
          severity: 'INFO',
          message: `Effective date was dynamically generated as ${dateCheck.value} per explicit input instruction.`,
        });
      }
    } else if (dateCheck.ambiguous) {
      normalizedInputs.effectiveDate = null;
      fieldStatuses.effectiveDate = 'AMBIGUOUS';
      ambiguousFields.push({
        field: 'effectiveDate',
        rawValue: dateCheck.raw,
        reason: dateCheck.reason,
      });
    } else {
      normalizedInputs.effectiveDate = null;
      fieldStatuses.effectiveDate = 'INVALID';
      errors.push({
        code: 'INVALID_EFFECTIVE_DATE',
        field: 'effectiveDate',
        message: dateCheck.reason,
      });
    }
  }

  // 5. Term ambiguity checks
  if (normalizedInputs.term) {
    if (
      VAGUE_DURATION_PATTERN.test(normalizedInputs.term) ||
      !DURATION_WITH_NUMBER_PATTERN.test(normalizedInputs.term)
    ) {
      fieldStatuses.term = 'AMBIGUOUS';
      ambiguousFields.push({
        field: 'term',
        rawValue: normalizedInputs.term,
        reason: `Term "${normalizedInputs.term}" does not specify a clear numeric duration (e.g., "2 years").`,
      });
    }
  }

  // 6. Confidentiality survival ambiguity checks
  if (normalizedInputs.confidentialitySurvival) {
    if (
      VAGUE_DURATION_PATTERN.test(normalizedInputs.confidentialitySurvival) ||
      !DURATION_WITH_NUMBER_PATTERN.test(normalizedInputs.confidentialitySurvival)
    ) {
      fieldStatuses.confidentialitySurvival = 'AMBIGUOUS';
      ambiguousFields.push({
        field: 'confidentialitySurvival',
        rawValue: normalizedInputs.confidentialitySurvival,
        reason: `Confidentiality survival "${normalizedInputs.confidentialitySurvival}" does not specify a clear numeric duration (e.g., "3 years after termination").`,
      });
    }
  }

  // 7. Governing law ambiguity checks
  if (normalizedInputs.governingLaw) {
    const normalizedLaw = normalizedInputs.governingLaw.toLowerCase().trim();
    if (GENERIC_JURISDICTIONS.has(normalizedLaw)) {
      fieldStatuses.governingLaw = 'AMBIGUOUS';
      ambiguousFields.push({
        field: 'governingLaw',
        rawValue: normalizedInputs.governingLaw,
        reason: `Governing law "${normalizedInputs.governingLaw}" is too broad. Specify the state, province, or jurisdiction (e.g., "State of Delaware, USA").`,
      });
    }
  }

  // 8. Purpose ambiguity checks
  if (normalizedInputs.purpose) {
    const lowerPurpose = normalizedInputs.purpose.toLowerCase().trim();
    const wordCount = lowerPurpose.split(/\s+/).filter(Boolean).length;
    if (
      wordCount < 3 ||
      lowerPurpose.length < 15 ||
      VAGUE_PURPOSE_WORDS.has(lowerPurpose)
    ) {
      fieldStatuses.purpose = 'AMBIGUOUS';
      ambiguousFields.push({
        field: 'purpose',
        rawValue: normalizedInputs.purpose,
        reason: `Purpose "${normalizedInputs.purpose}" is too brief or generic. Specify the concrete business evaluation or relationship context.`,
      });
    }
  }

  // 9. Payment terms check (recognize NOT APPLICABLE for NDAs)
  const paymentPick = pickFieldValue(rawInputs, 'paymentTerms');
  if (!paymentPick.provided) {
    normalizedInputs.paymentTerms = null;
    fieldStatuses.paymentTerms = 'NOT_PROVIDED';
    if (isMutualNda(normalizedInputs.contractType)) {
      warnings.push({
        code: 'PAYMENT_TERMS_UNSPECIFIED',
        field: 'paymentTerms',
        severity: 'INFO',
        message:
          'Payment terms were not provided. NDAs typically have no payment obligations; confirm "NOT APPLICABLE" explicitly rather than assuming.',
      });
    }
  } else if (typeof paymentPick.raw === 'string' && NOT_APPLICABLE_PATTERN.test(paymentPick.raw)) {
    normalizedInputs.paymentTerms = 'NOT APPLICABLE';
    fieldStatuses.paymentTerms = 'NOT_APPLICABLE';
    warnings.push({
      code: 'PAYMENT_TERMS_NOT_APPLICABLE',
      field: 'paymentTerms',
      severity: 'INFO',
      message: 'Payment terms recognized and normalized as NOT APPLICABLE for this NDA.',
    });
  } else {
    normalizedInputs.paymentTerms = String(paymentPick.raw);
    fieldStatuses.paymentTerms = 'PROVIDED';
    if (isMutualNda(normalizedInputs.contractType)) {
      warnings.push({
        code: 'UNEXPECTED_PAYMENT_TERMS_IN_NDA',
        field: 'paymentTerms',
        severity: 'MEDIUM',
        message: `Payment terms ("${normalizedInputs.paymentTerms}") were provided for a Mutual NDA. NDAs normally do not include payment obligations; confirm whether this belongs in a commercial agreement (e.g., MSA/SOW).`,
      });
    }
  }

  // 10. Special request analysis (flag non-standard clauses)
  const specialPick = pickFieldValue(rawInputs, 'specialRequest');
  const specialAnalysis = analyzeSpecialRequests(specialPick.provided ? specialPick.raw : null);
  normalizedInputs.specialRequest =
    specialAnalysis.requests.length === 0
      ? null
      : specialAnalysis.requests.length === 1
        ? specialAnalysis.requests[0]
        : specialAnalysis.requests;
  fieldStatuses.specialRequest =
    specialAnalysis.requests.length === 0
      ? 'NONE'
      : specialAnalysis.nonStandardClauses.length > 0
        ? 'NON_STANDARD_FLAGGED'
        : 'PROVIDED';

  warnings.push(...specialAnalysis.warnings);

  // 11. Remind about execution details not invented by validator
  const missingExecutionDetails = [];
  for (const optionalKey of ['disclosingPartyAddress', 'receivingPartyAddress', 'signatories']) {
    if (!rawInputs[optionalKey]) {
      missingExecutionDetails.push(optionalKey);
    }
  }
  if (missingExecutionDetails.length > 0) {
    warnings.push({
      code: 'EXECUTION_DETAILS_NOT_PROVIDED',
      field: null,
      severity: 'INFO',
      message: `Optional execution details (${missingExecutionDetails.join(', ')}) were not supplied and were intentionally left blank rather than invented. Supply them before final execution.`,
    });
  }

  // 12. Overall statuses
  const isValid = missingFields.length === 0 && errors.length === 0;
  const requiresLegalReview = specialAnalysis.nonStandardClauses.length > 0;
  const readyForDrafting = isValid && ambiguousFields.length === 0;

  return {
    agent: 'inputValidator',
    validatedAt: referenceDate.toISOString(),
    isValid,
    readyForDrafting,
    requiresLegalReview,
    normalizedInputs,
    metadata: {
      effectiveDate: effectiveDateMeta,
      paymentTermsStatus: fieldStatuses.paymentTerms,
      contractCategory: isMutualNda(normalizedInputs.contractType) ? 'MUTUAL_NDA' : 'OTHER',
      missingExecutionDetails,
    },
    fieldStatuses,
    missingFields,
    ambiguousFields,
    nonStandardClauses: specialAnalysis.nonStandardClauses,
    warnings,
    errors,
    summary: {
      requiredCount: REQUIRED_FIELDS.length,
      providedCount: REQUIRED_FIELDS.length - missingFields.length,
      missingCount: missingFields.length,
      ambiguousCount: ambiguousFields.length,
      nonStandardCount: specialAnalysis.nonStandardClauses.length,
      warningCount: warnings.length,
      errorCount: errors.length,
    },
  };
}

export const inputValidator = {
  name: 'inputValidator',
  description:
    'Validates required contract authoring inputs, identifies missing or ambiguous fields, normalizes payment terms as NOT APPLICABLE for NDAs, and flags non-standard clause requests such as affiliate disclosure without prior written consent.',
  requiredFields: REQUIRED_FIELDS,
  validate: validateContractInputs,
};

export default inputValidator;
