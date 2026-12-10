const request = async (url, options = {}) => {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      credentials: 'include',
    });
  } catch {
    throw new Error('Unable to connect to the practice server.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.success) {
    const error = new Error(data?.message || `Practice request failed with status ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return data;
};

export const startPracticeSession = (options) => request('/api/practice-sessions', {
  method: 'POST',
  body: JSON.stringify(options),
});

export const submitPracticeAnswer = (sessionId, payload) => request(
  `/api/practice-sessions/${sessionId}/answers`,
  { method: 'POST', body: JSON.stringify(payload) },
);

export const completePracticeSession = (sessionId) => request(
  `/api/practice-sessions/${sessionId}/complete`,
  { method: 'POST', body: JSON.stringify({}) },
);

export const getTodaysRevision = (subjectId) => request(
  subjectId ? `/api/revisions/today?subjectId=${encodeURIComponent(subjectId)}` : '/api/revisions/today',
  { method: 'GET' },
);

export const startUnifiedRevisionSession = (options = {}) => request('/api/revisions/sessions', {
  method: 'POST',
  body: JSON.stringify(options),
});

export const completeUnifiedRevisionSession = (sessionId, payload = {}) => request(
  `/api/revisions/sessions/${sessionId}/complete`,
  { method: 'POST', body: JSON.stringify(payload) },
);

export default {
  startPracticeSession,
  submitPracticeAnswer,
  completePracticeSession,
  getTodaysRevision,
  startUnifiedRevisionSession,
  completeUnifiedRevisionSession,
};
