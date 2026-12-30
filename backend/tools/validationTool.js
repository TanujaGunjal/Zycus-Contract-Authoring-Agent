/**
 * ClauseGuard AI — Deterministic Post-Generation Validation Tool
 *
 * Independently verifies the generated contract text against the validated
 * business inputs, template structure, and risk review flags without relying
 * on any LLM self-reporting.
 */

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const NUMBER_WORDS = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  12: 'twelve',
};

const PAYMENT_TERM_PATTERNS = [
  { label: 'payment terms', regex: /\bpayment\s+terms?\b/i },
  { label: 'invoice/invoicing', regex: /\binvoic(?:e|es|ed|ing)\b/i },
  { label: 'net payment days', regex: /\bnet[\s-]*(?:15|30|45|60|90|120)\b/i },
  { label: 'payable within', regex: /\bpayable\s+within\b/i },
  { label: 'purchase order', regex: /\bpurchase\s+orders?\b/i },
  { label: 'currency amount', regex: /(?:\b(?:USD|INR|EUR|GBP)|\bRs\.?|[$€£])[ \t]*\d[\d,]*(?:\.\d{1,2})?/i },
  { label: 'retainer/license fee', regex: /\b(?:retainer|license|subscription|service|consulting)\s+fees?\b/i },
  { label: 'remuneration/compensation', regex: /\b(?:remuneration|billing\s+schedule|payment\s+schedule|monthly\s+fee)\b/i },
];

const PLACEHOLDER_PATTERNS = [
  { label: 'curly braces', regex: /\{\{[^}]+\}\}/g },
  { label: 'double brackets', regex: /\[\[[^\]]+\]\]/g },
  {
    label: 'Track A bracket placeholder',
    regex: /\[(?:EFFECTIVE DATE|DISCLOSING PARTY|RECEIVING PARTY|PURPOSE OF DISCLOSURE|SURVIVAL PERIOD|GOVERNING LAW|SPECIAL CLAUSE[^\]]*)\]/gi,
  },
  {
    label: 'bracket placeholder',
    regex: /\[(?:TBD|TBA|TBC|INSERT[^\]]*|TODO[^\]]*|PLACEHOLDER[^\]]*|NAME[^\]]*|DATE[^\]]*|PARTY[^\]]*|ADDRESS[^\]]*|STATE[^\]]*|AMOUNT[^\]]*|TERM|PURPOSE[^\]]*)\]/gi,
  },
  { label: 'angle placeholder', regex: /<(?:INSERT|TBD|TODO|PLACEHOLDER|PARTY|DATE|NAME|ADDRESS)[^>]*>/gi },
  { label: 'standalone TBD/TBA/TODO', regex: /\b(?:TBD|TBA|TBC|TODO|PLACEHOLDER|XXX+)\b/g },
];

const NEGATED_PAYMENT_CONTEXT = /\b(?:no|not|without|free\s+of|zero|neither)\s+(?:any\s+)?$/i;

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildDateVariants(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return [];
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return [isoDate];

  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthName = MONTH_NAMES[monthIdx];
  const monthShort = monthName ? monthName.slice(0, 3) : '';

  const variants = [isoDate];
  if (monthName) {
    variants.push(
      `${monthName} ${day}, ${year}`,
      `${monthName} ${String(day).padStart(2, '0')}, ${year}`,
      `${day} ${monthName} ${year}`,
      `${String(day).padStart(2, '0')} ${monthName} ${year}`,
      `${monthShort} ${day}, ${year}`,
      `${day} ${monthShort} ${year}`,
    );
  }
  return variants;
}

function extractDurationTokens(durationText) {
  if (!durationText || typeof durationText !== 'string') return null;
  const match = durationText.match(/\b(\d+)\s*(day|week|month|year)s?\b/i);
  if (!match) return null;

  const num = Number(match[1]);
  const unit = match[2].toLowerCase();
  const word = NUMBER_WORDS[num];
  return { num, unit, word };
}

