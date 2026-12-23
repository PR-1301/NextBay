import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, Check, Factory, Loader2, Radio, RotateCcw, Search, Store, X } from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { LangSelect } from "../components/LangSelect";
import { NearMisses, PartQuestion, Reasons, TierTag } from "../components/MatchParts";
import { useApp } from "../context/useApp";
import { api, apiFor } from "../lib/api";
import { fmt, formatINR } from "../lib/format";
import { identityText } from "../lib/parts";

const SAVED = "nextbay-demo";
const POLL_MS = 2000;

function readSaved() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SAVED));
    return saved && new Date(saved.expiresAt).getTime() > Date.now() ? saved : null;
  } catch {
    return null;
  }
}

function save(session) {
  try {
    sessionStorage.setItem(SAVED, JSON.stringify(session));
  } catch {
    /* the demo still works, it just will not survive a refresh */
  }
}

/** Reads the state of every sample company on a timer. */
function useDemoState(companies, onExpired) {
  const [state, setState] = useState(null);
  const clients = useMemo(() => Object.fromEntries(companies.map((c) => [c.key, apiFor(c.token)])), [companies]);
  const turn = useRef(0);

  const refresh = useCallback(async () => {
    const mine = (turn.current += 1);
    try {
      const [active, factoryHandovers, ...suppliers] = await Promise.all([
        clients.factory.getActiveRequest(),
        clients.factory.getHandovers(),
        ...companies
          .filter((c) => c.key !== "factory")
          .map(async (c) => {
            const [incoming, handovers] = await Promise.all([clients[c.key].getIncomingAlerts(), clients[c.key].getHandovers()]);
            return { ...c, alerts: incoming.alerts, handovers: handovers.handovers };
          }),
      ]);
      // A slower, older answer must not replace a newer one.
      if (mine === turn.current) setState({ active: active.request ? active : null, handover: factoryHandovers.handovers[0] || null, suppliers });
    } catch (err) {
      if (err.status === 401) onExpired();
    }
  }, [clients, companies, onExpired]);

  useEffect(() => {
    // The first read runs on a timer too, so the effect itself changes no state.
    const first = setTimeout(refresh, 0);
    const id = setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  return { state, clients, refresh };
}

function useAction(refresh, fallback) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err?.message || fallback);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function Compare({ plain, active }) {
  const { t } = useApp();
  const d = t.up.demo;
  if (!plain) return null;
  const fits = active.holders.filter((h) => h.tier <= 3).length;
  const check = active.holders.length - fits;
  return (
    <div className="demo-compare">
      <small>{d.compare}</small>
      <div>
        <span>{d.plain}</span>
        <b>{fmt(d.found, { n: plain.rows.length })}</b>
        {plain.rows.length > 0 && <small className="font-mono">{plain.rows.join(", ")}</small>}
      </div>
      <div className="is-ours">
        <span>{d.smart}</span>
        <b>{[(fits > 0 || check === 0) && fmt(d.foundFit, { n: fits }), check > 0 && fmt(d.foundCheck, { n: check })].filter(Boolean).join(", ")}</b>
        {active.nearMisses.length > 0 && <small>{fmt(d.rejected, { n: active.nearMisses.length })}</small>}
      </div>
    </div>
  );
}

function FactoryPane({ company, client, state, refresh }) {
  const { t } = useApp();
  const u = t.up;
  const d = u.demo;
  const { busy, error, run } = useAction(refresh, t.flow.genericError);
  const [text, setText] = useState("");
  const [wait, setWait] = useState("1440");
  const [plain, setPlain] = useState(null);
  const [codes, setCodes] = useState({});
  const [doneId, setDoneId] = useState(null);

  const start = (rawQuery, machine, partKey) =>
    run(async () => {
      if (state?.active) await client.cancelRequest(state.active.request.id);
      await client.createRequest({ rawQuery, machine, partKey, quantity: 1, usualWaitMin: wait ? Number(wait) : null });
      setPlain(await client.plainSearch(rawQuery));
    });

  const active = state?.active;
  const handover = state?.handover;
  const notAsked = active?.alerts.length === 0;
  const waiting = active?.alerts.length > 0 && active.searchStage !== "exhausted";
  const offers = (active?.alerts || []).filter((a) => a.status === "yes" || a.status === "partial");
  const holderOf = (a) => active.holders.find((h) => h.unitId === a.holder_unit_id);

  let body;
  if (!state) {
    body = <Loader2 className="spin-precision" size={22} aria-label={d.starting} />;
  } else if (active) {
    const best = active.holders;
    body = (
      <>
        <div className="demo-request">
          <span className="demo-down">
            <AlertTriangle size={14} /> {active.request.machine_name || t.lineDown.button}
          </span>
          <h3>{active.request.raw_query}</h3>
          <small>
            {u.understoodAs}: <b>{identityText(active.understood)}</b>
          </small>
        </div>
        <Compare plain={plain} active={active} />
        {notAsked && (
          <PartQuestion
            question={active.question}
            disabled={busy}
            onAnswer={(attrs) => {
              const key = active.request.normalized_part_key || {};
              start(active.request.raw_query, active.request.machine_name, { ...key, attrs: { ...(key.attrs || {}), ...attrs } });
            }}
          />
        )}
        {offers.map((a) => (
          <div key={a.id} className="demo-offer">
            <div>
              <b>{a.unit_name}</b>
              <small>
                {[holderOf(a)?.partListed, a.offered_terms?.price ? formatINR(a.offered_terms.price) : u.priceLater].filter(Boolean).join(" · ")}
              </small>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const res = await client.acceptOffer(active.request.id, { alertId: a.id });
                  setCodes((prev) => ({ ...prev, [res.handover.id]: res.pickupCode }));
                })
              }
            >
              <Check size={16} /> {t.flow.acceptOffer}
            </button>
          </div>
        ))}
        {notAsked && active.searchStage !== "exhausted" && (
          <button
            type="button"
            className="btn-primary demo-wide"
            disabled={busy}
            onClick={() => run(() => client.dispatchWave(active.request.id, best.length ? { holderIds: best.slice(0, 4).map((h) => h.unitId) } : {}))}
          >
            <Radio size={16} /> {best.length ? fmt(u.askSelected, { n: Math.min(4, best.length) }) : u.askAnyway}
          </button>
        )}
        {waiting && offers.length === 0 && (
          <div className="demo-wait" role="status">
            <span>
              <Radio size={14} /> {d.waitingYes}
            </span>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => client.dispatchWave(active.request.id, {}))}>
              {d.skip}
            </button>
          </div>
        )}
        {active.searchStage === "exhausted" && offers.length === 0 && (
          <div className="note-card is-warn is-column" role="status">
            <b>{u.exhaustedTitle}</b>
            <span>{u.exhaustedBody}</span>
          </div>
        )}
        <ul className="demo-holders">
          {best.map((h) => {
            const a = active.alerts.find((x) => x.holder_unit_id === h.unitId);
            return (
              <li key={h.unitId}>
                <div className="demo-holders__top">
                  <b>{h.unitName}</b>
                  <TierTag tier={h.tierLabel} />
                </div>
                <span className="font-mono">{h.partListed}</span>
                <Reasons reasons={h.reasons.filter((r) => r.effect || h.tier <= 2)} />
                <small>
                  {h.distanceKm} km · {fmt(u.expected, { n: h.rank.expectedMin })}
                  {a ? ` · ${t.dash.monitor.status[{ sent: "Sent", seen: "Seen", yes: "Yes", no: "No", partial: "Partial" }[a.status]] || a.status}` : ""}
                </small>
              </li>
            );
          })}
        </ul>
        {active.farther > 0 && <small className="map-note">{fmt(u.farther, { n: active.farther, km: active.radiusKm })}</small>}
        <NearMisses items={active.nearMisses} />
        <button type="button" className="link-quiet" disabled={busy} onClick={() => run(() => client.cancelRequest(active.request.id))}>
          {t.flow.cancelRequest}
        </button>
      </>
    );
  } else if (handover && handover.status !== "line_running") {
    body = (
      <div className="demo-code">
        <b>{handover.partName}</b>
        <small>{handover.holderUnit?.name}</small>
        {handover.status === "awaiting_pickup" ? (
          <>
            <span>{d.codeTell}</span>
            <strong className="font-mono" data-testid="demo-code">
              {codes[handover.id] || "••••"}
            </strong>
            <small>{d.codeOther}</small>
            {!codes[handover.id] && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const res = await client.regeneratePickupCode(handover.id);
                    setCodes((prev) => ({ ...prev, [handover.id]: res.pickupCode }));
                  })
                }
              >
                {t.flow.newCode}
              </button>
            )}
          </>
        ) : (
          <>
            <span>{d.collected}</span>
            <div className="demo-row">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => run(() => client.completeHandover(handover.id, true))}>
                <Check size={16} /> {d.running}
              </button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => client.completeHandover(handover.id, false, "no"))}>
                {d.notFit}
              </button>
            </div>
          </>
        )}
      </div>
    );
  } else if (handover && handover.id !== doneId) {
    const misfit = handover.partFit === "no";
    body = (
      <div className="demo-code">
        <b>{misfit ? u.handover.notFitClosed : fmt(d.result, { n: handover.downtimeMin })}</b>
        {misfit && <span>{u.handover.notFitHelp}</span>}
        {handover.costSaved > 0 && (
          <div className="saved-box">
            <small>{u.handover.saved}</small>
            <b className="font-display">{formatINR(Math.round(handover.costSaved))}</b>
            <span>{u.handover.savedHow}</span>
          </div>
        )}
        <button type="button" className="btn-primary" onClick={() => setDoneId(handover.id)}>
          <RotateCcw size={15} /> {d.again}
        </button>
      </div>
    );
  } else {
    body = (
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) start(text.trim(), "Lathe Line 2");
        }}
      >
        <h3>{d.down}</h3>
        <p>{d.choose}</p>
        <div className="demo-presets">
          {d.presets.map((p) => (
            <button key={p.text} type="button" disabled={busy} onClick={() => start(p.text, p.machine)}>
              <b>{p.label}</b>
              <small>{p.note}</small>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="demo-row">
          <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={t.lineDown.placeholder} aria-label={d.down} />
          <button type="submit" className="btn-secondary" disabled={busy || !text.trim()}>
            <Search size={15} /> {d.find}
          </button>
        </div>
        <label className="wait-field">
          <span>{u.usualWait}</span>
          <select value={wait} onChange={(e) => setWait(e.target.value)}>
            {["", "240", "1440", "4320", "10080"].map((v) => (
              <option key={v} value={v}>
                {u.waits[v]}
              </option>
            ))}
          </select>
        </label>
      </form>
    );
  }

  return (
    <section className="demo-pane demo-pane--factory" aria-label={d.factory}>
      <header>
        <Factory size={17} aria-hidden="true" />
        <b>{company.name}</b>
        <small>{d.factory}</small>
      </header>
      <div className="demo-pane__body">
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {body}
      </div>
    </section>
  );
}

