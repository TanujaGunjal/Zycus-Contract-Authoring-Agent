/**
 * ClauseGuard AI — Contract Template Lookup Tool
 *
 * Official verbatim source of truth from:
 * "Track A — Sample Input Pack: Contract Authoring (Zycus Product Intern Assignment)"
 *
 * Preserves:
 * - Exact title: MUTUAL NON-DISCLOSURE AGREEMENT
 * - All seven original sections, numbering, and wording
 * - Original bracketed placeholders including Section 4 [SPECIAL CLAUSE, IF ANY]
 */

export const PROPOSED_AFFILIATE_ALTERNATIVE =
  'In addition, the Receiving Party may disclose Confidential Information to its Affiliates strictly on a need-to-know basis solely for the Purpose, provided that each such Affiliate is bound by written confidentiality obligations at least as protective as this Agreement and the Receiving Party remains fully responsible and liable for any breach of this Agreement by its Affiliates.';

export const MUTUAL_CONSISTENCY_PROPOSED_WORDING = {
  title: 'Mutual NDA Bilateral Wording Option (Sections 4 & 5)',
  explanation:
    'The agreement is titled "Mutual Non-Disclosure Agreement" and Section 1 states each Party may disclose confidential information to the other, but Sections 4 and 5 refer to a single "Receiving Party" and "Disclosing Party". In a mutual agreement, this unilateral phrasing can create ambiguity over whether both parties owe identical confidentiality obligations.',
  statusNote:
    'Proposed drafting option requiring legal review. The original supplied template is preserved by default unless a human reviewer explicitly selects bilateral wording.',
  section4:
    "Neither Party shall disclose the other Party's Confidential Information to any third party without the prior written consent of the disclosing Party, except as expressly permitted under Section 5.",
  section5:
    "Each Party's Confidential Information may be disclosed to the other Party's employees, officers, and professional advisors who need to know such information for the Purpose, provided they are bound by confidentiality obligations no less protective than this Agreement.",
};

const MUTUAL_NDA_TEMPLATE = {
  templateId: 'zycus-track-a-mutual-nda-v2',
  name: 'Mutual Non-Disclosure Agreement (Zycus Track A Official Sample)',
  contractType: 'Mutual Non-Disclosure Agreement',
  version: '2.0.0',
  isVerbatimSourceTemplate: true,
  sourceNote:
    'Verbatim 7-section Mutual Non-Disclosure Agreement template from the Zycus Track A Sample Input Pack (Contract Authoring). Simplified, non-binding evaluation sample — not legal guidance.',
  requiredPlaceholders: [
    '[EFFECTIVE DATE]',
    '[DISCLOSING PARTY]',
    '[RECEIVING PARTY]',
    '[PURPOSE OF DISCLOSURE]',
    '[TERM]',
    '[SURVIVAL PERIOD]',
    '[GOVERNING LAW]',
  ],
  optionalPlaceholders: ['[SPECIAL CLAUSE, IF ANY]'],
  specialClauseInsertionPoint: {
    section: 4,
    heading: 'Restrictions on Use and Disclosure',
    placeholder: '[SPECIAL CLAUSE, IF ANY]',
  },
  standardRules: {
    paymentTermsApplicable: false,
    affiliateDisclosureRequiresPriorWrittenConsent: true,
    reciprocalObligationsExpected: true,
    proposedAffiliateAlternative: PROPOSED_AFFILIATE_ALTERNATIVE,
  },
  title: 'MUTUAL NON-DISCLOSURE AGREEMENT',
  preamble:
    'This Mutual Non-Disclosure Agreement ("Agreement") is entered into as of [EFFECTIVE DATE], by and between [DISCLOSING PARTY], and [RECEIVING PARTY] (each a "Party" and collectively the "Parties").',
  sections: [
    {
      number: 1,
      heading: 'Purpose',
      templateText:
        'The Parties wish to explore [PURPOSE OF DISCLOSURE] (the "Purpose"), and in connection with the Purpose, each Party may disclose certain confidential information to the other.',
    },
    {
      number: 2,
      heading: 'Confidential Information',
      templateText:
        '"Confidential Information" means any non-public information disclosed by one Party to the other, whether orally or in writing, that is designated as confidential or that reasonably should be understood to be confidential given the nature of the information.',
    },
    {
      number: 3,
      heading: 'Term',
      templateText:
        'This Agreement shall remain in effect for [TERM] from the Effective Date. The obligations of confidentiality shall survive termination for a period of [SURVIVAL PERIOD].',
    },
    {
      number: 4,
      heading: 'Restrictions on Use and Disclosure',
      templateText:
        'The Receiving Party shall not disclose Confidential Information to any third party without the prior written consent of the Disclosing Party, except as expressly permitted under Section 5. [SPECIAL CLAUSE, IF ANY]',
    },
    {
      number: 5,
      heading: 'Permitted Disclosures',
      templateText:
        "Confidential Information may be disclosed to the Receiving Party's employees, officers, and professional advisors who need to know such information for the Purpose, provided they are bound by confidentiality obligations no less protective than this Agreement.",
    },
    {
      number: 6,
      heading: 'Governing Law',
      templateText:
        'This Agreement shall be governed by the laws of [GOVERNING LAW], without regard to its conflict of law principles.',
    },
    {
      number: 7,
      heading: 'Signatures',
      templateText:
        'IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date.',
    },
  ],
  signatureBlock: [
    '[DISCLOSING PARTY]',
    'Signature: ____________________________',
    'Name: _______________________________',
    'Title: ________________________________',
    'Date: ________________________________',
    '',
    '[RECEIVING PARTY]',
    'Signature: ____________________________',
    'Name: _______________________________',
    'Title: ________________________________',
    'Date: ________________________________',
  ].join('\n'),
};

