import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './env.schema';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
      validate: (config) => {
        const parsed = envSchema.safeParse(config);
        if (!parsed.success) {
          const formatted = parsed.error.flatten().fieldErrors;
          throw new Error(
            `Invalid environment variables:\n${JSON.stringify(formatted, null, 2)}`,
          );
        }
        return parsed.data;
      },
    }),
  ],
})
export class AppConfigModule {}
