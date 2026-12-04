import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { ZodTypeAny } from 'zod';

export interface ZodDtoStatic {
  zodSchema: ZodTypeAny;
}

/**
 * Wraps a Zod schema into a DTO class compatible with NestJS metadata reflection.
 */
export function createZodDto<TSchema extends ZodTypeAny>(schema: TSchema) {
  abstract class AugmentedZodDto {
    public static readonly zodSchema = schema;
  }

  return AugmentedZodDto as unknown as {
    new (): TSchema['_output'];
    readonly zodSchema: TSchema;
  };
}

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata) {
    const metatype = metadata.metatype as Partial<ZodDtoStatic> | undefined;
    const schema = metatype?.zodSchema;

    if (!schema) {
      return value;
    }

    const result = schema.safeParse(value);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));

      throw new BadRequestException({
        statusCode: 400,
        message: 'Validation failed',
        errors,
      });
    }

    return result.data;
  }
}
