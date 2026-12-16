import { createPortal } from 'react-dom';
import { useEffect, useId, useRef, useState } from 'react';

const OPTIONS = ['Pending', 'Completed'];

export default function StatusSelect({ value, onChange, disabled, label = 'Status', compact = false, options = OPTIONS }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState({});
  const menu = useRef(null);
  const container = useRef(null);
  const trigger = useRef(null);
  const expanded = open && !disabled;

  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event) {
      if (!container.current?.contains(event.target) && !menu.current?.contains(event.target)) setOpen(false);
    }
    const repositionMenu = () => {
      const bounds = trigger.current?.getBoundingClientRect();
      if (!bounds || bounds.bottom < 0 || bounds.top > window.innerHeight) setOpen(false);
      else positionMenu();
    };
    document.addEventListener('pointerdown', closeOutside);
    window.addEventListener('resize', repositionMenu);
    window.addEventListener('scroll', repositionMenu, true);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('resize', repositionMenu);
      window.removeEventListener('scroll', repositionMenu, true);
    };
  }, [expanded]);

  function positionMenu() {
    const bounds = trigger.current.getBoundingClientRect();
    const width = Math.min(Math.max(bounds.width, 160), window.innerWidth - 24);
    const menuHeight = options.length * 44 + 12;
    const top = window.innerHeight - bounds.bottom >= menuHeight + 6
      ? bounds.bottom + 6 : Math.max(8, bounds.top - menuHeight - 6);
    setMenuStyle({ position: 'fixed', top, left: Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12)), width, right: 'auto', zIndex: 100 });
  }

  function showOptions() {
    positionMenu();
    setActiveIndex(options.indexOf(value));
    setOpen(true);
  }

  function selectOption(option) {
    if (option !== value) onChange(option);
    setOpen(false);
    trigger.current?.focus();
  }

  function handleKeyDown(event) {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!expanded) {
        showOptions();
        if (event.key === 'Home') setActiveIndex(0);
        if (event.key === 'End') setActiveIndex(options.length - 1);
      } else {
        setActiveIndex((current) => event.key === 'Home' ? 0
          : event.key === 'End' ? options.length - 1
          : (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (expanded) selectOption(options[activeIndex]);
      else showOptions();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (/^[pc]$/i.test(event.key)) {
      event.preventDefault();
      showOptions();
      setActiveIndex(Math.max(0, options.findIndex((option) => option.toLowerCase().startsWith(event.key.toLowerCase()))));
    }
  }

  return (
    <div className={`status-field ${compact ? "task-status-control" : ""}`} ref={container} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label id={`${id}-label`} htmlFor={`${id}-trigger`} className={compact ? "sr-only" : undefined}>{label}</label>
      <button
        ref={trigger}
        id={`${id}-trigger`}
        type="button"
        role="combobox"
        className={`status-select ${compact ? value.toLowerCase() : ""}`}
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
      {expanded && createPortal(
        <ul ref={menu} style={menuStyle} className="status-options" id={`${id}-options`} role="listbox" aria-labelledby={`${id}-label`}>
          {options.map((option, index) => (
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
        </ul>, trigger.current?.closest('dialog') || document.body
      )}
    </div>
  );
}
