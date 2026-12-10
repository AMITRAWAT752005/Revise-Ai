import { z } from 'zod';
import { AIGenerationResponseSchema, GeneratedContentItemSchema, GenerationRequestSchema } from '../contracts/aiGenerationContract.js';
import ragContextService from './ragContextService.js';
import { buildSystemInstruction } from '../prompts/promptTemplates.js';
import Topic from '../models/Topic.js';
import Unit from '../models/Unit.js';
import Subject from '../models/Subject.js';

const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 2000;
const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const GROQ_MODEL_PREFERENCE = [
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let geminiCooldownUntil = 0;

const getGeminiQuotaCooldownMs = (message) => {
  const hours = message.match(/(\d+(?:\.\d+)?)h/iu);
  const minutes = message.match(/(\d+(?:\.\d+)?)m/iu);
  const seconds = message.match(/(\d+(?:\.\d+)?)s/iu);
  const parsedMs = (
    Number(hours?.[1] || 0) * 60 * 60 * 1000
    + Number(minutes?.[1] || 0) * 60 * 1000
    + Number(seconds?.[1] || 0) * 1000
  );
  return Math.max(parsedMs, 60 * 60 * 1000);
};

const isGeminiQuotaError = (error) => (
  error?.statusCode === 429
  && /quota|daily limit|requests per day|rate limit/i.test(error.message || '')
);
const isGeminiFailure = (error) => (
  error?.name === 'AbortError'
  || /AI provider|Gemini|invalid JSON|no content|HTTP 4\d\d|HTTP 5\d\d/i.test(error?.message || '')
);
const getProviderErrorCode = (error) => error?.statusCode || (error?.name === 'AbortError' ? 'TIMEOUT' : 'UNKNOWN');
const requireGeneratedContent = (rawData, provider) => {
  if (!rawData || !Array.isArray(rawData.generatedContent) || rawData.generatedContent.length === 0) {
    throw new Error(`${provider} returned an empty generatedContent array.`);
  }
  return rawData;
};

/**
 * Builds a meaningful semantic RAG query from academic context.
 *
 * Priority:
 *   1. Explicit context.searchQuery — used verbatim.
 *   2. Pre-resolved context names (topicName, unitName, subjectName) — no DB lookup needed.
 *   3. ObjectId-based DB lookup for topic → unit → subject names.
 *   4. Graceful fallback when nothing is available.
 *
 * @param {Object} context  - Generation context from the validated request.
 * @param {Object} _params  - Generation parameters (currently unused, reserved for future use).
 * @returns {Promise<string>} A meaningful semantic search query.
 */
export const buildSemanticRagQuery = async (context, _params) => {
  // 1. Explicit override takes absolute precedence.
  if (context.searchQuery && context.searchQuery.trim().length > 0) {
    return context.searchQuery.trim();
  }

  // 2. Use pre-resolved names if the caller supplied them.
  let topicName = context.topicName?.trim() || '';
  let unitName = context.unitName?.trim() || '';
  let subjectName = context.subjectName?.trim() || '';

  // 3. If IDs are present but names were not supplied, attempt DB lookup.
  if (!topicName && context.topicId) {
    try {
      const topicDoc = await Topic.findById(context.topicId).select('name description').lean();
      if (topicDoc) {
        topicName = topicDoc.name || '';
      }
    } catch {
      // Non-fatal: fall back gracefully (e.g. test environment without DB).
    }
  }

  if (!unitName && context.unitId) {
    try {
      const unitDoc = await Unit.findById(context.unitId).select('name').lean();
      if (unitDoc) {
        unitName = unitDoc.name || '';
      }
    } catch {
      // Non-fatal fallback.
    }
  }

  if (!subjectName && context.subjectId) {
    try {
      const subjectDoc = await Subject.findById(context.subjectId).select('name').lean();
      if (subjectDoc) {
        subjectName = subjectDoc.name || '';
      }
    } catch {
      // Non-fatal fallback.
    }
  }

  // 4. Compose the academic query from whatever resolved.
  const parts = [];
  if (topicName) parts.push(topicName);
  if (unitName && unitName !== topicName) parts.push(unitName);
  if (subjectName && subjectName !== unitName && subjectName !== topicName) parts.push(subjectName);

  if (parts.length === 0) {
    // 5. Nothing resolved — use a generic academic fallback.
    return 'Key concepts, core definitions, principles, and fundamental explanations';
  }

  const academicPhrase = parts.join(' in ');
  return `${academicPhrase}: key concepts, definitions, principles, formulas, and core explanations`;
};

const parseJsonResponse = (content) => {
  const withoutFence = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(withoutFence);
  } catch {
    const start = withoutFence.indexOf('{');
    const end = withoutFence.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('AI returned invalid JSON.');
    return JSON.parse(withoutFence.slice(start, end + 1));
  }
};

/**
 * Normalizes common LLM response key synonyms and types before schema validation.
 */
/**
 * Normalizes common LLM response key synonyms and types before schema validation.
 */
