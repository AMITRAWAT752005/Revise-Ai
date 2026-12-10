import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import SideNavBar from '../../components/Navigation/SideNavBar';
import BottomNavBar from '../../components/Navigation/BottomNavBar';

// Prompt 1 Components
import QuickPickCard from './components/QuickPickCard';
import FillTheGapCard from './components/FillTheGapCard';
import FlashcardCard from './components/FlashcardCard';
import ShortAnswerCard from './components/ShortAnswerCard';
import ShortAnswerEvaluation from './components/ShortAnswerEvaluation';
import CorrectFeedbackModal from './components/CorrectFeedbackModal';
import WrongFeedbackModal from './components/WrongFeedbackModal';
import ComboRewardModal from './components/ComboRewardModal';

// Prompt 2 Components
import MatchItCard from './components/MatchItCard';
import PutInOrderCard from './components/PutInOrderCard';
import SpotTheMistakeCard from './components/SpotTheMistakeCard';
import TrueFalseCard from './components/TrueFalseCard';
import ScenarioChoiceCard from './components/ScenarioChoiceCard';
import WhatHappensNextCard from './components/WhatHappensNextCard';
import RankItCard from './components/RankItCard';
import SessionCompleteCard from './components/SessionCompleteCard';

import {
  startPracticeSession,
  submitPracticeAnswer,
  completePracticeSession,
} from '../../services/practiceService';
import styles from './Revision.module.css';

const STITCH_MODES = [
  { id: 'quick_pick', label: '1. Quick Pick' },
  { id: 'fill_gap', label: '2. Fill Gap' },
  { id: 'flashcard_front', label: '3. Flashcard Front' },
  { id: 'flashcard_back', label: '4. Flashcard Back' },
  { id: 'short_answer', label: '5. Short Answer' },
  { id: 'evaluation', label: '6. AI Evaluation' },
  { id: 'match_it', label: '7. Match It' },
  { id: 'put_in_order', label: '8. Put in Order' },
  { id: 'spot_mistake', label: '9. Spot Mistake' },
  { id: 'true_false', label: '10. True / False' },
  { id: 'scenario_choice', label: '11. Scenario Choice' },
  { id: 'what_happens_next', label: '12. What Next?' },
  { id: 'rank_it', label: '13. Rank It' },
  { id: 'correct_feedback', label: '14. Correct Feedback' },
  { id: 'wrong_feedback', label: '15. Wrong Feedback' },
  { id: 'combo_reward', label: '16. Combo Reward' },
  { id: 'session_complete', label: '17. Session Complete' }
];

const modeForQuestion = (question) => {
  switch (question?.type) {
    case 'FillInTheBlank':
    case 'FILL_BLANK':
      return 'fill_gap';
    case 'Flashcard':
      return 'flashcard_front';
    case 'TrueFalse':
    case 'TRUE_FALSE':
      return 'true_false';
    case 'MatchTheFollowing':
      return 'match_it';
    case 'Sequence':
      return 'put_in_order';
    case 'SpotTheMistake':
      return 'spot_mistake';
    case 'WhatHappensNext':
      return 'what_happens_next';
    case 'ShortAnswer':
    case 'OneWord':
      return 'short_answer';
    default:
      return 'quick_pick';
  }
};

