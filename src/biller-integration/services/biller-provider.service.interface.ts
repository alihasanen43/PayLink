import { BillerClient } from '../clients/biller-client.interface';
import { BillerCode } from '../dto/biller-code.enum';

/** Public service contract used by the factory and the rest of PayLink. */
export interface BillerProviderService extends BillerClient {
  readonly billerCode: BillerCode;
}