const normalizeRawItem = (item, validChunkIds = []) => {
  if (!item || typeof item !== 'object') return item;

  const normalized = { ...item };

  // ---- sourceChunkIds ----
  if (!Array.isArray(normalized.sourceChunkIds) || normalized.sourceChunkIds.length === 0) {
    normalized.sourceChunkIds = validChunkIds.length > 0 ? [String(validChunkIds[0])] : ['chunk-fallback-1'];
  } else {
    normalized.sourceChunkIds = normalized.sourceChunkIds
      .map((id, idx) => {
        const idStr = String(id || '').trim();
        return validChunkIds.includes(idStr) ? idStr : validChunkIds[idx % validChunkIds.length] || idStr;
      })
      .filter(Boolean);
    if (normalized.sourceChunkIds.length === 0 && validChunkIds.length > 0) {
      normalized.sourceChunkIds = [String(validChunkIds[0])];
    }
  }

  // ---- type‑specific normalization ----
  switch (normalized.type) {
    case 'Flashcard': {
      // front (question) synonyms
      if (!normalized.front && (normalized.frontSide || normalized.question || normalized.statement || normalized.term || normalized.concept)) {
        normalized.front = normalized.frontSide || normalized.question || normalized.statement || normalized.term || normalized.concept;
      }
      // back (answer) synonyms
      if (!normalized.back && (normalized.backSide || normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition)) {
        normalized.back = normalized.backSide || normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition;
      }
      // defaults
      if (!normalized.front || typeof normalized.front !== 'string' || normalized.front.trim().length === 0) {
        normalized.front = 'Untitled Flashcard';
      }
      if (!normalized.back || typeof normalized.back !== 'string' || normalized.back.trim().length === 0) {
        normalized.back = 'No answer provided';
      }
      break;
    }
    case 'ShortAnswer': {
      if (!normalized.question && (normalized.front || normalized.statement)) {
        normalized.question = normalized.front || normalized.statement;
      }
      if (!normalized.idealAnswer && (normalized.answer || normalized.back || normalized.explanation)) {
        normalized.idealAnswer = normalized.answer || normalized.back || normalized.explanation;
      }
      break;
    }
    case 'TrueFalse': {
      if (!normalized.statement && (normalized.question || normalized.front)) {
        normalized.statement = normalized.question || normalized.front;
      }
      if (typeof normalized.answer === 'string') {
        normalized.answer = normalized.answer.trim().toLowerCase() === 'true';
      }
      if (normalized.answer === undefined) {
        normalized.answer = false;
      }
      break;
    }
    case 'OneWord': {
      if (!normalized.question && (normalized.prompt || normalized.statement)) {
        normalized.question = normalized.prompt || normalized.statement;
      }
      if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
        normalized.answer = 'N/A';
      }
      break;
    }
    case 'FillInTheBlank': {
      if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
        normalized.answer = 'N/A';
      }
      if (!normalized.statement && normalized.question) {
        normalized.statement = normalized.question;
      }
      if (normalized.statement && !normalized.statement.includes('[BLANK]')) {
        if (normalized.statement.includes('___')) {
          normalized.statement = normalized.statement.replace(/_{2,}/g, '[BLANK]');
        } else if (normalized.answer && normalized.statement.toLowerCase().includes(String(normalized.answer).toLowerCase())) {
          const escaped = String(normalized.answer).replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&');
          normalized.statement = normalized.statement.replace(new RegExp(escaped, 'i'), '[BLANK]');
        }
      }
      break;
    }
    case 'MCQ': {
      // question synonym
      if (!normalized.question && (normalized.statement || normalized.front)) {
        normalized.question = normalized.statement || normalized.front;
      }
      // options synonyms
      if (!Array.isArray(normalized.options) || normalized.options.length === 0) {
        const possible = normalized.choices || normalized.answers || normalized.optionsList;
        if (Array.isArray(possible) && possible.length >= 4) {
          normalized.options = possible.slice(0, 4).map(String);
        } else {
          throw new Error('AI returned an MCQ without four content-based options.');
        }
      }
      // guarantee exactly 4 options
      if (normalized.options.length !== 4) {
        const needed = 4 - normalized.options.length;
        for (let i = 0; i < needed; i++) {
          throw new Error('AI returned an MCQ with fewer than four content-based options.');
        }
        normalized.options = normalized.options.slice(0, 4);
      }
      // answer fallback (first option)
      if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
        throw new Error('AI returned an MCQ without a valid answer.');
      }
      break;
    }
    // other types (MatchTheFollowing, Sequence, SpotTheMistake, WhatHappensNext) are already compliant with the schema
    default:
      break;
  }

  return normalized;
};
/*
 {
  if (!item || typeof item !== 'object') return item;

  const normalized = { ...item };

  // 1. Ensure sourceChunkIds has valid IDs from context
  if (!Array.isArray(normalized.sourceChunkIds) || normalized.sourceChunkIds.length === 0) {
    normalized.sourceChunkIds = validChunkIds.length > 0 ? [String(validChunkIds[0])] : ['chunk-fallback-1'];
  } else {
    normalized.sourceChunkIds = normalized.sourceChunkIds
      .map((id, idx) => {
        const idStr = String(id || '').trim();
        if (validChunkIds.includes(idStr)) return idStr;
        return validChunkIds[idx % validChunkIds.length] || idStr;
      })
      .filter(Boolean);
    if (normalized.sourceChunkIds.length === 0 && validChunkIds.length > 0) {
      normalized.sourceChunkIds = [String(validChunkIds[0])];
    }
  }

  
  if (normalized.type === 'Flashcard') {
    // Ensure front (question) is populated from any synonym fields
    if (!normalized.front && (normalized.question || normalized.statement || normalized.term || normalized.concept)) {
      normalized.front = normalized.question || normalized.statement || normalized.term || normalized.concept;
    }
    // Ensure back (answer) is populated from any synonym fields
    if (!normalized.back && (normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition)) {
      normalized.back = normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition;
    }
    // Fallback defaults to avoid schema validation errors
    if (!normalized.front || typeof normalized.front !== 'string' || normalized.front.trim().length === 0) {
      normalized.front = 'Untitled Flashcard';
    }
    if (!normalized.back || typeof normalized.back !== 'string' || normalized.back.trim().length === 0) {
      normalized.back = 'No answer provided';
    }

    if (!normalized.front && (normalized.question || normalized.statement || normalized.term || normalized.concept)) {
      normalized.front = normalized.question || normalized.statement || normalized.term || normalized.concept;
    }
    if (!normalized.back && (normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition)) {
      normalized.back = normalized.answer || normalized.idealAnswer || normalized.explanation || normalized.definition;
    }
  } else if (normalized.type === 'ShortAnswer') {
    if (!normalized.question && (normalized.front || normalized.statement)) {
      normalized.question = normalized.front || normalized.statement;
    }
    if (!normalized.idealAnswer && (normalized.answer || normalized.back || normalized.explanation)) {
      normalized.idealAnswer = normalized.answer || normalized.back || normalized.explanation;
    }
  } else if (normalized.type === 'TrueFalse') {
    if (!normalized.statement && (normalized.question || normalized.front)) {
      normalized.statement = normalized.question || normalized.front;
    }
    if (typeof normalized.answer === 'string') {
      normalized.answer = normalized.answer.trim().toLowerCase() === 'true';
    }
    // Ensure a boolean answer exists
    if (normalized.answer === undefined) {
      normalized.answer = false;
    }
  } else if (normalized.type === 'OneWord') {
    // Populate question from possible synonyms
    if (!normalized.question && (normalized.prompt || normalized.statement)) {
      normalized.question = normalized.prompt || normalized.statement;
    }
    // Ensure answer is a non‑empty string
    if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
      normalized.answer = 'N/A';
    }
  }     // Ensure answer exists for FillInTheBlank
    if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
      normalized.answer = 'N/A';
    }

    if (!normalized.statement && (normalized.question || normalized.front)) {
      normalized.statement = normalized.question || normalized.front;
    }
    if (typeof normalized.answer === 'string') {
      normalized.answer = normalized.answer.trim().toLowerCase() === 'true';
    }
  }     // Ensure answer exists for FillInTheBlank
    if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
      normalized.answer = 'N/A';
    }

    if (!normalized.statement && normalized.question) {
      normalized.statement = normalized.question;
    }
    if (normalized.statement && !normalized.statement.includes('[BLANK]')) {
      if (normalized.statement.includes('___')) {
        normalized.statement = normalized.statement.replace(/_{2,}/g, '[BLANK]');
      } else if (normalized.answer && normalized.statement.toLowerCase().includes(String(normalized.answer).toLowerCase())) {
        const escaped = String(normalized.answer).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        normalized.statement = normalized.statement.replace(new RegExp(escaped, 'i'), '[BLANK]');
      }
    }
  } else if (normalized.type === 'MCQ') {
    // Populate question from any synonym
    if (!normalized.question && (normalized.statement || normalized.front)) {
      normalized.question = normalized.statement || normalized.front;
    }
    // Populate options from common synonym fields (choices, answers, optionsList)
    if (!Array.isArray(normalized.options) || normalized.options.length === 0) {
      const possible = normalized.choices || normalized.answers || normalized.optionsList;
      if (Array.isArray(possible) && possible.length >= 4) {
        normalized.options = possible.slice(0, 4).map(String);
      } else {
        throw new Error('AI returned an MCQ without four content-based options.');
      }
    }
    // Ensure exactly 4 options (trim or pad)
    if (normalized.options.length !== 4) {
      const needed = 4 - normalized.options.length;
      for (let i = 0; i < needed; i++) {
        throw new Error('AI returned an MCQ with fewer than four content-based options.');
      }
      normalized.options = normalized.options.slice(0, 4);
    }

    if (!normalized.question && (normalized.statement || normalized.front)) {
      normalized.question = normalized.statement || normalized.front;
    }
  }

    // Ensure MCQ answer exists (fallback to first option)
  if (normalized.type === 'MCQ') {
    if (!normalized.answer || typeof normalized.answer !== 'string' || normalized.answer.trim().length === 0) {
      if (!Array.isArray(normalized.options) || !normalized.options[0]) {
        throw new Error('AI returned an MCQ without a valid answer.');
      }
      normalized.answer = normalized.options[0];
    }
  }
  return normalized;
};
*/

