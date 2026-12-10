import React, { useState } from 'react';
import styles from './ScenarioChoiceCard.module.css';

export default function ScenarioChoiceCard({ 
  data,
  onCorrect, 
  onNext,
  scenario,
  correctOption,
  rationale,
  subject,
  topic
}) {
  const activeScenario = data?.scenario || scenario || data?.questionText || '';
  const activeCorrectOption = data?.correctOption || correctOption || '';
  const activeRationale = data?.rationale || data?.explanation || rationale || '';
  const activeSubject = data?.subject || subject || '';
  const activeTopic = data?.topic || topic || '';
  const options = Array.isArray(data?.options) ? data.options : [];

  const [selectedChoice, setSelectedChoice] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSelect = (choice) => {
    if (isSubmitted) return;
    setSelectedChoice(choice);
    setIsSubmitted(true);
    if (choice === activeCorrectOption && onCorrect) {
      onCorrect();
    }
  };

  const isCorrect = selectedChoice === activeCorrectOption;

  if (!activeScenario || !activeCorrectOption || options.length === 0) {
    return <div className={styles.container}>No scenario choice question is available for this session.</div>;
  }

  return (
    <div className={styles.container}>
      {/* Top Meta Bar */}
      <div className={styles.headerBar}>
        <div className={styles.badgeGroup}>
          <span className={styles.modeBadge}>
            <span className={`material-symbols-outlined ${styles.modeIcon}`} style={{ fontSize: '16px' }}>
              psychology
            </span>
            What Would You Choose?
          </span>
          <span className={styles.topicText}>{activeSubject} • {activeTopic}</span>
        </div>
        <div className={styles.sparkleBadge}>
          <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>auto_awesome</span>
          <span>+15 XP</span>
        </div>
      </div>

      {/* Scenario Header */}
      <div className={styles.titleSection}>
        <span className={styles.subPill}>Practical Architecture Dilemma</span>
        <h2 className={styles.scenarioHeadline}>{activeScenario}</h2>
      </div>

      {/* Choice Grid */}
      <div className={styles.choiceGrid}>
        {options.map((option) => <button
          key={option.id}
          type="button"
          onClick={() => handleSelect(option.id)}
          disabled={isSubmitted}
          className={`
            ${styles.choiceCard} 
            ${option.id === 'A' ? styles.cardA : styles.cardB}
            ${selectedChoice === option.id ? (isCorrect ? styles.selectedCardCorrect : styles.selectedCardWrong) : ''}
            ${isSubmitted && activeCorrectOption === option.id ? styles.highlightWinner : ''}
          `}
        >
          <div className={option.id === 'A' ? styles.iconCircleA : styles.iconCircleB}>
            <span className={`material-symbols-outlined ${styles.iconA}`} style={{ fontSize: '48px', fontVariationSettings: "'FILL' 1" }}>
              {option.icon || 'check_circle'}
            </span>
          </div>
          <div className={styles.choiceDetails}>
            <h3 className={styles.choiceTitle}>{option.title || option.text || option.label}</h3>
            <p className={styles.choiceDesc}>{option.desc || ''}</p>
          </div>
          <div className={option.id === 'A' ? styles.selectPillA : styles.selectPillB}>
            <span>Select {option.id}</span>
          </div>
        </button>)}
      </div>

      {/* Rationale & Feedback */}
      {isSubmitted && (
        <div className={styles.feedbackSection}>
          <div className={isCorrect ? styles.correctBanner : styles.wrongBanner}>
            <div className={styles.bannerHeader}>
              <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                {isCorrect ? 'check_circle' : 'info'}
              </span>
              <h4>{isCorrect ? "EXCELLENT DECISION! +15 XP" : "SUB-OPTIMAL CHOICE"}</h4>
            </div>
            <p className={styles.rationaleText}>{activeRationale}</p>
          </div>

          <div className={styles.actionRow}>
            <button 
              type="button" 
              className={styles.nextBtn}
              onClick={onNext}
            >
              <span>Next Challenge</span>
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>arrow_forward</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
