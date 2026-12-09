(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', { fatal: true });
  const toBytes = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
  const to64 = a => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  const rounds = 600000;
  const payloadAAD = enc.encode('interview-studio/payload/v2');
  const vaultAAD = enc.encode('interview-studio/vault/v2');
  const vaultName = 'interview-studio-v2-vault:' + location.pathname.replace(/recruiter\.html$/, '');

  async function derive(password, salt) {
    const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: rounds, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  function decrypt(key, nonce, data, aad) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(nonce), additionalData: aad }, key, toBytes(data));
  }

  async function createVault(password) {
    let initial = null, salt, entry;
    const raw = localStorage.getItem(vaultName);
    if (raw) {
      entry = JSON.parse(raw);
      if (entry.version !== 2) throw Error('Version de sauvegarde inconnue');
      salt = toBytes(entry.salt);
    } else {
      salt = random(16);
    }
    const key = await derive(password, salt);
    if (entry) initial = dec.decode(await decrypt(key, entry.iv, entry.data, vaultAAD));
    let queue = Promise.resolve(), pending = 0, failed = false;
    return {
      initial,
      get pending() { return pending; },
      get failed() { return failed; },
      save(value) {
        pending++;
        const job = queue.catch(() => {}).then(async () => {
          const iv = random(12);
          const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: vaultAAD }, key, enc.encode(value)));
          localStorage.setItem(vaultName, JSON.stringify({ version: 2, salt: to64(salt), iv: to64(iv), data: to64(data) }));
          failed = false;
        }).catch(err => { failed = true; throw err; }).finally(() => pending--);
        queue = job;
        return job;
      },
      flush() { return queue; }
    };
  }

  async function loadScript(source) {
    const u = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    try {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = u;
        s.onload = () => { s.remove(); resolve(); };
        s.onerror = () => { s.remove(); reject(Error('Chargement du studio impossible')); };
        document.body.append(s);
      });
    } finally {
      URL.revokeObjectURL(u);
    }
  }

  const storage = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    remove(k) { try { localStorage.removeItem(k); } catch {} }
  };
  const media = matchMedia('(prefers-color-scheme: dark)');
  const metaScheme = $('meta[name="color-scheme"]');
  const gateTheme = $('#gate-theme');

  function applyTheme(t, explicit) {
    const resolved = t || (media.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = resolved;
    if (metaScheme) metaScheme.content = explicit ? resolved : 'light dark';
    if (gateTheme) {
      gateTheme.textContent = resolved === 'dark' ? '☀' : '◐';
      gateTheme.setAttribute('aria-label', resolved === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre');
    }
  }

  const savedTheme = storage.get('ads-theme') || storage.get('interview-studio-public-theme');
  applyTheme(savedTheme, Boolean(savedTheme));

  media.addEventListener('change', () => {
    if (!storage.get('ads-theme') && !storage.get('interview-studio-public-theme')) applyTheme(null, false);
  });

  window.addEventListener('storage', ev => {
    if (ev.key === 'ads-theme') applyTheme(ev.newValue, Boolean(ev.newValue));
  });

  gateTheme.onclick = () => {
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

  const field = $('#password'), error = $('#gate-error'), button = $('#unlock-button'), resetVault = $('#reset-vault');
  $('#show-password').onchange = e => { field.type = e.target.checked ? 'text' : 'password'; };
  resetVault.onclick = () => {
    if (!confirm('Effacer la sauvegarde locale chiffrée avec l’ancien mot de passe ? Les évaluations non exportées sur ce navigateur seront perdues.')) return;
    try { localStorage.removeItem(vaultName); } catch {}
    resetVault.hidden = true;
    error.textContent = 'Sauvegarde locale réinitialisée. Saisis ton mot de passe pour déverrouiller.';
    field.focus();
  };

  $('#unlock-form').addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    error.textContent = '';
    resetVault.hidden = true;
    button.disabled = true;
    button.textContent = 'Déchiffrement…';
    let pass = field.value;
    let payload, vault;
    try {
      if (!window.isSecureContext || !crypto.subtle) throw Error('Ouvre le site via HTTPS ou localhost.');
      const response = await fetch('recruiter.enc.json', { cache: 'no-store' });
      if (!response.ok) throw Error('Espace non configuré : génère le dossier dist/ avec build.py.');
      const bundle = await response.json();
      if (bundle.version !== 2 || bundle.iterations !== rounds) throw Error('Format chiffré non reconnu.');
      const key = await derive(pass, toBytes(bundle.salt));
      try {
        payload = JSON.parse(dec.decode(await decrypt(key, bundle.iv, bundle.data, payloadAAD)));
      } catch {
        throw Error('Phrase de passe incorrecte ou fichier chiffré altéré.');
      }
      try {
        vault = await createVault(pass);
      } catch {
        let hasOldVault = false;
        try { hasOldVault = Boolean(localStorage.getItem(vaultName)); } catch {}
        if (hasOldVault) {
          resetVault.hidden = false;
          throw Error('Sauvegarde locale chiffrée avec un ancien mot de passe. Réinitialise la sauvegarde locale ci-dessous pour déverrouiller avec le nouveau mot de passe.');
        }
        throw Error('Sauvegarde locale inaccessible (stockage navigateur bloqué).');
      }
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
      button.textContent = 'Déverrouiller →';
      field.focus();
      return;
    } finally {
      pass = '';
      field.value = '';
    }

    try {
      window.STUDIO_VAULT = vault;
      document.title = 'Interview Studio · Espace recruteur';
      document.body.innerHTML = payload.body;
      for (const source of payload.scripts) await loadScript(source);
      if (!window.QUESTIONS || !document.querySelector('#main').textContent.trim()) throw Error('Initialisation impossible');
      const lock = $('#lock');
      lock.hidden = false;
      lock.onclick = async () => {
        lock.disabled = true;
        try {
          await vault.flush();
          location.reload();
        } catch {
          lock.disabled = false;
          alert('Sauvegarde impossible. Exporte tes notes avant de verrouiller.');
        }
      };
      window.addEventListener('beforeunload', event => {
        if (vault.pending || vault.failed) {
          event.preventDefault();
          event.returnValue = '';
        }
      });
    } catch (err) {
      document.body.textContent = 'Impossible de charger le studio. Recharge la page. ' + err.message;
    }
  });
})();
