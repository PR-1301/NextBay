import { useEffect, useId, useMemo, useRef, useState } from "react";
import { PackageSearch, Search } from "lucide-react";
import { useApp } from "../context/useApp";
import { api } from "../lib/api";

const squash = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function score(item, words, whole) {
  const code = squash(item.code);
  const hay = squash([item.name, item.category, item.code, item.brand, item.dimensions, item.variant].join(" "));
  if (!words.every((w) => hay.includes(w))) return 0;
  if (code && code === whole) return 4;
  if (code && code.startsWith(whole)) return 3;
  if (squash(item.name).startsWith(whole)) return 2;
  return 1;
}

/** Search box with suggestions drawn from every part other units are sharing. */
export function PartSearch({ value, onChange, onPick, placeholder }) {
  const { authMode, holders, t } = useApp();
  const f = t.flow;
  const id = useId();
  const [remote, setRemote] = useState(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef(null);

  useEffect(() => {
    if (authMode !== "live") return;
    let stale = false;
    api
      .getStockCatalog()
      .then((res) => !stale && setRemote(res.items || []))
      .catch(() => !stale && setRemote([]));
    return () => {
      stale = true;
    };
  }, [authMode]);

  const catalog = useMemo(
    () => (authMode === "live" ? remote || [] : holders.map((h) => ({ name: h.partListed, code: h.partCode || "", units: 1 }))),
    [authMode, remote, holders]
  );

  const results = useMemo(() => {
    const words = value.trim().split(/\s+/).map(squash).filter(Boolean);
    if (words.length === 0) return catalog.slice(0, 6);
    const whole = words.join("");
    return catalog
      .map((item) => ({ item, s: score(item, words, whole) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || b.item.units - a.item.units)
      .slice(0, 8)
      .map((x) => x.item);
  }, [catalog, value]);

  useEffect(() => {
    listRef.current?.querySelector(".is-active")?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (item) => {
    onPick(item);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (results.length) setActive((i) => (i + (e.key === "ArrowDown" ? 1 : i < 0 ? 0 : -1) + results.length) % results.length);
    } else if (e.key === "Enter" && open && results[active]) {
      e.preventDefault();
      pick(results[active]);
    }
  };

  const loading = authMode === "live" && remote === null;
  return (
    <div className="part-search">
      <div className="part-search__field">
        <Search size={17} aria-hidden="true" />
        <input
          required
          role="combobox"
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>
      {open && !loading && (
        <ul className="part-search__list" id={id} role="listbox" ref={listRef} onMouseDown={(e) => e.preventDefault()}>
          {results.map((item, i) => (
            <li
              key={`${item.name}-${i}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "is-active" : ""}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(item)}
            >
              <PackageSearch size={17} aria-hidden="true" />
              <span className="part-search__text">
                <b>{item.name}</b>
                <small>{[item.category, item.brand, item.dimensions].filter((x) => x && x !== "General" && x !== "Generic").join(" · ")}</small>
              </span>
              <span className="part-search__count">
                {item.units} {item.units === 1 ? f.unitOne : f.unitMany}
              </span>
            </li>
          ))}
          {results.length === 0 && <li className="part-search__none">{f.noSuggestions}</li>}
        </ul>
      )}
    </div>
  );
}
