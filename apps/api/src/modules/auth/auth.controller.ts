import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';
import type { AuthContext } from './auth.types';
import { CurrentAuth } from './decorators/current-auth.decorator';
import { TenantAuthGuard } from './guards/tenant-auth.guard';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Register a new user and initial organization as owner',
  })
  @ApiCreatedResponse({
    description: 'User and initial organization created; returns access token',
  })
  @ApiConflictResponse({
    description: 'An account with this email already exists',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many authentication attempts',
  })
  register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Authenticate credentials and issue organization-scoped JWT',
  })
  @ApiOkResponse({
    description:
      'Authenticated successfully or returned organization selection prompt',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  @ApiForbiddenResponse({
    description: 'User is not a member of the requested organization',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many authentication attempts',
  })
  login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Get('me')
  @UseGuards(TenantAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get authenticated user and active organization context',
  })
  @ApiOkResponse({
    description: 'Authenticated user and active organization returned',
  })
  @ApiUnauthorizedResponse({
    description: 'Missing, invalid, or expired authentication token',
  })
  @ApiForbiddenResponse({
    description: 'Organization membership is missing or inactive',
  })
  me(@CurrentAuth() auth: AuthContext) {
    return this.authService.getMe(auth);
  }
}
