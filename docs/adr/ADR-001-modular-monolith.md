# ADR-001: Choose a Layered Modular Monolith

- **Status:** Proposed — pending team review
- **Date:** 2026-12-18
- **Decision owners:** PayLink development team

## Context

The project brief says to **design a layered or hexagonal modular monolith in Phase 1 and build it first in Phase 2**. It also says that at least Notifications and Reconciliation must later move toward an event-driven or service-based style. The choice and alternatives must be explained in ADRs (Project Brief, Section 3.4 and Phase 2 deliverable 4).

PayLink has several features that need to work together, especially during payments. We need clear boundaries, but we also need to keep development, testing and deployment manageable.

## Options we considered

| Option | What it means | Main trade-off |
|---|---|---|
| **Layered modular monolith** | One application split into feature modules, with layers such as controllers, services and data access inside them. | Keeps deployment simple and gives features clear responsibilities. Module boundaries still need to be respected. |
| **Hexagonal modular monolith** | One application split into feature modules, with business logic kept separate from external tools through ports and adapters. | Makes external integrations replaceable, but needs more structure and abstractions. |
| **Microservices from the beginning** | Run each feature as a separate service. | Allows independent deployment and scaling, but adds network, deployment and data-consistency complexity. |
| **Unstructured monolith** | Put features in one application without clear module boundaries. | Easy to start, but harder to maintain as the project grows. |

## Decision

We choose a **layered modular monolith** for PayLink.

The application runs as one NestJS app, split into feature modules. Inside each module, controllers handle requests, services handle the application logic, and repositories & entities handle persistence. modules communicate through their public services without directly changing each other's data.

This follows the brief's requirement to build the modular monolith first.

**Notifications and Reconciliation** will then be modified to adapt an event-driven or service-based style, as the brief requires. ADR 2 explains how we plan to handle that communication. The separate components and their Docker Compose setup must be verified as implementation work, so this ADR does not claim they are already complete.

## What this means for us

- Keep controllers simple and put business logic in the relevant services.
- Keep biller-specific code inside Biller Integration adapters.
- Keep module responsibilities and dependencies clear.
- Do not let one module directly update another module's data.
- Keep the core payment and wallet workflow in the main application.
- Design Notifications and Reconciliation so they can be moved to event-driven or separate services.

## Still to confirm

- Review the final module list and who is responsible for each module.
- Confirm the final boundaries and deployment setup for Notifications and Reconciliation.
- Check that the implemented layers match the architecture described here.
