// OpenAPI 3 specification for the API docs served at /api-docs (non-production only).

const csrfHeader = { $ref: '#/components/parameters/CsrfHeader' };

const json = (description, schema) => ({
  description,
  content: { 'application/json': { schema } },
});

const errorResponse = (description) => json(description, { $ref: '#/components/schemas/Error' });

function buildOpenApiSpec(port = process.env.PORT || 3001) {
  return {
    openapi: '3.0.0',
    info: {
      title: 'IR Drill Range API',
      version: '2.0.0',
      description:
        'Evidence-driven, server-graded incident response training API. ' +
        'Authentication uses httpOnly cookies issued by /api/auth/login. ' +
        'Send the readable ir_csrf cookie value in the X-CSRF-Token header on every non-GET request. ' +
        'Answer keys, hints and indicators of compromise never appear in student responses.',
    },
    servers: [{ url: `http://localhost:${port}`, description: 'Local development' }],
    tags: [
      { name: 'Auth' },
      { name: 'Users' },
      { name: 'Scenarios' },
      { name: 'Incidents' },
      { name: 'Scores' },
      { name: 'Tools' },
    ],
    components: {
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'ir_access' },
      },
      parameters: {
        CsrfHeader: {
          name: 'X-CSRF-Token',
          in: 'header',
          required: true,
          schema: { type: 'string' },
          description: 'Must equal the ir_csrf cookie value.',
        },
        ScenarioId: {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string', pattern: '^[a-z0-9_]{3,64}$' },
        },
        AttemptId: {
          name: 'id',
          in: 'path',
          required: true,
          schema: { type: 'string', format: 'uuid' },
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            errors: { type: 'array', items: { type: 'object' } },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            username: { type: 'string' },
            email: { type: 'string' },
            firstName: { type: 'string', nullable: true },
            lastName: { type: 'string', nullable: true },
            role: { type: 'string', enum: ['student', 'instructor', 'admin'] },
            isActive: { type: 'boolean' },
            lastLogin: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        ActionOption: {
          type: 'object',
          properties: { id: { type: 'string' }, label: { type: 'string' } },
        },
        Evidence: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            type: { type: 'string', enum: ['ids_alert', 'syslog', 'pcap', 'email', 'edr'] },
            timestamp: { type: 'string', format: 'date-time' },
            source: { type: 'string' },
            severity: { type: 'string', nullable: true },
            title: { type: 'string' },
            content: { type: 'string' },
          },
        },
        PublicStep: {
          type: 'object',
          properties: {
            objective: { type: 'string' },
            actions: { type: 'array', items: { $ref: '#/components/schemas/ActionOption' } },
            hintCount: { type: 'integer' },
          },
        },
        PublicScenario: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            title: { type: 'string' },
            description: { type: 'string' },
            severity: { type: 'string' },
            category: { type: 'string' },
            difficultyLevel: { type: 'string' },
            estimatedCompletionTime: { type: 'integer' },
            learningObjectives: { type: 'array', items: { type: 'string' } },
            evidence: { type: 'array', items: { $ref: '#/components/schemas/Evidence' } },
            responseSteps: {
              type: 'object',
              properties: {
                identification: { $ref: '#/components/schemas/PublicStep' },
                containment: { $ref: '#/components/schemas/PublicStep' },
                eradication: { $ref: '#/components/schemas/PublicStep' },
                recovery: { $ref: '#/components/schemas/PublicStep' },
                lessons_learned: { $ref: '#/components/schemas/PublicStep' },
              },
            },
          },
        },
        Attempt: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            scenarioId: { type: 'string' },
            status: { type: 'string', enum: ['active', 'completed', 'paused'] },
            currentStep: {
              type: 'string',
              enum: ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'],
            },
            score: { type: 'integer' },
            maxScore: { type: 'integer' },
            hintsUsed: { type: 'integer' },
            speedBonus: { type: 'integer' },
            timeTaken: { type: 'integer', nullable: true },
            stepResults: { type: 'array', items: { type: 'object' } },
            hintUsage: { type: 'object' },
            startTime: { type: 'string', format: 'date-time' },
            endTime: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        ScenarioContent: {
          type: 'object',
          required: ['title', 'description', 'severity', 'category', 'attackVector', 'responseSteps', 'estimatedCompletionTime', 'difficultyLevel'],
          properties: {
            _id: { type: 'string', pattern: '^[a-z0-9_]{3,64}$' },
            title: { type: 'string' },
            description: { type: 'string' },
            severity: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
            category: { type: 'string' },
            learningObjectives: { type: 'array', items: { type: 'string' } },
            attackVector: {
              type: 'object',
              properties: {
                type: { type: 'string' },
                target: { type: 'string' },
                method: { type: 'string' },
                initialAccess: { type: 'string', format: 'date-time' },
              },
            },
            indicatorsOfCompromise: { type: 'object' },
            timeline: { type: 'array', items: { type: 'object' } },
            networkTopology: { type: 'object' },
            evidence: { type: 'array', items: { $ref: '#/components/schemas/Evidence' } },
            responseSteps: {
              type: 'object',
              description: 'Keys: identification, containment, eradication, recovery, lessons_learned',
              properties: {
                identification: {
                  type: 'object',
                  properties: {
                    objective: { type: 'string' },
                    hints: { type: 'array', items: { type: 'string' } },
                    actions: { type: 'array', items: { $ref: '#/components/schemas/ActionOption' } },
                    correctActionIds: { type: 'array', items: { type: 'string' } },
                    explanation: { type: 'string' },
                  },
                },
              },
            },
            scoringCriteria: {
              type: 'object',
              properties: {
                stepPoints: { type: 'integer', example: 16 },
                penaltyPerHint: { type: 'integer', example: 2 },
                speedBonus: { type: 'integer', example: 20 },
              },
            },
            estimatedCompletionTime: { type: 'integer' },
            difficultyLevel: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
            isPublished: { type: 'boolean' },
          },
        },
      },
    },
    security: [{ cookieAuth: [] }],
    paths: {
      '/health': {
        get: {
          tags: ['Tools'],
          summary: 'Liveness check',
          security: [],
          responses: { 200: json('Healthy', { type: 'object' }) },
        },
      },
      '/api/auth/csrf': {
        get: {
          tags: ['Auth'],
          summary: 'Issue a CSRF cookie and token',
          security: [],
          responses: { 200: json('CSRF token', { type: 'object' }) },
        },
      },
      '/api/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a student account (always role student)',
          security: [],
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['username', 'email', 'password'],
                  properties: {
                    username: { type: 'string', minLength: 3, maxLength: 50 },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', description: 'Minimum 10 characters with upper, lower case and a number' },
                    firstName: { type: 'string' },
                    lastName: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            201: json('Session cookies set', { type: 'object' }),
            400: errorResponse('Validation error or weak password'),
            409: errorResponse('Username or email exists'),
          },
        },
      },

      '/api/auth/demo': {
        post: {
          tags: ['Auth'],
          summary: 'Start a guest demo session without personal data',
          security: [],
          parameters: [csrfHeader],
          responses: {
            201: json('Guest session cookies set (student role)', { type: 'object' }),
            429: errorResponse('Too many demo sessions from this IP'),
          },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Log in and set session cookies (locks after 5 failures for 15 minutes)',
          security: [],
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['username', 'password'],
                  properties: { username: { type: 'string' }, password: { type: 'string' } },
                },
              },
            },
          },
          responses: {
            200: json('Logged in', { type: 'object' }),
            401: errorResponse('Invalid credentials'),
            423: errorResponse('Account temporarily locked'),
          },
        },
      },
      '/api/auth/refresh': {
        post: {
          tags: ['Auth'],
          summary: 'Rotate the refresh token cookie',
          parameters: [csrfHeader],
          responses: {
            200: json('New session cookies', { type: 'object' }),
            401: errorResponse('Missing, expired, revoked or reused refresh token'),
          },
        },
      },
      '/api/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Revoke the refresh token and clear cookies',
          parameters: [csrfHeader],
          responses: { 200: json('Logged out', { type: 'object' }) },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Current user from the access cookie',
          responses: { 200: json('Current user', { type: 'object' }), 401: errorResponse('Not authenticated') },
        },
      },
      '/api/auth/change-password': {
        post: {
          tags: ['Auth'],
          summary: 'Change password and sign out all other sessions',
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['currentPassword', 'newPassword'],
                  properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string' } },
                },
              },
            },
          },
          responses: { 200: json('Password changed', { type: 'object' }), 400: errorResponse('Weak password'), 401: errorResponse('Wrong current password') },
        },
      },
      '/api/users/profile': {
        get: { tags: ['Users'], summary: 'Get own profile', responses: { 200: json('Profile', { type: 'object' }) } },
        put: {
          tags: ['Users'],
          summary: 'Update own names',
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', properties: { firstName: { type: 'string' }, lastName: { type: 'string' } } },
              },
            },
          },
          responses: { 200: json('Profile updated', { type: 'object' }) },
        },
      },
      '/api/users': {
        get: {
          tags: ['Users'],
          summary: 'List users (instructor/admin)',
          responses: { 200: json('Users', { type: 'object' }), 403: errorResponse('Forbidden') },
        },
      },
      '/api/scenarios': {
        get: {
          tags: ['Scenarios'],
          summary: 'List published scenarios (sanitized)',
          parameters: [
            { name: 'severity', in: 'query', schema: { type: 'string' } },
            { name: 'difficulty', in: 'query', schema: { type: 'string' } },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'includeUnpublished', in: 'query', schema: { type: 'boolean' }, description: 'Instructor/admin only' },
          ],
          responses: { 200: json('Scenario summaries', { type: 'object' }) },
        },
        post: {
          tags: ['Scenarios'],
          summary: 'Create a scenario (instructor/admin)',
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ScenarioContent' } } },
          },
          responses: { 201: json('Created with hidden answer data', { type: 'object' }), 400: errorResponse('Validation error'), 409: errorResponse('Duplicate id') },
        },
      },
      '/api/scenarios/{id}': {
        get: {
          tags: ['Scenarios'],
          summary: 'Get a sanitized scenario with evidence and action options',
          parameters: [{ $ref: '#/components/parameters/ScenarioId' }],
          responses: { 200: json('Scenario', { type: 'object' }), 404: errorResponse('Not found') },
        },
        put: {
          tags: ['Scenarios'],
          summary: 'Replace scenario content (instructor/admin)',
          parameters: [{ $ref: '#/components/parameters/ScenarioId' }, csrfHeader],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ScenarioContent' } } },
          },
          responses: { 200: json('Updated', { type: 'object' }), 400: errorResponse('Validation error') },
        },
        delete: {
          tags: ['Scenarios'],
          summary: 'Delete a scenario with no attempts (admin)',
          parameters: [{ $ref: '#/components/parameters/ScenarioId' }, csrfHeader],
          responses: { 200: json('Deleted', { type: 'object' }), 409: errorResponse('Scenario has attempts') },
        },
      },
      '/api/scenarios/{id}/publish': {
        patch: {
          tags: ['Scenarios'],
          summary: 'Publish or unpublish a scenario (instructor/admin)',
          parameters: [{ $ref: '#/components/parameters/ScenarioId' }, csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', required: ['isPublished'], properties: { isPublished: { type: 'boolean' } } },
              },
            },
          },
          responses: { 200: json('Updated', { type: 'object' }) },
        },
      },
      '/api/incidents': {
        post: {
          tags: ['Incidents'],
          summary: 'Start or resume an active attempt for a scenario',
          parameters: [csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object', required: ['scenarioId'], properties: { scenarioId: { type: 'string' } } },
              },
            },
          },
          responses: { 201: json('Attempt started', { type: 'object' }), 200: json('Existing active attempt resumed', { type: 'object' }) },
        },
        get: {
          tags: ['Incidents'],
          summary: 'List own attempts',
          responses: { 200: json('Attempts', { type: 'object' }) },
        },
      },
      '/api/incidents/{id}': {
        get: {
          tags: ['Incidents'],
          summary: 'Get own attempt with sanitized scenario, revealed hints and debrief (when completed)',
          parameters: [{ $ref: '#/components/parameters/AttemptId' }],
          responses: { 200: json('Attempt, scenario, hintsRevealed, debrief', { type: 'object' }), 404: errorResponse('Not found') },
        },
      },
      '/api/incidents/{id}/step': {
        post: {
          tags: ['Incidents'],
          summary: 'Submit selected actions for the current phase; graded server-side',
          parameters: [{ $ref: '#/components/parameters/AttemptId' }, csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['step', 'selectedActionIds'],
                  properties: {
                    step: {
                      type: 'string',
                      enum: ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'],
                    },
                    selectedActionIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 12 },
                  },
                },
              },
            },
          },
          responses: {
            200: json('Graded result, updated attempt and nextStep', { type: 'object' }),
            409: errorResponse('Step out of order or already graded'),
          },
        },
      },
      '/api/incidents/{id}/hint': {
        post: {
          tags: ['Incidents'],
          summary: 'Reveal the next hint for the current phase (points penalty)',
          parameters: [{ $ref: '#/components/parameters/AttemptId' }, csrfHeader],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['step'],
                  properties: {
                    step: { type: 'string', enum: ['identification', 'containment', 'eradication', 'recovery', 'lessons_learned'] },
                  },
                },
              },
            },
          },
          responses: { 200: json('Hint revealed', { type: 'object' }), 400: errorResponse('No more hints') },
        },
      },
      '/api/scores/leaderboard': {
        get: {
          tags: ['Scores'],
          summary: 'Completed attempts ranked by score, then time',
          parameters: [
            { name: 'scenario', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 100 } },
          ],
          responses: { 200: json('Leaderboard', { type: 'object' }) },
        },
      },
      '/api/scores/user': {
        get: { tags: ['Scores'], summary: 'Own completed attempts and statistics', responses: { 200: json('Stats', { type: 'object' }) } },
      },
      '/api/scores/attempts': {
        get: {
          tags: ['Scores'],
          summary: 'All attempts (instructor/admin)',
          parameters: [
            { name: 'scenario', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 200 } },
          ],
          responses: { 200: json('Attempts', { type: 'object' }) },
        },
      },
      '/api/tools/suricata': {
        get: { tags: ['Tools'], summary: 'Sample IDS alerts', responses: { 200: json('Alerts', { type: 'object' }) } },
      },
      '/api/tools/wireshark': {
        get: { tags: ['Tools'], summary: 'Sample packet capture records', responses: { 200: json('Packets', { type: 'object' }) } },
      },
      '/api/tools/syslog': {
        get: {
          tags: ['Tools'],
          summary: 'Sample syslog entries',
          parameters: [{ name: 'level', in: 'query', schema: { type: 'string', enum: ['error', 'warn', 'info'] } }],
          responses: { 200: json('Logs', { type: 'object' }) },
        },
      },
    },
  };
}

module.exports = { buildOpenApiSpec };
