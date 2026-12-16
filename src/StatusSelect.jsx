import { useEffect, useId, useRef, useState } from 'react';

const OPTIONS = ['Pending', 'Completed'];

export default function StatusSelect({ value, onChange, disabled }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const container = useRef(null);
  const trigger = useRef(null);
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event) {
      if (!container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [expanded]);

  function showOptions() {
    setActiveIndex(OPTIONS.indexOf(value));
    setOpen(true);
  }

  function selectOption(option) {
    onChange(option);
    setOpen(false);
    trigger.current?.focus();
  }

  function handleKeyDown(event) {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!expanded) {
        showOptions();
        if (event.key === 'Home') setActiveIndex(0);
        if (event.key === 'End') setActiveIndex(OPTIONS.length - 1);
      } else {
        setActiveIndex((current) => event.key === 'Home' ? 0
          : event.key === 'End' ? OPTIONS.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + OPTIONS.length) % OPTIONS.length);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (expanded) selectOption(OPTIONS[activeIndex]);
      else showOptions();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (/^[pc]$/i.test(event.key)) {
      event.preventDefault();
      setActiveIndex(event.key.toLowerCase() === 'p' ? 0 : 1);
      setOpen(true);
    }
  }

  return (
    <div className="status-field" ref={container} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label id={`${id}-label`} htmlFor={`${id}-trigger`}>Status</label>
      <button
        ref={trigger}
        id={`${id}-trigger`}
        type="button"
        role="combobox"
        className="status-select"
        aria-labelledby={`${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? `${id}-options` : undefined}
        aria-activedescendant={expanded ? `${id}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => expanded ? setOpen(false) : showOptions()}
        onKeyDown={handleKeyDown}
      >
        <span>{value}</span>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
      </button>
      {expanded && (
        <ul className="status-options" id={`${id}-options`} role="listbox" aria-labelledby={`${id}-label`}>
          {OPTIONS.map((option, index) => (
            <li
              key={option}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={value === option}
              className={activeIndex === index ? 'highlighted' : ''}
              onMouseMove={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectOption(option)}
            >
              <span>{option}</span>
              {value === option && <span aria-hidden="true">✓</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
