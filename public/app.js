'use strict';

// --- Autocomplete ---
function setupAutocomplete(inputEl, suggestionsEl, hiddenEl) {
  let timer = null;
  let currentFocus = -1;

  inputEl.addEventListener('input', () => {
    clearTimeout(timer);
    const q = inputEl.value.trim();
    if (q.length < 2) { clearSuggestions(); return; }
    timer = setTimeout(() => fetchSuggestions(q), 250);
  });

  inputEl.addEventListener('keydown', (e) => {
    const items = suggestionsEl.querySelectorAll('li');
    if (e.key === 'ArrowDown') {
      currentFocus = Math.min(currentFocus + 1, items.length - 1);
      highlight(items);
    } else if (e.key === 'ArrowUp') {
      currentFocus = Math.max(currentFocus - 1, 0);
      highlight(items);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (currentFocus >= 0 && items[currentFocus]) items[currentFocus].click();
    } else if (e.key === 'Escape') {
      clearSuggestions();
    }
  });

  document.addEventListener('click', (e) => {
    if (!inputEl.contains(e.target) && !suggestionsEl.contains(e.target)) clearSuggestions();
  });

  function highlight(items) {
    items.forEach((li, i) => li.classList.toggle('active', i === currentFocus));
  }

  async function fetchSuggestions(q) {
    try {
      const res = await fetch(`/api/autocomplete?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      renderSuggestions(data);
    } catch {
      clearSuggestions();
    }
  }

  function renderSuggestions(items) {
    suggestionsEl.innerHTML = '';
    currentFocus = -1;
    if (!items.length) return;
    items.forEach(item => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="sug-name">${item.name}</span>`;
      li.addEventListener('click', () => {
        inputEl.value = item.name;
        hiddenEl.value = item.id;
        clearSuggestions();
      });
      suggestionsEl.appendChild(li);
    });
  }

  function clearSuggestions() {
    suggestionsEl.innerHTML = '';
    currentFocus = -1;
  }

  // Reset hidden id when user changes text manually
  inputEl.addEventListener('change', () => {
    if (hiddenEl.value) {
      // Verify it matches current text - if not, clear
      const stored = inputEl.dataset.storedName;
      if (stored && stored !== inputEl.value) hiddenEl.value = '';
    }
  });
}

