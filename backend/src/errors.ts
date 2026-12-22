export interface FieldError {
  code: string;
  message: string;
}

export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    fields: Record<string, FieldError>;
    requestId: string;
    currentVersion: number | null;
    currentEntity?: Record<string, unknown>;
  };
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fields: Record<string, FieldError>;
  public readonly currentVersion: number | null;
  public readonly currentEntity?: Record<string, unknown>;

  constructor(options: {
    statusCode: number;
    code: string;
    message: string;
    fields?: Record<string, FieldError>;
    currentVersion?: number | null;
    currentEntity?: Record<string, unknown>;
  }) {
    super(options.message);
    this.name = 'AppError';
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.fields = options.fields ?? {};
    this.currentVersion = options.currentVersion ?? null;
    this.currentEntity = options.currentEntity;
  }
}

export function badRequest(message = 'Dữ liệu yêu cầu không hợp lệ.'): AppError {
  return new AppError({ statusCode: 400, code: 'BAD_REQUEST', message });
}

export function unauthorized(
  code = 'UNAUTHENTICATED',
  message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'
): AppError {
  return new AppError({ statusCode: 401, code, message });
}

export function forbidden(message = 'Bạn không có quyền thực hiện thao tác này.'): AppError {
  return new AppError({ statusCode: 403, code: 'FORBIDDEN', message });
}

export function notFound(
  code = 'NOT_FOUND',
  message = 'Không tìm thấy tài nguyên yêu cầu.'
): AppError {
  return new AppError({ statusCode: 404, code, message });
}

export function conflict(
  code: string,
  message: string,
  extra?: { currentVersion?: number | null; currentEntity?: Record<string, unknown> }
): AppError {
  return new AppError({
    statusCode: 409,
    code,
    message,
    currentVersion: extra?.currentVersion ?? null,
    currentEntity: extra?.currentEntity,
  });
}

export function gone(code: string, message: string): AppError {
  return new AppError({ statusCode: 410, code, message });
}

export function validationError(
  fields: Record<string, FieldError>,
  message = 'Dữ liệu gửi lên chưa hợp lệ.'
): AppError {
  return new AppError({
    statusCode: 422,
    code: 'VALIDATION_ERROR',
    message,
    fields,
  });
}

export function preconditionRequired(
  message = 'Thiếu header If-Match để kiểm tra phiên bản bản ghi.'
): AppError {
  return new AppError({
    statusCode: 428,
    code: 'PRECONDITION_REQUIRED',
    message,
  });
}

export function rateLimited(message = 'Quá nhiều yêu cầu, vui lòng thử lại sau.'): AppError {
  return new AppError({ statusCode: 429, code: 'RATE_LIMITED', message });
}
