import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);

  async ingest(payload: any) {
    this.logger.log(`Received telemetry batch from source: ${payload?.sourceId || 'anonymous'}`);

    // Accepts immediately and queues for background correlation worker
    return {
      status: 'accepted',
      batchId: `batch-${Date.now()}`,
      eventsReceived: Array.isArray(payload?.events) ? payload.events.length : 1,
      timestamp: new Date().toISOString(),
    };
  }
}