// --- Utilities ---
function formatTime(iso) {
  if (!iso) return '?';
  return new Date(iso).toLocaleTimeString('no-NO', { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return `${h}t ${m}min`;
}

const MODE_LABELS = {
  rail: 'Tog', bus: 'Buss', metro: 'T-bane', tram: 'Trikk',
  water: 'Ferge', foot: 'Gange', coach: 'Ekspressbuss',
};
const MODE_ICONS = {
  rail: '🚂', bus: '🚌', metro: '🚇', tram: '🚊',
  water: '⛴️', foot: '🚶', coach: '🚌',
};

function getModeClass(mode) {
  return mode?.toLowerCase() in MODE_LABELS ? mode.toLowerCase() : 'bus';
}

// --- Render trip card ---
function renderTripCard(trip, index) {
  const start = formatTime(trip.expectedStartTime);
  const end = formatTime(trip.expectedEndTime);
  const duration = formatDuration(trip.duration);

  const transitLegs = trip.legs.filter(l => l.mode !== 'foot');
  const allLegs = trip.legs;

  // Build leg pills
  const pillsHtml = allLegs.map((leg, i) => {
    const mode = getModeClass(leg.mode);
    const label = leg.mode === 'foot'
      ? `${Math.round(leg.duration / 60)} min gange`
      : (leg.line?.publicCode ? `${MODE_ICONS[mode] || ''} ${leg.line.publicCode}` : `${MODE_ICONS[mode] || ''} ${MODE_LABELS[mode] || mode}`);
    return `<span class="leg-pill ${mode}" title="${MODE_LABELS[mode] || mode}">${label}</span>${i < allLegs.length - 1 ? '<span class="leg-connector">›</span>' : ''}`;
  }).join('');

  // Build detail rows (hidden by default)
  const detailsHtml = allLegs.map(leg => {
    const mode = getModeClass(leg.mode);
    const icon = MODE_ICONS[mode] || '•';
    const lineName = leg.line
      ? `${leg.line.publicCode ? leg.line.publicCode + ' – ' : ''}${leg.line.name || ''}`
      : (leg.mode === 'foot' ? 'Gange' : MODE_LABELS[mode] || mode);
    const operator = leg.line?.operator?.name || '';
    const route = `${leg.fromPlace.name}${leg.fromPlace.quay?.publicCode ? ' (spor ' + leg.fromPlace.quay.publicCode + ')' : ''} → ${leg.toPlace.name}`;
    const times = `${formatTime(leg.expectedStartTime)} – ${formatTime(leg.expectedEndTime)} (${formatDuration(leg.duration)})`;

    return `
      <div class="leg-detail">
        <div class="leg-detail-mode ${mode}">${icon}</div>
        <div class="leg-detail-info">
          <div class="leg-detail-line">${lineName}${operator ? ' <span style="font-weight:400;color:var(--muted)">· ' + operator + '</span>' : ''}</div>
          <div class="leg-detail-route">${route}</div>
          <div class="leg-detail-times">${times}</div>
        </div>
      </div>`;
  }).join('');

  const cardId = `trip-${index}`;
  const detailId = `details-${index}`;

  const card = document.createElement('div');
  card.className = 'trip-card';
  card.innerHTML = `
    <div class="trip-header">
      <div class="trip-times">
        ${start} <span class="arrow">→</span> ${end}
      </div>
      <div class="trip-duration">${duration} · ${transitLegs.length} bytte${transitLegs.length !== 1 ? 'r' : ''}</div>
    </div>
    <div class="trip-legs">${pillsHtml}</div>
    <button class="expand-btn" data-target="${detailId}">Vis detaljer ▾</button>
    <div class="trip-details" id="${detailId}" hidden>${detailsHtml}</div>
  `;

  card.querySelector('.expand-btn').addEventListener('click', function () {
    const details = document.getElementById(detailId);
    const open = !details.hidden;
    details.hidden = open;
    this.textContent = open ? 'Vis detaljer ▾' : 'Skjul detaljer ▴';
  });

  return card;
}

// --- Main search ---
async function searchTrips({ fromId, toId, dateTime, numTrips }) {
  const res = await fetch('/api/trips', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fromId, toId, dateTime, numTripPatterns: numTrips }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Serverfeil ${res.status}`);
  }
  return res.json();
}

// --- Init ---
document.addEventListener('DOMContentLoaded', () => {
  const fromInput = document.getElementById('fromInput');
  const fromSugg  = document.getElementById('fromSuggestions');
  const fromId    = document.getElementById('fromId');
  const toInput   = document.getElementById('toInput');
  const toSugg    = document.getElementById('toSuggestions');
  const toId      = document.getElementById('toId');
  const dateInput = document.getElementById('dateInput');
  const timeInput = document.getElementById('timeInput');
  const numTrips  = document.getElementById('numTrips');
  const searchBtn = document.getElementById('searchBtn');
  const resultsSection = document.getElementById('resultsSection');
  const resultsHeader  = document.getElementById('resultsHeader');
  const resultsList    = document.getElementById('resultsList');
  const swapBtn        = document.getElementById('swapBtn');

  // Default date/time = now
  const now = new Date();
  dateInput.value = now.toISOString().slice(0, 10);
  timeInput.value = now.toTimeString().slice(0, 5);

  setupAutocomplete(fromInput, fromSugg, fromId);
  setupAutocomplete(toInput, toSugg, toId);

  swapBtn.addEventListener('click', () => {
    [fromInput.value, toInput.value] = [toInput.value, fromInput.value];
    [fromId.value, toId.value] = [toId.value, fromId.value];
  });

  document.getElementById('searchForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!fromId.value) {
      fromInput.focus();
      fromInput.style.borderColor = '#c53030';
      setTimeout(() => fromInput.style.borderColor = '', 2000);
      return;
    }
    if (!toId.value) {
      toInput.focus();
      toInput.style.borderColor = '#c53030';
      setTimeout(() => toInput.style.borderColor = '', 2000);
      return;
    }

    const dateTime = `${dateInput.value}T${timeInput.value}:00+02:00`;

    searchBtn.disabled = true;
    resultsList.innerHTML = '<div class="loading">Henter reiseruter</div>';
    resultsHeader.textContent = '';
    resultsSection.hidden = false;
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const data = await searchTrips({
        fromId: fromId.value,
        toId: toId.value,
        dateTime,
        numTrips: parseInt(numTrips.value),
      });

      const patterns = data.tripPatterns || [];
      resultsList.innerHTML = '';

      if (!patterns.length) {
        resultsList.innerHTML = '<div class="no-results">Ingen reiser funnet. Prøv et annet tidspunkt eller sted.</div>';
        resultsHeader.textContent = '';
      } else {
        resultsHeader.textContent = `${patterns.length} reiseforslag fra ${fromInput.value} til ${toInput.value}`;
        patterns.forEach((trip, i) => {
          resultsList.appendChild(renderTripCard(trip, i));
        });
      }
    } catch (err) {
      resultsList.innerHTML = `<div class="error-msg">⚠️ ${err.message}</div>`;
    } finally {
      searchBtn.disabled = false;
    }
  });
});
