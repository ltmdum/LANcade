import React from 'react';
import { useKeepInputFocus } from '../../shared/hooks/useKeepInputFocus';
import './CategoryWordInput.css';
import { NO_AUTOFILL } from '../../shared/utils/noAutofill';
import { inputStatusClass } from '../../shared/utils/inputStatus';

interface CategoryWordInputProps {
  category: string;
  currentInput: string;
  acceptedWord: string | undefined;
  letter: string | null;
  timeUp: boolean;
  hasError?: boolean;
  onInputChange: (category: string, value: string) => void;
  onSubmit: (category: string, e: React.FormEvent) => void;
}

/**
 * Input row for a single category entry. The text box keeps focus after submitting, so the
 * on-screen keyboard stays up.
 * @param props Category word input props.
 * @returns Category word input element.
 */
export function CategoryWordInput({
  category,
  currentInput,
  acceptedWord,
  letter,
  timeUp,
  hasError = false,
  onInputChange,
  onSubmit,
}: CategoryWordInputProps) {
  const isSubmitted = acceptedWord && currentInput === acceptedWord;
  const hasChanged = currentInput.trim() !== '' && currentInput !== acceptedWord;
  const containerClass = `category-word-input ${acceptedWord ? 'category-word-input-accepted' : 'category-word-input-default'}`;
  const statusClass = isSubmitted ? `category-word-input-field-submitted ${inputStatusClass('success')}` : inputStatusClass(hasError ? 'error' : '');
  const inputClass = `category-word-input-field ${statusClass}`;
  const { inputRef, holdFocus, refocus } = useKeepInputFocus();

  return (
    <div className={containerClass}>
      <div className="category-word-input-label">{category}</div>
      <form onSubmit={(e) => { onSubmit(category, e); refocus(); }} className="category-word-input-form">
        <div className="category-word-input-wrapper">
          <input {...NO_AUTOFILL}
            ref={inputRef}
            className={inputClass}
            value={currentInput}
            onChange={(e) => onInputChange(category, e.target.value)}
            placeholder={`Word starting with ${letter || ''}`}
            disabled={timeUp}
            maxLength={100}
          />
          {isSubmitted && (
            <span className="category-word-input-check">✓</span>
          )}
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={timeUp || !hasChanged}
          onMouseDown={holdFocus}
        >
          {acceptedWord ? 'Update' : 'Submit'}
        </button>
      </form>
    </div>
  );
}
