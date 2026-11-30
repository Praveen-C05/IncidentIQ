import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { IncidentsService } from './incidents.service';

@ApiTags('Incidents & RCA')
@Controller('incidents')
export class IncidentsController {
  constructor(private readonly incidentsService: IncidentsService) {}

  @Get()
  @ApiOperation({ summary: 'List all operational incidents' })
  findAll() {
    return this.incidentsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get incident details by ID' })
  findOne(@Param('id') id: string) {
    return this.incidentsService.findOne(id);
  }

  @Get(':id/timeline')
  @ApiOperation({ summary: 'Get chronological event timeline for incident' })
  getTimeline(@Param('id') id: string) {
    return this.incidentsService.getTimeline(id);
  }

  @Post(':id/rca-runs')
  @ApiOperation({ summary: 'Trigger an AI Root Cause Analysis investigation' })
  triggerRca(@Param('id') id: string) {
    return this.incidentsService.triggerRca(id);
  }

  @Post('remediation-actions/:actionId/approve')
  @ApiOperation({ summary: 'Approve or reject a remediation action' })
  approveRemediation(
    @Param('actionId') actionId: string,
    @Body() body: { decision: 'APPROVE' | 'REJECT'; comment: string }
  ) {
    return this.incidentsService.approveRemediation(actionId, body.decision, body.comment);
  }
}
