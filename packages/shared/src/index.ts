// IncidentIQ Shared Domain Types

export type UserRole =
  | 'ORGANIZATION_OWNER'
  | 'ORGANIZATION_ADMIN'
  | 'SRE_RESPONDER'
  | 'SERVICE_OWNER'
  | 'VIEWER'
  | 'PLATFORM_OPERATOR';

export interface User {
  id: string;
  email: string;
  fullName: string;
  isEmailVerified: boolean;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: 'FREE' | 'STARTER' | 'ENTERPRISE';
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  role: UserRole;
  createdAt: string;
}

export type EnvironmentType = 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION';

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Environment {
  id: string;
  projectId: string;
  name: string;
  type: EnvironmentType;
  slug: string;
  createdAt: string;
}

export type ServiceHealthStatus = 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'UNKNOWN';

export interface Service {
  id: string;
  projectId: string;
  environmentId: string;
  name: string;
  slug: string;
  description?: string;
  healthStatus: ServiceHealthStatus;
  ownerTeamId?: string;
  tier: 1 | 2 | 3;
  repositoryUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceDependency {
  id: string;
  upstreamServiceId: string;
  downstreamServiceId: string;
  dependencyType: 'SYNCHRONOUS_HTTP' | 'GRPC' | 'MESSAGE_QUEUE' | 'DATABASE';
  isCritical: boolean;
}

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'SUPPRESSED' | 'RESOLVED';

export interface AlertRule {
  id: string;
  projectId: string;
  serviceId: string;
  name: string;
  conditionType: 'THRESHOLD' | 'ANOMALY' | 'RATE_OF_CHANGE';
  metricName: string;
  thresholdValue: number;
  comparisonOperator: 'GT' | 'GTE' | 'LT' | 'LTE' | 'EQ';
  evaluationWindowSeconds: number;
  severity: AlertSeverity;
  isEnabled: boolean;
}

export interface AlertInstance {
  id: string;
  alertRuleId: string;
  serviceId: string;
  severity: AlertSeverity;
  status: AlertStatus;
  summary: string;
  details?: Record<string, any>;
  triggeredAt: string;
  resolvedAt?: string;
}

export type IncidentSeverity = 'P0' | 'P1' | 'P2' | 'P3';
export type IncidentStatus =
  | 'DETECTED'
  | 'TRIAGED'
  | 'ACKNOWLEDGED'
  | 'INVESTIGATING'
  | 'MITIGATING'
  | 'RESOLVED'
  | 'POSTMORTEM';

export interface Incident {
  id: string;
  organizationId: string;
  incidentNumber: number; // e.g., INC-1024
  title: string;
  summary?: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  leadResponderId?: string;
  affectedServiceIds: string[];
  primaryServiceId?: string;
  detectedAt: string;
  acknowledgedAt?: string;
  mitigatedAt?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentTimelineEvent {
  id: string;
  incidentId: string;
  actorType: 'USER' | 'AI_AGENT' | 'SYSTEM';
  actorId?: string;
  eventType: 'STATUS_CHANGE' | 'NOTE' | 'EVIDENCE_ATTACHED' | 'RCA_STARTED' | 'REMEDIATION_PROPOSED' | 'REMEDIATION_EXECUTED';
  message: string;
  metadata?: Record<string, any>;
  timestamp: string;
}

export type FindingClassification = 'CONFIRMED_FACT' | 'CORRELATION' | 'HYPOTHESIS';

export interface RcaFinding {
  id: string;
  rcaRunId: string;
  title: string;
  description: string;
  classification: FindingClassification;
  confidenceScore: number; // 0.0 - 1.0
  evidenceCitations: Array<{
    type: 'LOG' | 'METRIC' | 'TRACE' | 'GIT_COMMIT' | 'DEPLOYMENT';
    referenceId: string;
    summary: string;
  }>;
}

export interface RcaRun {
  id: string;
  incidentId: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  modelUsed: string;
  promptVersion: string;
  findings: RcaFinding[];
  recommendedActionIds: string[];
  startedAt: string;
  completedAt?: string;
}

export type RemediationRisk = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type RemediationApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXECUTED' | 'FAILED';

export interface RemediationAction {
  id: string;
  incidentId: string;
  rcaRunId?: string;
  title: string;
  description: string;
  actionType: 'SCALE_SERVICE' | 'RESTART_POD' | 'ROLLBACK_DEPLOYMENT' | 'GITHUB_AUTO_PR' | 'CONFIG_UPDATE';
  parameters: Record<string, any>;
  riskLevel: RemediationRisk;
  requiresApproval: boolean;
  approvalStatus: RemediationApprovalStatus;
  approverId?: string;
  approvalComment?: string;
  estimatedCostUsd?: number;
  recoveryVerified?: boolean;
}

export interface Slo {
  id: string;
  serviceId: string;
  name: string;
  targetPercentage: number; // e.g. 99.9
  windowDays: 7 | 14 | 30 | 90;
  indicatorMetric: 'AVAILABILITY' | 'LATENCY_P99' | 'ERROR_RATE';
  currentAttainmentPercentage: number;
  errorBudgetRemainingPercentage: number;
}
