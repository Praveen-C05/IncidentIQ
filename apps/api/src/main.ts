import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from '@nestjs/common';
import helmet from '@fastify/helmet';
import { AppModule } from './app.module';
import { ZodValidationPipe } from './common/pipes/zod-validation.pipe';

async function bootstrap() {
  const logger = new Logger('IncidentIQ-API');

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
    })
  );

  // Register Helmet security headers with Swagger UI-compatible CSP
  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: [`'self'`],
        scriptSrc: [`'self'`, `'unsafe-inline'`],
        styleSrc: [`'self'`, `'unsafe-inline'`],
        imgSrc: [`'self'`, 'data:', 'https:'],
        connectSrc: [`'self'`],
      },
    },
  });

  // Register global Zod validation pipe
  app.useGlobalPipes(new ZodValidationPipe());

  // Set global route prefix
  app.setGlobalPrefix('api/v1');

  // Restrict CORS to configured frontend origin
  const frontendOrigin = process.env.FRONTEND_URL || 'http://localhost:3000';

  app.enableCors({
    origin: frontendOrigin,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Swagger / OpenAPI documentation setup
  const config = new DocumentBuilder()
    .setTitle('IncidentIQ API')
    .setDescription('IncidentIQ - AI-native DevOps and SRE Intelligence Platform API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');

  logger.log(`🚀 IncidentIQ API is running on: http://localhost:${port}/api/v1`);
  logger.log(`📚 OpenAPI / Swagger documentation: http://localhost:${port}/docs`);
}

bootstrap();