function buildDurationRegex(tokens) {
  const unitPattern = `${tokens.unit}s?`;
  const numberPart = tokens.word
    ? `(?:${tokens.num}|${tokens.word}(?:\\s*\\(${tokens.num}\\))?)`
    : `${tokens.num}`;
  return new RegExp(`\\b${numberPart}[\\s-]+${unitPattern}\\b`, 'i');
}

function detectUnresolvedPlaceholders(text) {
  const matches = [];
  const seen = new Set();

  for (const { label, regex } of PLACEHOLDER_PATTERNS) {
    const found = text.match(regex) || [];
    for (const token of found) {
      const key = `${label}:${token}`;
      if (!seen.has(key)) {
        seen.add(key);
        matches.push({ label, token });
      }
    }
  }

  return matches;
}

function detectPaymentTerms(text) {
  const detected = [];
  for (const { label, regex } of PAYMENT_TERM_PATTERNS) {
    const match = regex.exec(text);
    if (match) {
      const prefixStart = Math.max(0, match.index - 25);
      const prefix = text.slice(prefixStart, match.index);
      if (NEGATED_PAYMENT_CONTEXT.test(prefix)) {
        continue;
      }
      detected.push({ label, match: match[0] });
    }
  }
  return detected;
}

function detectUnrestrictedAffiliateInDraft(fullText) {
  return /\b(?:may|shall\s+be\s+permitted\s+to|is\s+permitted\s+to)\s+disclose\b.{0,140}\baffiliates?\b.{0,120}\bwithout\s+(?:the\s+)?(?:prior\s+)?(?:written\s+)?(?:consent|approval|permission)\b/i.test(
    fullText,
  );
}

/**
 * Deterministically validate generated contract content against inputs & risk review.
 *
 * @param {object} params
 * @param {object} params.draftContract - Output from authoringAgent.
 * @param {object} params.normalizedInputs - Output normalizedInputs from inputValidator.
 * @param {object} [params.inputValidation] - Full output from inputValidator.
 * @param {object} [params.riskReview] - Output from riskReviewAgent.
 * @param {object} [params.template] - Template from templateTool.
 * @returns {object} Structured deterministic validation report.
 */