function SupplierAlert({ alert, handover, client, run, busy }) {
  const { t } = useApp();
  const u = t.up;
  const d = u.demo;
  const [price, setPrice] = useState("");
  const [code, setCode] = useState("");
  const open = ["open", "matched"].includes(alert.request_status);
  const answered = ["yes", "partial", "no"].includes(alert.status);
  const [changing, setChanging] = useState(false);

  const reply = (status) =>
    run(async () => {
      const offeredTerms = status === "yes" ? (Number(price) > 0 ? { type: "sell", price } : { type: "sell", priceLater: true }) : null;
      await client.respondToAlert(alert.id, { status, offeredTerms });
      setChanging(false);
    });

  return (
    <li className={open && !answered ? "is-new" : ""}>
      <span className="demo-down">
        <Radio size={13} /> {alert.requester_unit}
        {alert.distance_km != null && ` · ${alert.distance_km} km`}
      </span>
      <b>{alert.raw_query}</b>
      {alert.kind === "ask" ? (
        <p className="ask-note">{u.dealer.ask}</p>
      ) : (
        alert.your_part && (
          <div className="your-part">
            <span>
              {u.dealer.yourPart}: <b className="font-mono">{alert.your_part}</b>
            </span>
            {alert.your_tier && <TierTag tier={alert.your_tier} />}
            <Reasons forSupplier reasons={alert.reasons.filter((r) => r.effect)} />
          </div>
        )
      )}
      {open && (!answered || changing) && (
        <div className="demo-row">
          <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} placeholder={d.price} aria-label={d.price} />
          <button type="button" className="btn-primary" disabled={busy} onClick={() => reply("yes")}>
            <Check size={15} /> {d.yes}
          </button>
          {!answered && (
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => reply("no")}>
              <X size={15} /> {d.no}
            </button>
          )}
        </div>
      )}
      {open && answered && !changing && (
        <div className="demo-said">
          <small>{d.said[alert.status]}</small>
          {alert.status === "no" && (
            <button type="button" className="link-quiet" onClick={() => setChanging(true)}>
              {u.dealer.changeMind}
            </button>
          )}
        </div>
      )}
      {!open && !handover && <small>{d.lost}</small>}
      {handover?.status === "awaiting_pickup" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await client.verifyHandover(handover.id, code);
              setCode("");
            });
          }}
        >
          <small>{d.waitCode}</small>
          <div className="demo-row">
            <input
              className="font-mono"
              inputMode="numeric"
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder={d.enterCode}
              aria-label={d.enterCode}
            />
            <button type="submit" className="btn-primary" disabled={busy || code.length !== 4}>
              {d.confirm}
            </button>
          </div>
        </form>
      )}
      {handover && handover.status !== "awaiting_pickup" && <small className="demo-ok">{d.handed}</small>}
    </li>
  );
}

