"use client";

import { useEffect, useId, useRef, useState } from "react";

const DEBOUNCE_MS = 180;
const MIN_LEN = 2;

interface SuggestionResult {
  q: string;
  items: string[];
}

export function visibleSuggestions(
  result: SuggestionResult,
  input: string,
): string[] {
  return result.q === input.trim() ? result.items : [];
}

export function SearchCombobox({
  defaultValue = "",
  category,
  name = "q",
  placeholder = "제목·본문 검색 (2자 이상)",
  ariaLabel = "의견 검색",
  className = "",
  inputClassName = "",
}: {
  defaultValue?: string;
  category?: string;
  name?: string;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [value, setValue] = useState(defaultValue);
  const [sug, setSug] = useState<SuggestionResult>({ q: "", items: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const items = visibleSuggestions(sug, value);

  // 상위 검색 조건(초기화 링크 등) 변경 시 입력값 동기화 — 렌더 중 조정 패턴
  const [prevDefault, setPrevDefault] = useState(defaultValue);
  if (prevDefault !== defaultValue) {
    setPrevDefault(defaultValue);
    setValue(defaultValue);
    setSug({ q: defaultValue.trim(), items: [] });
    setActive(-1);
  }

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      abortRef.current?.abort();
    },
    [],
  );

  function load(q: string) {
    abortRef.current?.abort();
    const trimmed = q.trim();
    if (trimmed.length < MIN_LEN) {
      setSug({ q: trimmed, items: [] });
      setOpen(false);
      setActive(-1);
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const params = new URLSearchParams({ q: trimmed });
    if (category) params.set("category", category);
    fetch(`/api/search/suggest?${params}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { suggestions: [] }))
      .then((d: { suggestions?: string[] }) => {
        const list = Array.isArray(d.suggestions) ? d.suggestions : [];
        // 응답이 온 query를 함께 저장해 늦게 도착한 stale 응답을 무시한다
        setSug({ q: trimmed, items: list });
        setOpen(list.length > 0);
        setActive(-1);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        // 네트워크 오류는 추천만 닫고 입력은 그대로 둔다
        setSug({ q: trimmed, items: [] });
        setOpen(false);
        setActive(-1);
      });
  }

  function choose(s: string) {
    abortRef.current?.abort();
    if (timerRef.current) clearTimeout(timerRef.current);
    setSug({ q: s, items: [] });
    setOpen(false);
    setActive(-1);
    setValue(s);
    const input = inputRef.current;
    if (input) {
      input.value = s;
      input.closest("form")?.requestSubmit();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp" && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Enter") {
      if (open && active >= 0 && items[active]) {
        e.preventDefault();
        choose(items[active]);
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }

  function renderMatch(s: string) {
    const q = value.trim().toLowerCase();
    const idx = q ? s.toLowerCase().indexOf(q) : -1;
    if (idx < 0) return s;
    return (
      <>
        {s.slice(0, idx)}
        <span className="font-extrabold text-slate-900">
          {s.slice(idx, idx + q.length)}
        </span>
        {s.slice(idx + q.length)}
      </>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`relative ${className}`}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <input
        ref={inputRef}
        type="search"
        name={name}
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => load(v), DEBOUNCE_MS);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (items.length) {
            setOpen(true);
          } else if (sug.q !== value.trim() && value.trim().length >= MIN_LEN) {
            load(value);
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        minLength={MIN_LEN}
        maxLength={100}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && active >= 0 ? `${listId}-${active}` : undefined
        }
        className={inputClassName}
      />
      {open && items.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="검색어 추천"
          className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg shadow-slate-900/5"
        >
          {items.map((s, i) => (
            <li
              key={s}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(s)}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer truncate px-4 py-2 text-sm ${
                i === active
                  ? "bg-civic-50 text-civic-700"
                  : "text-slate-700"
              }`}
            >
              {renderMatch(s)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
