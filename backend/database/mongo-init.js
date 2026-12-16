db = db.getSiblingDB('incidents');
db.createCollection('scenarios');
db.createCollection('incidents');
db.createCollection('logs');
db.createCollection('network_traffic');
db.createCollection('alerts');
db.scenarios.insertMany([
  {
    _id: 'sql_injection_attack',
    title: 'SQL Injection Attack on Web Application',
    description: 'A malicious actor is attempting to exploit SQL injection vulnerabilities in the company web application to access sensitive customer data.',
    severity: 'high',
    category: 'web_application_attack',
    learningObjectives: [
      'Identify SQL injection attack patterns in web application logs',
      'Analyze database query logs for malicious activities',
      'Implement proper input validation and parameterized queries',
      'Coordinate incident response across web and database teams'
    ],
    attackVector: {
      type: 'SQL Injection',
      target: 'Web Application Database',
      method: 'POST parameter manipulation',
      initialAccess: '2024-01-15T10:30:00Z'
    },
    indicatorsOfCompromise: {
      ipAddresses: ['192.168.1.100', '10.0.0.15'],
      suspiciousQueries: [
        "'; DROP TABLE users; --",
        "' UNION SELECT * FROM admin_users --",
        "' OR '1'='1"
      ],
      fileHashes: [],
      domains: ['malicious-site.com'],
      userAgents: ['Mozilla/5.0 (compatible; SQLMap/1.0)']
    },
    timeline: [
      {
        timestamp: '2024-01-15T10:30:00Z',
        event: 'Initial SQL injection attempt detected',
        source: 'Web Application Firewall'
      },
      {
        timestamp: '2024-01-15T10:35:00Z',
        event: 'Multiple failed login attempts with SQL payloads',
        source: 'Application Logs'
      },
      {
        timestamp: '2024-01-15T10:40:00Z',
        event: 'Successful data extraction from users table',
        source: 'Database Logs'
      }
    ],
    networkTopology: {
      segments: ['dmz', 'database_tier'],
      affectedHosts: ['web-server-01', 'db-server-01']
    },
    responseSteps: {
      identification: {
        tasks: [
          'Review web application logs for suspicious patterns',
          'Analyze database query logs',
          'Check WAF alerts and blocked requests',
          'Identify affected database tables'
        ],
        hints: [
          'Look for unusual SQL keywords in request parameters',
          'Check for successful queries that returned unexpected data',
          'Review authentication bypass attempts'
        ]
      },
      containment: {
        tasks: [
          'Block attacking IP addresses at firewall level',
          'Disable affected database user accounts',
          'Enable additional WAF rules for SQL injection',
          'Isolate affected web application servers'
        ],
        hints: [
          'Implement emergency firewall rules',
          'Consider taking the web application offline temporarily',
          'Preserve evidence before making changes'
        ]
      },
      eradication: {
        tasks: [
          'Patch SQL injection vulnerabilities in application code',
          'Implement parameterized queries',
          'Update web application to latest security version',
          'Remove any backdoors or persistent access'
        ],
        hints: [
          'Review all database interaction code',
          'Implement input validation and sanitization',
          'Consider using ORM frameworks for database access'
        ]
      },
      recovery: {
        tasks: [
          'Restore database from clean backup if necessary',
          'Gradually restore web application services',
          'Monitor for continued attack attempts',
          'Verify data integrity'
        ],
        hints: [
          'Test application functionality thoroughly',
          'Monitor database performance post-recovery',
          'Implement additional monitoring for SQL injection attempts'
        ]
      },
      lessonsLearned: {
        tasks: [
          'Document attack methodology and impact',
          'Review security development practices',
          'Update incident response procedures',
          'Provide developer training on secure coding'
        ],
        hints: [
          'Create a post-incident report',
          'Update security policies and procedures',
          'Schedule regular security code reviews'
        ]
      }
    },
    scoringCriteria: {
      speedBonus: 25,
      accuracyWeight: 40,
      completenessWeight: 35,
      penaltyPerHint: 2
    },
    estimatedCompletionTime: 45, // minutes
    difficultyLevel: 'intermediate',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: 'phishing_campaign',
    title: 'Spear Phishing Email Campaign',
    description: 'Employees are receiving targeted phishing emails with malicious attachments designed to install ransomware on corporate workstations.',
    severity: 'medium',
    category: 'social_engineering',
    learningObjectives: [
      'Identify phishing email characteristics and indicators',
      'Analyze email headers and attachment properties',
      'Coordinate response across IT and HR departments',
      'Implement user awareness and training programs'
    ],
    attackVector: {
      type: 'Spear Phishing',
      target: 'Corporate Workstations',
      method: 'Malicious email attachments',
      initialAccess: '2024-01-20T09:15:00Z'
    },
    indicatorsOfCompromise: {
      ipAddresses: ['203.0.113.45', '198.51.100.67'],
      suspiciousQueries: [],
      fileHashes: [
        'a1b2c3d4e5f6789012345678901234567890abcd',
        'f1e2d3c4b5a6987654321098765432109876fedc'
      ],
      domains: ['secure-corporate-update.net', 'hr-benefits-2024.org'],
      userAgents: []
    },
    timeline: [
      {
        timestamp: '2024-01-20T09:15:00Z',
        event: 'First phishing email sent to HR department',
        source: 'Email Security Gateway'
      },
      {
        timestamp: '2024-01-20T09:45:00Z',
        event: 'Employee clicked malicious link',
        source: 'Web Proxy Logs'
      },
      {
        timestamp: '2024-01-20T10:00:00Z',
        event: 'Malicious payload downloaded',
        source: 'Endpoint Detection and Response'
      }
    ],
    networkTopology: {
      segments: ['corporate_lan'],
      affectedHosts: ['workstation-05', 'workstation-12', 'workstation-23']
    },
    responseSteps: {
      identification: {
        tasks: [
          'Analyze phishing email headers and content',
          'Check email security gateway logs',
          'Identify users who received the emails',
          'Scan for similar emails in mail queues'
        ],
        hints: [
          'Look for suspicious sender addresses and domains',
          'Check for urgent or threatening language',
          'Verify attachment file types and sizes'
        ]
      },
      containment: {
        tasks: [
          'Quarantine remaining phishing emails',
          'Disable affected user accounts temporarily',
          'Block malicious domains at DNS level',
          'Isolate potentially infected workstations'
        ],
        hints: [
          'Work with email administrators to remove emails',
          'Check for lateral movement from infected systems',
          'Implement emergency URL filtering rules'
        ]
      },
      eradication: {
        tasks: [
          'Remove malicious attachments from systems',
          'Run full antivirus scans on affected workstations',
          'Reset passwords for compromised accounts',
          'Update email security rules'
        ],
        hints: [
          'Use specialized malware removal tools',
          'Consider reimaging heavily infected systems',
          'Update email security policies'
        ]
      },
      recovery: {
        tasks: [
          'Restore user access gradually',
          'Monitor for continued phishing attempts',
          'Verify system integrity and functionality',
          'Update user training materials'
        ],
        hints: [
          'Implement additional email monitoring',
          'Test restored systems thoroughly',
          'Schedule immediate security awareness training'
        ]
      },
      lessonsLearned: {
        tasks: [
          'Document phishing campaign tactics',
          'Review email security effectiveness',
          'Update security awareness training',
          'Improve incident response coordination'
        ],
        hints: [
          'Create phishing simulation exercises',
          'Update email security technologies',
          'Establish clear escalation procedures'
        ]
      }
    },
    scoringCriteria: {
      speedBonus: 20,
      accuracyWeight: 35,
      completenessWeight: 40,
      penaltyPerHint: 1.5
    },
    estimatedCompletionTime: 35, // minutes
    difficultyLevel: 'beginner',
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    _id: 'brute_force_ssh',
    title: 'SSH Brute Force Attack',
    description: 'Multiple automated login attempts are being made against SSH services on critical servers, potentially compromising administrative access.',
    severity: 'low',
    category: 'brute_force',
    learningObjectives: [
      'Identify brute force attack patterns in authentication logs',
      'Implement account lockout and rate limiting policies',
      'Configure intrusion detection for authentication events',
      'Establish secure remote access procedures'
    ],
    attackVector: {
      type: 'Brute Force',
      target: 'SSH Services',
      method: 'Automated credential guessing',
      initialAccess: '2024-01-25T14:20:00Z'
    },
    indicatorsOfCompromise: {
      ipAddresses: ['185.220.100.241', '185.220.101.32', '185.220.102.15'],
      suspiciousQueries: [],
      fileHashes: [],
      domains: [],
      userAgents: []
    },
    timeline: [
      {
        timestamp: '2024-01-25T14:20:00Z',
        event: 'High volume of SSH connection attempts detected',
        source: 'System Authentication Logs'
      },
      {
        timestamp: '2024-01-25T14:25:00Z',
        event: 'Multiple failed logins for admin accounts',
        source: 'SSH Daemon Logs'
      },
      {
        timestamp: '2024-01-25T14:30:00Z',
        event: 'Intrusion detection system triggered',
        source: 'Fail2ban'
      }
    ],
    networkTopology: {
      segments: ['dmz', 'management'],
      affectedHosts: ['ssh-gateway-01', 'admin-server-01', 'backup-server-01']
    },
    responseSteps: {
      identification: {
        tasks: [
          'Analyze SSH authentication logs',
          'Identify source IP addresses and patterns',
          'Review attempted usernames and timing',
          'Check for any successful authentications'
        ],
        hints: [
          'Look for repeated failed login attempts',
          'Check for patterns in timing and source IPs',
          'Review commonly attempted usernames'
        ]
      },
      containment: {
        tasks: [
          'Block attacking IP addresses at firewall',
          'Enable account lockout policies',
          'Implement SSH connection rate limiting',
          'Temporarily disable unnecessary SSH services'
        ],
        hints: [
          'Use fail2ban or similar tools for automatic blocking',
          'Consider changing default SSH ports',
          'Implement connection throttling'
        ]
      },
      eradication: {
        tasks: [
          'Update SSH configuration for security',
          'Disable password authentication where possible',
          'Implement key-based authentication',
          'Remove or secure default accounts'
        ],
        hints: [
          'Configure SSH to use only strong authentication methods',
          'Disable root login via SSH',
          'Implement multi-factor authentication'
        ]
      },
      recovery: {
        tasks: [
          'Verify SSH service functionality',
          'Test legitimate user access',
          'Monitor for continued attack attempts',
          'Document new security configurations'
        ],
        hints: [
          'Test SSH access from trusted networks',
          'Verify backup access methods',
          'Monitor authentication success rates'
        ]
      },
      lessonsLearned: {
        tasks: [
          'Review SSH security best practices',
          'Update system hardening procedures',
          'Improve monitoring and alerting',
          'Train staff on secure remote access'
        ],
        hints: [
          'Create SSH security checklist',
          'Implement automated security scanning',
          'Establish regular security reviews'
        ]
      }
    },
    scoringCriteria: {
      speedBonus: 15,
      accuracyWeight: 30,
      completenessWeight: 50,
      penaltyPerHint: 1
    },
    estimatedCompletionTime: 25, // minutes
    difficultyLevel: 'beginner',
    createdAt: new Date(),
    updatedAt: new Date()
  }
]);
db.scenarios.createIndex({ "severity": 1 });
db.scenarios.createIndex({ "category": 1 });
db.scenarios.createIndex({ "difficultyLevel": 1 });
db.incidents.createIndex({ "scenario_id": 1 });
db.incidents.createIndex({ "user_id": 1 });
db.incidents.createIndex({ "timestamp": -1 });
db.logs.createIndex({ "incident_id": 1 });
db.logs.createIndex({ "timestamp": -1 });
db.logs.createIndex({ "source": 1 });
db.network_traffic.createIndex({ "incident_id": 1 });
db.network_traffic.createIndex({ "timestamp": -1 });
db.network_traffic.createIndex({ "src_ip": 1 });
db.network_traffic.createIndex({ "dst_ip": 1 });
db.alerts.createIndex({ "incident_id": 1 });
db.alerts.createIndex({ "severity": 1 });
db.alerts.createIndex({ "timestamp": -1 });
print("MongoDB initialization completed successfully!");