import { Router } from 'express';
import { orchestrateContractGeneration } from '../services/contractOrchestrator.js';
import { generateContractDocx } from '../services/documentGenerator.js';
import {
  getContractRecord,
  getDashboardSummary,
  recordReviewDecision,
  saveContractRecord,
} from '../services/contractStore.js';

const router = Router();

/**
 * GET /api/contract/dashboard
 * Live KPI stats and recent activity from real backend runs (no mock data).
 */
router.get('/dashboard', (_req, res) => {
  res.status(200).json(getDashboardSummary());
});

/**
 * POST /api/contract/generate
 *
 * Accepts business inputs directly in the request body (or nested under `inputs`).
 * Executes:
 * Input Validation -> Template Lookup -> Contract Authoring Agent -> Risk Review Agent -> Deterministic Validation
 */
router.post('/generate', async (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      const err = new Error('Request body must be a JSON object containing contract inputs.');
      err.statusCode = 400;
      err.code = 'INVALID_REQUEST_BODY';
      throw err;
    }

    const inputs =
      body.inputs && typeof body.inputs === 'object' && !Array.isArray(body.inputs)
        ? body.inputs
        : body;

    const result = await orchestrateContractGeneration(inputs);

    if (result.status === 'VALIDATION_FAILED') {
      return res.status(422).json(result);
    }

    const saved = saveContractRecord(result, inputs);
    return res.status(200).json(saved);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/contract/export-docx
 * Generate and stream a DOCX directly from a contract payload.
 */
router.post('/export-docx', async (req, res, next) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || !payload.contract) {
      const err = new Error('Request body must contain a valid "contract" object.');
      err.statusCode = 400;
      err.code = 'DOCX_INVALID_PAYLOAD';
      throw err;
    }

    const { buffer, filename } = await generateContractDocx({
      contract: payload.contract,
      inputValidation: payload.inputValidation || null,
      riskFlags: payload.riskFlags || [],
      humanReview: payload.humanReview || null,
      confidence: payload.confidence || null,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/contract/:id/review
 * Record a Human-in-the-Loop (HITL) approval or rejection decision.
 */
router.post('/:id/review', (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      const err = new Error('Request body must be a JSON object with a "decision" field.');
      err.statusCode = 400;
      err.code = 'INVALID_REQUEST_BODY';
      throw err;
    }

    const updated = recordReviewDecision(req.params.id, {
      decision: body.decision,
      reviewer: body.reviewer,
      comment: body.comment,
      wordingOption: body.wordingOption,
      editedClause: body.editedClause,
    });

    return res.status(200).json({
      id: updated.id,
      reviewStatus: updated.reviewStatus,
      reviewDecision: updated.reviewDecision,
      reviewHistory: updated.reviewHistory,
      riskFlags: updated.riskFlags,
      humanReview: updated.humanReview,
      revisedContract: updated.revisedContract,
      contract: updated.contract,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/contract/:id/docx
 * Download the formatted DOCX for a previously generated contract.
 * Pass ?version=revised when reviewStatus is APPROVED to export the revised draft.
 */
router.get('/:id/docx', async (req, res, next) => {
  try {
    const record = getContractRecord(req.params.id);
    if (!record) {
      const err = new Error(`Contract record not found: ${req.params.id}`);
      err.statusCode = 404;
      err.code = 'CONTRACT_NOT_FOUND';
      throw err;
    }

    const useRevised =
      req.query.version === 'revised' &&
      (record.reviewStatus === 'APPROVED' || record.reviewStatus === 'REJECTED') &&
      Boolean(record.revisedContract);

    const { buffer, filename } = await generateContractDocx({
      contract: useRevised ? record.revisedContract : record.contract,
      inputValidation: record.inputValidation,
      riskFlags: record.riskFlags,
      humanReview: record.humanReview,
      confidence: record.confidence,
      reviewStatus: record.reviewStatus,
      reviewDecision: record.reviewDecision,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/contract/:id
 * Retrieve a previously generated contract run.
 */
router.get('/:id', (req, res, next) => {
  const record = getContractRecord(req.params.id);
  if (!record) {
    const err = new Error(`Contract record not found: ${req.params.id}`);
    err.statusCode = 404;
    err.code = 'CONTRACT_NOT_FOUND';
    return next(err);
  }
  return res.status(200).json(record);
});

export default router;
