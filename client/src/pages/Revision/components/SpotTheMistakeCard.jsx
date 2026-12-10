import React, { useEffect, useState } from 'react';
import styles from './SpotTheMistakeCard.module.css';

import { normalizeSpotMistakeData } from '../mockRevisionData';

export default function SpotTheMistakeCard({ 
  data,
  onCorrect, 
  onNext,
  timerSeconds = 30,
  subject,
  topic
}) {
  const normalized = normalizeSpotMistakeData(data || {});
  const activeSubject = subject || normalized.subject;
  const activeTopic = topic || normalized.topic;
  const tokens = normalized.tokens;
  const explanation = normalized.explanation;

  const [isFound, setIsFound] = useState(false);
  const [wrongClickId, setWrongClickId] = useState(null);
  const [wrongMessage, setWrongMessage] = useState('');
  const questionKey = data?._id || data?.questionText || normalized.statementWithMistake;

  useEffect(() => {
    setIsFound(false);
    setWrongClickId(null);
    setWrongMessage('');
  }, [questionKey]);

  const handleTokenClick = (token) => {
    if (isFound) return;

    if (token.isMistake) {
      setIsFound(true);
      if (onCorrect) onCorrect();
    } else {
      setWrongClickId(token.id);
      setWrongMessage('That word is correct. Select the word or phrase that makes the statement factually incorrect.');
      setTimeout(() => {
        setWrongClickId(null);
        setWrongMessage('');
      }, 700);
    }
  };

  const hasMistakeTarget = tokens.some((token) => token.isMistake);

  if (tokens.length === 0 || !normalized.mistake || !normalized.correction || !hasMistakeTarget) {
    return <div className={styles.container}>This spot-the-mistake question has invalid answer data and cannot be displayed.</div>;
  }

  return (
    <div className={styles.container}>
      {/* Header Meta */}
      <div className={styles.headerBar}>
        <div className={styles.badgeGroup}>
          <span className={styles.modeBadge}>
            <span className={`material-symbols-outlined ${styles.modeIcon}`} style={{ fontSize: '16px' }}>
              search_check
            </span>
            Spot the Mistake
          </span>
          <span className={styles.topicText}>{activeSubject} • {activeTopic}</span>
        </div>
        <div className={styles.timerBadge}>
          <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>timer</span>
          <span>{timerSeconds}s</span>
        </div>
      </div>

      <div className={styles.titleSection}>
        <h2 className={styles.title}>Find the Erroneous Word</h2>
        <p className={styles.subtitle}>Click on the specific word or phrase in the statement below that makes it factually incorrect.</p>
      </div>

      {/* Interactive Sentence Board */}
      <div className={styles.sentenceBoard}>
        <div className={styles.tokenContainer}>
          {tokens.map((token) => {
            const isTarget = token.isMistake && isFound;
            const isWrong = token.id === wrongClickId;

            return (
              <button
                key={token.id}
                type="button"
                onClick={() => handleTokenClick(token)}
                disabled={isFound}
                className={`
                  ${styles.tokenBtn} 
                  ${isTarget ? styles.correctToken : ''}
                  ${isWrong ? styles.wrongToken : ''}
                `}
              >
                {isTarget ? (
                  <span className={styles.correctedWrapper}>
                    <span className={styles.struckWord}>{token.text}</span>
                    <span className={styles.replacementWord}>{token.correction}</span>
                  </span>
                ) : (
                  <span>{token.text}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {wrongMessage && <p role="alert">{wrongMessage}</p>}

      {/* Feedback & AI Explanation when Found */}
      {isFound && (
        <div className={styles.explanationSection}>
          <div className={styles.rewardBanner}>
            <div className={styles.bannerLeft}>
              <div className={styles.sparkleCircle}>
                <span className={`material-symbols-outlined ${styles.sparkleIcon}`} style={{ fontSize: '22px' }}>
                  auto_awesome
                </span>
              </div>
              <div>
                <div className={styles.bannerTitle}>NICE CATCH!</div>
                <div className={styles.bannerSubtitle}>+15 XP Earned</div>
              </div>
            </div>
            <div className={styles.bannerBadge}>
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>check_circle</span>
              <span>Correct Mistake Identified</span>
            </div>
          </div>

          <div className={styles.aiExplanationCard}>
            <div className={styles.aiHeader}>
              <span className={`material-symbols-outlined ${styles.bulbIcon}`} style={{ fontSize: '18px' }}>
                lightbulb
              </span>
              <h4>AI Explanation</h4>
            </div>
            <p className={styles.aiText}>
              {explanation || 'The selected phrase is factually incorrect according to the study material.'}
            </p>
          </div>

          <div className={styles.actionRow}>
            <button 
              type="button" 
              className={styles.continueBtn}
              onClick={onNext}
            >
              <span>Continue</span>
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>arrow_forward</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
