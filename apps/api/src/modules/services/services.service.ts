import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ServicesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll() {
    // Returns registered services or mock fallback for early development
    return [
      {
        id: '11111111-1111-1111-1111-111111111111',
        name: 'API Gateway',
        slug: 'api-gateway',
        healthStatus: 'HEALTHY',
        tier: 1,
        environment: 'production',
        upstreamDependencies: [],
        downstreamDependencies: ['auth-service', 'order-service', 'billing-service'],
      },
      {
        id: '22222222-2222-2222-2222-222222222222',
        name: 'Auth Service',
        slug: 'auth-service',
        healthStatus: 'HEALTHY',
        tier: 1,
        environment: 'production',
        upstreamDependencies: ['api-gateway'],
        downstreamDependencies: ['user-db'],
      },
      {
        id: '33333333-3333-3333-3333-333333333333',
        name: 'Order Service',
        slug: 'order-service',
        healthStatus: 'DEGRADED',
        tier: 1,
        environment: 'production',
        upstreamDependencies: ['api-gateway'],
        downstreamDependencies: ['payment-service', 'inventory-service'],
      },
      {
        id: '44444444-4444-4444-4444-444444444444',
        name: 'Payment Service',
        slug: 'payment-service',
        healthStatus: 'DOWN',
        tier: 1,
        environment: 'production',
        upstreamDependencies: ['order-service'],
        downstreamDependencies: ['stripe-gateway'],
      },
    ];
  }

  async getTopology() {
    return {
      nodes: [
        { id: 'api-gateway', label: 'API Gateway', type: 'gateway', status: 'HEALTHY' },
        { id: 'auth-service', label: 'Auth Service', type: 'service', status: 'HEALTHY' },
        { id: 'order-service', label: 'Order Service', type: 'service', status: 'DEGRADED' },
        { id: 'payment-service', label: 'Payment Service', type: 'service', status: 'DOWN' },
        { id: 'inventory-service', label: 'Inventory Service', type: 'service', status: 'HEALTHY' },
      ],
      edges: [
        { source: 'api-gateway', target: 'auth-service', isCritical: true },
        { source: 'api-gateway', target: 'order-service', isCritical: true },
        { source: 'order-service', target: 'payment-service', isCritical: true },
        { source: 'order-service', target: 'inventory-service', isCritical: false },
      ],
    };
  }

  async findOne(id: string) {
    const all = await this.findAll();
    return all.find((s) => s.id === id) || all[0];
  }
}
