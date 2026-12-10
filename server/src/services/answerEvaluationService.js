import { z } from 'zod';
import ragContextService from './ragContextService.js';
import DocumentChunk from '../models/DocumentChunk.js';

export const SUBJECTIVE_QUESTION_TYPES = new Set(['ShortAnswer', 'SHORT', 'LONG']);

const EvaluationOutputSchema = z.object({
  score: z.number().min(0).max(10),
  maxScore: z.number().min(1).max(10).default(10),
  headline: z.string().trim().min(1),
  feedback: z.string().trim().min(1),
  missingPoints: z.array(z.string().trim().min(1)).default([]),
  criteria: z.array(z.object({
    title: z.string().trim().min(1),
    description: z.string().trim().min(1),
  })).default([]),
  quickTip: z.string().trim().default(''),
});

const parseJsonResponse = (text) => {
  const cleaned = String(text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice = firstBrace !== -1 && lastBrace > firstBrace
    ? cleaned.slice(firstBrace, lastBrace + 1)
    : cleaned;
  return JSON.parse(jsonSlice);
};

const callOpenAiCompatible = async (baseUrl, apiKey, model, systemInstruction, promptText, signal) => {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: promptText },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const error = new Error(`AI provider returned HTTP ${response.status}: ${errText}`);
    error.statusCode = response.status;
    throw error;
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('AI provider returned empty evaluation content.');
  }
  return parseJsonResponse(content);
};

