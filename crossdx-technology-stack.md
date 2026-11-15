# CrossDx --- Technology Stack

This document lists the technologies and tools currently used in the
CrossDx project, based on the implemented application and development
setup.

## 1. Application

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Next.js (App Router)**            Full-stack React framework used for
                                      pages, layouts, routing, Server
                                      Components, Route Handlers, and
                                      Server Actions.

  **React**                           Component-based user interface.

  **TypeScript**                      Static typing for application code,
                                      data models, services, and
                                      components.

  **Tailwind CSS**                    Utility-first styling and
                                      responsive UI design.

  **Node.js**                         JavaScript runtime for the Next.js
                                      application and development
                                      tooling.
  -----------------------------------------------------------------------

## 2. Database and Data Access

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **PostgreSQL**                      Relational database for users,
                                      medical requests, patients, cases,
                                      specialists, assignments, notes,
                                      activities, and document metadata.

  **Drizzle ORM**                     Type-safe database queries and
                                      schema definitions.

  **Drizzle Kit**                     Database migration generation and
                                      execution.

  **`pg` (node-postgres)**            PostgreSQL driver used by the
                                      application and Drizzle ORM.

  **SQL**                             Used for joins, filtering,
                                      aggregation, indexes, constraints,
                                      and query-performance analysis.
  -----------------------------------------------------------------------

## 3. Authentication and Authorization

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Better Auth**                     Authentication, email/password
                                      sign-in, sessions, and user
                                      management.

  **Role-based authorization**        Application-level access rules for
                                      admins, case managers, and
                                      specialists.

  **Resource-level authorization**    Checks whether a staff member can
                                      access a particular case, including
                                      specialist assignments.
  -----------------------------------------------------------------------

## 4. Validation and Application Logic

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Zod**                             Runtime validation of request
                                      forms, case notes, and document
                                      metadata.

  **TypeScript types and type         Represent domain types and validate
  guards**                            values such as case statuses.

  **Server Actions**                  Handle server-side form submissions
                                      and application mutations.

  **Next.js Route Handlers**          Serve protected document downloads
                                      and API endpoints.
  -----------------------------------------------------------------------

## 5. File Storage

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Node.js File System               Saves, reads, and deletes uploaded
  (`fs/promises`)**                   files in private local storage.

  **Docker named volume**             Persists private uploaded files
                                      separately from the application
                                      container filesystem.

  **MIME type and file-signature      Checks uploaded PDF, JPEG, and PNG
  validation**                        files using their content
                                      signatures, rather than trusting
                                      the supplied filename or MIME type
                                      alone.
  -----------------------------------------------------------------------

The current implementation uses private local storage behind a storage
abstraction. A cloud object-storage provider has not yet been selected
or integrated.

## 6. Testing

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Vitest**                          Runs unit tests and integration
                                      tests.

  **PostgreSQL test database**        Separate database used by
                                      integration tests so test cleanup
                                      does not affect development data.

  **Drizzle migrations**              Bring the test database schema up
                                      to date before integration tests.
  -----------------------------------------------------------------------

Tests cover domain rules, file validation, database operations, service
behavior, and transaction-related behavior.

## 7. Development and Infrastructure

  -----------------------------------------------------------------------
  Technology                          Role in the project
  ----------------------------------- -----------------------------------
  **Docker**                          Runs the application and database
                                      in containers.

  **Docker Compose**                  Defines and starts the web
                                      application, development database,
                                      test database, and persistent
                                      volumes.

  **Docker volumes**                  Persist PostgreSQL data and private
                                      uploaded files.

  **npm**                             Installs dependencies and runs
                                      project scripts.

  **Webpack**                         Runs the Next.js development server
                                      with the Webpack bundler in the
                                      current Windows/Docker setup.

  **Watchpack polling**               Enables file-change detection for
                                      hot reload when the project is
                                      mounted into a Docker container on
                                      Windows.

  **VS Code**                         Development editor.

  **PowerShell**                      Command-line environment used for
                                      Docker and project commands on
                                      Windows.
  -----------------------------------------------------------------------

## 8. Architecture and Engineering Practices

The project also uses the following architectural patterns and
practices:

-   **Next.js App Router** with route groups for public, authentication,
    and staff-dashboard areas.
-   **Server Components and Client Components**, choosing the
    appropriate rendering model for each UI feature.
-   **Service layer** to keep business rules and mutations separate from
    UI actions.
-   **Query layer** to organize database reads.
-   **Database transactions** to keep multi-step operations atomic.
-   **Foreign keys, unique constraints, and indexes** to protect
    relational integrity and support common queries.
-   **Role-based and resource-level access control** to protect staff
    and case data.
-   **Structured JSON logging** with request IDs for operational
    tracing.
-   **Private document delivery** through an authorization-checked
    download route.
-   **State-machine rules** for valid case-status transitions.
-   **Audit/activity records** to preserve important case history.

## 9. Current Scope and Not Yet Confirmed

The following are not listed as implemented technologies because they
have not been confirmed as integrated into the current project:

-   Cloud file storage such as Amazon S3, Cloudflare R2, or Azure Blob
    Storage.
-   Redis or another distributed cache.
-   A dedicated background-job queue.
-   A production email delivery provider.
-   DICOM ingestion and medical-image processing infrastructure.
-   AI/LLM diagnostic services.
-   A production observability platform or external error-tracking
    service.
-   Kubernetes or other container orchestration beyond Docker Compose.

These may be considered as the product evolves, but they should not be
treated as part of the current stack.

------------------------------------------------------------------------

## Quick Stack Summary

**Frontend and full-stack framework:** Next.js, React, TypeScript,
Tailwind CSS

**Backend runtime and server features:** Node.js, Next.js Server
Actions, Route Handlers

**Database:** PostgreSQL

**ORM and migrations:** Drizzle ORM, Drizzle Kit, `pg`

**Authentication:** Better Auth

**Validation:** Zod

**File storage:** Node.js File System, Docker named volume

**Testing:** Vitest, PostgreSQL integration-test database

**Infrastructure and development:** Docker, Docker Compose, npm,
Webpack, Watchpack polling, VS Code, PowerShell
