-- SkillBridge Sample Seed Data (MySQL 8+)
USE skillbridge;

-- Password hashes below correspond to bcrypt("SkillBridge2026!") for demo accounts
INSERT INTO users (id, email, password_hash, full_name, role) VALUES
(1, 'elena.vance@skillbridge.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Elena Vance', 'admin'),
(2, 'marcus.chen@skillbridge.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Marcus Chen', 'manager'),
(3, 'priya.nair@skillbridge.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Priya Nair', 'employee'),
(4, 'david.miller@skillbridge.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'David Miller', 'employee'),
(5, 'sofia.ramirez@skillbridge.io', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Sofia Ramirez', 'employee');

INSERT INTO departments (id, code, name, head_name, budget_headcount) VALUES
(1, 'PLAT', 'Platform Engineering', 'Elena Vance', 18),
(2, 'CLOUD', 'Cloud & DevOps', 'Marcus Chen', 14),
(3, 'DATA', 'Data & AI Systems', 'Dr. Aris Thorne', 12),
(4, 'PROD', 'Product Delivery', 'Clara Jensen', 16);

INSERT INTO employees (id, user_id, department_id, manager_id, employee_code, designation, experience_years, availability_status, workload_percent, bio) VALUES
(1, 1, 1, NULL, 'SB-1001', 'VP of Engineering Operations', 12.5, 'Partially Allocated', 60, 'Leads enterprise capability planning and technical workforce readiness.'),
(2, 2, 2, 1, 'SB-1002', 'Engineering Delivery Manager', 9.0, 'Partially Allocated', 55, 'Oversees cloud modernization staffing, mentoring, and allocation approvals.'),
(3, 3, 1, 2, 'SB-1003', 'Senior Full-Stack Architect', 6.5, 'Available', 20, 'Specializes in TypeScript, distributed APIs, and React architecture.'),
(4, 4, 2, 2, 'SB-1004', 'Cloud Systems Developer', 4.0, 'On Training', 35, 'Building production Kubernetes and Terraform proficiency for upcoming migrations.'),
(5, 5, 3, 2, 'SB-1005', 'Data & Analytics Engineer', 3.5, 'Available', 25, 'Focused on SQL optimization, ETL pipelines, and applied ML telemetry.');

INSERT INTO skills (id, name, category, description, demand_level) VALUES
(1, 'React & TypeScript', 'Frontend Architecture', 'Component systems, strict typing, state orchestration, and performance tuning.', 'Core'),
(2, 'Node.js & REST APIs', 'Backend Engineering', 'Express/Node microservices, auth middleware, validation, and API design.', 'Core'),
(3, 'Kubernetes & Docker', 'Cloud & DevOps', 'Container orchestration, Helm charts, autoscaling, and cluster reliability.', 'High'),
(4, 'SQL & Relational Modeling', 'Data Engineering', 'Normalized schemas, indexing, query optimization, and transactional safety.', 'Core'),
(5, 'Applied AI & Prompt Systems', 'AI Engineering', 'Structured LLM outputs, hybrid rule engines, and evaluation harnesses.', 'Emerging'),
(6, 'System Security & OAuth', 'Security', 'RBAC, JWT/OIDC flows, OWASP mitigation, and secrets governance.', 'High');

INSERT INTO employee_skills (employee_id, skill_id, proficiency_level, proficiency_rank, verified, verification_status, last_assessed_score, source) VALUES
(3, 1, 'Expert', 4, TRUE, 'Verified', 94.00, 'Assessment'),
(3, 2, 'Advanced', 3, TRUE, 'Verified', 88.00, 'Assessment'),
(3, 4, 'Advanced', 3, TRUE, 'Verified', 84.00, 'Assessment'),
(3, 5, 'Intermediate', 2, FALSE, 'Pending Verification', 71.00, 'Self-Reported'),
(4, 2, 'Intermediate', 2, TRUE, 'Verified', 79.00, 'Assessment'),
(4, 3, 'Beginner', 1, TRUE, 'Assessment Required', 62.00, 'Course Completion'),
(4, 6, 'Intermediate', 2, TRUE, 'Verified', 77.00, 'Assessment'),
(5, 4, 'Expert', 4, TRUE, 'Verified', 92.00, 'Assessment'),
(5, 5, 'Advanced', 3, TRUE, 'Verified', 86.00, 'Assessment'),
(5, 1, 'Beginner', 1, TRUE, 'Assessment Required', 58.00, 'Assessment');

INSERT INTO projects (id, code, name, client_unit, description, status, priority, manager_id, start_date, end_date, min_team_size) VALUES
(1, 'PRJ-2026-01', 'FinCore Cloud Migration', 'Enterprise Banking', 'Migrate monolithic payment settlement services to containerized microservices with strict RBAC.', 'Staffing', 'Critical', 2, '2026-12-10', '2027-05-30', 3),
(2, 'PRJ-2026-02', 'Telemetry Intelligence Portal', 'Internal Operations', 'Build real-time executive analytics portal powered by hybrid AI recommendations.', 'Active', 'High', 2, '2026-11-15', '2027-03-20', 2),
(3, 'PRJ-2026-03', 'Data Lakehouse Governance', 'Enterprise Analytics', 'Standardize relational schemas, lineage auditing, and automated quality gates.', 'Planning', 'Standard', 2, '2027-01-05', '2027-06-15', 2);

INSERT INTO project_required_skills (project_id, skill_id, min_proficiency, weight, is_mandatory) VALUES
(1, 2, 'Advanced', 1.30, TRUE),
(1, 3, 'Advanced', 1.40, TRUE),
(1, 6, 'Intermediate', 1.00, TRUE),
(2, 1, 'Advanced', 1.30, TRUE),
(2, 5, 'Intermediate', 1.10, TRUE),
(2, 4, 'Intermediate', 0.90, FALSE),
(3, 4, 'Expert', 1.50, TRUE),
(3, 5, 'Intermediate', 1.00, FALSE);

INSERT INTO courses (id, code, title, provider, format, difficulty, duration_hours, passing_score, average_threshold, description) VALUES
(1, 'CRS-K8S-301', 'Production Kubernetes & Cluster Resilience', 'CloudNative Academy', 'Interactive Lab', 'Advanced', 18, 75.00, 55.00, 'Hands-on deployment topologies, readiness probes, HPA, and zero-downtime rollouts.'),
(2, 'CRS-K8S-202', 'Applied Container Debugging & Architecture Workshop', 'SkillBridge Guild', 'Mentor Cohort', 'Intermediate', 12, 75.00, 55.00, 'Alternative guided practical track for engineers needing hands-on Kubernetes troubleshooting.'),
(3, 'CRS-AI-210', 'Structured AI Systems & Decision Pipelines', 'AI Engineering Lab', 'Capstone Workshop', 'Intermediate', 14, 75.00, 55.00, 'Design deterministic guardrails alongside structured LLM inference.'),
(4, 'CRS-FE-205', 'Modern React State & TypeScript Mastery', 'Frontend Guild', 'Video + Quiz', 'Intermediate', 16, 75.00, 55.00, 'Hooks architecture, accessible enterprise tables, and strict type patterns.');

INSERT INTO course_skills (course_id, skill_id, target_proficiency) VALUES
(1, 3, 'Advanced'),
(2, 3, 'Intermediate'),
(3, 5, 'Advanced'),
(4, 1, 'Intermediate');

INSERT INTO training_assignments (id, employee_id, course_id, target_skill_id, progress_percent, status, attempts_count, latest_score, best_score, assigned_reason, assigned_by) VALUES
(1, 4, 1, 3, 85, 'Escalated to Mentor', 3, 62.00, 64.00, 'Skill gap detected for FinCore Cloud Migration (Kubernetes Advanced required).', 2),
(2, 3, 3, 5, 100, 'Completed', 1, 89.00, 89.00, 'Upskilling for Telemetry Intelligence Portal AI integration.', 2),
(3, 5, 4, 1, 55, 'In Progress', 2, 63.00, 63.00, 'Cross-functional frontend readiness for analytics dashboard.', 2);

INSERT INTO learning_recommendations (id, employee_id, trigger_case, title, summary, explanation, recommended_course_id, recommended_project_id, alternative_role, mentor_required, practical_reassessment_required, manager_review_required, approval_status) VALUES
(1, 3, 'CASE_1_PASS', 'Skill Verified — Ready for Telemetry Intelligence Portal', 'Priya Nair passed Structured AI Systems with 89%.', 'Score exceeded 75% passing benchmark on attempt #1. Applied AI proficiency upgraded and compatibility recalculated to 96%.', 3, 2, NULL, FALSE, FALSE, FALSE, 'Approved'),
(2, 5, 'CASE_2_AVERAGE', 'Targeted Practice Recommended for React & TypeScript', 'Sofia Ramirez scored 63% (average band 55%-74%).', 'Weak concepts identified in generic hook composition and memoization. Recommend interactive workshop before retesting.', 4, NULL, NULL, FALSE, FALSE, FALSE, 'Pending Review'),
(3, 4, 'CASE_3_REPEATED_AVERAGE', 'Escalate to Mentor & Alternative Practical Track', 'David Miller scored 61%, 64%, and 62% across 3 attempts on CRS-K8S-301.', 'Repeated average performance indicates quiz-based format is ineffective. Do NOT reassign CRS-K8S-301. Pair with Marcus Chen for hands-on cluster labs and schedule practical reassessment.', 2, NULL, NULL, TRUE, TRUE, TRUE, 'Pending Review'),
(4, 4, 'CASE_4_ALTERNATIVE_ROLE', 'Alternative Project Match: Security & API Hardening Lead', 'Consider matching David Miller to backend API & OAuth roles while Kubernetes matures.', 'Existing verified strengths in Node.js (79%) and System Security (77%) align with backend security deliverables without penalizing current Kubernetes progress.', NULL, 1, 'Backend Security Specialist', TRUE, FALSE, TRUE, 'Pending Review');
