export type ErrorCode = 'stock' | 'count' | 'overpaid' | 'in_use' | 'invalid' | 'dates';

/** A mistake the farmer can fix. The UI translates `code` and fills in `info`. */
export class FarmError extends Error {
  code: ErrorCode;
  info: Record<string, string | number>;
  constructor(code: ErrorCode, info: Record<string, string | number> = {}) {
    super(`${code} ${JSON.stringify(info)}`);
    this.code = code;
    this.info = info;
  }
}
