import React, { useState } from 'react';
import styles from './WhatHappensNextCard.module.css';

import { normalizeWhatHappensNextData } from '../mockRevisionData';

export default function WhatHappensNextCard({ 
  data,
  onCorrect, 
  onNext,
  title,
  scenario,
  subject,
  topic
}) {
  const normalized = normalizeWhatHappensNextData(data || {});
  const activeTitle = title || normalized.title;
  const activeScenario = scenario || normalized.scenario;
  const activeSubject = subject || normalized.subject;
  const activeTopic = topic || normalized.topic;
  const options = normalized.options;
  const explanation = normalized.explanation;

  const [selectedId, setSelectedId] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);

  const handleSelect = (option) => {
    if (isAnswered) return;
    setSelectedId(option.id);
    setIsAnswered(true);
    if (option.isCorrect && onCorrect) {
      onCorrect();
    }
  };

  const selectedOption = options.find(o => o.id === selectedId);
  const isCorrect = selectedOption?.isCorrect;

  if (!activeScenario || options.length === 0) {
    return <div className={styles.container}>No scenario question is available for this session.</div>;
  }

  return (
    <div className={styles.container}>
      {/* Header Meta */}
      <div className={styles.headerBar}>
        <div className={styles.badgeGroup}>
          <span className={styles.modeBadge}>
            <span className={`material-symbols-outlined ${styles.modeIcon}`} style={{ fontSize: '16px' }}>
              psychology
            </span>
            What Happens Next?
          </span>
          <span className={styles.topicText}>{activeSubject} • {activeTopic}</span>
        </div>
        <div className={styles.sparkleBadge}>
          <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>auto_awesome</span>
          <span>+15 XP</span>
        </div>
      </div>

      {/* Scenario Card */}
      <div className={styles.scenarioCard}>
        <div className={styles.topAccent} />
        <div className={styles.scenarioHeader}>
          <div className={styles.scenarioTitleGroup}>
            <span className={`material-symbols-outlined ${styles.cpuIcon}`} style={{ fontSize: '24px' }}>
              memory
            </span>
            <h2 className={styles.scenarioTitle}>{activeTitle}</h2>
          </div>
          <span className={`material-symbols-outlined ${styles.sparkleIcon}`} style={{ fontSize: '22px' }}>
            auto_awesome
          </span>
        </div>
        <p className={styles.scenarioBody}>{activeScenario}</p>

        <div className={styles.questionPrompt}>
          <span className={`material-symbols-outlined ${styles.questionIcon}`} style={{ fontSize: '20px' }}>
            help_outline
          </span>
          <h3 className={styles.questionText}>What Happens Next?</h3>
        </div>
      </div>

      {/* Bento Grid Options */}
      <div className={styles.optionsGrid}>
        {options.map((option) => {
          const isSelected = selectedId === option.id;
          const isItemCorrect = isAnswered && option.isCorrect;
          const isItemWrong = isSelected && !option.isCorrect;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSelect(option)}
              disabled={isAnswered}
              className={`
                ${styles.optionCard} 
                ${isSelected ? styles.selectedOption : ''}
                ${isItemCorrect ? styles.correctOption : ''}
                ${isItemWrong ? styles.wrongOption : ''}
              `}
            >
              <div className={styles.optionLetter}>{option.id}</div>
              <div className={styles.optionText}>{option.text}</div>
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {isAnswered && (
        <div className={isCorrect ? styles.correctBanner : styles.wrongBanner}>
          <div className={styles.bannerLeft}>
            <div className={styles.bannerIconWrapper}>
              <span className="material-symbols-outlined" style={{ fontSize: '26px' }}>
                {isCorrect ? 'check_circle' : 'cancel'}
              </span>
            </div>
            <div>
              <div className={styles.bannerHeadline}>
                {isCorrect ? "GOOD PREDICTION! +15 XP" : "INCORRECT PREDICTION"}
              </div>
              <div className={styles.bannerSubtext}>
                {isCorrect 
                  ? explanation
                  : (explanation || 'Review the study material and try the question again.')}
              </div>
            </div>
          </div>
          <button 
            type="button" 
            className={styles.nextBtn}
            onClick={onNext}
          >
            <span>Next Scenario</span>
            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>arrow_forward</span>
          </button>
        </div>
      )}
    </div>
  );
}
