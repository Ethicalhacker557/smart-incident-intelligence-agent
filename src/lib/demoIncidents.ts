import type { FixOutcome, IncidentStatus, ResolutionOutcome, RootCauseConfidence, SeverityLevel } from '../types/incident';

export interface DemoFixSeed {
  title: string;
  description: string;
  commandOrCode: string;
  outcome: FixOutcome;
  notes: string;
  isAiRecommended: boolean;
  historicalWarning: string;
}

export interface DemoIncidentSeed {
  incidentCode: string;
  title: string;
  errorLog: string;
  normalizedSignature: string;
  techStack: string;
  environment: string;
  errorCategory: string;
  severity: SeverityLevel;
  status: IncidentStatus;
  aiSummary: string;
  probableRootCause: string;
  rootCauseConfidence: RootCauseConfidence;
  technicalExplanation: string;
  finalRootCause: string;
  resolutionOutcome: ResolutionOutcome;
  resolutionNotes: string;
  resolutionMinutes: number;
  recurrenceCount: number;
  keywords: string[];
  errorPatterns: string[];
  troubleshootingSteps: string[];
  preventionRecommendations: string[];
  daysAgo: number;
  fixes: DemoFixSeed[];
}

export const DEMO_INCIDENTS: DemoIncidentSeed[] = [
  {
    incidentCode: 'INC-1001',
    title: 'Java NullPointerException in OrderPricingService.calculateDiscount',
    errorLog: `2026-12-10T09:14:22.410Z ERROR [http-nio-8080-exec-14] c.a.c.pricing.OrderPricingService : Unhandled exception calculating cart total
java.lang.NullPointerException: Cannot invoke "com.acme.commerce.model.LoyaltyTier.getDiscountPercent()" because the return value of "com.acme.commerce.model.Customer.getLoyaltyTier()" is null
\tat com.acme.commerce.pricing.OrderPricingService.calculateDiscount(OrderPricingService.java:142)
\tat com.acme.commerce.pricing.OrderPricingService.priceCart(OrderPricingService.java:89)
\tat com.acme.commerce.api.CheckoutController.previewTotals(CheckoutController.java:54)`,
    normalizedSignature: 'java.lang.NullPointerException Customer.getLoyaltyTier() is null at OrderPricingService.calculateDiscount',
    techStack: 'Java / Spring Boot',
    environment: 'Production · us-east-1 · EKS',
    errorCategory: 'Null Reference',
    severity: 'high',
    status: 'resolved',
    aiSummary: 'Checkout price calculation threw a NullPointerException when reading loyalty tier discount percentages for guest or newly migrated customer records.',
    probableRootCause: 'Customer.getLoyaltyTier() likely returns null for accounts without an initialized loyalty profile, and OrderPricingService dereferences it without a null check.',
    rootCauseConfidence: 'high',
    technicalExplanation: 'At OrderPricingService.java:142, calculateDiscount invokes getDiscountPercent() directly on the LoyaltyTier object returned by Customer.getLoyaltyTier(). Newly registered SSO customers lacked a default LoyaltyTier row.',
    finalRootCause: 'Verified: SSO-registered users lacked a default LoyaltyTier mapping, causing Customer.getLoyaltyTier() to return null during checkout preview.',
    resolutionOutcome: 'resolved',
    resolutionNotes: 'Added Optional.ofNullable guard with ZERO_DISCOUNT fallback and backfilled default tier for SSO users.',
    resolutionMinutes: 38,
    recurrenceCount: 1,
    keywords: ['NullPointerException', 'OrderPricingService', 'LoyaltyTier', 'Java', 'Spring Boot', 'getLoyaltyTier'],
    errorPatterns: ['java.lang.NullPointerException', 'Cannot invoke ... because the return value is null'],
    troubleshootingSteps: [
      'Inspect OrderPricingService.java line 142 for unguarded object chaining.',
      'Query customer_profiles where loyalty_tier_id IS NULL.',
      'Verify checkout preview behavior with a fresh guest/SSO account.',
    ],
    preventionRecommendations: [
      'Return Optional<LoyaltyTier> from domain getters or enforce NOT NULL default tier in DB.',
      'Add unit tests covering null LoyaltyTier in OrderPricingService.',
    ],
    daysAgo: 8,
    fixes: [
      {
        title: 'Guard LoyaltyTier with Optional fallback to 0% discount',
        description: 'Wrap customer.getLoyaltyTier() in Optional.ofNullable and default to LoyaltyTier.STANDARD.',
        commandOrCode: 'BigDecimal rate = Optional.ofNullable(customer.getLoyaltyTier()).map(LoyaltyTier::getDiscountPercent).orElse(BigDecimal.ZERO);',
        outcome: 'successful',
        notes: 'Deployed to prod-us-east-1; 500 errors dropped to 0 immediately.',
        isAiRecommended: true,
        historicalWarning: '',
      },
      {
        title: 'Flush and warm Redis customer profile cache',
        description: 'Invalidate stale customer cache entries hoping hydrated objects would contain LoyaltyTier.',
        commandOrCode: 'redis-cli --scan --pattern "cust:*" | xargs redis-cli del',
        outcome: 'failed',
        notes: 'Did not resolve the issue because the underlying database rows had NULL loyalty_tier_id.',
        isAiRecommended: true,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1002',
    title: 'MySQL Access Denied for Analytics Worker Service Account',
    errorLog: `2026-12-12T04:02:11.119Z ERROR [analytics-etl] pymysql.err.OperationalError: (1045, "Access denied for user 'etl_worker'@'10.42.19.88' (using password: YES)")
  File "/app/jobs/daily_rollup.py", line 47, in connect_warehouse
    conn = pymysql.connect(host=DB_HOST, user=DB_USER, password=DB_PASS, database="orders_dw")
pymysql.err.OperationalError: (1045, "Access denied for user 'etl_worker'@'10.42.19.88'")`,
    normalizedSignature: 'pymysql.err.OperationalError 1045 Access denied for user using password YES',
    techStack: 'MySQL / Python',
    environment: 'Production · eu-west-1 · Batch Cron',
    errorCategory: 'Database Auth',
    severity: 'critical',
    status: 'resolved',
    aiSummary: 'Nightly analytics ETL job failed immediately on database handshake with MySQL error 1045 (Access Denied).',
    probableRootCause: 'Credentials mounted in the batch job environment likely drifted from the rotated password in MySQL or host allowlist mismatch.',
    rootCauseConfidence: 'high',
    technicalExplanation: 'Automated secret rotation updated the MySQL password for etl_worker at 03:00 UTC, but the Kubernetes CronJob pod template read a cached secret mount without triggering a secret-sync reload.',
    finalRootCause: 'Confirmed: Secret rotation updated RDS credentials while CronJob consumed a stale Kubernetes Secret snapshot.',
    resolutionOutcome: 'resolved',
    resolutionNotes: 'Synced ExternalSecret from Secrets Manager and re-triggered the failed rollup job.',
    resolutionMinutes: 24,
    recurrenceCount: 1,
    keywords: ['MySQL', '1045', 'Access denied', 'OperationalError', 'pymysql', 'credentials', 'rotation'],
    errorPatterns: ['OperationalError: (1045', 'Access denied for user ... (using password: YES)'],
    troubleshootingSteps: [
      'Compare secret version in Secrets Manager against pod env vars.',
      'Check mysql.user host grant for the pod CIDR.',
      'Test direct connection from an ephemeral debug pod using current secret.',
    ],
    preventionRecommendations: [
      'Enable Reloader or ExternalSecrets refreshInterval <= 5m on CronJob secrets.',
      'Emit pre-flight auth check alert prior to scheduled batch window.',
    ],
    daysAgo: 6,
    fixes: [
      {
        title: 'Force ExternalSecret synchronization and re-run ETL job',
        description: 'Annotate ExternalSecret to pull rotated MySQL password and restart batch job.',
        commandOrCode: 'kubectl annotate externalsecret mysql-etl-creds force-sync=$(date +%s) --overwrite',
        outcome: 'successful',
        notes: 'ETL job reconnected and completed in 6 minutes.',
        isAiRecommended: true,
        historicalWarning: '',
      },
      {
        title: 'Restart CronJob pod without refreshing Secret',
        description: 'Delete failed pod to force reschedule.',
        commandOrCode: 'kubectl delete job daily-rollup-28901',
        outcome: 'failed',
        notes: 'New pod mounted the same stale secret and failed with 1045 again.',
        isAiRecommended: false,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1003',
    title: 'API Request Timeout Calling Payments Gateway (/v2/authorize)',
    errorLog: `2026-12-13T16:45:09.882Z WARN  [checkout-api] upstream request timeout after 5000ms: POST https://payments-gw.internal/v2/authorize
2026-12-13T16:45:09.884Z ERROR [checkout-api] AxiosError: timeout of 5000ms exceeded (ECONNABORTED)
    at RedirectableRequest.handleRequestTimeout (/srv/app/dist/http/client.js:218:19)
    upstreamLatencyMs=5003 retryAttempt=3 circuitBreakerState=HALF_OPEN`,
    normalizedSignature: 'AxiosError timeout exceeded ECONNABORTED POST payments-gw /v2/authorize',
    techStack: 'Node.js / TypeScript',
    environment: 'Production · us-east-1 · API Gateway',
    errorCategory: 'Network Timeout',
    severity: 'critical',
    status: 'recurring',
    aiSummary: 'Checkout API exceeded its 5000ms upstream timeout calling the internal payments authorization gateway during peak traffic.',
    probableRootCause: 'Downstream payments gateway connection pool saturation or synchronous retry amplification likely stalled socket responses beyond 5 seconds.',
    rootCauseConfidence: 'medium',
    technicalExplanation: 'Three immediate synchronous retries multiplied concurrent in-flight requests to payments-gw during a brief latency spike, exhausting HTTP keep-alive sockets.',
    finalRootCause: 'Confirmed: Tight 5s timeout combined with aggressive unjittered retries amplified tail latency and stalled keep-alive sockets.',
    resolutionOutcome: 'resolved',
    resolutionNotes: 'Enabled circuit breaker fast-fail with jittered exponential backoff and tuned HTTP agent maxSockets.',
    resolutionMinutes: 52,
    recurrenceCount: 3,
    keywords: ['timeout', 'ECONNABORTED', 'AxiosError', '504', 'payments', 'retry', 'keep-alive'],
    errorPatterns: ['timeout of 5000ms exceeded', 'ECONNABORTED', 'circuitBreakerState=HALF_OPEN'],
    troubleshootingSteps: [
      'Check downstream payments-gw p99 latency and CPU saturation.',
      'Audit HTTP keep-alive agent socket queue depth.',
      'Verify retry policy includes jitter and circuit breaker open threshold.',
    ],
    preventionRecommendations: [
      'Enforce jittered exponential backoff and max 1 retry for non-idempotent-safe paths.',
      'Add synthetic latency SLO alerting at p95 > 2500ms.',
    ],
    daysAgo: 5,
    fixes: [
      {
        title: 'Increase upstream timeout & configure bounded HTTP keep-alive + jittered backoff',
        description: 'Set timeout to 8500ms, cap retries to 1 with jitter, and configure http.Agent keepAlive.',
        commandOrCode: 'const agent = new https.Agent({ keepAlive: true, maxSockets: 128, timeout: 8500 });',
        outcome: 'successful',
        notes: 'Stabilized p99 checkout latency and cleared timeout cascade.',
        isAiRecommended: true,
        historicalWarning: '',
      },
      {
        title: 'Increase synchronous retry attempts from 3 to 5',
        description: 'Attempted to recover transient timeouts by retrying more aggressively.',
        commandOrCode: 'RETRY_MAX_ATTEMPTS=5 RETRY_DELAY_MS=100',
        outcome: 'failed',
        notes: 'Worsened the outage by tripling downstream load on the payment gateway.',
        isAiRecommended: false,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1004',
    title: 'Python ModuleNotFoundError for pydantic_core in Container Deploy',
    errorLog: `2026-12-14T11:20:04.012Z CRITICAL [uvicorn] Traceback (most recent call last):
  File "/app/main.py", line 4, in <module>
    from pydantic import BaseModel, Field
  File "/usr/local/lib/python3.12/site-packages/pydantic/__init__.py", line 3, in <module>
    import pydantic_core
ModuleNotFoundError: No module named 'pydantic_core._pydantic_core'`,
    normalizedSignature: 'ModuleNotFoundError No module named pydantic_core._pydantic_core',
    techStack: 'Python / FastAPI',
    environment: 'Staging · linux/amd64 · Docker',
    errorCategory: 'Dependency Resolution',
    severity: 'high',
    status: 'resolved',
    aiSummary: 'FastAPI container failed to boot because the compiled binary extension pydantic_core._pydantic_core was missing for the target container architecture.',
    probableRootCause: 'Native wheel was likely built or copied from an incompatible host architecture (e.g., arm64 macOS into amd64 Linux image).',
    rootCauseConfidence: 'high',
    technicalExplanation: 'CI cached a virtual environment built on an ARM64 runner and copied site-packages into an x86_64 production Docker stage, leaving the C/Rust .so binary mismatched.',
    finalRootCause: 'Confirmed: Multi-arch CI cache leaked arm64 compiled wheels into an amd64 container build.',
    resolutionOutcome: 'resolved',
    resolutionNotes: 'Installed dependencies inside the target Docker stage with --no-cache-dir and pinned platform wheel.',
    resolutionMinutes: 19,
    recurrenceCount: 1,
    keywords: ['ModuleNotFoundError', 'pydantic_core', 'Python', 'FastAPI', 'Docker', 'wheel', 'architecture'],
    errorPatterns: ['ModuleNotFoundError: No module named', 'pydantic_core._pydantic_core'],
    troubleshootingSteps: [
      'Inspect site-packages/pydantic_core/*.so filenames and architecture.',
      'Check Dockerfile COPY directives for host virtualenv leakage.',
      'Rebuild image cleanly using --no-cache.',
    ],
    preventionRecommendations: [
      'Add .venv to .dockerignore so local virtualenvs never enter Docker build context.',
      'Run python -c "import app.main" smoke test in CI build stage.',
    ],
    daysAgo: 4,
    fixes: [
      {
        title: 'Add .venv to .dockerignore and rebuild wheels inside Linux target stage',
        description: 'Ensure pip install runs natively inside the target container architecture without host cache.',
        commandOrCode: 'pip install --no-cache-dir --force-reinstall pydantic pydantic-core',
        outcome: 'successful',
        notes: 'Service booted cleanly across all staging replicas.',
        isAiRecommended: true,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1005',
    title: 'React Rendering Crash: Cannot Read Properties of Undefined (map)',
    errorLog: `2026-12-15T14:09:51.300Z ERROR [browser-telemetry] React ErrorBoundary caught render crash in <MetricsPanel />
TypeError: Cannot read properties of undefined (reading 'map')
    at TelemetrySeriesList (https://app.acme.io/assets/MetricsPanel-8d2f91.js:1:4821)
    at renderWithHooks (react-dom.production.min.js:167:13721)
ComponentStack: <TelemetrySeriesList> <MetricsPanel> <DashboardView>`,
    normalizedSignature: 'TypeError Cannot read properties of undefined reading map in MetricsPanel',
    techStack: 'React / TypeScript',
    environment: 'Production · Web Client v4.12.0',
    errorCategory: 'UI Runtime',
    severity: 'medium',
    status: 'resolved',
    aiSummary: 'The MetricsPanel component crashed during initial render when an empty telemetry response omitted the series array.',
    probableRootCause: 'API payload omitted the expected array field for new workspaces, and TelemetrySeriesList called .map() without a fallback.',
    rootCauseConfidence: 'high',
    technicalExplanation: 'When a workspace had zero active metrics, the backend serialized series as undefined rather than [], causing TelemetrySeriesList to throw during initial render.',
    finalRootCause: 'Confirmed: Missing defensive array fallback on series prop when backend omitted empty arrays.',
    resolutionOutcome: 'resolved',
    resolutionNotes: 'Added Array.isArray guard in TelemetrySeriesList and normalized API response DTO.',
    resolutionMinutes: 27,
    recurrenceCount: 1,
    keywords: ['React', 'TypeError', 'undefined', 'map', 'ErrorBoundary', 'MetricsPanel'],
    errorPatterns: ["Cannot read properties of undefined (reading 'map')", 'React ErrorBoundary caught'],
    troubleshootingSteps: [
      'Inspect /api/metrics response JSON for empty workspace.',
      'Check TelemetrySeriesList props default values.',
      'Verify ErrorBoundary fallback UI renders gracefully.',
    ],
    preventionRecommendations: [
      'Validate API DTOs with Zod or normalize arrays at fetch boundary.',
      'Add component unit test with empty/undefined API responses.',
    ],
    daysAgo: 3,
    fixes: [
      {
        title: 'Normalize series array with Array.isArray guard before mapping',
        description: 'Default missing series field to [] in fetch mapper and component.',
        commandOrCode: 'const safeSeries = Array.isArray(data?.series) ? data.series : [];',
        outcome: 'successful',
        notes: 'Zero client render exceptions recorded in 48 hours.',
        isAiRecommended: true,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1006',
    title: 'Database Connection Pool Exhausted (HikariPool-1 Timeout)',
    errorLog: `2026-12-16T18:32:44.901Z ERROR [billing-svc] o.h.e.jdbc.spi.SqlExceptionHelper : HikariPool-1 - Connection is not available, request timed out after 30000ms.
java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms.
\tat com.zaxxer.hikari.pool.HikariPool.createTimeoutException(HikariPool.java:696)
ActiveConnections=20 IdleConnections=0 WaitingThreads=47`,
    normalizedSignature: 'SQLTransientConnectionException HikariPool-1 Connection is not available timed out after 30000ms',
    techStack: 'Java / Spring Boot',
    environment: 'Production · us-east-1 · Billing Service',
    errorCategory: 'Connection Pool',
    severity: 'critical',
    status: 'recurring',
    aiSummary: 'Billing service ran out of database connections in HikariPool-1 (20 active, 0 idle, 47 threads queued) leading to 30-second timeouts.',
    probableRootCause: 'Long-running unindexed queries or leaked JDBC connections held inside external HTTP call transactions likely exhausted all 20 pool slots.',
    rootCauseConfidence: 'high',
    technicalExplanation: 'HikariPool metrics show 20/20 connections pinned simultaneously. An invoice sync method held @Transactional open while making a slow external webhook call.',
    finalRootCause: 'Confirmed: @Transactional wrapped an outbound webhook call, pinning DB connections for up to 30s per request.',
    resolutionOutcome: 'partially_resolved',
    resolutionNotes: 'Separated webhook call outside @Transactional; monitoring under peak invoice batch.',
    resolutionMinutes: 64,
    recurrenceCount: 3,
    keywords: ['HikariPool', 'Connection is not available', 'SQLTransientConnectionException', 'database', 'timeout', 'pool'],
    errorPatterns: ['HikariPool-1 - Connection is not available', 'ActiveConnections=20 IdleConnections=0'],
    troubleshootingSteps: [
      'Enable Hikari leakDetectionThreshold=5000ms to capture stack traces of pinned connections.',
      'Query pg_stat_activity / information_schema.processlist for idle-in-transaction sessions.',
      'Audit @Transactional methods for external network I/O.',
    ],
    preventionRecommendations: [
      'Never perform outbound HTTP calls inside database transaction boundaries.',
      'Alert when HikariPool pending threads > 5 for 60 seconds.',
    ],
    daysAgo: 2,
    fixes: [
      {
        title: 'Move outbound webhook call outside @Transactional boundary',
        description: 'Commit invoice state first, then dispatch webhook asynchronously via queue.',
        commandOrCode: '@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)',
        outcome: 'successful',
        notes: 'Active connections dropped from 20 to 3 idle-healthy.',
        isAiRecommended: true,
        historicalWarning: '',
      },
      {
        title: 'Double Hikari maximumPoolSize from 20 to 60',
        description: 'Increase pool size per service pod without fixing transaction hold time.',
        commandOrCode: 'spring.datasource.hikari.maximum-pool-size=60',
        outcome: 'failed',
        notes: 'Exhausted PostgreSQL max_connections across 12 pods and worsened DB lock contention.',
        isAiRecommended: true,
        historicalWarning: '',
      },
    ],
  },
  {
    incidentCode: 'INC-1007',
    title: 'Database Connection Timeout in Nightly Invoice Batch Worker',
    errorLog: `2026-12-17T22:11:08.504Z ERROR [invoice-worker] java.sql.SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out after 30000ms.
ActiveConnections=20 IdleConnections=0 WaitingThreads=31
Caused by: org.postgresql.util.PSQLException: Connection to db-prod-01.internal:5432 refused or timed out`,
    normalizedSignature: 'SQLTransientConnectionException HikariPool-1 Connection is not available timed out after 30000ms',
    techStack: 'Java / Spring Boot',
    environment: 'Production · us-east-1 · Invoice Worker',
    errorCategory: 'Connection Pool',
    severity: 'critical',
    status: 'recurring',
    aiSummary: 'Nightly invoice batch worker experienced HikariPool-1 connection starvation matching the prior billing service pool exhaustion signature.',
    probableRootCause: 'Likely caused by parallel batch threads holding database connections concurrently or missing leak detection during batch retries.',
    rootCauseConfidence: 'medium',
    technicalExplanation: 'Same HikariPool-1 signature as INC-1006: all 20 connections occupied with 31 waiting threads.',
    finalRootCause: '',
    resolutionOutcome: 'pending',
    resolutionNotes: '',
    resolutionMinutes: 0,
    recurrenceCount: 4,
    keywords: ['HikariPool', 'Connection is not available', 'SQLTransientConnectionException', 'database', 'timeout', 'batch'],
    errorPatterns: ['HikariPool-1 - Connection is not available', 'ActiveConnections=20 IdleConnections=0'],
    troubleshootingSteps: [
      'Inspect pg_stat_activity for long-running batch locks.',
      'Enable Hikari leakDetectionThreshold=5000ms.',
      'Compare against INC-1006 historical root cause.',
    ],
    preventionRecommendations: [
      'Cap batch worker concurrency below DB pool size.',
      'Apply statement_timeout at the DB role level.',
    ],
    daysAgo: 1,
    fixes: [
      {
        title: 'Enable Hikari leakDetectionThreshold and bound batch worker concurrency',
        description: 'Limit Spring @Async executor to 8 threads and log connections held > 5s.',
        commandOrCode: 'spring.datasource.hikari.leak-detection-threshold=5000',
        outcome: 'not_tested',
        notes: '',
        isAiRecommended: true,
        historicalWarning: '',
      },
      {
        title: 'Double Hikari maximumPoolSize from 20 to 60',
        description: 'Increase pool limit per worker instance.',
        commandOrCode: 'spring.datasource.hikari.maximum-pool-size=60',
        outcome: 'not_tested',
        notes: '',
        isAiRecommended: true,
        historicalWarning: 'Warning: This fix was attempted in a previous similar incident (INC-1006) and did not resolve the problem. Evidence: "Exhausted PostgreSQL max_connections across 12 pods and worsened DB lock contention."',
      },
    ],
  },
];
