-- Initialize PostgreSQL database for Network Incident Response Drill Platform
-- Run against the incident_response database (docker-compose mounts this file
-- into the postgres container's /docker-entrypoint-initdb.d directory).

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create enum types (these names are used by the SQL schema below; Sequelize
-- reads and writes the values directly)
CREATE TYPE user_role AS ENUM ('student', 'instructor', 'admin');
CREATE TYPE incident_status AS ENUM ('active', 'completed', 'paused');
CREATE TYPE response_step AS ENUM ('identification', 'containment', 'eradication', 'recovery', 'lessons_learned');

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(50),
    last_name VARCHAR(50),
    role user_role DEFAULT 'student',
    avatar_url VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Scenario attempts table (scenario metadata lives in MongoDB)
CREATE TABLE IF NOT EXISTS scenario_attempts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    scenario_id VARCHAR(100) NOT NULL,
    status incident_status DEFAULT 'active',
    current_step response_step DEFAULT 'identification',
    start_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    end_time TIMESTAMP WITH TIME ZONE,
    score INTEGER DEFAULT 0,
    max_score INTEGER DEFAULT 100,
    hints_used INTEGER DEFAULT 0,
    time_taken INTEGER, -- in seconds
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_scenario_attempts_user_id ON scenario_attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_scenario_attempts_scenario_id ON scenario_attempts(scenario_id);
CREATE INDEX IF NOT EXISTS idx_scenario_attempts_status ON scenario_attempts(status);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_scenario_attempts_updated_at BEFORE UPDATE ON scenario_attempts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Seed accounts. Both accounts use the password: admin123
-- (change or remove these before exposing the platform anywhere).
INSERT INTO users (username, email, password_hash, first_name, last_name, role)
VALUES (
    'admin',
    'admin@incidentresponse.local',
    '$2b$12$nPfgxyVIA8cdenj7QCn6Q.D.HsOTtLYiCLGzUOxshpaCct/pFEIUC',
    'System',
    'Administrator',
    'admin'
) ON CONFLICT (username) DO NOTHING;

INSERT INTO users (username, email, password_hash, first_name, last_name, role)
VALUES (
    'instructor',
    'instructor@incidentresponse.local',
    '$2b$12$nPfgxyVIA8cdenj7QCn6Q.D.HsOTtLYiCLGzUOxshpaCct/pFEIUC',
    'Jane',
    'Smith',
    'instructor'
) ON CONFLICT (username) DO NOTHING;
