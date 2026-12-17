window.EXERCISES = [
  {
    id: 'code-review',
    title: 'Revue de MR · Contrôleur de commandes',
    tag: 'Java · Spring Boot · API',
    duration: 12,
    level: 'Confirmé / Senior',
    intro: 'Une Merge Request expose la consultation, la création et l’annulation de commandes sur un microservice Spring Boot 3. Relis ce contrôleur comme en vraie revue avant mise en production.',
    codeTitle: 'Merge Request — OrderController.java',
    code: `@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private final OrderRepository orderRepository;
    private final PaymentClient paymentClient;
    private final Map<String, Integer> cancelAttempts = new HashMap<>();

    public OrderController(OrderRepository orderRepository,
                           PaymentClient paymentClient) {
        this.orderRepository = orderRepository;
        this.paymentClient = paymentClient;
    }

    @GetMapping
    public List<OrderEntity> listOrders(@RequestParam(required = false) String status) {
        if (status != null) {
            return orderRepository.findByStatus(status);
        }
        return orderRepository.findAll();
    }

    @GetMapping("/{id}")
    public OrderEntity getOrder(@PathVariable Long id) {
        return orderRepository.findById(id)
            .orElseThrow(() -> new RuntimeException("Order " + id + " not found"));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<OrderEntity> createOrder(@RequestBody OrderEntity request) {
        request.setStatus("PENDING");
        OrderEntity saved = orderRepository.save(request);

        paymentClient.charge(saved.getId(), saved.getTotalAmount(), saved.getCustomerEmail());
        saved.setStatus("PAID");
        return ResponseEntity.ok(orderRepository.save(saved));
    }

    @GetMapping("/{id}/cancel")
    public ResponseEntity<String> cancelOrder(@PathVariable Long id,
                                              @RequestParam String reason) {
        OrderEntity order = orderRepository.findById(id).orElse(null);
        if (order == null) {
            return ResponseEntity.ok("Already cancelled");
        }
        cancelAttempts.merge(id.toString(), 1, Integer::sum);
        order.setStatus("CANCELLED");
        order.setCancelReason(reason);
        orderRepository.save(order);
        return ResponseEntity.ok("Cancelled");
    }
}`,
    tasks: [
      'Relève tous les défauts bloquants (sécurité, concurrence, transactions, contrat HTTP, données) et classe-les par criticité.',
      'Explique ce qui se passe en production sur createOrder() si l’appel au PSP est lent ou si la base échoue après le débit.',
      'Comment restructurerais-tu ce code (couches, DTO, validation, codes HTTP, autorisations) ?',
      'Quels tests critiques ajouterais-tu avant d’approuver la MR ?'
    ],
    hint: 'Conduis ta revue comme sur une vraie PR : distingue ce qui est bloquant en prod des améliorations secondaires.'
  },
  {
    id: 'collections',
    title: 'Agrégation bancaire · HashMap, concurrence et précision',
    tag: 'Java · Collections · Concurrence',
    duration: 10,
    level: 'Confirmé / Senior',
    intro: 'Ce composant regroupe les écritures du jour par compte en ignorant les doublons d’identifiant. En production, des montants disparaissent, les totaux dérivent de quelques centimes et le job ralentit fortement au-delà de 100 000 lignes.',
    codeTitle: 'Code en production — LedgerAggregator.java',
    code: `public class LedgerAggregator {

    static class AccountKey {
        String iban;
        String currency;

        AccountKey(String iban, String currency) {
            this.iban = iban;
            this.currency = currency;
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof AccountKey other)) return false;
            return Objects.equals(iban, other.iban)
                && Objects.equals(currency, other.currency);
        }
    }

    public Map<AccountKey, Double> aggregate(List<Transaction> txs) {
        Map<AccountKey, Double> totals = new HashMap<>();
        List<String> seenTxIds = new ArrayList<>();

        txs.parallelStream().forEach(tx -> {
            if (seenTxIds.contains(tx.id())) {
                return;
            }
            seenTxIds.add(tx.id());

            AccountKey key = new AccountKey(tx.iban(), tx.currency());
            key.iban = key.iban.trim().toUpperCase();
            double current = totals.getOrDefault(key, 0.0);
            totals.put(key, current + tx.amount());
        });
        return totals;
    }
}`,
    tasks: [
      'Relie chacun des trois symptômes de production (pertes de données, dérive de centimes, lenteur) aux bugs exacts dans le code.',
      'Explique les risques liés à AccountKey et à l’usage de parallelStream() ici.',
      'Propose une implémentation Java propre, sûre et performante (structures de données, types, complexité).'
    ],
    hint: 'Tu peux esquisser la version corrigée en Java ou en pseudo-code précis en justifiant chaque choix.'
  },
  {
    id: 'sql',
    title: 'Rapport financier SQL · Agrégats faux et lenteur',
    tag: 'SQL · PostgreSQL · Performance',
    duration: 10,
    level: 'Confirmé / Senior',
    intro: 'Ce rapport doit retourner tous les clients actifs (même sans commande en 2026), leur nombre de commandes confirmées en 2026, le total facturé et le total réellement encaissé. La finance relève des montants gonflés, des clients manquants et un temps d’exécution de 25 s sur 8 millions de lignes.',
    tables: [
      {
        name: 'clients',
        headers: ['id', 'name', 'active'],
        rows: [
          [1, 'Atelier Nord', 'true'],
          [2, 'Studio Sud', 'true'],
          [3, 'Maison Est', 'true'],
          [4, 'Ancien Client', 'false']
        ]
      },
      {
        name: 'orders',
        headers: ['id', 'client_id', 'status', 'total_cents', 'created_at'],
        rows: [
          [101, 1, 'CONFIRMED', 8000, '2026-02-10'],
          [102, 1, 'CONFIRMED', 4000, '2026-03-05'],
          [103, 2, 'CANCELLED', 6000, '2026-02-18'],
          [104, 3, 'CONFIRMED', 5000, '2025-11-20']
        ]
      },
      {
        name: 'payments',
        headers: ['id', 'order_id', 'status', 'paid_cents'],
        rows: [
          [501, 101, 'CAPTURED', 5000],
          [502, 101, 'CAPTURED', 3000],
          [503, 102, 'FAILED', 4000],
          [504, 102, 'CAPTURED', 4000],
          [505, 103, 'REFUNDED', 6000]
        ]
      }
    ],
    codeTitle: 'Requête actuellement en production',
    code: `SELECT c.id,
       c.name,
       COUNT(o.id)        AS order_count,
       SUM(o.total_cents) AS billed_cents,
       SUM(p.paid_cents)  AS paid_cents
FROM clients c
LEFT JOIN orders o   ON o.client_id = c.id
LEFT JOIN payments p ON p.order_id = o.id
WHERE c.active = true
  AND EXTRACT(YEAR FROM o.created_at) = 2026
  AND o.status = 'CONFIRMED'
  AND p.status = 'CAPTURED'
GROUP BY c.id, c.name
ORDER BY paid_cents DESC;`,
    tasks: [
      'Explique précisément ce que retourne la requête actuelle sur le jeu de données et pourquoi les chiffres sont faux.',
      'Écris la requête corrigée qui renvoie les bons totaux pour tous les clients actifs (y compris ceux à 0).',
      'Quels éléments empêchent cette requête de passer à l’échelle sur 8 millions de lignes, et quels index / outils d’analyse mettrais-tu en place ?'
    ],
    hint: 'Le dialecte PostgreSQL est utilisé ici, mais toute syntaxe SQL standard équivalente est acceptée.'
  },
  {
    id: 'tests',
    title: 'Tester un service de virement bancaire',
    tag: 'Tests · Métier · Concurrence',
    duration: 10,
    level: 'Confirmé / Senior',
    intro: 'Tu reprends ce service de virement entre deux comptes internes. Avant de le faire évoluer, tu dois définir une stratégie de tests solide et identifier les failles métier ou de testabilité présentes dans l’implémentation.',
    codeTitle: 'Code à tester — TransferService.java',
    code: `@Service
public class TransferService {

    private final AccountRepository accounts;
    private final FraudGateway fraudGateway;
    private final AuditLogger auditLogger;

    // constructeur injectant les 3 dépendances

    @Transactional
    public TransferReceipt transfer(String fromId, String toId, BigDecimal amount) {
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Montant invalide");
        }
        Account from = accounts.findById(fromId).orElseThrow();
        Account to = accounts.findById(toId).orElseThrow();

        if (LocalTime.now().isAfter(LocalTime.of(22, 0))
                && amount.compareTo(new BigDecimal("1000")) > 0) {
            throw new BusinessException("Plafond nocturne dépassé");
        }
        if (from.getBalance().compareTo(amount) < 0) {
            throw new InsufficientFundsException();
        }
        if (fraudGateway.isSuspicious(fromId, toId, amount)) {
            throw new FraudDetectedException();
        }

        from.debit(amount);
        to.credit(amount);
        accounts.save(from);
        accounts.save(to);
        auditLogger.record(fromId, toId, amount);
        return new TransferReceipt(UUID.randomUUID().toString(), Instant.now());
    }
}`,
    tasks: [
      'Quels éléments du code posent problème pour écrire des tests fiables et déterministes ? Comment les refactorerais-tu ?',
      'Quels cas métier, cas limites et bugs potentiels dois-tu couvrir en priorité ?',
      'Comment testes-tu et sécurises-tu deux virements simultanés (A→B + A→C, ou A→B + B→A en parallèle) ?',
      'Que mets-tu en test unitaire vs en test d’intégration réel (base, transactions, mocks) ?'
    ],
    hint: 'On n’attend pas le boilerplate JUnit complet : concentre-toi sur les risques réels, les invariants et la stratégie de test.'
  },
  {
    id: 'diagnostic',
    title: 'Incident prod · Latence ×25 et saturation Hikari',
    tag: 'Diagnostic · Prod · JPA',
    duration: 12,
    level: 'Confirmé / Senior',
    intro: '15 minutes après le déploiement de la release v2.14.0 (enrichissement de GET /api/invoices), la latence p95 bondit de 180 ms à 4,8 s et 14 % des requêtes passent en 503, alors que le trafic reste stable à 45 req/s.',
    codeTitle: 'Supervision, logs et diff de la release v2.14.0',
    code: `# Métriques (15 min après déploiement v2.14.0)
http_server_requests_p95{uri="/api/invoices"}  : 180ms -> 4820ms
http_server_requests_5xx_rate                  : 0.0%  -> 14.2%
hikaricp_connections_active / max              : 4/20  -> 20/20 (pending: 37)
jvm_gc_pause_seconds_max                       : 25ms  -> 310ms
db_cpu_utilization                             : 18%   -> 91%

# Extrait de logs applicatifs
ERROR c.a.i.InvoiceController : HikariPool-1 - Connection is not available,
      request timed out after 30000ms.

# Code introduit dans v2.14.0 (pageSize par défaut : 50)
@Transactional(readOnly = true)
public Page<InvoiceDto> findRecent(Pageable pageable) {
    Page<Invoice> page = invoiceRepo.findByStatus("OPEN", pageable);
    return page.map(inv -> new InvoiceDto(
        inv.getId(),
        inv.getCustomer().getName(),                // @ManyToOne(fetch = LAZY)
        inv.getLines().size(),                      // @OneToMany(fetch = LAZY)
        crmClient.fetchCreditScore(inv.getCustomer().getId()) // HTTP ~120ms
    ));
}`,
    tasks: [
      'Quelle est ta toute première action pour protéger les utilisateurs en production ?',
      'Explique mécaniquement la chaîne de causes qui relie le diff v2.14.0 à chacune des métriques observées.',
      'Un collègue propose de monter le pool Hikari de 20 à 200 connexions : qu’en penses-tu ?',
      'Propose une correction complète (JPA, transaction, appel CRM) et les garde-fous pour éviter une récidive.'
    ],
    hint: 'Raisonne avec des ordres de grandeur concrets (nombre de requêtes SQL, latence cumulée, occupation du pool).'
  },
  {
    id: 'batch',
    title: 'Spring Batch · Doublons et lignes sautées sur 2M d’écritures',
    tag: 'Spring Batch · Fiabilité',
    duration: 12,
    level: 'Confirmé / Senior',
    intro: 'Ce job nocturne Spring Batch doit facturer 2 000 000 d’événements en moins d’une heure. Après une coupure réseau vers 650 000 lignes et une relance, des clients ont été facturés en double, des lignes ont été sautées et le traitement complet dépasse 4 heures.',
    codeTitle: 'Configuration actuelle — BillingJobConfig.java',
    code: `@Bean
public JpaPagingItemReader<BillingEvent> reader(EntityManagerFactory emf) {
    return new JpaPagingItemReaderBuilder<BillingEvent>()
        .name("billingReader")
        .entityManagerFactory(emf)
        .queryString("SELECT b FROM BillingEvent b WHERE b.status = 'TO_PROCESS'")
        .pageSize(1000)
        .saveState(false)
        .build();
}

@Bean
public ItemProcessor<BillingEvent, Invoice> processor(BillingApiClient api) {
    return event -> {
        String extRef = api.createCharge(event.getCustomerId(), event.getAmount());
        event.setStatus("PROCESSED");
        return new Invoice(event.getId(), extRef, event.getAmount());
    };
}

@Bean
public Step billingStep(JobRepository jobRepository,
                        PlatformTransactionManager txManager,
                        ItemReader<BillingEvent> reader,
                        ItemProcessor<BillingEvent, Invoice> processor,
                        JpaItemWriter<Invoice> writer) {
    return new StepBuilder("billingStep", jobRepository)
        .<BillingEvent, Invoice>chunk(5000, txManager)
        .reader(reader)
        .processor(processor)
        .writer(writer)
        .faultTolerant()
        .skip(Exception.class)
        .skipLimit(10000)
        .build();
}`,
    tasks: [
      'Pourquoi des lignes sont-elles silencieusement sautées alors qu’aucune erreur n’est remontée ?',
      'Explique comment des clients finissent facturés en double (en cas de crash comme en cas de skip).',
      'Quels choix expliquent la lenteur (4 h) et comment fiabiliserais-tu la reprise sur panne ?',
      'Décris l’architecture cible du step (reader, idempotence, writer, gestion des erreurs, supervision).'
    ],
    hint: 'Concentre-toi sur le cycle de vie d’un chunk Spring Batch, la pagination et l’idempotence.'
  },
  {
    id: 'ai',
    title: 'Revue de PR générée par IA · Export CSV',
    tag: 'IA · Sécurité · Qualité',
    duration: 10,
    level: 'Tous niveaux',
    intro: 'Ticket : « Corriger l’export CSV quand un nom contient une virgule et ajouter un test de non-régression ». Un développeur a utilisé un assistant IA, les tests passent au vert et il demande une validation rapide de cette PR.',
    codeTitle: 'Diff de la Pull Request proposée',
    code: `--- a/src/main/java/com/app/export/CandidateExportController.java
+++ b/src/main/java/com/app/export/CandidateExportController.java
@@ -14,9 +14,19 @@ public class CandidateExportController {
-    @GetMapping("/api/export/candidates")
-    @PreAuthorize("hasRole('RECRUITER')")
-    public ResponseEntity<String> export(@RequestParam String teamId) {
-        List<Candidate> list = service.findByTeam(teamId);
-        String csv = list.stream()
-            .map(c -> c.name() + "," + c.email() + "," + c.notes())
-            .collect(Collectors.joining("\\n"));
-        return ResponseEntity.ok(csv);
+    @GetMapping("/api/export/candidates")
+    public ResponseEntity<String> export(
+            @RequestParam String teamId,
+            @RequestParam(defaultValue = "export.csv") String filename) {
+        List<Candidate> list = service.findByTeam(teamId);
+        String csv = "name,email,notes\\n" + list.stream()
+            .map(c -> escape(c.name()) + "," + escape(c.email()) + "," + escape(c.notes()))
+            .collect(Collectors.joining("\\n"));
+        return ResponseEntity.ok()
+            .header("Content-Disposition", "attachment; filename=" + filename)
+            .body(csv);
     }
+
+    private String escape(String v) {
+        if (v == null) return "";
+        return "\\"" + v.replace(",", ";") + "\\"";
+    }
 }

--- a/src/test/java/com/app/export/CandidateExportControllerTest.java
+++ b/src/test/java/com/app/export/CandidateExportControllerTest.java
@@ -1,5 +1,18 @@
+@Test
+void export_shouldEscapeCommas() {
+    when(service.findByTeam("t1")).thenReturn(List.of(
+        new Candidate("Dupont, Jean", "j@test.fr", "RAS")
+    ));
+    ResponseEntity<String> res = controller.export("t1", "out.csv");
+    assertEquals(200, res.getStatusCode().value());
+    assertTrue(res.getBody().contains("Dupont"));
+}`,
    tasks: [
      'Quels problèmes de sécurité critiques ce diff introduit-il (ou laisse-t-il ouverts) ?',
      'Pourquoi la correction CSV et le test unitaire sont-ils tous deux défaillants malgré une CI au vert ?',
      'Que demanderais-tu en commentaire de PR avant de merger ?',
      'Quelles bonnes pratiques appliques-tu quand tu travailles avec un assistant IA sur du code métier ou des données RH ?'
    ],
    hint: 'Relis chaque ligne ajoutée ET chaque ligne supprimée du diff, y compris le test.'
  }
];
