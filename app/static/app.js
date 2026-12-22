// AutoWorth UI logic — dark mode, presets, animated price counter, and POST /predict/public.
document.documentElement.setAttribute("data-theme", "dark");

// ---------- 2. Ready-Made Car Presets ----------
const PRESETS = {
  bmw: {
    manufacturer: "BMW",
    model: "530e",
    year: "2018",
    mileage: "45000",
    transmission: "Automatic",
    drivetrain: "AWD",
    fuel_type: "Plug-In Hybrid",
    trim_tier: "Luxury",
    exterior_color: "Black",
    interior_color: "Beige/Tan",
    accidents_or_damage: "0",
    one_owner: "1",
  },
  camry: {
    manufacturer: "Toyota",
    model: "Camry SE",
    year: "2020",
    mileage: "38000",
    transmission: "Automatic",
    drivetrain: "FWD",
    fuel_type: "Gasoline",
    trim_tier: "Standard",
    exterior_color: "Silver",
    interior_color: "Black",
    accidents_or_damage: "0",
    one_owner: "1",
  },
  colorado: {
    manufacturer: "Chevrolet",
    model: "Colorado LT",
    year: "2023",
    mileage: "12000",
    transmission: "Automatic",
    drivetrain: "4WD",
    fuel_type: "Gasoline",
    trim_tier: "Standard",
    exterior_color: "White",
    interior_color: "Black",
    accidents_or_damage: "0",
    one_owner: "1",
  },
  out_of_range: {
    manufacturer: "BMW",
    model: "530e",
    year: "2025",
    mileage: "5000",
    transmission: "Automatic",
    drivetrain: "AWD",
    fuel_type: "Plug-In Hybrid",
    trim_tier: "Luxury",
    exterior_color: "White",
    interior_color: "Black",
    accidents_or_damage: "0",
    one_owner: "1",
  },
};

let lastSummaryText = "";

// ---------- 3. Helpers ----------
function showError(message) {
  const box = document.getElementById("error-box");
  box.textContent = message;
  box.classList.remove("hidden");
}

function clearError() {
  document.getElementById("error-box").classList.add("hidden");
}

function formatUSD(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

// Smoothly count the displayed price from 0 up to the target value
function animatePrice(el, target) {
  const duration = 420;
  const start = performance.now();
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = formatUSD(target * eased);
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function getOptionalText(id) {
  const v = document.getElementById(id).value.trim();
  return v === "" ? null : v;
}

function getOptionalNumber(id) {
  const v = document.getElementById(id).value.trim();
  return v === "" ? null : Number(v);
}

// Fill the form from a preset button
document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const data = PRESETS[btn.dataset.preset];
    if (!data) return;
    Object.entries(data).forEach(([key, val]) => {
      const el = document.getElementById(key);
      if (el) el.value = val;
    });
    clearError();
  });
});

// Reset form fields back to default
document.getElementById("clear-btn").addEventListener("click", () => {
  document.getElementById("predict-form").reset();
  document.getElementById("year").value = "2020";
  clearError();
});

// Copy the latest estimate summary to the clipboard
document.getElementById("copy-btn").addEventListener("click", async () => {
  if (!lastSummaryText) return;
  const copyBtn = document.getElementById("copy-btn");
  try {
    await navigator.clipboard.writeText(lastSummaryText);
    copyBtn.textContent = "Copied!";
    setTimeout(() => (copyBtn.textContent = "Copy Valuation"), 1600);
  } catch {
    showError("Could not copy automatically — please copy the price manually.");
  }
});

// Pressing Enter inside any type-ahead field auto-fills the first matching option
document.querySelectorAll("input[list]").forEach((input) => {
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const raw = input.value.trim().toLowerCase();
    if (!raw) return;

    const listId = input.getAttribute("list");
    const options = Array.from(document.querySelectorAll(`#${listId} option`)).map((o) => o.value);
    // Already an exact match? Let Enter work normally.
    const exact = options.find((opt) => opt.toLowerCase() === raw);
    if (exact) {
      input.value = exact;
      return;
    }

    // Prefer options starting with what the user typed, otherwise fallback to substring match
    const match =
      options.find((opt) => opt.toLowerCase().startsWith(raw)) ||
      options.find((opt) => opt.toLowerCase().includes(raw));
    if (match) {
      event.preventDefault();
      input.value = match;
    }
  });
});

