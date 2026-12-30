import { GoogleGenerativeAI } from '@google/generative-ai';

export class GeminiConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GeminiConfigError';
    this.code = 'GEMINI_API_KEY_MISSING';
    this.statusCode = 503;
  }
}

export class GeminiResponseError extends Error {
  constructor(message, { code = 'GEMINI_API_ERROR', statusCode = 502, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'GeminiResponseError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function sanitizeErrorMessage(message, apiKey) {
  let text = String(message || 'Unknown upstream error');
  if (apiKey && apiKey.trim().length > 0) {
    text = text.replaceAll(apiKey.trim(), '[REDACTED]');
  }
  return text.replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
}

function extractJsonText(rawText) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new GeminiResponseError('Gemini returned an empty response.', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fencedMatch ? fencedMatch[1].trim() : trimmed;
}

function isTransientUpstreamError(err) {
  const msg = String(err?.message || '');
  return /\b(429|503|504|overloaded|high demand|temporarily unavailable|ECONNRESET|ETIMEDOUT)\b/i.test(
    msg,
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Backend-only helper for calling Google Gemini and parsing a structured JSON response.
 * Retries transient 429/503 upstream errors with short backoff.
 */
export async function generateStructuredJson({
  systemInstruction,
  prompt,
  temperature = 0.1,
  modelName = process.env.GEMINI_MODEL || DEFAULT_MODEL,
  apiKey = process.env.GEMINI_API_KEY,
  maxRetries = 2,
}) {
  if (!apiKey || apiKey.trim().length === 0) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured in backend/.env. Add a valid Google Gemini API key to invoke AI agents.',
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey.trim());
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction,
    generationConfig: {
      responseMimeType: 'application/json',
      temperature,
    },
  });

  let rawText;
  let data;
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const result = await model.generateContent(prompt);
      const response = result.response;
      rawText = response.text();
      const jsonText = extractJsonText(rawText);
      data = JSON.parse(jsonText);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new GeminiResponseError('Gemini response JSON must be an object.', {
          code: 'GEMINI_RESPONSE_INVALID',
          statusCode: 502,
        });
      }
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const isParseError = err instanceof SyntaxError || err?.code === 'GEMINI_RESPONSE_INVALID';
      if (attempt < maxRetries && (isTransientUpstreamError(err) || isParseError)) {
        await sleep(800 * (attempt + 1));
        continue;
      }
      break;
    }
  }

  if (lastError) {
    if (lastError instanceof GeminiResponseError) {
      throw lastError;
    }
    if (lastError instanceof SyntaxError) {
      throw new GeminiResponseError('Gemini returned malformed JSON that could not be parsed.', {
        code: 'GEMINI_RESPONSE_INVALID',
        statusCode: 502,
        cause: lastError,
      });
    }
    throw new GeminiResponseError(
      `Gemini API call failed: ${sanitizeErrorMessage(lastError?.message, apiKey)}`,
      {
        code: 'GEMINI_API_ERROR',
        statusCode: 502,
        cause: lastError,
      },
    );
  }

  return { data, model: modelName, rawText };
}
