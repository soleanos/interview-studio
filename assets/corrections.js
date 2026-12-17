window.CORRECTIONS = {
  'code-review': [
    '[Junior] @Autowired sur champ privé : préférer l’injection par constructeur (champ final, testabilité, dépendances explicites)',
    '[Junior] Conventions REST et verbes HTTP : éviter /getAll, /create et surtout GET /delete/{id} (doit être DELETE /{id}) ; renvoyer 201 Created (+ Location) sur POST et 204 No Content sur DELETE',
    '[Junior] findById(id).get() sans traiter l’Optional vide : lève NoSuchElementException (HTTP 500) au lieu d’un 404 Not Found',
    '[Junior] update(@PathVariable Long id, @RequestBody Client client) ignore totalement le paramètre id : risque d’écraser un autre client ou d’en créer un nouveau selon le body',
    '[Junior / Confirmé] search() fait findAll().stream().filter(...) en mémoire au lieu d’une requête filtrée en base (OOM / lenteur), plus NPE si c.getName() est null et recherche sensible à la casse',
    '[Confirmé] État mutable requestCount++ dans un contrôleur singleton : non thread-safe (race condition) et faux en multi-instances -> utiliser Micrometer / métriques dédiées',
    '[Confirmé] Exposition directe de l’entité JPA Client en entrée/sortie : utiliser des DTO + @Valid (éviter mass assignment, fuite de champs internes et couplage contrat/schéma) et paginer getAll()/search() avec Pageable',
    '[Confirmé / Senior] Responsabilités et @Transactional sur le contrôleur : extraire la logique métier (dont transfer) et les frontières transactionnelles dans une couche @Service (le contrôleur ne doit pas accéder directement au Repository)',
    '[Senior] Sécurité, gestion d’erreurs et tests : contrôles d’autorisation (@PreAuthorize / IDOR), @RestControllerAdvice + ProblemDetail, vérification d’existence/concurrence/idempotence sur delete/transfer, tests WebMvcTest + intégration'
  ],
  collections: [
    '[Junior] Utilisation de double / Double pour des montants financiers : imprécision binaire IEEE-754 expliquant les dérives de centimes -> utiliser BigDecimal (ou centimes en long)',
    '[Junior] Dédoublonnage via ArrayList.contains() en O(n²) (~5 milliards d’opérations pour 100k lignes) : remplacer par un HashSet en O(1) moyen',
    '[Junior / Confirmé] AccountKey redéfinit equals() sans hashCode() : violation du contrat Java -> les clés identiques vont dans des buckets différents de la HashMap et ne s’agrègent pas',
    '[Confirmé] Clé mutable dans une Map (champs non final, mutation de key.iban) et risque NPE si iban est null : utiliser un record immuable avec normalisation dans le constructeur compact',
    '[Confirmé / Senior] parallelStream().forEach() sur HashMap et ArrayList non thread-safe : race conditions, mises à jour perdues (getOrDefault + put non atomique) et risque de corruption / ConcurrentModificationException',
    '[Senior] Solution idiomatique propre : traitement séquentiel (ou collector thread-safe si réellement CPU-bound), record AccountKey, Set<String> seenIds, Map<AccountKey, BigDecimal> avec merge(..., BigDecimal::add)'
  ],
  sql: [
    '[Junior] Les filtres sur o.* et p.* dans le WHERE transforment les LEFT JOIN en INNER JOIN implicites : Studio Sud (commande annulée) et Maison Est (commande 2025) disparaissent du rapport',
    '[Junior] Résultats attendus pour les clients actifs : Atelier Nord (2 commandes, 12 000 facturés, 12 000 encaissés), Studio Sud (0 / 0 / 0), Maison Est (0 / 0 / 0) ; Ancien Client exclu (active = false)',
    '[Confirmé] Fan-out / multiplication sur la jointure 1-N orders -> payments : la commande 101 a 2 paiements CAPTURED, donc COUNT(o.id) vaut 3 au lieu de 2 et SUM(o.total_cents) vaut 20 000 au lieu de 12 000',
    '[Confirmé] Correction structurelle : pré-agréger les paiements capturés par order_id dans une CTE/sous-requête (ou agréger séparément), filtrer orders dans le ON ou une CTE dédiée, et entourer les sommes de COALESCE(..., 0)',
    '[Confirmé / Senior] Prédicat non-SARGable EXTRACT(YEAR FROM o.created_at) = 2026 empêche l’index B-tree : utiliser created_at >= \'2026-01-01\' AND created_at < \'2027-01-01\'',
    '[Senior] Piège ORDER BY paid_cents DESC en PostgreSQL (NULL en tête sans COALESCE/NULLS LAST) et performance sur 8M lignes : EXPLAIN (ANALYZE, BUFFERS) + index composites/partiels ex. orders(status, created_at, client_id) et payments(order_id) WHERE status = \'CAPTURED\''
  ],
  tests: [
    '[Junior] Cas limites & bugs métier de base : amount null/0/négatif, comptes introuvables (orElseThrow -> NoSuchElementException), virement vers le même compte (fromId.equals(toId)), bornes exactes (solde == amount, 1000.00 à 22:00:00 vs 22:00:01), comptes clos/gelés ou devises différentes',
    '[Confirmé] Testabilité : LocalTime.now(), Instant.now() et UUID.randomUUID() codés en dur rendent les tests non déterministes -> injecter java.time.Clock (et générateur d’ID) et clarifier le fuseau horaire',
    '[Confirmé] Pyramide de tests : unitaires rapides (Clock.fixed, règles métier, doubles sur FraudGateway) + intégration réelle (Testcontainers PostgreSQL pour vérifier rollback, contraintes, verrouillage concurrent avec CountDownLatch)',
    '[Confirmé / Senior] Concurrence double dépense (A->B et A->C) : check-then-act sans verrouillage -> perte de mise à jour ; protéger par verrou pessimiste (SELECT FOR UPDATE), verrou optimiste (@Version + retry) ou update conditionnel',
    '[Senior] Concurrence deadlock (A->B et B->A simultanés) : en verrouillage pessimiste, toujours verrouiller les comptes dans un ordre déterministe (ex. tri lexicographique sur accountId)',
    '[Senior] Frontière transactionnelle & idempotence : fraudGateway et auditLogger dans @Transactional (latence / comportement si rollback ou timeout), besoin d’une clé d’idempotence sur les retries réseau'
  ],
  diagnostic: [
    'Première action prod : corréler immédiatement au déploiement v2.14.0 et déclencher un rollback sûr (ou feature flag) pour restaurer le SLO avant de coder un correctif',
    'Chaîne causale 1 — N+1 JPA : sur une page de 50 factures, 1 + 50 (customer) + 50 (lines) = 101 requêtes SQL par appel -> explique le CPU DB à 91 % et les pauses GC (chargement de toutes les lignes juste pour .size())',
    'Chaîne causale 2 — Appel HTTP dans @Transactional : 50 appels séquentiels crmClient (~120 ms chacun = ~6 s/requête) gardent la connexion Hikari ouverte -> à 45 req/s, les 20 connexions saturent immédiatement (pending: 37 -> timeouts 30 s -> 503)',
    'Piège Hikari à 200 connexions : mauvaise idée, la DB est déjà à 91 % CPU ; multiplier les connexions aggraverait la contention et ferait tomber la base',
    'Correctif complet : sortir crmClient hors de @Transactional, remplacer le chargement lazy par une projection DTO JPQL avec COUNT(l) ou @EntityGraph sur customer (sans JOIN FETCH sur @OneToMany paginé qui déclenche la pagination mémoire Hibernate), dédupliquer les customerId et faire un appel batch CRM avec timeout/cache/fallback',
    'Prévention : spring.jpa.open-in-view=false, tests automatisés comptant le nombre max de requêtes SQL, tests de charge réalistes et alertes sur hikaricp_connections_pending et latence p95'
  ],
  batch: [
    'Lignes sautées silencieusement : JpaPagingItemReader pagine par OFFSET sur WHERE status = \'TO_PROCESS\' pendant que le processor passe status à \'PROCESSED\' -> chaque commit décale les pages et saute un bloc entier sur deux',
    'Absence d’ORDER BY déterministe dans la requête du reader : ordre imprévisible entre pages et lors d’une reprise',
    'saveState(false) désactive la sauvegarde de l’état du reader dans le JobRepository : impossible de reprendre au dernier checkpoint après panne',
    'Doublons de facturation : api.createCharge() est appelé dans le processor sans clé d’idempotence (ex. event.getId()) ; lors d’un crash ou d’un rollback/skip de chunk, Spring Batch ré-exécute le processor ligne par ligne -> doubles débits',
    'Lenteur (4 h) : chunk(5000) != pageSize(1000), 5000 appels API séquentiels dans une seule transaction géante, et surcharge JPA/Hibernate sur 2M d’entités -> préférer JdbcCursorItemReader ou keyset pagination (WHERE id > :lastId ORDER BY id) + JdbcBatchItemWriter + chunk adapté (ex. 100–500)',
    'skip(Exception.class) + skipLimit(10000) trop large : avale des pannes techniques (réseau, DB) qui doivent être retryées ou stopper le job ; cibler uniquement les exceptions métier prévues et journaliser via un SkipListener (table de rejets / DLQ)',
    'Idempotence bout-en-bout : clé d’idempotence côté API de paiement, contrainte unique DB sur event_id dans invoices, mise à jour du statut dans le writer (transaction unique) et supervision des compteurs Spring Batch'
  ],
  ai: [
    '[Junior] Régression de sécurité majeure : le diff a silencieusement supprimé @PreAuthorize("hasRole(\'RECRUITER\')") -> l’endpoint d’export de données candidats devient accessible sans rôle recruteur',
    '[Junior] Échappement CSV défectueux : replace(",", ";") corrompt les données métier au lieu de respecter RFC 4180 (doubler les guillemets, gérer \\n et ")',
    '[Junior / Confirmé] Test unitaire factice (faux positif) : assertTrue(body.contains("Dupont")) passe même sans le correctif ; il ne vérifie ni le format CSV exact, ni le Content-Type, ni la sécurité via MockMvc (401/403)',
    '[Confirmé] Injection de header HTTP / scope creep : filename vient directement du client dans Content-Disposition sans validation/sanitisation (risque CRLF / injection d’en-têtes) et sort du périmètre du ticket',
    '[Confirmé / Senior] IDOR sur teamId (vérifier que le recruteur a accès à l’équipe demandée) et protection contre la CSV / Formula Injection (=, +, -, @ dans Excel)',
    '[Confirmé / Senior] Hygiène IA en équipe : ne jamais envoyer de vraies données candidats (PII/RH) ni secrets à un assistant externe, réduire le diff au périmètre strict, vérifier que le test échoue avant le fix (TDD) et relire chaque ligne supprimée'
  ]
};
