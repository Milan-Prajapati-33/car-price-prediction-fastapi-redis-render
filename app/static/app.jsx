// AutoWorth React 18 UI — SearchableSelect combobox + POST /predict/public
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

const FUEL_TYPES = [
  "Diesel", "Electric", "Flex Fuel", "Gasoline",
  "Hybrid", "Natural Gas", "Other", "Plug-In Hybrid",
];

const COLORS = [
  "Beige/Tan", "Black", "Blue", "Brown", "Gold/Yellow", "Gray",
  "Green", "Orange", "Other", "Purple", "Red", "Silver", "White",
];

const PRESETS = {
  bmw: {
    manufacturer: "BMW", model: "530e", year: "2018", mileage: "45000",
    transmission: "Automatic", drivetrain: "AWD", fuel_type: "Plug-In Hybrid",
    trim_tier: "Luxury", exterior_color: "Black", interior_color: "Beige/Tan",
    accidents_or_damage: "0", one_owner: "1",
  },
  camry: {
    manufacturer: "Toyota", model: "Camry SE", year: "2020", mileage: "38000",
    transmission: "Automatic", drivetrain: "FWD", fuel_type: "Gasoline",
    trim_tier: "Standard", exterior_color: "Silver", interior_color: "Black",
    accidents_or_damage: "0", one_owner: "1",
  },
  colorado: {
    manufacturer: "Chevrolet", model: "Colorado LT", year: "2023", mileage: "12000",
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
  manufacturer: "", model: "", year: "2018", mileage: "",
  transmission: "", drivetrain: "", fuel_type: "", trim_tier: "",
  exterior_color: "", interior_color: "", accidents_or_damage: "", one_owner: "",
};

function formatUSD(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Custom SearchableSelect component:
 * - Clicking/focusing ALWAYS shows all options (no need to erase the current value first).
 * - Typing filters the list live.
 * - Pressing Enter auto-fills the first matching option.
 */
function SearchableSelect({ label, required, value, onChange, options, placeholder }) {
  const [open, setOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const wrapRef = useRef(null);

  // Close dropdown when clicking outside this component
  useEffect(() => {
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setIsTyping(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Show ALL options when opened by click; filter only while the user is actively typing
  const query = value.trim().toLowerCase();
  const filtered = isTyping && query
    ? options.filter((opt) => opt.toLowerCase().includes(query))
    : options;

  function handleKeyDown(e) {
    if (e.key === "Enter" && open) {
      const q = value.trim().toLowerCase();
      if (!q) return;
      const match =
        options.find((opt) => opt.toLowerCase().startsWith(q)) ||
        options.find((opt) => opt.toLowerCase().includes(q));
      if (match) {
        e.preventDefault();
        onChange(match);
        setOpen(false);
        setIsTyping(false);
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
      <div className="combo-wrap" ref={wrapRef}>
        <input
          type="text"
          className="combo-input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck="false"
          required={required}
          onFocus={() => {
            setOpen(true);
            setIsTyping(false);
          }}
          onClick={() => {
            setOpen(true);
            setIsTyping(false);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setIsTyping(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {open && (
          <div className="combo-menu">
            {filtered.length === 0 ? (
              <div className="combo-empty">No matching option</div>
            ) : (
              filtered.map((opt) => (
                <div
                  key={opt}
                  className={`combo-option ${opt === value ? "active" : ""}`}
                  onMouseDown={(e) => {
                    // onMouseDown runs before input blur so selection always registers
                    e.preventDefault();
                    onChange(opt);
                    setOpen(false);
                    setIsTyping(false);
                  }}
                >
                  {opt}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </label>
  );
}

function App() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [displayPrice, setDisplayPrice] = useState(0);
  const [copied, setCopied] = useState(false);

  const setField = (key) => (val) => setForm((prev) => ({ ...prev, [key]: val }));

  // Smoothly animate the predicted price count-up whenever a new result arrives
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
    }
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [result]);

  function validateOption(val, options, label) {
    const raw = val.trim();
    const match = options.find((opt) => opt.toLowerCase() === raw.toLowerCase());
    if (!match) {
      throw new Error(`Invalid ${label}: "${raw || "empty"}". Please select from: ${options.join(", ")}.`);
    }
    return match;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    let manufacturer, transmission, fuel_type, exterior_color, interior_color;
    try {
      manufacturer = validateOption(form.manufacturer, BRANDS, "Brand / Make");
      transmission = validateOption(form.transmission, TRANSMISSIONS, "Transmission");
      fuel_type = validateOption(form.fuel_type, FUEL_TYPES, "Fuel Type");
      exterior_color = validateOption(form.exterior_color, COLORS, "Exterior Color");
      interior_color = validateOption(form.interior_color, COLORS, "Interior Color");
    } catch (err) {
      setError(err.message);
      return;
    }

    setLoading(true);
    const payload = {
      manufacturer,
      model: form.model.trim(),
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
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Prediction failed. Please check your inputs.");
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
      `${result.carTitle}: ${formatUSD(result.predicted_price)} ` +
      `(Range ±${result.price_range.margin_pct}%: ${formatUSD(result.price_range.low)} – ${formatUSD(result.price_range.high)})`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy automatically — please copy the price manually.");
    }
  }

  return (
    <>
      <div className="bg-orb bg-orb-1" aria-hidden="true" />
      <div className="bg-orb bg-orb-2" aria-hidden="true" />

      <nav className="navbar">
        <div className="nav-inner">
          <div className="brand">
            <span className="brand-logo" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 17h14M6 12l2-5h8l2 5M4 12h16v4a1 1 0 0 1-1 1h-1v1a1 1 0 0 1-2 0v-1H8v1a1 1 0 0 1-2 0v-1H5a1 1 0 0 1-1-1v-4Z"/>
                <circle cx="7.5" cy="14.5" r="0.8" fill="currentColor"/>
                <circle cx="16.5" cy="14.5" r="0.8" fill="currentColor"/>
              </svg>
            </span>
            <span className="brand-name">Auto<span>Worth</span></span>
          </div>
          <div className="nav-actions">
            <a href="/docs" target="_blank" rel="noopener" className="nav-link nav-lock">
              <span aria-hidden="true">&#128274;</span> API Docs
            </a>
          </div>
        </div>
      </nav>

      <main className="container">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-badge">Smart Market Valuation &bull; US Cars</span>
            <h1>Discover what any<br />used car is <span>really worth.</span></h1>
            <p className="hero-sub">
              Enter a few details to get an instant estimated price, realistic market range,
              and model-year coverage insights — backed by <strong>744,949</strong> real listings.
            </p>
          </div>
          <div className="hero-metrics">
            <div className="metric-card"><div className="metric-val">95.6%</div><div className="metric-lbl">Price Match Accuracy</div></div>
            <div className="metric-card"><div className="metric-val">$2,340</div><div className="metric-lbl">Avg. Difference</div></div>
            <div className="metric-card"><div className="metric-val">&plusmn;8%</div><div className="metric-lbl">Typical Range</div></div>
            <div className="metric-card"><div className="metric-val">10,295</div><div className="metric-lbl">Models Covered</div></div>
          </div>
        </section>

        <div className="workspace">
          <section className="panel form-panel">
            <div className="panel-head">
              <div>
                <h2>Tell Us About the Vehicle</h2>
                <p className="hint">Fields marked with <strong>*</strong> are required for an accurate estimate.</p>
              </div>
              <button type="button" className="btn ghost sm" onClick={() => { setForm(EMPTY_FORM); setError(""); }}>
                Clear
              </button>
            </div>

            <div className="preset-strip">
              <button type="button" className="preset-btn" onClick={() => { setForm(PRESETS.bmw); setError(""); }}>
                <strong>2018 BMW 530e</strong><span>AWD &bull; Plug-In Hybrid</span>
              </button>
              <button type="button" className="preset-btn" onClick={() => { setForm(PRESETS.camry); setError(""); }}>
                <strong>2020 Toyota Camry</strong><span>FWD &bull; 38k miles</span>
              </button>
              <button type="button" className="preset-btn" onClick={() => { setForm(PRESETS.colorado); setError(""); }}>
                <strong>2023 Chevy Colorado</strong><span>4WD &bull; 12k miles</span>
              </button>
              <button type="button" className="preset-btn preset-warn" onClick={() => { setForm(PRESETS.out_of_range); setError(""); }}>
                <strong>2025 BMW 530e</strong><span>Year Alert Preview</span>
              </button>
            </div>

            <form className="form-grid" spellCheck="false" onSubmit={handleSubmit}>
              <div className="section-divider full-row">Vehicle Overview</div>
              <SearchableSelect label="Brand / Make" required value={form.manufacturer} onChange={setField("manufacturer")} options={BRANDS} placeholder="Type or select brand..." />
              <label>
                <span className="lbl-text">Model Name <span className="req">*</span></span>
                <input type="text" value={form.model} onChange={(e) => setField("model")(e.target.value)} placeholder="e.g. 530e, Camry SE" required />
              </label>
              <label>
                <span className="lbl-text">Model Year <span className="req">*</span></span>
                <input type="number" min="1990" max="2030" value={form.year} onChange={(e) => setField("year")(e.target.value)} required />
              </label>
              <label>
                <span className="lbl-text">Odometer (miles) <span className="req">*</span></span>
                <input type="number" min="0" step="100" value={form.mileage} onChange={(e) => setField("mileage")(e.target.value)} placeholder="e.g. 45000" required />
              </label>

              <div className="section-divider full-row">Engine &amp; Trim</div>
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

              <div className="section-divider full-row">History &amp; Style</div>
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

              <div className="full-row submit-row">
                <button type="submit" className="btn primary" disabled={loading}>
                  <span>{loading ? "Estimating..." : "Get Instant Estimate"}</span>
                  {!loading && <span aria-hidden="true">&rarr;</span>}
                </button>
              </div>
            </form>
          </section>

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
              </div>
            ) : (
              <div className="panel result-card">
                <div className="result-top">
                  <span className="result-eyebrow">Estimated Fair Value</span>
                  <span className={`badge ${result.cached ? "hit" : "miss"}`}>
                    {result.cached ? "Instant Cached Result" : "Fresh Valuation"}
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
                  </div>
                </div>
                <div className="info-chip">
                  {result.model_year_range
                    ? `Observed training years: ${result.model_year_range[0]} – ${result.model_year_range[1]}`
                    : "No exact year range recorded for this brand/model."}
                </div>
                {result.year_warning && <div className="warning-box">{result.year_warning}</div>}
                <div className="note-box">{result.data_era_note}</div>
                <button type="button" className="btn secondary full-w" onClick={handleCopy}>
                  {copied ? "Copied!" : "Copy Valuation"}
                </button>
              </div>
            )}

            {error && <div className="error-box">{error}</div>}
          </aside>
        </div>

        <footer className="footer">
          <span>AutoWorth &bull; Smart Used-Car Valuation</span>
          <span>Historical US market estimates (1990–2023)</span>
        </footer>
      </main>
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
