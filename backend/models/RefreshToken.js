const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Refresh tokens are stored as SHA-256 hashes only.
const RefreshToken = sequelize.define('RefreshToken', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE',
    field: 'user_id'
  },
  tokenHash: {
    type: DataTypes.STRING(64),
    allowNull: false,
    unique: true,
    field: 'token_hash'
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
    field: 'expires_at'
  },
  revokedAt: {
    type: DataTypes.DATE,
    field: 'revoked_at'
  }
}, {
  tableName: 'refresh_tokens',
  underscored: true,
  updatedAt: false
});

const User = require('./User');
RefreshToken.belongsTo(User, { as: 'user', foreignKey: 'userId' });
User.hasMany(RefreshToken, { as: 'refreshTokens', foreignKey: 'userId' });

module.exports = RefreshToken;
