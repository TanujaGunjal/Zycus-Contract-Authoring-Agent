function normalizeApiBaseUrl(rawValue) {
  const trimmed = (rawValue || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '/api';
  if (trimmed.endsWith('/api')) return trimmed;
  return `${trimmed}/api`;
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { error: { message: text, statusCode: response.status } };
  }
}

export async function checkHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`);
  }
  return response.json();
}

export async function fetchDashboard() {
  const response = await fetch(`${API_BASE_URL}/contract/dashboard`);
  const data = await parseJsonSafe(response);
  if (!response.ok) {
    const err = new Error(data?.error?.message || `Failed to load dashboard (${response.status})`);
    err.statusCode = response.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export async function fetchContractById(id) {
  const response = await fetch(`${API_BASE_URL}/contract/${encodeURIComponent(id)}`);
  const data = await parseJsonSafe(response);
  if (!response.ok) {
    const err = new Error(data?.error?.message || `Failed to load contract (${response.status})`);
    err.statusCode = response.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

/**
 * Calls POST /api/contract/generate.
 * - 200: returns completed contract orchestration payload.
 * - 422: returns VALIDATION_FAILED payload so UI displays missing/ambiguous findings directly.
 * - other errors (503 missing API key, 502 Gemini error, 500 server error): throws enriched Error.
 */
export async function generateContract(inputs) {
  const response = await fetch(`${API_BASE_URL}/contract/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(inputs),
  });

  const data = await parseJsonSafe(response);

  if (response.status === 422 && data?.status === 'VALIDATION_FAILED') {
    return data;
  }

  if (!response.ok) {
    const err = new Error(
      data?.error?.message || `Contract generation failed (${response.status})`,
    );
    err.statusCode = response.status;
    err.code = data?.error?.code || 'REQUEST_FAILED';
    throw err;
  }

  return data;
}

function extractFilename(dispositionHeader, fallback) {
  if (!dispositionHeader) return fallback;
  const match = dispositionHeader.match(/filename="?([^";]+)"?/i);
  return match ? match[1] : fallback;
}

export async function submitReviewDecision(
  contractId,
  { decision, reviewer, comment, wordingOption, editedClause },
) {
  const response = await fetch(
    `${API_BASE_URL}/contract/${encodeURIComponent(contractId)}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision,
        ...(reviewer && reviewer.trim() ? { reviewer: reviewer.trim() } : {}),
        ...(comment && comment.trim() ? { comment: comment.trim() } : {}),
        ...(wordingOption ? { wordingOption } : {}),
        ...(editedClause !== undefined ? { editedClause } : {}),
      }),
    },
  );

  const data = await parseJsonSafe(response);
  if (!response.ok) {
    const err = new Error(
      data?.error?.message || `Failed to submit review decision (${response.status})`,
    );
    err.statusCode = response.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export async function downloadContractDocx(record, version = 'standard') {
  let response;
  const useRevised =
    version === 'revised' &&
    (record?.reviewStatus === 'APPROVED' || record?.reviewStatus === 'REJECTED') &&
    Boolean(record?.revisedContract);

  if (record?.id) {
    const query = useRevised ? '?version=revised' : '';
    response = await fetch(
      `${API_BASE_URL}/contract/${encodeURIComponent(record.id)}/docx${query}`,
    );
  }

  if (!response || response.status === 404) {
    response = await fetch(`${API_BASE_URL}/contract/export-docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contract: useRevised ? record.revisedContract : record.contract,
        inputValidation: record.inputValidation,
        riskFlags: record.riskFlags,
        humanReview: record.humanReview,
        confidence: record.confidence,
        reviewStatus: record.reviewStatus,
        reviewDecision: record.reviewDecision,
      }),
    });
  }

  if (!response.ok) {
    const data = await parseJsonSafe(response);
    const err = new Error(data?.error?.message || `DOCX export failed (${response.status})`);
    err.statusCode = response.status;
    err.code = data?.error?.code;
    throw err;
  }

  const blob = await response.blob();
  const filename = extractFilename(
    response.headers.get('Content-Disposition'),
    'ClauseGuard-Mutual-NDA.docx',
  );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);

  return filename;
}