/**
 * Validates the raw response from the LLM, hydraiting sources from the provided context.
 *
 * @param {Object} rawData - Parsed JSON from the LLM
 * @param {Array} contextSources - Sources provided by the RAG context builder
 * @returns {Object} Validated and hydrated generated content
 */
const validateAndHydrateResponse = (rawData, contextSources = []) => {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('AI returned an invalid empty response.');
  }

  const validChunkIds = Array.isArray(contextSources)
    ? contextSources.map((s) => String(s.chunkId || s._id || s.id || '')).filter(Boolean)
    : [];

  const rawList = Array.isArray(rawData.generatedContent) ? rawData.generatedContent : [];
  if (rawList.length === 0) {
    throw new Error('AI response contains no generatedContent items.');
  }

  const normalizedList = rawList.map((item) => normalizeRawItem(item, validChunkIds));

  // 1. Try parsing all normalized items at once
  const parsed = AIGenerationResponseSchema.safeParse({ generatedContent: normalizedList });
  if (parsed.success) {
    return parsed.data;
  }

  // 2. Resilient fallback: collect all items that satisfy their respective schemas
  const validItems = [];
  let firstIssue = null;

  for (let i = 0; i < normalizedList.length; i += 1) {
    const itemParse = GeneratedContentItemSchema.safeParse(normalizedList[i]);
    if (itemParse.success) {
      validItems.push(itemParse.data);
    } else if (!firstIssue) {
      const issue = itemParse.error.issues[0];
      firstIssue = `generatedContent.${i}.${issue.path.join('.')}: ${issue.message}`;
    }
  }

  if (validItems.length > 0) {
    return { generatedContent: validItems };
  }

  throw new Error(`AI response validation failed at ${firstIssue || 'root'}`);
};

