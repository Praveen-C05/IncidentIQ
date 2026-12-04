import { Global, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { TenantAuthGuard } from './guards/tenant-auth.guard';

@Global()
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'default',
          ttl: 60_000,
          limit: 10,
        },
      ],
      errorMessage: 'Too many authentication attempts. Please try again later.',
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, TenantAuthGuard, RolesGuard],
  exports: [AuthService, TenantAuthGuard, RolesGuard],
})
export class AuthModule {}
