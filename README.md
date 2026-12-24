# ms-biometrics-self-enrollment
- [Confluence Documentation](https://nbcu-ot.atlassian.net/wiki/spaces/UPA/pages/156952900/ms-biometrics-self-enrollment)
- [UDX Solution Architecture](https://gitlab.use.ucdp.net/udx-architecture/upr-services/-/blob/master/services/ms-guest-biometrics.yaml)
* Resorts used (UOR/USJ/USH/UHULV/UKRFR): <mark>UOR</mark>
* Business Area: <mark>Biometrics self-enrollment for guests and travel-party-members</mark>
* Exposure (internal, corp, partner, public): <mark>public</mark>
* PCI Zone (Yes/No): <mark>No</mark>
* Handles PII (Yes/No): <mark>Yes</mark>
* Status (In-use, do-not-integrate, in-development, retired): <mark>in-development</mark>
## Deployment Targets
* uor-on-premise: https://biometrics-self-enrollment-dev.use.ucdp.net/explorer/
## ServiceNow CI
[UDX Digital: ms-biometrics-self-enrollment](https://nbcu.service-now.com/nav_to.do?uri=cmdb_ci_appl.do?sys_id=55e897a9db94d6503df8273a1396197b)
## Features Supported
This service is responsible for handling biometric operations during the enrollment process. It provides APIs and message processing capabilities for managing biometric profiles, photo validation, and enrollment status tracking.
proc-biometrics-self-enrollment
The service provides:
- Self-enrollment APIs for biometric profile creation
- Photo validation and template extraction
- Enrollment status tracking and caching
- Integration with NEC Digital Platform for biometric processing
- Support for travel party member enrollmen
## Associated Processors
* Main Service (ms-biometrics-self-enrollment)
* Biometrics Self-enrollment Processor (proc-biometrics-self-enrollment)
## Dependencies

### Internal Services
- ms-biometrics
- ms-travel-party-members
- ms-resort-tickets

### External Services
- NEC Digital Platform
- AWS S3 - Image storage
### Technologies Used

- RabbitMQ - Message queuing
- Redis - Caching and state management
- Elastic APM - Application performance monitoring

### Producing to RabbitMQ queue 
* x-proc-biometrics-self-enrollment
### Consuming from Kafka/EventHub Topic 
* q-proc-biometrics-self-enrollment
* q-proc-biometrics-self-enrollment-priority
## Prerequisites
- Node.js (v20.16.0 or higher)
- NPM (latest stable version)
- Access to RabbitMQ server
- Access to Redis server
- AWS S3 bucket access
- SSL certificates for RabbitMQ connection

## Installation

1. Clone the repository:
```bash
git clone [repository-url]
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment:
- Copy the `.env` file from Ms-Stash
- Update environment variables as needed

> **WARNING**: Do not push the `.env` file to the repository. It is already ignored in `.gitignore`.

## Development

### NPM Scripts

Build all components:
```bash
npm run build
```

Run in development mode with hot reload:
```bash
npm run dev:ms-biometrics-self-enrollment
```

Run from compiled JS:
```bash
npm run serve:ms-biometrics-self-enrollment
```

### Testing

Run all unit tests:
```bash
npm run test
```

Run lint checks:
```bash
npm run lint
```

## Contacts/Maintainers

- Benjamin Triplett

## Meta

Copyright NBCUniversal, 2025. All Rights Reserved.