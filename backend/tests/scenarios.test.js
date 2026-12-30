import test from 'node:test';
import assert from 'node:assert/strict';
import { orchestrateContractGeneration } from '../services/contractOrchestrator.js';
import {
  recordReviewDecision,
  saveContractRecord,
} from '../services/contractStore.js';
import { generateContractDocx } from '../services/documentGenerator.js';
import { PROPOSED_AFFILIATE_ALTERNATIVE } from '../tools/templateTool.js';

const BASE_TRACK_A_INPUTS = {
  contractType: 'Mutual Non-Disclosure Agreement',
  disclosingParty: 'Zycus Inc.',
  receivingParty: 'Northwind Vendor Solutions Pvt. Ltd.',
  effectiveDate: "To be filled — use today's date",
  term: '2 years from effective date',
  governingLaw: 'State of Delaware, USA',
  confidentialitySurvival: '3 years after termination',
  purpose: 'Evaluating a potential vendor relationship for procurement software integration',
  specialRequest: '',
  paymentTerms: 'Not applicable — this is an NDA, not a commercial agreement',
};

function createDeterministicMockGemini({ includeAffiliateFlag = false } = {}) {
  return async ({ prompt }) => {
    const parsed = JSON.parse(prompt);
    if (parsed.template) {
      const i = parsed.validatedInputs;
      const termShort = i.term.replace(/\s+from\s+(the\s+)?effective\s+date$/i, '');
      const survivalShort = i.confidentialitySurvival.replace(/\s+after\s+termination$/i, '');
      const fill = (text) =>
        text
          .replaceAll('[EFFECTIVE DATE]', i.effectiveDate)
          .replaceAll('[DISCLOSING PARTY]', i.disclosingParty)
          .replaceAll('[RECEIVING PARTY]', i.receivingParty)
          .replaceAll('[PURPOSE OF DISCLOSURE]', 'a potential vendor relationship for procurement software integration')
          .replaceAll('[TERM]', termShort)
          .replaceAll('[SURVIVAL PERIOD]', survivalShort)
          .replaceAll('[GOVERNING LAW]', `the ${i.governingLaw}`)
          .replaceAll(' [SPECIAL CLAUSE, IF ANY]', '');

      return {
        model: 'mock-gemini-3.5-flash-lite',
        data: {
          title: parsed.template.title,
          preamble: fill(parsed.template.preamble),
          sections: parsed.template.sections.map((s) => ({
            number: s.number,
            heading: s.heading,
            content: fill(s.templateText),
          })),
          signatureBlock: fill(parsed.template.signatureBlock),
          populatedPlaceholders: {
            '[EFFECTIVE DATE]': i.effectiveDate,
            '[DISCLOSING PARTY]': i.disclosingParty,
            '[RECEIVING PARTY]': i.receivingParty,
            '[PURPOSE OF DISCLOSURE]': i.purpose,
            '[TERM]': termShort,
            '[SURVIVAL PERIOD]': survivalShort,
            '[GOVERNING LAW]': i.governingLaw,
          },
          unpopulatedPlaceholders: [],
          incorporatedDeviations: [],
          flaggedDeviations: [],
          assumptions: [],
          selfReportedConfidence: 0.96,
          notes: [],
        },
      };
    }

    return {
      model: 'mock-gemini-3.5-flash-lite',
      data: {
        overallRiskLevel: includeAffiliateFlag ? 'HIGH' : 'LOW',
        approvedForExecution: !includeAffiliateFlag,
        humanReviewRequired: includeAffiliateFlag,
        escalationRequired: false,
        riskFlags: includeAffiliateFlag
          ? [
              {
                id: 'RF-001',
                code: 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
                category: 'PERMITTED_DISCLOSURES',
                severity: 'HIGH',
                section: 4,
                issue:
                  'Receiving party requested a carve-out allowing disclosure to affiliates without prior written consent.',
                evidence: 'Section 4 vs special request',
                standardPosition: 'Prior written consent required under Section 4.',
                proposedAlternative: PROPOSED_AFFILIATE_ALTERNATIVE,
                isApprovedContractualLanguage: false,
                recommendation: 'Require human legal review before modifying Section 4.',
                approved: false,
                requiresLegalApproval: true,
              },
            ]
          : [],
        missingItems: [],
        inconsistencies: [],
        nonStandardTerms: includeAffiliateFlag
          ? ['Affiliate disclosure without prior written consent']
          : [],
        selfReportedConfidence: 0.95,
        summary: 'Review completed.',
      },
    };
  };
}

test('Scenario A: Missing company name results in BLOCKED and does not invent information', async () => {
  let aiCalled = false;
  const result = await orchestrateContractGeneration(
    {
      ...BASE_TRACK_A_INPUTS,
      receivingParty: '',
    },
    {
      generateJson: async () => {
        aiCalled = true;
        throw new Error('Gemini must not be called when inputs are blocked');
      },
    },
  );

  assert.equal(aiCalled, false);
  assert.equal(result.status, 'VALIDATION_FAILED');
  assert.equal(result.workflowStatus.status, 'BLOCKED');
  assert.equal(result.contract, null);
  assert.equal(result.inputValidation.normalizedInputs.receivingParty, null);
  assert.ok(result.inputValidation.missingFields.includes('receivingParty'));
  assert.ok(
    result.workflowStatus.reasons.some((r) => /receivingParty/i.test(r)),
  );
});

