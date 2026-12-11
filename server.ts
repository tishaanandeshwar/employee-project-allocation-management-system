import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import {
  hashPassword,
  hashShortToken,
  requireAuth,
  requireRole,
  signJwt,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth';
import { getDb, recomputeEmployeeWorkload, saveDb } from './server/db';
import { computeCertificationGaps, computeProjectMatches, computeSkillGaps } from './server/matching';
import type {
  AllocationStatus,
  AvailabilityStatus,
  Employee,
  ExperienceLevel,
  Project,
  ProjectPriority,
  ProjectStatus,
  PublicUser,
  Skill,
  SkillCategory,
  SkillType,
  UserRole,
} from './src/types';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

function sanitizeStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function deriveExperienceLevel(years: number): ExperienceLevel {
  if (years < 2.5) return 'Junior';
  if (years < 6) return 'Mid-Level';
  return 'Senior';
}

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 5);
}

function toPublicUser(u: {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  department: string;
  employeeId?: string;
  createdAt: string;
}): PublicUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    avatar: u.avatar,
    department: u.department,
    employeeId: u.employeeId,
    createdAt: u.createdAt,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
      next(err);
    }
  );

  // Initialize database
  getDb();

  // --- AUTH ROUTES ---
  app.get('/api/auth/status', (_req, res) => {
    const db = getDb();
    const adminClaimed = db.users.some((u) => u.role === 'Admin');
    const envPasscodeConfigured = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    );
    res.json({
      adminClaimed,
      envPasscodeConfigured,
      userCount: db.users.length,
    });
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const db = getDb();
    const adminExists = db.users.some((u) => u.role === 'Admin');
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (adminExists && !envPasscode) {
      res.status(409).json({
        error: 'Workspace admin has already been claimed. Please sign in with your credentials.',
      });
      return;
    }

    const name = sanitizeStr(req.body?.name, 80) || 'Workspace Admin';
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid work email address.' });
      return;
    }

    if (envPasscode) {
      if (passcode !== envPasscode) {
        res.status(403).json({ error: 'Invalid workspace admin passcode.' });
        return;
      }
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }

    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const newUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'Admin' as UserRole,
      avatar: '/src/assets/images/avatar_jerome_bell_1796923588868.jpg',
      department: 'Executive & HR Operations',
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDb();

    const pub = toPublicUser(newUser);
    const token = signJwt(pub);
    res.status(201).json({ user: pub, token });
  });

  app.post('/api/auth/register', (req, res) => {
    const db = getDb();
    const name = sanitizeStr(req.body?.name, 80);
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = sanitizeStr(req.body?.role, 32) as UserRole;
    const department = sanitizeStr(req.body?.department, 60) || 'Engineering';

    if (!name || !email || !email.includes('@')) {
      res.status(400).json({ error: 'Name and valid email are required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const validRoles: UserRole[] = ['Admin', 'HR Manager', 'Project Manager', 'Employee'];
    let assignedRole: UserRole = validRoles.includes(requestedRole) ? requestedRole : 'Employee';

    const adminExists = db.users.some((u) => u.role === 'Admin');
    if (assignedRole === 'Admin' && adminExists) {
      res.status(403).json({
        error: 'An Admin already exists. Register as HR Manager, Project Manager, or Employee.',
      });
      return;
    }

    const matchedEmp = db.employees.find((e) => e.email.toLowerCase() === email);
    const newUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      passwordHash: hashPassword(password),
      role: assignedRole,
      avatar: matchedEmp?.avatar || '',
      department,
      employeeId: matchedEmp?.id,
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    saveDb();

    const pub = toPublicUser(newUser);
    const token = signJwt(pub);
    res.status(201).json({ user: pub, token });
  });

  app.post('/api/auth/login', (req, res) => {
    const db = getDb();
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const pub = toPublicUser(user);
    const token = signJwt(pub);
    res.json({ user: pub, token });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const db = getDb();
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }
    const user = db.users.find((u) => u.email === email);
    if (!user) {
      res.json({
        message: 'If an account matches that email, a verification code has been generated.',
      });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    user.resetCodeHash = hashShortToken(code);
    user.resetExpiresAt = Date.now() + 15 * 60 * 1000;
    saveDb();

    res.json({
      message: 'Verification code generated (valid for 15 minutes).',
      previewResetCode: process.env.NODE_ENV !== 'production' ? code : undefined,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const db = getDb();
    const email = sanitizeStr(req.body?.email, 120).toLowerCase();
    const code = sanitizeStr(req.body?.code, 12);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!email || !code || newPassword.length < 6) {
      res.status(400).json({ error: 'Valid email, 6-digit code, and 6+ char password required.' });
      return;
    }

    const user = db.users.find((u) => u.email === email);
    if (
      !user ||
      !user.resetCodeHash ||
      !user.resetExpiresAt ||
      user.resetExpiresAt < Date.now() ||
      hashShortToken(code) !== user.resetCodeHash
    ) {
      res.status(400).json({ error: 'Invalid or expired verification code.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.resetCodeHash = undefined;
    user.resetExpiresAt = undefined;
    saveDb();
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.user?.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.put('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.user?.sub);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const name = sanitizeStr(req.body?.name, 80);
    const department = sanitizeStr(req.body?.department, 60);
    if (name) user.name = name;
    if (department) user.department = department;
    saveDb();
    const pub = toPublicUser(user);
    res.json({ user: pub, token: signJwt(pub) });
  });

  // --- WORKSPACE SNAPSHOT ---
  app.get('/api/workspace', (_req, res) => {
    const db = getDb();
    const skillGaps = computeSkillGaps(db);
    const certificationGaps = computeCertificationGaps(db);
    res.json({
      employees: db.employees,
      skills: db.skills,
      projects: db.projects,
      projectRequirements: db.projectRequirements,
      allocations: db.allocations,
      notifications: db.notifications,
      skillAssessments: db.skillAssessments,
      activityLogs: db.activityLogs,
      skillGaps,
      certificationGaps,
    });
  });

  // --- EMPLOYEE ROUTES ---
  app.post(
    '/api/employees',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const fullName = sanitizeStr(req.body?.fullName, 100);
      const email = sanitizeStr(req.body?.email, 120).toLowerCase();
      const department = sanitizeStr(req.body?.department, 60) || 'Engineering';
      const designation = sanitizeStr(req.body?.designation, 80) || 'Software Engineer';
      const experienceYears = clampNum(req.body?.experienceYears, 0, 45, 2);
      const bio = sanitizeStr(req.body?.bio, 400);
      const certifications = Array.isArray(req.body?.certifications)
        ? req.body.certifications.map((c: unknown) => sanitizeStr(c, 80)).filter(Boolean)
        : [];
      const previousProjects = Array.isArray(req.body?.previousProjects)
        ? req.body.previousProjects.map((p: unknown) => sanitizeStr(p, 80)).filter(Boolean)
        : [];
      const skillsInput = Array.isArray(req.body?.skills) ? req.body.skills : [];

      if (!fullName || !email || !email.includes('@')) {
        res.status(400).json({ error: 'Full name and valid email are required.' });
        return;
      }
      if (db.employees.some((e) => e.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'An employee with this email already exists.' });
        return;
      }

      const validSkillIds = new Set(db.skills.map((s) => s.id));
      const skills = skillsInput
        .filter((s: { skillId?: unknown }) => typeof s?.skillId === 'string' && validSkillIds.has(s.skillId))
        .map((s: { skillId: string; proficiency: unknown }) => ({
          skillId: s.skillId,
          proficiency: Math.round(clampNum(s.proficiency, 1, 100, 70)),
        }));

      const nextNum = 1000 + db.employees.length + 1;
      const newEmp: Employee = {
        id: `emp-${crypto.randomUUID().slice(0, 8)}`,
        employeeCode: `SM-${nextNum}`,
        fullName,
        email,
        avatar: sanitizeStr(req.body?.avatar, 200),
        department,
        designation,
        experienceYears,
        experienceLevel: deriveExperienceLevel(experienceYears),
        availability: 'Available',
        capacityPercent: 100,
        allocatedPercent: 0,
        certifications,
        previousProjects,
        bio: bio || `${designation} in ${department}.`,
        skills,
        createdAt: new Date().toISOString(),
      };

      db.employees.unshift(newEmp);
      db.activityLogs.unshift({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        employeeId: newEmp.id,
        employeeName: newEmp.fullName,
        employeeAvatar: newEmp.avatar,
        actionType: 'joined',
        description: `Joined ${newEmp.department} as ${newEmp.designation}`,
        timestamp: nowTimeStr(),
        dateLabel: 'Today, 10 Dec, 2026',
      });
      saveDb();
      res.status(201).json({ employee: newEmp });
    }
  );

  app.put(
    '/api/employees/:id',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const emp = db.employees.find((e) => e.id === req.params.id);
      if (!emp) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }

      const fullName = sanitizeStr(req.body?.fullName, 100);
      const email = sanitizeStr(req.body?.email, 120).toLowerCase();
      const department = sanitizeStr(req.body?.department, 60);
      const designation = sanitizeStr(req.body?.designation, 80);
      const bio = sanitizeStr(req.body?.bio, 400);

      if (req.body?.email !== undefined && (!email || !email.includes('@'))) {
        res.status(400).json({ error: 'Please provide a valid work email address.' });
        return;
      }
      if (
        email &&
        db.employees.some((e) => e.id !== emp.id && e.email.toLowerCase() === email)
      ) {
        res.status(409).json({ error: 'Another employee already uses this email address.' });
        return;
      }

      if (fullName) emp.fullName = fullName;
      if (email && email.includes('@')) emp.email = email;
      if (department) emp.department = department;
      if (designation) emp.designation = designation;
      if (bio !== undefined && req.body?.bio !== undefined) emp.bio = bio;

      if (req.body?.experienceYears !== undefined) {
        emp.experienceYears = clampNum(req.body.experienceYears, 0, 45, emp.experienceYears);
        emp.experienceLevel = deriveExperienceLevel(emp.experienceYears);
      }

      if (Array.isArray(req.body?.certifications)) {
        emp.certifications = req.body.certifications
          .map((c: unknown) => sanitizeStr(c, 80))
          .filter(Boolean);
      }
      if (Array.isArray(req.body?.previousProjects)) {
        emp.previousProjects = req.body.previousProjects
          .map((p: unknown) => sanitizeStr(p, 80))
          .filter(Boolean);
      }

      if (req.body?.availability) {
        const av = sanitizeStr(req.body.availability, 30) as AvailabilityStatus;
        if (['Available', 'Partially Allocated', 'Fully Allocated'].includes(av)) {
          if (emp.availability !== av) {
            emp.availability = av;
            db.activityLogs.unshift({
              id: `act-${crypto.randomUUID().slice(0, 8)}`,
              employeeId: emp.id,
              employeeName: emp.fullName,
              employeeAvatar: emp.avatar,
              actionType: 'availability_changed',
              description: `Availability status changed to "${av}"`,
              timestamp: nowTimeStr(),
              dateLabel: 'Today, 10 Dec, 2026',
            });
          }
        }
      }

      if (Array.isArray(req.body?.skills)) {
        const validSkillIds = new Set(db.skills.map((s) => s.id));
        emp.skills = req.body.skills
          .filter((s: { skillId?: unknown }) => typeof s?.skillId === 'string' && validSkillIds.has(s.skillId))
          .map((s: { skillId: string; proficiency: unknown }) => ({
            skillId: s.skillId,
            proficiency: Math.round(clampNum(s.proficiency, 1, 100, 70)),
          }));
      }

      saveDb();
      res.json({ employee: emp });
    }
  );

  app.delete(
    '/api/employees/:id',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req, res) => {
      const db = getDb();
      const idx = db.employees.findIndex((e) => e.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Employee not found.' });
        return;
      }
      db.employees.splice(idx, 1);
      db.allocations = db.allocations.filter((a) => a.employeeId !== req.params.id);
      saveDb();
      res.json({ deleted: true });
    }
  );

  // Assign or update a skill on an employee (Admin, HR Manager, or Employee on self)
  app.post('/api/employees/:id/skills', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const emp = db.employees.find((e) => e.id === req.params.id);
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const user = req.user!;
    const isPrivileged = user.role === 'Admin' || user.role === 'HR Manager';
    const isSelf = user.role === 'Employee' && emp.email.toLowerCase() === user.email.toLowerCase();
    if (!isPrivileged && !isSelf) {
      res.status(403).json({ error: 'Only Admin, HR Manager, or the employee themselves can update skills.' });
      return;
    }

    const skillId = sanitizeStr(req.body?.skillId, 50);
    const skill = db.skills.find((s) => s.id === skillId);
    if (!skill) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }

    const proficiency = Math.round(clampNum(req.body?.proficiency, 1, 100, 75));
    const notes = sanitizeStr(req.body?.notes, 200) || 'Skill proficiency assessment updated';
    const existing = emp.skills.find((s) => s.skillId === skillId);
    const previousLevel = existing ? existing.proficiency : 0;

    if (existing) {
      existing.proficiency = proficiency;
    } else {
      emp.skills.push({ skillId, proficiency });
    }

    db.skillAssessments.unshift({
      id: `asm-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: emp.id,
      skillId,
      previousLevel,
      newLevel: proficiency,
      assessedBy: user.name,
      notes,
      assessedAt: new Date().toISOString(),
    });

    db.activityLogs.unshift({
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeAvatar: emp.avatar,
      actionType: 'skill_updated',
      description: `Skill proficiency updated: ${skill.name} → ${proficiency}/100`,
      timestamp: nowTimeStr(),
      dateLabel: 'Today, 10 Dec, 2026',
    });

    db.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      type: 'skill_update',
      title: 'Skill Profile Updated',
      message: `${emp.fullName} updated ${skill.name} from ${previousLevel} to ${proficiency}/100.`,
      read: false,
      targetRole: 'HR Manager',
      relatedId: emp.id,
      createdAt: new Date().toISOString(),
    });

    saveDb();
    res.json({ employee: emp });
  });

  // --- SKILL ROUTES ---
  app.post(
    '/api/skills',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req, res) => {
      const db = getDb();
      const name = sanitizeStr(req.body?.name, 80);
      const category = sanitizeStr(req.body?.category, 50) as SkillCategory;
      const type = (sanitizeStr(req.body?.type, 20) as SkillType) || 'Technical';
      const description = sanitizeStr(req.body?.description, 240);
      const targetProficiency = Math.round(clampNum(req.body?.targetProficiency, 20, 100, 80));

      if (!name || !category) {
        res.status(400).json({ error: 'Skill name and category are required.' });
        return;
      }

      if (db.skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
        res.status(409).json({ error: 'A skill with this name already exists.' });
        return;
      }

      const newSkill: Skill = {
        id: `sk-${crypto.randomUUID().slice(0, 8)}`,
        name,
        category,
        type: type === 'Soft' ? 'Soft' : 'Technical',
        description: description || `${category} competency`,
        targetProficiency,
      };
      db.skills.push(newSkill);
      saveDb();
      res.status(201).json({ skill: newSkill });
    }
  );

  app.put(
    '/api/skills/:id',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req, res) => {
      const db = getDb();
      const skill = db.skills.find((s) => s.id === req.params.id);
      if (!skill) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      const name = sanitizeStr(req.body?.name, 80);
      const category = sanitizeStr(req.body?.category, 50) as SkillCategory;
      const type = sanitizeStr(req.body?.type, 20) as SkillType;
      const description = sanitizeStr(req.body?.description, 240);

      if (
        name &&
        db.skills.some((s) => s.id !== skill.id && s.name.toLowerCase() === name.toLowerCase())
      ) {
        res.status(409).json({ error: 'Another skill already uses this name.' });
        return;
      }

      if (name) skill.name = name;
      if (category) skill.category = category;
      if (type === 'Technical' || type === 'Soft') skill.type = type;
      if (description) skill.description = description;
      if (req.body?.targetProficiency !== undefined) {
        skill.targetProficiency = Math.round(
          clampNum(req.body.targetProficiency, 20, 100, skill.targetProficiency)
        );
      }

      saveDb();
      res.json({ skill });
    }
  );

  app.delete(
    '/api/skills/:id',
    requireAuth,
    requireRole('Admin', 'HR Manager'),
    (req, res) => {
      const db = getDb();
      const idx = db.skills.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Skill not found.' });
        return;
      }
      const skillId = req.params.id;
      db.skills.splice(idx, 1);
      db.employees.forEach((emp) => {
        emp.skills = emp.skills.filter((s) => s.skillId !== skillId);
      });
      db.projectRequirements = db.projectRequirements.filter((r) => r.skillId !== skillId);
      saveDb();
      res.json({ deleted: true });
    }
  );

  // --- PROJECT ROUTES ---
  app.post(
    '/api/projects',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req, res) => {
      const db = getDb();
      const name = sanitizeStr(req.body?.name, 100);
      const description = sanitizeStr(req.body?.description, 500);
      const department = sanitizeStr(req.body?.department, 60) || 'Engineering';
      const requiredExperienceYears = clampNum(req.body?.requiredExperienceYears, 0, 30, 3);
      const requiredTeamSize = Math.round(clampNum(req.body?.requiredTeamSize, 1, 50, 4));
      const durationWeeks = Math.round(clampNum(req.body?.durationWeeks, 1, 104, 12));
      const startDate = sanitizeStr(req.body?.startDate, 20) || '2027-01-10';
      const endDate = sanitizeStr(req.body?.endDate, 20) || '2027-04-10';
      const priority = (sanitizeStr(req.body?.priority, 20) as ProjectPriority) || 'Medium';
      const status = (sanitizeStr(req.body?.status, 20) as ProjectStatus) || 'Planning';
      const reqSkills = Array.isArray(req.body?.requirements) ? req.body.requirements : [];

      if (!name) {
        res.status(400).json({ error: 'Project name is required.' });
        return;
      }
      if ((startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) || (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
        res.status(400).json({ error: 'Project dates must use YYYY-MM-DD format.' });
        return;
      }
      if (startDate && endDate && endDate < startDate) {
        res.status(400).json({ error: 'Project end date cannot be earlier than start date.' });
        return;
      }

      const newProj: Project = {
        id: `prj-${crypto.randomUUID().slice(0, 8)}`,
        projectCode: `PRJ-${2040 + db.projects.length + 1}`,
        name,
        description: description || 'Strategic organization initiative.',
        department,
        requiredExperienceYears,
        requiredTeamSize,
        durationWeeks,
        startDate,
        endDate,
        priority: ['Low', 'Medium', 'High', 'Critical'].includes(priority) ? priority : 'Medium',
        status: ['Planning', 'Active', 'On Hold', 'Completed'].includes(status)
          ? status
          : 'Planning',
        createdAt: new Date().toISOString(),
      };

      db.projects.unshift(newProj);

      const validSkillIds = new Set(db.skills.map((s) => s.id));
      for (const r of reqSkills) {
        if (typeof r?.skillId === 'string' && validSkillIds.has(r.skillId)) {
          db.projectRequirements.push({
            id: `req-${crypto.randomUUID().slice(0, 8)}`,
            projectId: newProj.id,
            skillId: r.skillId,
            minProficiency: Math.round(clampNum(r.minProficiency, 20, 100, 80)),
            weight: Math.round(clampNum(r.weight, 1, 10, 8)),
            isMandatory: Boolean(r.isMandatory),
          });
        }
      }

      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        type: 'assignment',
        title: 'New Project Created',
        message: `${newProj.name} (${newProj.priority} priority) is ready for AI talent matching.`,
        read: false,
        targetRole: 'Project Manager',
        relatedId: newProj.id,
        createdAt: new Date().toISOString(),
      });

      saveDb();
      res.status(201).json({
        project: newProj,
        requirements: db.projectRequirements.filter((r) => r.projectId === newProj.id),
      });
    }
  );

  app.put(
    '/api/projects/:id',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req, res) => {
      const db = getDb();
      const proj = db.projects.find((p) => p.id === req.params.id);
      if (!proj) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }

      const name = sanitizeStr(req.body?.name, 100);
      const description = sanitizeStr(req.body?.description, 500);
      const department = sanitizeStr(req.body?.department, 60);
      const startDate = sanitizeStr(req.body?.startDate, 20);
      const endDate = sanitizeStr(req.body?.endDate, 20);
      const priority = sanitizeStr(req.body?.priority, 20) as ProjectPriority;
      const status = sanitizeStr(req.body?.status, 20) as ProjectStatus;

      if ((startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) || (endDate && !/^\d{4}-\d{2}-\d{2}$/.test(endDate))) {
        res.status(400).json({ error: 'Project dates must use YYYY-MM-DD format.' });
        return;
      }
      const nextStart = startDate || proj.startDate;
      const nextEnd = endDate || proj.endDate;
      if (nextStart && nextEnd && nextEnd < nextStart) {
        res.status(400).json({ error: 'Project end date cannot be earlier than start date.' });
        return;
      }

      if (name) proj.name = name;
      if (description) proj.description = description;
      if (department) proj.department = department;
      if (startDate) proj.startDate = startDate;
      if (endDate) proj.endDate = endDate;
      if (['Low', 'Medium', 'High', 'Critical'].includes(priority)) proj.priority = priority;
      if (['Planning', 'Active', 'On Hold', 'Completed'].includes(status)) proj.status = status;
      if (req.body?.requiredExperienceYears !== undefined) {
        proj.requiredExperienceYears = clampNum(
          req.body.requiredExperienceYears,
          0,
          30,
          proj.requiredExperienceYears
        );
      }
      if (req.body?.requiredTeamSize !== undefined) {
        proj.requiredTeamSize = Math.round(
          clampNum(req.body.requiredTeamSize, 1, 50, proj.requiredTeamSize)
        );
      }
      if (req.body?.durationWeeks !== undefined) {
        proj.durationWeeks = Math.round(
          clampNum(req.body.durationWeeks, 1, 104, proj.durationWeeks)
        );
      }

      if (Array.isArray(req.body?.requirements)) {
        const validSkillIds = new Set(db.skills.map((s) => s.id));
        db.projectRequirements = db.projectRequirements.filter((r) => r.projectId !== proj.id);
        for (const r of req.body.requirements) {
          if (typeof r?.skillId === 'string' && validSkillIds.has(r.skillId)) {
            db.projectRequirements.push({
              id: `req-${crypto.randomUUID().slice(0, 8)}`,
              projectId: proj.id,
              skillId: r.skillId,
              minProficiency: Math.round(clampNum(r.minProficiency, 20, 100, 80)),
              weight: Math.round(clampNum(r.weight, 1, 10, 8)),
              isMandatory: Boolean(r.isMandatory),
            });
          }
        }
      }

      saveDb();
      res.json({
        project: proj,
        requirements: db.projectRequirements.filter((r) => r.projectId === proj.id),
      });
    }
  );

  app.delete(
    '/api/projects/:id',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req, res) => {
      const db = getDb();
      const idx = db.projects.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      const affectedEmployees = db.allocations
        .filter((a) => a.projectId === req.params.id)
        .map((a) => a.employeeId);

      db.projects.splice(idx, 1);
      db.projectRequirements = db.projectRequirements.filter((r) => r.projectId !== req.params.id);
      db.allocations = db.allocations.filter((a) => a.projectId !== req.params.id);
      affectedEmployees.forEach((empId) => recomputeEmployeeWorkload(empId));
      saveDb();
      res.json({ deleted: true });
    }
  );

  // --- AI MATCHING & INSIGHTS ---
  app.get('/api/matching/:projectId', (req, res) => {
    const db = getDb();
    const project = db.projects.find((p) => p.id === req.params.projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const candidates = computeProjectMatches(db, project.id);
    res.json({ project, candidates });
  });

  app.post('/api/ai/insights', requireAuth, async (req, res) => {
    const db = getDb();
    const projectId = sanitizeStr(req.body?.projectId, 40);
    const mode = sanitizeStr(req.body?.mode, 30) || 'matching';

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      // Deterministic executive recommendation when API key is not configured
      if (mode === 'skill_gaps') {
        const gaps = computeSkillGaps(db).slice(0, 4);
        res.json({
          source: 'engine',
          insight: `Priority upskilling roadmap: Focus Q1 training on ${gaps.map((g) => `${g.skillName} (-${g.gap} pts)`).join(', ')}. Pair junior and mid-level contributors with senior leads on active sprints to close critical competency deficits within 6 weeks.`,
        });
        return;
      }
      const project = db.projects.find((p) => p.id === projectId);
      const top = project ? computeProjectMatches(db, project.id).slice(0, 3) : [];
      res.json({
        source: 'engine',
        insight: project
          ? `Recommended staffing blend for ${project.name}: ${top.map((c) => `${c.employee.fullName} (${c.overallScore}% match, ${c.remainingCapacity}% capacity free)`).join(' · ')}. Allocate top matches to cover mandatory technical skills while preserving bench buffer.`
          : 'Select a project to generate AI staffing insights.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      let promptText = '';
      if (mode === 'skill_gaps') {
        const gaps = computeSkillGaps(db).slice(0, 6);
        promptText = `You are an enterprise workforce planning advisor for SKILLMATCH AI. Analyze these top organizational skill gaps and provide a concise 3-sentence executive upskilling plan (no markdown headers): ${JSON.stringify(
          gaps.map((g) => ({
            skill: g.skillName,
            category: g.category,
            required: g.requiredAvg,
            available: g.availableAvg,
            gap: g.gap,
            shortageDepartments: g.shortageDepartments,
          }))
        )}`;
      } else {
        const project = db.projects.find((p) => p.id === projectId);
        const top = project ? computeProjectMatches(db, project.id).slice(0, 4) : [];
        promptText = `You are an enterprise talent allocation advisor for SKILLMATCH AI. Based on the project "${project?.name}" (${project?.department}, ${project?.requiredTeamSize} members needed) and top ranked candidates: ${JSON.stringify(
          top.map((c) => ({
            name: c.employee.fullName,
            role: c.employee.designation,
            score: c.overallScore,
            freeCapacity: c.remainingCapacity,
            matched: c.matchedSkills.map((m) => m.skillName),
            gaps: c.missingSkills.map((m) => m.skillName),
          }))
        )}, write a crisp 3-sentence team staffing recommendation (plain prose, no markdown).`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: promptText,
      });
      res.json({
        source: 'gemini',
        insight: response.text?.trim() || 'AI insight generated.',
      });
    } catch {
      const project = db.projects.find((p) => p.id === projectId);
      const top = project ? computeProjectMatches(db, project.id).slice(0, 3) : [];
      res.json({
        source: 'engine',
        insight: project
          ? `Recommended staffing blend for ${project.name}: ${top.map((c) => `${c.employee.fullName} (${c.overallScore}% match)`).join(', ')}.`
          : 'Skill gap prioritization ready based on active project requirements.',
      });
    }
  });

  // --- ALLOCATION ROUTES ---
  app.post(
    '/api/allocations',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const projectId = sanitizeStr(req.body?.projectId, 50);
      const employeeId = sanitizeStr(req.body?.employeeId, 50);
      const roleInProject = sanitizeStr(req.body?.roleInProject, 80) || 'Project Contributor';
      const allocationPercent = Math.round(clampNum(req.body?.allocationPercent, 10, 100, 50));

      const project = db.projects.find((p) => p.id === projectId);
      const employee = db.employees.find((e) => e.id === employeeId);

      if (!project || !employee) {
        res.status(404).json({ error: 'Project or employee not found.' });
        return;
      }

      const alreadyOnProject = db.allocations.some(
        (a) => a.projectId === projectId && a.employeeId === employeeId && a.status !== 'Completed'
      );
      if (alreadyOnProject) {
        res.status(409).json({
          error: `${employee.fullName} is already allocated to ${project.name}. Update or remove their existing allocation first.`,
        });
        return;
      }

      const remainingCapacity = Math.max(0, employee.capacityPercent - employee.allocatedPercent);
      if (allocationPercent > remainingCapacity) {
        res.status(400).json({
          error: `Capacity limit exceeded. ${employee.fullName} only has ${remainingCapacity}% available capacity (requested ${allocationPercent}%).`,
        });
        return;
      }

      const matches = computeProjectMatches(db, projectId);
      const matchEntry = matches.find((m) => m.employee.id === employeeId);
      const matchScore = matchEntry?.overallScore ?? 75;

      const status: AllocationStatus =
        req.user?.role === 'Admin' ? 'Active' : 'Pending Approval';

      const newAlloc = {
        id: `alc-${crypto.randomUUID().slice(0, 8)}`,
        projectId,
        employeeId,
        roleInProject,
        allocationPercent,
        matchScore,
        status,
        assignedBy: req.user?.name || 'Admin',
        assignedAt: new Date().toISOString(),
      };

      db.allocations.unshift(newAlloc);
      recomputeEmployeeWorkload(employeeId);

      db.activityLogs.unshift({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeAvatar: employee.avatar,
        actionType: 'project_assigned',
        description: `Assigned as ${roleInProject} (${allocationPercent}%) on ${project.name}`,
        timestamp: nowTimeStr(),
        dateLabel: 'Today, 10 Dec, 2026',
      });

      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        type: status === 'Pending Approval' ? 'approval' : 'allocation',
        title: status === 'Pending Approval' ? 'Pending Allocation Approval' : 'Project Allocation Confirmed',
        message: `${employee.fullName} (${allocationPercent}%) assigned to ${project.name} (${matchScore}% AI match).`,
        read: false,
        targetRole: 'All',
        relatedId: newAlloc.id,
        createdAt: new Date().toISOString(),
      });

      saveDb();
      res.status(201).json({ allocation: newAlloc });
    }
  );

  app.patch(
    '/api/allocations/:id',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req, res) => {
      const db = getDb();
      const alloc = db.allocations.find((a) => a.id === req.params.id);
      if (!alloc) {
        res.status(404).json({ error: 'Allocation not found.' });
        return;
      }

      if (req.body?.status) {
        const nextStatus = sanitizeStr(req.body.status, 30) as AllocationStatus;
        if (['Pending Approval', 'Active', 'Completed'].includes(nextStatus)) {
          alloc.status = nextStatus;
        }
      }

      if (req.body?.allocationPercent !== undefined) {
        const emp = db.employees.find((e) => e.id === alloc.employeeId);
        const requested = Math.round(clampNum(req.body.allocationPercent, 10, 100, alloc.allocationPercent));
        if (emp) {
          const otherAllocated = db.allocations
            .filter((a) => a.employeeId === emp.id && a.id !== alloc.id && a.status !== 'Completed')
            .reduce((sum, a) => sum + a.allocationPercent, 0);
          if (otherAllocated + requested > emp.capacityPercent) {
            res.status(400).json({
              error: `Cannot allocate ${requested}%. Remaining available capacity is ${emp.capacityPercent - otherAllocated}%.`,
            });
            return;
          }
        }
        alloc.allocationPercent = requested;
      }

      recomputeEmployeeWorkload(alloc.employeeId);
      saveDb();
      res.json({ allocation: alloc });
    }
  );

  app.delete(
    '/api/allocations/:id',
    requireAuth,
    requireRole('Admin', 'Project Manager'),
    (req, res) => {
      const db = getDb();
      const idx = db.allocations.findIndex((a) => a.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Allocation not found.' });
        return;
      }
      const removed = db.allocations[idx];
      db.allocations.splice(idx, 1);
      recomputeEmployeeWorkload(removed.employeeId);

      const emp = db.employees.find((e) => e.id === removed.employeeId);
      const proj = db.projects.find((p) => p.id === removed.projectId);
      if (emp && proj) {
        db.activityLogs.unshift({
          id: `act-${crypto.randomUUID().slice(0, 8)}`,
          employeeId: emp.id,
          employeeName: emp.fullName,
          employeeAvatar: emp.avatar,
          actionType: 'allocation_updated',
          description: `Removed from ${proj.name} (${removed.allocationPercent}% capacity freed)`,
          timestamp: nowTimeStr(),
          dateLabel: 'Today, 10 Dec, 2026',
        });
      }

      saveDb();
      res.json({ deleted: true });
    }
  );

  // --- NOTIFICATION ROUTES ---
  app.patch('/api/notifications/:id/read', requireAuth, (req, res) => {
    const db = getDb();
    const item = db.notifications.find((n) => n.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = true;
    saveDb();
    res.json({ notification: item });
  });

  app.post('/api/notifications/mark-all-read', requireAuth, (_req, res) => {
    const db = getDb();
    db.notifications.forEach((n) => {
      n.read = true;
    });
    saveDb();
    res.json({ success: true });
  });

  // --- TRAINING & CERTIFICATION ENROLLMENT ---
  app.post(
    '/api/training/assign',
    requireAuth,
    requireRole('Admin', 'HR Manager', 'Project Manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const employeeId = sanitizeStr(req.body?.employeeId, 50);
      const title = sanitizeStr(req.body?.title, 120);
      const kind = sanitizeStr(req.body?.kind, 30) === 'certification' ? 'certification' : 'training';

      const employee = db.employees.find((e) => e.id === employeeId);
      if (!employee || !title) {
        res.status(400).json({ error: 'Valid employee and training/certification title are required.' });
        return;
      }

      db.activityLogs.unshift({
        id: `act-${crypto.randomUUID().slice(0, 8)}`,
        employeeId: employee.id,
        employeeName: employee.fullName,
        employeeAvatar: employee.avatar,
        actionType: 'skill_updated',
        description:
          kind === 'certification'
            ? `Enrolled in certification track: ${title}`
            : `Assigned upskilling program: ${title}`,
        timestamp: nowTimeStr(),
        dateLabel: 'Today, 10 Dec, 2026',
      });

      db.notifications.unshift({
        id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
        type: 'skill_gap',
        title: kind === 'certification' ? 'Certification Track Assigned' : 'Training Plan Assigned',
        message: `${employee.fullName} was enrolled in "${title}" by ${req.user?.name || 'Admin'}.`,
        read: false,
        targetRole: 'HR Manager',
        relatedId: employee.id,
        createdAt: new Date().toISOString(),
      });

      saveDb();
      res.status(201).json({ enrolled: true });
    }
  );

  // Return JSON 404 for unknown API routes instead of falling through to SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('Unhandled server error:', err);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  );

  // --- VITE / STATIC SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SKILLMATCH AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
