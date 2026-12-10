// ─── 2. Data Normalizers & Adapters ─────────────────────────────────────────

/**
 * Normalizes MCQ item from AI contract or Mongoose Question model into QuickPickCard props.
 */
export function normalizeMCQData(item = {}) {
  const rawOptions = item.options || [];
  const correctAnswerText = item.answer || item.correctAnswer || '';
  
  const options = rawOptions.map((opt, idx) => {
    if (typeof opt === 'object' && opt !== null) {
      return {
        id: opt.id || `opt-${idx + 1}`,
        icon: opt.icon || (idx === 0 ? 'memory' : idx === 1 ? 'database' : idx === 2 ? 'router' : 'settings'),
        label: opt.label || opt.text || String(opt),
        isCorrect: typeof opt.isCorrect === 'boolean' 
          ? opt.isCorrect 
          : (opt.label || opt.text) === correctAnswerText
      };
    }
    const label = String(opt).trim();
    return {
      id: `opt-${idx + 1}`,
      icon: idx === 0 ? 'memory' : idx === 1 ? 'database' : idx === 2 ? 'router' : 'settings',
      label,
      isCorrect: label === correctAnswerText.trim()
    };
  });

  return {
    subject: item.subject || '',
    module: item.module || item.topic || '',
    progress: Number.isFinite(item.progress) ? item.progress : 0,
    question: item.question || item.questionText || '',
    description: item.description || item.explanation || '',
    options
  };
}

/**
 * Normalizes FillInTheBlank item into FillTheGapCard props.
 */
export function normalizeFillGapData(item = {}) {
  let prefix = item.prefix;
  let suffix = item.suffix;
  const statement = item.statement || item.questionText || '';
  const correctAnswer = item.answer || item.correctAnswer;

  if ((!prefix || !suffix) && statement) {
    if (statement.includes('[BLANK]')) {
      const parts = statement.split('[BLANK]');
      prefix = parts[0]?.trim() || '';
      suffix = parts[1]?.trim() || '';
    } else {
      prefix = statement;
      suffix = '';
    }
  }

  let options = item.options;
  if (!Array.isArray(options) || options.length === 0) {
    options = [];
  }

  return {
    topic: item.topic || item.subject || '',
    progress: item.progress || 0,
    prefix: prefix || '',
    suffix: suffix || '',
    statement,
    correctAnswer: correctAnswer,
    explanation: item.explanation || '',
    options: options
  };
}

/**
 * Normalizes Flashcard item into FlashcardCard props.
 */
export function normalizeFlashcardData(item = {}) {
  const frontText = item.front || item.question || item.questionText || '';
  const backText = item.back || item.answerDefinition || item.answer || item.correctAnswer || '';

  return {
    subject: item.subject || '',
    category: item.category || item.tags?.[0] || '',
    index: Number.isFinite(item.index) ? item.index : 0,
    total: Number.isFinite(item.total) ? item.total : 0,
    question: frontText,
    answerTitle: item.answerTitle || frontText.replace(/^(What is |Explain |Define )/i, '').replace(/\?$/, '') || 'Key Concept',
    answerDefinition: backText,
    conditionsTitle: item.conditionsTitle || 'Key Points / Conditions:',
    conditions: Array.isArray(item.conditions) ? item.conditions : []
  };
}

/**
 * Normalizes MatchTheFollowing item into MatchItCard props.
 */
export function normalizeMatchData(item = {}) {
  const pairs = Array.isArray(item.pairs)
    ? item.pairs.map((p, idx) => ({
      id: String(idx + 1),
      concept: p.concept || p.left || '',
      definition: p.definition || p.right || ''
    }))
    : [];

  return {
    subject: item.subject || '',
    topic: item.topic || '',
    pairs: pairs
  };
}

/**
 * Normalizes Sequence item into PutInOrderCard props.
 */