test('Scenario B: Ambiguous term "a few years" results in BLOCKED and requests clarification', async () => {
  let aiCalled = false;
  const result = await orchestrateContractGeneration(
    {
      ...BASE_TRACK_A_INPUTS,
      term: 'a few years',
    },
    {
      generateJson: async () => {
        aiCalled = true;
        throw new Error('Gemini must not be called for ambiguous term');
      },
    },
  );

  assert.equal(aiCalled, false);
  assert.equal(result.status, 'VALIDATION_FAILED');
  assert.equal(result.workflowStatus.status, 'BLOCKED');
  assert.equal(result.contract, null);
  assert.ok(result.inputValidation.ambiguousFields.some((f) => f.field === 'term'));
  assert.ok(
    result.workflowStatus.reasons.some((r) => /a few years/i.test(r)),
  );
});

test('Scenario C: Payment terms "Net 15" are recognized as non-applicable to an NDA and excluded from contract text', async () => {
  const result = await orchestrateContractGeneration(
    {
      ...BASE_TRACK_A_INPUTS,
      paymentTerms: 'Net 15',
    },
    {
      generateJson: createDeterministicMockGemini({ includeAffiliateFlag: false }),
    },
  );

  assert.equal(result.status, 'COMPLETED');
  assert.equal(result.workflowStatus.status, 'READY');
  assert.ok(
    result.inputValidation.warnings.some(
      (w) =>
        w.code === 'UNEXPECTED_PAYMENT_TERMS_IN_NDA' &&
        /NDAs normally do not include payment obligations/i.test(w.message),
    ),
  );
  assert.equal(result.validationResults.passed, true);
  assert.equal(result.validationResults.paymentTermsDetected.length, 0);
  assert.equal(/\bNet\s*15\b/i.test(result.contract.fullText), false);
});

test('Scenario D: Affiliate disclosure request results in NEEDS REVIEW, HIGH risk flag, and retains standard wording', async () => {
  const result = await orchestrateContractGeneration(
    {
      ...BASE_TRACK_A_INPUTS,
      specialRequest:
        'Receiving party wants a carve-out allowing disclosure to their affiliates without prior written consent',
    },
    {
      generateJson: createDeterministicMockGemini({ includeAffiliateFlag: true }),
    },
  );

  assert.equal(result.status, 'COMPLETED');
  assert.equal(result.workflowStatus.status, 'NEEDS REVIEW');
  assert.equal(result.riskFlags[0].severity, 'HIGH');
  assert.equal(result.riskFlags[0].approved, false);
  assert.equal(result.riskFlags[0].requiresLegalApproval, true);
  assert.equal(
    result.contract.sections[3].content,
    'The Receiving Party shall not disclose Confidential Information to any third party without the prior written consent of the Disclosing Party, except as expressly permitted under Section 5.',
  );
  assert.equal(result.validationResults.passed, true);
});

test('Scenario E: Editing a proposed clause preserves AI suggestion, saves edited text, generates revised DOCX, and prevents duplicate decisions', async () => {
  const result = await orchestrateContractGeneration(
    {
      ...BASE_TRACK_A_INPUTS,
      specialRequest:
        'Receiving party wants a carve-out allowing disclosure to their affiliates without prior written consent',
    },
    {
      generateJson: createDeterministicMockGemini({ includeAffiliateFlag: true }),
    },
  );

  const saved = saveContractRecord(result, BASE_TRACK_A_INPUTS);
  assert.equal(saved.reviewStatus, 'PENDING_REVIEW');

  // Empty edited text must fail validation
  assert.throws(
    () =>
      recordReviewDecision(saved.id, {
        decision: 'APPROVED',
        editedClause: '   ',
      }),
    (err) => err.code === 'EMPTY_EDITED_CLAUSE' && err.statusCode === 400,
  );

  const customEditedClause =
    'Receiving Party may disclose Confidential Information solely to wholly-owned Affiliates on a strict need-to-know basis, provided prior written notice is given and full breach liability applies.';

  const updated = recordReviewDecision(saved.id, {
    decision: 'APPROVED',
    reviewer: 'Legal Reviewer',
    comment: 'Approved with wholly-owned restriction.',
    wordingOption: 'BILATERAL_SECTIONS_4_AND_5',
    editedClause: customEditedClause,
  });

  assert.equal(updated.reviewStatus, 'APPROVED');
  assert.equal(updated.reviewDecision.wasEditedByReviewer, true);
  assert.equal(
    updated.reviewDecision.originalProposedAlternative,
    PROPOSED_AFFILIATE_ALTERNATIVE,
  );
  assert.equal(updated.reviewDecision.editedProposedAlternative, customEditedClause);
  assert.equal(updated.reviewDecision.finalApprovedWording, customEditedClause);
  assert.equal(updated.reviewDecision.wordingOption, 'BILATERAL_SECTIONS_4_AND_5');

  // Original standard contract stays untouched; revisedContract includes edited wording
  assert.equal(updated.contract.sections[3].content.includes(customEditedClause), false);
  assert.equal(updated.revisedContract.sections[3].content.includes(customEditedClause), true);
  assert.equal(updated.revisedContract.sections[3].content.includes('Neither Party'), true);

  // Duplicate decision must be rejected with 409
  assert.throws(
    () =>
      recordReviewDecision(saved.id, {
        decision: 'REJECTED',
      }),
    (err) => err.code === 'DUPLICATE_REVIEW_DECISION' && err.statusCode === 409,
  );

  // Verify DOCX generation on revised contract
  const { buffer, sectionCount } = await generateContractDocx({
    contract: updated.revisedContract,
    inputValidation: updated.inputValidation,
    riskFlags: updated.riskFlags,
    humanReview: updated.humanReview,
    confidence: updated.confidence,
    reviewStatus: updated.reviewStatus,
    reviewDecision: updated.reviewDecision,
  });
  assert.equal(sectionCount, 7);
  assert.equal(buffer.subarray(0, 4).toString('hex'), '504b0304');
});
