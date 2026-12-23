// AutoWorth React 18 UI — Dependent Brand -> Model dropdown, "Other" custom verification & POST /predict/public
// AutoWorth 2.0 React 18 UI — Valuation Studio with clean deduplicated models,
// live NHTSA verification, 1-click pill controls, and visual color swatches.
const { useState, useEffect, useRef } = React;

// Exact trained lists from app/models/model.joblib
const BRANDS = [
  "Acura", "Audi", "BMW", "Buick", "Cadillac", "Chevrolet", "Chrysler",
  "Dodge", "Ford", "GMC", "Honda", "Hyundai", "INFINITI", "Jaguar", "Jeep",
  "Kia", "Land Rover", "Lexus", "Lincoln", "Mazda", "Mercedes-Benz",
  "Mitsubishi", "Nissan", "Porsche", "RAM", "Subaru", "Tesla", "Toyota",
  "Volkswagen", "Volvo",
];

const TRANSMISSIONS = ["Automatic", "CVT", "Dual-Clutch", "Manual"];

const DRIVETRAINS = [
  { value: "", label: "Any" },
  { value: "FWD", label: "FWD" },
  { value: "AWD", label: "AWD" },
  { value: "4WD", label: "4WD" },
  { value: "RWD", label: "RWD" },
];
const FUEL_TYPES = [
  "Diesel", "Electric", "Flex Fuel", "Gasoline",
  "Hybrid", "Natural Gas", "Other", "Plug-In Hybrid",
  "Gasoline", "Hybrid", "Plug-In Hybrid", "Electric",
  "Diesel", "Flex Fuel", "Natural Gas", "Other",
];
const TRIM_TIERS = [
  { value: "", label: "Auto" },
  { value: "Base", label: "Base" },
  { value: "Standard", label: "Standard" },
  { value: "Luxury", label: "Luxury" },
  { value: "Performance", label: "Performance" },
];

const COLORS = [
  "Beige/Tan", "Black", "Blue", "Brown", "Gold/Yellow", "Gray",
  "Green", "Orange", "Other", "Purple", "Red", "Silver", "White",
  { name: "Black", hex: "#111827" },
  { name: "White", hex: "#f8fafc" },
  { name: "Silver", hex: "#cbd5e1" },
  { name: "Gray", hex: "#64748b" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Red", hex: "#dc2626" },
  { name: "Beige/Tan", hex: "#d6c3a5" },
  { name: "Brown", hex: "#7c4a2d" },
  { name: "Green", hex: "#16a34a" },
  { name: "Gold/Yellow", hex: "#eab308" },
  { name: "Orange", hex: "#ea580c" },
  { name: "Purple", hex: "#7c3aed" },
  { name: "Other", hex: "linear-gradient(135deg,#22d3ee,#a855f7)" },
];
const COLOR_NAMES = COLORS.map((c) => c.name);
const colorHex = (name) => COLORS.find((c) => c.name === name)?.hex || "#64748b";

// Special sentinel option pinned at the top of the Model dropdown
const OTHER_MODEL_OPTION = "Other (enter custom model)";

const PRESETS = {
  bmw: {
    manufacturer: "BMW", model: "530e", year: "2018", mileage: "45000",
    transmission: "Automatic", drivetrain: "AWD", fuel_type: "Plug-In Hybrid",
    trim_tier: "Luxury", exterior_color: "Black", interior_color: "Beige/Tan",
    accidents_or_damage: "0", one_owner: "1",
  },
  camry: {
    manufacturer: "Toyota", model: "camry", year: "2020", mileage: "38000",
    manufacturer: "Toyota", model: "Camry", year: "2020", mileage: "38000",
    transmission: "Automatic", drivetrain: "FWD", fuel_type: "Gasoline",
    trim_tier: "Standard", exterior_color: "Silver", interior_color: "Black",
    accidents_or_damage: "0", one_owner: "1",
  },
  colorado: {
    manufacturer: "Chevrolet", model: "colorado", year: "2023", mileage: "12000",
    manufacturer: "Chevrolet", model: "Colorado", year: "2023", mileage: "12000",
    transmission: "Automatic", drivetrain: "4WD", fuel_type: "Gasoline",
    trim_tier: "Standard", exterior_color: "White", interior_color: "Black",
    accidents_or_damage: "0", one_owner: "1",
  },
  out_of_range: {
    manufacturer: "BMW", model: "530e", year: "2025", mileage: "5000",
    transmission: "Automatic", drivetrain: "AWD", fuel_type: "Plug-In Hybrid",
    trim_tier: "Luxury", exterior_color: "White", interior_color: "Black",
    accidents_or_damage: "0", one_owner: "1",
  },
};

const EMPTY_FORM = {
  manufacturer: "", model: "", custom_model: "", year: "2018", mileage: "",
  transmission: "", drivetrain: "", fuel_type: "", trim_tier: "",
  exterior_color: "", interior_color: "", accidents_or_damage: "", one_owner: "",
};

function formatUSD(value) {
  function formatUSD(v) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(value);
  }).format(v);
}

// Safely extract readable error text from JSON ({error}, FastAPI 422 {detail}) or non-JSON responses
async function readApiError(res, fallback) {
  try {
    const data = await res.json();
    if (data?.error) return data.error;
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      return data.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
    }
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // Non-JSON proxy error
  }
  return fallback;
}

/**
 * Custom SearchableSelect combobox:
 * - Clicking/focusing ALWAYS opens the FULL list (even when a value is already selected).
 * - Typing filters options live (capped to 120 visible items for smooth scrolling).
 * - Pressing Enter picks the first matching option without submitting the form early.
 * - Supports an optional pinned `otherOption` for entering a custom value.
 * SearchableSelect combobox:
 * - Clicking ALWAYS shows all options (no erasing required).
 * - Typing filters live; pressing Enter selects the first match.
 */