// Check that a typed value matches one of the <datalist> options (case-insensitive).
// Auto-fixes casing (e.g., "bmw" -> "BMW") so the API always receives the exact trained name.
function validateDatalistField(inputId, listId, label) {
  const input = document.getElementById(inputId);
  const options = Array.from(document.querySelectorAll(`#${listId} option`)).map((o) => o.value);
  const raw = input.value.trim();
  const match = options.find((opt) => opt.toLowerCase() === raw.toLowerCase());
  if (!match) {
    throw new Error(`Invalid ${label}: "${raw || "empty"}". Please select from: ${options.join(", ")}.`);
  }
  input.value = match;
  return match;
}

// ---------- 4. Submit Form -> POST /predict/public ----------
document.getElementById("predict-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError();

  // Validate all dropdown/type-ahead fields against their exact trained lists before calling the API
  let manufacturer, transmission, fuel_type, exterior_color, interior_color;
  try {
    manufacturer = validateDatalistField("manufacturer", "brand-list", "Brand / Make");
    transmission = validateDatalistField("transmission", "transmission-list", "Transmission");
    fuel_type = validateDatalistField("fuel_type", "fuel-list", "Fuel Type");
    exterior_color = validateDatalistField("exterior_color", "color-list", "Exterior Color");
    interior_color = validateDatalistField("interior_color", "color-list", "Interior Color");
  } catch (err) {
    showError(err.message);
    return;
  }

  const submitBtn = document.getElementById("predict-btn");
  submitBtn.disabled = true;
  submitBtn.innerHTML = "<span>Estimating...</span>";

  const payload = {
    manufacturer,
    model: getOptionalText("model"),
    year: Number(document.getElementById("year").value),
    mileage: getOptionalNumber("mileage"),
    transmission,
    drivetrain: getOptionalText("drivetrain"),
    fuel_type,
    exterior_color,
    interior_color,
    accidents_or_damage: getOptionalNumber("accidents_or_damage"),
    one_owner: getOptionalNumber("one_owner"),
    trim_tier: getOptionalText("trim_tier"),
  };

  try {
    const res = await fetch("/predict/public", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Prediction failed. Please check your inputs.");
    }

    // Reveal the live valuation panel
    document.getElementById("empty-state").classList.add("hidden");
    const resultCard = document.getElementById("result-card");
    resultCard.classList.remove("hidden");

    // Animate price and update summary
    animatePrice(document.getElementById("predicted-price"), data.predicted_price);
    const labelParts = [payload.year, payload.manufacturer, payload.model].filter(Boolean);
    const carTitle = labelParts.join(" ") || "Custom Car";
    document.getElementById("car-summary").textContent = carTitle;

    // Update Option C range gauge
    document.getElementById("range-low").textContent = formatUSD(data.price_range.low);
    document.getElementById("range-high").textContent = formatUSD(data.price_range.high);
    document.getElementById("margin-label").textContent = `±${data.price_range.margin_pct}%`;

    // Cache hit / miss badge
    const badge = document.getElementById("cache-badge");
    badge.textContent = data.cached ? "Instant Cached Result" : "Fresh Valuation";
    badge.className = "badge " + (data.cached ? "hit" : "miss");

    // Observed training years from model_meta.json
    const yearText = data.model_year_range
      ? `Observed training years: ${data.model_year_range[0]} – ${data.model_year_range[1]}`
      : "No exact year range recorded for this brand/model.";
    document.getElementById("year-range").textContent = yearText;

    // Out-of-range warning banner
    const warnEl = document.getElementById("year-warning");
    if (data.year_warning) {
      warnEl.textContent = data.year_warning;
      warnEl.classList.remove("hidden");
    } else {
      warnEl.classList.add("hidden");
    }

    // Option C data-era disclaimer
    document.getElementById("data-era-note").textContent = data.data_era_note;

    // Save formatted summary for Copy button
    lastSummaryText =
      `${carTitle}: ${formatUSD(data.predicted_price)} ` +
      `(Range ±${data.price_range.margin_pct}%: ${formatUSD(data.price_range.low)} – ${formatUSD(data.price_range.high)})`;
  } catch (err) {
    showError(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<span>Get Instant Estimate</span><span aria-hidden="true">&rarr;</span>';
  }
});
