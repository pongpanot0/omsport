import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { requireTenantContext } from '../../common/tenant/tenant-context';
import type { Env } from '../../config/env.schema';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

@Injectable()
export class UploadsService {
  private readonly s3: S3Client;

  constructor(private readonly config: ConfigService<Env, true>) {
    this.s3 = new S3Client({
      endpoint: this.config.get('S3_ENDPOINT', { infer: true }),
      region: this.config.get('S3_REGION', { infer: true }),
      forcePathStyle: this.config.get('S3_FORCE_PATH_STYLE', { infer: true }),
      credentials: {
        accessKeyId: this.config.get('S3_ACCESS_KEY_ID', { infer: true }) ?? '',
        secretAccessKey:
          this.config.get('S3_SECRET_ACCESS_KEY', { infer: true }) ?? '',
      },
    });
  }

  async uploadProductImage(file: Express.Multer.File) {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Image must be 5 MB or smaller');
    }

    const tenant = requireTenantContext();
    const extension = file.mimetype.split('/')[1] === 'jpeg' ? 'jpg' : file.mimetype.split('/')[1];
    const key = `public/${tenant.organizationId}/products/${randomUUID()}.${extension}`;
    const bucket = this.config.get('S3_BUCKET', { infer: true });

    await this.s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );

    const baseUrl =
      this.config.get('S3_PUBLIC_URL', { infer: true }) ??
      `${this.config.get('S3_ENDPOINT', { infer: true })}/${bucket}`;
    return { key, url: `${baseUrl}/${key}` };
  }
}
