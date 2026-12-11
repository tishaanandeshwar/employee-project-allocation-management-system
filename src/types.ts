export type UserRole = 'Admin' | 'HR Manager' | 'Project Manager' | 'Employee';

export type ExperienceLevel = 'Junior' | 'Mid-Level' | 'Senior';

export type AvailabilityStatus = 'Available' | 'Partially Allocated' | 'Fully Allocated';

export type SkillCategory =
  | 'Programming Languages'
  | 'Frontend Development'
  | 'Backend Development'
  | 'Database Management'
  | 'UI/UX Design'
  | 'Cloud Computing'
  | 'Data Science'
  | 'Artificial Intelligence'
  | 'Communication'
  | 'Leadership'
  | 'Problem Solving';

export type SkillType = 'Technical' | 'Soft';

export type ProjectPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed';

export type AllocationStatus = 'Pending Approval' | 'Active' | 'Completed';

export type ActivityType =
  | 'joined'
  | 'skill_updated'
  | 'project_assigned'
  | 'task_completed'
  | 'availability_changed'
  | 'allocation_updated';

export type NotificationType =
  | 'assignment'
  | 'allocation'
  | 'skill_update'
  | 'deadline'
  | 'skill_gap'
  | 'approval';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  department: string;
  employeeId?: string;
  createdAt: string;
}

export interface Skill {
  id: string;
  name: string;
  category: SkillCategory;
  type: SkillType;
  description: string;
  targetProficiency: number;
}

export interface EmployeeSkill {
  skillId: string;
  proficiency: number; // 0-100
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  avatar: string;
  department: string;
  designation: string;
  experienceYears: number;
  experienceLevel: ExperienceLevel;
  availability: AvailabilityStatus;
  capacityPercent: number;
  allocatedPercent: number;
  certifications: string[];
  previousProjects: string[];
  bio: string;
  skills: EmployeeSkill[];
  createdAt: string;
}

export interface ProjectRequirement {
  id: string;
  projectId: string;
  skillId: string;
  minProficiency: number;
  weight: number;
  isMandatory: boolean;
}

export interface Project {
  id: string;
  projectCode: string;
  name: string;
  description: string;
  department: string;
  requiredExperienceYears: number;
  requiredTeamSize: number;
  durationWeeks: number;
  startDate: string;
  endDate: string;
  priority: ProjectPriority;
  status: ProjectStatus;
  createdAt: string;
}

export interface Allocation {
  id: string;
  projectId: string;
  employeeId: string;
  roleInProject: string;
  allocationPercent: number;
  matchScore: number;
  status: AllocationStatus;
  assignedBy: string;
  assignedAt: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  targetRole: UserRole | 'All';
  relatedId?: string;
  createdAt: string;
}

export interface SkillAssessment {
  id: string;
  employeeId: string;
  skillId: string;
  previousLevel: number;
  newLevel: number;
  assessedBy: string;
  notes: string;
  assessedAt: string;
}

export interface ActivityLog {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeAvatar: string;
  actionType: ActivityType;
  description: string;
  timestamp: string;
  dateLabel: string;
}

export type MatchTier = 'Excellent Match' | 'Good Match' | 'Moderate Match' | 'Low Match';

export interface SkillMatchDetail {
  skillId: string;
  skillName: string;
  requiredProficiency: number;
  employeeProficiency: number;
  isMandatory: boolean;
  status: 'Matched' | 'Partial' | 'Missing';
}

export interface MatchCandidateResult {
  employee: Employee;
  overallScore: number;
  tier: MatchTier;
  breakdown: {
    skillScore: number; // 0-100 (weight 50%)
    experienceScore: number; // 0-100 (weight 20%)
    availabilityScore: number; // 0-100 (weight 20%)
    qualificationScore: number; // 0-100 (weight 10%)
  };
  matchedSkills: SkillMatchDetail[];
  missingSkills: SkillMatchDetail[];
  remainingCapacity: number;
  alreadyAllocatedToProject: boolean;
  aiSummary: string;
}

export interface SkillGapEmployeeDetail {
  employeeId: string;
  fullName: string;
  avatar: string;
  department: string;
  currentProficiency: number;
  targetProficiency: number;
}

export interface SkillGapItem {
  skillId: string;
  skillName: string;
  category: SkillCategory;
  type: SkillType;
  requiredAvg: number;
  availableAvg: number;
  gap: number;
  employeesMeetingTarget: number;
  totalEmployeesNeeded: number;
  shortageDepartments: string[];
  affectedProjects: string[];
  recommendedCertifications: string[];
  recommendedTraining: string;
  employeesNeedingTraining: SkillGapEmployeeDetail[];
}

export interface CertificationGapItem {
  id: string;
  certificationName: string;
  category: SkillCategory;
  priority: 'Critical' | 'Recommended' | 'Nominal';
  currentHoldersCount: number;
  targetHoldersCount: number;
  gapCount: number;
  currentHolders: string[];
  affectedProjects: string[];
  shortageDepartments: string[];
  recommendedTrainingTrack: string;
  estimatedWeeks: number;
}

export interface DatabaseState {
  users: Array<
    PublicUser & {
      passwordHash: string;
      resetCodeHash?: string;
      resetExpiresAt?: number;
    }
  >;
  employees: Employee[];
  skills: Skill[];
  projects: Project[];
  projectRequirements: ProjectRequirement[];
  allocations: Allocation[];
  notifications: NotificationItem[];
  skillAssessments: SkillAssessment[];
  activityLogs: ActivityLog[];
}
