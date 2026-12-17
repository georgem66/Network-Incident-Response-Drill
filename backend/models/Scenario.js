const mongoose = require('mongoose');
const { validateScenarioContent } = require('../services/scenarios');

const evidenceSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, enum: ['ids_alert', 'syslog', 'pcap', 'email', 'edr'], required: true },
  timestamp: { type: Date, required: true },
  source: { type: String, required: true },
  severity: { type: String, enum: ['low', 'medium', 'high', 'critical'] },
  title: { type: String, required: true },
  content: { type: String, required: true }
}, { _id: false });

const actionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  label: { type: String, required: true }
}, { _id: false });

const stepSchema = new mongoose.Schema({
  objective: { type: String, required: true },
  hints: { type: [String], default: [] },
  actions: { type: [actionSchema], default: [] },
  correctActionIds: { type: [String], default: [] },
  explanation: { type: String, required: true }
}, { _id: false });

const timelineSchema = new mongoose.Schema({
  timestamp: { type: Date, required: true },
  event: { type: String, required: true },
  source: { type: String, required: true }
}, { _id: false });

const scenarioSchema = new mongoose.Schema({
  _id: {
    type: String,
    required: true,
    match: /^[a-z0-9_]{3,64}$/
  },
  schemaVersion: {
    type: Number,
    default: 2
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: true
  },
  category: {
    type: String,
    required: true
  },
  learningObjectives: [{
    type: String,
    trim: true
  }],
  attackVector: {
    type: {
      type: String,
      required: true
    },
    target: {
      type: String,
      required: true
    },
    method: {
      type: String,
      required: true
    },
    initialAccess: {
      type: Date,
      required: true
    }
  },
  indicatorsOfCompromise: {
    ipAddresses: [String],
    suspiciousQueries: [String],
    fileHashes: [String],
    domains: [String],
    userAgents: [String]
  },
  timeline: [timelineSchema],
  networkTopology: {
    segments: [String],
    affectedHosts: [String]
  },
  evidence: {
    type: [evidenceSchema],
    default: []
  },
  responseSteps: {
    identification: stepSchema,
    containment: stepSchema,
    eradication: stepSchema,
    recovery: stepSchema,
    lessonsLearned: stepSchema
  },
  scoringCriteria: {
    stepPoints: {
      type: Number,
      default: 16
    },
    penaltyPerHint: {
      type: Number,
      default: 2
    },
    speedBonus: {
      type: Number,
      default: 20
    }
  },
  estimatedCompletionTime: {
    type: Number, // in minutes
    required: true
  },
  difficultyLevel: {
    type: String,
    enum: ['beginner', 'intermediate', 'advanced'],
    required: true
  },
  isPublished: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

scenarioSchema.pre('validate', function(next) {
  const problems = validateScenarioContent(this);
  if (problems.length > 0) {
    return next(new Error(`Invalid scenario content: ${problems.join('; ')}`));
  }
  return next();
});

scenarioSchema.index({ severity: 1 });
scenarioSchema.index({ category: 1 });
scenarioSchema.index({ difficultyLevel: 1 });
scenarioSchema.index({ createdAt: -1 });
scenarioSchema.index({ isPublished: 1 });

module.exports = mongoose.model('Scenario', scenarioSchema);
