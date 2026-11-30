# ADR-007: Human Approval for Production-Impacting AI Remediation

## Status
Accepted

## Context
AI-powered autonomous remediation carries significant risks of unintended consequences, cascading service failures, or data corruption if unconstrained. Fully autonomous production actions without human oversight can destroy reliability rather than protect it.

## Decision
IncidentIQ enforces strict **human-in-the-loop approval gates** for all high-risk remediation actions and code changes:

- AI analysis generates remediation recommendations, risk ratings, blast-radius projections, and expected outcomes.
- High-risk actions (rollbacks, pod restarts, scaling, config modifications, Auto-PR merges) require explicit authorization from an authorized responder or service owner.
- For code fixes (Auto-PR), the platform creates an isolated pull request with regression tests and vulnerability checks; **no automated merging or production deployment is permitted by default**.
- Full audit records capture approver identity, comments, timestamp, and verification health signals post-execution.

## Consequences
- **Positive**: Prevents catastrophic autonomous errors, builds user trust, satisfies enterprise security and compliance standards.
- **Negative**: Remediation speed is bounded by human responder response time during high-risk scenarios.
