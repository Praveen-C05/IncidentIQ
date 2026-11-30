import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ServicesService } from './services.service';

@ApiTags('Services & Topology')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @ApiOperation({ summary: 'List monitored services' })
  findAll() {
    return this.servicesService.findAll();
  }

  @Get('topology')
  @ApiOperation({ summary: 'Get service dependency topology graph' })
  getTopology() {
    return this.servicesService.getTopology();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get service by ID' })
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(id);
  }
}