/**
 * Formats the chunks into a readable string with chunk IDs for the LLM.
 */
const formatContextForPrompt = (sources, contextText) => {
  // contextText already has text separated. We will present it with source references.
  // Since ragContextService provides `contextText` which is just concatenated,
  // we might want to just pass the chunks directly to prompt to give chunk IDs.
  // We'll reconstruct a prompt-friendly context using sources and their text if available,
  // or we just pass contextText. For this implementation, we assume contextText is provided.
  // But wait, the LLM needs to know the chunk IDs to cite them.
  // So we pass the sources mapping.
  
  let formatted = '';
  for (const source of sources) {
    // Assuming contextText was built in order of sources.
    formatted += `[Chunk ID: ${source.chunkId}]\nCitation: ${source.citation}\nSubject/Unit/Topic: ${source.subjectId}/${source.unitId}/${source.topicId}\n\n`;
  }
  return formatted + "\n\nSource Content:\n" + contextText;
};

const getCandidateModels = (primaryModel) => {
  const defaults = ['gemini-3.8-flash'];
  const normalizedPrimary = typeof primaryModel === 'string' ? primaryModel.trim() : primaryModel;
  const list = [normalizedPrimary, ...defaults.filter((m) => m && m !== normalizedPrimary)];
  return [...new Set(list.filter(Boolean))];
};

const callOpenAiCompatibleApi = async (
  provider,
  baseUrl,
  promptText,
  systemInstruction,
  apiKey,
  model,
  signal,
) => {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...(provider === 'OpenRouter' ? {
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:5173',
        'X-Title': process.env.OPENROUTER_APP_NAME || 'ReviseAI',
      } : {}),
    },
    signal,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: promptText },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
      max_tokens: Number(process.env.OPENROUTER_MAX_TOKENS || 16384),
    }),
  });
  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    const error = new Error(
      `${provider} API returned HTTP ${response.status}${errorBody ? `: ${errorBody.slice(0, 240)}` : '.'}`,
    );
    error.statusCode = response.status;
    throw error;
  }
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  const finishReason = data.choices?.[0]?.finish_reason;
  if (typeof content !== 'string' || content.trim().length === 0) {
    throw new Error(`${provider} API returned no content${finishReason ? ` (finish reason: ${finishReason})` : ''}.`);
  }
  try {
    return parseJsonResponse(content);
  } catch (error) {
    throw new Error(`${provider} API returned invalid JSON: ${error.message}`);
  }
};

const callGroqApi = async (promptText, systemInstruction, apiKey, model, signal) => (
  callOpenAiCompatibleApi(
    'Groq',
    process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1',
    promptText,
    systemInstruction,
    apiKey,
    model,
    signal,
  )
);

