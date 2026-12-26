import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger, ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const logger: Logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    exposedHeaders: ['Content-Disposition'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');

  logger.log(`------------------------------------------------------------------------`);
  logger.log(`------------------- SERVIDOR INICIADO CON ÉXITO -------------------`);
  logger.log(`------------------------------------------------------------------------`);
  logger.log(`- Port: ${port}`);
  logger.log(`- CORS origins: ${corsOrigins.join(', ')}`);
  logger.log(`- Healthcheck: /health`);
  logger.log(`- By: Freddy Alejandro Fernández Tovar`);
}
bootstrap();
