# GrievAI Prototype Completion & Alignment — Implementation Checklist

- [x] **Phase 1 — SLA and Priority Management**
  - Centralized authoritative SLA configuration (`AUTHORITATIVE_SLA_CONFIG` in `backend/app/rules/sla.py`: Critical `12h`, High `24h`, Medium `48h`, Low `120h` resolution deadlines; `2h / 6h / 12h / 24h` proposed response targets).
  - Exposed `/api/v1/grievances/sla-policy` and updated `seed.py`, `conftest.py`, `mockData.ts`, `StudentDashboard.tsx`, and `AdminSLA.tsx` to remove conflicting `96h` / `48-72h` deadlines and distinguish resolution deadlines vs proposed response targets.
  - Integrated MCDM scoring (`evaluate_deterministic_mcdm` -> `score_priority`: `P = 0.30S + 0.25U + 0.20I + 0.25R` with `R* >= 0.90` critical override) into initial grievance intake and offline fallback while preserving high-impact/low-confidence officer review.
  - Migrated local DB (`20261222_01_align_low_sla_120h`) and verified with `pytest` (`31 passed` targeted Phase 1 suite) and frontend `lint` / `typecheck` / `vitest` (`10 passed`).
- [ ] **Phase 2 — Tamper-Evident Audit Logging**
- [ ] **Phase 3 — Administrative Analytics**
- [ ] **Phase 4 — Multilingual AI and Priority Improvements**
- [ ] **Phase 5 — Duplicate Detection and Complaint Clustering**
- [ ] **Phase 6 — Reproducible Research Experiments (A–E)**
- [ ] **Phase 7 — Real-Time Triage Interface**
- [ ] **Phase 8 — PostgreSQL and pgvector Verification**
- [ ] **Phase 9 — Full Testing & Quality Assurance**
- [ ] **Phase 10 — Final Documentation**
