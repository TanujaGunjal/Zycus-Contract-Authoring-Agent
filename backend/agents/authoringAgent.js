import { generateStructuredJson, isGeminiConfigured } from '../services/geminiClient.js';
import { PROPOSED_AFFILIATE_ALTERNATIVE } from '../tools/templateTool.js';

const AUTHORING_SYSTEM_INSTRUCTION = `You are the ClauseGuard AI Contract Authoring Agent.
Your responsibility is to populate the official Zycus Track A Mutual Non-Disclosure Agreement (NDA) template using ONLY validated business inputs.

Strict rules:
1. Preserve the exact title ("MUTUAL NON-DISCLOSURE AGREEMENT"), preamble, ALL seven sections in exact order, exact numbering (1..7), exact section headings, and original contractual wording.
   - Section 1: Purpose
   - Section 2: Confidential Information
   - Section 3: Term
   - Section 4: Restrictions on Use and Disclosure
   - Section 5: Permitted Disclosures
   - Section 6: Governing Law
   - Section 7: Signatures
2. Replace every bracketed placeholder accurately:
   - [EFFECTIVE DATE]
   - [DISCLOSING PARTY]
   - [RECEIVING PARTY]
   - [PURPOSE OF DISCLOSURE] (when it follows "wish to explore ", omit redundant leading "Evaluating " or "Exploring ", e.g., for "Evaluating a potential vendor relationship for procurement software integration", write "explore a potential vendor relationship for procurement software integration")
   - [TERM] (avoid duplicating "from the Effective Date" — if input says "2 years from effective date", fill "2 years" so Section 3 reads "for 2 years from the Effective Date.")
   - [SURVIVAL PERIOD] (avoid duplicating "termination" — if input says "3 years after termination", fill "3 years" so Section 3 reads "The obligations of confidentiality shall survive termination for a period of 3 years.")
   - [GOVERNING LAW] (use grammatically natural phrasing with "the", e.g., "the laws of the State of Delaware, USA" when input is "State of Delaware, USA")
   - [SPECIAL CLAUSE, IF ANY] in Section 4: REMOVE this placeholder completely. NEVER leave it literal.
3. DO NOT invent additional contractual provisions, extra sections, addresses, entity registration numbers, signatory names, or titles.
4. DO NOT insert payment terms, fees, invoicing, compensation, or net-payment clauses when paymentTerms is NOT APPLICABLE or absent.
5. For any requested unrestricted affiliate disclosure without prior written consent:
   - DO NOT insert it into Section 4 or anywhere in the approved contract text.
   - Keep Section 4 strictly at its original standard wording:
     "The Receiving Party shall not disclose Confidential Information to any third party without the prior written consent of the Disclosing Party, except as expressly permitted under Section 5."
   - Put the requested deviation inside "flaggedDeviations" with "approved": false, "requiresLegalApproval": true, "isApprovedContractualLanguage": false, and a "proposedAlternative" requiring affiliates to have a legitimate need to know and confidentiality obligations at least as protective as this Agreement.
6. Return strictly valid JSON matching the requested schema.`;

function clampConfidence(value, fallback = 0.7) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.max(0, Math.min(1, num)).toFixed(2));
}

function durationOnly(value) {
  const match = String(value || '').match(
    /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(day|week|month|year)s?\b/i,
  );
  return match ? `${match[1]} ${match[2].toLowerCase()}s` : String(value || '');
}

function purposeText(value) {
  return String(value || '').replace(/^(?:evaluating|exploring)\s+/i, '').trim();
}

