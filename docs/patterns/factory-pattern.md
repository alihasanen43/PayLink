# Pattern Note: Factory Pattern (Biller Selection)

## 1. Problem

PayLink supports multiple biller providers. When a payment needs to be sent, the application must select the correct provider service based on the biller code.

Without a centralized selection mechanism, other modules could become responsible for constructing or selecting individual provider implementations.

## 2. Code Before / Alternative

The alternative is to scatter provider selection throughout the application:

```typescript
if (billerCode === 'ELECTRO_CO') {
  return electroCoService;
}

if (billerCode === 'AQUA_CO') {
  return aquaCoService;
}

if (billerCode === 'TOP_UP_NET') {
  return topUpNetService;
}
```

This is an illustrative alternative, not a claim that this exact implementation existed in the repository before the factory implementation.

## 3. AI Review Prompt

The original implementation prompt was not retained as a separate complete prompt in the supplied project history. The following is a retrospective review prompt.

> Review the PayLink BillerAdapterFactory. Explain how it selects the provider service based on BillerCode. Evaluate whether the factory properly separates provider selection from Payment Processing and Biller Integration. Discuss unknown provider handling, extensibility and the changes required when adding a new biller.

## 4. AI Review Result

`BillerAdapterFactory` receives the three provider services through dependency injection.

It constructs a map that associates each `BillerCode` with its corresponding provider service:

- `ELECTRO_CO` → `ElectroCoService`
- `AQUA_CO` → `AquaCoService`
- `TOP_UP_NET` → `TopUpNetService`

The `getService()` method retrieves the correct provider.

If an unsupported biller code is supplied, the factory throws a `NotFoundException`.

Other modules can therefore request the appropriate provider without knowing how individual provider services are constructed or registered.

## 5. Critique of the AI Recommendation

The Factory pattern is appropriate because it centralizes provider selection and prevents provider-specific dependencies from spreading across the application.

Advantages:

- The selection logic exists in one location.
- The application depends on a common provider service interface.
- Dependency injection supplies the actual implementations.
- Unknown biller codes are handled explicitly.

Limitations:

- Registering a new provider requires updating the factory's constructor and service map.
- The factory must remain inside Biller Integration so other business modules do not become responsible for provider registration.
- Adding an entry to the factory is still part of the integration change; the Factory pattern does not make provider registration completely automatic.

This is a reasonable trade-off for the project's three fixed biller integrations.

## 6. Final Implementation

| File | Responsibility |
|---|---|
| `src/biller-integration/biller-adapter.factory.ts` | Maps biller codes to provider services |
| `src/biller-integration/services/biller-provider.service.interface.ts` | Common provider service interface |
| `src/biller-integration/services/electroco.service.ts` | ElectroCo provider service |
| `src/biller-integration/services/aquaco.service.ts` | AquaCo provider service |
| `src/biller-integration/services/topupnet.service.ts` | TopUpNet provider service |
| `src/biller-integration/biller-integration.module.ts` | Registers the integration components |

## 7. Testing Evidence

The factory is tested in:

`tests/biller-adapter.factory.spec.ts`

The tests verify:

- ElectroCo service selection.
- AquaCo service selection.
- TopUpNet service selection.
- Rejection of an unknown biller code.