const callGeminiEvaluation = async (systemInstruction, promptText, signal) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  const apiUrl = (process.env.GEMINI_API_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
  const endpoint = `${apiUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      score: { type: 'NUMBER' },
      maxScore: { type: 'NUMBER' },
      headline: { type: 'STRING' },
      feedback: { type: 'STRING' },
      missingPoints: { type: 'ARRAY', items: { type: 'STRING' } },
      criteria: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            description: { type: 'STRING' },
          },
          required: ['title', 'description'],
        },
      },
      quickTip: { type: 'STRING' },
    },
    required: ['score', 'headline', 'feedback', 'missingPoints'],
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema,
        maxOutputTokens: 2048,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const msg = errBody?.error?.message || '';
    const error = new Error(`Gemini evaluation failed with HTTP ${response.status}. ${msg}`.trim());
    error.statusCode = response.status;
    throw error;
  }

  const body = await response.json();
  const content = body?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('');
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Gemini returned empty evaluation content.');
  }
  return parseJsonResponse(content);
};

const defaultCallLlm = async ({ systemInstruction, promptText, signal }) => {
  const providerMode = (process.env.AI_PROVIDER || 'fallback').trim().toLowerCase();
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const openRouterModel = (process.env.OPENROUTER_MODEL || 'openrouter/free').trim();
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const groqModel = (process.env.GROQ_MODEL || 'openai/gpt-oss-20b').trim();

  if (providerMode === 'openrouter' && openRouterKey) {
    return callOpenAiCompatible(
      process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
      openRouterKey,
      openRouterModel,
      systemInstruction,
      promptText,
      signal,
    );
  }

  try {
    return await callGeminiEvaluation(systemInstruction, promptText, signal);
  } catch (geminiError) {
    if (groqKey) {
      try {
        return await callOpenAiCompatible(
          process.env.GROQ_API_URL || 'https://api.groq.com/openai/v1',
          groqKey,
          groqModel,
          systemInstruction,
          promptText,
          signal,
        );
      } catch (groqError) {
        if (openRouterKey) {
          return callOpenAiCompatible(
            process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
            openRouterKey,
            openRouterModel,
            systemInstruction,
            promptText,
            signal,
          );
        }
        throw groqError;
      }
    }
    if (openRouterKey) {
      return callOpenAiCompatible(
        process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
        openRouterKey,
        openRouterModel,
        systemInstruction,
        promptText,
        signal,
      );
    }
    throw geminiError;
  }
};

const extractKeywords = (text) => (
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4)
);

const buildHeuristicFallback = (question, userAnswer, contextText) => {
  const reference = [question.correctAnswer, question.idealAnswer, question.explanation, contextText]
    .filter(Boolean)
    .join(' ');
  const refWords = [...new Set(extractKeywords(reference))];
  const ansWords = new Set(extractKeywords(userAnswer));

  if (!String(userAnswer || '').trim()) {
    return {
      score: 0,
      maxScore: 10,
      headline: 'No Answer Provided',
      feedback: 'Please write an answer before submitting for evaluation.',
      missingPoints: refWords.length > 0 ? ['Key concepts from the study material were not addressed.'] : [],
      criteria: [],
      quickTip: question.explanation || 'Review the topic notes and summarize the core concept in your own words.',
    };
  }

  if (refWords.length === 0) {
    const hasSubstance = String(userAnswer).trim().split(/\s+/).length >= 5;
    const score = hasSubstance ? 7 : 4;
    return {
      score,
      maxScore: 10,
      headline: score >= 6 ? 'Good Effort' : 'Needs More Detail',
      feedback: 'Evaluated without source chunks. Add more specific terminology from your notes for a stronger answer.',
      missingPoints: score >= 6 ? [] : ['Include key definitions and supporting details from your study material.'],
      criteria: [],
      quickTip: question.explanation || 'Compare your response with the topic summary.',
    };
  }

  const matched = refWords.filter((w) => ansWords.has(w));
  const ratio = Math.min(1, matched.length / Math.min(refWords.length, 12));
  const score = Math.round(ratio * 10);
  const missing = refWords.filter((w) => !ansWords.has(w)).slice(0, 4);

  return {
    score,
    maxScore: 10,
    headline: score >= 8 ? 'Strong Answer!' : score >= 6 ? 'Good Progress' : 'Needs Review',
    feedback: score >= 6
      ? 'Your answer covers several key ideas from the study material.'
      : 'Your answer missed several core concepts from the study material.',
    missingPoints: missing.length > 0 ? [`Consider covering: ${missing.join(', ')}`] : [],
    criteria: matched.slice(0, 3).map((kw) => ({
      title: `Covered: ${kw}`,
      description: 'Matched key terminology from the source material.',
    })),
    quickTip: question.explanation || 'Re-read the highlighted section in your uploaded notes.',
  };
};

const buildEvaluationPrompts = ({ question, userAnswer, contextText, sources }) => {
  const systemInstruction = [
    'You are an academic evaluator for ReviseAI.',
    'Grade the student answer STRICTLY using ONLY the provided Source Material and Reference Answer.',
    'Do not invent facts outside the provided source material.',
    'Return valid JSON with fields:',
    '- score: integer from 0 to 10',
    '- maxScore: 10',
    '- headline: short 2-5 word summary (e.g. "Strong Understanding!", "Partially Correct", "Needs Review")',
    '- feedback: concise, constructive explanation referencing what was right and what was inaccurate based only on the source material',
    '- missingPoints: array of specific points from the source material that the student omitted (empty array if none)',
    '- criteria: array of { title, description } summarizing strengths or gaps',
    '- quickTip: 1-sentence study tip grounded in the source material',
  ].join('\n');

  const sourceList = sources.length > 0
    ? sources.map((s) => `[Chunk ${s.chunkId}] ${s.citation || ''}`).join('\n')
    : 'No vector chunks retrieved; rely on reference answer if present.';

  const promptText = [
    `Question Type: ${question.type}`,
    `Question: ${question.questionText}`,
    question.correctAnswer || question.idealAnswer
      ? `Reference Answer: ${question.correctAnswer || question.idealAnswer}`
      : '',
    question.explanation ? `Reference Explanation: ${question.explanation}` : '',
    '',
    'Source References:',
    sourceList,
    '',
    'Source Material:',
    contextText || '(No additional source chunks available)',
    '',
    `Student Answer: ${userAnswer}`,
  ].filter(Boolean).join('\n');

  return { systemInstruction, promptText };
};

export const isSubjectiveQuestionType = (type) => SUBJECTIVE_QUESTION_TYPES.has(type);

/**
 * Evaluates a subjective answer (ShortAnswer, SHORT, LONG) using RAG-retrieved chunks and the LLM.
 *
 * @param {Object} params
 * @param {string} params.userId - Authenticated user ID
 * @param {Object} params.question - Question document
 * @param {string} params.answer - Student's submitted answer
 * @param {Object} [deps] - Optional dependency overrides for testing
 * @returns {Promise<Object>} Structured evaluation result
 */
export const evaluateSubjectiveAnswer = async ({ userId, question, answer }, deps = {}) => {
  const buildRagContextFn = deps.buildRagContext || ragContextService.buildRagContext;
  const callLlmFn = deps.callLlm || defaultCallLlm;
  const findChunksFn = deps.findChunks || (async (ids) => (
    DocumentChunk.find({ _id: { $in: ids }, userId }).select('text pageStart pageEnd').lean()
  ));

  const studentAnswer = typeof answer === 'string' ? answer.trim() : String(answer ?? '').trim();

  // 1. Retrieve RAG context scoped strictly to the authenticated user
  let ragResult = { contextText: '', sources: [] };
  try {
    ragResult = await buildRagContextFn({
      userId: userId.toString(),
      query: question.questionText,
      subjectId: question.subjectId?.toString(),
      unitId: question.unitId?.toString(),
      topicId: question.topicId?.toString(),
      materialId: question.materialId?.toString(),
      limit: 6,
      maxContextChars: 8000,
    });
  } catch (err) {
    console.warn(`[answerEvaluationService] RAG retrieval unavailable, falling back to sourceChunks: ${err.message}`);
  }

  // 2. Fallback to question.sourceChunks from MongoDB if vector search returned nothing
  if (!ragResult.contextText && Array.isArray(question.sourceChunks) && question.sourceChunks.length > 0) {
    try {
      const chunks = await findChunksFn(question.sourceChunks);
      if (Array.isArray(chunks) && chunks.length > 0) {
        ragResult = {
          contextText: chunks.map((c) => c.text).filter(Boolean).join('\n\n---\n\n'),
          sources: chunks.map((c) => ({ chunkId: String(c._id), citation: `Page ${c.pageStart || 1}` })),
        };
      }
    } catch (err) {
      console.warn(`[answerEvaluationService] MongoDB sourceChunks lookup failed: ${err.message}`);
    }
  }

  const { systemInstruction, promptText } = buildEvaluationPrompts({
    question,
    userAnswer: studentAnswer,
    contextText: ragResult.contextText,
    sources: ragResult.sources || [],
  });

  let evaluated;
  let usedFallback = false;

  if (!studentAnswer) {
    evaluated = buildHeuristicFallback(question, studentAnswer, ragResult.contextText);
    usedFallback = true;
  } else {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Number(process.env.AI_EVAL_TIMEOUT_MS || 45_000));
    try {
      const raw = await callLlmFn({
        systemInstruction,
        promptText,
        signal: controller.signal,
      });
      const parsed = EvaluationOutputSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(`Invalid evaluation JSON: ${parsed.error.issues.map((i) => i.message).join(', ')}`);
      }
      evaluated = parsed.data;
    } catch (err) {
      console.warn(`[answerEvaluationService] LLM evaluation failed (${err.message}); using heuristic fallback.`);
      evaluated = buildHeuristicFallback(question, studentAnswer, ragResult.contextText);
      usedFallback = true;
    } finally {
      clearTimeout(timeout);
    }
  }

  const normalizedScore = Math.max(0, Math.min(1, Number((evaluated.score / (evaluated.maxScore || 10)).toFixed(2))));
  const isCorrect = evaluated.score >= 6;

  return {
    score: Math.round(evaluated.score),
    maxScore: evaluated.maxScore || 10,
    normalizedScore,
    isCorrect,
    headline: evaluated.headline,
    feedback: evaluated.feedback,
    missingPoints: evaluated.missingPoints || [],
    criteria: evaluated.criteria?.length > 0
      ? evaluated.criteria
      : (evaluated.missingPoints || []).map((point, index) => ({
        title: `Missing Point ${index + 1}`,
        description: point,
      })),
    quickTip: evaluated.quickTip || '',
    sourceChunkIds: (ragResult.sources || []).map((s) => s.chunkId),
    usedFallback,
  };
};

export default {
  evaluateSubjectiveAnswer,
  isSubjectiveQuestionType,
};

