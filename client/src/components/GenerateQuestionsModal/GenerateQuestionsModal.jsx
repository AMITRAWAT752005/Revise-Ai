import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateRevisionContent } from '../../services/aiService';
import styles from './GenerateQuestionsModal.module.css';

const DIFFICULTY_OPTIONS = [
  { id: 'mixed', label: 'Mixed' },
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

const FIXED_TOTAL_ITEMS = 20;
const FIXED_TYPE_COUNTS = {
  MCQ: 2,
  FillInTheBlank: 2,
  TrueFalse: 2,
  OneWord: 2,
  MatchTheFollowing: 2,
  Sequence: 2,
  SpotTheMistake: 2,
  WhatHappensNext: 2,
  Flashcard: 4,
};
const FIXED_TYPES = Object.keys(FIXED_TYPE_COUNTS);

const GenerateQuestionsModal = ({
  isOpen,
  onClose,
  subjectId,
  unitId,
  topicId,
  subjectName = 'Subject',
  unitName = '',
  topicName = '',
  onSuccess,
}) => {
  const navigate = useNavigate();

  // Form State
  const [totalItems] = useState(FIXED_TOTAL_ITEMS);
  const [difficulty, setDifficulty] = useState('mixed');
  const [selectedTypes] = useState(FIXED_TYPES);

  // Flow State: 'config' | 'loading' | 'success' | 'error'
  const [modalState, setModalState] = useState('config');
  const [errorMessage, setErrorMessage] = useState('');
  const [generationSummary, setGenerationSummary] = useState(null);

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setModalState('config');
      setErrorMessage('');
      setGenerationSummary(null);
    }
  }, [isOpen]);

  // Handle ESC key close
  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === 'Escape' && modalState !== 'loading') {
        onClose();
      }
    },
    [onClose, modalState]
  );

  useEffect(() => {
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (modalState === 'loading') return; // Prevent accidental duplicate submissions
    if (!subjectId) {
      setErrorMessage('Missing subject context. Please select a valid subject.');
      return;
    }
    setModalState('loading');
    setErrorMessage('');

    try {
      const result = await generateRevisionContent({
        subjectId,
        unitId: unitId || undefined,
        topicId: topicId || undefined,
        subjectName: subjectName || undefined,
        unitName: unitName || undefined,
        topicName: topicName || undefined,
        parameters: {
          totalItems,
          difficulty,
          requestedTypes: selectedTypes,
          typeCounts: FIXED_TYPE_COUNTS,
        },
      });

      setGenerationSummary(result);
      setModalState('success');

      if (onSuccess) {
        onSuccess(result);
      }
    } catch (err) {
      console.error('Error during AI revision content generation:', err);
      setErrorMessage(err.message || 'Failed to generate AI revision content. Please verify your connection or try again.');
      setModalState('config'); // Return to config so user can adjust or retry
    }
  };

  const handleStartRevisionNow = () => {
    onClose();
    const params = new URLSearchParams();
    if (subjectId) params.set('subjectId', subjectId);
    if (unitId) params.set('unitId', unitId);
    if (topicId) params.set('topicId', topicId);
    if (topicName) params.set('topic', topicName);
    else if (subjectName) params.set('subject', subjectName);
    params.set('difficulty', difficulty);
    params.set('count', String(totalItems));
    params.set('types', selectedTypes.join(','));

    navigate(`/revision?${params.toString()}`);
  };

  const contextTitle = topicName || (unitName ? `${unitName} • ${subjectName}` : subjectName);

  return (
    <div className={styles.modalBackdrop} onClick={() => modalState !== 'loading' && onClose()}>
      <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.glowTopBorder} />

        {/* Modal Header */}
        <div className={styles.modalHeader}>
          <div className={styles.headerLeft}>
            <div className={styles.headerIcon}>
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <div>
              <h2 className={styles.modalTitle}>Generate AI Revision</h2>
              <p className={styles.modalSubtitle} title={contextTitle}>
                {contextTitle}
              </p>
            </div>
          </div>
          <button
            className={styles.closeBtn}
            onClick={onClose}
            aria-label="Close"
            disabled={modalState === 'loading'}
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Modal Body */}
        {modalState === 'loading' ? (
          <div className={styles.loadingState}>
            <div className={styles.spinner} />
            <p className={styles.loadingText}>Generating AI Revision Content...</p>
            <p className={styles.loadingSubtext}>
              Analyzing study materials to generate a balanced {totalItems}-item revision set.
            </p>
          </div>
        ) : modalState === 'success' ? (
          <div className={styles.successState}>
            <div className={styles.successIconBox}>
              <span className="material-symbols-outlined" style={{ fontSize: '28px' }}>
                check_circle
              </span>
            </div>
            <h3 className={styles.successTitle}>Questions Generated Successfully!</h3>
            <p className={styles.successSummary}>
              Created {generationSummary?.generatedContent?.length || totalItems} revision items tailored to your syllabus.
            </p>

            <div className={styles.statsPillRow}>
              {generationSummary?.persistence?.saved > 0 && (
                <span className={`${styles.statPill} ${styles.statPillHighlight}`}>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>save</span>
                  {generationSummary.persistence.saved} Saved to Bank
                </span>
              )}
              {generationSummary?.persistence?.duplicates > 0 && (
                <span className={styles.statPill}>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>difference</span>
                  {generationSummary.persistence.duplicates} Existing Skipped
                </span>
              )}
              {generationSummary?.persistence?.skippedDueToNoMaterial && (
                <span className={styles.statPill} style={{ background: '#fffbeb', color: '#b45309' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>info</span>
                  Preview Mode (Upload material to persist)
                </span>
              )}
            </div>

            <div className={styles.modalFooter} style={{ borderTop: 'none', padding: '1rem 0 0 0', width: '100%', justifyContent: 'center' }}>
              <button className={styles.cancelBtn} onClick={onClose}>
                Done
              </button>
              <button className={styles.generateBtn} onClick={handleStartRevisionNow}>
                <span>Practice Now</span>
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  play_arrow
                </span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.modalBody}>
              {errorMessage && (
                <div className={styles.errorBanner}>
                  <span className="material-symbols-outlined">error</span>
                  <p>{errorMessage}</p>
                </div>
              )}

              {/* Fixed revision distribution */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  <span>Revision Set</span>
                  <span className={styles.fieldLabelHint}>{FIXED_TOTAL_ITEMS} items</span>
                </label>
                <p className={styles.fieldLabelHint}>
                  2 MCQs, 2 fill-ins, 2 True/False, 2 one-word, 2 matching, 2 sequence,
                  2 mistake-spotting, 2 scenario questions, and 4 flashcards.
                </p>
              </div>

              {/* Difficulty Selection */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  <span>Difficulty Level</span>
                  <span className={styles.fieldLabelHint}>{difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}</span>
                </label>
                <div className={styles.segmentedControl}>
                  {DIFFICULTY_OPTIONS.map((diff) => (
                    <button
                      key={diff.id}
                      type="button"
                      className={`${styles.segmentBtn} ${difficulty === diff.id ? styles.segmentBtnActive : ''}`}
                      onClick={() => setDifficulty(diff.id)}
                    >
                      {diff.label}
                    </button>
                  ))}
                </div>
              </div>

            </div>

            {/* Modal Footer Actions */}
            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={onClose}
                disabled={modalState === 'loading'}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.generateBtn}
                onClick={handleGenerate}
                disabled={modalState === 'loading'}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  auto_awesome
                </span>
                <span>Generate Questions</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default GenerateQuestionsModal;
