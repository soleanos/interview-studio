(() => {
  'use strict';
  const E = window.EXERCISES;
  const root = document.querySelector('#candidate');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const id = new URLSearchParams(location.search).get('id');
  const ex = E.find(e => e.id === id);

  const storage = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    remove(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const media = matchMedia('(prefers-color-scheme: dark)');
  const metaScheme = document.querySelector('meta[name="color-scheme"]');

  function applyTheme(t, explicit) {
    const resolved = t || (media.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = resolved;
    if (metaScheme) metaScheme.content = explicit ? resolved : 'light dark';
    const btn = document.querySelector('#theme-candidate');
    if (btn) {
      btn.textContent = resolved === 'dark' ? '☀' : '◐';
      btn.setAttribute('aria-label', resolved === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre');
    }
  }

  const header = `<header class="candidate-header"><a class="candidate-brand" href="index.html"><span class="brand-icon">IS</span>Interview Studio</a><div class="actions no-print"><a class="button small" href="recruiter.html">Espace recruteur ↗</a><button type="button" class="icon-btn" id="theme-candidate" aria-label="Activer le thème sombre">◐</button><button type="button" class="button small" id="print">Imprimer / PDF</button></div></header>`;
  const footer = `<footer class="lock-footer no-print"><span>INTERVIEW STUDIO / Atelier technique</span><span>Aucun compte · aucun suivi</span></footer>`;

  if (!ex) {
    root.innerHTML =
      header +
      `<section class="candidate-hero"><div class="eyebrow">Atelier technique</div><h1>${id ? 'Exercice introuvable' : 'Bienvenue dans l’atelier.'}</h1><p>Choisis la fiche indiquée par ton interlocuteur. Aucun compte n’est nécessaire.</p></section>` +
      `<div class="grid two">${E.map((e, i) =>
        `<a class="card ex-card" style="--i:${i}" href="exercise.html?id=${encodeURIComponent(e.id)}"><div class="chips"><span class="tag accent">${esc(e.tag)}</span><span class="tag">${e.duration} min</span></div><h2>${esc(e.title)}</h2><p class="muted">${esc(e.intro)}</p><span class="card-cta">Ouvrir l’exercice →</span></a>`
      ).join('')}</div>` +
      footer;
  } else {
    document.title = ex.title + ' · Interview Studio';
    root.innerHTML =
      header +
      `<section class="candidate-hero"><div class="eyebrow">Exercice technique · ${esc(ex.tag)}</div><h1>${esc(ex.title)}</h1><p>${esc(ex.intro)}</p><div class="chips spaced"><span class="tag accent">${ex.duration} min indicatives</span><span class="tag">${esc(ex.level)}</span></div></section>` +
      `<section class="card stack">${
        ex.tables
          ? `<div class="stack">${ex.tables.map(t =>
              `<div><h3>Table <code>${esc(t.name)}</code></h3><div class="tablewrap spaced"><table><thead><tr>${t.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`
            ).join('')}</div>`
          : ''
      }${
        ex.code
          ? `<div><div class="section-title"><h2>${esc(ex.codeTitle || 'Code à analyser')}</h2><button type="button" class="button small no-print" id="copy-code">Copier</button></div><pre class="codeblock"><code>${esc(ex.code)}</code></pre></div>`
          : ''
      }<h2>À toi de jouer</h2><ol class="tasks">${ex.tasks.map(t => `<li>${esc(t)}</li>`).join('')}</ol><div class="callout"><b>Consigne</b><br>${esc(ex.hint)} Explique ton raisonnement, tes hypothèses et tes choix.</div></section>` +
      `<section class="card spaced no-print"><div class="section-title"><h2>Ton brouillon</h2><span class="tag">Privé · non envoyé</span></div><textarea id="draft" style="min-height:170px" placeholder="Note tes idées ici avant de les présenter…"></textarea><p class="mini muted spaced">Ce brouillon reste dans cette page, n’est pas transmis au recruteur et disparaît si tu la recharges. Tu peux le copier si tu le souhaites.</p><button type="button" class="button small spaced" id="copy-draft">Copier le brouillon</button></section>` +
      footer;
  }

  const savedTheme = storage.get('ads-theme') || storage.get('interview-studio-public-theme');
  applyTheme(savedTheme, Boolean(savedTheme));

  media.addEventListener('change', () => {
    if (!storage.get('ads-theme') && !storage.get('interview-studio-public-theme')) applyTheme(null, false);
  });

  window.addEventListener('storage', ev => {
    if (ev.key === 'ads-theme') applyTheme(ev.newValue, Boolean(ev.newValue));
  });

  document.querySelector('#theme-candidate').onclick = () => {
    const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    const sys = media.matches ? 'dark' : 'light';
    if (next === sys) {
      storage.remove('ads-theme');
      storage.remove('interview-studio-public-theme');
      applyTheme(null, false);
    } else {
      storage.set('ads-theme', next);
      storage.set('interview-studio-public-theme', next);
      applyTheme(next, true);
    }
  };

  document.querySelector('#print').onclick = () => window.print();

  async function copy(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      const original = btn.textContent;
      btn.textContent = 'Copié !';
      setTimeout(() => { btn.textContent = original; }, 1800);
    } catch {
      window.prompt('Copie ce texte :', text);
    }
  }

  const c = document.querySelector('#copy-code');
  if (c) c.onclick = () => copy(ex.code, c);
  const d = document.querySelector('#copy-draft');
  if (d) d.onclick = () => copy(document.querySelector('#draft').value, d);
})();
