import { Environment } from "@udx-node/environment";

/**
 * Environment variables are loaded via process.env which follows The Twelve
 * Factor App methodology.
 */
export const env = Environment.fromConfigs({
    redis: {
        biometricsSelfEnrollment: {
            prefix: Environment.asString(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__PREFIX, ""),
            hostname: Environment.asString(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__HOSTNAME, ""),
            port: Environment.asNumber(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__PORT, 6379),
            password: Environment.asString(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__PASSWORD, ""),
            useTls: Environment.asBoolean("false"),
            testMode: Environment.asBoolean(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__TEST_MODE, Environment.asTestMode(process.env.ENVIRONMENT)),
            defaultExpiration: Environment.asNumber(process.env.REDIS__BIOMETRICS_SELF_ENROLLMENT__DEFAULT_EXPIRATION, 86_400_000)
        },
        necDigitalPlatformToken: {
            defaultExpiration: Environment.asNumber(process.env.REDIS__NEC_DIGITAL_PLATFORM_TOKEN__DEFAULT_EXPIRATION, 3_600_000)
        }
    },
    amqp: {
        biometrics: {
            exchangeName: Environment.asString(process.env.AMQP__BIOMETRICS__EXCHANGE_NAME, ""),
            routingKey: Environment.asString(process.env.AMQP__BIOMETRICS__ROUTING_KEY, ""),
            priorityRoutingKey: Environment.asString(process.env.AMQP__BIOMETRICS__PRIORITY_ROUTING_KEY, ""),
            clientConfig: {
                hostname: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__HOSTNAME, ""),
                username: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__USERNAME),
                password: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__PASSWORD),
                port: Environment.asNumber(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__PORT),
                protocol: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__PROTOCOL),
                tlsCaPath: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__CA_FILE),
                tlsCertPath: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__CERT_FILE),
                tlsKeyPath: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__KEYFILE),
                serviceName: Environment.asString(process.env.AMQP__BIOMETRICS__CLIENT_CONFIG__SERVICE_NAME, "")
            },
            consumer: {
                selfEnrollment: {
                    testMode: Environment.asTestMode(process.env.ENVIRONMENT),
                    identifier: Environment.resolveConsumerGroupId(),
                    queues: Environment.asStringArray(process.env.AMQP__BIOMETRICS__CONSUMER__SELF_ENROLLMENT__QUEUES, []),
                    maximumRetry: Environment.asNumber(process.env.AMQP__BIOMETRICS__CONSUMER__SELF_ENROLLMENT__MAXIMUM_RETRY, 5),
                    deadLetterQueue: Environment.asString(process.env.AMQP__BIOMETRICS__CONSUMER__SELF_ENROLLMENT__DEAD_LETTER_QUEUE)
                },
                autoPauseDelayMs: Environment.asNumber(process.env.AMQP__BIOMETRICS__CONSUMER__AUTO_PAUSE_DELAY_MS, 15000)
            },
            timeoutLengthMs: Environment.asNumber(process.env.AMQP__BIOMETRICS__TIMEOUT_LENGTH_MS, 4200)
        }
    },
    awsS3: {
        bucketName: {
            profileHighRes: Environment.asString(process.env.AWS_S3__BUCKET_NAME__PROFILE_HIGH_RES, "")
        },
        region: Environment.asString(process.env.AWS_S3__REGION, ""),
        testMode: Environment.asBoolean(process.env.AWS_S3__TEST_MODE, Environment.asTestMode(process.env.ENVIRONMENT)),
        vpcEndpoint: Environment.asString(process.env.AWS_S3__VPC_ENDPOINT, "")
    },
    service: {
        biometrics: {
            hostname: Environment.asHostname(process.env.SERVICE__BIOMETRICS__HOSTNAME)
        },
        resortTickets: {
            hostname: Environment.asHostname(process.env.SERVICE__RESORT_TICKETS__HOSTNAME)
        },
        travelPartyMembers: {
            hostname: Environment.asString(process.env.SERVICE__TRAVEL_PARTY_MEMBERS__HOSTNAME, "unset")
        },
        necDigitalPlatform: {
            UOR: {
                authHost: Environment.asHostname(process.env.SERVICE__NEC_DIGITAL_PLATFORM__UOR__AUTH_HOST),
                authId: Environment.asString(process.env.SERVICE__NEC_DIGITAL_PLATFORM__UOR__AUTH_ID, ""),
                authSecret: Environment.asString(process.env.SERVICE__NEC_DIGITAL_PLATFORM__UOR__AUTH_SECRET, ""),
                hostname: Environment.asHostname(process.env.SERVICE__NEC_DIGITAL_PLATFORM__UOR__HOSTNAME),
                testMode: Environment.asTestMode(process.env.ENVIRONMENT)
            }
        }
    },
    rateLimit: {
        lastRequestThresholdMs: Environment.asNumber(process.env.RATE_LIMIT__LAST_REQUEST_THRESHOLD_MS, 5000)
    },
    enrollmentWindowLeadUpHours: Environment.asNumber(process.env.ENROLLMENT_WINDOW_LEAD_UP_HOURS, 72),
    enrollmentPriorityLeadUpHours: Environment.asNumber(process.env.ENROLLMENT_PRIORITY_LEAD_UP_HOURS, 24),
    base64HighResPhotoSizeLimit: Environment.asString(process.env.BASE_64_HIGH_RES_PHOTO_SIZE_LIMIT, "3mb"),
    signatureValidation: {
        hmacSecret: Environment.asString(process.env.SIGNATURE_VALIDATION__HMAC_SECRET, ""),
        maximumTimestampAgeInMilliseconds: Environment.asNumber(
            process.env.SIGNATURE_VALIDATION__MAXIMUM_TIMESTAMP_AGE_IN_MILLISECONDS,
            5000
        )
    },
    featureFlag: {
        useSignatureValidation: Environment.asBoolean(process.env.FEATURE_FLAG__USE_SIGNATURE_VALIDATION, true)
    }
});