const TEMPLATE_REGISTRY = [MUTUAL_NDA_TEMPLATE];

function buildFullText(template) {
  const sectionText = template.sections
    .map((section) => `${section.number}. ${section.heading}. ${section.templateText}`)
    .join('\n\n');

  return [template.title, '', template.preamble, '', sectionText].join('\n');
}

function cloneTemplate(template) {
  const copy = {
    ...template,
    requiredPlaceholders: [...template.requiredPlaceholders],
    optionalPlaceholders: [...template.optionalPlaceholders],
    specialClauseInsertionPoint: { ...template.specialClauseInsertionPoint },
    standardRules: { ...template.standardRules },
    sections: template.sections.map((section) => ({ ...section })),
  };
  copy.fullText = buildFullText(copy);
  return copy;
}

/**
 * Retrieve a contract template matching the requested contract type.
 *
 * @param {string} [contractType='Mutual Non-Disclosure Agreement']
 * @returns {object|null} Deep copy of the matching template, or null if unsupported.
 */
export function getContractTemplate(contractType = 'Mutual Non-Disclosure Agreement') {
  if (!contractType || typeof contractType !== 'string') {
    return null;
  }

  const normalized = contractType.toLowerCase().trim();
  const isNdaMatch =
    normalized.includes('mutual') &&
    (normalized.includes('nda') ||
      normalized.includes('non-disclosure') ||
      normalized.includes('non disclosure'));

  if (isNdaMatch || normalized === 'nda' || normalized === MUTUAL_NDA_TEMPLATE.templateId) {
    return cloneTemplate(MUTUAL_NDA_TEMPLATE);
  }

  return null;
}

/**
 * List metadata for all available contract templates.
 */
export function listAvailableTemplates() {
  return TEMPLATE_REGISTRY.map((template) => ({
    templateId: template.templateId,
    name: template.name,
    contractType: template.contractType,
    version: template.version,
    sectionCount: template.sections.length,
    isVerbatimSourceTemplate: template.isVerbatimSourceTemplate,
    sourceNote: template.sourceNote,
    requiredPlaceholders: [...template.requiredPlaceholders],
    optionalPlaceholders: [...template.optionalPlaceholders],
    specialClauseInsertionPoint: { ...template.specialClauseInsertionPoint },
  }));
}

export const templateTool = {
  name: 'templateTool',
  description:
    'Retrieves the verbatim 7-section Zycus Track A Mutual Non-Disclosure Agreement template, placeholders, and Section 4 special clause insertion metadata.',
  getTemplate: getContractTemplate,
  listTemplates: listAvailableTemplates,
};

export default templateTool;
