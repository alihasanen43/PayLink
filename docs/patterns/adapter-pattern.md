# Pattern Note: Adapter Pattern (Biller Integration)

## 1. Problem

PayLink integrates with multiple billers that use different communication protocols and data formats:

- ElectroCo uses REST and JSON, including API v2 signing and piaster conversion.
- AquaCo uses SOAP-style XML over HTTP.
- TopUpNet uses REST and JSON with asynchronous callbacks.

Payment Processing should not need to understand each provider's field names, HTTP details, XML structure or response format.

## 2. Code Before / Alternative

The alternative is to place provider-specific HTTP requests and response handling directly inside Payment Processing.

This would introduce conditions such as:

```typescript
if (billerCode === 'ELECTRO_CO') {
  // REST request and signed JSON
} else if (billerCode === 'AQUA_CO') {
  // SOAP-style XML request
} else if (billerCode === 'TOP_UP_NET') {
  // Asynchronous REST request
}
```

This is an illustrative alternative, not a claim that this exact implementation existed in the repository before the adapter implementation.

## 3. AI Review Prompt

The original implementation prompt was not retained as a separate complete prompt in the supplied project history. The following is a retrospective review prompt.

> Review the PayLink Biller Integration module. Explain how each provider adapter implements the common biller client contract and hides its protocol from the rest of the application. Evaluate the BaseBillerClient abstraction, response normalization, error handling, ElectroCo API v2 signing and AquaCo XML handling. Identify any risks caused by provider-specific assumptions.

## 4. AI Review Result

The implementation defines a shared `BillerClient` contract.

Each adapter extends `BaseBillerClient` and implements provider-specific behavior:

- `ElectroCoAdapter` constructs REST JSON requests, signs API v2 requests, converts EGP to integer piasters and normalizes responses.
- `AquaCoAdapter` creates SOAP-style XML requests, escapes XML values, parses XML responses and maps provider errors.
- `TopUpNetAdapter` handles REST JSON requests, asynchronous acceptance and callback normalization.

The adapters also implement payment status queries using the original payment reference.

The common client layer supplies endpoint configuration, timeout handling, HTTP requests and shared error types.

The provider services expose the normalized operations to the application through a common interface.

## 5. Critique of the AI Recommendation

The Adapter pattern is appropriate because it isolates provider-specific communication from Payment Processing.

Advantages:

- Payment Processing does not need to understand REST versus XML.
- Each provider can change its request and response format without rewriting the payment orchestration.
- Shared error types provide a common way to handle provider failures.
- ElectroCo API v2 changes remain inside its integration adapter and configuration.

Limitations:

- The base client must not become a place for every provider-specific rule.
- Provider response mappings require contract tests.
- AquaCo currently uses regular-expression-based XML extraction, which is sufficient for the project's controlled mock responses but should be replaced with a proper XML parser for more complex or untrusted production XML.
- Payment status endpoints are project-owned mock contracts, not verified real-provider APIs.

The Adapter pattern reduces coupling, but it does not automatically guarantee that every provider response is correct. Provider-specific tests are still necessary.

## 6. Final Implementation

| File | Responsibility |
|---|---|
| `src/biller-integration/clients/biller-client.interface.ts` | Shared biller contract |
| `src/biller-integration/clients/base-biller-client.ts` | Common HTTP and error-handling utilities |
| `src/biller-integration/adapters/electroco.adapter.ts` | ElectroCo REST and API v2 adapter |
| `src/biller-integration/adapters/aquaco.adapter.ts` | AquaCo XML adapter |
| `src/biller-integration/adapters/topupnet.adapter.ts` | TopUpNet asynchronous REST adapter |
| `src/biller-integration/services/` | Provider service interfaces and delegation |

## 7. Testing Evidence

Relevant test files:

- `tests/electroco.adapter.spec.ts`
- `tests/aquaco.adapter.spec.ts`
- `tests/topupnet.adapter.spec.ts`
- `tests/base-biller-client.spec.ts`

The supplied tests cover protocol handling, piaster conversion, request signing, XML escaping, asynchronous acceptance, callback normalization and error handling.

Dedicated status-query adapter tests should also be maintained for the four normalized outcomes: `PAID`, `REFUSED`, `PENDING` and `UNAVAILABLE`.

