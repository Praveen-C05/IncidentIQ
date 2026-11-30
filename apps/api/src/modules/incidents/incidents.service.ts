import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class IncidentsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll() {
    return [
      {
        id: 'inc-001',
        incidentNumber: 1042,
        title: 'Elevated 504 Gateway Timeouts in Payment Processing Flow',
        severity: 'P0',
        status: 'INVESTIGATING',
        primaryService: 'Payment Service',
        affectedServices: ['Payment Service', 'Order Service', 'API Gateway'],
        detectedAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
        leadResponder: 'Praveen P',
        activeAlertsCount: 4,
        errorBudgetBurnRate: '14.2x',
      },
      {
        id: 'inc-002',
        incidentNumber: 1041,
        title: 'Database Connection Pool Exhaustion on User Read Replica',
        severity: 'P1',
        status: 'MITIGATING',
        primaryService: 'Auth Service',
        affectedServices: ['Auth Service'],
        detectedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        leadResponder: 'SRE On-Call',
        activeAlertsCount: 1,
        errorBudgetBurnRate: '3.1x',
      },
      {
        id: 'inc-003',
        incidentNumber: 1040,
        title: 'Spike in p99 Latency on Recommendation API',
        severity: 'P2',
        status: 'RESOLVED',
        primaryService: 'Recommendation Service',
        affectedServices: ['Recommendation Service'],
        detectedAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
        resolvedAt: new Date(Date.now() - 22 * 3600 * 1000).toISOString(),
        leadResponder: 'Service Owner',
        activeAlertsCount: 0,
        errorBudgetBurnRate: '0.0x',
      },
    ];
  }

  async findOne(id: string) {
    const list = await this.findAll();
    const item = list.find((i) => i.id === id);
    if (!item) {
      return list[0];
    }
    return item;
  }

  async getTimeline(id: string) {
    return [
      {
        id: 'evt-1',
        timestamp: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
        actorType: 'SYSTEM',
        eventType: 'ALERT_TRIGGERED',
        message: 'Alert Rule "HTTP 5xx Rate > 5%" triggered on Payment Service (p99 latency 3200ms)',
      },
      {
        id: 'evt-2',
        timestamp: new Date(Date.now() - 24 * 60 * 1000).toISOString(),
        actorType: 'SYSTEM',
        eventType: 'CORRELATION_ENGINE',
        message: 'Incident correlated across 3 services: Payment Service, Order Service, API Gateway',
      },
      {
        id: 'evt-3',
        timestamp: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
        actorType: 'AI_AGENT',
        eventType: 'RCA_FINDING',
        message: 'AI RCA Engine identified deployment commit "feat(payment): upgrade stripe client SDK v12" 8 minutes prior to outage.',
      },
      {
        id: 'evt-4',
        timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
        actorType: 'AI_AGENT',
        eventType: 'REMEDIATION_PROPOSED',
        message: 'Proposed Remediation: Rollback deployment to v2.4.1 (Risk: HIGH, Requires Approval)',
      },
    ];
  }

  async triggerRca(id: string) {
    return {
      incidentId: id,
      rcaRunId: `rca-${Date.now()}`,
      status: 'COMPLETED',
      startedAt: new Date().toISOString(),
      findings: [
        {
          id: 'f-1',
          title: 'Connection timeout due to incompatible HTTP connection pool settings in Stripe SDK v12',
          classification: 'CONFIRMED_FACT',
          confidenceScore: 0.94,
          evidenceCitations: [
            { type: 'GIT_COMMIT', referenceId: 'git-a48b92', summary: 'Deployment merged commit a48b928 at 12:12 UTC' },
            { type: 'LOG', referenceId: 'log-err-504', summary: 'EHOSTUNREACH socket hang up on stripe client worker pool' },
            { type: 'METRIC', referenceId: 'metric-tcp-active', summary: 'TCP connection count spiked from 45 to 2048' },
          ],
        },
      ],
      recommendedActions: [
        {
          id: 'act-001',
          title: 'Rollback Payment Service deployment to v2.4.1',
          description: 'Revert Kubernetes deployment image from payment:v2.4.2 to payment:v2.4.1 to immediately restore stable client SDK.',
          actionType: 'ROLLBACK_DEPLOYMENT',
          riskLevel: 'HIGH',
          requiresApproval: true,
          approvalStatus: 'PENDING',
          estimatedRecoveryTime: '2 minutes',
        },
        {
          id: 'act-002',
          title: 'Generate GitHub Auto-PR to fix connection pool keep-alive configuration',
          description: 'Generates patch and regression test for maxSockets and keepAlive options in payment client configuration.',
          actionType: 'GITHUB_AUTO_PR',
          riskLevel: 'LOW',
          requiresApproval: false,
          approvalStatus: 'APPROVED',
          estimatedRecoveryTime: 'N/A (Code fix)',
        },
      ],
    };
  }

  async approveRemediation(actionId: string, decision: 'APPROVE' | 'REJECT', comment: string) {
    return {
      actionId,
      decision,
      comment,
      status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      approvedBy: 'Praveen P (Organization Owner)',
      timestamp: new Date().toISOString(),
      executionQueued: decision === 'APPROVE',
    };
  }
}