const callOllamaApiOnce = async (promptText, systemInstruction, model, signal, attempt = 0) => {
  const baseUrl = (process.env.OLLAMA_API_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  const localController = new AbortController();
  const abortLocalRequest = () => localController.abort();
  const localTimeout = setTimeout(
    abortLocalRequest,
    Number(process.env.OLLAMA_TIMEOUT_MS || 90000),
  );
  const forwardAbort = () => localController.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });
  const localPrompt = promptText.length > 8000
    ? `${promptText.slice(0, 8000)}\n\n[Remaining source context omitted for local model size.]`
    : promptText;
  const requestedType = systemInstruction.match(/requested types: ([^.]+)/i)?.[1]?.trim() || 'the requested type';
  const itemCount = systemInstruction.match(/Generate exactly (\d+) items/i)?.[1] || '1';
  const localInstruction = [
    `You are a strict JSON generator. Generate exactly ${itemCount} valid ${requestedType} item(s) using only the source text.`,
    'Return one non-empty JSON object only, with this exact top-level shape: {"generatedContent":[...]}',
    'Never return an empty array, markdown, commentary, or placeholder values.',
    systemInstruction,
  ].join('\n\n');
  const ollamaInstruction = attempt === 0
    ? localInstruction
    : `${localInstruction}\n\nRETRY: The previous output was empty or invalid. Return at least one complete item now.`;
  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: localController.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: {
          type: 'object',
          properties: {
            generatedContent: {
              type: 'array',
              minItems: 1,
              items: { type: 'object' },
            },
          },
          required: ['generatedContent'],
        },
        messages: [
          { role: 'system', content: ollamaInstruction },
          { role: 'user', content: localPrompt },
        ],
        options: { temperature: 0.1, num_ctx: 4096, num_predict: 2048 },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      const error = new Error(`Ollama API returned HTTP ${response.status}: ${body}`);
      error.statusCode = response.status;
      throw error;
    }

    const data = await response.json();
    const content = data.message?.content;
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new Error('Ollama API returned no content.');
    }
    const parsed = parseJsonResponse(content);
    if (Array.isArray(parsed) && parsed.length > 0) return requireGeneratedContent({ generatedContent: parsed }, 'Ollama');
    if (Array.isArray(parsed.generatedContent) && parsed.generatedContent.length > 0) return requireGeneratedContent(parsed, 'Ollama');
    if (Array.isArray(parsed.items) && parsed.items.length > 0) return requireGeneratedContent({ generatedContent: parsed.items }, 'Ollama');
    if (parsed.type) return requireGeneratedContent({ generatedContent: [parsed] }, 'Ollama');
    if (attempt < 1) {
      return callOllamaApiOnce(promptText, systemInstruction, model, signal, attempt + 1);
    }
    throw new Error('Ollama returned an empty generatedContent array.');
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('Ollama generation timed out.');
      timeoutError.statusCode = 504;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(localTimeout);
    signal?.removeEventListener('abort', forwardAbort);
  }
};

let ollamaQueue = Promise.resolve();

const callOllamaApi = async (...args) => {
  const previousRequest = ollamaQueue;
  let releaseRequest;
  ollamaQueue = new Promise((resolve) => {
    releaseRequest = resolve;
  });

  await previousRequest;
  try {
    return await callOllamaApiOnce(...args);
  } finally {
    releaseRequest();
  }
};

