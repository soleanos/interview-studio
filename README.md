# Interview Studio · édition Engineering Atlas (v2)

> Évaluer avec méthode. Recruter avec discernement.

Un outil statique de conduite d'entretiens techniques, inspiré des couleurs et de la hiérarchie éditoriale d'[Engineering Atlas](https://soleanos.github.io/engineering-atlas/about.html). 226 questions, 7 exercices, niveaux Junior/Confirmé/Senior, spécialités, chronomètre, évaluations, notes, historique et exports. Aucun service applicatif, tracking ou CDN. Les familles de polices d'Atlas sont déclarées avec des polices système en secours ; aucun fichier de police n'est distribué.

## Démarrer en local (aperçu non protégé)

Ouvre `index.html`, ou lance `Lancer-Windows.bat`. La version locale d'origine continue d'utiliser la clé de stockage v1 non chiffrée. Exporter les évaluations avant de migrer vers la version publique protégée. Ne jamais publier ce dossier de sources sur un dépôt public.

## Générer le site public avec ton propre mot de passe

Prérequis : Python 3, pip et une connexion lors de l'installation de la bibliothèque de chiffrement. Sur Windows, double-clique sur `Generer-site-public.bat`, ou utilise :

```powershell
python -m pip install -r requirements.txt
python build.py
```

Saisis puis confirme une phrase de passe personnelle, au minimum 20 caractères (préférer 5–6 mots tirés aléatoirement ou un secret généré par un gestionnaire). Elle n'est ni affichée ni enregistrée dans le projet. Le dossier `dist/` contient **seulement** les éléments publiables. Aucun mot de passe par défaut n'est fourni. Le build chiffre l'intégralité de la banque, des corrigés et du code recruteur.

Tester localement :

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Ouvre `http://localhost:8000/` (atelier) ou `http://localhost:8000/recruiter.html` (studio verrouillé). HTTPS ou localhost est nécessaire pour Web Crypto ; le mode fichier local n'est pas le mode protégé.

## Publier sur GitHub Pages

### Option A — Déploiement automatisé via GitHub Actions (recommandé)

Le workflow [pages.yml](.github/workflows/pages.yml) chiffre automatiquement l'espace recruteur dans `dist/` à chaque push sur `main`, exécute `tests/validate.mjs`, puis déploie **uniquement** les 9 fichiers web publics sur GitHub Pages via `actions/deploy-pages@v4`.

1. Pousse ce dépôt sur `soleanos/interview-studio` (`main`).
2. Dans `soleanos/interview-studio` → **Settings → Secrets and variables → Actions**, ajoute un seul secret :
   - `STUDIO_PASSPHRASE` : ta phrase de passe personnelle (20 caractères minimum). Aucun PAT n'est nécessaire.
3. Dans `soleanos/interview-studio` → **Settings → Pages → Build and deployment → Source**, sélectionne **GitHub Actions** et active **Enforce HTTPS**.
4. Déclenche le workflow (push sur `main` ou **Actions → Deploy Interview Studio to GitHub Pages → Run workflow**).

> Note : en mode mono-dépôt public, les sources du dépôt sont visibles sur GitHub, tandis que le site web publié (`https://soleanos.github.io/interview-studio/`) n'expose publiquement que l'atelier candidat et maintient `recruiter.html` chiffré derrière `STUDIO_PASSPHRASE`.

### Option B — Publication manuelle depuis `dist/`

1. Crée un dépôt **public vide** `interview-studio` (distinct de ton dossier de sources, idéalement avec son propre historique).
2. Copie **le contenu de `dist/` uniquement** à la racine du dépôt. Ne copie pas `assets/`, `build.py`, les sources, les exports ou le dossier parent. Ne commite jamais les sources claires, même temporairement : Git conserve l'historique.
3. GitHub → Settings → Pages → Deploy from a branch → main → `/ (root)`. Active HTTPS.
4. Atelier public : `https://soleanos.github.io/interview-studio/`. Accès recruteur : `https://soleanos.github.io/interview-studio/recruiter.html`. Ces URL sont des exemples, non déployés par cette archive.
5. Dans le studio, copie les liens d'exercices ; l'adresse de publication est détectée automatiquement, sauf URL personnalisée dans les paramètres.

Pour mettre à jour manuellement : reconstruis avec la même phrase de passe et remplace les fichiers du dépôt public avec les fichiers de `dist/`. Le script utilise une liste blanche et refuse d'écraser un répertoire inconnu. Ne génère pas directement dans un dépôt Git. `docs/` est le gabarit public, pas la version finale protégée. L'espace candidat est accessible sans compte, sans corrigé, et les brouillons ne sont pas transmis.

## Sécurité et limites

- AES-256-GCM (chiffrement authentifié), PBKDF2-HMAC-SHA-256 (600 000 itérations), sel aléatoire 128 bits, nonce aléatoire 96 bits. Le déchiffrement se fait via Web Crypto sur le navigateur. Les données privées ne sont pas distribuées en clair dans `dist/`.
- Une fois déverrouillé, le code et les corrigés existent en mémoire. Un visiteur peut télécharger le fichier chiffré et tenter des mots de passe hors ligne : pas de limitation serveur, compte individuel, révocation ou protection contre un script malveillant de même origine. Une phrase de passe forte est essentielle.
- La sauvegarde en mode protégé est chiffrée séparément avec un sel local et un nonce neuf par écriture. Elle est propre au navigateur et au chemin du site. Les autres projets `soleanos.github.io` partagent l'origine : ne pas héberger du code non fiable sur cette origine. Pour des données RH réellement sensibles, préférer un espace approuvé par l'employeur avec contrôle d'accès serveur. Utilise des pseudonymes, respecte la durée de conservation et limite les notes aux critères professionnels.
- Le verrouillage recharge la page après sauvegarde. Attends l'indication de sauvegarde chiffrée avant de fermer l'onglet. Évite les éditions simultanées dans plusieurs onglets (risque d'écrasement de la dernière sauvegarde). Il n'y a pas de synchronisation entre appareils.
- Les exports Markdown et JSON ne sont pas chiffrés. Conserve-les en sécurité. Exporte tes anciennes évaluations v1 en JSON puis importe-les dans le mode protégé ; pas de migration automatique.
- Pour changer de phrase de passe, exporte tes évaluations avant reconstruction, puis efface le stockage local chiffré de cette application (clé `interview-studio-v2-vault:<chemin>` dans les outils de développement) et importe sous le nouveau mot de passe. Sans l'ancien mot de passe, les données chiffrées ne sont pas récupérables. Les anciennes copies des bundles publics restent déchiffrables avec l'ancien mot de passe.
- Pas d'audit cryptographique indépendant. La CSP recruteur autorise les scripts blob générés à partir du bundle authentifié et les styles inline de l'application existante ; ce n'est pas la même CSP stricte qu'Atlas.

## Organisation

```
index.html               aperçu recruteur privé en clair
assets/                  banque, corrigés, app, style (privé)
docs/                    gabarit public et formulaire de déverrouillage
build.py                 générateur du bundle chiffré
requirements.txt         bibliothèque cryptography
Generer-site-public.bat  assistant Windows
tests/validate.mjs       vérification Web Crypto et séparation public/privé
dist/                    créé localement, seul dossier publiable
```

## Validation

Le test de compatibilité Python/Web Crypto utilise un secret de test temporaire, non destiné à être publié :

```bash
python -c "import build; from pathlib import Path; build.build('test-only-long-passphrase-not-for-production', Path('dist-test'))"
node tests/validate.mjs dist-test test-only-long-passphrase-not-for-production
```

Supprime `dist-test` après le test. Résultats : rejet du mauvais mot de passe, rejet du fichier modifié, 226 questions uniques, 7 exercices et leurs corrigés, liste blanche publique et aller-retour du chiffrement des notes validés. Les scripts passent la vérification syntaxique Node. La navigation Chromium a été bloquée par la politique de l'environnement de génération, donc la validation visuelle et le parcours de bout en bout restent à effectuer localement.
