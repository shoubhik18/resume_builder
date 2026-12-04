export class ApiError extends Error {
  statusCode: number;
  errors: unknown[];
  /** Machine-readable error code for the { error, message } body; derived from the status when absent. */
  code?: string;

  constructor(
    statusCode: number,
    message: string = "Something went wrong",
    errors: unknown[] = [],
    code?: string,
  ) {
    super(message);

    this.statusCode = statusCode;
    this.errors = errors;
    this.code = code;

    Error.captureStackTrace(this, this.constructor);
  }
}
