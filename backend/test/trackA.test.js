import assert from 'node:assert/strict';
import test from 'node:test';
import { orchestrateContractGeneration } from '../services/contractOrchestrator.js';
import { generateContractDocx } from '../services/documentGenerator.js';

test('Track A sample generates a valid 7-section NDA and DOCX', async () => {
  const rawInputs = {
    contractType: 'Mutual Non-Disclosure Agreement',
    disclosingParty: 'Zycus Inc.',
    receivingParty: 'Northwind Vendor Solutions Pvt. Ltd.',
    effectiveDate: "Today's date, generated dynamically",
    term: '2 years from effective date',
    governingLaw: 'State of Delaware, USA',
    confidentialitySurvival: '3 years after termination',
    purpose: 'Evaluating a potential vendor relationship for procurement software integration',
    specialRequest:
      'Receiving party wants a carve-out allowing disclosure to affiliates without prior written consent',
    paymentTerms: 'Not applicable',
  };

  const generateJson = async ({ prompt }) => {
    const request = JSON.parse(prompt);
    if (String(request.task).startsWith('Populate')) {
      const inputs = request.validatedInputs;
      const template = request.template;
      const purpose = inputs.purpose.replace(/^(Evaluating|Exploring)\s+/i, '');
      const term = inputs.term.replace(/\s+from\s+(the\s+)?effective\s+date$/i, '');
      const survival = inputs.confidentialitySurvival.replace(
        /\s+after\s+termination$/i,
        '',
      );

      const replace = (text) =>
        text
          .replaceAll('[EFFECTIVE DATE]', inputs.effectiveDate)
          .replaceAll('[DISCLOSING PARTY]', inputs.disclosingParty)
          .replaceAll('[RECEIVING PARTY]', inputs.receivingParty)
          .replaceAll('[PURPOSE OF DISCLOSURE]', purpose)
          .replaceAll('[TERM]', term)
          .replaceAll('[SURVIVAL PERIOD]', survival)
          .replaceAll('[GOVERNING LAW]', inputs.governingLaw)
          .replace('[SPECIAL CLAUSE, IF ANY]', '');

      return {
        model: 'verification-fixture',
        data: {
          title: template.title,
          preamble: replace(template.preamble),
          sections: template.sections.map((section) => ({
            number: section.number,
            heading: section.heading,
            content: replace(section.templateText),
          })),
          signatureBlock: replace(template.signatureBlock),
          populatedPlaceholders: {},
          unpopulatedPlaceholders: [],
          incorporatedDeviations: [],
          flaggedDeviations: [],
          assumptions: [],
          selfReportedConfidence: 0.99,
          notes: [],
        },
      };
    }

    return {
      model: 'verification-fixture',
      data: {
        overallRiskLevel: 'HIGH',
        approvedForExecution: false,
        humanReviewRequired: true,
        escalationRequired: false,
        riskFlags: [
          {
            id: 'AFFILIATE-REVIEW',
            code: 'AFFILIATE_DISCLOSURE_WITHOUT_CONSENT',
            category: 'PERMITTED_DISCLOSURES',
            severity: 'HIGH',
            section: 4,
            issue:
              'Affiliate disclosure without prior written consent requires legal review.',
            evidence: request.originalInputs.specialRequest,
            standardPosition: 'Prior written consent is required.',
            recommendation: 'Obtain legal approval before changing Section 4.',
            approved: false,
            requiresLegalApproval: true,
          },
        ],
        missingItems: [],
        inconsistencies: [],
        nonStandardTerms: ['Affiliate disclosure without prior written consent'],
        selfReportedConfidence: 0.99,
        summary: 'Affiliate carve-out held for human review.',
      },
    };
  };

  const result = await orchestrateContractGeneration(rawInputs, { generateJson });

  assert.equal(result.status, 'COMPLETED');
  assert.equal(result.contract.sections.length, 7);
  assert.equal(result.inputValidation.normalizedInputs.disclosingParty, 'Zycus Inc.');
  assert.equal(
    result.inputValidation.normalizedInputs.receivingParty,
    'Northwind Vendor Solutions Pvt. Ltd.',
  );
  assert.match(result.inputValidation.normalizedInputs.effectiveDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(result.inputValidation.normalizedInputs.term, /^2 years/i);
  assert.match(result.inputValidation.normalizedInputs.confidentialitySurvival, /^3 years/i);
  assert.match(result.inputValidation.normalizedInputs.governingLaw, /Delaware/i);
  assert.equal(result.validationResults.paymentTermsDetected.length, 0);
  assert.equal(result.validationResults.unresolvedPlaceholders.length, 0);
  assert.equal(result.validationResults.affiliateCarveOutStatus.requested, true);
  assert.equal(result.validationResults.affiliateCarveOutStatus.flaggedInRiskReview, true);
  assert.equal(
    result.validationResults.affiliateCarveOutStatus.approvedWithoutConsentDetected,
    false,
  );
  assert.equal(result.validationResults.passed, true);

  const docx = await generateContractDocx({
    contract: result.contract,
    inputValidation: result.inputValidation,
    riskFlags: result.riskFlags,
    humanReview: result.humanReview,
    confidence: result.confidence,
  });

  assert.equal(docx.buffer.subarray(0, 2).toString(), 'PK');
  assert.ok(docx.buffer.length > 1000);
  assert.equal(docx.sectionCount, 7);
});