function SearchableSelect({
  label,
  required,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  otherOption = null,
  label, required, value, onChange, options, placeholder, disabled = false, otherOption = null,
}) {
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const wrapRef = useRef(null);
  const MAX_RENDER = 120;

  // Close dropdown when clicking anywhere outside this combobox
  useEffect(() => {
    function handleOutside(e) {
      function onOutside(e) {
        if (wrapRef.current && !wrapRef.current.contains(e.target)) {
          setOpen(false);
          setIsTyping(false);
        }
      }
      document.addEventListener("mousedown", handleOutside);
      return () => document.removeEventListener("mousedown", handleOutside);
      document.addEventListener("mousedown", onOutside);
      return () => document.removeEventListener("mousedown", onOutside);
    }, []);

  const query = value.trim().toLowerCase();
  const filtered = isTyping && query
    ? options.filter((opt) => opt.toLowerCase().includes(query))
      ? options.filter((o) => o.toLowerCase().includes(query))
      : options;
  const visible = filtered.slice(0, MAX_RENDER);

  function selectOption(opt) {
    function pick(opt) {
      onChange(opt);
      setOpen(false);
      setIsTyping(false);
    }

    function handleKeyDown(e) {
      function onKeyDown(e) {
        if (e.key === "Enter" && open) {
          const q = value.trim().toLowerCase();
          if (!q) return;
          const match =
            options.find((opt) => opt.toLowerCase().startsWith(q)) ||
            options.find((opt) => opt.toLowerCase().includes(q));
          options.find((o) => o.toLowerCase().startsWith(q)) ||
            options.find((o) => o.toLowerCase().includes(q));
          if (match) {
            e.preventDefault();
            selectOption(match);
            pick(match);
          }
        } else if (e.key === "Escape") {
          setOpen(false);
          setIsTyping(false);
        }
      }

      return (
        <label>
          <span className="lbl-text">
            {label} {required && <span className="req">*</span>}
          </span>
          <div className="field">
            <span className="lbl">{label} {required && <span className="req">*</span>}</span>
            <div className="combo-wrap" ref={wrapRef}>
              <input
                type="text"
                className="combo-input"
                value={value}
                placeholder={placeholder}
                autoComplete="off"
                spellCheck="false"
                required={required}
                disabled={disabled}
                onFocus={() => {
                  if (!disabled) {
                    setOpen(true);
                    setIsTyping(false);
                  }
                }}
                onClick={() => {
                  if (!disabled) {
                    setOpen(true);
                    setIsTyping(false);
                  }
                }}
                onChange={(e) => {
                  onChange(e.target.value);
                  setOpen(true);
                  setIsTyping(true);
                }}
                onKeyDown={handleKeyDown}
                onFocus={() => { if (!disabled) { setOpen(true); setIsTyping(false); } }}
                onClick={() => { if (!disabled) { setOpen(true); setIsTyping(false); } }}
                onChange={(e) => { onChange(e.target.value); setOpen(true); setIsTyping(true); }}
                onKeyDown={onKeyDown}
              />
              {open && !disabled && (
                <div className="combo-menu">
                  {otherOption && (
                    <div
                      className="combo-option other-opt"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectOption(otherOption);
                      }}
                      onMouseDown={(e) => { e.preventDefault(); pick(otherOption); }}
                    >
                      <span>+ {otherOption}</span>
                      {value === otherOption && <span className="combo-check">&#10003;</span>}
                      {value === otherOption && <span>&#10003;</span>}
                    </div>
                  )}
                  {visible.length === 0 ? (
                    <div className="combo-empty">
                      No matching option{otherOption ? " — choose Other above to type a custom model." : "."}
                      No match{otherOption ? " — choose Other above to type a custom model." : "."}
                    </div>
                  ) : (
                    visible.map((opt) => (
                      <div
                        key={opt}
                        className={`combo-option ${opt === value ? "active" : ""}`}
                        onMouseDown={(e) => {
                          // onMouseDown fires before input blur so selection always registers
                          e.preventDefault();
                          selectOption(opt);
                        }}
                        onMouseDown={(e) => { e.preventDefault(); pick(opt); }}
                      >
                        <span>{opt}</span>
                        {opt === value && <span className="combo-check">&#10003;</span>}
                        {opt === value && <span>&#10003;</span>}
                      </div>
                    ))
                  )}
                  {filtered.length > MAX_RENDER && (
              <div className="combo-note">
                Showing {MAX_RENDER} of {filtered.length} — keep typing to narrow down.
              </div>
              <div className="combo-note">Showing {MAX_RENDER} of {filtered.length} — keep typing to narrow.</div>
                  )}
                </div>
              )}
            </div>
        </label>
    </div >
  );
    }

    // Safely extract a readable error message from JSON ({error} or FastAPI 422 {detail}) or plain text
    async function readApiError(res, fallback) {
      try {
        const data = await res.json();
        if (data?.error) return data.error;
        if (Array.isArray(data?.detail) && data.detail.length > 0) {
          return data.detail.map((d) => d.msg || JSON.stringify(d)).join("; ");
        }
        if (typeof data?.detail === "string") return data.detail;
      } catch {
        // Non-JSON error body (e.g., proxy 502 HTML)
      }
      return fallback;
      function PillGroup({ label, required, value, onChange, options }) {
        return (
          <div className="field">
            <span className="lbl">{label} {required && <span className="req">*</span>}</span>
            <div className="pill-group">
              {options.map((opt) => {
                const val = typeof opt === "string" ? opt : opt.value;
                const lbl = typeof opt === "string" ? opt : opt.label;
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`pill ${value === val ? "selected" : ""}`}
                    onClick={() => onChange(val)}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      function SwatchPicker({ label, value, onChange }) {
        return (
          <div className="field full">
            <span className="lbl">{label} <span className="req">*</span></span>
            <div className="swatch-grid">
              {COLORS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`swatch ${value === c.name ? "selected" : ""}`}
                  onClick={() => onChange(c.name)}
                >
                  <span className="dot" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        );
      }

      function App() {
        const [form, setForm] = useState(EMPTY_FORM);
        const [brandModels, setBrandModels] = useState([]);
        const [modelsLoading, setModelsLoading] = useState(false);
        const [verifyState, setVerifyState] = useState(null); // {status: 'ok'|'bad'|'warn', message, suggestions}
        const [verifyState, setVerifyState] = useState(null);
        const [verifying, setVerifying] = useState(false);
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState("");
        const [result, setResult] = useState(null);
        const [displayPrice, setDisplayPrice] = useState(0);
        const [copied, setCopied] = useState(false);

        const isCustomModel = form.model === OTHER_MODEL_OPTION;
        const hasValidBrand = BRANDS.some((b) => b.toLowerCase() === form.manufacturer.trim().toLowerCase());

        // Fetch the real trained model list whenever the user picks a valid brand
        // Fetch clean deduplicated models whenever the user selects a valid brand
        useEffect(() => {
          const matchedBrand = BRANDS.find(
            (b) => b.toLowerCase() === form.manufacturer.trim().toLowerCase()
          );
          const matchedBrand = BRANDS.find((b) => b.toLowerCase() === form.manufacturer.trim().toLowerCase());
          if (!matchedBrand) {
            setBrandModels([]);
            setModelsLoading(false);
            return;
          }

          let cancelled = false;
          setModelsLoading(true);
          fetch(`/models/${encodeURIComponent(matchedBrand)}`)
            .then((res) => (res.ok ? res.json() : { models: [] }))
            .then((data) => {
              if (!cancelled) setBrandModels(data.models || []);
            })
            .catch(() => {
              if (!cancelled) setBrandModels([]);
            })
            .finally(() => {
              if (!cancelled) setModelsLoading(false);
            });
          return () => {
            cancelled = true;
          };
      .then((data) => { if (!cancelled) setBrandModels(data.models || []); })
            .catch(() => { if (!cancelled) setBrandModels([]); })
            .finally(() => { if (!cancelled) setModelsLoading(false); });
          return () => { cancelled = true; };
        }, [form.manufacturer]);

        // Smoothly animate the predicted price count-up whenever a new result arrives
        // Smooth count-up animation for predicted price
        useEffect(() => {
          if (!result) return;
          const target = result.predicted_price;
          const duration = 420;
          const start = performance.now();
          let rafId;
          function step(now) {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplayPrice(target * eased);
            if (progress < 1) rafId = requestAnimationFrame(step);
            const p = Math.min((now - start) / 420, 1);
            setDisplayPrice(target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) rafId = requestAnimationFrame(step);
          }
          rafId = requestAnimationFrame(step);
          return () => cancelAnimationFrame(rafId);
        }, [result]);

        const setField = (key) => (val) => {
          setForm((prev) => ({ ...prev, [key]: val }));
          if (key === "custom_model") setVerifyState(null);
        };

        // Changing brand resets the selected model so mismatched pairs (e.g. Toyota 530e) can't happen
        function handleBrandChange(val) {
          setForm((prev) => ({ ...prev, manufacturer: val, model: "", custom_model: "" }));
          setVerifyState(null);
          setError("");
        }

        function applyPreset(preset) {
          setForm({ ...preset, custom_model: "" });
          function applyPreset(p) {
            setForm({ ...p, custom_model: "" });
            setVerifyState(null);
            setError("");
          }

          function validateOption(val, options, label) {
            const raw = val.trim();
            const match = options.find((opt) => opt.toLowerCase() === raw.toLowerCase());
            if (!match) {
              throw new Error(`Invalid ${label}: "${raw || "empty"}". Please select from: ${options.join(", ")}.`);
            }
            return match;
          }

          // Call the backend /models/verify endpoint (checks trained dataset + live official NHTSA registry)
          async function verifyCustomModelName(brand, customName) {
            const cleanName = customName.trim();
            if (!cleanName) {
              setVerifyState({ status: "bad", message: "Please enter a custom model name first.", suggestions: [] });
              setVerifyState({ status: "bad", message: "Enter a custom model name first.", suggestions: [] });
              return null;
            }
            setVerifying(true);
            try {
              const params = new URLSearchParams({ manufacturer: brand, model: cleanName });
              const res = await fetch(`/models/verify?${params.toString()}`);
              if (!res.ok) throw new Error(await readApiError(res, "Could not verify model."));
              const data = await res.json();
              const status = data.exists === true ? "ok" : data.exists === false ? "bad" : "warn";
              setVerifyState({ status, message: data.message, suggestions: data.suggestions || [] });
              return data;
            } catch (err) {
              setVerifyState({ status: "warn", message: err.message, suggestions: [] });
              return null;
            } finally {
              setVerifying(false);
            }
          }

          async function handleSubmit(e) {
            e.preventDefault();
            setError("");

            const mustPick = (val, list, label) => {
              const raw = val.trim();
              const hit = list.find((x) => x.toLowerCase() === raw.toLowerCase());
              if (!hit) throw new Error(`Please select a valid ${label}.`);
              return hit;
            };

            let manufacturer, transmission, fuel_type, exterior_color, interior_color, finalModel;
            try {
              manufacturer = validateOption(form.manufacturer, BRANDS, "Brand / Make");
              transmission = validateOption(form.transmission, TRANSMISSIONS, "Transmission");
              fuel_type = validateOption(form.fuel_type, FUEL_TYPES, "Fuel Type");
              exterior_color = validateOption(form.exterior_color, COLORS, "Exterior Color");
              interior_color = validateOption(form.interior_color, COLORS, "Interior Color");
              manufacturer = mustPick(form.manufacturer, BRANDS, "Brand / Make");
              transmission = mustPick(form.transmission, TRANSMISSIONS, "Transmission");
              fuel_type = mustPick(form.fuel_type, FUEL_TYPES, "Fuel Type");
              exterior_color = mustPick(form.exterior_color, COLOR_NAMES, "Exterior Color");
              interior_color = mustPick(form.interior_color, COLOR_NAMES, "Interior Color");

              if (!form.mileage || Number(form.mileage) < 0) {
                throw new Error("Please enter a valid odometer reading (0 or higher).");
              }

              if (isCustomModel) {
                const cleanCustom = form.custom_model.trim();
                if (!cleanCustom) {
                  throw new Error('Please enter your custom model name in the "Custom Model Name" box.');
                }
                // Verify custom model before sending prediction if not already verified
                if (!cleanCustom) throw new Error("Please enter your custom model name.");
                let latestExists = null;
                if (verifyState) {
                  latestExists =
                    verifyState.status === "ok" ? true : verifyState.status === "bad" ? false : null;
                  latestExists = verifyState.status === "ok" ? true : verifyState.status === "bad" ? false : null;
                } else {
                  const check = await verifyCustomModelName(manufacturer, cleanCustom);
                  latestExists = check ? check.exists : null;
                }
                if (latestExists === false) {
                  throw new Error(`"${cleanCustom}" was not found for ${manufacturer}. Please check the spelling or pick a suggestion below.`);
                  throw new Error(`"${cleanCustom}" was not found for ${manufacturer}. Check spelling or pick a suggestion.`);
                }
                finalModel = cleanCustom;
              } else {
                if (modelsLoading) {
                  throw new Error(`Still loading ${manufacturer} models — please wait a moment and try again.`);
                  throw new Error(`Still loading ${manufacturer} models — please wait a second.`);
                }
                const rawModel = form.model.trim();
                const matchModel = brandModels.find((m) => m.toLowerCase() === rawModel.toLowerCase());
                if (!matchModel) {
                  throw new Error(
                    `Invalid Model Name "${rawModel || "empty"}" for ${manufacturer}. ` +
                    `Pick a model from the list or choose "${OTHER_MODEL_OPTION}".`
                  );
                  const hitModel = brandModels.find((m) => m.toLowerCase() === rawModel.toLowerCase());
                  if (!hitModel) {
                    throw new Error(`Pick a ${manufacturer} model from the list or choose "${OTHER_MODEL_OPTION}".`);
                  }
                  finalModel = matchModel;
                  finalModel = hitModel;
                }
              } catch (err) {
                setError(err.message);
                return;
              }

              setLoading(true);
              const payload = {
                manufacturer,
                model: finalModel,
                year: Number(form.year),
                mileage: Number(form.mileage),
                transmission,
                drivetrain: form.drivetrain || null,
                fuel_type,
                exterior_color,
                interior_color,
                accidents_or_damage: form.accidents_or_damage === "" ? null : Number(form.accidents_or_damage),
                one_owner: form.one_owner === "" ? null : Number(form.one_owner),
                trim_tier: form.trim_tier || null,
              };

              try {
                const res = await fetch("/predict/public", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(payload),
                });
                if (!res.ok) throw new Error(await readApiError(res, "Prediction failed. Please check your inputs."));
                if (!res.ok) throw new Error(await readApiError(res, "Prediction failed."));
                const data = await res.json();
                setResult({ ...data, carTitle: `${payload.year} ${payload.manufacturer} ${payload.model}` });
              } catch (err) {
                setError(err.message);
              } finally {
                setLoading(false);
              }
            }

  async function handleCopy() {
              if (!result) return;
              const summary =
    const text =
                `${result.carTitle}: ${formatUSD(result.predicted_price)} ` +
                `(Range ±${result.price_range.margin_pct}%: ${formatUSD(result.price_range.low)} – ${formatUSD(result.price_range.high)})`;
              try {
                await navigator.clipboard.writeText(summary);
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                setError("Could not copy automatically — please copy the price manually.");
              }
            }

            const hasValidBrand = BRANDS.some(
              (b) => b.toLowerCase() === form.manufacturer.trim().toLowerCase()
            );
            const activeModelDisplay = isCustomModel ? (form.custom_model || "Custom Model") : form.model;
            const previewTitle = [form.year, form.manufacturer, activeModelDisplay].filter(Boolean).join(" ") || "Build your vehicle";

            return (
    <>
                <div className="bg-orb bg-orb-1" aria-hidden="true" />
                <div className="bg-orb bg-orb-2" aria-hidden="true" />

                <nav className="navbar">
                  <div className="nav-inner">
                    <header className="topbar">
                      <div className="topbar-inner">
                        <div className="brand">
                          <span className="brand-logo" aria-hidden="true">
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                              <span className="brand-mark" aria-hidden="true">
                                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M5 17h14M6 12l2-5h8l2 5M4 12h16v4a1 1 0 0 1-1 1h-1v1a1 1 0 0 1-2 0v-1H8v1a1 1 0 0 1-2 0v-1H5a1 1 0 0 1-1-1v-4Z" />
                                  <circle cx="7.5" cy="14.5" r="0.8" fill="currentColor" />
                                  <circle cx="16.5" cy="14.5" r="0.8" fill="currentColor" />
                                </svg>
                              </span>
                              <span className="brand-name">Auto<span>Worth</span></span>
                              <span className="brand-title">Auto<span>Worth</span></span>
                            </div>
                            <div className="nav-actions">
                              <a href="/docs" target="_blank" rel="noopener" className="nav-link nav-lock">
                                <span aria-hidden="true">&#128274;</span> API Docs
                              </a>
                              <div className="topbar-right">
                                <span className="stat-pill"><span className="stat-dot" /> 744,949 US Listings &bull; 95.6% R&sup2;</span>
                                <a href="/docs" target="_blank" rel="noopener" className="docs-btn">&#128274; API Docs</a>
                              </div>
                            </div>
                          </nav>
                        </header>

                        <main className="container">
                          <main className="page">
                            <section className="hero">
                              <div className="hero-copy">
                                <span className="hero-badge">Smart Market Valuation &bull; US Cars</span>
                                <h1>Discover what any<br />used car is <span>really worth.</span></h1>
                                <div>
                                  <h1>Know what any used car<br />is <em>really worth.</em></h1>
                                  <p className="hero-sub">
                                    Enter a few details to get an instant estimated price, realistic market range,
                                    and model-year coverage insights — backed by <strong>744,949</strong> real listings.
                                    Pick a brand to load its clean deduplicated models, tap colors &amp; specs in one click,
                                    and get an instant market valuation with honest range bounds.
                                  </p>
                                </div>
                                <div className="hero-metrics">
                                  <div className="metric-card"><div className="metric-val">95.6%</div><div className="metric-lbl">Price Match Accuracy</div></div>
                                  <div className="metric-card"><div className="metric-val">$2,340</div><div className="metric-lbl">Avg. Difference</div></div>
                                  <div className="metric-card"><div className="metric-val">&plusmn;8%</div><div className="metric-lbl">Typical Range</div></div>
                                  <div className="metric-card"><div className="metric-val">10,295</div><div className="metric-lbl">Models Covered</div></div>
                                  <div className="metrics-strip">
                                    <div className="m-item"><div className="m-val">95.6%</div><div className="m-lbl">Match R&sup2;</div></div>
                                    <div className="m-item"><div className="m-val">$2,340</div><div className="m-lbl">Avg. Error</div></div>
                                    <div className="m-item"><div className="m-val">&plusmn;8%</div><div className="m-lbl">Range Band</div></div>
                                    <div className="m-item"><div className="m-val">30</div><div className="m-lbl">Brands</div></div>
                                  </div>
                                </section>

                                <div className="workspace">
                                  <section className="panel form-panel">
                                    <div className="panel-head">
                                      <div className="presets">
                                        <button type="button" className="preset" onClick={() => applyPreset(PRESETS.bmw)}>
                                          <div><strong>2018 BMW 530e</strong><span>45k mi &bull; Plug-In Hybrid</span></div>
                                          <span className="preset-tag">Try</span>
                                        </button>
                                        <button type="button" className="preset" onClick={() => applyPreset(PRESETS.camry)}>
                                          <div><strong>2020 Toyota Camry</strong><span>38k mi &bull; Gasoline</span></div>
                                          <span className="preset-tag">Try</span>
                                        </button>
                                        <button type="button" className="preset" onClick={() => applyPreset(PRESETS.colorado)}>
                                          <div><strong>2023 Chevy Colorado</strong><span>12k mi &bull; 4WD</span></div>
                                          <span className="preset-tag">Try</span>
                                        </button>
                                        <button type="button" className="preset warn-preset" onClick={() => applyPreset(PRESETS.out_of_range)}>
                                          <div><strong>2025 BMW 530e</strong><span>Year Alert Demo</span></div>
                                          <span className="preset-tag">Alert</span>
                                        </button>
                                      </div>

                                      <div className="studio">
                                        <section className="card form-card">
                                          <div className="card-head">
                                            <div>
                                              <h2>Tell Us About the Vehicle</h2>
                                              <p className="hint">Fields marked with <strong>*</strong> are required. Pick a brand first to load its real models.</p>
                                              <h2>Vehicle Studio</h2>
                                              <p>Fields marked <strong>*</strong> are required. Brand loads its real models automatically.</p>
                                            </div>
                                            <button
                                              type="button"
                                              className="btn ghost sm"
                                              onClick={() => {
                                                setForm(EMPTY_FORM);
                                                setVerifyState(null);
                                                setError("");
                                              }}
                                              className="ghost-btn"
                                              onClick={() => { setForm(EMPTY_FORM); setVerifyState(null); setError(""); setResult(null); }}
                                            >
                                              Clear
                                              Reset
                                            </button>
                                          </div>

                                          <div className="preset-strip">
                                            <button type="button" className="preset-btn" onClick={() => applyPreset(PRESETS.bmw)}>
                                              <strong>2018 BMW 530e</strong><span>AWD &bull; Plug-In Hybrid</span>
                                            </button>
                                            <button type="button" className="preset-btn" onClick={() => applyPreset(PRESETS.camry)}>
                                              <strong>2020 Toyota Camry</strong><span>FWD &bull; 38k miles</span>
                                            </button>
                                            <button type="button" className="preset-btn" onClick={() => applyPreset(PRESETS.colorado)}>
                                              <strong>2023 Chevy Colorado</strong><span>4WD &bull; 12k miles</span>
                                            </button>
                                            <button type="button" className="preset-btn preset-warn" onClick={() => applyPreset(PRESETS.out_of_range)}>
                                              <strong>2025 BMW 530e</strong><span>Year Alert Preview</span>
                                            </button>
                                          </div>
                                          <form spellCheck="false" onSubmit={handleSubmit}>
                                            <div className="sec">
                                              <div className="sec-title"><span className="sec-num">1</span> Vehicle Identity</div>
                                              <div className="grid-2">
                                                <SearchableSelect
                                                  label="Brand / Make"
                                                  required
                                                  value={form.manufacturer}
                                                  onChange={handleBrandChange}
                                                  options={BRANDS}
                                                  placeholder="Type or pick brand..."
                                                />
                                                <SearchableSelect
                                                  label="Model Name"
                                                  required
                                                  value={form.model}
                                                  onChange={(val) => { setForm((prev) => ({ ...prev, model: val, custom_model: "" })); setVerifyState(null); }}
                                                  options={brandModels}
                                                  disabled={!hasValidBrand || modelsLoading}
                                                  otherOption={OTHER_MODEL_OPTION}
                                                  placeholder={
                                                    !hasValidBrand ? "Pick a brand first..."
                                                      : modelsLoading ? "Loading models..."
                                                        : `Pick from ${brandModels.length} clean models...`
                                                  }
                                                />
                                              </div>

                                              <form className="form-grid" spellCheck="false" onSubmit={handleSubmit}>
                                                <div className="section-divider full-row">1. Vehicle Identity</div>
                                                <SearchableSelect
                                                  label="Brand / Make"
                                                  required
                                                  value={form.manufacturer}
                                                  onChange={handleBrandChange}
                                                  options={BRANDS}
                                                  placeholder="Type or select brand..."
                                                />
                                                <SearchableSelect
                                                  label="Model Name"
                                                  required
                                                  value={form.model}
                                                  onChange={(val) => {
                                                    setForm((prev) => ({ ...prev, model: val, custom_model: "" }));
                                                    setVerifyState(null);
                                                  }}
                                                  options={brandModels}
                                                  disabled={!hasValidBrand || modelsLoading}
                                                  otherOption={OTHER_MODEL_OPTION}
                                                  placeholder={
                                                    !hasValidBrand
                                                      ? "Select a brand first..."
                                                      : modelsLoading
                                                        ? "Loading models..."
                                                        : `Pick from ${brandModels.length} models...`
                                                  }
                                                />
                                                {isCustomModel && (
                                                  <div className="custom-box">
                                                    <span className="lbl">Custom Model Name <span className="req">*</span></span>
                                                    <div className="verify-row">
                                                      <input
                                                        type="text"
                                                        className="text-input"
                                                        value={form.custom_model}
                                                        onChange={(e) => setField("custom_model")(e.target.value)}
                                                        placeholder={`Enter ${form.manufacturer} model name...`}
                                                        required
                                                      />
                                                      <button
                                                        type="button"
                                                        className="verify-btn"
                                                        disabled={verifying || !form.custom_model.trim()}
                                                        onClick={() => verifyCustomModelName(form.manufacturer, form.custom_model)}
                                                      >
                                                        {verifying ? "Checking..." : "Verify Model"}
                                                      </button>
                                                    </div>
                                                    {verifyState && (
                                                      <div className={`verify-msg ${verifyState.status}`}>
                                                        <div>{verifyState.message}</div>
                                                        {verifyState.suggestions?.length > 0 && (
                                                          <div className="chips-row">
                                                            {verifyState.suggestions.map((s) => (
                                                              <button
                                                                key={s}
                                                                type="button"
                                                                className="chip-btn"
                                                                onClick={() => {
                                                                  const inTrained = brandModels.find((m) => m.toLowerCase() === s.toLowerCase());
                                                                  if (inTrained) {
                                                                    setForm((prev) => ({ ...prev, model: inTrained, custom_model: "" }));
                                                                    setVerifyState(null);
                                                                  } else {
                                                                    setForm((prev) => ({ ...prev, model: OTHER_MODEL_OPTION, custom_model: s }));
                                                                    setVerifyState({ status: "ok", message: `Selected verified official model "${s}".`, suggestions: [] });
                                                                  }
                                                                  setError("");
                                                                }}
                                                              >
                                                                {s}
                                                              </button>
                                                            ))}
                                                          </div>
                                                        )}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}

                                                {isCustomModel && (
                                                  <div className="custom-model-box full-row">
                                                    <span className="lbl-text">
                                                      Custom Model Name <span className="req">*</span>
                                                    </span>
                                                    <div className="verify-row">
                                                      <div className="grid-2" style={{ marginTop: "13px" }}>
                                                        <div className="field">
                                                          <span className="lbl">Model Year <span className="req">*</span></span>
                                                          <input
                                                            type="text"
                                                            value={form.custom_model}
                                                            onChange={(e) => setField("custom_model")(e.target.value)}
                                                            placeholder={`Enter ${form.manufacturer} model name...`}
                                                            type="number"
                                                            className="text-input"
                                                            min="1990"
                                                            max="2030"
                                                            value={form.year}
                                                            onChange={(e) => setField("year")(e.target.value)}
                                                            required
                                                          />
                                                          <button
                                                            type="button"
                                                            className="verify-btn"
                                                            disabled={verifying || !form.custom_model.trim()}
                                                            onClick={() => verifyCustomModelName(form.manufacturer, form.custom_model)}
                                                          >
                                                            {verifying ? "Checking..." : "Verify Model"}
                                                          </button>
                                                        </div>
                                                        {verifyState && (
                                                          <div className={`verify-status ${verifyState.status}`}>
                                                            <div>{verifyState.message}</div>
                                                            {verifyState.suggestions && verifyState.suggestions.length > 0 && (
                                                              <div className="suggestion-row">
                                                                {verifyState.suggestions.map((s) => (
                                                                  <button
                                                                    key={s}
                                                                    type="button"
                                                                    className="suggestion-chip"
                                                                    onClick={() => {
                                                                      // Only switch back to the main dropdown if the suggestion is in our trained list;
                                                                      // otherwise keep it in Custom Model Name so submit validation succeeds cleanly.
                                                                      const inTrained = brandModels.find(
                                                                        (m) => m.toLowerCase() === s.toLowerCase()
                                                                      );
                                                                      if (inTrained) {
                                                                        setForm((prev) => ({ ...prev, model: inTrained, custom_model: "" }));
                                                                        setVerifyState(null);
                                                                      } else {
                                                                        setForm((prev) => ({ ...prev, model: OTHER_MODEL_OPTION, custom_model: s }));
                                                                        setVerifyState({
                                                                          status: "ok",
                                                                          message: `Selected verified official model "${s}".`,
                                                                          suggestions: [],
                                                                        });
                                                                      }
                                                                      setError("");
                                                                    }}
                                                                  >
                                                                    {s}
                                                                  </button>
                                                                ))}
                                                              </div>
                                                            )}
                                                          </div>
                                                        )}
                                                        <div className="field">
                                                          <span className="lbl">Odometer (miles) <span className="req">*</span></span>
                                                          <input
                                                            type="number"
                                                            className="text-input"
                                                            min="0"
                                                            step="100"
                                                            placeholder="e.g. 45000"
                                                            value={form.mileage}
                                                            onChange={(e) => setField("mileage")(e.target.value)}
                                                            required
                                                          />
                                                        </div>
                                                      </div>
              )}
                                                    </div>

                                                    <label>
                                                      <span className="lbl-text">Model Year <span className="req">*</span></span>
                                                      <input type="number" min="1990" max="2030" value={form.year} onChange={(e) => setField("year")(e.target.value)} required />
                                                    </label>
                                                    <label>
                                                      <span className="lbl-text">Odometer (miles) <span className="req">*</span></span>
                                                      <input type="number" min="0" step="100" value={form.mileage} onChange={(e) => setField("mileage")(e.target.value)} placeholder="e.g. 45000" required />
                                                    </label>
                                                    <div className="sec">
                                                      <div className="sec-title"><span className="sec-num">2</span> Powertrain &amp; Trim</div>
                                                      <div className="grid-2">
                                                        <PillGroup label="Transmission" required value={form.transmission} onChange={setField("transmission")} options={TRANSMISSIONS} />
                                                        <PillGroup label="Drivetrain" value={form.drivetrain} onChange={setField("drivetrain")} options={DRIVETRAINS} />
                                                        <div className="field full">
                                                          <PillGroup label="Fuel Type" required value={form.fuel_type} onChange={setField("fuel_type")} options={FUEL_TYPES} />
                                                        </div>
                                                        <div className="field full">
                                                          <PillGroup label="Trim Level" value={form.trim_tier} onChange={setField("trim_tier")} options={TRIM_TIERS} />
                                                        </div>
                                                      </div>
                                                    </div>

                                                    <div className="section-divider full-row">2. Engine &amp; Trim</div>
                                                    <SearchableSelect label="Transmission" required value={form.transmission} onChange={setField("transmission")} options={TRANSMISSIONS} placeholder="Type or select transmission..." />
                                                    <label>
                                                      <span className="lbl-text">Drivetrain</span>
                                                      <select value={form.drivetrain} onChange={(e) => setField("drivetrain")(e.target.value)}>
                                                        <option value="">Not sure</option>
                                                        <option value="FWD">FWD — Front-Wheel Drive</option>
                                                        <option value="AWD">AWD — All-Wheel Drive</option>
                                                        <option value="4WD">4WD — Four-Wheel Drive</option>
                                                        <option value="RWD">RWD — Rear-Wheel Drive</option>
                                                      </select>
                                                    </label>
                                                    <SearchableSelect label="Fuel Type" required value={form.fuel_type} onChange={setField("fuel_type")} options={FUEL_TYPES} placeholder="Type or select fuel type..." />
                                                    <label>
                                                      <span className="lbl-text">Trim Level</span>
                                                      <select value={form.trim_tier} onChange={(e) => setField("trim_tier")(e.target.value)}>
                                                        <option value="">Standard / Auto</option>
                                                        <option value="Base">Base</option>
                                                        <option value="Standard">Standard</option>
                                                        <option value="Luxury">Luxury</option>
                                                        <option value="Performance">Performance</option>
                                                      </select>
                                                    </label>
                                                    <div className="sec">
                                                      <div className="sec-title"><span className="sec-num">3</span> Colors &amp; History</div>
                                                      <div className="grid-2">
                                                        <SwatchPicker label="Exterior Color" value={form.exterior_color} onChange={setField("exterior_color")} />
                                                        <SwatchPicker label="Interior Color" value={form.interior_color} onChange={setField("interior_color")} />
                                                        <PillGroup
                                                          label="Accident History"
                                                          value={form.accidents_or_damage}
                                                          onChange={setField("accidents_or_damage")}
                                                          options={[{ value: "", label: "Unknown" }, { value: "0", label: "Clean" }, { value: "1", label: "Accident" }]}
                                                        />
                                                        <PillGroup
                                                          label="Ownership"
                                                          value={form.one_owner}
                                                          onChange={setField("one_owner")}
                                                          options={[{ value: "", label: "Unknown" }, { value: "1", label: "1 Owner" }, { value: "0", label: "Multiple" }]}
                                                        />
                                                      </div>
                                                    </div>

                                                    <div className="section-divider full-row">3. History &amp; Style</div>
                                                    <SearchableSelect label="Exterior Color" required value={form.exterior_color} onChange={setField("exterior_color")} options={COLORS} placeholder="Type or select color..." />
                                                    <SearchableSelect label="Interior Color" required value={form.interior_color} onChange={setField("interior_color")} options={COLORS} placeholder="Type or select color..." />
                                                    <label>
                                                      <span className="lbl-text">Accident History</span>
                                                      <select value={form.accidents_or_damage} onChange={(e) => setField("accidents_or_damage")(e.target.value)}>
                                                        <option value="">Not sure</option>
                                                        <option value="0">Clean — No accidents</option>
                                                        <option value="1">Reported accident / damage</option>
                                                      </select>
                                                    </label>
                                                    <label>
                                                      <span className="lbl-text">Ownership</span>
                                                      <select value={form.one_owner} onChange={(e) => setField("one_owner")(e.target.value)}>
                                                        <option value="">Not sure</option>
                                                        <option value="1">Single previous owner</option>
                                                        <option value="0">Multiple owners</option>
                                                      </select>
                                                    </label>
                                                    <button type="submit" className="submit-btn" disabled={loading || modelsLoading}>
                                                      {loading ? "Calculating Valuation..." : modelsLoading ? "Loading Models..." : "Get Instant Valuation →"}
                                                    </button>
                                                  </form>
          </section>

                                              <div className="full-row submit-row">
                                                <button type="submit" className="btn primary" disabled={loading || modelsLoading}>
                                                  <span>
                                                    {loading ? "Estimating..." : modelsLoading ? "Loading models..." : "Get Instant Estimate"}
                                                    <aside className="result-col">
                                                      <div className="card preview-card">
                                                        <span className="preview-eyebrow">Live Configuration</span>
                                                        <div className="preview-title">{previewTitle}</div>
                                                        <div className="preview-tags">
                                                          {form.mileage && <span className="ptag">{Number(form.mileage).toLocaleString()} mi</span>}
                                                          {form.transmission && <span className="ptag">{form.transmission}</span>}
                                                          {form.fuel_type && <span className="ptag">{form.fuel_type}</span>}
                                                          {form.drivetrain && <span className="ptag">{form.drivetrain}</span>}
                                                          {form.exterior_color && (
                                                            <span className="ptag">
                                                              <span className="dot" style={{ background: colorHex(form.exterior_color), width: "9px", height: "9px" }} />
                                                              {form.exterior_color}
                                                            </span>
                  {!loading && !modelsLoading && <span aria-hidden="true">&rarr;</span>}
                                                        </button>
                )}
                                                      </div>
                                                    </form>
                                                  </section>
                                              </div>

                                              <aside className="result-col">
                                                {!result ? (
                                                  <div className="panel empty-state">
                                                    <div className="empty-ring">$</div>
                                                    <h3>Ready for Your Estimate</h3>
                                                    <p>Pick a sample vehicle or enter your car's info on the left to see its fair market value.</p>
                                                    <div className="empty-features">
                                                      <span>&#10003; Instant fair price &amp; range</span>
                                                      <span>&#10003; Fast cached repeat lookups</span>
                                                      <span>&#10003; Honest model-year coverage alerts</span>
                                                    </div>
                                                    <div className="card empty-box">
                                                      <div className="empty-icon">$</div>
                                                      <h3>Ready When You Are</h3>
                                                      <p>Select a preset above or finish the required specs to calculate your fair market value and confidence band.</p>
                                                    </div>
                                                    ) : (
                                                    <div className="panel result-card">
                                                      <div className="card">
                                                        <div className="result-top">
                                                          <span className="result-eyebrow">Estimated Fair Value</span>
                                                          <span className="result-eyebrow">Estimated Market Value</span>
                                                          <span className={`badge ${result.cached ? "hit" : "miss"}`}>
                                                            {result.cached ? "Instant Cached Result" : "Fresh Valuation"}
                                                            {result.cached ? "Cached · Instant" : "Fresh Estimate"}
                                                          </span>
                                                        </div>
                                                        <div className="price-display">{formatUSD(displayPrice)}</div>
                                                        <p className="car-summary">{result.carTitle}</p>
                                                        <div className="range-card">
                                                          <div className="range-track"><div className="range-active" /><div className="range-thumb" /></div>
                                                          <div className="range-stats">
                                                            <div><span className="r-lbl">Low Range</span><strong>{formatUSD(result.price_range.low)}</strong></div>
                                                            <div className="center"><span className="r-pill">&plusmn;{result.price_range.margin_pct}%</span></div>
                                                            <div className="right"><span className="r-lbl">High Range</span><strong>{formatUSD(result.price_range.high)}</strong></div>
                                                            <div className="price-hero">{formatUSD(displayPrice)}</div>
                                                            <p className="car-sub">{result.carTitle}</p>

                                                            <div className="gauge">
                                                              <div className="gauge-bar"><div className="gauge-pin" /></div>
                                                              <div className="gauge-labels">
                                                                <div><span className="g-lbl">Low</span><strong>{formatUSD(result.price_range.low)}</strong></div>
                                                                <span className="g-pill">&plusmn;{result.price_range.margin_pct}%</span>
                                                                <div style={{ textAlign: "right" }}><span className="g-lbl">High</span><strong>{formatUSD(result.price_range.high)}</strong></div>
                                                              </div>
                                                            </div>
                                                            <div className="info-chip">

                                                              <div className="info-line">
                                                                {result.model_year_range
                                                                  ? `Observed training years: ${result.model_year_range[0]} – ${result.model_year_range[1]}`
                                                                  : "No exact year range recorded for this brand/model."}
                    : "No exact training year range recorded for this brand/model."}
                                                              </div>
                                                              {result.year_warning && <div className="warning-box">{result.year_warning}</div>}
                                                              <div className="note-box">{result.data_era_note}</div>
                                                              <button type="button" className="btn secondary full-w" onClick={handleCopy}>
                                                                {copied ? "Copied!" : "Copy Valuation"}

                                                                {result.year_warning && <div className="warn-box">{result.year_warning}</div>}
                                                                <div className="era-note">{result.data_era_note}</div>

                                                                <button type="button" className="copy-btn" onClick={handleCopy}>
                                                                  {copied ? "Copied to Clipboard!" : "Copy Valuation Summary"}
                                                                </button>
                                                            </div>
            )}

                                                            {error && <div className="error-box">{error}</div>}
                                                          </aside>
                                                        </div>

                                                        <footer className="footer">
                                                          <span>AutoWorth &bull; Smart Used-Car Valuation</span>
                                                          <span>Historical US market estimates (1990–2023)</span>
                                                          <span>AutoWorth Valuation Studio</span>
                                                          <span>Historical US market data (1990–2023) &bull; NHTSA vPIC verification</span>
                                                        </footer>
                                                      </main>
                                                    </>
                                                    );
}

                                                    ReactDOM.createRoot(document.getElementById("root")).render(<App />);
