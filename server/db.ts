import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'skill_match_ai.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'project_manager', 'employee')) DEFAULT 'employee',
      name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      head_name TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT NOT NULL UNIQUE,
      user_id INTEGER UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      department_id INTEGER NOT NULL,
      designation TEXT NOT NULL,
      years_experience REAL NOT NULL DEFAULT 0,
      domain_expertise TEXT NOT NULL,
      current_project TEXT,
      availability_status TEXT NOT NULL CHECK(availability_status IN ('Available', 'Partially Available', 'Allocated', 'In Training')) DEFAULT 'Available',
      workload_percent INTEGER NOT NULL DEFAULT 0,
      avatar_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      aliases_json TEXT DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS employee_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      skill_id INTEGER NOT NULL,
      proficiency_level TEXT NOT NULL CHECK(proficiency_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')) DEFAULT 'Beginner',
      verified_by INTEGER,
      years_used REAL NOT NULL DEFAULT 1.0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(employee_id, skill_id),
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE,
      FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      manager_id INTEGER NOT NULL,
      domain_expertise TEXT NOT NULL,
      duration_weeks INTEGER NOT NULL DEFAULT 12,
      deadline TEXT NOT NULL,
      team_size INTEGER NOT NULL DEFAULT 4,
      min_experience REAL NOT NULL DEFAULT 2.0,
      status TEXT NOT NULL CHECK(status IN ('Planning', 'Active', 'Completed')) DEFAULT 'Planning',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (manager_id) REFERENCES users(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS project_required_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      skill_id INTEGER NOT NULL,
      min_proficiency TEXT NOT NULL CHECK(min_proficiency IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')) DEFAULT 'Intermediate',
      weight_priority INTEGER NOT NULL DEFAULT 1,
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(project_id, skill_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS scoring_weights (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      skill_similarity INTEGER NOT NULL DEFAULT 40,
      proficiency_match INTEGER NOT NULL DEFAULT 25,
      relevant_experience INTEGER NOT NULL DEFAULT 15,
      domain_expertise INTEGER NOT NULL DEFAULT 10,
      availability INTEGER NOT NULL DEFAULT 10,
      updated_by INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS matching_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      overall_score REAL NOT NULL,
      skill_similarity_score REAL NOT NULL,
      proficiency_score REAL NOT NULL,
      experience_score REAL NOT NULL,
      domain_score REAL NOT NULL,
      availability_score REAL NOT NULL,
      match_tier TEXT NOT NULL,
      exact_matches_json TEXT NOT NULL,
      related_matches_json TEXT NOT NULL,
      missing_skills_json TEXT NOT NULL,
      insufficient_skills_json TEXT NOT NULL,
      explanation TEXT NOT NULL,
      ai_summary TEXT,
      evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(project_id, employee_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employee_rankings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      rank_position INTEGER NOT NULL,
      match_score REAL NOT NULL,
      status_label TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(project_id, employee_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS skill_gaps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      skill_id INTEGER NOT NULL,
      required_level TEXT NOT NULL,
      current_level TEXT,
      gap_type TEXT NOT NULL CHECK(gap_type IN ('Missing', 'Proficiency Gap', 'Matched')),
      gap_severity INTEGER NOT NULL DEFAULT 0,
      recommendation_note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(project_id, employee_id, skill_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      skill_id INTEGER NOT NULL,
      target_level TEXT NOT NULL CHECK(target_level IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
      difficulty TEXT NOT NULL CHECK(difficulty IN ('Beginner', 'Intermediate', 'Advanced', 'Expert')),
      duration_hours INTEGER NOT NULL,
      delivery_method TEXT NOT NULL CHECK(delivery_method IN ('Video Course', 'Hands-on Lab', 'Mentor Coaching', 'Practical Project')) DEFAULT 'Video Course',
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      course_id INTEGER NOT NULL,
      project_id INTEGER,
      skill_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Assigned', 'In Progress', 'Completed', 'Escalated to Mentor')) DEFAULT 'Assigned',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      mentor_recommended INTEGER NOT NULL DEFAULT 0,
      practical_assignment_note TEXT,
      alternative_projects_json TEXT DEFAULT '[]',
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL,
      skill_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      passing_score INTEGER NOT NULL DEFAULT 75,
      topics_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
      FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assessment_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      training_assignment_id INTEGER NOT NULL,
      assessment_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      attempt_number INTEGER NOT NULL,
      score REAL NOT NULL,
      weak_topics_json TEXT NOT NULL,
      feedback TEXT NOT NULL,
      passed INTEGER NOT NULL DEFAULT 0,
      attempted_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (training_assignment_id) REFERENCES training_assignments(id) ON DELETE CASCADE,
      FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      allocated_by INTEGER NOT NULL,
      allocation_percent INTEGER NOT NULL DEFAULT 50,
      role_in_project TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Pending', 'Approved', 'Rejected', 'Released')) DEFAULT 'Pending',
      conflict_checked INTEGER NOT NULL DEFAULT 1,
      manager_notes TEXT,
      allocated_at TEXT NOT NULL DEFAULT (datetime('now')),
      approved_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      FOREIGN KEY (allocated_by) REFERENCES users(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      details_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount > 0) return;

  const seedHash = bcrypt.hashSync(process.env.SEED_DEFAULT_PASS || 'SkillMatch2026!', 10);

  const insertUser = db.prepare(
    'INSERT INTO users (email, password_hash, role, name) VALUES (?, ?, ?, ?)'
  );
  const adminId = insertUser.run('admin@skillmatch.ai', seedHash, 'admin', 'Ananya Deshmukh').lastInsertRowid as number;
  const pmId = insertUser.run('pm@skillmatch.ai', seedHash, 'project_manager', 'Rohan Kulkarni').lastInsertRowid as number;
  const empUserRahul = insertUser.run('rahul@skillmatch.ai', seedHash, 'employee', 'Rahul Sharma').lastInsertRowid as number;
  const empUserPriya = insertUser.run('priya@skillmatch.ai', seedHash, 'employee', 'Priya Iyer').lastInsertRowid as number;
  const empUserAman = insertUser.run('aman@skillmatch.ai', seedHash, 'employee', 'Aman Verma').lastInsertRowid as number;
  const empUserSneha = insertUser.run('sneha@skillmatch.ai', seedHash, 'employee', 'Sneha Joshi').lastInsertRowid as number;

  db.prepare(
    'INSERT INTO scoring_weights (id, skill_similarity, proficiency_match, relevant_experience, domain_expertise, availability, updated_by) VALUES (1, 40, 25, 15, 10, 10, ?)'
  ).run(adminId);

  const insertDept = db.prepare(
    'INSERT INTO departments (name, code, head_name, description) VALUES (?, ?, ?, ?)'
  );
  const deptFee = insertDept.run('Frontend & Experience', 'FEE', 'Arjun Mehta', 'Web platforms, React architectures, and enterprise UX').lastInsertRowid as number;
  const deptBds = insertDept.run('Backend & Systems', 'BDS', 'Kavita Rao', 'Node.js services, REST APIs, and relational databases').lastInsertRowid as number;
  const deptCdi = insertDept.run('Cloud & DevOps', 'CDI', 'Vikram Nair', 'Docker, AWS infrastructure, and CI/CD delivery').lastInsertRowid as number;
  const deptDai = insertDept.run('Data & Applied AI', 'DAI', 'Neha Kapoor', 'Python analytics, ML workflows, and data platforms').lastInsertRowid as number;

  const insertSkill = db.prepare(
    'INSERT INTO skills (name, category, aliases_json) VALUES (?, ?, ?)'
  );
  const sReact = insertSkill.run('React.js', 'Frontend', JSON.stringify(['React', 'Next.js', 'TypeScript', 'Vue.js'])).lastInsertRowid as number;
  const sNode = insertSkill.run('Node.js', 'Backend', JSON.stringify(['Express.js', 'NestJS', 'JavaScript'])).lastInsertRowid as number;
  const sMysql = insertSkill.run('MySQL', 'Database', JSON.stringify(['PostgreSQL', 'SQL', 'MariaDB'])).lastInsertRowid as number;
  const sRest = insertSkill.run('REST APIs', 'Architecture', JSON.stringify(['GraphQL', 'API Design', 'OpenAPI', 'FastAPI'])).lastInsertRowid as number;
  const sTs = insertSkill.run('TypeScript', 'Languages', JSON.stringify(['JavaScript', 'React.js'])).lastInsertRowid as number;
  const sPython = insertSkill.run('Python', 'Languages', JSON.stringify(['Django', 'FastAPI', 'Data Science'])).lastInsertRowid as number;
  const sDocker = insertSkill.run('Docker', 'DevOps', JSON.stringify(['Kubernetes', 'CI/CD', 'Containers'])).lastInsertRowid as number;
  const sAws = insertSkill.run('AWS', 'Cloud', JSON.stringify(['Azure', 'GCP', 'Cloud Architecture'])).lastInsertRowid as number;
  const sTailwind = insertSkill.run('Tailwind CSS', 'Frontend', JSON.stringify(['CSS3', 'Design Systems'])).lastInsertRowid as number;
  const sSysDesign = insertSkill.run('System Design', 'Architecture', JSON.stringify(['Microservices', 'Distributed Systems'])).lastInsertRowid as number;
  const sPostgres = insertSkill.run('PostgreSQL', 'Database', JSON.stringify(['MySQL', 'SQL'])).lastInsertRowid as number;
  const sNext = insertSkill.run('Next.js', 'Frontend', JSON.stringify(['React.js', 'SSR'])).lastInsertRowid as number;

  const insertEmp = db.prepare(`
    INSERT INTO employees (
      employee_code, user_id, name, email, department_id, designation,
      years_experience, domain_expertise, current_project, availability_status, workload_percent, avatar_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const empRahul = insertEmp.run(
    'EMP-1001', empUserRahul, 'Rahul Sharma', 'rahul@skillmatch.ai', deptFee,
    'Senior Full-Stack Engineer', 6.5, 'E-Commerce & Retail', null, 'Available', 10,
    '/src/assets/images/avatar_rahul_1796476391212.jpg'
  ).lastInsertRowid as number;

  const empPriya = insertEmp.run(
    'EMP-1002', empUserPriya, 'Priya Iyer', 'priya@skillmatch.ai', deptBds,
    'Lead Backend Architect', 7.2, 'E-Commerce & FinTech', 'Legacy Gateway Audit', 'Partially Available', 35,
    '/src/assets/images/avatar_priya_1796476392570.jpg'
  ).lastInsertRowid as number;

  const empAman = insertEmp.run(
    'EMP-1003', empUserAman, 'Aman Verma', 'aman@skillmatch.ai', deptCdi,
    'Cloud & Full-Stack Engineer', 4.0, 'Enterprise SaaS', null, 'Available', 20,
    '/src/assets/images/avatar_aman_1796476392042.jpg'
  ).lastInsertRowid as number;

  const empSneha = insertEmp.run(
    'EMP-1004', empUserSneha, 'Sneha Joshi', 'sneha@skillmatch.ai', deptFee,
    'Frontend Engineer', 2.8, 'Healthcare & EdTech', null, 'In Training', 25,
    '/src/assets/images/avatar_sneha_1796476392083.jpg'
  ).lastInsertRowid as number;

  const empKabir = insertEmp.run(
    'EMP-1005', null, 'Kabir Malhotra', 'kabir@skillmatch.ai', deptDai,
    'Senior Data & API Engineer', 5.5, 'FinTech & Analytics', 'Risk Telemetry Engine', 'Allocated', 90,
    null
  ).lastInsertRowid as number;

  const empMeera = insertEmp.run(
    'EMP-1006', null, 'Meera Nair', 'meera@skillmatch.ai', deptBds,
    'Database & API Specialist', 5.0, 'E-Commerce & Logistics', null, 'Available', 15,
    null
  ).lastInsertRowid as number;

  const empDev = insertEmp.run(
    'EMP-1007', null, 'Devansh Patel', 'devansh@skillmatch.ai', deptCdi,
    'DevOps & Site Reliability Engineer', 4.5, 'Cloud Infrastructure', null, 'Available', 0,
    null
  ).lastInsertRowid as number;

  const insertEmpSkill = db.prepare(
    'INSERT INTO employee_skills (employee_id, skill_id, proficiency_level, verified_by, years_used) VALUES (?, ?, ?, ?, ?)'
  );

  // Rahul — Strongest E-Commerce Full-Stack match
  insertEmpSkill.run(empRahul, sReact, 'Expert', adminId, 5.0);
  insertEmpSkill.run(empRahul, sNode, 'Advanced', adminId, 4.5);
  insertEmpSkill.run(empRahul, sMysql, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empRahul, sRest, 'Advanced', adminId, 4.5);
  insertEmpSkill.run(empRahul, sTs, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empRahul, sTailwind, 'Advanced', adminId, 3.0);

  // Priya — Strong Backend & Architecture match
  insertEmpSkill.run(empPriya, sReact, 'Advanced', adminId, 3.5);
  insertEmpSkill.run(empPriya, sNode, 'Expert', adminId, 6.0);
  insertEmpSkill.run(empPriya, sMysql, 'Expert', adminId, 5.5);
  insertEmpSkill.run(empPriya, sRest, 'Expert', adminId, 6.0);
  insertEmpSkill.run(empPriya, sSysDesign, 'Expert', adminId, 5.0);
  insertEmpSkill.run(empPriya, sDocker, 'Intermediate', adminId, 2.5);

  // Aman — Moderate/Good match with transferable PostgreSQL + Next.js
  insertEmpSkill.run(empAman, sNext, 'Advanced', adminId, 3.0);
  insertEmpSkill.run(empAman, sNode, 'Intermediate', adminId, 3.0);
  insertEmpSkill.run(empAman, sPostgres, 'Intermediate', adminId, 2.5);
  insertEmpSkill.run(empAman, sRest, 'Intermediate', adminId, 3.0);
  insertEmpSkill.run(empAman, sDocker, 'Advanced', adminId, 3.5);
  insertEmpSkill.run(empAman, sAws, 'Advanced', adminId, 3.0);

  // Sneha — Developing skills, Node.js Beginner (triggers Skill Gap + Training Escalation demo)
  insertEmpSkill.run(empSneha, sReact, 'Advanced', adminId, 2.5);
  insertEmpSkill.run(empSneha, sNode, 'Beginner', adminId, 0.8);
  insertEmpSkill.run(empSneha, sMysql, 'Intermediate', adminId, 1.5);
  insertEmpSkill.run(empSneha, sTailwind, 'Advanced', adminId, 2.5);

  // Kabir — Allocated Data/Python engineer
  insertEmpSkill.run(empKabir, sPython, 'Expert', adminId, 5.0);
  insertEmpSkill.run(empKabir, sPostgres, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empKabir, sRest, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empKabir, sAws, 'Intermediate', adminId, 2.5);

  // Meera — E-Commerce Backend & MySQL Specialist
  insertEmpSkill.run(empMeera, sNode, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empMeera, sMysql, 'Expert', adminId, 5.0);
  insertEmpSkill.run(empMeera, sRest, 'Advanced', adminId, 4.0);
  insertEmpSkill.run(empMeera, sTs, 'Intermediate', adminId, 2.0);

  // Devansh — Cloud & DevOps Specialist
  insertEmpSkill.run(empDev, sDocker, 'Expert', adminId, 4.5);
  insertEmpSkill.run(empDev, sAws, 'Expert', adminId, 4.0);
  insertEmpSkill.run(empDev, sPython, 'Intermediate', adminId, 2.5);
  insertEmpSkill.run(empDev, sSysDesign, 'Advanced', adminId, 3.0);

  const insertProject = db.prepare(`
    INSERT INTO projects (code, name, description, manager_id, domain_expertise, duration_weeks, deadline, team_size, min_experience, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const projEcommerce = insertProject.run(
    'PRJ-2026-01',
    'E-Commerce Application',
    'Omnichannel B2C retail storefront with real-time inventory synchronization, checkout service, and order analytics.',
    pmId,
    'E-Commerce & Retail',
    16,
    '2027-04-30',
    4,
    3.0,
    'Active'
  ).lastInsertRowid as number;

  const projCloudMesh = insertProject.run(
    'PRJ-2026-02',
    'Cloud Telemetry & Container Mesh',
    'High-throughput observability platform using containerized microservices and AWS autoscaling pipelines.',
    pmId,
    'Cloud Infrastructure',
    12,
    '2027-03-15',
    3,
    3.0,
    'Planning'
  ).lastInsertRowid as number;

  const projPortal = insertProject.run(
    'PRJ-2026-03',
    'Patient & Learning Portal UI',
    'Accessible frontend portal built with React.js, Tailwind CSS, and relational reporting dashboards.',
    pmId,
    'Healthcare & EdTech',
    10,
    '2027-02-28',
    3,
    2.0,
    'Active'
  ).lastInsertRowid as number;

  const insertProjSkill = db.prepare(
    'INSERT INTO project_required_skills (project_id, skill_id, min_proficiency, weight_priority, is_mandatory) VALUES (?, ?, ?, ?, ?)'
  );

  // E-Commerce Application exact spec requirements
  insertProjSkill.run(projEcommerce, sReact, 'Advanced', 1, 1);
  insertProjSkill.run(projEcommerce, sNode, 'Intermediate', 1, 1);
  insertProjSkill.run(projEcommerce, sMysql, 'Intermediate', 1, 1);
  insertProjSkill.run(projEcommerce, sRest, 'Intermediate', 2, 1);

  // Cloud Telemetry
  insertProjSkill.run(projCloudMesh, sDocker, 'Advanced', 1, 1);
  insertProjSkill.run(projCloudMesh, sAws, 'Advanced', 1, 1);
  insertProjSkill.run(projCloudMesh, sPython, 'Intermediate', 2, 1);
  insertProjSkill.run(projCloudMesh, sSysDesign, 'Intermediate', 2, 0);

  // Patient & Learning Portal UI (Great alternative project for Sneha!)
  insertProjSkill.run(projPortal, sReact, 'Intermediate', 1, 1);
  insertProjSkill.run(projPortal, sTailwind, 'Intermediate', 1, 1);
  insertProjSkill.run(projPortal, sMysql, 'Intermediate', 2, 1);

  // Courses & Assessments
  const insertCourse = db.prepare(`
    INSERT INTO courses (title, skill_id, target_level, difficulty, duration_hours, delivery_method, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const cNodeVideo = insertCourse.run(
    'Node.js Production Architecture & Async Patterns', sNode, 'Intermediate', 'Intermediate', 14, 'Video Course',
    'Core event loop mastery, Express middleware design, error boundaries, and structured REST service layers.'
  ).lastInsertRowid as number;

  const cNodeLab = insertCourse.run(
    'Node.js Practical Microservice Workshop', sNode, 'Intermediate', 'Intermediate', 10, 'Hands-on Lab',
    'Guided coding workshop building transactional order APIs with connection pooling and integration tests.'
  ).lastInsertRowid as number;

  const cNodeMentor = insertCourse.run(
    '1:1 Backend Mentor Coaching & Code Review', sNode, 'Intermediate', 'Intermediate', 8, 'Mentor Coaching',
    'Paired debugging, architecture walkthroughs, and production readiness review with a Lead Backend Architect.'
  ).lastInsertRowid as number;

  const cRestLab = insertCourse.run(
    'RESTful API Design, Versioning & Security', sRest, 'Intermediate', 'Intermediate', 12, 'Hands-on Lab',
    'Resource modeling, idempotency, OpenAPI contracts, rate limiting, and JWT authorization.'
  ).lastInsertRowid as number;

  const cReactAdv = insertCourse.run(
    'Advanced React.js State, Rendering & Performance', sReact, 'Advanced', 'Advanced', 16, 'Practical Project',
    'Concurrent rendering, custom hooks architecture, memoization profiling, and accessible component design.'
  ).lastInsertRowid as number;

  const cMysqlPerf = insertCourse.run(
    'MySQL Schema Normalization & Query Tuning', sMysql, 'Intermediate', 'Intermediate', 12, 'Hands-on Lab',
    'Composite indexing, foreign key integrity, execution plan analysis, and transaction isolation.'
  ).lastInsertRowid as number;

  const cDockerLab = insertCourse.run(
    'Docker Multi-Stage Builds & Production Orchestration', sDocker, 'Advanced', 'Advanced', 15, 'Hands-on Lab',
    'Container hardening, compose stacks, health checks, and Kubernetes deployment primitives.'
  ).lastInsertRowid as number;

  const cAwsPract = insertCourse.run(
    'AWS Cloud Architecture & High Availability', sAws, 'Advanced', 'Advanced', 18, 'Practical Project',
    'VPC design, IAM least-privilege policies, RDS failover, and automated CloudWatch alerting.'
  ).lastInsertRowid as number;

  const insertAssess = db.prepare(
    'INSERT INTO assessments (course_id, skill_id, title, passing_score, topics_json) VALUES (?, ?, ?, ?, ?)'
  );
  const aNode1 = insertAssess.run(cNodeVideo, sNode, 'Node.js Intermediate Readiness Check', 75, JSON.stringify(['Async Error Handling', 'Express Middleware', 'Database Transactions'])).lastInsertRowid as number;
  insertAssess.run(cNodeLab, sNode, 'Node.js Practical API Lab Evaluation', 75, JSON.stringify(['API Routing', 'Connection Pooling', 'Integration Testing']));
  insertAssess.run(cNodeMentor, sNode, 'Mentor-Verified Practical Assessment', 75, JSON.stringify(['Service Refactoring', 'Async Error Handling', 'Production Debugging']));
  insertAssess.run(cRestLab, sRest, 'REST API Contract Assessment', 75, JSON.stringify(['HTTP Semantics', 'Auth Headers', 'Pagination & Filtering']));
  insertAssess.run(cReactAdv, sReact, 'Advanced React Architecture Review', 75, JSON.stringify(['Render Optimization', 'State Boundaries', 'Accessibility']));
  insertAssess.run(cMysqlPerf, sMysql, 'MySQL Query & Schema Assessment', 75, JSON.stringify(['Indexing', 'Foreign Keys', 'Joins']));
  insertAssess.run(cDockerLab, sDocker, 'Docker Containerization Practical', 75, JSON.stringify(['Multi-stage Dockerfiles', 'Networking', 'Security']));
  insertAssess.run(cAwsPract, sAws, 'AWS Architecture Scenario Exam', 75, JSON.stringify(['IAM Policies', 'VPC Routing', 'Auto Scaling']));

  // Seed Sneha's repeated average attempts on Node.js so Step 8 Adaptive Escalation is demonstrable right away
  const taSneha = db.prepare(`
    INSERT INTO training_assignments (
      employee_id, course_id, project_id, skill_id, status, progress_percent,
      attempt_count, mentor_recommended, practical_assignment_note, alternative_projects_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    empSneha, cNodeVideo, projEcommerce, sNode, 'Escalated to Mentor', 70, 2, 1,
    'Previous two attempts averaged 61% with recurring gaps in Async Error Handling and Database Transactions. Shift from video lectures to paired Hands-on Lab + Lead Architect mentoring, and complete a practical Express order-service refactor.',
    JSON.stringify([{ projectId: projPortal, projectName: 'Patient & Learning Portal UI', matchScore: 91 }])
  ).lastInsertRowid as number;

  const insertAttempt = db.prepare(`
    INSERT INTO assessment_attempts (
      training_assignment_id, assessment_id, employee_id, attempt_number, score, weak_topics_json, feedback, passed
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAttempt.run(taSneha, aNode1, empSneha, 1, 59, JSON.stringify(['Async Error Handling', 'Database Transactions']), 'Average theoretical score. Needs guided error-boundary exercises.', 0);
  insertAttempt.run(taSneha, aNode1, empSneha, 2, 63, JSON.stringify(['Async Error Handling', 'Database Transactions']), 'Repeated average score after video course; adaptive escalation triggered.', 0);

  // Seed one active allocation (Kabir on Risk Telemetry / Cloud) & one pending
  db.prepare(`
    INSERT INTO project_allocations (project_id, employee_id, allocated_by, allocation_percent, role_in_project, status, conflict_checked, manager_notes, approved_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
  `).run(projPortal, empRahul, pmId, 10, 'UI Architecture Advisor', 'Approved', 'Lightweight advisory allocation (10% capacity).');

  // Seed notifications & audit logs
  const insertNotif = db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)');
  insertNotif.run(pmId, 'Adaptive Training Escalation', 'Sneha Joshi averaged 61% across 2 Node.js attempts. Mentor coaching and Patient Portal UI alternative suggested.', 'warning');
  insertNotif.run(adminId, 'New Project Ready for Matching', 'E-Commerce Application requires 4 technical skills and is ready for AI skill matching.', 'info');
  insertNotif.run(empUserSneha, 'Personalized Practical Path Assigned', 'Switch to 1:1 Backend Mentor Coaching & Hands-on Lab for Node.js Async Error Handling.', 'info');

  const insertAudit = db.prepare('INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?)');
  insertAudit.run(adminId, 'SYSTEM_INITIALIZED', 'database', 1, JSON.stringify({ tables: 17, weights: '40/25/15/10/10' }));
  insertAudit.run(pmId, 'PROJECT_CREATED', 'project', projEcommerce, JSON.stringify({ name: 'E-Commerce Application' }));
}