const Revision = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [user, setUser] = useState(null);
  const [sessionActive, setSessionActive] = useState(false);
  const [currentMode, setCurrentMode] = useState('quick_pick');
  const [userAnswer, setUserAnswer] = useState('');
  const [totalXpEarned, setTotalXpEarned] = useState(0);
  const [streakCount, setStreakCount] = useState(0);
  const [correctAnswersCount, setCorrectAnswersCount] = useState(0);
  const [practiceSession, setPracticeSession] = useState(null);
  const [practiceQuestions, setPracticeQuestions] = useState([]);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [practiceError, setPracticeError] = useState(null);
  const [feedbackData, setFeedbackData] = useState(null);
  const [subjectiveEvalData, setSubjectiveEvalData] = useState(null);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        setTotalXpEarned(parsedUser.progress?.xp || parsedUser.xp || 0);
        setStreakCount(parsedUser.progress?.streak || parsedUser.streak || 0);
      }
    } catch (e) {
      console.error('Failed to parse user from localStorage', e);
    }

    const modeParam = searchParams.get('mode');
    if (modeParam && STITCH_MODES.some((m) => m.id === modeParam)) {
      setCurrentMode(modeParam);
      setSessionActive(true);
    }

  }, [searchParams]);

  const handleStartNow = async () => {
    setCurrentMode(modeForQuestion(practiceQuestions[0]));
    setPracticeError(null);

    const subjectIdParam = searchParams.get('subjectId');
    if (!subjectIdParam) {
      setPracticeError('Open Revision from a subject so questions can be scoped correctly.');
      return;
    }

    setPracticeLoading(true);
    try {
      const requestedTypes = (searchParams.get('types') || '')
        .split(',')
        .map((type) => type.trim())
        .filter(Boolean)
      const result = await startPracticeSession({
        subjectId: subjectIdParam,
        unitId: searchParams.get('unitId') || undefined,
        topicId: searchParams.get('topicId') || undefined,
        difficulty: searchParams.get('difficulty') || 'mixed',
        count: Number(searchParams.get('count')) || 10,
        types: requestedTypes,
      });
      setPracticeSession(result.session);
      setPracticeQuestions(result.questions || []);
      setSessionQuestions(result.questions || []);
      setCurrentMode(modeForQuestion(result.questions?.[0]));
      setSessionActive(true);
    } catch (error) {
      setPracticeError(error.message);
      setSessionActive(false);
    } finally {
      setPracticeLoading(false);
    }
  };


  const handleMaybeLater = () => {
    navigate('/home');
  };

  const handleSelectMode = (modeId) => {
    setCurrentMode(modeId);
    setSessionActive(true);
    setSearchParams({ mode: modeId });
  };

  // Progression Flow Handlers
  const handleQuickPickOption = (option) => {
    const question = practiceQuestions[0];
    if (practiceSession && question) {
      submitPracticeAnswer(practiceSession._id, {
        questionId: question._id,
        answer: option.label,
      }).then((result) => {
        setFeedbackData({
          subject: searchParams.get('subject') || 'Revision',
          question: question.questionText,
          userSelection: option.label,
          otherOptions: (question.options || []).filter((item) => item !== option.label),
          explanation: result.explanation,
          title: result.isCorrect ? 'Correct!' : 'Not quite!',
          answer: result.isCorrect ? option.label : undefined,
          xpEarned: result.isCorrect ? 10 : 0,
          progressStep: (result.answered || 1),
          totalSteps: result.total || practiceSession.questionIds.length,
        });
        setPracticeSession((previous) => ({
          ...previous,
          answers: [...(previous.answers || []), {
            questionId: question._id,
            isCorrect: result.isCorrect,
          }],
        }));
        setPracticeQuestions((previous) => previous.slice(1));
        if (result.isCorrect) {
          setTotalXpEarned((prev) => prev + 10);
          setCorrectAnswersCount((prev) => prev + 1);
          setCurrentMode('correct_feedback');
        } else {
          setCurrentMode('wrong_feedback');
        }
      }).catch((error) => setPracticeError(error.message));
      return;
    }

    if (option.isCorrect) {
      setTotalXpEarned((prev) => prev + 10);
      setCorrectAnswersCount((prev) => prev + 1);
      setCurrentMode('correct_feedback');
    } else {
      setCurrentMode('wrong_feedback');
    }
  };

  const handleFillGapContinue = (isCorrect) => {
    const question = practiceQuestions[0];
    if (practiceSession && question) {
      submitObjectiveAnswer(question, isCorrect);
      return;
    }
    setCurrentMode('match_it');
  };

  const submitObjectiveAnswer = async (question, answer) => {
    if (!answer?.toString().trim()) return;
    try {
      const result = await submitPracticeAnswer(practiceSession._id, {
        questionId: question._id,
        answer,
      });
      setFeedbackData({
        subject: searchParams.get('subject') || '',
        question: question.questionText,
        userSelection: answer,
        explanation: result.explanation || '',
        title: result.isCorrect ? 'Correct!' : 'Not quite!',
        answer: result.isCorrect ? answer : undefined,
        xpEarned: result.isCorrect ? 10 : 0,
        progressStep: result.answered || 1,
        totalSteps: result.total || practiceSession.questionIds.length,
      });
      setPracticeSession((previous) => ({
        ...previous,
        answers: [...(previous.answers || []), {
          questionId: question._id,
          isCorrect: result.isCorrect,
        }],
      }));
      setPracticeQuestions((previous) => previous.slice(1));
      if (result.isCorrect) {
        setTotalXpEarned((previous) => previous + 10);
        setCorrectAnswersCount((previous) => previous + 1);
      }
      setCurrentMode(result.isCorrect ? 'correct_feedback' : 'wrong_feedback');
    } catch (error) {
      setPracticeError(error.message);
    }
  };

  const handleNextBankQuestion = () => {
    setCurrentMode(modeForQuestion(practiceQuestions[0]));
  };

  const advancePracticeQuestion = () => {
    if (!practiceSession) return false;
    const remainingQuestions = practiceQuestions.slice(1);
    setPracticeQuestions(remainingQuestions);
    if (remainingQuestions.length > 0) {
      setCurrentMode(modeForQuestion(remainingQuestions[0]));
    } else {
      setCurrentMode('session_complete');
    }
    return true;
  };

  const handleMatchItNext = () => {
    if (advancePracticeQuestion()) return;
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('put_in_order');
  };

  const handlePutInOrderNext = () => {
    if (advancePracticeQuestion()) return;
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('spot_mistake');
  };

  const handleSpotMistakeNext = () => {
    if (advancePracticeQuestion()) return;
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('true_false');
  };

  const handleTrueFalseNext = () => {
    if (advancePracticeQuestion()) return;
    setTotalXpEarned((prev) => prev + 10);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('scenario_choice');
  };

  const handleScenarioChoiceNext = () => {
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('what_happens_next');
  };

  const handleWhatHappensNext = () => {
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('rank_it');
  };

  const handleRankItNext = () => {
    setTotalXpEarned((prev) => prev + 15);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('flashcard_front');
  };

  const handleFlashcardRate = (rating) => {
    const xpBonus = rating === 'easy' ? 15 : rating === 'good' ? 10 : 5;
    setTotalXpEarned((prev) => prev + xpBonus);
    setCorrectAnswersCount((prev) => prev + 1);
    setCurrentMode('short_answer');
  };

  const handleShortAnswerSubmit = async (submittedText) => {
    setUserAnswer(submittedText);
    const question = practiceQuestions[0];
    if (practiceSession && question?.type === 'OneWord') {
      submitObjectiveAnswer(question, submittedText);
      return;
    }

    if (practiceSession && question) {
      setPracticeLoading(true);
      setPracticeError(null);
      try {
        const result = await submitPracticeAnswer(practiceSession._id, {
          questionId: question._id,
          answer: submittedText,
        });
        const evalResult = result.evaluation || {};
        const xpEarned = Math.round(((evalResult.score || 0) / (evalResult.maxScore || 10)) * 20);
        setSubjectiveEvalData({
          questionIndex: result.answered || 1,
          totalQuestions: result.total || sessionQuestions.length || 1,
          question: question.questionText,
          userAnswer: submittedText,
          idealAnswer: result.idealAnswer || question.idealAnswer,
          score: typeof evalResult.score === 'number' ? evalResult.score : 0,
          maxScore: evalResult.maxScore || 10,
          xpEarned,
          headline: evalResult.headline || (result.isCorrect ? 'Good Answer!' : 'Needs Review'),
          summary: evalResult.feedback || result.explanation || '',
          criteria: Array.isArray(evalResult.criteria) ? evalResult.criteria : [],
          quickTip: evalResult.quickTip || result.explanation || '',
        });
        setPracticeQuestions((prev) => prev.slice(1));
        setPracticeSession((prev) => prev ? {
          ...prev,
          answers: [
            ...(prev.answers || []),
            { questionId: question._id, answer: submittedText, isCorrect: result.isCorrect },
          ],
          score: result.score,
        } : prev);
        setTotalXpEarned((prev) => prev + xpEarned);
        if (result.isCorrect) setCorrectAnswersCount((prev) => prev + 1);
        setCurrentMode('evaluation');
      } catch (error) {
        setPracticeError(error.message);
      } finally {
        setPracticeLoading(false);
      }
      return;
    }

    setTotalXpEarned((prev) => prev + 20);
    setCurrentMode('evaluation');
  };

  const handleEvaluationNext = async () => {
    if (practiceSession) {
      await handlePracticeFeedbackNext();
      return;
    }
    setCurrentMode('combo_reward');
  };

  const handlePracticeFeedbackNext = async () => {
    if (practiceSession && practiceQuestions.length === 0) {
      try {
        const result = await completePracticeSession(practiceSession._id);
        if (result.session) {
          setPracticeSession(result.session);
        }
      } catch (error) {
        setPracticeError(error.message);
      }
      setCurrentMode('session_complete');
      return;
    }
    setCurrentMode(modeForQuestion(practiceQuestions[0]));
  };

  const handleComboContinue = () => {
    setTotalXpEarned((prev) => prev + 25);
    setStreakCount((prev) => prev + 1);
    setCurrentMode('session_complete');
  };

  const handleRestartSession = () => {
    setCurrentMode('quick_pick');
  };

  return (
    <div className={styles.revisionContainer}>
      {/* Desktop Sidebar Navigation */}
      <SideNavBar
        user={user}
        xpEarned={totalXpEarned}
        onQuickRevision={handleStartNow}
      />

      {/* Main Workspace */}
      <main className={styles.mainWorkspace}>
        {/* Top App Bar */}
        <header className={styles.topBar}>
          <div className={styles.brandGroup}>
            <button
              className={styles.mobileMenuBtn}
              onClick={() => navigate('/home')}
              aria-label="Back to Home"
            >
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <span className={styles.mobileLogoTitle}>ReviseAI</span>
          </div>

          <div className={styles.topActions}>
            <div className={styles.streakBadge} title="Active Streak">
              <span
                className="material-symbols-outlined"
                style={{ fontVariationSettings: "'FILL' 1", color: '#ea580c' }}
              >
                local_fire_department
              </span>
              <span className={styles.streakNumber}>{streakCount}</span>
            </div>

            <div className={styles.xpBadge} title="Total XP Earned">
              <span
                className="material-symbols-outlined"
                style={{ fontVariationSettings: "'FILL' 1", color: '#ffd700' }}
              >
                workspace_premium
              </span>
              <span className={styles.xpNumber}>{totalXpEarned} XP</span>
            </div>

            <button
              className={styles.iconBtn}
              onClick={() => navigate('/settings')}
              title="Settings"
            >
              <span className="material-symbols-outlined">settings</span>
            </button>
          </div>
        </header>

        {/* Content Canvas */}
        <div className={styles.contentCanvas}>
          {!sessionActive ? (
            /* ==================================================== */
            /* COMMITMENT PROMPT MODAL (ENTRY SCREEN)               */
            /* ==================================================== */
            <div className={styles.modalOverlay}>
              <div
                className={styles.modalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby="commitment-title"
              >
                <div className={styles.dragHandle}></div>

                <div className={styles.iconContainer}>
                  <span
                    className={`material-symbols-outlined ${styles.sparkleIcon}`}
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    auto_awesome
                  </span>
                </div>

                <h2 id="commitment-title" className={styles.modalTitle}>
                  Ready to lock in?
                </h2>

                <p className={styles.modalDescription}>
                  10 minutes is all it takes to make it stick. Complete the daily
                  interactive revision session to keep your streak glowing!
                </p>

                {practiceError && (
                <p role="alert" className={styles.modalError}>
                  {practiceError}
                </p>
                )}

                <div className={styles.actionGroup}>
                <button
                  className={styles.startNowBtn}
                  onClick={handleStartNow}
                  disabled={practiceLoading}
                >
                  <span>{practiceLoading ? 'Loading questions...' : 'Start Now'}</span>
                  <span
                    className="material-symbols-outlined"
                    style={{ fontSize: '18px' }}
                  >
                    {practiceLoading ? 'progress_activity' : 'arrow_forward'}
                  </span>
                </button>
                  <button
                    className={styles.maybeLaterBtn}
                    onClick={handleMaybeLater}
                  >
                    Maybe Later
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ==================================================== */
            /* ACTIVE STITCH REVISION SCREENS (PROMPTS 1 & 2)       */
            /* ==================================================== */
            <div className={styles.screenRenderer}>
              {/* 1. Quick Pick */}
              {currentMode === 'quick_pick' && (
                practiceSession && !practiceQuestions[0] ? (
                  <div className={styles.emptyState}>
                    {practiceError || 'No questions are available for this subject yet.'}
                  </div>
                ) : (
                  <QuickPickCard
                    data={practiceQuestions[0] ? {
                      question: practiceQuestions[0].questionText,
                      description: practiceQuestions[0].description || '',
                      options: (practiceQuestions[0].options || []).map((option, index) => ({
                        id: `option-${index}`,
                        label: typeof option === 'string' ? option : (option.label || option.text || ''),
                        icon: 'radio_button_checked',
                      })),
                      progress: practiceSession
                        ? Math.round(((practiceSession.answers?.length || 0) / practiceSession.questionIds.length) * 100)
                        : 0,
                    } : {}}
                    onSelectOption={handleQuickPickOption}
                    onBack={() => setSessionActive(false)}
                  />
                )
              )}

              {/* 2. Fill the Gap */}
              {currentMode === 'fill_gap' && (
                <FillTheGapCard
                  data={practiceSession ? {
                    ...practiceQuestions[0],
                    statement: practiceQuestions[0]?.questionText,
                  } : {}}
                  onContinue={handleFillGapContinue}
                  onBack={() => setCurrentMode('quick_pick')}
                />
              )}

              {/* 3. Flashcard Front */}
              {currentMode === 'flashcard_front' && (
                <FlashcardCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  initialFlipped={false}
                  onRate={handleFlashcardRate}
                  onBack={() => setCurrentMode('rank_it')}
                />
              )}

              {/* 4. Flashcard Back */}
              {currentMode === 'flashcard_back' && (
                <FlashcardCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  initialFlipped={true}
                  onRate={handleFlashcardRate}
                  onBack={() => setCurrentMode('flashcard_front')}
                />
              )}

              {/* 5. Short Answer Empty/Input */}
              {currentMode === 'short_answer' && (
                <ShortAnswerCard
                  data={practiceSession ? {
                    ...practiceQuestions[0],
                    question: practiceQuestions[0]?.questionText,
                    description: practiceQuestions[0]?.description || '',
                  } : {}}
                  onSubmit={handleShortAnswerSubmit}
                  onBack={() => setCurrentMode('flashcard_front')}
                />
              )}

              {/* 6. AI Short Answer Evaluation */}
              {currentMode === 'evaluation' && (
                <ShortAnswerEvaluation
                  data={practiceSession && subjectiveEvalData ? subjectiveEvalData : {
                    questionIndex: 6,
                    totalQuestions: 17,
                    question: '',
                    userAnswer:
                      userAnswer ||
                      '',
                    score: 9,
                    maxScore: 10,
                    xpEarned: 20,
                    headline: 'Outstanding Precision!',
                    summary:
                      "You've grasped the core distinction between reliability, handshake overhead, and streaming throughput.",
                    criteria: [],
                    quickTip: ''
                  }}
                  onNext={handleEvaluationNext}
                  onReport={() => alert('Feedback noted for AI fine-tuning.')}
                  onBack={() => setCurrentMode('short_answer')}
                />
              )}

              {/* 7. Match It (Prompt 2) */}
              {currentMode === 'match_it' && (
                practiceSession ? (
                  <MatchItCard
                    data={practiceQuestions[0]}
                    onCorrect={() => {}}
                    onNext={handleMatchItNext}
                  />
                ) : <div className={styles.emptyState}>Start a practice session to load questions.</div>
              )}

              {/* 8. Put in Order / Immersion (Prompt 2) */}
              {currentMode === 'put_in_order' && (
                <PutInOrderCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handlePutInOrderNext}
                />
              )}

              {/* 9. Spot the Mistake (Prompt 2) */}
              {currentMode === 'spot_mistake' && (
                <SpotTheMistakeCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handleSpotMistakeNext}
                />
              )}

              {/* 10. True / False (Prompt 2) */}
              {currentMode === 'true_false' && (
                <TrueFalseCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handleTrueFalseNext}
                />
              )}

              {/* 11. Scenario Choice (Prompt 2) */}
              {currentMode === 'scenario_choice' && (
                <ScenarioChoiceCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handleScenarioChoiceNext}
                />
              )}

              {/* 12. What Happens Next? (Prompt 2) */}
              {currentMode === 'what_happens_next' && (
                <WhatHappensNextCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handleWhatHappensNext}
                />
              )}

              {/* 13. Rank It (Prompt 2) */}
              {currentMode === 'rank_it' && (
                <RankItCard
                  data={practiceSession ? practiceQuestions[0] : {}}
                  onCorrect={() => {}}
                  onNext={handleRankItNext}
                />
              )}

              {/* 14. Correct Feedback Modal */}
              {currentMode === 'correct_feedback' && (
                <CorrectFeedbackModal
                  data={feedbackData || undefined}
                  onNext={handlePracticeFeedbackNext}
                  onAgain={() => setCurrentMode('quick_pick')}
                />
              )}

              {/* 15. Wrong Feedback Modal */}
              {currentMode === 'wrong_feedback' && (
                <WrongFeedbackModal
                  data={feedbackData || undefined}
                  onGotIt={handlePracticeFeedbackNext}
                  onTryAgain={() => setCurrentMode('quick_pick')}
                  onBack={() => setCurrentMode('quick_pick')}
                />
              )}

              {/* 16. Combo Reward Modal */}
              {currentMode === 'combo_reward' && (
                <ComboRewardModal onContinue={handleComboContinue} />
              )}

              {/* 17. Session Complete (Prompt 2) */}
              {currentMode === 'session_complete' && (
                <SessionCompleteCard
                  onRestart={handleRestartSession}
                  totalQuestions={practiceSession?.questionIds?.length || correctAnswersCount}
                  correctCount={practiceSession
                    ? practiceSession.answers?.filter((answer) => answer.isCorrect).length
                    : correctAnswersCount}
                  xpEarned={practiceSession
                    ? (practiceSession.answers?.filter((answer) => answer.isCorrect).length || 0) * 10
                    : totalXpEarned}
                  streakDays={streakCount}
                  subject={searchParams.get('subject') || 'Revision'}
                  topicBreakdown={Array.from(new Set(sessionQuestions.map((question) => question.topic).filter(Boolean)))
                    .map((topic) => ({ name: topic, score: Math.round((correctAnswersCount / Math.max(1, sessionQuestions.length)) * 100) }))}
                />
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <BottomNavBar />
    </div>
  );
};

export default Revision;
