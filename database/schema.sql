-- SkillBridge Normalized MySQL Relational Schema (17 Tables)
-- Engine: InnoDB | Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS skillbridge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE skillbridge;

-- 1. users
CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  role ENUM('admin', 'manager', 'employee') NOT NULL DEFAULT 'employee',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB;

-- 2. departments
CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL UNIQUE,
  head_name VARCHAR(150) NOT NULL,
  budget_headcount INT UNSIGNED NOT NULL DEFAULT 10,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. employees
CREATE TABLE employees (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  department_id INT UNSIGNED NOT NULL,
  manager_id INT UNSIGNED NULL,
  employee_code VARCHAR(32) NOT NULL UNIQUE,
  designation VARCHAR(120) NOT NULL,
  experience_years DECIMAL(4,1) NOT NULL DEFAULT 0.0,
  availability_status ENUM('Available', 'Partially Allocated', 'Fully Allocated', 'On Training') NOT NULL DEFAULT 'Available',
  workload_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
  bio TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_employees_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_employees_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  CONSTRAINT fk_employees_manager FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL,
  CONSTRAINT chk_workload_range CHECK (workload_percent <= 100),
  INDEX idx_employees_dept (department_id),
  INDEX idx_employees_availability (availability_status)
) ENGINE=InnoDB;

-- 4. skills
CREATE TABLE skills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  category VARCHAR(80) NOT NULL,
  description VARCHAR(500) NOT NULL,
  demand_level ENUM('Core', 'High', 'Emerging') NOT NULL DEFAULT 'Core',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_skills_category (category)
) ENGINE=InnoDB;

-- 5. employee_skills
CREATE TABLE employee_skills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  proficiency_level ENUM('Beginner', 'Intermediate', 'Advanced', 'Expert') NOT NULL DEFAULT 'Beginner',
  proficiency_rank TINYINT UNSIGNED NOT NULL DEFAULT 1,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status ENUM('Verified', 'Pending Verification', 'Assessment Required') NOT NULL DEFAULT 'Pending Verification',
  last_assessed_score DECIMAL(5,2) NULL,
  source ENUM('Self-Reported', 'Assessment', 'Course Completion') NOT NULL DEFAULT 'Self-Reported',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_emp_skill (employee_id, skill_id),
  CONSTRAINT fk_emp_skills_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_emp_skills_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
  INDEX idx_emp_skills_verified (verified)
) ENGINE=InnoDB;

-- 6. projects
CREATE TABLE projects (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  client_unit VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('Planning', 'Staffing', 'Active', 'Completed') NOT NULL DEFAULT 'Planning',
  priority ENUM('Critical', 'High', 'Standard') NOT NULL DEFAULT 'High',
  manager_id INT UNSIGNED NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  min_team_size TINYINT UNSIGNED NOT NULL DEFAULT 3,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_projects_manager FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL,
  INDEX idx_projects_status (status)
) ENGINE=InnoDB;

-- 7. project_required_skills
CREATE TABLE project_required_skills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id INT UNSIGNED NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  min_proficiency ENUM('Beginner', 'Intermediate', 'Advanced', 'Expert') NOT NULL,
  weight DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_proj_req_skill (project_id, skill_id),
  CONSTRAINT fk_prs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_prs_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. project_allocations
CREATE TABLE project_allocations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  project_id INT UNSIGNED NOT NULL,
  employee_id INT UNSIGNED NOT NULL,
  compatibility_score DECIMAL(5,2) NOT NULL,
  availability_score DECIMAL(5,2) NOT NULL,
  allocation_percent TINYINT UNSIGNED NOT NULL DEFAULT 50,
  status ENUM('Recommended', 'Pending Manager Approval', 'Approved', 'Rejected', 'Alternative Suggested') NOT NULL DEFAULT 'Pending Manager Approval',
  decision_reason TEXT NULL,
  alternative_role VARCHAR(150) NULL,
  reviewed_by INT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_proj_emp_alloc (project_id, employee_id),
  CONSTRAINT fk_alloc_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  CONSTRAINT fk_alloc_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_alloc_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_alloc_status (status)
) ENGINE=InnoDB;