export function normalizeSequenceData(item = {}) {
  let items = [];
  if (Array.isArray(item.items) && item.items.length > 0) {
    items = item.items.map((step, idx) => ({
      id: step.id || `step-${idx + 1}`,
      label: step.label || `Step ${idx + 1}`,
      title: step.title || step.label || `Step ${idx + 1}`,
      desc: step.desc || step.description || '',
      correctPos: Number.isInteger(step.correctPos) ? step.correctPos : idx,
    }));
  } else if (Array.isArray(item.orderedItems)) {
    items = item.orderedItems.map((text, idx) => {
      const parts = text.split(/[:\-(➔)]/);
      const label = parts.length > 1 ? parts[0].trim() : `Step ${idx + 1}`;
      const desc = parts.length > 1 ? parts.slice(1).join(' ').trim() : text;
      return {
        id: `step-${idx + 1}`,
        label: label,
        title: label,
        desc: desc,
        correctPos: idx
      };
    });
  }

  return {
    title: item.title || item.question || item.questionText || '',
    instruction: item.instruction || 'Arrange the items in the correct chronological sequence.',
    subject: item.subject || '',
    topic: item.topic || '',
    items
  };
}

/**
 * Normalizes SpotTheMistake item into SpotTheMistakeCard props.
 */
export function normalizeSpotMistakeData(item = {}) {
  const statement = item.statementWithMistake || item.questionText || '';
  const mistakeWord = (item.mistake || '').toLowerCase().trim();
  const correctionWord = item.correction || '';

  const normalizeToken = (value) => value
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '')
    .trim();
  const statementTokens = statement ? statement.split(/\s+/) : [];
  const normalizedMistakeTokens = mistakeWord
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);
  const normalizedStatementTokens = statementTokens.map(normalizeToken);
  let mistakeStart = -1;
  let mistakeLength = normalizedMistakeTokens.length;

  if (
    normalizedMistakeTokens.length > 0
    && normalizedMistakeTokens.length < normalizedStatementTokens.length
  ) {
    for (let index = 0; index <= normalizedStatementTokens.length - normalizedMistakeTokens.length; index += 1) {
      const matches = normalizedMistakeTokens.every(
        (token, offset) => normalizedStatementTokens[index + offset] === token,
      );
      if (matches) {
        mistakeStart = index;
        break;
      }
    }
  }

  if (mistakeStart < 0 && normalizedMistakeTokens.length > 0) {
    const ignoredWords = new Set([
      'a', 'an', 'and', 'are', 'be', 'by', 'for', 'in', 'is', 'it',
      'of', 'on', 'or', 'that', 'the', 'to', 'with',
    ]);
    const overlappingIndexes = normalizedStatementTokens
      .map((token, index) => ({ token, index }))
      .filter(({ token }) => token && !ignoredWords.has(token) && normalizedMistakeTokens.includes(token));

    if (overlappingIndexes.length > 0) {
      const lastOverlap = overlappingIndexes[overlappingIndexes.length - 1];
      mistakeStart = lastOverlap.index;
      mistakeLength = 1;
    }
  }

  const tokens = statementTokens.map((word, idx) => {
    const isPhraseMistake = mistakeStart >= 0
      && idx >= mistakeStart
      && idx < mistakeStart + mistakeLength;
    const isSingleTokenMistake = mistakeStart < 0
      && normalizedStatementTokens[idx] === normalizeToken(mistakeWord);
    const isMistake = isPhraseMistake || isSingleTokenMistake;
    return {
      id: `t-${idx + 1}`,
      text: word,
      isMistake: isMistake,
      correction: isMistake ? correctionWord : undefined
    };
  });

  return {
    subject: item.subject || '',
    topic: item.topic || '',
    statementWithMistake: statement,
    mistake: item.mistake || '',
    correction: correctionWord,
    explanation: item.explanation || '',
    tokens: tokens
  };
}

/**
 * Normalizes WhatHappensNext item into WhatHappensNextCard props.
 */
export function normalizeWhatHappensNextData(item = {}) {
  let options = [];
  if (Array.isArray(item.options)) {
    options = item.options;
  } else if (item.correctOutcome && Array.isArray(item.incorrectOutcomes)) {
    const raw = [
      { text: item.correctOutcome, isCorrect: true },
      ...item.incorrectOutcomes.map((t) => ({ text: t, isCorrect: false }))
    ].sort(() => Math.random() - 0.5);

    const letters = ['A', 'B', 'C', 'D'];
    options = raw.slice(0, 4).map((opt, idx) => ({
      id: letters[idx],
      text: opt.text,
      isCorrect: opt.isCorrect
    }));
  }

  return {
    subject: item.subject || '',
    topic: item.topic || '',
    title: item.title || item.question || '',
    scenario: item.scenario || item.questionText || '',
    explanation: item.explanation || '',
    options
  };
}