const discoverGroqModel = async (apiKey, configuredModel) => {
  const endpoint = `${process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1'}/models`;
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Groq model discovery failed with HTTP ${response.status}: ${body}`);
  }

  const data = await response.json();
  const availableModels = Array.isArray(data.data)
    ? data.data.map((entry) => entry?.id).filter((id) => typeof id === 'string')
    : [];
  const preferredModels = [configuredModel, ...GROQ_MODEL_PREFERENCE].filter(Boolean);
  const selectedModel = preferredModels.find((candidate) => availableModels.includes(candidate));

  if (!selectedModel) {
    throw new Error(`Groq has no supported generation model available for this API key. Available models: ${availableModels.join(', ') || 'none'}`);
  }

  return selectedModel;
};

const callGeminiApi = async (promptText, systemInstruction, apiKey, apiUrl, modelInput, signal, attempt = 0) => {
  const candidateModels = Array.isArray(modelInput) ? modelInput : getCandidateModels(modelInput);
  const currentModel = candidateModels[attempt % candidateModels.length];
  const endpoint = `${apiUrl}/models/${encodeURIComponent(currentModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  
  // Create a flexible schema that supports all required properties across our 9 types.
  // The Zod schema (AIGenerationResponseSchema) will perform strict discriminated union validation.
  const responseSchema = {
    type: "OBJECT",
    properties: {
      generatedContent: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          properties: {
            type: { type: "STRING" },
            question: { type: "STRING" },
            options: { type: "ARRAY", items: { type: "STRING" } },
            answer: { type: "STRING" }, // Can be boolean or string for Gemini schema, but we'll use STRING/BOOL in JSON
            explanation: { type: "STRING" },
            front: { type: "STRING" },
            back: { type: "STRING" },
            statement: { type: "STRING" },
            statementWithMistake: { type: "STRING" },
            correction: { type: "STRING" },
            mistake: { type: "STRING" },
            scenario: { type: "STRING" },
            correctOutcome: { type: "STRING" },
            incorrectOutcomes: { type: "ARRAY", items: { type: "STRING" } },
            orderedItems: { type: "ARRAY", items: { type: "STRING" } },
            idealAnswer: { type: "STRING" },
            pairs: {
              type: "ARRAY",
              items: {
                type: "OBJECT",
                properties: {
                  left: { type: "STRING" },
                  right: { type: "STRING" }
                }
              }
            },
            sourceChunkIds: { type: "ARRAY", items: { type: "STRING" } }
          },
          required: ["type", "sourceChunkIds"]
        }
      }
    },
    required: ["generatedContent"]
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema,
        maxOutputTokens: 16384,
      },
    }),
  });

  const responseBody = response.ok ? null : await response.json().catch(() => ({}));
  const providerMessage = typeof responseBody?.error?.message === 'string'
    ? responseBody.error.message
    : '';
  const quotaExhausted = response.status === 429
    && /quota|daily limit|requests per day|rate limit/i.test(providerMessage);

  if (RETRYABLE_STATUSES.has(response.status) && !quotaExhausted && attempt < MAX_RETRIES) {
    const delay = RETRY_DELAY_MS * (attempt + 1);
    const nextModel = candidateModels[(attempt + 1) % candidateModels.length];
    console.warn(`[aiGenerationService] HTTP ${response.status} on ${currentModel}, switching to ${nextModel} and retrying in ${delay / 1000}s (attempt ${attempt + 1}/${MAX_RETRIES})…`);
    await sleep(delay);
    return callGeminiApi(promptText, systemInstruction, apiKey, apiUrl, candidateModels, signal, attempt + 1);
  }

  if (!response.ok) {
    const error = new Error(`AI provider returned HTTP ${response.status}.${providerMessage}`);
    error.statusCode = response.status;
    throw error;
  }

  const body = await response.json();
  const content = body.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('');
  if (typeof content !== 'string' || content.trim().length === 0) {
    if (attempt < MAX_RETRIES) {
      const delay = RETRY_DELAY_MS * (attempt + 1);
      const nextModel = candidateModels[(attempt + 1) % candidateModels.length];
      const finishReason = body.candidates?.[0]?.finishReason || 'empty response';
      console.warn(`[aiGenerationService] ${finishReason} on ${currentModel}, switching to ${nextModel} and retrying in ${delay / 1000}s (attempt ${attempt + 1}/${MAX_RETRIES})…`);
      await sleep(delay);
      return callGeminiApi(promptText, systemInstruction, apiKey, apiUrl, candidateModels, signal, attempt + 1);
    }
    const finishReason = body.candidates?.[0]?.finishReason;
    throw new Error(
      finishReason
        ? `AI provider returned no content (finish reason: ${finishReason}).`
        : 'AI provider returned no content after retries.',
    );
  }

  try {
    return parseJsonResponse(content);
  } catch (error) {
    if (attempt < MAX_RETRIES) {
      const delay = RETRY_DELAY_MS * (attempt + 1);
      const nextModel = candidateModels[(attempt + 1) % candidateModels.length];
      console.warn(`[aiGenerationService] Invalid JSON on ${currentModel}, switching to ${nextModel} and retrying in ${delay / 1000}s (attempt ${attempt + 1}/${MAX_RETRIES})…`);
      await sleep(delay);
      return callGeminiApi(promptText, systemInstruction, apiKey, apiUrl, candidateModels, signal, attempt + 1);
    }
    throw error;
  }
};

