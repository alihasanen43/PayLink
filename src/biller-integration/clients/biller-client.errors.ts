export class BillerIntegrationError extends Error {
  constructor(
    message: string,
    public readonly billerCode: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BillerConfigurationError extends BillerIntegrationError {}

export class BillerTimeoutError extends BillerIntegrationError {}

export class BillerTransportError extends BillerIntegrationError {}

export class BillerProtocolError extends BillerIntegrationError {}

export class BillerOperationNotSupportedError extends BillerIntegrationError {}

export class BillerHttpError extends BillerIntegrationError {
  constructor(
    billerCode: string,
    public readonly statusCode: number,
    public readonly responseBody: string,
  ) {
    super(`${billerCode} returned HTTP ${statusCode}`, billerCode);
  }
}
