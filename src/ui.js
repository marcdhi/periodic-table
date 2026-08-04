import { CATEGORY_COLORS, CATEGORY_LABELS } from './config.js';

const hex = (category) =>
  '#' + (CATEGORY_COLORS[category] ?? CATEGORY_COLORS.unknown).toString(16).padStart(6, '0');

const $ = (id) => document.getElementById(id);

/**
 * All the DOM: the element panel, category legend, search and molecule caption.
 * It owns no scene state — it reports intent through `handlers` and re-renders
 * whatever it is told to show.
 */
export function createUI(elements, handlers) {
  const panel = $('panel');
  const results = $('results');
  const search = $('search');
  const caption = $('caption');
  const legend = $('legend');
  let activeCategory = null;
  let activeDemo = null;

  // --- legend doubles as a category filter ---
  for (const category of Object.keys(CATEGORY_LABELS)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.color = hex(category);
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = `<i></i><span>${CATEGORY_LABELS[category]}</span>`;
    button.addEventListener('click', () => {
      activeCategory = activeCategory === category ? null : category;
      for (const other of legend.querySelectorAll('button')) {
        other.setAttribute('aria-pressed', String(other === button && activeCategory !== null));
      }
      handlers.onFilter(activeCategory);
    });
    legend.append(button);
  }

  // --- search ---
  function renderResults(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      results.hidden = true;
      results.replaceChildren();
      return;
    }
    const matches = elements
      .filter(
        (el) =>
          el.name.toLowerCase().startsWith(q) ||
          el.symbol.toLowerCase() === q ||
          String(el.number) === q ||
          el.name.toLowerCase().includes(q)
      )
      .slice(0, 8);

    results.replaceChildren(
      ...matches.map((el) => {
        const li = document.createElement('li');
        li.innerHTML = `<b style="color:${hex(el.category)}">${el.symbol}</b>${el.name}<span>${el.number}</span>`;
        li.addEventListener('click', () => {
          search.value = '';
          renderResults('');
          handlers.onSelect(el.number);
        });
        return li;
      })
    );
    results.hidden = matches.length === 0;
  }

  search.addEventListener('input', () => renderResults(search.value));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      const first = results.querySelector('li');
      if (first) first.click();
    } else if (event.key === 'Escape') {
      search.value = '';
      renderResults('');
      search.blur();
    }
    event.stopPropagation();
  });

  // --- zoom journey ---
  const ladder = $('ladder');
  const stageCard = $('stage-card');
  let shownStage = -1;
  let shownSize = '';

  $('dive-up').addEventListener('click', () => handlers.onStageStep(-1));
  $('dive-down').addEventListener('click', () => handlers.onStageStep(1));
  $('dive-toggle').addEventListener('click', () => handlers.onDive());

  // --- buttons ---
  $('panel-close').addEventListener('click', () => handlers.onClose());
  $('reset').addEventListener('click', () => handlers.onReset());
  $('prev-element').addEventListener('click', () => handlers.onStep(-1));
  $('next-element').addEventListener('click', () => handlers.onStep(1));
  for (const button of document.querySelectorAll('[data-demo]')) {
    button.addEventListener('click', () => handlers.onDemo(button.dataset.demo));
  }

  return {
    showElement(el) {
      const color = hex(el.category);
      $('panel-symbol').textContent = el.symbol;
      $('panel-symbol').style.color = color;
      $('panel-number').textContent = String(el.number).padStart(3, '0');
      $('panel-name').textContent = el.name;
      $('panel-category').textContent = CATEGORY_LABELS[el.category] ?? el.category;
      $('panel-category').style.color = color;
      $('stat-mass').textContent = el.mass.toFixed(el.mass < 100 ? 3 : 2);
      $('stat-protons').textContent = el.protons;
      $('stat-neutrons').textContent = el.neutrons;
      $('stat-electrons').textContent = el.number;
      $('stat-period').textContent = el.period;
      $('stat-group').textContent = el.group ?? '—';
      $('panel-config').textContent = el.configuration;
      $('panel-shells').replaceChildren(
        ...el.shells.map((count, i) => {
          const chip = document.createElement('div');
          chip.className = 'shell';
          chip.innerHTML = `<i>N${i + 1}</i>${count}`;
          return chip;
        })
      );
      panel.hidden = false;
      $('prev-element').disabled = el.number === 1;
      $('next-element').disabled = el.number === elements.length;
    },

    hidePanel() {
      panel.hidden = true;
    },

    /** Builds the ladder for a newly opened journey. */
    showJourney(journey) {
      $('ladder-list').replaceChildren(
        ...journey.stages.map((stage, i) => {
          const item = document.createElement('li');
          item.textContent = stage.title;
          item.addEventListener('click', () => handlers.onStageSelect(i));
          return item;
        })
      );
      shownStage = -1;
      shownSize = '';
      ladder.hidden = false;
      stageCard.hidden = false;
      $('hint-primary').textContent = 'Scroll to fall deeper';
      // The bottom sheet would bury the object on a phone.
      if (window.innerWidth <= 780) panel.hidden = true;
    },

    /** Called every frame — only touches the DOM when something actually changed. */
    updateJourney(journey, size) {
      if (size !== shownSize) {
        shownSize = size;
        $('ladder-size').textContent = size;
      }
      const index = journey.stages.indexOf(journey.current);
      if (index === shownStage) return;
      shownStage = index;
      const stage = journey.current;
      $('ladder-stage').textContent = stage.title;
      $('stage-title').textContent = stage.title;
      $('stage-caption').textContent = stage.caption ?? '';
      $('stage-detail').textContent = stage.detail ?? '';
      $('stage-detail').hidden = !stage.detail;
      const items = $('ladder-list').children;
      for (let i = 0; i < items.length; i++) {
        items[i].setAttribute('aria-current', String(i === index));
      }
    },

    hideJourney() {
      ladder.hidden = true;
      stageCard.hidden = true;
      $('hint-primary').textContent = 'Click an element to fall into it';
      $('dive-toggle').setAttribute('aria-pressed', 'false');
    },

    setDiving(diving) {
      $('dive-toggle').setAttribute('aria-pressed', String(diving));
      $('dive-toggle').textContent = diving ? 'Diving…' : 'Auto dive';
    },

    showCaption(molecule) {
      $('caption-formula').textContent = molecule.formula;
      $('caption-title').textContent = molecule.title;
      $('caption-kind').textContent = molecule.kind;
      $('caption-note').textContent = molecule.note;
      caption.hidden = false;
    },

    hideCaption() {
      caption.hidden = true;
    },

    setDemo(key) {
      activeDemo = key;
      for (const button of document.querySelectorAll('[data-demo]')) {
        button.setAttribute('aria-pressed', String(button.dataset.demo === activeDemo));
      }
    },

    clearFilter() {
      activeCategory = null;
      for (const button of legend.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', 'false');
      }
    },

    ready() {
      $('loading').classList.add('done');
    },

    fadeHint() {
      $('hint').style.opacity = '0';
    },
  };
}