function SupplierPane({ state, clients, refresh }) {
  const { t } = useApp();
  const d = t.up.demo;
  const { busy, error, run } = useAction(refresh, t.flow.genericError);
  const [picked, setPicked] = useState(null);
  const suppliers = state?.suppliers || [];
  const needs = (s) =>
    s.alerts.filter((a) => ["sent", "seen"].includes(a.status) && ["open", "matched"].includes(a.request_status)).length +
    s.handovers.filter((h) => h.status === "awaiting_pickup").length;
  const current = suppliers.find((s) => s.key === picked) || suppliers.find((s) => needs(s) > 0) || suppliers[0];

  return (
    <section className="demo-pane demo-pane--supplier" aria-label={d.suppliers}>
      <header>
        <Store size={17} aria-hidden="true" />
        <b>{current?.name || d.suppliers}</b>
        <small>{current ? t.up.unit[current.unitType] : ""}</small>
      </header>
      <div className="demo-tabs" role="tablist" aria-label={d.suppliers}>
        {suppliers.map((s) => (
          <button key={s.key} type="button" role="tab" aria-selected={s.key === current?.key} onClick={() => setPicked(s.key)}>
            {s.name.replace(" (sample)", "")}
            {needs(s) > 0 && <i aria-label={String(needs(s))}>{needs(s)}</i>}
          </button>
        ))}
      </div>
      <div className="demo-pane__body">
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {current && current.alerts.length === 0 && <p className="demo-empty">{d.noAlerts}</p>}
        {current && (
          <ul className="demo-alerts" key={current.key}>
            {current.alerts.map((a) => (
              <SupplierAlert
                key={a.id}
                alert={a}
                handover={current.handovers.find((h) => h.requestId === a.request_id)}
                client={clients[current.key]}
                run={run}
                busy={busy}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function DemoBoard({ session, onExpired }) {
  const { state, clients, refresh } = useDemoState(session.companies, onExpired);
  return (
    <div className="demo-split">
      <FactoryPane company={session.companies.find((c) => c.key === "factory")} client={clients.factory} state={state} refresh={refresh} />
      <SupplierPane state={state} clients={clients} refresh={refresh} />
    </div>
  );
}

/** Both sides of one breakdown on one screen, with a private set of sample companies. */
export function DemoPage() {
  const { t, user, enterDemoCompany } = useApp();
  const d = t.up.demo;
  const navigate = useNavigate();
  const [session, setSession] = useState(readSaved);
  const [error, setError] = useState("");
  const asked = useRef(false);

  const begin = useCallback(async () => {
    setError("");
    setSession(null);
    try {
      const next = await api.demoStart();
      save(next);
      setSession(next);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    if (session || asked.current) return;
    asked.current = true;
    const id = setTimeout(begin, 0);
    return () => {
      clearTimeout(id);
      asked.current = false;
    };
  }, [session, begin]);

  const openApp = async (key) => {
    try {
      await enterDemoCompany(session.companies.find((c) => c.key === key).token, key);
      navigate("/app/overview");
    } catch (err) {
      setError(err.message);
    }
  };
  // A real company stays signed in; opening the app as a sample company would replace its session.
  const realUser = user && !user.isDemo;

  return (
    <div className="demo-page">
      <header className="demo-top">
        <button type="button" className="demo-brand" onClick={() => navigate("/")} aria-label="NextBay">
          <BrandLogo size={34} />
          <b>NextBay</b>
        </button>
        <div className="demo-top__actions">
          <LangSelect />
          <button type="button" className="btn-secondary" onClick={begin}>
            <RotateCcw size={15} /> {d.restart}
          </button>
          {session && !realUser && (
            <button type="button" className="btn-primary" onClick={() => openApp("factory")}>
              {d.openApp} <ArrowRight size={15} />
            </button>
          )}
        </div>
      </header>
      <main id="main">
        <div className="demo-intro">
          <h1 className="font-display">{d.title}</h1>
          <p>{d.intro}</p>
          <small>
            {d.private} {realUser && d.needSignOut}
          </small>
        </div>
        {error && (
          <div className="note-card is-warn is-column" role="alert">
            <b>{d.failed}</b>
            <span>{error}</span>
            <button type="button" className="btn-primary" onClick={begin}>
              {d.retry}
            </button>
          </div>
        )}
        {!session && !error && (
          <p className="demo-empty" role="status">
            <Loader2 className="spin-precision" size={18} /> {d.starting}
          </p>
        )}
        {session && <DemoBoard key={session.expiresAt} session={session} onExpired={begin} />}
      </main>
    </div>
  );
}
