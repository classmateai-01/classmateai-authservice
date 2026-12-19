-- =====================================================================
-- Institute Multi-Tenant Auth — DB Migration (AuthDB)
-- Run: psql -U classmateai -d AuthDB -h localhost -f migrate_institute.sql
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ── institutes ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS institutes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(200) NOT NULL,
    slug                VARCHAR(100) NOT NULL UNIQUE,   -- URL-safe e.g. "abc-college"
    email               VARCHAR(255) NOT NULL UNIQUE,
    phone               VARCHAR(20),
    address             TEXT,
    city                VARCHAR(100),
    state               VARCHAR(100),
    pincode             VARCHAR(10),
    logo_url            TEXT,
    website             VARCHAR(255),
    affiliation         VARCHAR(255),                   -- e.g. "SPPU", "CBSE"
    institute_type      VARCHAR(50) DEFAULT 'college',  -- 'school','college','coaching','university'
    subscription_plan   VARCHAR(20) NOT NULL DEFAULT 'free',
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_institutes_slug ON institutes(slug);
CREATE INDEX IF NOT EXISTS idx_institutes_email ON institutes(email);

-- ── departments ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS departments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id    UUID NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
    name            VARCHAR(150) NOT NULL,
    code            VARCHAR(20),                         -- e.g. "CS", "MECH"
    description     TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (institute_id, name)
);

CREATE INDEX IF NOT EXISTS idx_departments_institute_id ON departments(institute_id);

-- ── institute_members ────────────────────────────────────────────────────────
-- Single table for ALL human users of an institute:
--   institute_admin | principal | hod | faculty | student | parent
CREATE TABLE IF NOT EXISTS institute_members (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id    UUID NOT NULL REFERENCES institutes(id) ON DELETE CASCADE,
    department_id   UUID REFERENCES departments(id) ON DELETE SET NULL,

    -- Identity & role
    user_type       VARCHAR(30) NOT NULL
                    CHECK (user_type IN ('institute_admin','principal','hod','faculty','student','parent')),
    designation     VARCHAR(100),                        -- "Professor", "Lecturer", "HOD - CS"
    employee_id     VARCHAR(50),                         -- For staff
    roll_number     VARCHAR(50),                         -- For students

    -- Personal info
    full_name       VARCHAR(150) NOT NULL,
    email           VARCHAR(255) NOT NULL UNIQUE,
    phone           VARCHAR(20),
    profile_image   TEXT,
    gender          VARCHAR(10),
    date_of_birth   DATE,
    address         TEXT,

    -- Auth
    password_hash   TEXT,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    is_email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    otp_code        VARCHAR(10),
    otp_expires_at  TIMESTAMP,
    last_login_at   TIMESTAMP,

    -- Flexible extra data (batch year, subject taught, etc.)
    extra_data      JSONB DEFAULT '{}',

    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inst_members_institute    ON institute_members(institute_id);
CREATE INDEX IF NOT EXISTS idx_inst_members_department   ON institute_members(department_id);
CREATE INDEX IF NOT EXISTS idx_inst_members_email        ON institute_members(email);
CREATE INDEX IF NOT EXISTS idx_inst_members_user_type    ON institute_members(user_type);
CREATE INDEX IF NOT EXISTS idx_inst_members_roll         ON institute_members(roll_number) WHERE roll_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_inst_members_emp_id       ON institute_members(employee_id) WHERE employee_id IS NOT NULL;

-- ── parent_student_links ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS parent_student_links (
    parent_id   UUID NOT NULL REFERENCES institute_members(id) ON DELETE CASCADE,
    student_id  UUID NOT NULL REFERENCES institute_members(id) ON DELETE CASCADE,
    relation    VARCHAR(20) DEFAULT 'guardian',          -- 'father','mother','guardian'
    PRIMARY KEY (parent_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_parent_links_student ON parent_student_links(student_id);
CREATE INDEX IF NOT EXISTS idx_parent_links_parent  ON parent_student_links(parent_id);

