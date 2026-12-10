/**
 * ReviseAI — AI Generation API Service Client
 * 
 * Handles API request preparation, credential-authenticated HTTP requests,
 * and structured response parsing for AI revision content generation.
 */

/**
 * Sends a request to the backend API to generate AI revision content.
 *
 * @param {Object} options
 * @param {string} options.subjectId - Required MongoDB ObjectId of the subject
 * @param {string} [options.unitId] - Optional MongoDB ObjectId of the unit
 * @param {string} [options.topicId] - Optional MongoDB ObjectId of the topic
 * @param {string} [options.materialId] - Optional study material ObjectId to attribute content to
 * @param {string} [options.subjectName] - Optional subject name for topic-aware RAG query
 * @param {string} [options.unitName] - Optional unit name for topic-aware RAG query
 * @param {string} [options.topicName] - Optional topic name for topic-aware RAG query
 * @param {string} [options.searchQuery] - Optional explicit semantic search query
 * @param {Array<string>} [options.sourceMaterials] - Optional array of source material IDs
 * @param {Object} [options.parameters] - Generation parameter options
 * @param {number} [options.parameters.totalItems=10] - Number of items to generate (1-50)
 * @param {string} [options.parameters.difficulty='mixed'] - Difficulty level ('easy' | 'medium' | 'hard' | 'mixed')
 * @param {Array<string>} [options.parameters.requestedTypes=['MCQ', 'Flashcard']] - Array of content types
 * @returns {Promise<{ generatedContent: Array<Object>, meta: Object, persistence: Object|null, raw: Object }>}
 */
export const generateRevisionContent = async ({
  subjectId,
  unitId,
  topicId,
  materialId,
  subjectName,
  unitName,
  topicName,
  searchQuery,
  sourceMaterials,
  parameters = {},
}) => {
  if (!subjectId || typeof subjectId !== 'string' || !subjectId.trim()) {
    throw new Error('subjectId is required to generate revision content.');
  }

  const payload = {
    subjectId: subjectId.trim(),
    ...(unitId && typeof unitId === 'string' && unitId.trim() && { unitId: unitId.trim() }),
    ...(topicId && typeof topicId === 'string' && topicId.trim() && { topicId: topicId.trim() }),
    ...(materialId && typeof materialId === 'string' && materialId.trim() && { materialId: materialId.trim() }),
    ...(subjectName && typeof subjectName === 'string' && subjectName.trim() && { subjectName: subjectName.trim() }),
    ...(unitName && typeof unitName === 'string' && unitName.trim() && { unitName: unitName.trim() }),
    ...(topicName && typeof topicName === 'string' && topicName.trim() && { topicName: topicName.trim() }),
    ...(searchQuery && typeof searchQuery === 'string' && searchQuery.trim() && { searchQuery: searchQuery.trim() }),
    ...(Array.isArray(sourceMaterials) && sourceMaterials.length > 0 && { sourceMaterials }),
    parameters: {
      totalItems: typeof parameters.totalItems === 'number' ? parameters.totalItems : 10,
      difficulty: typeof parameters.difficulty === 'string' ? parameters.difficulty.toLowerCase() : 'mixed',
      requestedTypes: Array.isArray(parameters.requestedTypes) && parameters.requestedTypes.length > 0
        ? parameters.requestedTypes
        : ['MCQ', 'Flashcard'],
    },
  };

  const controller = new AbortController();
  // Local Ollama batches are intentionally sequential to avoid exhausting
  // the developer machine, so allow enough time for multiple selected types.
  const timeout = setTimeout(() => controller.abort(), 620000);
  let response;
  try {
    response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
  } catch (netError) {
    if (netError.name === 'AbortError') {
      throw new Error('AI generation timed out after 10 minutes. Please reduce the item count or selected formats and try again.');
    }
    throw new Error('Network error: Unable to connect to the backend server. Please check your network connection.');
  } finally {
    clearTimeout(timeout);
  }

  let data;
  try {
    data = await response.json();
  } catch (parseError) {
    throw new Error(`Server response parsing error (HTTP ${response.status}).`);
  }

  if (!response.ok || !data || data.success === false) {
    const errorMsg = data?.message || `API request failed with status ${response.status}`;
    const error = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return {
    generatedContent: data.data?.generatedContent || [],
    meta: data.data?.meta || {},
    persistence: data.data?.persistence || null,
    raw: data,
  };
};

export default {
  generateRevisionContent,
};