function fillTemplatePlaceholders(templateText, validatedInputs) {
  return String(templateText)
    .replaceAll('[EFFECTIVE DATE]', validatedInputs.effectiveDate || '')
    .replaceAll('[DISCLOSING PARTY]', validatedInputs.disclosingParty || '')
    .replaceAll('[RECEIVING PARTY]', validatedInputs.receivingParty || '')
    .replaceAll('[PURPOSE OF DISCLOSURE]', purposeText(validatedInputs.purpose))
    .replaceAll('[TERM]', durationOnly(validatedInputs.term))
    .replaceAll('[SURVIVAL PERIOD]', durationOnly(validatedInputs.confidentialitySurvival))
    .replaceAll('[GOVERNING LAW]', validatedInputs.governingLaw || '')
    .replaceAll('[SPECIAL CLAUSE, IF ANY]', '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*\./g, '.');
}

function buildDeterministicFallback(validatedInputs, template, inputValidation) {
  const sections = template.sections.map((section) => ({
    number: section.number,
    heading: section.heading,
    content: fillTemplatePlaceholders(section.templateText, validatedInputs),
  }));
  const title = template.title;
  const preamble = fillTemplatePlaceholders(template.preamble, validatedInputs);
  const signatureBlock = fillTemplatePlaceholders(template.signatureBlock, validatedInputs);
  const fullText = assembleFullText({ title, preamble, sections, signatureBlock });
  const flaggedDeviations = (inputValidation?.nonStandardClauses || []).map((clause) => ({
    code: clause.code,
    section: 4,
    requestedText: clause.requestedDeviation,
    actionTaken:
      'Removed the special-clause placeholder and preserved standard Section 4 wording pending legal review.',
    approved: false,
    requiresLegalApproval: true,
    isApprovedContractualLanguage: false,
    proposedAlternative: clause.proposedAlternative || PROPOSED_AFFILIATE_ALTERNATIVE,
  }));

  return {
    agent: 'authoringAgent',
    model: 'deterministic-template-fallback',
    title,
    preamble,
    sections,
    signatureBlock,
    fullText,
    populatedPlaceholders: {
      '[EFFECTIVE DATE]': validatedInputs.effectiveDate,
      '[DISCLOSING PARTY]': validatedInputs.disclosingParty,
      '[RECEIVING PARTY]': validatedInputs.receivingParty,
      '[PURPOSE OF DISCLOSURE]': purposeText(validatedInputs.purpose),
      '[TERM]': durationOnly(validatedInputs.term),
      '[SURVIVAL PERIOD]': durationOnly(validatedInputs.confidentialitySurvival),
      '[GOVERNING LAW]': validatedInputs.governingLaw,
    },
    unpopulatedPlaceholders: [],
    incorporatedDeviations: [],
    flaggedDeviations,
    assumptions: [],
    selfReportedConfidence: 0.92,
    notes: ['Gemini was not configured; a deterministic Track A template fallback was used.'],
  };
}

function assembleFullText({ title, preamble, sections, signatureBlock }) {
  const formattedSections = sections
    .map((section) => `${section.number}. ${section.heading}. ${section.content}`)
    .join('\n\n');

  const blocks = [title, '', preamble, '', formattedSections];
  if (signatureBlock && signatureBlock.trim()) {
    blocks.push('', signatureBlock.trim());
  }
  return blocks.join('\n');
}

function buildAuthoringPrompt(validatedInputs, template, inputValidation) {
  const nonStandardSummary = inputValidation?.nonStandardClauses || [];

  return JSON.stringify(
    {
      task: 'Populate the verbatim 7-section Zycus Track A Mutual NDA template without inventing extra contractual provisions.',
      validatedInputs,
      nonStandardRequestsRequiringLegalApproval: nonStandardSummary,
      proposedRestrictedAffiliateAlternativeForFlaggingOnly: PROPOSED_AFFILIATE_ALTERNATIVE,
      template: {
        templateId: template.templateId,
        name: template.name,
        title: template.title,
        preamble: template.preamble,
        sections: template.sections,
        signatureBlock: template.signatureBlock,
        requiredPlaceholders: template.requiredPlaceholders,
        optionalPlaceholders: template.optionalPlaceholders,
        specialClauseInsertionPoint: template.specialClauseInsertionPoint,
      },
      requiredOutputSchema: {
        title: 'MUTUAL NON-DISCLOSURE AGREEMENT',
        preamble: 'string (with [EFFECTIVE DATE], [DISCLOSING PARTY], [RECEIVING PARTY] populated)',
        sections: [
          {
            number: 'number (1..7, matching template)',
            heading: 'string (exact match to template heading)',
            content: 'string (exact template wording with placeholders populated, zero extra provisions)',
          },
        ],
        signatureBlock: 'string (party names populated, blank underscore lines only for missing signatures)',
        populatedPlaceholders: {
          '[EFFECTIVE DATE]': 'string',
          '[DISCLOSING PARTY]': 'string',
          '[RECEIVING PARTY]': 'string',
          '[PURPOSE OF DISCLOSURE]': 'string',
          '[TERM]': 'string',
          '[SURVIVAL PERIOD]': 'string',
          '[GOVERNING LAW]': 'string',
        },
        unpopulatedPlaceholders: ['array of strings, expected empty'],
        incorporatedDeviations: ['array of strings, expected empty for unapproved requests'],
        flaggedDeviations: [
          {
            code: 'string',
            section: 4,
            requestedText: 'string',
            actionTaken: 'string',
            approved: false,
            requiresLegalApproval: true,
            isApprovedContractualLanguage: false,
            proposedAlternative: 'string (restricted alternative for human review only)',
          },
        ],
        assumptions: ['array of strings, expected empty'],
        selfReportedConfidence: 'number between 0 and 1',
        notes: ['array of short drafting notes'],
      },
    },
    null,
    2,
  );
}

function assertAuthoringResponse(data, template) {
  if (!data.title || typeof data.title !== 'string') {
    const err = new Error('Authoring agent returned invalid or missing contract title.');
    err.statusCode = 502;
    err.code = 'AUTHORING_INVALID_OUTPUT';
    throw err;
  }

  if (!data.preamble || typeof data.preamble !== 'string') {
    const err = new Error('Authoring agent returned invalid or missing contract preamble.');
    err.statusCode = 502;
    err.code = 'AUTHORING_INVALID_OUTPUT';
    throw err;
  }

  if (!Array.isArray(data.sections) || data.sections.length !== template.sections.length) {
    const err = new Error(
      `Authoring agent must preserve all ${template.sections.length} template sections; received ${Array.isArray(data.sections) ? data.sections.length : 0}.`,
    );
    err.statusCode = 502;
    err.code = 'AUTHORING_STRUCTURE_MISMATCH';
    throw err;
  }

  for (let i = 0; i < data.sections.length; i += 1) {
    const section = data.sections[i];
    if (!section || typeof section.content !== 'string' || !section.content.trim()) {
      const err = new Error(`Authoring agent returned empty content for section ${i + 1}.`);
      err.statusCode = 502;
      err.code = 'AUTHORING_EMPTY_SECTION';
      throw err;
    }
  }
}

/**
 * Generate a populated contract draft using Google Gemini via backend.
 */
export async function authorContract(
  { validatedInputs, template, inputValidation = null },
  options = {},
) {
  if (!validatedInputs || typeof validatedInputs !== 'object') {
    const err = new Error('validatedInputs object is required for contract authoring.');
    err.statusCode = 400;
    err.code = 'AUTHORING_MISSING_INPUTS';
    throw err;
  }

  if (!template || !Array.isArray(template.sections) || template.sections.length === 0) {
    const err = new Error('A valid contract template with sections is required for authoring.');
    err.statusCode = 400;
    err.code = 'AUTHORING_MISSING_TEMPLATE';
    throw err;
  }

  const generateJson = options.generateJson || generateStructuredJson;
  const prompt = buildAuthoringPrompt(validatedInputs, template, inputValidation);

  if (!options.generateJson && !isGeminiConfigured()) {
    return buildDeterministicFallback(validatedInputs, template, inputValidation);
  }

  const { data, model } = await generateJson({
    systemInstruction: AUTHORING_SYSTEM_INSTRUCTION,
    prompt,
    temperature: 0.05,
  });

  assertAuthoringResponse(data, template);

function normalizeSectionContent(number, content) {
  let text = content.trim();
  if (number === 1) {
    // Avoid awkward "wish to explore evaluating ..." / "wish to explore exploring ..."
    text = text.replace(/\bwish\s+to\s+explore\s+(?:evaluating|exploring)\s+/i, 'wish to explore ');
  }
  if (number === 3) {
    // Prevent repetitive phrasing like "survive termination for a period of 3 years after termination"
    text = text.replace(
      /(survive\s+termination\s+for\s+a\s+period\s+of\s+[^.;,]+?)\s+after\s+termination\b/gi,
      '$1',
    );
    text = text.replace(
      /(for\s+[^.;,]+?)\s+from\s+(?:the\s+)?effective\s+date\s+from\s+the\s+Effective\s+Date\b/gi,
      '$1 from the Effective Date',
    );
  }
  if (number === 6) {
    // Ensure grammatically natural "laws of the State of ..."
    text = text.replace(/\blaws\s+of\s+(State|Commonwealth|Province)\s+of\s+/gi, 'laws of the $1 of ');
  }
  return text;
}

  const sections = data.sections.map((section, idx) => {
    const sectionNumber = template.sections[idx].number;
    return {
      number: sectionNumber,
      heading: template.sections[idx].heading,
      content: normalizeSectionContent(sectionNumber, section.content),
    };
  });

  const title = data.title.trim();
  const preamble = data.preamble.trim();
  const signatureBlock =
    typeof data.signatureBlock === 'string' && data.signatureBlock.trim()
      ? data.signatureBlock.trim()
      : template.signatureBlock
          .replaceAll('[DISCLOSING PARTY]', validatedInputs.disclosingParty || '')
          .replaceAll('[RECEIVING PARTY]', validatedInputs.receivingParty || '');

  const fullText = assembleFullText({ title, preamble, sections, signatureBlock });

  // Ensure any non-standard requests detected during validation remain tracked clearly as NOT approved
  const flaggedDeviations = Array.isArray(data.flaggedDeviations)
    ? data.flaggedDeviations.map((item) => ({
        ...item,
        approved: false,
        requiresLegalApproval: true,
        isApprovedContractualLanguage: false,
      }))
    : [];

  for (const clause of inputValidation?.nonStandardClauses || []) {
    const alreadyTracked = flaggedDeviations.some((item) => item?.code === clause.code);
    if (!alreadyTracked) {
      flaggedDeviations.push({
        code: clause.code,
        section: clause.section ?? 4,
        requestedText: clause.requestedDeviation,
        actionTaken:
          'Removed [SPECIAL CLAUSE, IF ANY] and preserved standard Section 4 wording requiring prior written consent; proposed restricted alternative kept separate for legal review.',
        approved: false,
        requiresLegalApproval: true,
        isApprovedContractualLanguage: false,
        proposedAlternative: clause.proposedAlternative || PROPOSED_AFFILIATE_ALTERNATIVE,
      });
    }
  }

  return {
    agent: 'authoringAgent',
    model,
    title,
    preamble,
    sections,
    signatureBlock,
    fullText,
    populatedPlaceholders:
      data.populatedPlaceholders && typeof data.populatedPlaceholders === 'object'
        ? data.populatedPlaceholders
        : {},
    unpopulatedPlaceholders: Array.isArray(data.unpopulatedPlaceholders)
      ? data.unpopulatedPlaceholders
      : [],
    incorporatedDeviations: Array.isArray(data.incorporatedDeviations)
      ? data.incorporatedDeviations
      : [],
    flaggedDeviations,
    assumptions: Array.isArray(data.assumptions) ? data.assumptions : [],
    selfReportedConfidence: clampConfidence(data.selfReportedConfidence, 0.75),
    notes: Array.isArray(data.notes) ? data.notes : [],
  };
}

export const authoringAgent = {
  name: 'authoringAgent',
  description:
    'Populates the verbatim 7-section Zycus Track A Mutual NDA template using Gemini without inventing extra contractual provisions.',
  run: authorContract,
};

export default authoringAgent;
