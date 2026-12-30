import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const NAVY = '1E3A8A';
const DARK_SLATE = '0F172A';
const MUTED_SLATE = '475569';
const LIGHT_BG = 'F1F5F9';
const BORDER_GRAY = 'CBD5E1';
const AMBER_BG = 'FFFBEB';
const AMBER_BORDER = 'D97706';
const AMBER_TEXT = '92400E';
const FONT_FAMILY = 'Calibri';

const UNRESOLVED_PLACEHOLDER_PATTERNS = [
  /\{\{[^}]+\}\}/g,
  /\[\[[^\]]+\]\]/g,
  /\[(?:EFFECTIVE DATE|DISCLOSING PARTY|RECEIVING PARTY|PURPOSE OF DISCLOSURE|SURVIVAL PERIOD|GOVERNING LAW|SPECIAL CLAUSE[^\]]*)\]/gi,
  /\[(?:TBD|TBA|TBC|INSERT[^\]]*|TODO[^\]]*|PLACEHOLDER[^\]]*|NAME[^\]]*|DATE[^\]]*|PARTY[^\]]*|ADDRESS[^\]]*|STATE[^\]]*|AMOUNT[^\]]*|TERM|PURPOSE[^\]]*)\]/gi,
  /<(?:INSERT|TBD|TODO|PLACEHOLDER|PARTY|DATE|NAME|ADDRESS)[^>]*>/gi,
  /\b(?:TBD|TBA|TBC|TODO|PLACEHOLDER|XXX+)\b/g,
];

function findUnresolvedPlaceholders(text) {
  const matches = new Set();
  for (const pattern of UNRESOLVED_PLACEHOLDER_PATTERNS) {
    const found = text.match(pattern) || [];
    for (const token of found) {
      matches.add(token);
    }
  }
  return Array.from(matches);
}

function makeNoBorders() {
  return {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };
}

