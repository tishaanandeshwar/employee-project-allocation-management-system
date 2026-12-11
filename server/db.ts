import fs from 'fs';
import path from 'path';
import type { AvailabilityStatus, DatabaseState } from '../src/types';
import { createInitialSeed } from './seed';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'skillmatch-db.json');

let state: DatabaseState | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseState {
  if (state) return state;

  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const fallback = createInitialSeed();
      let migrated = false;
      const rawEmployees = Array.isArray(parsed.employees) ? parsed.employees : fallback.employees;
      const normalizedEmployees = rawEmployees.map((emp) => {
        const av = emp.availability as string;
        if (av === 'Partially Allocated' || av === 'Fully Allocated') {
          migrated = true;
          return { ...emp, availability: 'Allocated' as AvailabilityStatus };
        }
        if (av !== 'Available' && av !== 'Allocated') {
          migrated = true;
          return {
            ...emp,
            availability: (emp.allocatedPercent > 0 ? 'Allocated' : 'Available') as AvailabilityStatus,
          };
        }
        return emp;
      });
      state = {
        users: Array.isArray(parsed.users) ? parsed.users : fallback.users,
        employees: normalizedEmployees,
        skills: Array.isArray(parsed.skills) ? parsed.skills : fallback.skills,
        projects: Array.isArray(parsed.projects) ? parsed.projects : fallback.projects,
        projectRequirements: Array.isArray(parsed.projectRequirements)
          ? parsed.projectRequirements
          : fallback.projectRequirements,
        allocations: Array.isArray(parsed.allocations) ? parsed.allocations : fallback.allocations,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : fallback.notifications,
        skillAssessments: Array.isArray(parsed.skillAssessments)
          ? parsed.skillAssessments
          : fallback.skillAssessments,
        activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : fallback.activityLogs,
      };
      if (migrated) saveDb();
      return state;
    } catch {
      state = createInitialSeed();
      saveDb();
      return state;
    }
  }

  state = createInitialSeed();
  saveDb();
  return state;
}

export function saveDb(): void {
  if (!state) return;
  ensureDataDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function recomputeEmployeeWorkload(employeeId: string): void {
  const db = getDb();
  const employee = db.employees.find((e) => e.id === employeeId);
  if (!employee) return;

  const activeAllocations = db.allocations.filter(
    (a) => a.employeeId === employeeId && a.status !== 'Completed'
  );
  const totalAllocated = Math.min(
    100,
    activeAllocations.reduce((sum, a) => sum + a.allocationPercent, 0)
  );
  employee.allocatedPercent = totalAllocated;
  employee.availability = totalAllocated > 0 ? 'Allocated' : 'Available';
}