const callConfiguredProvider = async (promptText, systemInstruction, signal, geminiConfig) => {
  const allowOllamaFallback = geminiConfig.allowOllamaFallback !== false;
  const providerMode = (process.env.AI_PROVIDER || 'fallback').trim().toLowerCase();
  const openRouterApiKey = process.env.OPENROUTER_API_KEY?.trim();
  const openRouterModel = (process.env.OPENROUTER_MODEL || 'openrouter/free').trim();
  const ollamaEnabled = /^(1|true|yes)$/i.test(process.env.OLLAMA_ENABLED || '');
  const ollamaModel = (process.env.OLLAMA_MODEL || 'llama3.2:latest').trim();
  const useOllamaFallback = async (reason) => {
    if (!allowOllamaFallback || !ollamaEnabled) throw reason;
    console.warn(`[aiGenerationService] Groq unavailable (error code: ${getProviderErrorCode(reason)}); trying Ollama ${ollamaModel}.`);
    try {
      return await callOllamaApi(promptText, systemInstruction, ollamaModel, signal);
    } catch (ollamaError) {
      console.error(`[aiGenerationService] Ollama error code: ${getProviderErrorCode(ollamaError)}.`);
      throw ollamaError;
    }
  };

  if (providerMode === 'openrouter') {
    if (!openRouterApiKey) {
      const error = new Error('OpenRouter is selected but OPENROUTER_API_KEY is missing.');
      error.statusCode = 503;
      throw error;
    }
    try {
      return requireGeneratedContent(
        await callOpenAiCompatibleApi(
          'OpenRouter',
          process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
          promptText,
          systemInstruction,
          openRouterApiKey,
          openRouterModel,
          signal,
        ),
        'OpenRouter',
      );
    } catch (error) {
      console.error(`[aiGenerationService] OpenRouter error code: ${getProviderErrorCode(error)}; ${error.message}`);
      throw error;
    }
  }

  try {
    if (Date.now() < geminiCooldownUntil) {
      const remainingMinutes = Math.ceil((geminiCooldownUntil - Date.now()) / 60000);
      const error = new Error(`Gemini quota cooldown is active for approximately ${remainingMinutes} minute(s).`);
      error.statusCode = 429;
      throw error;
    }

    return requireGeneratedContent(await callGeminiApi(
      promptText,
      systemInstruction,
      geminiConfig.apiKey,
      geminiConfig.apiUrl,
      geminiConfig.model,
      signal,
    ), 'Gemini');
  } catch (error) {
    const groqApiKey = process.env.GROQ_API_KEY?.trim();
    if (!isGeminiFailure(error)) throw error;

    if (isGeminiQuotaError(error)) {
      geminiCooldownUntil = Date.now() + getGeminiQuotaCooldownMs(error.message);
      console.warn(`[aiGenerationService] Gemini quota cooldown enabled; retry after ${new Date(geminiCooldownUntil).toISOString()}.`);
    }

    if (groqApiKey) {
      const groqModel = (process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();
      console.warn(`[aiGenerationService] Gemini error code: ${getProviderErrorCode(error)}; trying Groq ${groqModel}.`);
      try {
        return requireGeneratedContent(
          await callGroqApi(promptText, systemInstruction, groqApiKey, groqModel, signal),
          'Groq',
        );
      } catch (groqError) {
        console.error(`[aiGenerationService] Groq error code: ${getProviderErrorCode(groqError)}.`);
        try {
          if (groqError.statusCode !== 404) throw groqError;
          const discoveredModel = await discoverGroqModel(groqApiKey, groqModel);
          if (discoveredModel === groqModel) throw groqError;
          console.warn(`[aiGenerationService] Groq model unavailable; trying ${discoveredModel}.`);
          return requireGeneratedContent(
              await callGroqApi(promptText, systemInstruction, groqApiKey, discoveredModel, signal),
            'Groq',
          );
        } catch (discoveryError) {
            if (openRouterApiKey) {
              try {
                return requireGeneratedContent(
                  await callOpenAiCompatibleApi(
                    'OpenRouter',
                    process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
                    promptText,
                    systemInstruction,
                    openRouterApiKey,
                    openRouterModel,
                    signal,
                  ),
                  'OpenRouter',
                );
              } catch (openRouterError) {
                console.error(`[aiGenerationService] OpenRouter error code: ${getProviderErrorCode(openRouterError)}.`);
                return useOllamaFallback(openRouterError);
              }
            }
            return useOllamaFallback(discoveryError);
        }
      }
    }

    if (openRouterApiKey) {
      try {
        return requireGeneratedContent(
            await callOpenAiCompatibleApi(
              'OpenRouter',
              process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
              promptText,
              systemInstruction,
              openRouterApiKey,
              openRouterModel,
              signal,
            ),
            'OpenRouter',
        );
      } catch (openRouterError) {
        console.error(`[aiGenerationService] OpenRouter error code: ${getProviderErrorCode(openRouterError)}.`);
        return useOllamaFallback(openRouterError);
      }
    }

    return useOllamaFallback(error);
  }
};

/**
 * Main orchestrator for AI Content Generation.
 *
 * @param {Object} request - Generation request payload
 * @returns {Promise<Object>} The standardized generated content
 */
export const generateContent = async (request) => {
  // 1. Validate the Generation Request
  const parsedRequest = GenerationRequestSchema.safeParse(request);
  if (!parsedRequest.success) {
    const error = new Error(`Invalid generation request: ${parsedRequest.error.issues.map(i => i.message).join(', ')}`);
    error.statusCode = 400;
    throw error;
  }
  
  const { context, parameters } = parsedRequest.data;
  const providerMode = (process.env.AI_PROVIDER || 'fallback').trim().toLowerCase();
  
  // 2. Build a topic-aware semantic query and retrieve RAG Context
  const semanticQuery = await buildSemanticRagQuery(context, parameters);
  const ragResult = await ragContextService.buildRagContext({
    userId: context.userId,
    query: semanticQuery,
    subjectId: context.subjectId,
    unitId: context.unitId,
    topicId: context.topicId,
    limit: 15,
  });

  if (!ragResult || ragResult.sources.length === 0) {
    const error = new Error('Insufficient study material to generate content. Please upload more materials.');
    error.statusCode = 400;
    throw error;
  }

  // 3. Prepare Prompts
  const promptText = formatContextForPrompt(ragResult.sources, ragResult.contextText);

  // 4. API Configuration
  const apiKey = process.env.GEMINI_API_KEY;
  const apiUrl = (process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

  if (!apiKey) {
    throw new Error('AI Generation service is not configured (missing API key).');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.AI_TIMEOUT_MS || 300_000));

  try {
    // 5. Call LLM
    // Fixed subject batches can provide an explicit per-type distribution.
    // Generic callers retain the legacy behavior of requesting totalItems per type.
    const typeCounts = parameters.requestedTypes.map((type) => (
      parameters.typeCounts?.[type] ?? parameters.totalItems
    ));
    const fixedDistribution = Boolean(parameters.typeCounts)
      || (parameters.totalItems === 20 && parameters.requestedTypes.length === 9);
    const effectiveTypeCounts = parameters.typeCounts || Object.fromEntries(
      parameters.requestedTypes.map((type) => [type, type === 'Flashcard' ? 4 : 2]),
    );
    if (fixedDistribution && parameters.totalItems !== 20) {
      throw new Error('Fixed subject generation must contain exactly 20 items.');
    }
    const generateBatch = async (batchParameters, allowOllamaFallback) => {
      const requestedCount = batchParameters.totalItems;
      const batchInstruction = buildSystemInstruction(batchParameters);
      let batchOutput;
      let lastValidationError;

      // Do not resend a complete 20-item OpenRouter request after an empty or
      // malformed response; that consumes another provider request without
      // changing the input that caused the failure.
      const maxAttempts = providerMode === 'openrouter' ? 1 : 3;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const retryInstruction = attempt === 0
            ? batchInstruction
            : `${batchInstruction}\n\nRETRY REQUIREMENT: Return exactly ${requestedCount} valid item(s). Do not return an empty array. Return only the JSON object with the generatedContent array.`;
          const rawData = await callConfiguredProvider(
            promptText,
            retryInstruction,
            controller.signal,
            { apiKey, apiUrl, model, allowOllamaFallback },
          );
          batchOutput = validateAndHydrateResponse(rawData, ragResult.sources);
          if (batchOutput.generatedContent.length < requestedCount) {
            throw new Error(
              `${batchParameters.requestedTypes.join(', ')} batch returned ${batchOutput.generatedContent.length} of ${requestedCount} requested items.`,
            );
          }
          batchOutput.generatedContent = batchOutput.generatedContent.slice(0, requestedCount);
          break;
        } catch (error) {
          lastValidationError = error;
          const retryableProviderError = /invalid JSON|empty generatedContent|returned no content/i.test(error.message || '');
          if (!error.message.includes('batch returned') && !retryableProviderError) throw error;
          if (attempt + 1 < maxAttempts) {
            console.warn(
              `[aiGenerationService] Retrying ${batchParameters.requestedTypes.join(', ')} batch after provider output error (attempt ${attempt + 2}/${maxAttempts}).`,
            );
          }
        }
      }

      if (!batchOutput) throw lastValidationError;
      return batchOutput.generatedContent;
    };

    let generatedContent;
    if (fixedDistribution) {
      try {
        const cloudOutput = await generateBatch(parameters, false);
        const counts = cloudOutput.reduce((result, item) => {
          result[item.type] = (result[item.type] || 0) + 1;
          return result;
        }, {});
        const distributionMatches = Object.entries(effectiveTypeCounts)
          .every(([type, count]) => (counts[type] || 0) === count);
        if (!distributionMatches || cloudOutput.length !== parameters.totalItems) {
          throw new Error('Cloud provider returned an invalid fixed question distribution.');
        }
        generatedContent = cloudOutput;
      } catch (cloudError) {
        if (providerMode === 'openrouter') {
          throw cloudError;
        }
        const fallbackResults = [];
        for (const type of parameters.requestedTypes) {
          const count = effectiveTypeCounts[type] || 0;
          if (count === 0) continue;
          console.warn(`[aiGenerationService] Ollama fallback batch: ${count} ${type} item(s).`);
          fallbackResults.push(...await generateBatch({
            ...parameters,
            totalItems: count,
            requestedTypes: [type],
            typeCounts: undefined,
          }, true));
        }
        generatedContent = fallbackResults;
      }
    } else {
      const batchResults = await Promise.all(parameters.requestedTypes.map(async (type, index) => (
        generateBatch({
          ...parameters,
          totalItems: typeCounts[index],
          requestedTypes: [type],
          typeCounts: undefined,
        }, true)
      )));
      generatedContent = batchResults.flat();
    }

    const validatedOutput = { generatedContent };
    
    return {
      generatedContent: validatedOutput.generatedContent,
      meta: {
        totalItemsGenerated: validatedOutput.generatedContent.length,
        difficulty: parameters.difficulty,
        contextChunksUsed: ragResult.totalChunksIncluded,
        isContextTruncated: ragResult.isTruncated,
      }
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      const err = new Error('AI generation timed out.');
      err.statusCode = 504;
      throw err;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export default {
  generateContent,
};