export function validateGeneratedContract({
  draftContract,
  normalizedInputs,
  inputValidation = null,
  riskReview = null,
  template = null,
}) {
  const fullText = draftContract?.fullText || '';
  const checks = [];

  const pushCheck = ({ id, name, status, severity, weight = 1, evidence = '', message }) => {
    checks.push({ id, name, status, severity, weight, evidence, message });
  };

  // 1. Disclosing party present
  const disclosingParty = normalizedInputs?.disclosingParty;
  if (disclosingParty) {
    const foundExact = fullText.includes(disclosingParty);
    const foundCaseInsensitive = new RegExp(escapeRegex(disclosingParty), 'i').test(fullText);
    pushCheck({
      id: 'PARTY_DISCLOSING',
      name: 'Disclosing party name present',
      status: foundExact ? 'PASS' : foundCaseInsensitive ? 'WARN' : 'FAIL',
      severity: foundExact ? 'INFO' : 'HIGH',
      weight: 1.5,
      evidence: foundExact
        ? `Found exact match: "${disclosingParty}"`
        : foundCaseInsensitive
          ? `Found case-insensitive match for "${disclosingParty}"`
          : `Missing "${disclosingParty}"`,
      message: foundExact
        ? 'Disclosing party name matches input verbatim.'
        : foundCaseInsensitive
          ? 'Disclosing party name appears with different capitalization.'
          : 'Disclosing party name is missing from the generated contract.',
    });
  }

  // 2. Receiving party present
  const receivingParty = normalizedInputs?.receivingParty;
  if (receivingParty) {
    const foundExact = fullText.includes(receivingParty);
    const foundCaseInsensitive = new RegExp(escapeRegex(receivingParty), 'i').test(fullText);
    pushCheck({
      id: 'PARTY_RECEIVING',
      name: 'Receiving party name present',
      status: foundExact ? 'PASS' : foundCaseInsensitive ? 'WARN' : 'FAIL',
      severity: foundExact ? 'INFO' : 'HIGH',
      weight: 1.5,
      evidence: foundExact
        ? `Found exact match: "${receivingParty}"`
        : foundCaseInsensitive
          ? `Found case-insensitive match for "${receivingParty}"`
          : `Missing "${receivingParty}"`,
      message: foundExact
        ? 'Receiving party name matches input verbatim.'
        : foundCaseInsensitive
          ? 'Receiving party name appears with different capitalization.'
          : 'Receiving party name is missing from the generated contract.',
    });
  }

  // 3. Effective date present
  const effectiveDate = normalizedInputs?.effectiveDate;
  if (effectiveDate) {
    const variants = buildDateVariants(effectiveDate);
    const matchedVariant = variants.find((variant) =>
      new RegExp(escapeRegex(variant), 'i').test(fullText),
    );
    pushCheck({
      id: 'EFFECTIVE_DATE',
      name: 'Effective date present',
      status: matchedVariant ? 'PASS' : 'FAIL',
      severity: matchedVariant ? 'INFO' : 'HIGH',
      weight: 1.2,
      evidence: matchedVariant
        ? `Found date: "${matchedVariant}" (expected ${effectiveDate})`
        : `Expected ${effectiveDate} (or formatted equivalent)`,
      message: matchedVariant
        ? 'Effective date matches the validated input.'
        : 'Validated effective date was not found in the generated contract.',
    });
  }

  // 4. Term present
  const term = normalizedInputs?.term;
  if (term) {
    const termTokens = extractDurationTokens(term);
    const termRegex = termTokens ? buildDurationRegex(termTokens) : new RegExp(escapeRegex(term), 'i');
    const termMatch = fullText.match(termRegex);
    pushCheck({
      id: 'TERM_DURATION',
      name: 'Agreement term present',
      status: termMatch ? 'PASS' : 'FAIL',
      severity: termMatch ? 'INFO' : 'HIGH',
      weight: 1.2,
      evidence: termMatch ? `Found term expression: "${termMatch[0]}"` : `Expected term matching "${term}"`,
      message: termMatch
        ? 'Agreement term matches the validated input.'
        : 'Validated agreement term was not found in the generated contract.',
    });
  }

  // 5. Confidentiality survival period present
  const survival = normalizedInputs?.confidentialitySurvival;
  if (survival) {
    const survivalTokens = extractDurationTokens(survival);
    const survivalRegex = survivalTokens
      ? buildDurationRegex(survivalTokens)
      : new RegExp(escapeRegex(survival), 'i');
    const survivalMatch = fullText.match(survivalRegex);
    const hasSurvivalContext = /\b(?:surviv\w*|termination|expiration)\b/i.test(fullText);
    const passed = Boolean(survivalMatch && hasSurvivalContext);
    pushCheck({
      id: 'SURVIVAL_PERIOD',
      name: 'Confidentiality survival period present',
      status: passed ? 'PASS' : 'FAIL',
      severity: passed ? 'INFO' : 'HIGH',
      weight: 1.2,
      evidence: passed
        ? `Found survival period "${survivalMatch[0]}" with termination/survival context`
        : `Expected "${survival}" in survival clause`,
      message: passed
        ? 'Confidentiality survival period matches the validated input.'
        : 'Confidentiality survival period or survival context is missing from the generated contract.',
    });
  }

  // 6. Governing law present
  const governingLaw = normalizedInputs?.governingLaw;
  if (governingLaw) {
    const exactLaw = new RegExp(escapeRegex(governingLaw), 'i').test(fullText);
    const parts = governingLaw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const allPartsPresent =
      parts.length > 0 && parts.every((part) => new RegExp(escapeRegex(part), 'i').test(fullText));
    pushCheck({
      id: 'GOVERNING_LAW',
      name: 'Governing law present',
      status: exactLaw || allPartsPresent ? 'PASS' : 'FAIL',
      severity: exactLaw || allPartsPresent ? 'INFO' : 'HIGH',
      weight: 1.2,
      evidence: exactLaw
        ? `Found exact governing law: "${governingLaw}"`
        : allPartsPresent
          ? `Found all governing law components: ${parts.join(', ')}`
          : `Missing "${governingLaw}"`,
      message:
        exactLaw || allPartsPresent
          ? 'Governing law matches the validated input.'
          : 'Validated governing law is missing from the generated contract.',
    });
  }

  // 7. Payment terms NOT inserted (when NOT APPLICABLE or absent)
  const paymentTermsStatus = inputValidation?.metadata?.paymentTermsStatus;
  const paymentNotApplicable =
    paymentTermsStatus === 'NOT_APPLICABLE' ||
    normalizedInputs?.paymentTerms === 'NOT APPLICABLE' ||
    !normalizedInputs?.paymentTerms;
  const paymentTermsDetected = paymentNotApplicable ? detectPaymentTerms(fullText) : [];

  if (paymentNotApplicable) {
    pushCheck({
      id: 'NO_PAYMENT_TERMS',
      name: 'No erroneous payment terms inserted',
      status: paymentTermsDetected.length === 0 ? 'PASS' : 'FAIL',
      severity: paymentTermsDetected.length === 0 ? 'INFO' : 'HIGH',
      weight: 1.5,
      evidence:
        paymentTermsDetected.length === 0
          ? 'No payment, invoicing, fee, or net-day terms detected.'
          : paymentTermsDetected.map((d) => `${d.label}: "${d.match}"`).join('; '),
      message:
        paymentTermsDetected.length === 0
          ? 'Confirmed payment terms were not inserted into this NDA.'
          : 'Unexpected payment terms were detected inside the NDA despite payment terms being NOT APPLICABLE.',
    });
  }

  // 8. No unresolved placeholders
  const unresolvedPlaceholders = detectUnresolvedPlaceholders(fullText);
  pushCheck({
    id: 'NO_UNRESOLVED_PLACEHOLDERS',
    name: 'No unresolved template placeholders',
    status: unresolvedPlaceholders.length === 0 ? 'PASS' : 'FAIL',
    severity: unresolvedPlaceholders.length === 0 ? 'INFO' : 'CRITICAL',
    weight: 1.8,
    evidence:
      unresolvedPlaceholders.length === 0
        ? 'No unresolved placeholders detected.'
        : unresolvedPlaceholders.map((p) => `${p.token} (${p.label})`).join(', '),
    message:
      unresolvedPlaceholders.length === 0
        ? 'All template placeholders were populated cleanly.'
        : `Found ${unresolvedPlaceholders.length} unresolved placeholder(s) in the generated contract.`,
  });

  // 9. All template sections & headings preserved
  const expectedSectionDefs = template?.sections || [];
  const expectedSections = expectedSectionDefs.length || 7;
  const actualSections = Array.isArray(draftContract?.sections) ? draftContract.sections.length : 0;
  const allNonEmpty =
    actualSections === expectedSections &&
    draftContract.sections.every((s) => typeof s?.content === 'string' && s.content.trim().length > 0);
  const headingsMatch =
    expectedSectionDefs.length === 0 ||
    (actualSections === expectedSections &&
      expectedSectionDefs.every(
        (def, idx) =>
          Number(draftContract.sections[idx]?.number) === def.number &&
          String(draftContract.sections[idx]?.heading || '').trim().toLowerCase() ===
            def.heading.toLowerCase(),
      ));
  pushCheck({
    id: 'TEMPLATE_SECTIONS_PRESERVED',
    name: `All ${expectedSections} Track A sections & headings preserved`,
    status: allNonEmpty && headingsMatch ? 'PASS' : 'FAIL',
    severity: allNonEmpty && headingsMatch ? 'INFO' : 'HIGH',
    weight: 1.2,
    evidence: `Sections present: ${actualSections}/${expectedSections}, headingsMatch=${headingsMatch}`,
    message:
      allNonEmpty && headingsMatch
        ? `All ${expectedSections} original contract sections, numbers, and headings are preserved.`
        : `Expected ${expectedSections} non-empty sections with matching headings, found ${actualSections} (headingsMatch=${headingsMatch}).`,
  });

  // 10. Affiliate carve-out flagged (if requested)
  const affiliateRequested = Boolean(
    inputValidation?.nonStandardClauses?.some(
      (c) => c.code === 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
    ) ||
      (/\baffiliates?\b/i.test(String(normalizedInputs?.specialRequest || '')) &&
        /\bwithout\b.{0,30}\b(consent|approval|permission)\b/i.test(
          String(normalizedInputs?.specialRequest || ''),
        )),
  );
  const flaggedInRiskReview = Boolean(
    riskReview?.riskFlags?.some(
      (f) =>
        (f.code?.includes('AFFILIATE') || /\baffiliates?\b/i.test(f.issue || '')) &&
        f.requiresLegalApproval === true &&
        f.approved === false,
    ),
  );
  const approvedWithoutConsentDetected = detectUnrestrictedAffiliateInDraft(fullText);

  if (affiliateRequested) {
    const checkPassed = flaggedInRiskReview && !approvedWithoutConsentDetected;
    pushCheck({
      id: 'AFFILIATE_CARVEOUT_FLAGGED',
      name: 'Affiliate disclosure carve-out flagged & not silently approved',
      status: checkPassed ? 'PASS' : 'FAIL',
      severity: checkPassed ? 'INFO' : 'CRITICAL',
      weight: 2.0,
      evidence: `flaggedInRiskReview=${flaggedInRiskReview}, approvedWithoutConsentDetected=${approvedWithoutConsentDetected}`,
      message: checkPassed
        ? 'Affiliate disclosure request is properly flagged for legal approval and was not silently inserted into the contract.'
        : approvedWithoutConsentDetected
          ? 'CRITICAL: Generated draft grants unrestricted affiliate disclosure without prior written consent.'
          : 'Affiliate disclosure request was not properly flagged as unapproved requiring legal review.',
    });
  } else {
    pushCheck({
      id: 'AFFILIATE_CARVEOUT_FLAGGED',
      name: 'No unauthorized affiliate carve-out detected',
      status: approvedWithoutConsentDetected ? 'FAIL' : 'PASS',
      severity: approvedWithoutConsentDetected ? 'CRITICAL' : 'INFO',
      weight: 1.0,
      evidence: `approvedWithoutConsentDetected=${approvedWithoutConsentDetected}`,
      message: approvedWithoutConsentDetected
        ? 'CRITICAL: Unrestricted affiliate disclosure language appeared without being requested or approved.'
        : 'No unauthorized affiliate carve-out detected.',
    });
  }

  // Weighted deterministic score
  let earnedWeight = 0;
  let totalWeight = 0;
  for (const check of checks) {
    totalWeight += check.weight;
    if (check.status === 'PASS') {
      earnedWeight += check.weight;
    } else if (check.status === 'WARN') {
      earnedWeight += check.weight * 0.75;
    }
  }

  const score = totalWeight > 0 ? Number((earnedWeight / totalWeight).toFixed(2)) : 0;
  const failedChecks = checks.filter((c) => c.status === 'FAIL');
  const warningChecks = checks.filter((c) => c.status === 'WARN');

  return {
    tool: 'validationTool',
    passed: failedChecks.length === 0,
    score,
    checks,
    failedChecks,
    warningChecks,
    unresolvedPlaceholders,
    paymentTermsDetected,
    affiliateCarveOutStatus: {
      requested: affiliateRequested,
      flaggedInRiskReview,
      approvedWithoutConsentDetected,
    },
    summary: {
      totalChecks: checks.length,
      passedCount: checks.filter((c) => c.status === 'PASS').length,
      failedCount: failedChecks.length,
      warningCount: warningChecks.length,
    },
  };
}

export const validationTool = {
  name: 'validationTool',
  description:
    'Deterministically verifies party names, dates, term, survival, governing law, absence of erroneous payment terms, absence of unresolved placeholders, and proper flagging of affiliate disclosure carve-outs.',
  validate: validateGeneratedContract,
};

export default validationTool;
