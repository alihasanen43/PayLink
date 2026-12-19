import { BillerCode } from '../biller-integration/dto/biller-code.enum';

const BY_NAME: Record<string, BillerCode> = {
  electroco: BillerCode.ELECTRO_CO,
  aquaco: BillerCode.AQUA_CO,
  topupnet: BillerCode.TOP_UP_NET,
};

/** Maps the catalog's biller name to the integration code ("ElectroCo" -> ELECTRO_CO). */
export function resolveBillerCode(billerName: string): BillerCode | null {
  return BY_NAME[billerName.toLowerCase().replace(/[^a-z0-9]/g, '')] ?? null;
}