function createMetadataRow(label, value) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 32, type: WidthType.PERCENTAGE },
        shading: { fill: LIGHT_BG, type: ShadingType.CLEAR },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
        },
        margins: { top: 80, bottom: 80, left: 140, right: 140 },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: label,
                bold: true,
                size: 19,
                color: DARK_SLATE,
                font: FONT_FAMILY,
              }),
            ],
          }),
        ],
      }),
      new TableCell({
        width: { size: 68, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
          right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
        },
        margins: { top: 80, bottom: 80, left: 140, right: 140 },
        children: [
          new Paragraph({
            children: [
              new TextRun({
                text: value || 'Not Provided',
                size: 19,
                color: DARK_SLATE,
                font: FONT_FAMILY,
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function createSignatureCell(partyRole, partyName) {
  return new TableCell({
    width: { size: 48, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: NAVY },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
      left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
      right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY },
    },
    margins: { top: 140, bottom: 140, left: 180, right: 180 },
    children: [
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: partyRole.toUpperCase(),
            bold: true,
            size: 16,
            color: NAVY,
            font: FONT_FAMILY,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 220 },
        children: [
          new TextRun({
            text: partyName,
            bold: true,
            size: 21,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: 'Signature: _____________________________',
            size: 19,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: 'Name: _________________________________',
            size: 19,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: 'Title: __________________________________',
            size: 19,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: 'Date: __________________________________',
            size: 19,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
    ],
  });
}

function buildReviewBanner(riskFlags, humanReview, confidence, reviewStatus, reviewDecision) {
  if (reviewStatus === 'APPROVED' && reviewDecision) {
    const reviewerNote = reviewDecision.reviewer
      ? ` by ${reviewDecision.reviewer}`
      : '';
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { fill: AMBER_BG, type: ShadingType.CLEAR },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
                left: { style: BorderStyle.SINGLE, size: 18, color: AMBER_BORDER },
                right: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
              },
              margins: { top: 100, bottom: 100, left: 160, right: 160 },
              children: [
                new Paragraph({
                  spacing: { after: 40 },
                  children: [
                    new TextRun({
                      text: `HUMAN-APPROVED CLAUSE REVISION (${reviewDecision.timestamp})`,
                      bold: true,
                      size: 18,
                      color: AMBER_TEXT,
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `The proposed restricted affiliate disclosure alternative was approved by a human reviewer${reviewerNote} (not AI-approved). Human approval of this clause does not constitute full legal approval or automatic execution of the entire agreement.`,
                      size: 17,
                      color: AMBER_TEXT,
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  if (reviewStatus === 'REJECTED' && reviewDecision) {
    const reviewerNote = reviewDecision.reviewer
      ? ` by ${reviewDecision.reviewer}`
      : '';
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { fill: LIGHT_BG, type: ShadingType.CLEAR },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 6, color: BORDER_GRAY },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_GRAY },
                left: { style: BorderStyle.SINGLE, size: 18, color: NAVY },
                right: { style: BorderStyle.SINGLE, size: 6, color: BORDER_GRAY },
              },
              margins: { top: 100, bottom: 100, left: 160, right: 160 },
              children: [
                new Paragraph({
                  spacing: { after: 40 },
                  children: [
                    new TextRun({
                      text: `AFFILIATE CARVE-OUT REJECTED BY HUMAN REVIEWER (${reviewDecision.timestamp})`,
                      bold: true,
                      size: 18,
                      color: DARK_SLATE,
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `The requested affiliate disclosure carve-out was rejected${reviewerNote}. Original standard NDA Section 4 wording (requiring prior written consent) is retained.`,
                      size: 17,
                      color: MUTED_SLATE,
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });
  }

  const unapprovedFlags = (riskFlags || []).filter(
    (flag) => flag.requiresLegalApproval && !flag.approved,
  );
  if (!humanReview?.required && unapprovedFlags.length === 0) {
    return null;
  }

  const lines = [
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: humanReview?.escalationRequired
            ? 'DRAFT — PENDING LEGAL REVIEW (ESCALATION REQUIRED)'
            : 'DRAFT — PENDING LEGAL REVIEW',
          bold: true,
          size: 20,
          color: AMBER_TEXT,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: unapprovedFlags.length > 0 ? 60 : 0 },
      children: [
        new TextRun({
          text: `This document is NOT approved for execution until the required human/legal review is completed. Confidence Score: ${confidence?.overall !== undefined ? `${Math.round(confidence.overall * 100)}% (${confidence.routingLabel})` : 'Pending Review'}. Flagged non-standard clauses are NOT silently approved and remain at standard template posture.`,
          size: 17,
          color: AMBER_TEXT,
          font: FONT_FAMILY,
        }),
      ],
    }),
  ];

  for (const flag of unapprovedFlags) {
    lines.push(
      new Paragraph({
        spacing: { before: 40 },
        children: [
          new TextRun({
            text: `• [${flag.severity}]${flag.section ? ` Section ${flag.section}:` : ''} ${flag.issue}`,
            size: 17,
            color: AMBER_TEXT,
            font: FONT_FAMILY,
          }),
        ],
      }),
    );
    if (flag.proposedAlternative) {
      lines.push(
        new Paragraph({
          spacing: { before: 40 },
          children: [
            new TextRun({
              text: 'Proposed Restricted Alternative (NOT Approved Contractual Language — For Legal Review Only): ',
              bold: true,
              size: 16,
              color: AMBER_TEXT,
              font: FONT_FAMILY,
            }),
            new TextRun({
              text: `"${flag.proposedAlternative}"`,
              italics: true,
              size: 16,
              color: AMBER_TEXT,
              font: FONT_FAMILY,
            }),
          ],
        }),
      );
    }
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: AMBER_BG, type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
              left: { style: BorderStyle.SINGLE, size: 18, color: AMBER_BORDER },
              right: { style: BorderStyle.SINGLE, size: 6, color: AMBER_BORDER },
            },
            margins: { top: 100, bottom: 100, left: 160, right: 160 },
            children: lines,
          }),
        ],
      }),
    ],
  });
}

function sanitizeFilenameSegment(value) {
  return String(value || 'Party')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
}

/**
 * Build a professionally formatted DOCX buffer for a Mutual Non-Disclosure Agreement.
 *
 * Refuses to generate if unresolved placeholders remain in the contract text.
 *
 * @param {object} payload
 * @param {object} payload.contract - Generated contract object (title, preamble, sections, signatureBlock, fullText).
 * @param {object} [payload.inputValidation] - Output from inputValidator.
 * @param {Array}  [payload.riskFlags] - Risk flags from riskReviewAgent.
 * @param {object} [payload.humanReview] - Human review summary.
 * @param {object} [payload.confidence] - Evidence-weighted confidence object.
 * @returns {Promise<{ buffer: Buffer, filename: string, sectionCount: number }>}
 */
export async function generateContractDocx({
  contract,
  inputValidation = null,
  riskFlags = [],
  humanReview = null,
  confidence = null,
  reviewStatus = null,
  reviewDecision = null,
}) {
  if (!contract || !Array.isArray(contract.sections) || contract.sections.length === 0) {
    const err = new Error('A valid generated contract with sections is required to export DOCX.');
    err.statusCode = 400;
    err.code = 'DOCX_INVALID_CONTRACT';
    throw err;
  }

  // Verify no unresolved placeholders remain before building the document
  const combinedText = [
    contract.title || '',
    contract.preamble || '',
    ...contract.sections.map((s) => `${s.heading || ''}\n${s.content || ''}`),
  ].join('\n');

  const unresolved = findUnresolvedPlaceholders(combinedText);
  if (unresolved.length > 0) {
    const err = new Error(
      `Cannot generate DOCX while unresolved placeholders remain: ${unresolved.join(', ')}`,
    );
    err.statusCode = 422;
    err.code = 'UNRESOLVED_PLACEHOLDERS';
    throw err;
  }

  const inputs = inputValidation?.normalizedInputs || {};
  const disclosingParty = inputs.disclosingParty || contract.populatedPlaceholders?.DISCLOSING_PARTY || 'Disclosing Party';
  const receivingParty = inputs.receivingParty || contract.populatedPlaceholders?.RECEIVING_PARTY || 'Receiving Party';
  const effectiveDate = inputs.effectiveDate || contract.populatedPlaceholders?.EFFECTIVE_DATE || 'Not Provided';
  const term = inputs.term || contract.populatedPlaceholders?.TERM || 'Not Provided';
  const survival =
    inputs.confidentialitySurvival || contract.populatedPlaceholders?.CONFIDENTIALITY_SURVIVAL || 'Not Provided';
  const governingLaw =
    inputs.governingLaw || contract.populatedPlaceholders?.GOVERNING_LAW || 'Not Provided';
  const purpose = inputs.purpose || contract.populatedPlaceholders?.PURPOSE || 'Not Provided';

  const bodyChildren = [
    // Title block
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: (contract.title || 'MUTUAL NON-DISCLOSURE AGREEMENT').toUpperCase(),
          bold: true,
          size: 32,
          color: DARK_SLATE,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: NAVY, space: 8 },
      },
      children: [
        new TextRun({
          text: `Prepared via ClauseGuard AI  •  Effective Date: ${effectiveDate}`,
          size: 18,
          color: MUTED_SLATE,
          font: FONT_FAMILY,
        }),
      ],
    }),
  ];

  // Optional review warning banner (never silently approves flagged clauses)
  const reviewBanner = buildReviewBanner(
    riskFlags,
    humanReview,
    confidence,
    reviewStatus,
    reviewDecision,
  );
  if (reviewBanner) {
    bodyChildren.push(reviewBanner);
    bodyChildren.push(new Paragraph({ spacing: { after: 180 }, children: [] }));
  }

  // Executive Summary Table (clean factual metadata — no payment terms inserted into legal text)
  bodyChildren.push(
    new Paragraph({
      spacing: { before: 40, after: 100 },
      children: [
        new TextRun({
          text: 'AGREEMENT SUMMARY',
          bold: true,
          size: 18,
          color: NAVY,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        createMetadataRow('Disclosing Party', disclosingParty),
        createMetadataRow('Receiving Party', receivingParty),
        createMetadataRow('Effective Date', effectiveDate),
        createMetadataRow('Term', term),
        createMetadataRow('Confidentiality Survival', survival),
        createMetadataRow('Governing Law', governingLaw),
        createMetadataRow('Purpose', purpose),
      ],
    }),
    new Paragraph({ spacing: { after: 200 }, children: [] }),
  );

  // Preamble
  if (contract.preamble) {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 220, line: 276 },
        children: [
          new TextRun({
            text: contract.preamble,
            size: 21,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
    );
  }

  // All 7 Sections
  for (const section of contract.sections) {
    bodyChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 220, after: 90 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_GRAY, space: 4 },
        },
        children: [
          new TextRun({
            text: `${section.number}. ${section.heading}`,
            bold: true,
            size: 23,
            color: NAVY,
            font: FONT_FAMILY,
          }),
        ],
      }),
    );

    const paragraphs = String(section.content || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const para of paragraphs) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 140, line: 276 },
          children: [
            new TextRun({
              text: para,
              size: 21,
              color: DARK_SLATE,
              font: FONT_FAMILY,
            }),
          ],
        }),
      );
    }
  }

  // Execution & Two-Column Signature Block (avoid duplicating Section 7 wording)
  const hasSection7Signatures = contract.sections.some(
    (s) => s.number === 7 && /signature/i.test(s.heading || ''),
  );

  if (!hasSection7Signatures) {
    bodyChildren.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 320, after: 140 },
        border: {
          top: { style: BorderStyle.SINGLE, size: 8, color: NAVY, space: 8 },
        },
        children: [
          new TextRun({
            text: 'IN WITNESS WHEREOF, ',
            bold: true,
            size: 20,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
          new TextRun({
            text: 'the Parties have executed this Agreement as of the Effective Date.',
            size: 20,
            color: DARK_SLATE,
            font: FONT_FAMILY,
          }),
        ],
      }),
    );
  } else {
    bodyChildren.push(new Paragraph({ spacing: { before: 120 }, children: [] }));
  }

  bodyChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: makeNoBorders(),
      rows: [
        new TableRow({
          children: [
            createSignatureCell('Disclosing Party', disclosingParty),
            new TableCell({
              width: { size: 4, type: WidthType.PERCENTAGE },
              borders: makeNoBorders(),
              children: [new Paragraph({ children: [] })],
            }),
            createSignatureCell('Receiving Party', receivingParty),
          ],
        }),
      ],
    }),
  );

  // Subtle notice that optional execution details were intentionally left blank
  bodyChildren.push(
    new Paragraph({
      spacing: { before: 160 },
      children: [
        new TextRun({
          text: 'Note: Entity addresses, registration numbers, and signatory details were intentionally left blank rather than auto-generated. Complete these prior to execution.',
          italics: true,
          size: 16,
          color: MUTED_SLATE,
          font: FONT_FAMILY,
        }),
      ],
    }),
  );

  const doc = new Document({
    creator: 'ClauseGuard AI',
    title: contract.title || 'Mutual Non-Disclosure Agreement',
    description: 'AI-authored Mutual Non-Disclosure Agreement generated by ClauseGuard AI',
    styles: {
      default: {
        document: {
          run: {
            font: FONT_FAMILY,
            size: 21,
            color: DARK_SLATE,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1080,
              bottom: 1080,
              left: 1152,
              right: 1152,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'MUTUAL NON-DISCLOSURE AGREEMENT  |  CONFIDENTIAL DRAFT',
                    size: 15,
                    color: MUTED_SLATE,
                    font: FONT_FAMILY,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Generated by ClauseGuard AI  •  Page ',
                    size: 15,
                    color: MUTED_SLATE,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 15,
                    color: MUTED_SLATE,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    text: ' of ',
                    size: 15,
                    color: MUTED_SLATE,
                    font: FONT_FAMILY,
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 15,
                    color: MUTED_SLATE,
                    font: FONT_FAMILY,
                  }),
                ],
              }),
            ],
          }),
        },
        children: bodyChildren,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  const safeDisclosing = sanitizeFilenameSegment(disclosingParty);
  const safeReceiving = sanitizeFilenameSegment(receivingParty);
  const filename = `ClauseGuard-Mutual-NDA-${safeDisclosing}-${safeReceiving}-${effectiveDate}.docx`;

  return {
    buffer,
    filename,
    sectionCount: contract.sections.length,
  };
}