-- 9. courses
CREATE TABLE courses (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  provider VARCHAR(120) NOT NULL,
  format ENUM('Interactive Lab', 'Video + Quiz', 'Capstone Workshop', 'Mentor Cohort') NOT NULL DEFAULT 'Interactive Lab',
  difficulty ENUM('Beginner', 'Intermediate', 'Advanced') NOT NULL DEFAULT 'Intermediate',
  duration_hours SMALLINT UNSIGNED NOT NULL DEFAULT 12,
  passing_score DECIMAL(5,2) NOT NULL DEFAULT 75.00,
  average_threshold DECIMAL(5,2) NOT NULL DEFAULT 55.00,
  description TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 10. course_skills
CREATE TABLE course_skills (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  course_id INT UNSIGNED NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  target_proficiency ENUM('Beginner', 'Intermediate', 'Advanced', 'Expert') NOT NULL DEFAULT 'Intermediate',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_course_skill (course_id, skill_id),
  CONSTRAINT fk_cs_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_cs_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 11. training_assignments
CREATE TABLE training_assignments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NOT NULL,
  target_skill_id INT UNSIGNED NOT NULL,
  progress_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
  status ENUM('Assigned', 'In Progress', 'Completed', 'Alternative Path', 'Escalated to Mentor') NOT NULL DEFAULT 'Assigned',
  attempts_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  latest_score DECIMAL(5,2) NULL,
  best_score DECIMAL(5,2) NULL,
  assigned_reason TEXT NOT NULL,
  assigned_by INT UNSIGNED NULL,
  completed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ta_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_skill FOREIGN KEY (target_skill_id) REFERENCES skills(id) ON DELETE CASCADE,
  CONSTRAINT fk_ta_assigned_by FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_ta_emp_status (employee_id, status)
) ENGINE=InnoDB;

-- 12. assessments
CREATE TABLE assessments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NULL,
  assessment_type ENUM('MCQ', 'Practical', 'Hybrid') NOT NULL DEFAULT 'Hybrid',
  passing_score DECIMAL(5,2) NOT NULL DEFAULT 75.00,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 45,
  questions_json JSON NOT NULL,
  practical_prompt TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_assess_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
  CONSTRAINT fk_assess_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 13. assessment_attempts
CREATE TABLE assessment_attempts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  assessment_id INT UNSIGNED NOT NULL,
  employee_id INT UNSIGNED NOT NULL,
  score DECIMAL(5,2) NOT NULL,
  mcq_score DECIMAL(5,2) NOT NULL,
  practical_score DECIMAL(5,2) NULL,
  outcome ENUM('Pass', 'Average', 'Needs Improvement') NOT NULL,
  attempt_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  weak_topics_json JSON NULL,
  feedback TEXT NULL,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attempt_assessment FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE,
  CONSTRAINT fk_attempt_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  INDEX idx_attempt_emp (employee_id, submitted_at)
) ENGINE=InnoDB;

-- 14. learning_recommendations
CREATE TABLE learning_recommendations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  trigger_case ENUM('CASE_1_PASS', 'CASE_2_AVERAGE', 'CASE_3_REPEATED_AVERAGE', 'CASE_4_ALTERNATIVE_ROLE') NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  explanation TEXT NOT NULL,
  recommended_course_id INT UNSIGNED NULL,
  recommended_project_id INT UNSIGNED NULL,
  alternative_role VARCHAR(150) NULL,
  mentor_required BOOLEAN NOT NULL DEFAULT FALSE,
  practical_reassessment_required BOOLEAN NOT NULL DEFAULT FALSE,
  manager_review_required BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status ENUM('Pending Review', 'Approved', 'Dismissed', 'Actioned') NOT NULL DEFAULT 'Pending Review',
  engine_source VARCHAR(80) NOT NULL DEFAULT 'Hybrid AI + Rule Engine',
  manager_notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lr_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_lr_course FOREIGN KEY (recommended_course_id) REFERENCES courses(id) ON DELETE SET NULL,
  CONSTRAINT fk_lr_project FOREIGN KEY (recommended_project_id) REFERENCES projects(id) ON DELETE SET NULL,
  INDEX idx_lr_emp_case (employee_id, trigger_case)
) ENGINE=InnoDB;

-- 15. mentor_sessions
CREATE TABLE mentor_sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  mentor_id INT UNSIGNED NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  topic_focus VARCHAR(200) NOT NULL,
  session_type ENUM('1-on-1 Coaching', 'Practical Reassessment', 'Pair Programming') NOT NULL DEFAULT '1-on-1 Coaching',
  scheduled_date DATETIME NOT NULL,
  status ENUM('Requested', 'Scheduled', 'Completed') NOT NULL DEFAULT 'Requested',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ms_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ms_mentor FOREIGN KEY (mentor_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ms_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 16. performance_history
CREATE TABLE performance_history (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  employee_id INT UNSIGNED NOT NULL,
  skill_id INT UNSIGNED NOT NULL,
  course_id INT UNSIGNED NULL,
  period_label VARCHAR(40) NOT NULL,
  score DECIMAL(5,2) NOT NULL,
  previous_score DECIMAL(5,2) NULL,
  attempt_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ph_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  CONSTRAINT fk_ph_skill FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
  CONSTRAINT fk_ph_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL,
  INDEX idx_ph_emp_time (employee_id, recorded_at)
) ENGINE=InnoDB;

-- 17. notifications
CREATE TABLE notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  category ENUM('Allocation', 'Training', 'AI Recommendation', 'Mentor', 'Assessment') NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user_read (user_id, is_read)
) ENGINE=InnoDB;
