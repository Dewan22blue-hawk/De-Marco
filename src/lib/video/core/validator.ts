import {
  extractDeralyAssetRefs,
  motionVideoSchema,
  type MotionVideoDocument,
} from '@/schemas/motion-video';

export interface VideoValidationIssue {
  path: string;
  message: string;
}

export interface VideoValidationResult {
  valid: boolean;
  data?: MotionVideoDocument;
  errors: VideoValidationIssue[];
  warnings: string[];
  referencedAssets: string[];
}

function formatPath(path: PropertyKey[]): string {
  if (!path.length) return 'root';
  return path
    .map((segment, idx) =>
      typeof segment === 'number'
        ? `[${segment}]`
        : idx === 0
          ? String(segment)
          : `.${String(segment)}`
    )
    .join('');
}

/**
 * Validates raw parsed JSON against Deraly Motion Video Schema v1.0.
 */
export function validateVideoDocument(raw: unknown): VideoValidationResult {
  const result = motionVideoSchema.safeParse(raw);

  if (!result.success) {
    const errors: VideoValidationIssue[] = result.error.issues.map((issue) => ({
      path: formatPath(issue.path),
      message: issue.message,
    }));
    return {
      valid: false,
      errors,
      warnings: [],
      referencedAssets: [],
    };
  }

  const data = result.data;
  const warnings: string[] = [];

  const totalSec = data.scenes.reduce((sum, s) => sum + s.duration, 0);
  if (totalSec > 120) {
    warnings.push(
      `Total durasi video ${totalSec.toFixed(1)} detik (>2 menit). Rendering di browser bisa memakan waktu lebih lama.`
    );
  }
  if (data.config.width > 1080 && data.config.height > 1920) {
    warnings.push(
      `Resolusi ${data.config.width}×${data.config.height} melebihi Full HD — pertimbangkan mode 540p/720p saat uji coba.`
    );
  }

  return {
    valid: true,
    data,
    errors: [],
    warnings,
    referencedAssets: extractDeralyAssetRefs(data),
  };
}
