import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { TelemetryService } from './telemetry.service';

@ApiTags('Telemetry Ingestion')
@Controller('telemetry')
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  @Post('ingest')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Ingest operational telemetry signals (OTel compatible)' })
  @ApiResponse({ status: 202, description: 'Telemetry accepted for asynchronous processing' })
  ingest(@Body() payload: any) {
    return this.telemetryService.ingest(payload);
  }
}
